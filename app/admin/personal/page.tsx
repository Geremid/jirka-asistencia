"use client";
import { useCallback, useEffect, useState } from "react";
import { api, ErrorApi } from "@/components/api";

interface Persona { id: string; username: string; display_name: string; role: "employee" | "admin"; active: boolean }

export default function Personal() {
  const [lista, setLista] = useState<Persona[]>([]);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "err"; texto: string } | null>(null);
  const [nuevo, setNuevo] = useState({ usuario: "", nombre: "", rol: "employee", contrasena: "" });
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(() => {
    api<{ personal: Persona[] }>("/api/admin/personal").then((r) => setLista(r.personal)).catch((e) => setAviso({ tipo: "err", texto: e.message }));
  }, []);
  useEffect(cargar, [cargar]);

  const msg = (e: unknown) => setAviso({ tipo: "err", texto: e instanceof ErrorApi ? e.message : "No pudimos conectar." });

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setAviso(null);
    try {
      await api("/api/admin/personal", { method: "POST", json: nuevo });
      setAviso({ tipo: "ok", texto: `Cuenta “${nuevo.usuario}” creada. Entrega la contraseña en persona.` });
      setNuevo({ usuario: "", nombre: "", rol: "employee", contrasena: "" });
      cargar();
    } catch (err) {
      msg(err);
    } finally {
      setEnviando(false);
    }
  }

  async function cambiarActivo(p: Persona) {
    const texto = p.active ? `¿Dar de baja a ${p.display_name}? Sus registros se conservan y no podrá ingresar.` : `¿Reactivar a ${p.display_name}?`;
    if (!confirm(texto)) return;
    try {
      await api(`/api/admin/personal/${p.id}`, { method: "PATCH", json: { activo: !p.active } });
      setAviso({ tipo: "ok", texto: p.active ? `${p.display_name} fue dado de baja.` : `${p.display_name} fue reactivado.` });
      cargar();
    } catch (err) {
      msg(err);
    }
  }

  async function restablecer(p: Persona) {
    const nueva = prompt(`Nueva contraseña para ${p.display_name} (mínimo 8 caracteres):`);
    if (!nueva) return;
    try {
      await api(`/api/admin/personal/${p.id}`, { method: "PATCH", json: { contrasena: nueva } });
      setAviso({ tipo: "ok", texto: `Contraseña de ${p.display_name} actualizada. Entrégala en persona.` });
    } catch (err) {
      msg(err);
    }
  }

  return (
    <div className="pila">
      <div className="titulo-pag"><h1>Personal</h1></div>
      <form className="tarjeta form" onSubmit={crear}>
        <h2>Nueva cuenta</h2>
        <div className="form-fila">
          <label>Usuario<input value={nuevo.usuario} onChange={(e) => setNuevo({ ...nuevo, usuario: e.target.value.toLowerCase() })} pattern="[a-z0-9._\-]{3,32}" title="3 a 32 caracteres: a-z, 0-9, punto, guion" autoCapitalize="none" required /></label>
          <label>Nombre visible<input value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} maxLength={80} required /></label>
          <label>
            Rol
            <select value={nuevo.rol} onChange={(e) => setNuevo({ ...nuevo, rol: e.target.value })}>
              <option value="employee">Trabajador</option>
              <option value="admin">Administrador</option>
            </select>
          </label>
          <label>Contraseña inicial<input type="text" value={nuevo.contrasena} onChange={(e) => setNuevo({ ...nuevo, contrasena: e.target.value })} minLength={8} maxLength={72} autoComplete="new-password" required /></label>
          <button className="btn" disabled={enviando}>{enviando ? "Creando…" : "Crear cuenta"}</button>
        </div>
        <p className="etiqueta" style={{ margin: 0 }}>No hay registro público: solo el administrador crea cuentas. El usuario no se puede cambiar después.</p>
      </form>
      {aviso && <p className={`aviso ${aviso.tipo}`} role="status">{aviso.texto}</p>}
      <div className="tabla-wrap">
        <table>
          <thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            {lista.length === 0 && <tr><td colSpan={5} className="vacio">Sin cuentas.</td></tr>}
            {lista.map((p) => (
              <tr key={p.id} style={p.active ? undefined : { opacity: 0.6 }}>
                <td>{p.display_name}</td>
                <td className="mono">{p.username}</td>
                <td>{p.role === "admin" ? <span className="chip azul">Administrador</span> : <span className="chip">Trabajador</span>}</td>
                <td>{p.active ? <span className="chip puntual">Activo</span> : <span className="chip">De baja</span>}</td>
                <td style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                  <button className="btn sec chico" onClick={() => restablecer(p)} disabled={!p.active}>Restablecer contraseña</button>
                  <button className="btn sec chico" onClick={() => cambiarActivo(p)}>{p.active ? "Dar de baja" : "Reactivar"}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
