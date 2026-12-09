// Datos FICTICIOS para la base de ENSAYO: tres trabajadores y turnos de hoy y mañana.
// Uso: npm run sembrar-ensayo        (no usar en producción)
import { asegurarCuenta, servicio } from "./_cliente.mjs";

const sb = servicio();
const contrasena = process.env.SEED_PASSWORD || "ensayo-jirka-2026";
const gente = [
  { usuario: "ana.quispe", nombre: "Ana Quispe (ensayo)" },
  { usuario: "luis.ramos", nombre: "Luis Ramos (ensayo)" },
  { usuario: "kenji.tanaka", nombre: "Kenji Tanaka (ensayo)" },
];
const LIMA = -5 * 3600_000;
const hoy = new Date(Date.now() + LIMA).toISOString().slice(0, 10);
const instante = (dia, hhmm, sumaDias = 0) => {
  const [y, m, d] = dia.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d + sumaDias, h, mi) - LIMA).toISOString();
};

for (const [i, p] of gente.entries()) {
  const id = await asegurarCuenta(sb, { ...p, rol: "employee", contrasena });
  for (const extra of [0, 1]) {
    const turnos = i === 2
      ? [["12:00", "15:30", 0], ["18:30", "22:30", 0]] // turno partido
      : [["18:00", "02:00", 1]]; // pasa de medianoche
    for (const [ini, fin, cruza] of turnos) {
      await sb.from("shifts").upsert(
        { staff_id: id, starts_at: instante(hoy, ini, extra), ends_at: instante(hoy, fin, extra + cruza), grace_minutes: 5 },
        { onConflict: "staff_id,starts_at", ignoreDuplicates: true },
      );
    }
  }
  console.log(`✓ ${p.usuario}`);
}
console.log(`Listo. Contraseña de ensayo: ${contrasena}`);
