"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/api";
import { Kpis, TablaResumen, TablaTramos, TablaTurnos, type RespuestaReporte } from "@/components/reporte";
import { fechaClaveLima, fechaHoraLima, sumarDias } from "@/lib/domain/time";

export default function Jornadas() {
  const hoy = fechaClaveLima(new Date());
  const [f, setF] = useState({ desde: sumarDias(hoy, -6), hasta: hoy, trabajador: "", estado: "todos", puntualidad: "todas" });
  const [aplicados, setAplicados] = useState(f);
  const [datos, setDatos] = useState<RespuestaReporte | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vista, setVista] = useState<"resumen" | "turnos" | "tramos">("resumen");

  const qs = new URLSearchParams(Object.entries(aplicados).filter(([, v]) => v) as [string, string][]).toString();
  const cargar = useCallback(() => {
    setError(null);
    api<RespuestaReporte>(`/api/admin/reporte?${qs}`).then(setDatos).catch((e) => setError(e.message));
  }, [qs]);
  useEffect(cargar, [cargar]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="pila">
      <div className="titulo-pag">
        <h1>Jornadas</h1>
        <a className="btn" href={`/api/admin/exportar?${qs}`}>Descargar Excel</a>
      </div>
      <form className="tarjeta form" onSubmit={(e) => { e.preventDefault(); setAplicados(f); }}>
        <div className="form-fila">
          <label>Desde (fecha operativa)<input type="date" value={f.desde} onChange={set("desde")} required /></label>
          <label>Hasta<input type="date" value={f.hasta} min={f.desde} onChange={set("hasta")} required /></label>
          <label>
            Trabajador
            <select value={f.trabajador} onChange={set("trabajador")}>
              <option value="">Todos</option>
              {datos?.trabajadores.map((t) => <option key={t.id} value={t.id}>{t.nombre}{t.activo ? "" : " (baja)"}</option>)}
            </select>
          </label>
          <label>
            Puntualidad
            <select value={f.puntualidad} onChange={set("puntualidad")}>
              <option value="todas">Todas</option><option value="puntual">Puntual</option><option value="tarde">Tarde</option>
              <option value="sin_entrada">Sin entrada</option><option value="no_evaluable">No evaluable (sin turno)</option>
            </select>
          </label>
          <label>
            Estado del tramo
            <select value={f.estado} onChange={set("estado")}>
              <option value="todos">Todos</option><option value="abierto">Salida pendiente</option><option value="cerrado">Cerrado</option>
            </select>
          </label>
          <button className="btn oscuro">Aplicar filtros</button>
        </div>
        <p className="etiqueta" style={{ margin: 0 }}>Los mismos filtros se aplican al panel y al Excel.</p>
      </form>
      {error && <p className="aviso err">{error}</p>}
      {datos && (
        <>
          <Kpis r={datos.reporte} />
          <div className="etiqueta">Instantánea: {fechaHoraLima(datos.reporte.generadoEn)} · {datos.reporte.marcas.length} marcas presenciales</div>
          <div className="nav" style={{ marginLeft: 0 }} role="tablist">
            {(["resumen", "turnos", "tramos"] as const).map((v) => (
              <button key={v} role="tab" aria-selected={vista === v} className={vista === v ? "btn chico" : "btn sec chico"} onClick={() => setVista(v)}>
                {v === "resumen" ? "Resumen" : v === "turnos" ? "Turnos" : "Tramos e incidencias"}
              </button>
            ))}
          </div>
          {vista === "resumen" && <TablaResumen r={datos.reporte} />}
          {vista === "turnos" && <TablaTurnos r={datos.reporte} />}
          {vista === "tramos" && <TablaTramos r={datos.reporte} onCambio={cargar} />}
        </>
      )}
    </div>
  );
}
