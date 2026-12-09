import type { NextRequest } from "next/server";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { aliasAEmail, USUARIO_RE } from "@/lib/env";
import { fail, leerJson, ok, verificarOrigen } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";

export async function GET() {
  const { error } = await exigir("admin");
  if (error) return error;
  const { data, error: e } = await supabaseService()
    .from("staff")
    .select("id,username,display_name,role,active")
    .order("active", { ascending: false })
    .order("display_name");
  if (e) return fail(500, "ERROR_INTERNO", "No pudimos cargar el personal.");
  return ok({ personal: data });
}

const Alta = z.object({
  usuario: z.string().trim().toLowerCase().regex(USUARIO_RE, "Usuario: 3 a 32 caracteres a-z, 0-9, punto, guion o guion bajo."),
  nombre: z.string().trim().min(1).max(80),
  rol: z.enum(["employee", "admin"]),
  contrasena: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(72),
});

/** Busca un usuario de Auth por correo (para que el alta sea reintentable). */
async function buscarAuthPorEmail(email: string) {
  const sb = supabaseService();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return null;
    const u = data.users.find((x) => x.email?.toLowerCase() === email);
    if (u) return u;
    if (data.users.length < 200) return null;
  }
  return null;
}

export async function POST(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const { error } = await exigir("admin");
  if (error) return error;
  const cuerpo = Alta.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", cuerpo.error.issues[0]?.message ?? "Datos inválidos.");
  const { usuario, nombre, rol, contrasena } = cuerpo.data;
  const sb = supabaseService();

  const { data: existente } = await sb.from("staff").select("id").eq("username", usuario).maybeSingle();
  if (existente) return fail(409, "USUARIO_EXISTE", "Ese usuario ya existe.");

  const email = aliasAEmail(usuario);
  let uid: string | null = null;
  const creado = await sb.auth.admin.createUser({ email, password: contrasena, email_confirm: true, user_metadata: { username: usuario } });
  if (creado.data.user) {
    uid = creado.data.user.id;
  } else {
    // Reintento: el usuario de Auth ya existe pero no tiene perfil. Se reutiliza.
    const previo = await buscarAuthPorEmail(email);
    if (!previo) return fail(500, "ERROR_INTERNO", "No pudimos crear la cuenta.");
    uid = previo.id;
    await sb.auth.admin.updateUserById(uid, { password: contrasena, ban_duration: "none" });
  }
  const { error: e } = await sb.from("staff").upsert({ id: uid, username: usuario, display_name: nombre, role: rol, active: true }, { onConflict: "id" });
  if (e) return fail(409, "USUARIO_EXISTE", "No pudimos registrar el perfil (¿usuario repetido?).");
  return ok({ id: uid, usuario, nombre, rol }, 201);
}
