"use client";
import { useCallback, useEffect, useState } from "react";
import { api, ErrorApi } from "@/components/api";
import { fechaClaveLima, fechaLima, formatoDuracion, horaLima, paredLimaAInstante, sumarDias } from "@/lib/domain/time";

interface Turno { id: string; staffId: string; nombre: string; inicio: string; fin: string; tolerancia: number }
interface Persona { id: string; display_name: string; role: string; active: boolean }

export default function Turnos() {
  const hoy = fechaClaveLima(new Date());
  const [rango, setRango] = useState({ desde: hoy, hasta: sumarDias(hoy, 13) });
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [personal, setPersonal] = useState<Persona[]>([]);
  const [f, setF] = useState({ trabajador: "", fecha: hoy, horaInicio: "18:00", horaFin: "02:00", tolerancia: 0 });
  const [aviso, setAviso] = useState<{ tipo: "ok" | "err"; texto: string } | null>(null);

  const cargar = useCallback(() => {
    api<{ turnos: Turno[] }>(`/api/admin/turnos?desde=${rango.desde}&hasta=${rango.hasta}`).then((r) => setTurnos(r.turnos)).catch((e) => setAviso({ tipo: "err", texto: e.message }));
  }, [rango]);
  useEffect(cargar, [cargar]);
  useEffect(() => {
    api<{ personal: Persona[] }>("/api/admin/personal").then((r) => setPersonal(r.personal.filter((p) => p.role === "employee" && p.active))).catch(() => undefined);
  }, []);

  // Si la hora de fin es menor o igual a la de inicio, el turno pasa de medianoche.
  const cruza = f.horaFin <= f.horaInicio;
  const inicio = `${f.fecha}T${f.horaInicio}`;
  const fin = `${cruza ? sumarDias(f.fecha, 1) : f.fecha}T${f.horaFin}`;
  const a = paredLimaAInstante(inicio), b = paredLimaAInstante(fin);
  const duracion = a && b ? (b.getTime() - a.getTime()) / 1000 : 0;

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    try {
      await api("/api/admin/turnos", { method: "POST", json: { trabajador: f.trabajador, inicio, fin, tolerancia: Number(f.tolerancia) } });
      setAviso({ tipo: "ok", texto: "Turno creado." });
      cargar();
    } catch (err) {
      setAviso({ tipo: "err", texto: err instanceof ErrorApi ? err.message : "No pudimos conectar." });
    }
  }

  return (
    <div className="pila">
      <div className="titulo-pag"><h1>Turnos</h1></div>
      <form className="tarjeta form" onSubmit={crear}>
        <h2>Programar turno</h2>
        <div className="form-fila">
          <label>
            Trabajador
            <select required value={f.trabajador} onChange={(e) => setF({ ...f, trabajador: e.target.value })}>
              <option value="">Elegir…</option>
              {personal.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
            </select>
          </label>
          <label>Fecha de inicio<input type="date" required value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></label>
          <label>Hora de inicio<input type="time" required value={f.horaInicio} onChange={(e) => setF({ ...f, horaInicio: e.target.value })} /></label>
          <label>Hora de fin<input type="time" required value={f.horaFin} onChange={(e) => setF({ ...f, horaFin: e.target.value })} /></label>
          <label>Tolerancia (min)<input type="number" min={0} max={120} value={f.tolerancia} onChange={(e) => setF({ ...f, tolerancia: Number(e.target.value) })} /></label>
          <button className="btn">Crear turno</button>
        </div>
        <p className="etiqueta" style={{ margin: 0 }}>
          {a && b ? <>Del {fechaLima(a)} {horaLima(a)} al {fechaLima(b)} {horaLima(b)} · {formatoDuracion(duracion)}{cruza && <> · <b>pasa de medianoche</b></>}</> : "Revisa la fecha y las horas."}
          {" "}Para un turno partido, crea un turno por cada bloque.
        </p>
      </form>
      {aviso && <p className={`aviso ${aviso.tipo}`} role="status">{aviso.texto}</p>}
      <div className="form-fila tarjeta">
        <label>Ver desde<input type="date" value={rango.desde} onChange={(e) => setRango({ ...rango, desde: e.target.value })} /></label>
        <label>Hasta<input type="date" value={rango.hasta} min={rango.desde} onChange={(e) => setRango({ ...rango, hasta: e.target.value })} /></label>
      </div>
      <div className="tabla-wrap">
        <table>
          <thead><tr><th>Fecha op.</th><th>Trabajador</th><th>Inicio</th><th>Fin</th><th>Duración</th><th>Tolerancia</th></tr></thead>
          <tbody>
            {turnos.length === 0 && <tr><td colSpan={6} className="vacio">Sin turnos en el rango.</td></tr>}
            {turnos.map((t) => (
              <tr key={t.id}>
                <td className="mono">{fechaLima(t.inicio)}</td>
                <td>{t.nombre}</td>
                <td className="mono">{horaLima(t.inicio)}</td>
                <td className="mono">{horaLima(t.fin)}{fechaLima(t.fin) !== fechaLima(t.inicio) ? ` (${fechaLima(t.fin)})` : ""}</td>
                <td className="num">{formatoDuracion((new Date(t.fin).getTime() - new Date(t.inicio).getTime()) / 1000)}</td>
                <td className="num">{t.tolerancia} min</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
