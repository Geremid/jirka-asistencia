/**
 * Cálculos de asistencia compartidos por el panel (/api/admin/reporte) y el
 * Excel (/api/admin/exportar). Son funciones puras.
 *
 * Solo se marca la llegada: una por trabajador y día (en Lima). Cada llegada
 * guarda IP y dispositivo; si ocurrió hasta 10 min después de que la cuenta
 * se abriera en otro dispositivo, la base la marca como sospechosa.
 */
import { describirDispositivo } from "../dispositivo";
import { fechaClaveLima } from "./time";

export type Rol = "employee" | "admin";

export interface StaffRow {
  id: string;
  username: string;
  display_name: string;
  role: Rol;
  active: boolean;
}
export interface ReceiptRow {
  staff_id: string;
  request_id: string;
  marked_at: string;
  distance_m: number;
  ip: string | null;
  user_agent: string | null;
  flagged: boolean;
  flag_reason: string | null;
}
export interface DeviceChangeRow {
  id: string;
  staff_id: string;
  changed_at: string;
  from_device: string | null;
  ip: string | null;
  user_agent: string | null;
}

export interface Filtros {
  desde: string; // YYYY-MM-DD inclusivo (día en Lima)
  hasta: string; // YYYY-MM-DD inclusivo
  staffId?: string;
  alerta: "todas" | "sospechosas";
}

export interface LlegadaCalc {
  id: string;
  staffId: string;
  nombre: string;
  usuario: string;
  fecha: string;
  hora: string;
  distanciaM: number;
  ip: string;
  dispositivo: string;
  sospechosa: boolean;
  motivo: string;
}
export interface CambioCalc {
  id: string;
  staffId: string;
  nombre: string;
  usuario: string;
  fecha: string;
  hora: string;
  ip: string;
  dispositivo: string;
}
export interface ResumenCalc {
  staffId: string;
  nombre: string;
  usuario: string;
  dias: number;
  sospechosas: number;
  cambios: number;
}
export interface Reporte {
  generadoEn: string;
  filtros: Filtros;
  llegadas: LlegadaCalc[];
  cambios: CambioCalc[];
  resumen: ResumenCalc[];
  totales: { trabajadores: number; llegadas: number; sospechosas: number; cambios: number };
}

export function construirReporte(
  datos: { staff: StaffRow[]; receipts: ReceiptRow[]; cambios: DeviceChangeRow[] },
  filtros: Filtros,
  corte: Date,
): Reporte {
  const t = corte.getTime();
  const staffPorId = new Map(datos.staff.map((s) => [s.id, s]));
  const nombre = (id: string) => staffPorId.get(id)?.display_name ?? "(desconocido)";
  const usuario = (id: string) => staffPorId.get(id)?.username ?? "";
  const enRango = (f: string) => f >= filtros.desde && f <= filtros.hasta;
  const porStaff = (id: string) => !filtros.staffId || filtros.staffId === id;

  const llegadas: LlegadaCalc[] = datos.receipts
    .filter((r) => new Date(r.marked_at).getTime() <= t)
    .map((r) => ({
      id: r.request_id,
      staffId: r.staff_id,
      nombre: nombre(r.staff_id),
      usuario: usuario(r.staff_id),
      fecha: fechaClaveLima(r.marked_at),
      hora: r.marked_at,
      distanciaM: r.distance_m,
      ip: r.ip ?? "",
      dispositivo: describirDispositivo(r.user_agent),
      sospechosa: r.flagged,
      motivo: r.flag_reason ?? "",
    }))
    .filter((l) => enRango(l.fecha) && porStaff(l.staffId) && (filtros.alerta === "todas" || l.sospechosa))
    .sort((a, b) => a.hora.localeCompare(b.hora) || a.nombre.localeCompare(b.nombre));

  // Un cambio es abrir la cuenta en un dispositivo distinto al anterior (el primero no cuenta).
  const cambios: CambioCalc[] = datos.cambios
    .filter((c) => c.from_device && new Date(c.changed_at).getTime() <= t)
    .map((c) => ({
      id: c.id,
      staffId: c.staff_id,
      nombre: nombre(c.staff_id),
      usuario: usuario(c.staff_id),
      fecha: fechaClaveLima(c.changed_at),
      hora: c.changed_at,
      ip: c.ip ?? "",
      dispositivo: describirDispositivo(c.user_agent),
    }))
    .filter((c) => enRango(c.fecha) && porStaff(c.staffId))
    .sort((a, b) => a.hora.localeCompare(b.hora));

  const resumenMap = new Map<string, ResumenCalc>();
  const fila = (id: string) => {
    let r = resumenMap.get(id);
    if (!r) resumenMap.set(id, (r = { staffId: id, nombre: nombre(id), usuario: usuario(id), dias: 0, sospechosas: 0, cambios: 0 }));
    return r;
  };
  for (const l of llegadas) {
    const r = fila(l.staffId);
    r.dias++;
    if (l.sospechosa) r.sospechosas++;
  }
  for (const c of cambios) fila(c.staffId).cambios++;
  const resumen = [...resumenMap.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));

  return {
    generadoEn: corte.toISOString(),
    filtros,
    llegadas,
    cambios,
    resumen,
    totales: {
      trabajadores: resumen.length,
      llegadas: llegadas.length,
      sospechosas: llegadas.filter((l) => l.sospechosa).length,
      cambios: cambios.length,
    },
  };
}
