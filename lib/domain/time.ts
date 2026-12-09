/**
 * Utilidades de hora para America/Lima.
 * Perú no aplica horario de verano desde 1994, así que el desplazamiento es fijo
 * (UTC−5). Usarlo de forma explícita hace que panel, Excel y pruebas coincidan
 * sin depender de la zona horaria del servidor ni del navegador.
 */
export const ZONA = "America/Lima";
const OFFSET_MS = -5 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, "0");

function toDate(v: Date | string | number): Date {
  return v instanceof Date ? v : new Date(v);
}

/** Desplaza un instante a "hora de pared" de Lima (los campos UTC son los locales). */
export function aParedLima(v: Date | string | number): Date {
  return new Date(toDate(v).getTime() + OFFSET_MS);
}

/** Fecha local de Lima en formato ISO YYYY-MM-DD (clave de fecha operativa). */
export function fechaClaveLima(v: Date | string | number): string {
  const d = aParedLima(v);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** dd/mm/aaaa */
export function fechaLima(v: Date | string | number): string {
  const d = aParedLima(v);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

/** HH:mm en reloj de 24 horas. */
export function horaLima(v: Date | string | number): string {
  const d = aParedLima(v);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** dd/mm/aaaa HH:mm */
export function fechaHoraLima(v: Date | string | number): string {
  return `${fechaLima(v)} ${horaLima(v)}`;
}

/** Convierte YYYY-MM-DD (clave) a dd/mm/aaaa. */
export function claveADisplay(clave: string): string {
  const [y, m, d] = clave.split("-");
  return `${d}/${m}/${y}`;
}

/** Interpreta "YYYY-MM-DDTHH:mm" como hora de pared de Lima y devuelve el instante. */
export function paredLimaAInstante(valor: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(valor);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number) as unknown as number[];
  const ms = Date.UTC(y, mo - 1, d, h, mi, s || 0) - OFFSET_MS;
  const out = new Date(ms);
  // Rechaza fechas imposibles (31/02, 25:00, ...).
  return fechaHoraClave(out) === valor.slice(0, 16) ? out : null;
}

/** Instante a "YYYY-MM-DDTHH:mm" en Lima (para inputs datetime-local). */
export function fechaHoraClave(v: Date | string | number): string {
  const d = aParedLima(v);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** Inicio (00:00 Lima) del día indicado por la clave YYYY-MM-DD. */
export function inicioDiaLima(clave: string): Date {
  const [y, m, d] = clave.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - OFFSET_MS);
}

export function sumarDias(clave: string, dias: number): string {
  const [y, m, d] = clave.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + dias));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function esClaveFecha(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  return sumarDias(v, 0) === v;
}

/** Horas y minutos completos; admite acumulados mayores a 24 h. */
export function formatoDuracion(segundos: number): string {
  const totalMin = Math.floor(Math.max(0, segundos) / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h} h ${pad(m)} min`;
}

export function segundosDesde(v: Date | string | number, ahora: Date = new Date()): number {
  return Math.max(0, Math.floor((ahora.getTime() - toDate(v).getTime()) / 1000));
}
