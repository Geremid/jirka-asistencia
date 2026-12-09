# Jirka Asistencia · Producto y pantallas

**Versión 1.2 · Jirka Restaurant Nikkei · Huaraz**

## Objetivo

Un trabajador entra a la web, inicia sesión y toca **Marcar entrada** o **Marcar salida**. La aplicación toma la ubicación del navegador y, si el servidor confirma que está a 300 m o menos del restaurante, registra la marca con hora del servidor. El administrador consulta asistencia, tardanzas y horas trabajadas, y descarga el reporte en Excel.

La asistencia funciona desde celulares y computadoras con navegador. No requiere QR ni equipo adicional en el local. La web debe usar HTTPS para solicitar ubicación.

## Personas y permisos

| Usuario | Puede hacer |
|---|---|
| Trabajador | Iniciar sesión con credenciales asignadas, marcar entrada y salida, ver su estado y consultar su historial personal. |
| Administrador | Gestionar trabajadores y accesos, programar turnos, consultar y filtrar registros, regularizar una salida olvidada con motivo y exportar Excel. |

No hay registro público. El administrador o una persona autorizada crea las cuentas. Dar de baja a alguien conserva sus registros históricos. El primer administrador se configura mediante un proceso controlado del servidor.

## Experiencia del trabajador

1. Abre el enlace de Jirka Asistencia e inicia sesión con usuario y contraseña.
2. Ve su nombre, el turno de hoy, la última marca y el botón que corresponde a su estado.
3. Toca **Marcar entrada** o **Marcar salida**. Si todavía no dio permiso de ubicación, el navegador se lo solicita. Con el permiso activo, el proceso requiere un solo toque.
4. El servidor obtiene la hora y distancia, revisa que no exista una transición incompatible y registra la marca.
5. La página muestra el resultado y la hora oficial. Si la ubicación falla, informa cómo reintentar.

El botón cambia según el registro: sin tramo abierto ofrece **Marcar entrada**. Con una entrada pendiente de salida ofrece **Marcar salida**. El trabajador ve solo sus propios datos.

## Experiencia del administrador

El inicio del panel presenta quién está trabajando ahora, tardanzas, horas cerradas y pendientes. Los filtros por trabajador, fecha operativa, puntualidad y estado se aplican igual al panel y al archivo Excel.

La gestión permite crear y desactivar cuentas, ayudar a restablecer contraseñas, asignar turnos con tolerancia y cerrar un tramo cuando alguien olvidó marcar la salida. Una regularización pide hora efectiva y motivo, y registra quién la hizo y cuándo. El sistema no inventa la hora de salida al final del turno.

## Mapa de páginas

| Ruta | Contenido |
|---|---|
| /ingresar | Usuario y contraseña, aviso de error y acceso a la jornada. |
| /mi-asistencia | Estado, turno, última marca y una sola acción disponible. |
| /mi-historial | Entradas, salidas, horas cerradas y salidas pendientes del propio usuario. |
| /admin | Presentes ahora, tardanzas, horas y pendientes del día en hora de Lima. |
| /admin/jornadas | Filtros y detalle de turnos, tramos, incidencias y regularizaciones. |
| /admin/personal | Alta, baja lógica y recuperación asistida de acceso. |
| /admin/turnos | Turnos fechados, incluidos los que pasan de medianoche, y tolerancia. |

## Interfaz

Usar español peruano, reloj de 24 horas y fecha dd/mm/aaaa. Diseñar primero para celular. Tomar como referencias el rojo Jirka #C11F31, negro y blanco cálido #FAF7F0. La acción siempre se identifica por texto además del color. Si aún no se dispone del logo aprobado, mostrar “Jirka Asistencia”. Kenji puede aparecer como elemento opcional, sin tapar la acción.

Mensajes clave:

- Marca correcta: “Entrada registrada a las 18:12”. La hora proviene del servidor.
- Fuera del radio: “Estás a {distancia} m del local. El límite es 100 m. Acércate y vuelve a intentar”.
- Sin ubicación: “No pudimos obtener tu ubicación. Activa el permiso e inténtalo otra vez”.
- Respuesta incierta: “Estamos verificando si tu marca se registró”. Consultar el intento antes de volver a enviarlo.

## Privacidad y límites del producto

La ubicación se solicita únicamente cuando se marca. El servidor calcula y guarda la distancia en metros junto con el comprobante. Descarta las coordenadas originales y no las escribe en logs. La hora del teléfono no interviene.

El radio solo confirma que el celular reportó un punto dentro de 300 m. Ese círculo también cubre calles cercanas y el navegador puede reportar ubicaciones simuladas. La primera versión no incluye verificación de identidad por selfie.

El producto organiza asistencia interna. Planilla, pagos, descuentos por tardanza y cálculo de horas extra requieren reglas que Jirka deberá definir aparte.

## Preparación del proyecto

- Crear un repositorio GitHub privado, separado del repositorio de la carta digital.
- Crear un proyecto Supabase exclusivo para asistencia y configurar URLs de acceso. Desactivar el registro público.
- Aplicar una vez `supabase/001_asistencia.sql` a una base de ensayo nueva.
- Crear las cuentas iniciales y cargar la ubicación exacta del restaurante. Mientras `venue.center` sea nulo, la base rechaza marcas.
- Probar en ensayo, configurar el dominio HTTPS y luego hacer un piloto en Huaraz antes de cargar asistencia operativa.

Configuración de servidor de referencia: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` y `APP_ORIGIN`. La clave de servicio solo existe en el servidor.