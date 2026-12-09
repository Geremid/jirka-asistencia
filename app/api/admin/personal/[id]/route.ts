import type { NextRequest } from "next/server";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { fail, leerJson, ok, verificarOrigen } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";

const Cambio = z
  .object({
    activo: z.boolean().optional(),
    contrasena: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(72).optional(),
    nombre: z.string().trim().min(1).max(80).optional(),
  })
  .refine((v) => v.activo !== undefined || v.contrasena !== undefined || v.nombre !== undefined, "Nada que cambiar.");

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const { actor, error } = await exigir("admin");
  if (error) return error;
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(400, "DATOS_INVALIDOS", "Identificador inválido.");
  const cuerpo = Cambio.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", cuerpo.error.issues[0]?.message ?? "Datos inválidos.");
  const sb = supabaseService();

  const { data: objetivo } = await sb.from("staff").select("id,role,active").eq("id", id).maybeSingle();
  if (!objetivo) return fail(404, "NO_ENCONTRADO", "No existe ese trabajador.");

  const { activo, contrasena, nombre } = cuerpo.data;
  if (activo === false && objetivo.role === "admin" && objetivo.active) {
    const { count } = await sb.from("staff").select("id", { count: "exact", head: true }).eq("role", "admin").eq("active", true);
    if ((count ?? 0) <= 1) return fail(409, "ULTIMO_ADMIN", "No puedes desactivar al último administrador activo.");
    if (id === actor.id) return fail(409, "AUTO_BAJA", "No puedes desactivar tu propia cuenta.");
  }

  if (contrasena) {
    const { error: e } = await sb.auth.admin.updateUserById(id, { password: contrasena });
    if (e) return fail(500, "ERROR_INTERNO", "No pudimos cambiar la contraseña.");
  }
  if (activo !== undefined) {
    // Baja lógica: se conservan los registros; además se bloquea el inicio de sesión.
    await sb.auth.admin.updateUserById(id, { ban_duration: activo ? "none" : "876000h" });
  }
  const cambios: Record<string, unknown> = {};
  if (activo !== undefined) cambios.active = activo;
  if (nombre !== undefined) cambios.display_name = nombre;
  if (Object.keys(cambios).length) {
    const { error: e } = await sb.from("staff").update(cambios).eq("id", id);
    if (e) return fail(500, "ERROR_INTERNO", "No pudimos actualizar el trabajador.");
  }
  return ok({ ok: true });
}
