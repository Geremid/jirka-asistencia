/** Mensajes de la interfaz (español peruano). Compartidos entre cliente y servidor. */
import { horaLima } from "./time";

export const MSG = {
  marcaOk: (accion: "entrada" | "salida", iso: string) =>
    `${accion === "entrada" ? "Entrada" : "Salida"} registrada a las ${horaLima(iso)}`,
  fueraRadio: (m: number) =>
    `Estás a ${(Math.round(m * 10) / 10).toLocaleString("es-PE")} m del local. El límite es 100 m. Acércate y vuelve a intentar`,
  sinUbicacion: "No pudimos obtener tu ubicación. Activa el permiso e inténtalo otra vez",
  verificando: "Estamos verificando si tu marca se registró",
  noConfirmada: "No pudimos confirmar tu marca. Revisa tu conexión y vuelve a intentar.",
  localSinConfigurar: "El local aún no tiene ubicación configurada. Avisa al administrador. No se registró la marca.",
  yaDentro: "Ya tienes una entrada abierta. Actualizamos tu estado.",
  sinEntrada: "No tienes una entrada abierta. Actualizamos tu estado.",
  sesionVencida: "Tu sesión venció. Ingresa otra vez.",
  demasiados: "Demasiados intentos. Espera un momento y vuelve a intentar.",
  accesoInvalido: "Usuario o contraseña incorrectos.",
} as const;
