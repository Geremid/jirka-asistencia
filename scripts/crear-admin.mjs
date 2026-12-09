// Proceso controlado para crear el PRIMER administrador.
// Uso: npm run crear-admin -- <usuario> "<Nombre visible>"
// La contraseña se toma de ADMIN_PASSWORD o se genera y se muestra una sola vez.
import { randomBytes } from "node:crypto";
import { asegurarCuenta, servicio } from "./_cliente.mjs";

const [usuario, nombre] = process.argv.slice(2);
if (!usuario || !nombre || !/^[a-z0-9._-]{3,32}$/.test(usuario)) {
  console.error('Uso: npm run crear-admin -- <usuario> "<Nombre visible>"');
  process.exit(1);
}
const contrasena = process.env.ADMIN_PASSWORD || randomBytes(9).toString("base64url");
const sb = servicio();
await asegurarCuenta(sb, { usuario, nombre, rol: "admin", contrasena });
console.log(`Administrador "${usuario}" listo.`);
if (!process.env.ADMIN_PASSWORD) console.log(`Contraseña generada (guárdala ahora, no se vuelve a mostrar): ${contrasena}`);
