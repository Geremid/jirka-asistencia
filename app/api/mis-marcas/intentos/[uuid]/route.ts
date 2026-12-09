import type { NextRequest } from "next/server";
import { exigir } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ uuid: string }> }) {
  const { actor, error } = await exigir("employee");
  if (error) return error;
  const { uuid } = await ctx.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid)) return fail(400, "DATOS_INVALIDOS", "Intento inválido.");
  const { data } = await supabaseService()
    .from("receipts")
    .select("request_id,period_id,kind,marked_at")
    .eq("staff_id", actor.id) // siempre filtrado por el UID de la sesión
    .eq("request_id", uuid)
    .maybeSingle();
  if (!data) return fail(404, "NO_REGISTRADO", "Ese intento no se registró.");
  return ok({
    requestId: data.request_id,
    tramoId: data.period_id,
    accion: data.kind === "in" ? "entrada" : "salida",
    horaOficial: new Date(data.marked_at).toISOString(),
  });
}
