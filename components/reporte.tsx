"use client";
import { useRef, useState } from "react";
import type { Reporte, TramoCalc } from "@/lib/domain/report";
import { claveADisplay, fechaHoraClave, fechaHoraLima, fechaLima, formatoDuracion, horaLima } from "@/lib/domain/time";
import { api, ErrorApi } from "./api";

export interface RespuestaReporte {
  reporte: Reporte;
  presentes: { tramoId: string; staffId: string; nombre: string; usuario: string; desde: string }[];
  trabajadores: { id: string; nombre: string; activo: boolean }[];
}

export function Kpis({ r, presentes }: { r: Reporte; presentes?: number }) {
  return (
    <div className="rejilla">
      {presentes !== undefined && <div className="kpi acento"><span>Trabajando ahora</span><b>{presentes}</b></div>}
      {presentes === undefined && <div className="kpi"><span>Trabajadores</span><b>{r.totales.trabajadores}</b></div>}
      <div className="kpi"><span>Registros</span><b>{r.totales.tramos}</b></div>
      <div className="kpi"><span>Horas trabajadas</span><b style={{ fontSize: "1.35rem" }}>{formatoDuracion(r.totales.segundosCerrados)}</b></div>
      <div className="kpi"><span>Salidas pendientes</span><b>{r.totales.tramosPendientes}</b></div>
    </div>
  );
}

export function TablaResumen({ r }: { r: Reporte }) {
  return (
    <div className="tabla-wrap">
      <table>
        <thead><tr><th>Trabajador</th><th>Días trabajados</th><th>Registros</th><th>Salidas pendientes</th><th>Horas trabajadas</th></tr></thead>
        <tbody>
          {r.resumen.length === 0 && <tr><td colSpan={5} className="vacio">Sin registros en estas fechas.</td></tr>}
          {r.resumen.map((x) => (
            <tr key={x.staffId}>
              <td>{x.nombre}<div className="etiqueta">{x.usuario}</div></td>
              <td className="num">{x.dias}</td>
              <td className="num">{x.tramos}</td>
              <td className="num">{x.tramosPendientes > 0 ? <span className="chip pend">{x.tramosPendientes}</span> : 0}</td>
              <td className="num"><b>{formatoDuracion(x.segundosCerrados)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Entrada y salida de cada registro; si la salida es otro día se muestra la fecha. */
export function TablaRegistros({ r, onCambio, conFecha = true }: { r: Reporte; onCambio: () => void; conFecha?: boolean }) {
  const [cerrando, setCerrando] = useState<TramoCalc | null>(null);
  const cols = conFecha ? 6 : 5;
  return (
    <>
      <div className="tabla-wrap">
        <table>
          <thead><tr>{conFecha && <th>Fecha</th>}<th>Trabajador</th><th>Entrada</th><th>Salida</th><th>Duración</th><th>Estado</th></tr></thead>
          <tbody>
            {r.tramos.length === 0 && <tr><td colSpan={cols} className="vacio">Sin registros.</td></tr>}
            {r.tramos.map((t) => (
              <tr key={t.id}>
                {conFecha && <td className="mono">{claveADisplay(t.fecha)}</td>}
                <td>{t.nombre}</td>
                <td className="mono">{horaLima(t.entrada)}</td>
                <td className="mono">{t.salida ? `${horaLima(t.salida)}${fechaLima(t.salida) !== fechaLima(t.entrada) ? ` (${fechaLima(t.salida)})` : ""}` : "—"}</td>
                <td className="num">{t.salida ? formatoDuracion(t.segundos) : "—"}</td>
                <td>
                  {t.estado === "abierto" ? (
                    <span style={{ display: "inline-flex", gap: "0.4rem", alignItems: "center", flexWrap: "wrap" }}>
                      <span className="chip pend">Salida pendiente</span>
                      <button className="btn sec chico" onClick={() => setCerrando(t)}>Cerrar salida</button>
                    </span>
                  ) : (
                    <span className="chip">Cerrado</span>
                  )}
                  {t.regularizacion && (
                    <div className="etiqueta" style={{ fontSize: "0.8rem", marginTop: 4 }}>
                      Cerrado por {t.regularizacion.autor} el {fechaHoraLima(t.regularizacion.registradaEn)}: “{t.regularizacion.motivo}”
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cerrando && <DialogoCierre tramo={cerrando} onCerrar={() => setCerrando(null)} onHecho={() => { setCerrando(null); onCambio(); }} />}
    </>
  );
}

function DialogoCierre({ tramo, onCerrar, onHecho }: { tramo: TramoCalc; onCerrar: () => void; onHecho: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [hora, setHora] = useState("");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api(`/api/admin/tramos/${tramo.id}/cierre`, { method: "POST", json: { horaEfectiva: hora, motivo } });
      onHecho();
    } catch (err) {
      setError(err instanceof ErrorApi ? err.message : "No pudimos conectar.");
      setEnviando(false);
    }
  }
  return (
    <dialog ref={(el) => { ref.current = el; if (el && !el.open) el.showModal(); }} onClose={onCerrar}>
      <form className="form" onSubmit={enviar}>
        <h2>Cerrar salida olvidada</h2>
        <p className="etiqueta" style={{ margin: 0 }}>
          {tramo.nombre} · entrada {fechaHoraLima(tramo.entrada)}. Indica la hora real en que salió; quedará registrado que la cerraste tú.
        </p>
        <label>
          Hora de salida (Lima)
          <input type="datetime-local" required value={hora} min={fechaHoraClave(tramo.entrada)} max={fechaHoraClave(new Date())} onChange={(e) => setHora(e.target.value)} />
        </label>
        <label>
          Motivo (mínimo 5 caracteres)
          <textarea required minLength={5} maxLength={300} rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </label>
        {error && <p className="aviso err">{error}</p>}
        <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
          <button type="button" className="btn sec" onClick={() => ref.current?.close()}>Cancelar</button>
          <button className="btn" disabled={enviando}>{enviando ? "Guardando…" : "Cerrar salida"}</button>
        </div>
      </form>
    </dialog>
  );
}
