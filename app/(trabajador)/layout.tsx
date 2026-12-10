import { redirect } from "next/navigation";
import { obtenerActor } from "@/lib/auth";
import { Cabecera } from "@/components/Cabecera";

export const dynamic = "force-dynamic";

export default async function LayoutTrabajador({ children }: { children: React.ReactNode }) {
  const actor = await obtenerActor();
  if (!actor || !actor.active) redirect("/ingresar");
  if (!actor.dispositivoVigente) redirect("/ingresar?otro=1");
  if (actor.role === "admin") redirect("/admin");
  return (
    <>
      <Cabecera
        nombre={actor.displayName}
        enlaces={[
          { href: "/mi-asistencia", texto: "Mi jornada" },
          { href: "/mi-historial", texto: "Mi historial" },
        ]}
      />
      <main>{children}</main>
    </>
  );
}
