"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/api";
import { TablaCambios, TablaLlegadas, type RespuestaReporte } from "@/components/reporte";
import { fechaClaveLima, fechaLima, horaLima } from "@/lib/domain/time";

export default function PanelHoy() {
  const [datos, setDatos] = useState<RespuestaReporte | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hoy = fechaClaveLima(new Date());

  const cargar = useCallback(() => {
    api<RespuestaReporte>(`/api/admin/reporte?desde=${hoy}&hasta=${hoy}`)
      .then((d) => { setDatos(d); setError(null); })
      .catch((e) => setError(e.message));
  }, [hoy]);
  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 60_000);
    return () => clearInterval(t);
  }, [cargar]);

  const r = datos?.reporte;
  const llegaron = new Set(r?.llegadas.map((l) => l.staffId));
  const faltan = datos?.trabajadores.filter((t) => t.activo && !llegaron.has(t.id)) ?? [];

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
      {datos && r && (
        <>
          <div className="rejilla">
            <div className="kpi acento"><span>Llegaron</span><b>{llegaron.size}</b></div>
            <div className="kpi"><span>Faltan por llegar</span><b>{faltan.length}</b></div>
            <div className="kpi"><span>Llegadas sospechosas</span><b>{r.totales.sospechosas}</b></div>
            <div className="kpi"><span>Cambios de dispositivo</span><b>{r.totales.cambios}</b></div>
          </div>
          {r.totales.sospechosas > 0 && (
            <p className="aviso warn" role="alert">
              ⚠ {r.totales.sospechosas === 1 ? "Hay 1 llegada" : `Hay ${r.totales.sospechosas} llegadas`} marcada(s) poco después de abrir la cuenta en otro celular. Revisa quién marcó.
            </p>
          )}
          <section className="pila" style={{ gap: "0.5rem" }}>
            <h2>Llegadas de hoy</h2>
            <TablaLlegadas r={r} conFecha={false} />
          </section>
          <section className="tarjeta">
            <h2>Faltan por llegar</h2>
            {faltan.length === 0 ? (
              <p className="etiqueta">Todos marcaron su llegada.</p>
            ) : (
              <p style={{ margin: 0 }}>{faltan.map((t) => t.nombre).join(" · ")}</p>
            )}
          </section>
          <section className="pila" style={{ gap: "0.5rem" }}>
            <h2>Cambios de dispositivo hoy</h2>
            <p className="etiqueta" style={{ margin: 0 }}>Cada cuenta solo puede estar abierta en un celular. Si alguien entra desde otro, la sesión anterior se cierra y queda aquí.</p>
            <TablaCambios r={r} />
          </section>
          <div className="etiqueta">Actualizado {horaLima(r.generadoEn)}</div>
        </>
      )}
    </div>
  );
}
