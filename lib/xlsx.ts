import "server-only";
import type ExcelJS from "exceljs";
import type { Reporte } from "@/lib/domain/report";
import { aParedLima, claveADisplay, fechaHoraLima } from "@/lib/domain/time";

const ROJO = "FFC11F31";
const FMT_FECHA = "dd/mm/yyyy";
const FMT_FECHA_HORA = "dd/mm/yyyy hh:mm";

/** Excel no tiene zonas: se escribe la hora de pared de Lima. */
const celdaFecha = (iso: string | null) => (iso ? aParedLima(iso) : null);
const celdaDia = (clave: string) => new Date(`${clave}T00:00:00Z`);

function hoja(libro: ExcelJS.Workbook, nombre: string, columnas: { header: string; key: string; width: number; fmt?: string }[]) {
  const ws = libro.addWorksheet(nombre, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columnas.map((c) => ({ header: c.header, key: c.key, width: c.width, style: c.fmt ? { numFmt: c.fmt } : {} }));
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ROJO } };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnas.length } };
  return ws;
}

/**
 * Libro con las hojas Llegadas, Resumen, Cambios de dispositivo y Filtros.
 * Nombres, usuarios y motivos se escriben como texto (tipo string de ExcelJS),
 * así un valor que empieza con "=" nunca se evalúa.
 */
export async function libroAsistencia(r: Reporte, trabajador?: string): Promise<Buffer> {
  // En Cloudflare Workers `process.umask` no existe y una dependencia de exceljs lo llama al cargar.
  // Se define antes de importar exceljs (import dinámico) para que funcione igual en Node y en Workers.
  try {
    process.umask();
  } catch {
    (process as unknown as { umask: () => number }).umask = () => 0o022;
  }
  const { default: Excel } = await import("exceljs");
  const libro = new Excel.Workbook();
  libro.creator = "Jirka Asistencia";
  libro.created = new Date();

  const lle = hoja(libro, "Llegadas", [
    { header: "Fecha", key: "fecha", width: 12, fmt: FMT_FECHA },
    { header: "Trabajador", key: "nombre", width: 28 },
    { header: "Usuario", key: "usuario", width: 16 },
    { header: "Hora de llegada", key: "hora", width: 17, fmt: FMT_FECHA_HORA },
    { header: "Distancia al local (m)", key: "dist", width: 20, fmt: "0.0" },
    { header: "Dispositivo", key: "disp", width: 30 },
    { header: "IP", key: "ip", width: 20 },
    { header: "Alerta", key: "alerta", width: 22 },
    { header: "Motivo de la alerta", key: "motivo", width: 50 },
  ]);
  for (const l of r.llegadas) {
    lle.addRow({ fecha: celdaDia(l.fecha), nombre: l.nombre, usuario: l.usuario, hora: celdaFecha(l.hora), dist: l.distanciaM, disp: l.dispositivo, ip: l.ip, alerta: l.sospechosa ? "Posible suplantación" : "", motivo: l.motivo });
  }

  const res = hoja(libro, "Resumen", [
    { header: "Trabajador", key: "nombre", width: 28 },
    { header: "Usuario", key: "usuario", width: 16 },
    { header: "Días con llegada", key: "dias", width: 16 },
    { header: "Llegadas sospechosas", key: "sosp", width: 20 },
    { header: "Cambios de dispositivo", key: "camb", width: 22 },
  ]);
  for (const x of r.resumen) {
    res.addRow({ nombre: x.nombre, usuario: x.usuario, dias: x.dias, sosp: x.sospechosas, camb: x.cambios });
  }

  const cam = hoja(libro, "Cambios de dispositivo", [
    { header: "Fecha y hora", key: "hora", width: 17, fmt: FMT_FECHA_HORA },
    { header: "Trabajador", key: "nombre", width: 28 },
    { header: "Usuario", key: "usuario", width: 16 },
    { header: "Nuevo dispositivo", key: "disp", width: 30 },
    { header: "IP", key: "ip", width: 20 },
  ]);
  for (const c of r.cambios) {
    cam.addRow({ hora: celdaFecha(c.hora), nombre: c.nombre, usuario: c.usuario, disp: c.dispositivo, ip: c.ip });
  }

  const info = libro.addWorksheet("Filtros");
  info.addRows([
    ["Generado (hora de Lima)", fechaHoraLima(r.generadoEn)],
    ["Desde", claveADisplay(r.filtros.desde)],
    ["Hasta", claveADisplay(r.filtros.hasta)],
    ["Trabajador", trabajador ?? "Todos"],
    ["Llegadas", r.filtros.alerta === "todas" ? "Todas" : "Solo sospechosas"],
  ]);
  info.getColumn(1).width = 26;
  info.getColumn(2).width = 40;

  return Buffer.from(await libro.xlsx.writeBuffer());
}
