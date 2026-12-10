import { redirect } from "next/navigation";
import { obtenerActor } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Inicio() {
  const actor = await obtenerActor();
  if (!actor || !actor.active) redirect("/ingresar");
  if (!actor.dispositivoVigente) redirect("/ingresar?otro=1");
  redirect(actor.role === "admin" ? "/admin" : "/mi-asistencia");
}
