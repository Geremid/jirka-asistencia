-- Ejecutar una vez en un proyecto Supabase nuevo con PostGIS en extensions.
begin;
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;

create table public.staff (
  id uuid primary key references auth.users(id),
  username text not null unique check (username ~ '^[a-z0-9._-]{3,32}$'),
  display_name text not null check (length(trim(display_name)) > 0),
  role text not null check (role in ('employee','admin')),
  active boolean not null default true
);
create table public.venue (
  id integer primary key check (id = 1),
  title text not null,
  center extensions.geography(Point,4326)
);
insert into public.venue values (1,'Jirka Restaurant Nikkei · Huaraz',null);

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  grace_minutes integer not null default 0 check (grace_minutes between 0 and 120),
  unique (staff_id, starts_at),
  unique (staff_id,id)
);
create table public.periods (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff,
  shift_id uuid,
  entered_at timestamptz not null,
  exited_at timestamptz check (exited_at >= entered_at),
  close_source text check (close_source in ('mark','admin')),
  closed_by uuid references public.staff,
  close_reason text,
  close_recorded_at timestamptz,
  unique (staff_id,id),
  foreign key (staff_id,shift_id) references public.shifts(staff_id,id),
  check ((exited_at is null) = (close_source is null)),
  check ((close_source is not distinct from 'admin') =
    (closed_by is not null and close_reason is not null and close_recorded_at is not null))
);
create unique index one_open_period on public.periods(staff_id) where exited_at is null;
create index periods_by_employee_time on public.periods(staff_id,entered_at);
create index periods_by_shift on public.periods(shift_id);
create table public.receipts (
  staff_id uuid not null references public.staff,
  request_id uuid not null,
  period_id uuid not null,
  kind text not null check (kind in ('in','out')),
  marked_at timestamptz not null,
  distance_m double precision not null check (distance_m between 0 and 100),
  primary key (staff_id,request_id),
  unique (period_id,kind),
  foreign key (staff_id,period_id) references public.periods(staff_id,id)
);

-- El backend verifica sesión antes de usar service_role. Las funciones usan los
-- privilegios del invocador. Ninguna tabla se expone directamente al navegador.
do $$
declare tbl text;
begin
  foreach tbl in array array['staff','venue','shifts','periods','receipts']
  loop
    execute format('alter table public.%I enable row level security',tbl);
    execute format('revoke all on public.%I from public, anon, authenticated',tbl);
    execute format('grant select,insert,update,delete on public.%I to service_role',tbl);
  end loop;
end $$;

create function public.mark_attendance(p_actor uuid,p_kind text,p_request uuid,
  p_lat double precision,p_lon double precision)
returns table(request_id uuid, period_id uuid, kind text, marked_at timestamptz)
language plpgsql set search_path = '' as $$
declare
  worker public.staff%rowtype;
  prior public.receipts%rowtype;
  origin public.venue.center%type;
  meters double precision;
  official timestamptz;
  active_period uuid;
  eligible uuid[];
begin
  select * into worker from public.staff where id=p_actor for update;
  if not found or not worker.active or worker.role <> 'employee' then raise exception 'FORBIDDEN'; end if;
  if p_kind is null or p_kind not in ('in','out') or p_request is null then raise exception 'INVALID_INPUT'; end if;
  select r.* into prior from public.receipts r where r.staff_id=p_actor and r.request_id=p_request;
  if found then
    if prior.kind <> p_kind then raise exception 'KEY_CONFLICT'; end if;
    return query select prior.request_id,prior.period_id,prior.kind,prior.marked_at;
    return;
  end if;
  if p_lat is null or p_lon is null or p_lat not between -90 and 90 or p_lon not between -180 and 180 then
    raise exception 'INVALID_INPUT';
  end if;
  select center into origin from public.venue where id=1;
  if origin is null then raise exception 'VENUE_UNSET'; end if;
  meters := extensions.st_distance(origin,extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography);
  if meters > 100 then raise exception 'OUTSIDE_RADIUS' using detail=round(meters::numeric,2)::text; end if;
  official := clock_timestamp();
  select p.id into active_period from public.periods p where p.staff_id=p_actor and p.exited_at is null;
  if p_kind='in' then
    if active_period is not null then raise exception 'ALREADY_IN'; end if;
    select array_agg(s.id) into eligible from public.shifts s where s.staff_id=p_actor
      and official >= s.starts_at - interval '2 hours' and official < s.ends_at;
    insert into public.periods(staff_id,shift_id,entered_at)
      values (p_actor,case when cardinality(eligible)=1 then eligible[1] end,official)
      returning id into active_period;
  else
    if active_period is null then raise exception 'NO_OPEN_PERIOD'; end if;
    update public.periods set exited_at=official,close_source='mark' where id=active_period;
  end if;
  insert into public.receipts(staff_id,request_id,period_id,kind,marked_at,distance_m)
    values (p_actor,p_request,active_period,p_kind,official,meters);
  return query select p_request,active_period,p_kind,official;
end $$;

create function public.admin_close(p_actor uuid,p_period uuid,p_exit timestamptz,p_reason text)
returns void language plpgsql set search_path = '' as $$
declare target public.periods%rowtype; recorded timestamptz;
begin
  if not exists (select 1 from public.staff where id=p_actor and active and role='admin') then raise exception 'FORBIDDEN'; end if;
  select * into target from public.periods where id=p_period;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform 1 from public.staff where id=target.staff_id for update;
  select * into target from public.periods where id=p_period for update;
  if target.exited_at is not null then raise exception 'ALREADY_CLOSED'; end if;
  recorded := clock_timestamp();
  if p_exit is null or p_exit < target.entered_at or p_exit > recorded or coalesce(length(trim(p_reason)),0) < 5 then
    raise exception 'INVALID_CORRECTION';
  end if;
  update public.periods set exited_at=p_exit,close_source='admin',closed_by=p_actor,
    close_reason=trim(p_reason),close_recorded_at=recorded where id=p_period;
end $$;

revoke all on function public.mark_attendance(uuid,text,uuid,double precision,double precision),public.admin_close(uuid,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.mark_attendance(uuid,text,uuid,double precision,double precision),public.admin_close(uuid,uuid,timestamptz,text) to service_role;
-- Una fila por turno, incluso si aún no hay entrada. Se reusa para no contar
-- dos tardanzas cuando un turno incluye una pausa.
create view public.shift_summary with (security_invoker=true) as
select s.id as shift_id, s.staff_id, s.starts_at, s.ends_at, s.grace_minutes,
  (s.starts_at at time zone 'America/Lima')::date as operational_date,
  min(p.entered_at) as first_entry,
  case when min(p.entered_at) is not null then greatest(0,
    ceil(extract(epoch from (min(p.entered_at)-s.starts_at))/60 - s.grace_minutes)::integer)
    end as late_minutes,
  coalesce(sum(extract(epoch from (p.exited_at-p.entered_at))),0) as closed_seconds,
  count(p.id) filter (where p.exited_at is null) as open_count
from public.shifts s left join public.periods p on p.shift_id=s.id
group by s.id;

create view public.period_report with (security_invoker=true) as
select p.*, coalesce(s.operational_date,(p.entered_at at time zone 'America/Lima')::date) as operational_date,
  s.late_minutes as shift_late_minutes,
  extract(epoch from (p.exited_at-p.entered_at)) as closed_seconds
from public.periods p left join public.shift_summary s on s.shift_id=p.shift_id;

revoke all on public.shift_summary, public.period_report from public,anon,authenticated;
grant select on public.shift_summary, public.period_report to service_role;
commit;
