import "server-only";
import { supabaseService } from "@/lib/supabase/server";
import { construirReporte, type Filtros, type PeriodRow, type ReceiptRow, type ShiftRow, type StaffRow } from "@/lib/domain/report";
import { esClaveFecha, fechaClaveLima, inicioDiaLima, sumarDias } from "@/lib/domain/time";

const PAGINA = 1000;

/** Lee todas las páginas de una consulta (PostgREST limita filas por respuesta). */
async function todas<T>(consulta: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += PAGINA) {
    const { data, error } = await consulta(i, i + PAGINA - 1);
    if (error) throw new Error("CONSULTA_FALLIDA");
    out.push(...(data ?? []));
    if (!data || data.length < PAGINA) break;
  }
  return out;
}

export const COLS_PERIODO = "id,staff_id,shift_id,entered_at,exited_at,close_source,closed_by,close_reason,close_recorded_at";

export function leerFiltros(sp: URLSearchParams): Filtros | null {
  const hoy = fechaClaveLima(new Date());
  const desde = sp.get("desde") || hoy;
  const hasta = sp.get("hasta") || desde;
  const estado = (sp.get("estado") || "todos") as Filtros["estado"];
  const puntualidad = (sp.get("puntualidad") || "todas") as Filtros["puntualidad"];
  const staffId = sp.get("trabajador") || undefined;
  if (!esClaveFecha(desde) || !esClaveFecha(hasta) || desde > hasta) return null;
  if (!["todos", "abierto", "cerrado"].includes(estado)) return null;
  if (!["todas", "puntual", "tarde", "sin_entrada", "no_evaluable"].includes(puntualidad)) return null;
  if (staffId && !/^[0-9a-f-]{36}$/i.test(staffId)) return null;
  // Rango máximo de un año para proteger el servidor.
  if (sumarDias(desde, 366) < hasta) return null;
  return { desde, hasta, estado, puntualidad, staffId };
}

/**
 * Carga los datos del rango con margen (turnos nocturnos y entradas hasta 2 h
 * antes del turno) y calcula el reporte con un corte único de tiempo.
 */
export async function reporteFiltrado(filtros: Filtros) {
  const corte = new Date();
  const sb = supabaseService();
  const ini = inicioDiaLima(sumarDias(filtros.desde, -1)).toISOString();
  const fin = inicioDiaLima(sumarDias(filtros.hasta, 2)).toISOString();

  const [staff, shifts, periods] = await Promise.all([
    todas<StaffRow>((a, b) => sb.from("staff").select("id,username,display_name,role,active").order("id").range(a, b)),
    todas<ShiftRow>((a, b) =>
      sb.from("shifts").select("id,staff_id,starts_at,ends_at,grace_minutes").gte("starts_at", ini).lt("starts_at", fin).order("id").range(a, b),
    ),
    todas<PeriodRow>((a, b) =>
      sb.from("periods").select(COLS_PERIODO).gte("entered_at", ini).lt("entered_at", fin).order("id").range(a, b),
    ),
  ]);
  // Turnos referenciados por tramos que quedaron fuera de la ventana inicial.
  const faltantes = [...new Set(periods.map((p) => p.shift_id).filter((id): id is string => !!id && !shifts.some((s) => s.id === id)))];
  if (faltantes.length) {
    const { data } = await sb.from("shifts").select("id,staff_id,starts_at,ends_at,grace_minutes").in("id", faltantes);
    shifts.push(...(data ?? []));
  }
  const ids = periods.map((p) => p.id);
  const receipts: ReceiptRow[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const lote = ids.slice(i, i + 200);
    receipts.push(
      ...(await todas<ReceiptRow>((a, b) =>
        sb.from("receipts").select("staff_id,request_id,period_id,kind,marked_at,distance_m").in("period_id", lote).order("request_id").range(a, b),
      )),
    );
  }
  return { reporte: construirReporte({ staff, shifts, periods, receipts }, filtros, corte), staff };
}

/** Personas con tramo abierto ahora mismo (independiente de los filtros). */
export async function presentesAhora() {
  const sb = supabaseService();
  const { data, error } = await sb
    .from("periods")
    .select("id,staff_id,entered_at,staff:staff_id(display_name,username)")
    .is("exited_at", null)
    .order("entered_at");
  if (error) throw new Error("CONSULTA_FALLIDA");
  return (data ?? []).map((p: any) => ({
    tramoId: p.id as string,
    staffId: p.staff_id as string,
    nombre: (p.staff?.display_name ?? "") as string,
    usuario: (p.staff?.username ?? "") as string,
    desde: p.entered_at as string,
  }));
}
