/**
 * Cálculos de asistencia compartidos por el panel (/api/admin/reporte) y el
 * Excel (/api/admin/exportar). Son funciones puras: reciben filas de la base
 * y devuelven exactamente las mismas filas a ambos destinos.
 */
import { fechaClaveLima } from "./time";

export type Rol = "employee" | "admin";

export interface StaffRow {
  id: string;
  username: string;
  display_name: string;
  role: Rol;
  active: boolean;
}
export interface ShiftRow {
  id: string;
  staff_id: string;
  starts_at: string;
  ends_at: string;
  grace_minutes: number;
}
export interface PeriodRow {
  id: string;
  staff_id: string;
  shift_id: string | null;
  entered_at: string;
  exited_at: string | null;
  close_source: "mark" | "admin" | null;
  closed_by: string | null;
  close_reason: string | null;
  close_recorded_at: string | null;
}
export interface ReceiptRow {
  staff_id: string;
  request_id: string;
  period_id: string;
  kind: "in" | "out";
  marked_at: string;
  distance_m: number;
}

export type Puntualidad = "puntual" | "tarde" | "sin_entrada" | "no_evaluable";
export type EstadoTramo = "abierto" | "cerrado";

export interface Filtros {
  desde: string; // YYYY-MM-DD inclusivo (fecha operativa)
  hasta: string; // YYYY-MM-DD inclusivo
  staffId?: string;
  estado: "todos" | EstadoTramo;
  puntualidad: "todas" | Puntualidad;
}

export interface TurnoCalc {
  id: string;
  staffId: string;
  nombre: string;
  usuario: string;
  fechaOperativa: string;
  inicio: string;
  fin: string;
  tolerancia: number;
  primeraEntrada: string | null;
  minutosTarde: number | null;
  puntualidad: Puntualidad;
  segundosCerrados: number;
  tramosPendientes: number;
}
export interface TramoCalc {
  id: string;
  staffId: string;
  nombre: string;
  usuario: string;
  turnoId: string | null;
  fechaOperativa: string;
  entrada: string;
  salida: string | null;
  segundos: number; // 0 si está abierto
  estado: EstadoTramo;
  puntualidad: Puntualidad;
  incidencia: string | null;
  regularizacion: null | {
    autor: string;
    motivo: string;
    registradaEn: string;
  };
}
export interface MarcaCalc {
  intentoId: string;
  tramoId: string;
  staffId: string;
  nombre: string;
  usuario: string;
  tipo: "entrada" | "salida";
  hora: string;
  distanciaM: number;
  fechaOperativa: string;
}
export interface ResumenCalc {
  staffId: string;
  nombre: string;
  usuario: string;
  turnosConEntrada: number;
  turnosTarde: number;
  minutosTarde: number;
  tramosPendientes: number;
  segundosCerrados: number;
}
export interface Reporte {
  generadoEn: string;
  filtros: Filtros;
  turnos: TurnoCalc[];
  tramos: TramoCalc[];
  marcas: MarcaCalc[];
  resumen: ResumenCalc[];
  totales: {
    turnos: number;
    turnosTarde: number;
    minutosTarde: number;
    tramosPendientes: number;
    segundosCerrados: number;
  };
}

/** Minutos de tardanza: excedente sobre inicio+tolerancia, redondeado hacia arriba. */
export function minutosTarde(inicio: string, tolerancia: number, primeraEntrada: string): number {
  const exceso = new Date(primeraEntrada).getTime() - new Date(inicio).getTime() - tolerancia * 60_000;
  if (exceso <= 0) return 0;
  return Math.ceil(exceso / 60_000);
}

export function segundosEntre(a: string, b: string): number {
  return Math.max(0, Math.floor((new Date(b).getTime() - new Date(a).getTime()) / 1000));
}

/**
 * Aplica una instantánea: lo que ocurrió después de `corte` no existe todavía.
 * Así el panel y el Excel (que pagina) ven el mismo conjunto aunque haya marcas nuevas.
 */
function aplicarCorte(periods: PeriodRow[], receipts: ReceiptRow[], corte: Date) {
  const t = corte.getTime();
  const ps = periods
    .filter((p) => new Date(p.entered_at).getTime() <= t)
    .map((p) =>
      // Una regularización cuenta desde que se registró, no desde la hora atribuida.
      p.exited_at && new Date(p.close_recorded_at ?? p.exited_at).getTime() > t
        ? { ...p, exited_at: null, close_source: null, closed_by: null, close_reason: null, close_recorded_at: null }
        : p,
    );
  const ids = new Set(ps.map((p) => p.id));
  const rs = receipts.filter((r) => ids.has(r.period_id) && new Date(r.marked_at).getTime() <= t);
  return { ps, rs };
}

export function construirReporte(
  datos: { staff: StaffRow[]; shifts: ShiftRow[]; periods: PeriodRow[]; receipts: ReceiptRow[] },
  filtros: Filtros,
  corte: Date,
): Reporte {
  const staffPorId = new Map(datos.staff.map((s) => [s.id, s]));
  const { ps, rs } = aplicarCorte(datos.periods, datos.receipts, corte);
  const nombre = (id: string) => staffPorId.get(id)?.display_name ?? "(desconocido)";
  const usuario = (id: string) => staffPorId.get(id)?.username ?? "";

  // --- Turnos: una fila por turno, aunque no tenga entrada.
  const tramosPorTurno = new Map<string, PeriodRow[]>();
  for (const p of ps) {
    if (!p.shift_id) continue;
    const arr = tramosPorTurno.get(p.shift_id) ?? [];
    arr.push(p);
    tramosPorTurno.set(p.shift_id, arr);
  }
  const turnosTodos: TurnoCalc[] = datos.shifts.map((s) => {
    const tr = tramosPorTurno.get(s.id) ?? [];
    const primera = tr.reduce<string | null>(
      (min, p) => (min === null || new Date(p.entered_at) < new Date(min) ? p.entered_at : min),
      null,
    );
    const tarde = primera ? minutosTarde(s.starts_at, s.grace_minutes, primera) : null;
    return {
      id: s.id,
      staffId: s.staff_id,
      nombre: nombre(s.staff_id),
      usuario: usuario(s.staff_id),
      fechaOperativa: fechaClaveLima(s.starts_at),
      inicio: s.starts_at,
      fin: s.ends_at,
      tolerancia: s.grace_minutes,
      primeraEntrada: primera,
      minutosTarde: tarde,
      puntualidad: primera === null ? "sin_entrada" : tarde! > 0 ? "tarde" : "puntual",
      segundosCerrados: tr.reduce((acc, p) => acc + (p.exited_at ? segundosEntre(p.entered_at, p.exited_at) : 0), 0),
      tramosPendientes: tr.filter((p) => !p.exited_at).length,
    };
  });
  const turnoPorId = new Map(turnosTodos.map((t) => [t.id, t]));

  // --- Tramos
  const tramosTodos: TramoCalc[] = ps.map((p) => {
    const turno = p.shift_id ? turnoPorId.get(p.shift_id) : undefined;
    return {
      id: p.id,
      staffId: p.staff_id,
      nombre: nombre(p.staff_id),
      usuario: usuario(p.staff_id),
      turnoId: p.shift_id,
      fechaOperativa: turno ? turno.fechaOperativa : fechaClaveLima(p.entered_at),
      entrada: p.entered_at,
      salida: p.exited_at,
      segundos: p.exited_at ? segundosEntre(p.entered_at, p.exited_at) : 0,
      estado: p.exited_at ? "cerrado" : "abierto",
      puntualidad: turno ? turno.puntualidad : "no_evaluable",
      incidencia: turno ? null : "Entrada sin turno asociado",
      regularizacion:
        p.close_source === "admin"
          ? { autor: nombre(p.closed_by ?? ""), motivo: p.close_reason ?? "", registradaEn: p.close_recorded_at ?? "" }
          : null,
    };
  });

  // --- Filtros (inclusivos por fecha operativa)
  const enRango = (f: string) => f >= filtros.desde && f <= filtros.hasta;
  const porStaff = (id: string) => !filtros.staffId || filtros.staffId === id;
  const porPunt = (p: Puntualidad) => filtros.puntualidad === "todas" || filtros.puntualidad === p;
  const porEstado = (e: EstadoTramo) => filtros.estado === "todos" || filtros.estado === e;

  const turnos = turnosTodos
    .filter((t) => enRango(t.fechaOperativa) && porStaff(t.staffId) && porPunt(t.puntualidad))
    .sort((a, b) => a.inicio.localeCompare(b.inicio) || a.nombre.localeCompare(b.nombre));

  const tramos = tramosTodos
    .filter((t) => enRango(t.fechaOperativa) && porStaff(t.staffId) && porPunt(t.puntualidad) && porEstado(t.estado))
    .sort((a, b) => a.entrada.localeCompare(b.entrada) || a.nombre.localeCompare(b.nombre));
  const tramoPorId = new Map(tramos.map((t) => [t.id, t]));

  const marcas: MarcaCalc[] = rs
    .filter((r) => tramoPorId.has(r.period_id))
    .map((r) => ({
      intentoId: r.request_id,
      tramoId: r.period_id,
      staffId: r.staff_id,
      nombre: nombre(r.staff_id),
      usuario: usuario(r.staff_id),
      tipo: (r.kind === "in" ? "entrada" : "salida") as MarcaCalc["tipo"],
      hora: r.marked_at,
      distanciaM: r.distance_m,
      fechaOperativa: tramoPorId.get(r.period_id)!.fechaOperativa,
    }))
    .sort((a, b) => a.hora.localeCompare(b.hora));

  // --- Resumen por trabajador
  const resumenMap = new Map<string, ResumenCalc>();
  const fila = (id: string) => {
    let r = resumenMap.get(id);
    if (!r) {
      r = { staffId: id, nombre: nombre(id), usuario: usuario(id), turnosConEntrada: 0, turnosTarde: 0, minutosTarde: 0, tramosPendientes: 0, segundosCerrados: 0 };
      resumenMap.set(id, r);
    }
    return r;
  };
  for (const t of turnos) {
    const r = fila(t.staffId);
    if (t.primeraEntrada) r.turnosConEntrada++;
    if (t.puntualidad === "tarde") {
      r.turnosTarde++;
      r.minutosTarde += t.minutosTarde ?? 0;
    }
  }
  for (const t of tramos) {
    const r = fila(t.staffId);
    if (t.estado === "abierto") r.tramosPendientes++;
    r.segundosCerrados += t.segundos;
  }
  const resumen = [...resumenMap.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));

  return {
    generadoEn: corte.toISOString(),
    filtros,
    turnos,
    tramos,
    marcas,
    resumen,
    totales: {
      turnos: turnos.length,
      turnosTarde: resumen.reduce((a, r) => a + r.turnosTarde, 0),
      minutosTarde: resumen.reduce((a, r) => a + r.minutosTarde, 0),
      tramosPendientes: resumen.reduce((a, r) => a + r.tramosPendientes, 0),
      segundosCerrados: resumen.reduce((a, r) => a + r.segundosCerrados, 0),
    },
  };
}

export const ETIQUETA_PUNTUALIDAD: Record<Puntualidad, string> = {
  puntual: "Puntual",
  tarde: "Tarde",
  sin_entrada: "Sin entrada",
  no_evaluable: "No evaluable",
};
