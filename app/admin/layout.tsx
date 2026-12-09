import { redirect } from "next/navigation";
import { obtenerActor } from "@/lib/auth";
import { Cabecera } from "@/components/Cabecera";

export const dynamic = "force-dynamic";

export default async function LayoutAdmin({ children }: { children: React.ReactNode }) {
  const actor = await obtenerActor();
  if (!actor || !actor.active) redirect("/ingresar");
  if (actor.role !== "admin") redirect("/mi-asistencia");
  return (
    <>
      <Cabecera
        nombre={actor.displayName}
        enlaces={[
          { href: "/admin", texto: "Hoy" },
          { href: "/admin/jornadas", texto: "Jornadas" },
          { href: "/admin/personal", texto: "Personal" },
          { href: "/admin/turnos", texto: "Turnos" },
        ]}
      />
      <main>{children}</main>
    </>
  );
}
