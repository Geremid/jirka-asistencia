import type { NextRequest } from "next/server";
import { exigir } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";
import { COLS_PERIODO } from "@/lib/datos";
import { segundosEntre } from "@/lib/domain/report";
import { fechaClaveLima } from "@/lib/domain/time";

const POR_PAGINA = 20;

export async function GET(req: NextRequest) {
  const { actor, error } = await exigir("employee");
  if (error) return error;
  const pagina = Math.max(1, Number(req.nextUrl.searchParams.get("pagina") || 1) | 0);
  const sb = supabaseService();
  const desde = (pagina - 1) * POR_PAGINA;
  const { data, count, error: e } = await sb
    .from("periods")
    .select(`${COLS_PERIODO},shift:shift_id(starts_at)`, { count: "exact" })
    .eq("staff_id", actor.id)
    .order("entered_at", { ascending: false })
    .range(desde, desde + POR_PAGINA - 1);
  if (e) return fail(500, "ERROR_INTERNO", "No pudimos cargar tu historial.");

  const { data: abiertos } = await sb.from("periods").select("id").eq("staff_id", actor.id).is("exited_at", null);
  return ok({
    pagina,
    porPagina: POR_PAGINA,
    total: count ?? 0,
    pendientes: abiertos?.length ?? 0,
    tramos: (data ?? []).map((p: any) => ({
      id: p.id,
      fechaOperativa: fechaClaveLima(p.shift?.starts_at ?? p.entered_at),
      entrada: p.entered_at,
      salida: p.exited_at,
      segundos: p.exited_at ? segundosEntre(p.entered_at, p.exited_at) : 0,
      estado: p.exited_at ? "cerrado" : "abierto",
      regularizado: p.close_source === "admin",
      conTurno: !!p.shift_id,
    })),
  });
}
