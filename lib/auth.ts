import "server-only";
import { supabaseAuth, supabaseService } from "@/lib/supabase/server";
import { fail } from "@/lib/http";
import type { Rol } from "@/lib/domain/report";

export interface Actor {
  id: string;
  username: string;
  displayName: string;
  role: Rol;
  active: boolean;
}

/** Valida la sesión con Auth getUser() (no confía en la cookie) y carga el perfil. */
export async function obtenerActor(): Promise<Actor | null> {
  const sb = await supabaseAuth();
  const { data, error } = await sb.auth.getUser();
  if (error || !data.user) return null;
  const { data: perfil } = await supabaseService()
    .from("staff")
    .select("id,username,display_name,role,active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!perfil) return null;
  return {
    id: perfil.id,
    username: perfil.username,
    displayName: perfil.display_name,
    role: perfil.role,
    active: perfil.active,
  };
}

type Resultado = { actor: Actor; error?: undefined } | { actor?: undefined; error: Response };

/** Exige sesión válida, cuenta activa y (opcionalmente) un rol. */
export async function exigir(rol?: Rol): Promise<Resultado> {
  const actor = await obtenerActor();
  if (!actor) return { error: fail(401, "SESION_VENCIDA", "Tu sesión venció. Ingresa otra vez.") };
  if (!actor.active) return { error: fail(403, "CUENTA_INACTIVA", "Tu cuenta está desactivada.") };
  if (rol && actor.role !== rol) return { error: fail(403, "ROL_INVALIDO", "No tienes permiso para esta sección.") };
  return { actor };
}
