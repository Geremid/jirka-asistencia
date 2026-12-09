import type { NextRequest } from "next/server";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { errorRpc, fail, leerJson, ok, verificarOrigen } from "@/lib/http";
import { permitir } from "@/lib/rate-limit";
import { supabaseService } from "@/lib/supabase/server";

const Esquema = z
  .object({
    requestId: z.uuid(),
    accion: z.enum(["entrada", "salida"]),
    latitud: z.number().finite().min(-90).max(90),
    longitud: z.number().finite().min(-180).max(180),
  })
  .strict(); // El cliente no envía UID, hora, radio ni distancia.

export async function POST(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const { actor, error } = await exigir("employee");
  if (error) return error;
  if (!permitir(`marca:${actor.id}`, 12, 60_000)) return fail(429, "DEMASIADOS_INTENTOS", "Demasiados intentos. Espera un momento.");

  const cuerpo = Esquema.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", "Datos inválidos.");
  const { requestId, accion, latitud, longitud } = cuerpo.data;

  const { data, error: rpcError } = await supabaseService().rpc("mark_attendance", {
    p_actor: actor.id, // derivado de la sesión, nunca del cuerpo
    p_kind: accion === "entrada" ? "in" : "out",
    p_request: requestId,
    p_lat: latitud,
    p_lon: longitud,
  });
  if (rpcError) return errorRpc(rpcError);
  const fila = Array.isArray(data) ? data[0] : data;
  return ok({
    requestId: fila.request_id,
    tramoId: fila.period_id,
    accion: fila.kind === "in" ? "entrada" : "salida",
    horaOficial: new Date(fila.marked_at).toISOString(),
  });
}
