import { describe, expect, it } from "vitest";
import { construirReporte, type DeviceChangeRow, type Filtros, type ReceiptRow, type StaffRow } from "@/lib/domain/report";
import { describirDispositivo } from "@/lib/dispositivo";
import { fechaClaveLima, paredLimaAInstante } from "@/lib/domain/time";

const L = (s: string) => paredLimaAInstante(s)!.toISOString();
const staff: StaffRow[] = [
  { id: "s1", username: "ana", display_name: "Ana", role: "employee", active: true },
  { id: "s2", username: "beto", display_name: "Beto", role: "employee", active: true },
];
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const llegada = (id: string, staff_id: string, hora: string, extra: Partial<ReceiptRow> = {}): ReceiptRow => ({
  staff_id, request_id: id, marked_at: L(hora), distance_m: 20, ip: "190.1.2.3", user_agent: IPHONE, flagged: false, flag_reason: null, ...extra,
});
const cambio = (id: string, staff_id: string, hora: string, from: string | null): DeviceChangeRow => ({
  id, staff_id, changed_at: L(hora), from_device: from, ip: "200.4.5.6", user_agent: IPHONE,
});
const F = (o: Partial<Filtros> = {}): Filtros => ({ desde: "2026-12-08", hasta: "2026-12-09", alerta: "todas", ...o });
const CORTE = new Date("2026-12-31T00:00:00Z");

describe("tiempo en Lima", () => {
  it("la fecha es la del día en Lima, no la de UTC", () => {
    expect(fechaClaveLima(L("2026-12-08T22:30"))).toBe("2026-12-08");
  });
  it("rechaza fechas imposibles", () => {
    expect(paredLimaAInstante("2026-02-31T10:00")).toBeNull();
  });
});

describe("llegadas", () => {
  const receipts = [
    llegada("r1", "s1", "2026-12-08T08:55"),
    llegada("r2", "s1", "2026-12-09T09:02", { flagged: true, flag_reason: "Marcó 3 min después de iniciar sesión en un dispositivo nuevo" }),
    llegada("r3", "s2", "2026-12-09T08:40"),
  ];
  const cambios = [cambio("c0", "s1", "2026-12-01T08:00", null), cambio("c1", "s1", "2026-12-09T08:59", "dispA")];
  const r = construirReporte({ staff, receipts, cambios }, F(), CORTE);

  it("cuenta días con llegada, sospechosas y cambios por trabajador", () => {
    expect(r.resumen).toEqual([
      { staffId: "s1", nombre: "Ana", usuario: "ana", dias: 2, sospechosas: 1, cambios: 1 },
      { staffId: "s2", nombre: "Beto", usuario: "beto", dias: 1, sospechosas: 0, cambios: 0 },
    ]);
    expect(r.totales).toEqual({ trabajadores: 2, llegadas: 3, sospechosas: 1, cambios: 1 });
  });
  it("el primer inicio de sesión no es un cambio de dispositivo", () => {
    expect(r.cambios.map((c) => c.id)).toEqual(["c1"]);
  });
  it("guarda IP, dispositivo legible y motivo de la alerta", () => {
    const l = r.llegadas.find((x) => x.id === "r2")!;
    expect(l.ip).toBe("190.1.2.3");
    expect(l.dispositivo).toBe("iPhone · Safari");
    expect(l.sospechosa).toBe(true);
    expect(l.motivo).toContain("3 min");
  });
  it("filtra solo sospechosas y por trabajador", () => {
    expect(construirReporte({ staff, receipts, cambios }, F({ alerta: "sospechosas" }), CORTE).llegadas.map((l) => l.id)).toEqual(["r2"]);
    expect(construirReporte({ staff, receipts, cambios }, F({ staffId: "s2" }), CORTE).llegadas.map((l) => l.id)).toEqual(["r3"]);
  });
  it("respeta el rango de fechas en Lima", () => {
    const r8 = construirReporte({ staff, receipts, cambios }, F({ hasta: "2026-12-08" }), CORTE);
    expect(r8.llegadas.map((l) => l.id)).toEqual(["r1"]);
    expect(r8.cambios).toHaveLength(0);
  });
  it("la instantánea ignora lo posterior al corte", () => {
    const corte = new Date(L("2026-12-09T08:50"));
    const rc = construirReporte({ staff, receipts, cambios }, F(), corte);
    expect(rc.llegadas.map((l) => l.id)).toEqual(["r1", "r3"]);
    expect(rc.cambios).toHaveLength(0);
  });
});

describe("dispositivo", () => {
  it("describe Android con modelo y Chrome", () => {
    expect(describirDispositivo("Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36")).toBe("Android · SM-A546E · Chrome");
  });
  it("sin navegador", () => {
    expect(describirDispositivo(null)).toBe("Desconocido");
  });
});
