"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ErrorApi } from "@/components/api";
import { MSG } from "@/lib/domain/mensajes";
import { mensajeAlAzar } from "@/lib/domain/motivacion";
import { fechaLima, horaLima } from "@/lib/domain/time";

interface Estado {
  nombre: string;
  horaServidor: string;
  llegadaHoy: string | null;
  ultimaLlegada: string | null;
}
interface Recibo { requestId: string; horaOficial: string }
interface Intento { requestId: string }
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
  const [reintento, setReintento] = useState<Intento | null>(null);
  const desfase = useRef(0);
  const [ahora, setAhora] = useState<Date | null>(null);
  const [motivacion, setMotivacion] = useState<string | null>(null);
  useEffect(() => setMotivacion(mensajeAlAzar()), []);

  const cargar = useCallback(async () => {
    const e = await api<Estado>("/api/mi-asistencia");
    desfase.current = new Date(e.horaServidor).getTime() - Date.now();
    setEstado(e);
  }, []);

  /** Consulta un intento incierto antes de permitir reenviarlo. */
  const verificar = useCallback(
    async (p: Intento) => {
      setFase("verificando");
      setAviso({ tipo: "info", texto: MSG.verificando });
      try {
        const r = await api<Recibo>(`/api/mis-marcas/intentos/${p.requestId}`);
        sessionStorage.removeItem(CLAVE_PENDIENTE);
        setReintento(null);
        setAviso({ tipo: "ok", texto: MSG.marcaOk(r.horaOficial) });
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
    if (!estado || (estado.llegadaHoy && !reintento)) return;
    const intento = reintento ?? { requestId: crypto.randomUUID() };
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
        json: { requestId: intento.requestId, latitud: pos.coords.latitude, longitud: pos.coords.longitude },
      });
      sessionStorage.removeItem(CLAVE_PENDIENTE);
      setReintento(null);
      setAviso({ tipo: "ok", texto: MSG.marcaOk(r.horaOficial) });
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

  const yaLlego = !!estado.llegadaHoy && !reintento;
  const ocupado = fase !== "listo" || yaLlego;
  const textoBoton =
    fase === "ubicando" ? "Obteniendo ubicación…" : fase === "enviando" ? "Registrando…" : fase === "verificando" ? "Verificando…" : yaLlego ? `Llegada registrada · ${horaLima(estado.llegadaHoy!)}` : reintento ? "Reintentar llegada" : "Marcar llegada";

  return (
    <div className="pila estrecho" style={{ margin: "0 auto" }}>
      <section className="tarjeta saludo">
        <p className="etiqueta" style={{ margin: 0 }}>Hola,</p>
        <h1>{estado.nombre}</h1>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: "1rem", flexWrap: "wrap" }}>
          <div>
            <div className="reloj" aria-label="Hora oficial">{ahora ? horaLima(ahora) : "--:--"}</div>
            <div className="etiqueta">{ahora ? fechaLima(ahora) : ""} · hora de Lima</div>
          </div>
          <span className={`estado ${estado.llegadaHoy ? "dentro" : "fuera"}`}>{estado.llegadaHoy ? "Llegada marcada" : "Sin marcar hoy"}</span>
        </div>
      </section>

      <button className={`btn accion ${yaLlego ? "salida" : "entrada"}`} onClick={marcar} disabled={ocupado} aria-live="polite">
        {textoBoton}
        {!ocupado && <small>Una vez al día, al llegar al local</small>}
      </button>

      {aviso && (
        <p className={`aviso ${aviso.tipo}`} role={aviso.tipo === "err" ? "alert" : "status"}>
          {aviso.texto}
        </p>
      )}

      <section className="tarjeta pila" style={{ gap: "0.6rem" }}>
        <div>
          <div className="etiqueta">Última llegada</div>
          <b>{estado.ultimaLlegada ? `${fechaLima(estado.ultimaLlegada)} ${horaLima(estado.ultimaLlegada)}` : "Aún no tienes marcas"}</b>
        </div>
      </section>
      {motivacion && (
        <div className="kenji-msg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/kenji-saludo.png" alt="" aria-hidden width={400} height={281} decoding="async" draggable={false} />
          <p className="kenji-burbuja" aria-live="polite">
            <small>KENJI</small>
            {motivacion}
          </p>
        </div>
      )}
      <p className="etiqueta" style={{ textAlign: "center" }}>
        La ubicación se pide solo al marcar. Debes estar a 55 m o menos del local.
      </p>
    </div>
  );
}
