"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ErrorApi } from "@/components/api";
import { MSG } from "@/lib/domain/mensajes";
import { fechaLima, horaLima } from "@/lib/domain/time";

type Accion = "entrada" | "salida";
interface Estado {
  nombre: string;
  horaServidor: string;
  estado: "dentro" | "fuera";
  accionDisponible: Accion;
  tramoAbierto: { id: string; desde: string; conTurno: boolean } | null;
  ultimaMarca: { accion: Accion; hora: string } | null;
  turnosHoy: { id: string; inicio: string; fin: string; tolerancia: number }[];
}
interface Recibo { requestId: string; tramoId: string; accion: Accion; horaOficial: string }
type Aviso = { tipo: "ok" | "err" | "warn" | "info"; texto: string } | null;

const CLAVE_PENDIENTE = "jirka.intentoPendiente";

function ubicar(): Promise<GeolocationPosition> {
  return new Promise((res, rej) => {
    if (!("geolocation" in navigator)) return rej(new Error("sin-geo"));
    navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  });
}

export default function MiAsistencia() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [fase, setFase] = useState<"listo" | "ubicando" | "enviando" | "verificando">("listo");
  const [reintento, setReintento] = useState<{ requestId: string; accion: Accion } | null>(null);
  const desfase = useRef(0);
  const [ahora, setAhora] = useState<Date | null>(null);

  const cargar = useCallback(async () => {
    const e = await api<Estado>("/api/mi-asistencia");
    desfase.current = new Date(e.horaServidor).getTime() - Date.now();
    setEstado(e);
  }, []);

  /** Consulta un intento incierto antes de permitir reenviarlo. */
  const verificar = useCallback(
    async (p: { requestId: string; accion: Accion }) => {
      setFase("verificando");
      setAviso({ tipo: "info", texto: MSG.verificando });
      try {
        const r = await api<Recibo>(`/api/mis-marcas/intentos/${p.requestId}`);
        sessionStorage.removeItem(CLAVE_PENDIENTE);
        setReintento(null);
        setAviso({ tipo: "ok", texto: MSG.marcaOk(r.accion, r.horaOficial) });
        await cargar();
      } catch (err) {
        if (err instanceof ErrorApi && err.status === 404) {
          // No llegó: se puede reintentar con la MISMA clave.
          setReintento(p);
          setAviso({ tipo: "warn", texto: MSG.noConfirmada });
        } else {
          setReintento(p);
          setAviso({ tipo: "warn", texto: `${MSG.verificando}. Sin conexión por ahora; vuelve a tocar el botón para verificar.` });
        }
      } finally {
        setFase("listo");
      }
    },
    [cargar],
  );

  useEffect(() => {
    cargar().catch(() => setAviso({ tipo: "err", texto: "No pudimos cargar tu estado. Revisa tu conexión." }));
    const guardado = sessionStorage.getItem(CLAVE_PENDIENTE);
    if (guardado) {
      try {
        verificar(JSON.parse(guardado));
      } catch {
        sessionStorage.removeItem(CLAVE_PENDIENTE);
      }
    }
    setAhora(new Date());
    const t = setInterval(() => setAhora(new Date(Date.now() + desfase.current)), 1000);
    return () => clearInterval(t);
  }, [cargar, verificar]);

  async function marcar() {
    if (!estado) return;
    const intento = reintento ?? { requestId: crypto.randomUUID(), accion: estado.accionDisponible };
    setAviso(null);
    setFase("ubicando");
    let pos: GeolocationPosition;
    try {
      pos = await ubicar();
    } catch {
      setFase("listo");
      setAviso({ tipo: "err", texto: MSG.sinUbicacion });
      return; // No se envió nada: no hay intento pendiente.
    }

    setFase("enviando");
    sessionStorage.setItem(CLAVE_PENDIENTE, JSON.stringify(intento));
    const ctrl = new AbortController();
    const limite = setTimeout(() => ctrl.abort(), 20000);
    try {
      const r = await api<Recibo>("/api/marcas", {
        method: "POST",
        signal: ctrl.signal,
        json: { requestId: intento.requestId, accion: intento.accion, latitud: pos.coords.latitude, longitud: pos.coords.longitude },
      });
      sessionStorage.removeItem(CLAVE_PENDIENTE);
      setReintento(null);
      setAviso({ tipo: "ok", texto: MSG.marcaOk(r.accion, r.horaOficial) });
      await cargar();
      setFase("listo");
    } catch (err) {
      if (err instanceof ErrorApi && err.status < 500) {
        // Respuesta definitiva del servidor: el intento no se registró.
        sessionStorage.removeItem(CLAVE_PENDIENTE);
        setReintento(null);
        setFase("listo");
        if (err.codigo === "OUTSIDE_RADIUS") setAviso({ tipo: "err", texto: MSG.fueraRadio(Number(err.datos.distanciaM ?? 0)) });
        else if (err.codigo === "ALREADY_IN") setAviso({ tipo: "warn", texto: MSG.yaDentro });
        else if (err.codigo === "NO_OPEN_PERIOD") setAviso({ tipo: "warn", texto: MSG.sinEntrada });
        else if (err.status === 429) setAviso({ tipo: "warn", texto: MSG.demasiados });
        else setAviso({ tipo: "err", texto: err.message });
        await cargar().catch(() => undefined);
      } else if (err instanceof ErrorApi && err.codigo === "VENUE_UNSET") {
        sessionStorage.removeItem(CLAVE_PENDIENTE);
        setReintento(null);
        setFase("listo");
        setAviso({ tipo: "err", texto: MSG.localSinConfigurar });
      } else {
        // Red caída, tiempo agotado o error 5xx: el resultado es incierto.
        await verificar(intento);
      }
    } finally {
      clearTimeout(limite);
    }
  }

  if (!estado) {
    return <p className="etiqueta">{aviso ? <span className={`aviso ${aviso.tipo}`}>{aviso.texto}</span> : "Cargando tu jornada…"}</p>;
  }

  const accion = reintento?.accion ?? estado.accionDisponible;
  const ocupado = fase !== "listo";
  const textoBoton =
    fase === "ubicando" ? "Obteniendo ubicación…" : fase === "enviando" ? "Registrando…" : fase === "verificando" ? "Verificando…" : reintento ? `Reintentar ${accion}` : `Marcar ${accion}`;

  return (
    <div className="pila estrecho" style={{ margin: "0 auto" }}>
      <section className="tarjeta">
        <p className="etiqueta" style={{ margin: 0 }}>Hola,</p>
        <h1>{estado.nombre}</h1>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: "1rem", flexWrap: "wrap" }}>
          <div>
            <div className="reloj" aria-label="Hora oficial">{ahora ? horaLima(ahora) : "--:--"}</div>
            <div className="etiqueta">{ahora ? fechaLima(ahora) : ""} · hora de Lima</div>
          </div>
          <span className={`estado ${estado.estado}`}>{estado.estado === "dentro" ? "En jornada" : "Fuera de jornada"}</span>
        </div>
      </section>

      <button className={`btn accion ${accion}`} onClick={marcar} disabled={ocupado} aria-live="polite">
        {textoBoton}
        {!ocupado && <small>{accion === "entrada" ? "Registra tu llegada" : "Registra tu salida"}</small>}
      </button>

      {aviso && (
        <p className={`aviso ${aviso.tipo}`} role={aviso.tipo === "err" ? "alert" : "status"}>
          {aviso.texto}
        </p>
      )}

      <section className="tarjeta pila" style={{ gap: "0.6rem" }}>
        <div>
          <div className="etiqueta">Turno de hoy</div>
          {estado.turnosHoy.length === 0 ? (
            <b>Sin turno programado</b>
          ) : (
            estado.turnosHoy.map((t) => (
              <div key={t.id}>
                <b className="mono">{horaLima(t.inicio)} – {horaLima(t.fin)}</b>
                {fechaLima(t.fin) !== fechaLima(t.inicio) && <span className="chip azul" style={{ marginLeft: 6 }}>termina {fechaLima(t.fin)}</span>}
                {t.tolerancia > 0 && <span className="etiqueta"> · tolerancia {t.tolerancia} min</span>}
              </div>
            ))
          )}
        </div>
        <div>
          <div className="etiqueta">Última marca</div>
          <b>{estado.ultimaMarca ? `${estado.ultimaMarca.accion === "entrada" ? "Entrada" : "Salida"} · ${fechaLima(estado.ultimaMarca.hora)} ${horaLima(estado.ultimaMarca.hora)}` : "Aún no tienes marcas"}</b>
        </div>
        {estado.tramoAbierto && !estado.tramoAbierto.conTurno && <p className="aviso warn" style={{ margin: 0 }}>Tu entrada no coincidió con un turno programado. El administrador lo verá como incidencia.</p>}
      </section>
      <p className="etiqueta" style={{ textAlign: "center" }}>
        La ubicación se pide solo al marcar. Debes estar a 300 m o menos del local.
      </p>
    </div>
  );
}
