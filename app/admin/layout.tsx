import { redirect } from "next/navigation";
import { obtenerActor } from "@/lib/auth";
import { Cabecera } from "@/components/Cabecera";

export const dynamic = "force-dynamic";

export default async function LayoutAdmin({ children }: { children: React.ReactNode }) {
  const actor = await obtenerActor();
  if (!actor || !actor.active) redirect("/ingresar");
  if (!actor.dispositivoVigente) redirect("/ingresar?otro=1");
  if (actor.role !== "admin") redirect("/mi-asistencia");
  return (
    <>
      <Cabecera
        nombre={actor.displayName}
        enlaces={[
          { href: "/admin", texto: "Hoy" },
          { href: "/admin/registros", texto: "Registros" },
          { href: "/admin/personal", texto: "Personal" },
        ]}
      />
      <main>{children}</main>
    </>
  );
}
