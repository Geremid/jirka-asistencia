// Cliente de servicio para scripts locales. Lee .env.local vía `node --env-file`.
import { createClient } from "@supabase/supabase-js";

export function servicio() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local");
    process.exit(1);
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const alias = (u) => `${u}@staff.jirka.invalid`;

/** Crea (o reutiliza) un usuario de Auth y su perfil. Reintentable. */
export async function asegurarCuenta(sb, { usuario, nombre, rol, contrasena }) {
  const email = alias(usuario);
  let uid;
  const { data, error } = await sb.auth.admin.createUser({ email, password: contrasena, email_confirm: true });
  if (data?.user) uid = data.user.id;
  else {
    for (let page = 1; !uid && page <= 50; page++) {
      const { data: l } = await sb.auth.admin.listUsers({ page, perPage: 200 });
      uid = l?.users.find((u) => u.email === email)?.id;
      if (!l || l.users.length < 200) break;
    }
    if (!uid) throw new Error(`No se pudo crear ${usuario}: ${error?.message}`);
    await sb.auth.admin.updateUserById(uid, { password: contrasena });
  }
  const { error: e } = await sb.from("staff").upsert({ id: uid, username: usuario, display_name: nombre, role: rol, active: true }, { onConflict: "id" });
  if (e) throw new Error(`Perfil ${usuario}: ${e.message}`);
  return uid;
}
