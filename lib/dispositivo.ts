/**
 * Identificador del dispositivo: un valor al azar guardado en una cookie
 * httpOnly del navegador. La cuenta solo funciona en el último dispositivo
 * que inició sesión; los cambios quedan en device_changes.
 */
export const COOKIE_DISPOSITIVO = "jirka_disp";
export const DISPOSITIVO_RE = /^[A-Za-z0-9_-]{22,64}$/;

export function nuevoDispositivo(): string {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const opcionesCookie = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 400,
};

/** Nombre legible del dispositivo a partir del navegador (para el panel). */
export function describirDispositivo(ua: string | null | undefined): string {
  if (!ua) return "Desconocido";
  const so = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Otro";
  const modelo = ua.match(/Android [\d.]+; ([^;)]+?)(?: Build|\))/)?.[1]?.trim();
  const nav = /EdgA?\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Navegador";
  return [so, modelo && modelo !== "K" ? modelo : null, nav].filter(Boolean).join(" · ");
}
