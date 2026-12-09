import { exigir } from "@/lib/auth";
import { ok } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";

export async function GET() {
  const { actor, error } = await exigir("employee");
  if (error) return error;
  const sb = supabaseService();
  const ahora = new Date();

  const [abierto, ultima] = await Promise.all([
    sb.from("periods").select("id,entered_at").eq("staff_id", actor.id).is("exited_at", null).maybeSingle(),
    sb.from("receipts").select("kind,marked_at").eq("staff_id", actor.id).order("marked_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  return ok({
    nombre: actor.displayName,
    usuario: actor.username,
    horaServidor: ahora.toISOString(),
    estado: abierto.data ? "dentro" : "fuera",
    accionDisponible: abierto.data ? "salida" : "entrada",
    tramoAbierto: abierto.data ? { id: abierto.data.id, desde: abierto.data.entered_at } : null,
    ultimaMarca: ultima.data ? { accion: ultima.data.kind === "in" ? "entrada" : "salida", hora: ultima.data.marked_at } : null,
  });
}
