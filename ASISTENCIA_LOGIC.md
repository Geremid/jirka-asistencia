# Jirka Asistencia · Reglas, integración y piloto

**Versión 1.2 · Documento funcional y guía de construcción**

## 1. Regla de marcación

Con sesión activa, el trabajador elige entrada o salida y el navegador solicita la ubicación actual. Usar `getCurrentPosition` con `enableHighAccuracy: true`, `maximumAge: 0` y `timeout: 15000`. La interfaz envía latitud, longitud, tipo de marca y una clave UUID única del intento.

El servidor deriva la identidad desde la sesión, consulta la ubicación fija del restaurante y la hora oficial, y calcula la distancia geodésica WGS84 en metros. A **300 m exactos se acepta**. Sobre 300 m se rechaza. No usar precisión reportada como filtro adicional. El requisito geográfico de asistencia es estar dentro del radio.

La base valida también que la cuenta esté activa y que la acción corresponda al estado de asistencia. Estas comprobaciones vinculan el registro al trabajador correcto y evitan entradas duplicadas o salidas sin entrada.

Cada intento tiene un UUID idempotente. Si la respuesta de red se pierde, consultar ese intento o repetirlo con la misma clave. La base devuelve el mismo comprobante en lugar de registrar dos veces. Un intento nuevo corresponde a una acción deliberada nueva. La transacción guarda un único instante de servidor, la marca y el tramo de asistencia.

## 2. Identidad, API y seguridad

Supabase Auth gestiona sesiones. Para admitir usuario y contraseña sin exponer los correos personales, el servidor traduce el alias válido a `alias@staff.jirka.invalid` y usa `signInWithPassword`. El alta usa Admin API desde el servidor con `email_confirm=true`. Vincula cada UID de Auth a `staff.id`. El alta debe poder reintentarse sin crear usuarios duplicados. En V1 el alias no cambia. La recuperación de contraseña la inicia el administrador.

Usar Next.js App Router, TypeScript y Route Handlers. Validar cada sesión con Auth `getUser()` y comprobar el perfil activo y su rol en cada operación. El cliente de servicio Supabase es únicamente del servidor. El rol de servicio puede leer/escribir datos protegidos, así que las rutas deben validar el rol y filtrar siempre por UID en consultas personales. Validar Origin en mutaciones con cookies, limitar intentos de acceso y marcas, y usar respuestas privadas sin caché. No registrar claves, contraseñas, cuerpos de marcas ni coordenadas.

Rutas sugeridas:

| Método y ruta | Acceso y resultado |
|---|---|
| POST /api/sesion · DELETE /api/sesion | Acceso y cierre de sesión. Mensaje de error genérico. |
| GET /api/mi-asistencia · GET /api/mis-marcas | Estado e historial propio, con paginación. |
| GET /api/mis-marcas/intentos/{uuid} | Consultar comprobante de un envío incierto propio. |
| POST /api/marcas | Validar sesión y esquema, derivar UID, llamar a `mark_attendance`. |
| POST /api/admin/personal · PATCH /api/admin/personal/{id} | Crear, desactivar y recuperar cuentas. Proteger al último administrador activo. |
| POST /api/admin/turnos | Crear turno fechado. Validar solapamientos y serializar altas por trabajador. |
| GET /api/admin/reporte · GET /api/admin/exportar | Entregar el mismo conjunto filtrado al panel y al XLSX. |
| POST /api/admin/tramos/{id}/cierre | Cerrar un tramo abierto con hora efectiva y motivo, mediante `admin_close`. |

Solicitud de marca:

```json
{
  "requestId": "aa190440-014f-42c3-8ac3-2994ac9f89ba",
  "accion": "entrada",
  "latitud": -10.0,
  "longitud": -76.0
}
```

Coordenadas ilustrativas. Validar UUID, números finitos y rangos latitud −90 a 90 y longitud −180 a 180. El cliente no envía UID, hora, radio ni distancia. La respuesta incluye `requestId`, `tramoId`, `accion` y `horaOficial` ISO con zona. Responder HTTP 200 al crear una marca o al devolver el mismo recibo de un reintento.

Errores: 400 para datos inválidos, 401 para sesión vencida, 403 para rol o cuenta inactiva, 409 para acción incompatible con el estado o clave reutilizada con otro tipo, 422 para ubicación fuera del radio, 404 para elementos inexistentes y 429 para exceso de intentos. `VENUE_UNSET` es error de configuración y no debe aparentar una marca correcta.

## 3. Turnos e indicadores

Guardar instantes como `timestamptz` y presentarlos en `America/Lima`. Los turnos tienen inicio y fin fechados, incluso si cruzan medianoche. Permitir turnos partidos con varios tramos y configurar una tolerancia por turno, inicializada en cero.

Al marcar entrada, asociar un turno si la hora oficial cae entre dos horas antes de su inicio y el fin exclusivo, y hay exactamente una coincidencia. Con cero o varias coincidencias, registrar sin turno y mostrar incidencia. La salida conserva el turno de la entrada. Evitar y avisar sobre solapamientos.

- **Fecha operativa:** fecha local del inicio del turno. Sin turno, fecha local de la entrada.
- **Tardanza:** comparar la primera entrada del turno con inicio más tolerancia. Redondear hacia arriba los minutos excedentes. Ejemplo con inicio 18:00 y tolerancia 5, 18:05:00 es puntual y 18:05:01 equivale a 1 minuto. Las entradas después de una pausa no crean otra tardanza. Sin entrada, mostrar “Sin entrada”. Sin turno, “No evaluable”.
- **Horas cerradas:** sumar segundos de los tramos que tienen salida. Mostrar horas y minutos completos, permitiendo acumulados mayores a 24 horas. Un tramo abierto cuenta como cero y se marca pendiente.
- **Presentes ahora:** personas con tramo abierto en el momento de consulta. Presentar aparte del resumen del rango filtrado.
- **Salida olvidada:** el administrador confirma hora efectiva, escribe motivo de al menos cinco caracteres y cierra. Conservar hora atribuida, hora del registro administrativo, autor y motivo. Si salida y regularización ocurren simultáneamente, solo una debe cerrar.

No cerrar automáticamente al final del turno. No aceptar registros offline con horas retroactivas. En caída de red o permiso denegado, no confirmar ni inventar una marca. Indicar el error y permitir reintento. Si la marca nunca llegó al servidor, el administrador gestiona la incidencia con el procedimiento que Jirka defina.

## 4. Excel y conciliación

Descargar un libro `.xlsx` real con cuatro hojas: **Resumen**, **Turnos**, **Tramos** y **Marcas**. Usar fecha y hora como celdas de fecha y duración con formato `[h]:mm`. Poner nombres, usuarios y motivos como texto para evitar fórmulas involuntarias. Los filtros inclusivos por fecha operativa, empleado, estado del tramo y puntualidad deben dar el mismo resultado en pantalla y archivo. La exportación obtiene todas las páginas desde una sola instantánea. Sin resultados, conservar encabezados.

| Hoja | Contenido |
|---|---|
| Resumen | Por trabajador: turnos con entrada y tardanza, minutos tarde, tramos pendientes y horas cerradas. |
| Turnos | Turnos programados, incluso sin entrada, con horario, tolerancia, primera entrada y tardanza. |
| Tramos | Cada entrada y salida, duración, estado y datos de regularización cuando corresponda. |
| Marcas | Cada comprobante presencial con ID del intento y tramo, usuario, tipo, hora oficial y distancia. |

Ejemplo de conciliación: turno del 08/12 a las 18:00 al 09/12 a las 02:00, tolerancia 5 min. Tramos 18:12–22:00 (3 h 48 min) y 22:30–02:05 (3 h 35 min). El resumen debe mostrar 7 h 23 min, un turno tarde por 7 min, cero pendientes y cuatro marcas si todas fueron marcadas desde la web.

## 5. Construcción con Codex

Crea la aplicación en un repositorio nuevo e independiente con Next.js App Router, TypeScript y Supabase. Lee primero `PRD.md`, `ASISTENCIA_LOGIC.md` y `supabase/001_asistencia.sql`. Inicia Next.js sin reemplazar estos archivos maestros. Añade un gestor de paquetes, lockfile, scripts, `.gitignore`, flujo de inicio local y configuración de Supabase.

Implementa login, control de roles, alta de usuarios, jornada de un toque, historial, administración de turnos, incidencias y XLSX. Usa la hora del servidor y el RPC de la migración. Comparte los cálculos entre panel y exportación. Las claves secretas no pueden formar parte del JavaScript de cliente. Utiliza datos ficticios de ensayo y documenta cualquier comprobación que dependa del Supabase de prueba.

## 6. Lista de comprobación del piloto

- Aplicar `supabase/001_asistencia.sql` a Supabase de ensayo nuevo. Confirmar que sin ubicación del local no se acepta ninguna marca.
- Confirmar usuario activo, usuario desactivado, sesión vencida, rol de empleado y rol de administrador.
- Cambiar reloj del celular. La hora registrada debe seguir siendo la del servidor y mostrarse en Lima.
- Probar puntos a 299,9 m y 300,1 m del centro con `ST_Project`. Probar también el límite exacto del comparador en una operación SQL de prueba.
- Probar permiso concedido y denegado, falta de internet y pérdida de respuesta tras commit. Repetir el mismo UUID no crea una marca adicional.
- Probar entrada duplicada, salida sin entrada, doble envío simultáneo y salida regularizada en simultáneo.
- Comparar panel y Excel con el turno nocturno de arriba, un turno partido, turno sin marcas, empleado sin turno y una salida pendiente.
- Intentar que un trabajador consulte registros de otro. Debe recibir denegación.
- Probar Excel vacío, paginado, acumulados sobre 24 horas y datos que comiencen con `=`.
- Hacer piloto en Android y iPhone con HTTPS, coordenadas verificadas en el local y el responsable de Jirka. Revisar que el radio incluya exactamente las zonas donde desean permitir las marcas.

**Coordenadas reales y tolerancia de tardanza deben acordarse con Jirka antes de operar con personal.**