-- Ejecutar una vez después de 001, 002 y 003.
-- Cambios:
--   * Solo se marca la LLEGADA: una por trabajador y día (hora de Lima).
--   * Radio de 55 m.
--   * Cada marca guarda IP, dispositivo y navegador.
--   * Una sesión por cuenta: el último dispositivo que inicia sesión queda como
--     activo y cada cambio se registra en device_changes.
--   * Una llegada marcada hasta 1 hora después de un cambio de dispositivo se
--     señala como posible suplantación.
begin;

-- Ya no hay tramos abiertos que cerrar: cada llegada es un registro del día.
drop index if exists public.one_open_period;

alter table public.receipts drop constraint if exists receipts_distance_m_check;
alter table public.receipts add constraint receipts_distance_m_check check (distance_m between 0 and 55);
alter table public.receipts
  add column if not exists ip text,
  add column if not exists device_id text,
  add column if not exists user_agent text,
  add column if not exists flagged boolean not null default false,
  add column if not exists flag_reason text;

alter table public.staff
  add column if not exists active_device_id text,
  add column if not exists device_since timestamptz;

create table if not exists public.device_changes (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff,
  changed_at timestamptz not null default clock_timestamp(),
  from_device text,
  to_device text not null,
  ip text,
  user_agent text
);
create index if not exists device_changes_by_staff_time on public.device_changes(staff_id, changed_at);
alter table public.device_changes enable row level security;
revoke all on public.device_changes from public, anon, authenticated;
grant select, insert on public.device_changes to service_role;

-- Registra el dispositivo con el que se acaba de iniciar sesión.
-- Devuelve true si reemplazó a otro dispositivo (la otra sesión queda cerrada).
create or replace function public.register_device(p_actor uuid, p_device text, p_ip text, p_ua text)
returns boolean language plpgsql set search_path = '' as $$
declare previo text;
begin
  if p_device is null or length(p_device) < 16 then raise exception 'INVALID_INPUT'; end if;
  select active_device_id into previo from public.staff where id = p_actor for update;
  if not found then raise exception 'FORBIDDEN'; end if;
  if previo is not distinct from p_device then return false; end if;
  insert into public.device_changes(staff_id, from_device, to_device, ip, user_agent)
    values (p_actor, previo, p_device, left(p_ip, 64), left(p_ua, 300));
  update public.staff set active_device_id = p_device, device_since = clock_timestamp() where id = p_actor;
  return previo is not null;
end $$;

-- Marca la llegada del día. La hora, la distancia y la alerta las decide la base.
create or replace function public.mark_arrival(p_actor uuid, p_request uuid, p_lat double precision,
  p_lon double precision, p_ip text, p_device text, p_ua text)
returns table(request_id uuid, period_id uuid, marked_at timestamptz, flagged boolean)
language plpgsql set search_path = '' as $$
declare
  worker public.staff%rowtype;
  prior public.receipts%rowtype;
  origin public.venue.center%type;
  meters double precision;
  official timestamptz;
  new_period uuid;
  cambio timestamptz;
  sospecha boolean := false;
  motivo text;
begin
  select * into worker from public.staff where id = p_actor for update;
  if not found or not worker.active or worker.role <> 'employee' then raise exception 'FORBIDDEN'; end if;
  if p_request is null then raise exception 'INVALID_INPUT'; end if;
  -- Reintento con la misma clave: devuelve lo ya registrado.
  select r.* into prior from public.receipts r where r.staff_id = p_actor and r.request_id = p_request;
  if found then
    return query select prior.request_id, prior.period_id, prior.marked_at, prior.flagged;
    return;
  end if;
  if worker.active_device_id is not null and worker.active_device_id is distinct from p_device then
    raise exception 'OTHER_DEVICE';
  end if;
  if p_lat is null or p_lon is null or p_lat not between -90 and 90 or p_lon not between -180 and 180 then
    raise exception 'INVALID_INPUT';
  end if;
  select center into origin from public.venue where id = 1;
  if origin is null then raise exception 'VENUE_UNSET'; end if;
  meters := extensions.st_distance(origin, extensions.st_setsrid(extensions.st_makepoint(p_lon, p_lat), 4326)::extensions.geography);
  if meters > 55 then raise exception 'OUTSIDE_RADIUS' using detail = round(meters::numeric, 2)::text; end if;

  official := clock_timestamp();
  if exists (select 1 from public.periods p where p.staff_id = p_actor
      and (p.entered_at at time zone 'America/Lima')::date = (official at time zone 'America/Lima')::date) then
    raise exception 'ALREADY_IN';
  end if;

  select max(d.changed_at) into cambio from public.device_changes d
    where d.staff_id = p_actor and d.from_device is not null and d.changed_at > official - interval '1 hour';
  if cambio is not null then
    sospecha := true;
    motivo := 'Marcó ' || greatest(0, floor(extract(epoch from (official - cambio)) / 60))::int
      || ' min después de iniciar sesión en un dispositivo nuevo';
  end if;

  insert into public.periods(staff_id, entered_at) values (p_actor, official) returning id into new_period;
  insert into public.receipts(staff_id, request_id, period_id, kind, marked_at, distance_m, ip, device_id, user_agent, flagged, flag_reason)
    values (p_actor, p_request, new_period, 'in', official, meters, left(p_ip, 64), p_device, left(p_ua, 300), sospecha, motivo);
  return query select p_request, new_period, official, sospecha;
end $$;

revoke all on function public.register_device(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.register_device(uuid, text, text, text) to service_role;
revoke all on function public.mark_arrival(uuid, uuid, double precision, double precision, text, text, text) from public, anon, authenticated;
grant execute on function public.mark_arrival(uuid, uuid, double precision, double precision, text, text, text) to service_role;

-- La marca antigua (entrada/salida) ya no se usa.
revoke all on function public.mark_attendance(uuid, text, uuid, double precision, double precision) from service_role;
commit;
