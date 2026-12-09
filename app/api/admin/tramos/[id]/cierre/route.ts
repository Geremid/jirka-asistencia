import type { NextRequest } from "next/server";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { errorRpc, fail, leerJson, ok, verificarOrigen } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";
import { paredLimaAInstante } from "@/lib/domain/time";

const Cierre = z.object({
  horaEfectiva: z.string(), // YYYY-MM-DDTHH:mm en hora de Lima
  motivo: z.string().trim().min(5, "El motivo debe tener al menos 5 caracteres.").max(300),
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const { actor, error } = await exigir("admin");
  if (error) return error;
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(400, "DATOS_INVALIDOS", "Tramo inválido.");
  const cuerpo = Cierre.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", cuerpo.error.issues[0]?.message ?? "Datos inválidos.");
  const hora = paredLimaAInstante(cuerpo.data.horaEfectiva);
  if (!hora) return fail(400, "DATOS_INVALIDOS", "Hora efectiva inválida.");

  const { error: e } = await supabaseService().rpc("admin_close", {
    p_actor: actor.id,
    p_period: id,
    p_exit: hora.toISOString(),
    p_reason: cuerpo.data.motivo,
  });
  if (e) return errorRpc(e);
  return ok({ ok: true });
}
