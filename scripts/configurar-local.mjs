// Registra la ubicación exacta del restaurante (centro del radio de 300 m).
// Uso: npm run configurar-local -- <latitud> <longitud>
// Mientras venue.center sea nulo, la base rechaza todas las marcas (VENUE_UNSET).
import { servicio } from "./_cliente.mjs";

const [lat, lon] = process.argv.slice(2).map(Number);
if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
  console.error("Uso: npm run configurar-local -- <latitud> <longitud>   (ej. -9.5277 -77.5278)");
  process.exit(1);
}
const sb = servicio();
const { error } = await sb.from("venue").update({ center: `SRID=4326;POINT(${lon} ${lat})` }).eq("id", 1);
if (error) {
  console.error("No se pudo guardar:", error.message);
  process.exit(1);
}
console.log(`Ubicación del local guardada: ${lat}, ${lon}. Verifícala en el local antes del piloto.`);
