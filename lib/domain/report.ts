/**
 * Cálculos de asistencia compartidos por el panel (/api/admin/reporte) y el
 * Excel (/api/admin/exportar). Son funciones puras: reciben filas de la base
 * y devuelven exactamente las mismas filas a ambos destinos.
 *
 * Sin turnos: cada registro es una entrada con su salida. La fecha de un
 * registro es el día (en Lima) en que se marcó la entrada.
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
export interface PeriodRow {
  id: string;
  staff_id: string;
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

export type EstadoTramo = "abierto" | "cerrado";

export interface Filtros {
  desde: string; // YYYY-MM-DD inclusivo (día de la entrada, en Lima)
  hasta: string; // YYYY-MM-DD inclusivo
  staffId?: string;
  estado: "todos" | EstadoTramo;
}

export interface TramoCalc {
  id: string;
  staffId: string;
  nombre: string;
  usuario: string;
  fecha: string;
  entrada: string;
  salida: string | null;
  segundos: number; // 0 si está abierto
  estado: EstadoTramo;
  distanciaEntrada: number | null;
  distanciaSalida: number | null;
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
  fecha: string;
}
export interface ResumenCalc {
  staffId: string;
  nombre: string;
  usuario: string;
  dias: number;
  tramos: number;
  tramosPendientes: number;
  segundosCerrados: number;
}
export interface Reporte {
  generadoEn: string;
  filtros: Filtros;
  tramos: TramoCalc[];
  marcas: MarcaCalc[];
  resumen: ResumenCalc[];
  totales: {
    trabajadores: number;
    tramos: number;
    tramosPendientes: number;
    segundosCerrados: number;
  };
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
  datos: { staff: StaffRow[]; periods: PeriodRow[]; receipts: ReceiptRow[] },
  filtros: Filtros,
  corte: Date,
): Reporte {
  const staffPorId = new Map(datos.staff.map((s) => [s.id, s]));
  const { ps, rs } = aplicarCorte(datos.periods, datos.receipts, corte);
  const nombre = (id: string) => staffPorId.get(id)?.display_name ?? "(desconocido)";
  const usuario = (id: string) => staffPorId.get(id)?.username ?? "";

  const distancia = new Map<string, number>();
  for (const r of rs) distancia.set(`${r.period_id}:${r.kind}`, r.distance_m);

  const enRango = (f: string) => f >= filtros.desde && f <= filtros.hasta;
  const porStaff = (id: string) => !filtros.staffId || filtros.staffId === id;
  const porEstado = (e: EstadoTramo) => filtros.estado === "todos" || filtros.estado === e;

  const tramos: TramoCalc[] = ps
    .map((p): TramoCalc => ({
      id: p.id,
      staffId: p.staff_id,
      nombre: nombre(p.staff_id),
      usuario: usuario(p.staff_id),
      fecha: fechaClaveLima(p.entered_at),
      entrada: p.entered_at,
      salida: p.exited_at,
      segundos: p.exited_at ? segundosEntre(p.entered_at, p.exited_at) : 0,
      estado: p.exited_at ? "cerrado" : "abierto",
      distanciaEntrada: distancia.get(`${p.id}:in`) ?? null,
      distanciaSalida: distancia.get(`${p.id}:out`) ?? null,
      regularizacion:
        p.close_source === "admin"
          ? { autor: nombre(p.closed_by ?? ""), motivo: p.close_reason ?? "", registradaEn: p.close_recorded_at ?? "" }
          : null,
    }))
    .filter((t) => enRango(t.fecha) && porStaff(t.staffId) && porEstado(t.estado))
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
      fecha: tramoPorId.get(r.period_id)!.fecha,
    }))
    .sort((a, b) => a.hora.localeCompare(b.hora));

  // --- Resumen por trabajador
  const resumenMap = new Map<string, ResumenCalc & { _dias: Set<string> }>();
  for (const t of tramos) {
    let r = resumenMap.get(t.staffId);
    if (!r) {
      r = { staffId: t.staffId, nombre: t.nombre, usuario: t.usuario, dias: 0, tramos: 0, tramosPendientes: 0, segundosCerrados: 0, _dias: new Set() };
      resumenMap.set(t.staffId, r);
    }
    r._dias.add(t.fecha);
    r.tramos++;
    if (t.estado === "abierto") r.tramosPendientes++;
    r.segundosCerrados += t.segundos;
  }
  const resumen: ResumenCalc[] = [...resumenMap.values()]
    .map(({ _dias, ...r }) => ({ ...r, dias: _dias.size }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));

  return {
    generadoEn: corte.toISOString(),
    filtros,
    tramos,
    marcas,
    resumen,
    totales: {
      trabajadores: resumen.length,
      tramos: tramos.length,
      tramosPendientes: resumen.reduce((a, r) => a + r.tramosPendientes, 0),
      segundosCerrados: resumen.reduce((a, r) => a + r.segundosCerrados, 0),
    },
  };
}
