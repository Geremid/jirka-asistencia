"use client";
import { useRef, useState } from "react";
import type { Reporte, TramoCalc } from "@/lib/domain/report";
import { ETIQUETA_PUNTUALIDAD } from "@/lib/domain/report";
import { claveADisplay, fechaHoraClave, fechaHoraLima, fechaLima, formatoDuracion, horaLima } from "@/lib/domain/time";
import { api, ErrorApi } from "./api";

export interface RespuestaReporte {
  reporte: Reporte;
  presentes: { tramoId: string; staffId: string; nombre: string; usuario: string; desde: string }[];
  trabajadores: { id: string; nombre: string; activo: boolean }[];
}

const claseP = (p: string) => (p === "tarde" ? "chip tarde" : p === "puntual" ? "chip puntual" : "chip");

export function Kpis({ r, presentes }: { r: Reporte; presentes?: number }) {
  return (
    <div className="rejilla">
      {presentes !== undefined && <div className="kpi acento"><span>Presentes ahora</span><b>{presentes}</b></div>}
      <div className="kpi"><span>Turnos</span><b>{r.totales.turnos}</b></div>
      <div className="kpi"><span>Tardanzas</span><b>{r.totales.turnosTarde}</b><div className="etiqueta">{r.totales.minutosTarde} min en total</div></div>
      <div className="kpi"><span>Horas cerradas</span><b style={{ fontSize: "1.35rem" }}>{formatoDuracion(r.totales.segundosCerrados)}</b></div>
      <div className="kpi"><span>Salidas pendientes</span><b>{r.totales.tramosPendientes}</b></div>
    </div>
  );
}

export function TablaResumen({ r }: { r: Reporte }) {
  return (
    <div className="tabla-wrap">
      <table>
        <thead><tr><th>Trabajador</th><th>Turnos con entrada</th><th>Tardanzas</th><th>Min. tarde</th><th>Pendientes</th><th>Horas cerradas</th></tr></thead>
        <tbody>
          {r.resumen.length === 0 && <tr><td colSpan={6} className="vacio">Sin resultados para estos filtros.</td></tr>}
          {r.resumen.map((x) => (
            <tr key={x.staffId}>
              <td>{x.nombre}<div className="etiqueta">{x.usuario}</div></td>
              <td className="num">{x.turnosConEntrada}</td>
              <td className="num">{x.turnosTarde}</td>
              <td className="num">{x.minutosTarde}</td>
              <td className="num">{x.tramosPendientes}</td>
              <td className="num">{formatoDuracion(x.segundosCerrados)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TablaTurnos({ r }: { r: Reporte }) {
  return (
    <div className="tabla-wrap">
      <table>
        <thead><tr><th>Fecha op.</th><th>Trabajador</th><th>Horario</th><th>Tol.</th><th>1.ª entrada</th><th>Puntualidad</th><th>Horas</th></tr></thead>
        <tbody>
          {r.turnos.length === 0 && <tr><td colSpan={7} className="vacio">Sin turnos en el rango.</td></tr>}
          {r.turnos.map((t) => (
            <tr key={t.id}>
              <td className="mono">{claveADisplay(t.fechaOperativa)}</td>
              <td>{t.nombre}</td>
              <td className="mono">{horaLima(t.inicio)}–{horaLima(t.fin)}{fechaLima(t.fin) !== fechaLima(t.inicio) ? " (+1)" : ""}</td>
              <td className="num">{t.tolerancia}</td>
              <td className="mono">{t.primeraEntrada ? horaLima(t.primeraEntrada) : "—"}</td>
              <td>
                <span className={claseP(t.puntualidad)}>{ETIQUETA_PUNTUALIDAD[t.puntualidad]}{t.puntualidad === "tarde" ? ` · ${t.minutosTarde} min` : ""}</span>
                {t.tramosPendientes > 0 && <> <span className="chip pend">Pendiente</span></>}
              </td>
              <td className="num">{formatoDuracion(t.segundosCerrados)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TablaTramos({ r, onCambio }: { r: Reporte; onCambio: () => void }) {
  const [cerrando, setCerrando] = useState<TramoCalc | null>(null);
  return (
    <>
      <div className="tabla-wrap">
        <table>
          <thead><tr><th>Fecha op.</th><th>Trabajador</th><th>Entrada</th><th>Salida</th><th>Duración</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {r.tramos.length === 0 && <tr><td colSpan={7} className="vacio">Sin tramos para estos filtros.</td></tr>}
            {r.tramos.map((t) => (
              <tr key={t.id}>
                <td className="mono">{claveADisplay(t.fechaOperativa)}</td>
                <td>{t.nombre}{t.incidencia && <div><span className="chip pend">{t.incidencia}</span></div>}</td>
                <td className="mono">{fechaHoraLima(t.entrada)}</td>
                <td className="mono">{t.salida ? fechaHoraLima(t.salida) : "—"}</td>
                <td className="num">{t.salida ? formatoDuracion(t.segundos) : "—"}</td>
                <td>
                  {t.estado === "abierto" ? <span className="chip pend">Salida pendiente</span> : <span className="chip">Cerrado</span>}
                  {t.regularizacion && (
                    <div className="etiqueta" style={{ fontSize: "0.8rem", marginTop: 4 }}>
                      Regularizado por {t.regularizacion.autor} el {fechaHoraLima(t.regularizacion.registradaEn)}: “{t.regularizacion.motivo}”
                    </div>
                  )}
                </td>
                <td>{t.estado === "abierto" && <button className="btn sec chico" onClick={() => setCerrando(t)}>Cerrar tramo</button>}</td>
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
        <h2>Regularizar salida olvidada</h2>
        <p className="etiqueta" style={{ margin: 0 }}>
          {tramo.nombre} · entrada {fechaHoraLima(tramo.entrada)}. Indica la hora efectiva confirmada; el sistema no la inventa.
        </p>
        <label>
          Hora efectiva de salida (Lima)
          <input type="datetime-local" required value={hora} min={fechaHoraClave(tramo.entrada)} max={fechaHoraClave(new Date())} onChange={(e) => setHora(e.target.value)} />
        </label>
        <label>
          Motivo (mínimo 5 caracteres)
          <textarea required minLength={5} maxLength={300} rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </label>
        {error && <p className="aviso err">{error}</p>}
        <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
          <button type="button" className="btn sec" onClick={() => ref.current?.close()}>Cancelar</button>
          <button className="btn" disabled={enviando}>{enviando ? "Guardando…" : "Cerrar tramo"}</button>
        </div>
      </form>
    </dialog>
  );
}
