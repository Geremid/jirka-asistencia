import "server-only";
import ExcelJS from "exceljs";
import { ETIQUETA_PUNTUALIDAD, type Reporte } from "@/lib/domain/report";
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
 * Libro con cuatro hojas. Nombres, usuarios y motivos se escriben como texto
 * (tipo string de ExcelJS), así un valor que empieza con "=" nunca se evalúa.
 */
export async function libroAsistencia(r: Reporte): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = "Jirka Asistencia";
  libro.created = new Date();

  const res = hoja(libro, "Resumen", [
    { header: "Trabajador", key: "nombre", width: 28 },
    { header: "Usuario", key: "usuario", width: 16 },
    { header: "Turnos con entrada", key: "turnos", width: 18 },
    { header: "Turnos con tardanza", key: "tarde", width: 19 },
    { header: "Minutos tarde", key: "min", width: 14 },
    { header: "Tramos pendientes", key: "pend", width: 17 },
    { header: "Horas cerradas", key: "horas", width: 15, fmt: FMT_DURACION },
  ]);
  for (const x of r.resumen) {
    res.addRow({ nombre: x.nombre, usuario: x.usuario, turnos: x.turnosConEntrada, tarde: x.turnosTarde, min: x.minutosTarde, pend: x.tramosPendientes, horas: celdaDuracion(x.segundosCerrados) });
  }

  const tur = hoja(libro, "Turnos", [
    { header: "Fecha operativa", key: "fecha", width: 15, fmt: FMT_FECHA },
    { header: "Trabajador", key: "nombre", width: 28 },
    { header: "Usuario", key: "usuario", width: 16 },
    { header: "Inicio", key: "inicio", width: 17, fmt: FMT_FECHA_HORA },
    { header: "Fin", key: "fin", width: 17, fmt: FMT_FECHA_HORA },
    { header: "Tolerancia (min)", key: "tol", width: 15 },
    { header: "Primera entrada", key: "primera", width: 17, fmt: FMT_FECHA_HORA },
    { header: "Puntualidad", key: "punt", width: 14 },
    { header: "Minutos tarde", key: "min", width: 13 },
    { header: "Horas cerradas", key: "horas", width: 15, fmt: FMT_DURACION },
    { header: "Tramos pendientes", key: "pend", width: 17 },
  ]);
  for (const t of r.turnos) {
    tur.addRow({ fecha: celdaDia(t.fechaOperativa), nombre: t.nombre, usuario: t.usuario, inicio: celdaFecha(t.inicio), fin: celdaFecha(t.fin), tol: t.tolerancia, primera: celdaFecha(t.primeraEntrada), punt: ETIQUETA_PUNTUALIDAD[t.puntualidad], min: t.minutosTarde, horas: celdaDuracion(t.segundosCerrados), pend: t.tramosPendientes });
  }

  const tra = hoja(libro, "Tramos", [
    { header: "Fecha operativa", key: "fecha", width: 15, fmt: FMT_FECHA },
    { header: "Trabajador", key: "nombre", width: 28 },
    { header: "Usuario", key: "usuario", width: 16 },
    { header: "Entrada", key: "entrada", width: 17, fmt: FMT_FECHA_HORA },
    { header: "Salida", key: "salida", width: 17, fmt: FMT_FECHA_HORA },
    { header: "Duración", key: "dur", width: 11, fmt: FMT_DURACION },
    { header: "Estado", key: "estado", width: 11 },
    { header: "Puntualidad del turno", key: "punt", width: 20 },
    { header: "Incidencia", key: "inc", width: 26 },
    { header: "Regularizado por", key: "autor", width: 24 },
    { header: "Motivo", key: "motivo", width: 36 },
    { header: "Registro administrativo", key: "reg", width: 21, fmt: FMT_FECHA_HORA },
    { header: "ID tramo", key: "id", width: 38 },
  ]);
  for (const t of r.tramos) {
    tra.addRow({ fecha: celdaDia(t.fechaOperativa), nombre: t.nombre, usuario: t.usuario, entrada: celdaFecha(t.entrada), salida: celdaFecha(t.salida), dur: t.salida ? celdaDuracion(t.segundos) : null, estado: t.estado === "abierto" ? "Pendiente" : "Cerrado", punt: ETIQUETA_PUNTUALIDAD[t.puntualidad], inc: t.incidencia ?? "", autor: t.regularizacion?.autor ?? "", motivo: t.regularizacion?.motivo ?? "", reg: celdaFecha(t.regularizacion?.registradaEn ?? null), id: t.id });
  }

  const mar = hoja(libro, "Marcas", [
    { header: "Fecha operativa", key: "fecha", width: 15, fmt: FMT_FECHA },
    { header: "Trabajador", key: "nombre", width: 28 },
    { header: "Usuario", key: "usuario", width: 16 },
    { header: "Tipo", key: "tipo", width: 10 },
    { header: "Hora oficial", key: "hora", width: 17, fmt: FMT_FECHA_HORA },
    { header: "Distancia (m)", key: "dist", width: 13, fmt: "0.0" },
    { header: "ID intento", key: "intento", width: 38 },
    { header: "ID tramo", key: "tramo", width: 38 },
  ]);
  for (const m of r.marcas) {
    mar.addRow({ fecha: celdaDia(m.fechaOperativa), nombre: m.nombre, usuario: m.usuario, tipo: m.tipo === "entrada" ? "Entrada" : "Salida", hora: celdaFecha(m.hora), dist: m.distanciaM, intento: m.intentoId, tramo: m.tramoId });
  }

  const info = libro.addWorksheet("Filtros");
  info.addRows([
    ["Generado (hora de Lima)", fechaHoraLima(r.generadoEn)],
    ["Desde (fecha operativa)", claveADisplay(r.filtros.desde)],
    ["Hasta (fecha operativa)", claveADisplay(r.filtros.hasta)],
    ["Estado del tramo", r.filtros.estado],
    ["Puntualidad", r.filtros.puntualidad],
    ["Trabajador", r.filtros.staffId ?? "Todos"],
  ]);
  info.getColumn(1).width = 26;
  info.getColumn(2).width = 40;

  return Buffer.from(await libro.xlsx.writeBuffer());
}
