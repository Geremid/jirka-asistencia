"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { claveADisplay, fechaLima, formatoDuracion, horaLima } from "@/lib/domain/time";

interface Tramo { id: string; fechaOperativa: string; entrada: string; salida: string | null; segundos: number; estado: "abierto" | "cerrado"; regularizado: boolean; conTurno: boolean }
interface Respuesta { pagina: number; porPagina: number; total: number; pendientes: number; tramos: Tramo[] }

export default function MiHistorial() {
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    api<Respuesta>(`/api/mis-marcas?pagina=${pagina}`).then(setDatos).catch((e) => setError(e.message));
  }, [pagina]);

  const paginas = datos ? Math.max(1, Math.ceil(datos.total / datos.porPagina)) : 1;
  const horasPagina = datos?.tramos.reduce((a, t) => a + t.segundos, 0) ?? 0;

  return (
    <div className="pila">
      <div className="titulo-pag"><h1>Mi historial</h1></div>
      {error && <p className="aviso err">{error}</p>}
      {datos && (
        <>
          <div className="rejilla">
            <div className="kpi acento"><span>Tramos registrados</span><b>{datos.total}</b></div>
            <div className="kpi"><span>Horas cerradas (esta página)</span><b>{formatoDuracion(horasPagina)}</b></div>
            <div className="kpi"><span>Salidas pendientes</span><b>{datos.pendientes}</b></div>
          </div>
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Fecha</th><th>Entrada</th><th>Salida</th><th>Horas</th><th>Estado</th></tr></thead>
              <tbody>
                {datos.tramos.length === 0 && <tr><td colSpan={5} className="vacio">Aún no tienes registros.</td></tr>}
                {datos.tramos.map((t) => (
                  <tr key={t.id}>
                    <td className="mono">{claveADisplay(t.fechaOperativa)}</td>
                    <td className="mono">{horaLima(t.entrada)}</td>
                    <td className="mono">{t.salida ? `${horaLima(t.salida)}${fechaLima(t.salida) !== fechaLima(t.entrada) ? ` (${fechaLima(t.salida)})` : ""}` : "—"}</td>
                    <td className="mono">{t.salida ? formatoDuracion(t.segundos) : "—"}</td>
                    <td>
                      {t.estado === "abierto" ? <span className="chip pend">Salida pendiente</span> : <span className="chip">Cerrado</span>}{" "}
                      {t.regularizado && <span className="chip azul">Regularizado</span>}{" "}
                      {!t.conTurno && <span className="chip">Sin turno</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", justifyContent: "center" }}>
            <button className="btn sec chico" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>Anterior</button>
            <span className="etiqueta">Página {pagina} de {paginas}</span>
            <button className="btn sec chico" disabled={pagina >= paginas} onClick={() => setPagina((p) => p + 1)}>Siguiente</button>
          </div>
        </>
      )}
    </div>
  );
}
