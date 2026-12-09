import type { NextRequest } from "next/server";
import { z } from "zod";
import { aliasAEmail, USUARIO_RE } from "@/lib/env";
import { fail, ipCliente, leerJson, ok, verificarOrigen } from "@/lib/http";
import { permitir } from "@/lib/rate-limit";
import { supabaseAuth, supabaseService } from "@/lib/supabase/server";

const Esquema = z.object({
  usuario: z.string().trim().toLowerCase().max(32),
  contrasena: z.string().min(1).max(200),
});

const GENERICO = "Usuario o contraseña incorrectos.";

export async function POST(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const cuerpo = Esquema.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", GENERICO);
  const { usuario, contrasena } = cuerpo.data;

  const ip = ipCliente(req);
  if (!permitir(`login:ip:${ip}`, 20, 15 * 60_000) || !permitir(`login:u:${usuario}`, 8, 15 * 60_000)) {
    return fail(429, "DEMASIADOS_INTENTOS", "Demasiados intentos. Espera unos minutos.");
  }
  if (!USUARIO_RE.test(usuario)) return fail(401, "CREDENCIALES", GENERICO);

  const sb = await supabaseAuth();
  const { data, error } = await sb.auth.signInWithPassword({ email: aliasAEmail(usuario), password: contrasena });
  if (error || !data.user) return fail(401, "CREDENCIALES", GENERICO);

  const { data: perfil } = await supabaseService().from("staff").select("role,active").eq("id", data.user.id).maybeSingle();
  if (!perfil || !perfil.active) {
    await sb.auth.signOut();
    return fail(401, "CREDENCIALES", GENERICO);
  }
  return ok({ rol: perfil.role, destino: perfil.role === "admin" ? "/admin" : "/mi-asistencia" });
}

export async function DELETE(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const sb = await supabaseAuth();
  await sb.auth.signOut();
  return ok({ ok: true });
}
