import "server-only";
import { supabaseService } from "@/lib/supabase/server";
import { construirReporte, type DeviceChangeRow, type Filtros, type ReceiptRow, type StaffRow } from "@/lib/domain/report";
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

export function leerFiltros(sp: URLSearchParams): Filtros | null {
  const hoy = fechaClaveLima(new Date());
  const desde = sp.get("desde") || hoy;
  const hasta = sp.get("hasta") || desde;
  const alerta = (sp.get("alerta") || "todas") as Filtros["alerta"];
  const staffId = sp.get("trabajador") || undefined;
  if (!esClaveFecha(desde) || !esClaveFecha(hasta) || desde > hasta) return null;
  if (!["todas", "sospechosas"].includes(alerta)) return null;
  if (staffId && !/^[0-9a-f-]{36}$/i.test(staffId)) return null;
  // Rango máximo de un año para proteger el servidor.
  if (sumarDias(desde, 366) < hasta) return null;
  return { desde, hasta, alerta, staffId };
}

/** Llegadas y cambios de dispositivo del rango (días de Lima) con un corte único de tiempo. */
export async function reporteFiltrado(filtros: Filtros) {
  const corte = new Date();
  const sb = supabaseService();
  const ini = inicioDiaLima(filtros.desde).toISOString();
  const fin = inicioDiaLima(sumarDias(filtros.hasta, 1)).toISOString();

  const [staff, receipts, cambios] = await Promise.all([
    todas<StaffRow>((a, b) => sb.from("staff").select("id,username,display_name,role,active").order("id").range(a, b)),
    todas<ReceiptRow>((a, b) =>
      sb
        .from("receipts")
        .select("staff_id,request_id,marked_at,distance_m,ip,user_agent,flagged,flag_reason")
        .eq("kind", "in")
        .gte("marked_at", ini)
        .lt("marked_at", fin)
        .order("request_id")
        .range(a, b),
    ),
    todas<DeviceChangeRow>((a, b) =>
      sb
        .from("device_changes")
        .select("id,staff_id,changed_at,from_device,ip,user_agent")
        .gte("changed_at", ini)
        .lt("changed_at", fin)
        .order("id")
        .range(a, b),
    ),
  ]);
  return { reporte: construirReporte({ staff, receipts, cambios }, filtros, corte), staff };
}
