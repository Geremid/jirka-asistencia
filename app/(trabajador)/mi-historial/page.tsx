"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { claveADisplay, horaLima } from "@/lib/domain/time";

interface Llegada { id: string; fecha: string; hora: string }
interface Respuesta { pagina: number; porPagina: number; total: number; llegadas: Llegada[] }

export default function MiHistorial() {
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    api<Respuesta>(`/api/mis-marcas?pagina=${pagina}`).then(setDatos).catch((e) => setError(e.message));
  }, [pagina]);

  const paginas = datos ? Math.max(1, Math.ceil(datos.total / datos.porPagina)) : 1;

  return (
    <div className="pila">
      <div className="titulo-pag"><h1>Mi historial</h1></div>
      {error && <p className="aviso err">{error}</p>}
      {datos && (
        <>
          <div className="rejilla">
            <div className="kpi acento"><span>Días con llegada</span><b>{datos.total}</b></div>
          </div>
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Fecha</th><th>Hora de llegada</th></tr></thead>
              <tbody>
                {datos.llegadas.length === 0 && <tr><td colSpan={2} className="vacio">Aún no tienes registros.</td></tr>}
                {datos.llegadas.map((t) => (
                  <tr key={t.id}>
                    <td className="mono">{claveADisplay(t.fecha)}</td>
                    <td className="mono">{horaLima(t.hora)}</td>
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
