import { describe, expect, it } from "vitest";
import { construirReporte, type Filtros, type PeriodRow, type ReceiptRow, type StaffRow } from "@/lib/domain/report";
import { fechaClaveLima, formatoDuracion, paredLimaAInstante } from "@/lib/domain/time";

const L = (s: string) => paredLimaAInstante(s)!.toISOString();
const staff: StaffRow[] = [
  { id: "s1", username: "ana", display_name: "Ana", role: "employee", active: true },
  { id: "s2", username: "=cmd", display_name: "=HYPERLINK(\"x\")", role: "employee", active: true },
  { id: "a1", username: "admin", display_name: "Admin", role: "admin", active: true },
];
const periodo = (id: string, ent: string, sal: string | null, extra: Partial<PeriodRow> = {}): PeriodRow => ({
  id, staff_id: "s1", entered_at: L(ent), exited_at: sal ? L(sal) : null, close_source: sal ? "mark" : null, closed_by: null, close_reason: null, close_recorded_at: null, ...extra,
});
const recibos = (p: PeriodRow): ReceiptRow[] => [
  { staff_id: p.staff_id, request_id: `${p.id}-in`, period_id: p.id, kind: "in", marked_at: p.entered_at, distance_m: 40 },
  ...(p.exited_at ? [{ staff_id: p.staff_id, request_id: `${p.id}-out`, period_id: p.id, kind: "out" as const, marked_at: p.exited_at, distance_m: 55 }] : []),
];
const F = (o: Partial<Filtros> = {}): Filtros => ({ desde: "2026-12-08", hasta: "2026-12-08", estado: "todos", ...o });
const CORTE = new Date("2026-12-31T00:00:00Z");

describe("tiempo en Lima", () => {
  it("la fecha es la del día en Lima, no la de UTC", () => {
    expect(fechaClaveLima(L("2026-12-08T22:30"))).toBe("2026-12-08");
  });
  it("rechaza fechas imposibles", () => {
    expect(paredLimaAInstante("2026-02-31T10:00")).toBeNull();
  });
  it("acumulados sobre 24 h", () => {
    expect(formatoDuracion(30 * 3600 + 59)).toBe("30 h 00 min");
  });
});

describe("jornada con pausa que cruza medianoche", () => {
  const p1 = periodo("p1", "2026-12-08T18:12", "2026-12-08T22:00");
  const p2 = periodo("p2", "2026-12-08T22:30", "2026-12-09T02:05");
  const r = construirReporte({ staff, periods: [p1, p2], receipts: [...recibos(p1), ...recibos(p2)] }, F(), CORTE);

  it("7 h 23 min en un día, dos registros, cero pendientes, cuatro marcas", () => {
    expect(r.resumen).toHaveLength(1);
    expect(formatoDuracion(r.resumen[0].segundosCerrados)).toBe("7 h 23 min");
    expect(r.resumen[0].dias).toBe(1);
    expect(r.resumen[0].tramos).toBe(2);
    expect(r.resumen[0].tramosPendientes).toBe(0);
    expect(r.marcas).toHaveLength(4);
  });
  it("ambos registros son del 08/12 (día de la entrada)", () => {
    expect(r.tramos.map((t) => t.fecha)).toEqual(["2026-12-08", "2026-12-08"]);
    const r9 = construirReporte({ staff, periods: [p1, p2], receipts: [] }, F({ desde: "2026-12-09", hasta: "2026-12-09" }), CORTE);
    expect(r9.tramos).toHaveLength(0);
  });
  it("guarda la distancia de entrada y salida", () => {
    expect(r.tramos[0].distanciaEntrada).toBe(40);
    expect(r.tramos[0].distanciaSalida).toBe(55);
  });
});

describe("casos del piloto", () => {
  it("nombres peligrosos se conservan como texto", () => {
    const p = periodo("p9", "2026-12-08T10:00", "2026-12-08T12:00", { staff_id: "s2" });
    const r = construirReporte({ staff, periods: [p], receipts: [] }, F(), CORTE);
    expect(r.resumen[0].nombre).toBe('=HYPERLINK("x")');
  });
  it("días distintos se cuentan una vez por día", () => {
    const ps = [periodo("a", "2026-12-08T09:00", "2026-12-08T13:00"), periodo("b", "2026-12-08T15:00", "2026-12-08T19:00"), periodo("c", "2026-12-09T09:00", "2026-12-09T13:00")];
    const r = construirReporte({ staff, periods: ps, receipts: [] }, F({ hasta: "2026-12-09" }), CORTE);
    expect(r.resumen[0].dias).toBe(2);
    expect(r.resumen[0].tramos).toBe(3);
  });
  it("filtra por trabajador", () => {
    const ps = [periodo("a", "2026-12-08T09:00", "2026-12-08T13:00"), periodo("b", "2026-12-08T09:00", "2026-12-08T13:00", { staff_id: "s2" })];
    const r = construirReporte({ staff, periods: ps, receipts: [] }, F({ staffId: "s2" }), CORTE);
    expect(r.tramos.map((t) => t.staffId)).toEqual(["s2"]);
    expect(r.totales.trabajadores).toBe(1);
  });
  it("salida pendiente cuenta cero horas y se marca pendiente", () => {
    const p = periodo("p1", "2026-12-08T18:00", null);
    const r = construirReporte({ staff, periods: [p], receipts: recibos(p) }, F(), CORTE);
    expect(r.resumen[0].segundosCerrados).toBe(0);
    expect(r.resumen[0].tramosPendientes).toBe(1);
    expect(construirReporte({ staff, periods: [p], receipts: [] }, F({ estado: "cerrado" }), CORTE).tramos).toHaveLength(0);
  });
  it("la instantánea ignora lo posterior al corte", () => {
    const p = periodo("p1", "2026-12-08T18:00", "2026-12-08T23:00");
    const corte = new Date(L("2026-12-08T20:00"));
    const r = construirReporte({ staff, periods: [p], receipts: recibos(p) }, F(), corte);
    expect(r.tramos[0].estado).toBe("abierto");
    expect(r.marcas).toHaveLength(1);
  });
  it("un cierre del admin conserva autor y motivo", () => {
    const p = periodo("p1", "2026-12-08T18:00", "2026-12-09T01:00", { close_source: "admin", closed_by: "a1", close_reason: "Olvidó marcar", close_recorded_at: L("2026-12-09T10:00") });
    const r = construirReporte({ staff, periods: [p], receipts: [] }, F(), CORTE);
    expect(r.tramos[0].regularizacion).toEqual({ autor: "Admin", motivo: "Olvidó marcar", registradaEn: L("2026-12-09T10:00") });
  });
});
