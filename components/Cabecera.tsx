"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "./api";

export function Cabecera({ enlaces, nombre }: { enlaces: { href: string; texto: string }[]; nombre: string }) {
  const ruta = usePathname();
  async function salir() {
    await api("/api/sesion", { method: "DELETE" }).catch(() => undefined);
    window.location.href = "/ingresar";
  }
  return (
    <header className="cab">
      <div className="cab-in">
        <Link href="/" className="marca" aria-label="Jirka Asistencia, inicio">
          <img src="/pez-jirka.png" alt="" />
          <span>
            <b>JIRKA</b>
            <small>Asistencia</small>
          </span>
        </Link>
        <nav className="nav" aria-label="Principal">
          {enlaces.map((e) => (
            <Link key={e.href} href={e.href} aria-current={ruta === e.href ? "page" : undefined}>
              {e.texto}
            </Link>
          ))}
          <button type="button" onClick={salir} title={`Cerrar sesión de ${nombre}`}>
            Salir
          </button>
        </nav>
      </div>
      <div className="franja" />
    </header>
  );
}
