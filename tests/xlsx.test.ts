import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { construirReporte, type StaffRow } from "@/lib/domain/report";
import { paredLimaAInstante } from "@/lib/domain/time";
import { libroAsistencia } from "@/lib/xlsx";

const L = (s: string) => paredLimaAInstante(s)!.toISOString();
const staff: StaffRow[] = [{ id: "s1", username: "ana", display_name: "=1+1", role: "employee", active: true }];

async function leer(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as any);
  return wb;
}

describe("Excel", () => {
  it("vacío conserva encabezados en las cuatro hojas", async () => {
    const r = construirReporte({ staff, shifts: [], periods: [], receipts: [] }, { desde: "2026-12-08", hasta: "2026-12-08", estado: "todos", puntualidad: "todas" }, new Date());
    const wb = await leer(await libroAsistencia(r));
    for (const n of ["Resumen", "Turnos", "Tramos", "Marcas"]) {
      const ws = wb.getWorksheet(n)!;
      expect(ws.rowCount).toBe(1);
      expect(String(ws.getRow(1).getCell(1).value)).toBeTruthy();
    }
  });
  it("duraciones [h]:mm, horas de Lima y texto seguro", async () => {
    const r = construirReporte(
      {
        staff,
        shifts: [{ id: "t1", staff_id: "s1", starts_at: L("2026-12-08T18:00"), ends_at: L("2026-12-09T02:00"), grace_minutes: 5 }],
        periods: [
          { id: "p1", staff_id: "s1", shift_id: "t1", entered_at: L("2026-12-08T18:12"), exited_at: L("2026-12-08T22:00"), close_source: "mark", closed_by: null, close_reason: null, close_recorded_at: null },
          { id: "p2", staff_id: "s1", shift_id: "t1", entered_at: L("2026-12-08T22:30"), exited_at: L("2026-12-09T02:05"), close_source: "mark", closed_by: null, close_reason: null, close_recorded_at: null },
        ],
        receipts: [],
      },
      { desde: "2026-12-08", hasta: "2026-12-08", estado: "todos", puntualidad: "todas" },
      new Date("2027-01-01T00:00:00Z"),
    );
    const wb = await leer(await libroAsistencia(r));
    const res = wb.getWorksheet("Resumen")!;
    const nombre = res.getRow(2).getCell(1);
    expect(nombre.type).toBe(ExcelJS.ValueType.String);
    expect(nombre.value).toBe("=1+1");
    const horas = res.getRow(2).getCell(7);
    expect(horas.numFmt).toBe("[h]:mm");
    // Al releer, ExcelJS convierte celdas con formato de tiempo en Date; se vuelve al serial de Excel.
    const v = horas.value as number | Date;
    const serial = v instanceof Date ? (v.getTime() - Date.UTC(1899, 11, 30)) / 86_400_000 : v;
    expect(Math.round(serial * 1440)).toBe(7 * 60 + 23);
    const entrada = wb.getWorksheet("Tramos")!.getRow(2).getCell(4).value as Date;
    expect(entrada.getUTCHours()).toBe(18);
    expect(entrada.getUTCMinutes()).toBe(12);
  });
});
