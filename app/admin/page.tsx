"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/api";
import { Kpis, TablaTramos, TablaTurnos, type RespuestaReporte } from "@/components/reporte";
import { fechaClaveLima, fechaLima, horaLima, formatoDuracion, segundosDesde } from "@/lib/domain/time";

export default function PanelHoy() {
  const [datos, setDatos] = useState<RespuestaReporte | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hoy = fechaClaveLima(new Date());

  const cargar = useCallback(() => {
    api<RespuestaReporte>(`/api/admin/reporte?desde=${hoy}&hasta=${hoy}`).then(setDatos).catch((e) => setError(e.message));
  }, [hoy]);
  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 60_000);
    return () => clearInterval(t);
  }, [cargar]);

  return (
    <div className="pila">
      <div className="titulo-pag">
        <div>
          <h1>Hoy</h1>
          <div className="etiqueta">{fechaLima(new Date())} · hora de Lima · se actualiza cada minuto</div>
        </div>
        <a className="btn sec" href={`/api/admin/exportar?desde=${hoy}&hasta=${hoy}`}>Descargar Excel del día</a>
      </div>
      {error && <p className="aviso err">{error}</p>}
      {datos && (
        <>
          <Kpis r={datos.reporte} presentes={datos.presentes.length} />
          <section className="tarjeta">
            <h2>Trabajando ahora</h2>
            {datos.presentes.length === 0 ? (
              <p className="etiqueta">Nadie tiene una entrada abierta en este momento.</p>
            ) : (
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "0.4rem" }}>
                {datos.presentes.map((p) => (
                  <li key={p.tramoId} style={{ display: "flex", justifyContent: "space-between", gap: "1rem", borderBottom: "1px solid var(--linea)", paddingBottom: "0.4rem" }}>
                    <span><span className="estado dentro">{p.nombre}</span></span>
                    <span className="mono etiqueta">desde {fechaLima(p.desde) !== fechaLima(new Date()) ? `${fechaLima(p.desde)} ` : ""}{horaLima(p.desde)} · {formatoDuracion(segundosDesde(p.desde))}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="pila" style={{ gap: "0.5rem" }}>
            <h2>Turnos del día</h2>
            <TablaTurnos r={datos.reporte} />
          </section>
          <section className="pila" style={{ gap: "0.5rem" }}>
            <h2>Tramos del día</h2>
            <TablaTramos r={datos.reporte} onCambio={cargar} />
          </section>
        </>
      )}
    </div>
  );
}
