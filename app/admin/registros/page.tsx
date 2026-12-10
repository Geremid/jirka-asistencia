"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/api";
import { Kpis, TablaCambios, TablaLlegadas, TablaResumen, type RespuestaReporte } from "@/components/reporte";
import { fechaClaveLima, fechaHoraLima, sumarDias } from "@/lib/domain/time";

type Vista = "resumen" | "llegadas" | "cambios";
const NOMBRES: Record<Vista, string> = { resumen: "Días por trabajador", llegadas: "Llegadas", cambios: "Cambios de dispositivo" };

export default function Registros() {
  const hoy = fechaClaveLima(new Date());
  const [f, setF] = useState({ desde: sumarDias(hoy, -6), hasta: hoy, trabajador: "", alerta: "todas" });
  const [aplicados, setAplicados] = useState(f);
  const [datos, setDatos] = useState<RespuestaReporte | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vista, setVista] = useState<Vista>("resumen");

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
        <h1>Registros</h1>
        <a className="btn" href={`/api/admin/exportar?${qs}`}>Descargar Excel</a>
      </div>
      <form className="tarjeta form" onSubmit={(e) => { e.preventDefault(); setAplicados(f); }}>
        <div className="form-fila">
          <label>Desde<input type="date" value={f.desde} onChange={set("desde")} required /></label>
          <label>Hasta<input type="date" value={f.hasta} min={f.desde} onChange={set("hasta")} required /></label>
          <label>
            Trabajador
            <select value={f.trabajador} onChange={set("trabajador")}>
              <option value="">Todos</option>
              {datos?.trabajadores.map((t) => <option key={t.id} value={t.id}>{t.nombre}{t.activo ? "" : " (baja)"}</option>)}
            </select>
          </label>
          <label>
            Llegadas
            <select value={f.alerta} onChange={set("alerta")}>
              <option value="todas">Todas</option><option value="sospechosas">Solo sospechosas</option>
            </select>
          </label>
          <button className="btn oscuro">Ver</button>
        </div>
        <p className="etiqueta" style={{ margin: 0 }}>El Excel descarga exactamente lo que ves aquí.</p>
      </form>
      {error && <p className="aviso err">{error}</p>}
      {datos && (
        <>
          <Kpis r={datos.reporte} />
          <div className="etiqueta">Datos al {fechaHoraLima(datos.reporte.generadoEn)}</div>
          <div className="pestanas" role="tablist">
            {(Object.keys(NOMBRES) as Vista[]).map((v) => (
              <button key={v} role="tab" aria-selected={vista === v} className={vista === v ? "btn chico activa" : "btn sec chico"} onClick={() => setVista(v)}>
                {NOMBRES[v]}
              </button>
            ))}
          </div>
          {vista === "resumen" && <TablaResumen r={datos.reporte} />}
          {vista === "llegadas" && <TablaLlegadas r={datos.reporte} />}
          {vista === "cambios" && <TablaCambios r={datos.reporte} />}
        </>
      )}
    </div>
  );
}
