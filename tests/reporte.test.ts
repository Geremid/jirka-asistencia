import { describe, expect, it } from "vitest";
import { construirReporte, minutosTarde, type Filtros, type PeriodRow, type ReceiptRow, type ShiftRow, type StaffRow } from "@/lib/domain/report";
import { fechaClaveLima, formatoDuracion, paredLimaAInstante } from "@/lib/domain/time";

const L = (s: string) => paredLimaAInstante(s)!.toISOString();
const staff: StaffRow[] = [
  { id: "s1", username: "ana", display_name: "Ana", role: "employee", active: true },
  { id: "s2", username: "=cmd", display_name: "=HYPERLINK(\"x\")", role: "employee", active: true },
  { id: "a1", username: "admin", display_name: "Admin", role: "admin", active: true },
];
const turno: ShiftRow = { id: "t1", staff_id: "s1", starts_at: L("2026-12-08T18:00"), ends_at: L("2026-12-09T02:00"), grace_minutes: 5 };
const periodo = (id: string, ent: string, sal: string | null, extra: Partial<PeriodRow> = {}): PeriodRow => ({
  id, staff_id: "s1", shift_id: "t1", entered_at: L(ent), exited_at: sal ? L(sal) : null, close_source: sal ? "mark" : null, closed_by: null, close_reason: null, close_recorded_at: null, ...extra,
});
const recibos = (p: PeriodRow): ReceiptRow[] => [
  { staff_id: p.staff_id, request_id: `${p.id}-in`, period_id: p.id, kind: "in", marked_at: p.entered_at, distance_m: 40 },
  ...(p.exited_at ? [{ staff_id: p.staff_id, request_id: `${p.id}-out`, period_id: p.id, kind: "out" as const, marked_at: p.exited_at, distance_m: 55 }] : []),
];
const F = (o: Partial<Filtros> = {}): Filtros => ({ desde: "2026-12-08", hasta: "2026-12-08", estado: "todos", puntualidad: "todas", ...o });
const CORTE = new Date("2026-12-31T00:00:00Z");

describe("tiempo en Lima", () => {
  it("fecha operativa del turno nocturno es la del inicio", () => {
    expect(fechaClaveLima(turno.starts_at)).toBe("2026-12-08");
    expect(fechaClaveLima(turno.ends_at)).toBe("2026-12-09");
  });
  it("rechaza fechas imposibles", () => {
    expect(paredLimaAInstante("2026-02-31T10:00")).toBeNull();
  });
  it("acumulados sobre 24 h", () => {
    expect(formatoDuracion(30 * 3600 + 59)).toBe("30 h 00 min");
  });
});

describe("tardanza", () => {
  it("18:05:00 es puntual y 18:05:01 es 1 minuto", () => {
    expect(minutosTarde(L("2026-12-08T18:00"), 5, L("2026-12-08T18:05:00"))).toBe(0);
    expect(minutosTarde(L("2026-12-08T18:00"), 5, L("2026-12-08T18:05:01"))).toBe(1);
  });
});

describe("conciliación del documento (turno 08/12 18:00–02:00, tolerancia 5)", () => {
  const p1 = periodo("p1", "2026-12-08T18:12", "2026-12-08T22:00");
  const p2 = periodo("p2", "2026-12-08T22:30", "2026-12-09T02:05");
  const r = construirReporte({ staff, shifts: [turno], periods: [p1, p2], receipts: [...recibos(p1), ...recibos(p2)] }, F(), CORTE);

  it("7 h 23 min, un turno tarde por 7 min, cero pendientes, cuatro marcas", () => {
    expect(r.resumen).toHaveLength(1);
    expect(formatoDuracion(r.resumen[0].segundosCerrados)).toBe("7 h 23 min");
    expect(r.resumen[0].turnosTarde).toBe(1);
    expect(r.resumen[0].minutosTarde).toBe(7);
    expect(r.resumen[0].tramosPendientes).toBe(0);
    expect(r.marcas).toHaveLength(4);
  });
  it("la pausa no crea otra tardanza", () => {
    expect(r.turnos).toHaveLength(1);
    expect(r.tramos.every((t) => t.puntualidad === "tarde")).toBe(true);
  });
  it("ambos tramos pertenecen a la fecha operativa 08/12", () => {
    expect(r.tramos.map((t) => t.fechaOperativa)).toEqual(["2026-12-08", "2026-12-08"]);
    const r9 = construirReporte({ staff, shifts: [turno], periods: [p1, p2], receipts: [] }, F({ desde: "2026-12-09", hasta: "2026-12-09" }), CORTE);
    expect(r9.tramos).toHaveLength(0);
  });
});

describe("casos del piloto", () => {
  it("turno sin marcas muestra Sin entrada", () => {
    const r = construirReporte({ staff, shifts: [turno], periods: [], receipts: [] }, F(), CORTE);
    expect(r.turnos[0].puntualidad).toBe("sin_entrada");
    expect(r.resumen[0].turnosConEntrada).toBe(0);
  });
  it("empleado sin turno: No evaluable e incidencia", () => {
    const p = periodo("p9", "2026-12-08T10:00", "2026-12-08T12:00", { shift_id: null, staff_id: "s2" });
    const r = construirReporte({ staff, shifts: [], periods: [p], receipts: [] }, F(), CORTE);
    expect(r.tramos[0].puntualidad).toBe("no_evaluable");
    expect(r.tramos[0].incidencia).toBeTruthy();
    expect(r.resumen[0].nombre).toBe('=HYPERLINK("x")'); // se exporta como texto
  });
  it("salida pendiente cuenta cero horas y se marca pendiente", () => {
    const p = periodo("p1", "2026-12-08T18:00", null);
    const r = construirReporte({ staff, shifts: [turno], periods: [p], receipts: recibos(p) }, F(), CORTE);
    expect(r.resumen[0].segundosCerrados).toBe(0);
    expect(r.resumen[0].tramosPendientes).toBe(1);
    expect(construirReporte({ staff, shifts: [turno], periods: [p], receipts: [] }, F({ estado: "cerrado" }), CORTE).tramos).toHaveLength(0);
  });
  it("filtro de puntualidad aplica a turnos y tramos", () => {
    const p = periodo("p1", "2026-12-08T18:03", "2026-12-08T23:00");
    const datos = { staff, shifts: [turno], periods: [p], receipts: [] };
    expect(construirReporte(datos, F({ puntualidad: "tarde" }), CORTE).turnos).toHaveLength(0);
    expect(construirReporte(datos, F({ puntualidad: "puntual" }), CORTE).tramos).toHaveLength(1);
  });
  it("la instantánea ignora lo posterior al corte", () => {
    const p = periodo("p1", "2026-12-08T18:00", "2026-12-08T23:00");
    const corte = new Date(L("2026-12-08T20:00"));
    const r = construirReporte({ staff, shifts: [turno], periods: [p], receipts: recibos(p) }, F(), corte);
    expect(r.tramos[0].estado).toBe("abierto");
    expect(r.marcas).toHaveLength(1);
  });
  it("una regularización conserva autor y motivo", () => {
    const p = periodo("p1", "2026-12-08T18:00", "2026-12-09T01:00", { close_source: "admin", closed_by: "a1", close_reason: "Olvidó marcar", close_recorded_at: L("2026-12-09T10:00") });
    const r = construirReporte({ staff, shifts: [turno], periods: [p], receipts: [] }, F(), CORTE);
    expect(r.tramos[0].regularizacion).toEqual({ autor: "Admin", motivo: "Olvidó marcar", registradaEn: L("2026-12-09T10:00") });
  });
});
