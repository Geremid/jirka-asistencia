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

  const [deHoy, ultima] = await Promise.all([
    sb
      .from("receipts")
      .select("marked_at")
      .eq("staff_id", actor.id)
      .gte("marked_at", inicioDiaLima(hoy).toISOString())
      .lt("marked_at", inicioDiaLima(sumarDias(hoy, 1)).toISOString())
      .order("marked_at")
      .limit(1)
      .maybeSingle(),
    sb.from("receipts").select("marked_at").eq("staff_id", actor.id).order("marked_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  return ok({
    nombre: actor.displayName,
    usuario: actor.username,
    horaServidor: ahora.toISOString(),
    llegadaHoy: deHoy.data?.marked_at ?? null,
    ultimaLlegada: ultima.data?.marked_at ?? null,
  });
}
