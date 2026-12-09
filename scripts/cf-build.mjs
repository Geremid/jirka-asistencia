// Compila para Cloudflare sin meter secretos en el código del Worker.
// OpenNext copia los archivos .env al paquete, así que durante la compilación
// solo quedan las variables públicas (NEXT_PUBLIC_*). La llave secreta y
// APP_ORIGIN se cargan en Cloudflare como secretos (wrangler secret put).
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const LOCAL = ".env.local";
const RESPALDO = ".env.local.cf-respaldo";
const PROD = ".env.production.local";

if (existsSync(RESPALDO)) throw new Error(`Existe ${RESPALDO}: restáuralo a ${LOCAL} antes de compilar.`);
if (!existsSync(LOCAL)) throw new Error(`Falta ${LOCAL}.`);

const publicas = readFileSync(LOCAL, "utf8").split(/\r?\n/).filter((l) => /^NEXT_PUBLIC_[A-Z_]+=/.test(l));
renameSync(LOCAL, RESPALDO);
try {
  writeFileSync(PROD, publicas.join("\n") + "\n");
  execSync("npx opennextjs-cloudflare build", { stdio: "inherit" });
} finally {
  rmSync(PROD, { force: true });
  renameSync(RESPALDO, LOCAL);
}
const env = readFileSync(".open-next/cloudflare/next-env.mjs", "utf8");
if (/sb_secret_|SUPABASE_SERVICE_ROLE_KEY/.test(env)) throw new Error("La llave secreta quedó en el paquete. No publiques.");
console.log("Paquete sin secretos ✔");
