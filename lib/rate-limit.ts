import "server-only";

/**
 * Límite de intentos en memoria (ventana deslizante por clave).
 * Suficiente para una sola instancia; en despliegues con varias instancias
 * conviene moverlo a un almacén compartido (p. ej. Upstash/Redis).
 */
const buckets = new Map<string, number[]>();

export function permitir(clave: string, max: number, ventanaMs: number): boolean {
  const ahora = Date.now();
  const lista = (buckets.get(clave) ?? []).filter((t) => ahora - t < ventanaMs);
  if (lista.length >= max) {
    buckets.set(clave, lista);
    return false;
  }
  lista.push(ahora);
  buckets.set(clave, lista);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.every((t) => ahora - t >= ventanaMs)) buckets.delete(k);
  }
  return true;
}
