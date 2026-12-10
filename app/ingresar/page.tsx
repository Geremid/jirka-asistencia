"use client";
import { useState } from "react";
import { api, ErrorApi } from "@/components/api";

export default function Ingresar() {
  const [usuario, setUsuario] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const vencida = !!params?.has("vencida");
  const otro = !!params?.has("otro");

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const r = await api<{ destino: string }>("/api/sesion", { method: "POST", json: { usuario, contrasena } });
      window.location.href = r.destino;
    } catch (err) {
      setError(err instanceof ErrorApi ? err.message : "No pudimos conectar. Revisa tu internet.");
      setEnviando(false);
    }
  }

  return (
    <div className="login-fondo">
      <div className="tarjeta estrecho" style={{ width: "100%" }}>
        <img className="login-logo" src="/logo-jirka.png" alt="Jirka Restaurant Nikkei" />
        <h1 style={{ textAlign: "center", fontSize: "1.3rem", letterSpacing: "0.18em", textTransform: "uppercase" }}>Asistencia</h1>
        <p className="etiqueta" style={{ textAlign: "center", marginTop: 0 }}>Ingresa con el usuario que te asignó Jirka.</p>
        {otro && !error && <p className="aviso warn">Tu cuenta se abrió en otro dispositivo y aquí se cerró la sesión. Si no fuiste tú, avisa al administrador.</p>}
        {vencida && !otro && !error && <p className="aviso info">Tu sesión venció. Ingresa otra vez.</p>}
        <p className="etiqueta" style={{ textAlign: "center", margin: 0, fontSize: "0.8rem" }}>Tu cuenta solo puede estar abierta en un celular a la vez.</p>
        <form className="form" onSubmit={enviar}>
          <label>
            Usuario
            <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
          </label>
          <label>
            Contraseña
            <input type="password" value={contrasena} onChange={(e) => setContrasena(e.target.value)} autoComplete="current-password" required />
          </label>
          {error && <p className="aviso err" role="alert">{error}</p>}
          <button className="btn" disabled={enviando}>{enviando ? "Ingresando…" : "Ingresar"}</button>
        </form>
      </div>
    </div>
  );
}
