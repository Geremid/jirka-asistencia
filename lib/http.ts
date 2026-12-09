import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";

export const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status, headers: NO_STORE });
}

export function fail(status: number, codigo: string, mensaje: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ codigo, mensaje, ...extra }, { status, headers: NO_STORE });
}

/** Mutaciones con cookies: el Origin debe ser exactamente el de la app. */
export function verificarOrigen(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin || origin.replace(/\/$/, "") !== env.appOrigin) {
    return fail(403, "ORIGEN_INVALIDO", "Origen no permitido.");
  }
  return null;
}

export function ipCliente(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

export async function leerJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

/** Traduce los códigos que lanzan las funciones SQL a respuestas HTTP. */
export function errorRpc(error: { message?: string; details?: string | null } | null) {
  const code = error?.message ?? "";
  switch (code) {
    case "FORBIDDEN":
      return fail(403, code, "No tienes permiso para esta acción.");
    case "INVALID_INPUT":
      return fail(400, code, "Datos inválidos.");
    case "KEY_CONFLICT":
      return fail(409, code, "Este intento ya se usó para otra acción.");
    case "ALREADY_IN":
      return fail(409, code, "Ya tienes una entrada abierta.");
    case "NO_OPEN_PERIOD":
      return fail(409, code, "No tienes una entrada abierta.");
    case "OUTSIDE_RADIUS": {
      const distancia = Number(error?.details);
      return fail(422, code, "Fuera del radio permitido.", { distanciaM: Number.isFinite(distancia) ? distancia : null });
    }
    case "VENUE_UNSET":
      return fail(503, code, "El local no tiene ubicación configurada. No se registró la marca.");
    case "NOT_FOUND":
      return fail(404, code, "No encontrado.");
    case "ALREADY_CLOSED":
      return fail(409, code, "Ese tramo ya fue cerrado.");
    case "INVALID_CORRECTION":
      return fail(400, code, "Hora efectiva o motivo inválidos.");
    case "SHIFT_OVERLAP":
      return fail(409, code, "El turno se superpone con otro del mismo trabajador.");
    default:
      // No registrar el cuerpo ni coordenadas: solo el código.
      console.error("rpc_error", code || "desconocido");
      return fail(500, "ERROR_INTERNO", "Ocurrió un error. Intenta otra vez.");
  }
}
