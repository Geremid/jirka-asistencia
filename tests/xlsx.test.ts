import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { construirReporte, type StaffRow } from "@/lib/domain/report";
import { paredLimaAInstante } from "@/lib/domain/time";
import { libroAsistencia } from "@/lib/xlsx";

const L = (s: string) => paredLimaAInstante(s)!.toISOString();
const staff: StaffRow[] = [{ id: "s1", username: "ana", display_name: "=1+1", role: "employee", active: true }];
const F = { desde: "2026-12-08", hasta: "2026-12-08", alerta: "todas" as const };

async function leer(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as any);
  return wb;
}

describe("Excel", () => {
  it("vacío conserva hojas y encabezados", async () => {
    const r = construirReporte({ staff, receipts: [], cambios: [] }, F, new Date());
    const wb = await leer(await libroAsistencia(r));
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Llegadas", "Resumen", "Cambios de dispositivo", "Filtros"]);
    expect(wb.getWorksheet("Llegadas")!.getRow(1).getCell(4).value).toBe("Hora de llegada");
    expect(wb.getWorksheet("Llegadas")!.rowCount).toBe(1);
  });

  it("hora de Lima, IP, alerta y texto seguro", async () => {
    const r = construirReporte(
      {
        staff,
        receipts: [{ staff_id: "s1", request_id: "r1", marked_at: L("2026-12-08T08:55"), distance_m: 12.34, ip: "190.1.2.3", user_agent: null, flagged: true, flag_reason: "Marcó 2 min después" }],
        cambios: [],
      },
      F,
      new Date("2026-12-31T00:00:00Z"),
    );
    const ws = (await leer(await libroAsistencia(r))).getWorksheet("Llegadas")!;
    const fila = ws.getRow(2);
    expect(fila.getCell(2).value).toBe("=1+1"); // texto, no fórmula
    expect((fila.getCell(4).value as Date).toISOString()).toBe("2026-12-08T08:55:00.000Z");
    expect(fila.getCell(7).value).toBe("190.1.2.3");
    expect(fila.getCell(8).value).toBe("Posible suplantación");
  });
});
