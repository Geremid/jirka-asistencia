import "server-only";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Falta la variable de entorno ${name}`);
  return v;
}

export const env = {
  get supabaseUrl() { return req("NEXT_PUBLIC_SUPABASE_URL"); },
  get publishableKey() { return req("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"); },
  get serviceKey() { return req("SUPABASE_SERVICE_ROLE_KEY"); },
  get appOrigin() { return req("APP_ORIGIN").replace(/\/$/, ""); },
};

/** Dominio interno: el alias de usuario nunca expone correos personales. */
export const DOMINIO_ALIAS = "staff.jirka.invalid";
export const aliasAEmail = (usuario: string) => `${usuario}@${DOMINIO_ALIAS}`;
export const USUARIO_RE = /^[a-z0-9._-]{3,32}$/;
