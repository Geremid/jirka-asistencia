import type { NextRequest } from "next/server";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { errorRpc, fail, leerJson, ok, verificarOrigen } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";
import { esClaveFecha, fechaClaveLima, inicioDiaLima, paredLimaAInstante, sumarDias } from "@/lib/domain/time";

export async function GET(req: NextRequest) {
  const { error } = await exigir("admin");
  if (error) return error;
  const sp = req.nextUrl.searchParams;
  const desde = sp.get("desde") || fechaClaveLima(new Date());
  const hasta = sp.get("hasta") || sumarDias(desde, 13);
  if (!esClaveFecha(desde) || !esClaveFecha(hasta) || desde > hasta) return fail(400, "DATOS_INVALIDOS", "Rango inválido.");
  const { data, error: e } = await supabaseService()
    .from("shifts")
    .select("id,staff_id,starts_at,ends_at,grace_minutes,staff:staff_id(display_name,username)")
    .gte("starts_at", inicioDiaLima(desde).toISOString())
    .lt("starts_at", inicioDiaLima(sumarDias(hasta, 1)).toISOString())
    .order("starts_at")
    .limit(1000);
  if (e) return fail(500, "ERROR_INTERNO", "No pudimos cargar los turnos.");
  return ok({
    turnos: (data ?? []).map((t: any) => ({
      id: t.id,
      staffId: t.staff_id,
      nombre: t.staff?.display_name ?? "",
      inicio: t.starts_at,
      fin: t.ends_at,
      tolerancia: t.grace_minutes,
    })),
  });
}

const Alta = z.object({
  trabajador: z.uuid(),
  inicio: z.string(), // YYYY-MM-DDTHH:mm en hora de Lima
  fin: z.string(),
  tolerancia: z.number().int().min(0).max(120).default(0),
});

export async function POST(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const { actor, error } = await exigir("admin");
  if (error) return error;
  const cuerpo = Alta.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", "Datos inválidos.");
  const inicio = paredLimaAInstante(cuerpo.data.inicio);
  const fin = paredLimaAInstante(cuerpo.data.fin);
  if (!inicio || !fin || fin <= inicio) return fail(400, "DATOS_INVALIDOS", "El fin debe ser posterior al inicio.");
  if (fin.getTime() - inicio.getTime() > 24 * 3600_000) return fail(400, "DATOS_INVALIDOS", "Un turno no puede durar más de 24 horas.");

  // La función bloquea la fila del trabajador: altas simultáneas se serializan.
  const { data, error: e } = await supabaseService().rpc("admin_create_shift", {
    p_actor: actor.id,
    p_staff: cuerpo.data.trabajador,
    p_start: inicio.toISOString(),
    p_end: fin.toISOString(),
    p_grace: cuerpo.data.tolerancia,
  });
  if (e) return errorRpc(e);
  return ok({ id: data }, 201);
}
