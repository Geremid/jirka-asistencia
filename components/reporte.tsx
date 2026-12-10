"use client";
import type { Reporte } from "@/lib/domain/report";
import { claveADisplay, fechaHoraLima, horaLima } from "@/lib/domain/time";

export interface RespuestaReporte {
  reporte: Reporte;
  trabajadores: { id: string; nombre: string; activo: boolean }[];
}

const metros = (m: number) => `${(Math.round(m * 10) / 10).toLocaleString("es-PE")} m`;

export function Kpis({ r }: { r: Reporte }) {
  return (
    <div className="rejilla">
      <div className="kpi acento"><span>Llegadas</span><b>{r.totales.llegadas}</b></div>
      <div className="kpi"><span>Trabajadores</span><b>{r.totales.trabajadores}</b></div>
      <div className="kpi"><span>Llegadas sospechosas</span><b>{r.totales.sospechosas}</b></div>
      <div className="kpi"><span>Cambios de dispositivo</span><b>{r.totales.cambios}</b></div>
    </div>
  );
}

export function TablaResumen({ r }: { r: Reporte }) {
  return (
    <div className="tabla-wrap">
      <table>
        <thead><tr><th>Trabajador</th><th>Días con llegada</th><th>Sospechosas</th><th>Cambios de dispositivo</th></tr></thead>
        <tbody>
          {r.resumen.length === 0 && <tr><td colSpan={4} className="vacio">Sin registros en estas fechas.</td></tr>}
          {r.resumen.map((x) => (
            <tr key={x.staffId}>
              <td>{x.nombre}<div className="etiqueta">{x.usuario}</div></td>
              <td className="num"><b>{x.dias}</b></td>
              <td className="num">{x.sospechosas > 0 ? <span className="chip pend">{x.sospechosas}</span> : 0}</td>
              <td className="num">{x.cambios}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Cada llegada con hora, distancia, IP y dispositivo. */
export function TablaLlegadas({ r, conFecha = true }: { r: Reporte; conFecha?: boolean }) {
  const cols = conFecha ? 6 : 5;
  return (
    <div className="tabla-wrap">
      <table>
        <thead><tr>{conFecha && <th>Fecha</th>}<th>Trabajador</th><th>Llegada</th><th>Distancia</th><th>Dispositivo · IP</th><th>Alerta</th></tr></thead>
        <tbody>
          {r.llegadas.length === 0 && <tr><td colSpan={cols} className="vacio">Sin llegadas.</td></tr>}
          {r.llegadas.map((l) => (
            <tr key={l.id}>
              {conFecha && <td className="mono">{claveADisplay(l.fecha)}</td>}
              <td>{l.nombre}</td>
              <td className="mono">{horaLima(l.hora)}</td>
              <td className="num">{metros(l.distanciaM)}</td>
              <td>{l.dispositivo}<div className="etiqueta mono" style={{ fontSize: "0.78rem" }}>{l.ip || "—"}</div></td>
              <td>{l.sospechosa ? <span className="chip pend" title={l.motivo}>⚠ Posible suplantación</span> : <span className="chip">Normal</span>}
                {l.sospechosa && <div className="etiqueta" style={{ fontSize: "0.78rem", marginTop: 4 }}>{l.motivo}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Inicios de sesión en un dispositivo distinto al anterior (la sesión anterior se cerró). */
export function TablaCambios({ r }: { r: Reporte }) {
  return (
    <div className="tabla-wrap">
      <table>
        <thead><tr><th>Fecha y hora</th><th>Trabajador</th><th>Nuevo dispositivo</th><th>IP</th></tr></thead>
        <tbody>
          {r.cambios.length === 0 && <tr><td colSpan={4} className="vacio">Ningún cambio de dispositivo.</td></tr>}
          {r.cambios.map((c) => (
            <tr key={c.id}>
              <td className="mono">{fechaHoraLima(c.hora)}</td>
              <td>{c.nombre}</td>
              <td>{c.dispositivo}</td>
              <td className="mono">{c.ip || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
