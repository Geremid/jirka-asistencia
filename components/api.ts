"use client";

export class ErrorApi extends Error {
  constructor(public status: number, public codigo: string, mensaje: string, public datos: Record<string, unknown> = {}) {
    super(mensaje);
  }
}

/** fetch JSON con manejo uniforme de errores y redirección si la sesión venció. */
export async function api<T>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(url, {
    ...rest,
    cache: "no-store",
    credentials: "same-origin",
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.startsWith("/api/sesion")) {
    const otro = data.codigo === "OTRO_DISPOSITIVO" || data.codigo === "OTHER_DEVICE";
    window.location.href = otro ? "/ingresar?otro=1" : "/ingresar?vencida=1";
  }
  if (!res.ok) throw new ErrorApi(res.status, data.codigo ?? "ERROR", data.mensaje ?? "Ocurrió un error.", data);
  return data as T;
}
