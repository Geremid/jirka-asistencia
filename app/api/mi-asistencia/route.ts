import { exigir } from "@/lib/auth";
import { ok } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";
import { fechaClaveLima, inicioDiaLima, sumarDias } from "@/lib/domain/time";

export async function GET() {
  const { actor, error } = await exigir("employee");
  if (error) return error;
  const sb = supabaseService();
  const ahora = new Date();
  const hoy = fechaClaveLima(ahora);

  const [abierto, ultima, turnos] = await Promise.all([
    sb.from("periods").select("id,entered_at,shift_id").eq("staff_id", actor.id).is("exited_at", null).maybeSingle(),
    sb.from("receipts").select("kind,marked_at").eq("staff_id", actor.id).order("marked_at", { ascending: false }).limit(1).maybeSingle(),
    sb
      .from("shifts")
      .select("id,starts_at,ends_at,grace_minutes")
      .eq("staff_id", actor.id)
      .gt("ends_at", ahora.toISOString())
      .lt("starts_at", inicioDiaLima(sumarDias(hoy, 1)).toISOString())
      .order("starts_at")
      .limit(3),
  ]);

  return ok({
    nombre: actor.displayName,
    usuario: actor.username,
    horaServidor: ahora.toISOString(),
    estado: abierto.data ? "dentro" : "fuera",
    accionDisponible: abierto.data ? "salida" : "entrada",
    tramoAbierto: abierto.data ? { id: abierto.data.id, desde: abierto.data.entered_at, conTurno: !!abierto.data.shift_id } : null,
    ultimaMarca: ultima.data ? { accion: ultima.data.kind === "in" ? "entrada" : "salida", hora: ultima.data.marked_at } : null,
    turnosHoy: (turnos.data ?? []).map((t) => ({ id: t.id, inicio: t.starts_at, fin: t.ends_at, tolerancia: t.grace_minutes })),
  });
}
