import type { NextRequest } from "next/server";
import { z } from "zod";
import { aliasAEmail, USUARIO_RE } from "@/lib/env";
import { fail, ipCliente, leerJson, ok, verificarOrigen } from "@/lib/http";
import { permitir } from "@/lib/rate-limit";
import { supabaseAuth, supabaseService } from "@/lib/supabase/server";
import { COOKIE_DISPOSITIVO, DISPOSITIVO_RE, nuevoDispositivo, opcionesCookie } from "@/lib/dispositivo";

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

  // Una sesión por cuenta: este dispositivo pasa a ser el activo y el anterior queda fuera.
  const previo = req.cookies.get(COOKIE_DISPOSITIVO)?.value;
  const dispositivo = previo && DISPOSITIVO_RE.test(previo) ? previo : nuevoDispositivo();
  const { error: e } = await supabaseService().rpc("register_device", {
    p_actor: data.user.id,
    p_device: dispositivo,
    p_ip: ip,
    p_ua: req.headers.get("user-agent") ?? "",
  });
  if (e) {
    await sb.auth.signOut();
    return fail(500, "ERROR_INTERNO", "No pudimos iniciar sesión. Intenta otra vez.");
  }
  await sb.auth.signOut({ scope: "others" }); // revoca las sesiones de otros dispositivos

  const res = ok({ rol: perfil.role, destino: perfil.role === "admin" ? "/admin" : "/mi-asistencia" });
  res.cookies.set(COOKIE_DISPOSITIVO, dispositivo, opcionesCookie);
  return res;
}

export async function DELETE(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const sb = await supabaseAuth();
  await sb.auth.signOut();
  return ok({ ok: true });
}
