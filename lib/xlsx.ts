import "server-only";
import type ExcelJS from "exceljs";
import type { Reporte } from "@/lib/domain/report";
import { aParedLima, claveADisplay, fechaHoraLima } from "@/lib/domain/time";

const ROJO = "FFC11F31";
const FMT_FECHA = "dd/mm/yyyy";
const FMT_FECHA_HORA = "dd/mm/yyyy hh:mm";
const FMT_DURACION = "[h]:mm";

/** Excel no tiene zonas: se escribe la hora de pared de Lima. */
const celdaFecha = (iso: string | null) => (iso ? aParedLima(iso) : null);
const celdaDia = (clave: string) => new Date(`${clave}T00:00:00Z`);
/** Duración como fracción de día, truncada a minutos completos. */
const celdaDuracion = (seg: number) => Math.floor(seg / 60) / 1440;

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
 * Libro con tres hojas (Resumen, Registros, Marcas) y los filtros usados.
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

  const res = hoja(libro, "Resumen", [
    { header: "Trabajador", key: "nombre", width: 28 },
    { header: "Usuario", key: "usuario", width: 16 },
    { header: "Días trabajados", key: "dias", width: 15 },
    { header: "Registros", key: "tramos", width: 11 },
    { header: "Salidas pendientes", key: "pend", width: 18 },
    { header: "Horas trabajadas", key: "horas", width: 16, fmt: FMT_DURACION },
  ]);
  for (const x of r.resumen) {
    res.addRow({ nombre: x.nombre, usuario: x.usuario, dias: x.dias, tramos: x.tramos, pend: x.tramosPendientes, horas: celdaDuracion(x.segundosCerrados) });
  }

  const reg = hoja(libro, "Registros", [
    { header: "Fecha", key: "fecha", width: 12, fmt: FMT_FECHA },
    { header: "Trabajador", key: "nombre", width: 28 },
    { header: "Usuario", key: "usuario", width: 16 },
    { header: "Entrada", key: "entrada", width: 17, fmt: FMT_FECHA_HORA },
    { header: "Salida", key: "salida", width: 17, fmt: FMT_FECHA_HORA },
    { header: "Duración", key: "dur", width: 11, fmt: FMT_DURACION },
    { header: "Estado", key: "estado", width: 18 },
    { header: "Cerrado por admin", key: "autor", width: 24 },
    { header: "Motivo", key: "motivo", width: 36 },
    { header: "Cierre registrado", key: "regEn", width: 18, fmt: FMT_FECHA_HORA },
  ]);
  for (const t of r.tramos) {
    reg.addRow({ fecha: celdaDia(t.fecha), nombre: t.nombre, usuario: t.usuario, entrada: celdaFecha(t.entrada), salida: celdaFecha(t.salida), dur: t.salida ? celdaDuracion(t.segundos) : null, estado: t.estado === "abierto" ? "Salida pendiente" : "Cerrado", autor: t.regularizacion?.autor ?? "", motivo: t.regularizacion?.motivo ?? "", regEn: celdaFecha(t.regularizacion?.registradaEn ?? null) });
  }

  const mar = hoja(libro, "Marcas", [
    { header: "Fecha", key: "fecha", width: 12, fmt: FMT_FECHA },
    { header: "Trabajador", key: "nombre", width: 28 },
    { header: "Usuario", key: "usuario", width: 16 },
    { header: "Tipo", key: "tipo", width: 10 },
    { header: "Hora oficial", key: "hora", width: 17, fmt: FMT_FECHA_HORA },
    { header: "Distancia al local (m)", key: "dist", width: 20, fmt: "0.0" },
  ]);
  for (const m of r.marcas) {
    mar.addRow({ fecha: celdaDia(m.fecha), nombre: m.nombre, usuario: m.usuario, tipo: m.tipo === "entrada" ? "Entrada" : "Salida", hora: celdaFecha(m.hora), dist: m.distanciaM });
  }

  const estado = { todos: "Todos", abierto: "Salida pendiente", cerrado: "Cerrado" }[r.filtros.estado];
  const info = libro.addWorksheet("Filtros");
  info.addRows([
    ["Generado (hora de Lima)", fechaHoraLima(r.generadoEn)],
    ["Desde", claveADisplay(r.filtros.desde)],
    ["Hasta", claveADisplay(r.filtros.hasta)],
    ["Trabajador", trabajador ?? "Todos"],
    ["Estado", estado],
  ]);
  info.getColumn(1).width = 26;
  info.getColumn(2).width = 40;

  return Buffer.from(await libro.xlsx.writeBuffer());
}
