import type { NextRequest } from "next/server";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { COOKIE_DISPOSITIVO } from "@/lib/dispositivo";
import { errorRpc, fail, ipCliente, leerJson, ok, verificarOrigen } from "@/lib/http";
import { permitir } from "@/lib/rate-limit";
import { supabaseService } from "@/lib/supabase/server";

const Esquema = z
  .object({
    requestId: z.uuid(),
    latitud: z.number().finite().min(-90).max(90),
    longitud: z.number().finite().min(-180).max(180),
  })
  .strict(); // El cliente no envía UID, hora, radio, distancia, IP ni dispositivo.

/** Marca la llegada del día. IP y dispositivo los toma el servidor. */
export async function POST(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const { actor, error } = await exigir("employee");
  if (error) return error;
  if (!permitir(`marca:${actor.id}`, 12, 60_000)) return fail(429, "DEMASIADOS_INTENTOS", "Demasiados intentos. Espera un momento.");

  const cuerpo = Esquema.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", "Datos inválidos.");
  const { requestId, latitud, longitud } = cuerpo.data;

  const { data, error: rpcError } = await supabaseService().rpc("mark_arrival", {
    p_actor: actor.id, // derivado de la sesión, nunca del cuerpo
    p_request: requestId,
    p_lat: latitud,
    p_lon: longitud,
    p_ip: ipCliente(req),
    p_device: req.cookies.get(COOKIE_DISPOSITIVO)?.value ?? null,
    p_ua: req.headers.get("user-agent") ?? "",
  });
  if (rpcError) return errorRpc(rpcError);
  const fila = Array.isArray(data) ? data[0] : data;
  return ok({ requestId: fila.request_id, horaOficial: new Date(fila.marked_at).toISOString() });
}
