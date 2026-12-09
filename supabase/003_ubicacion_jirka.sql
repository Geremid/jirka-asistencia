-- Ubicación del restaurante (centro del radio de 100 m).
-- Fuente: pin de Google Maps de Jirka Restaurant Nikkei, Huaraz.
-- Ojo: PostGIS recibe primero la LONGITUD y luego la LATITUD.
update public.venue
set center = extensions.st_setsrid(extensions.st_makepoint(-77.5216743, -9.537305), 4326)::extensions.geography
where id = 1;

select title, extensions.st_y(center::extensions.geometry) as latitud, extensions.st_x(center::extensions.geometry) as longitud
from public.venue where id = 1;
