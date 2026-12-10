# Jirka Asistencia

Marcación de llegada por geolocalización (radio de 55 m, una cuenta por celular) para **Jirka Restaurant Nikkei · Huaraz**.
Next.js (App Router) + TypeScript + Supabase. Documentos maestros: [`PRD.md`](PRD.md), [`ASISTENCIA_LOGIC.md`](ASISTENCIA_LOGIC.md) y [`supabase/001_asistencia.sql`](supabase/001_asistencia.sql).

## Puesta en marcha (ensayo)

1. Crea un proyecto Supabase **exclusivo** para asistencia. En *Authentication → Providers → Email* desactiva el registro público (*Allow new users to sign up*).
2. En el editor SQL ejecuta, una sola vez y en orden:
   - `supabase/001_asistencia.sql` (archivo maestro, no se modifica)
   - `supabase/002_turnos.sql` (alta de turnos serializada y sin solapamientos)
   - `supabase/003_ubicacion_jirka.sql` (centro del radio)
   - `supabase/004_llegadas_dispositivo.sql` (solo llegada, 55 m, IP y una sesión por celular)
3. Copia `.env.example` a `.env.local` y completa los valores. `SUPABASE_SERVICE_ROLE_KEY` solo vive en el servidor.
4. Instala y crea el primer administrador (proceso controlado del servidor):
   ```bash
   npm ci
   npm run crear-admin -- admin.jirka "Administración Jirka"
   npm run configurar-local -- <latitud> <longitud>   # centro del radio de 55 m
   npm run sembrar-ensayo                             # opcional: datos ficticios
   npm run dev
   ```
5. Abre http://localhost:3000. La geolocalización del navegador funciona en `localhost`; en cualquier otro dominio exige **HTTPS**.

Mientras `venue.center` sea nulo, la base rechaza todas las marcas (`VENUE_UNSET`) y la app lo informa sin aparentar una marca correcta.

## Scripts

| Comando | Uso |
|---|---|
| `npm run dev` / `build` / `start` | Desarrollo, compilación y servidor de producción |
| `npm test` | Pruebas de cálculos (conciliación del documento, tardanza, filtros, instantánea) y del Excel |
| `npm run lint` | Chequeo de tipos |
| `npm run crear-admin -- <usuario> "<Nombre>"` | Primer administrador (contraseña de `ADMIN_PASSWORD` o generada) |
| `npm run configurar-local -- <lat> <lon>` | Ubicación exacta del restaurante |
| `npm run sembrar-ensayo` | Trabajadores y turnos ficticios (solo ensayo) |

## Estructura

```
app/
  ingresar/                  login con usuario y contraseña
  (trabajador)/mi-asistencia jornada de un toque
  (trabajador)/mi-historial  historial propio paginado
  admin/                     hoy · jornadas · personal · turnos
  api/                       route handlers (ver ASISTENCIA_LOGIC.md §2)
lib/
  domain/report.ts           cálculos compartidos por panel y Excel (puros, probados)
  domain/time.ts             hora de Lima, formatos dd/mm/aaaa y 24 h
  xlsx.ts                    libro con Resumen, Turnos, Tramos y Marcas
  auth.ts                    getUser() + perfil activo + rol en cada operación
  supabase/server.ts         cliente de sesión y cliente service_role (solo servidor)
supabase/                    migraciones
scripts/                     tareas controladas del servidor
public/                      logo e ícono Jirka
```

## Decisiones de seguridad

- El navegador nunca habla con las tablas: todas tienen RLS sin políticas y sin permisos para `anon`/`authenticated`. Solo el servidor usa `service_role`, después de validar sesión (`getUser()`), cuenta activa y rol.
- La identidad de la marca sale de la sesión; el cliente solo envía `requestId`, `accion`, `latitud` y `longitud` (esquema estricto).
- La distancia y la hora oficial las calcula la base (`mark_attendance`); las coordenadas no se guardan ni se registran en logs.
- Mutaciones con cookie validan `Origin` contra `APP_ORIGIN`. Respuestas `private, no-store`.
- Límite de intentos de acceso y de marcas en memoria (una instancia). Con varias instancias, moverlo a un almacén compartido.
- Alias de usuario → `alias@staff.jirka.invalid`; nunca se exponen correos personales. Baja lógica: conserva registros y bloquea el ingreso.
- No se puede desactivar al último administrador activo.

## Marca

Paleta del Manual de Identidad Corporativa: rojo `#C11F31`, negro `#000000`, azul `#8FADBF`, marrón `#964C33`, con fondo blanco cálido `#FAF7F0` (PRD). Tipografía Bahnschrift (respaldo web: Barlow). Las acciones siempre llevan texto además de color.

## Comprobaciones que dependen del Supabase de ensayo

Están en la lista del piloto (`ASISTENCIA_LOGIC.md` §6) y no se pueden cubrir con pruebas unitarias: puntos a 299,9 m y 300,1 m con `ST_Project`, concurrencia de marcas y regularizaciones, reintento con el mismo UUID tras perder la respuesta, usuario desactivado/sesión vencida, acceso cruzado entre trabajadores, y el piloto en Android/iPhone con HTTPS en el local.

## Dependencias

`npm audit` reporta avisos transitivos de `exceljs` (`unzipper`, `uuid`: solo afectan lectura/ZIP, aquí solo se escribe) y de `next` (`postcss` de compilación). Revisar al actualizar versiones.

## Publicar en Cloudflare Workers

1. `npx.cmd wrangler login` (una vez; en PowerShell usa `npx.cmd`).
2. `npm run cf:deploy` — compila sin secretos (`scripts/cf-build.mjs` deja solo las `NEXT_PUBLIC_*`) y publica.
3. Secretos en Cloudflare (una vez, o al rotarlos):
   - `npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY`
   - `npx wrangler secret put APP_ORIGIN` → `https://jirka-asistencia.jirka-asistencia.workers.dev`

Prueba local con el motor de Workers: `npm run cf:preview` (usa `.dev.vars`, excluido de git).
