import type { NextRequest } from "next/server";
import { exigir } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";
import { fechaClaveLima } from "@/lib/domain/time";

const POR_PAGINA = 20;

/** Historial de llegadas del propio trabajador. */
export async function GET(req: NextRequest) {
  const { actor, error } = await exigir("employee");
  if (error) return error;
  const pagina = Math.max(1, Number(req.nextUrl.searchParams.get("pagina") || 1) | 0);
  const desde = (pagina - 1) * POR_PAGINA;
  const { data, count, error: e } = await supabaseService()
    .from("receipts")
    .select("request_id,marked_at", { count: "exact" })
    .eq("staff_id", actor.id)
    .order("marked_at", { ascending: false })
    .range(desde, desde + POR_PAGINA - 1);
  if (e) return fail(500, "ERROR_INTERNO", "No pudimos cargar tu historial.");
  return ok({
    pagina,
    porPagina: POR_PAGINA,
    total: count ?? 0,
    llegadas: (data ?? []).map((r) => ({ id: r.request_id, fecha: fechaClaveLima(r.marked_at), hora: r.marked_at })),
  });
}
