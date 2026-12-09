-- Complemento a 001_asistencia.sql (no lo reemplaza). Ejecutar una vez después de 001.
-- Alta de turnos serializada por trabajador: bloquea la fila del trabajador y
-- rechaza solapamientos con otro turno del mismo trabajador.
begin;
create function public.admin_create_shift(p_actor uuid,p_staff uuid,p_start timestamptz,
  p_end timestamptz,p_grace integer)
returns uuid language plpgsql set search_path = '' as $$
declare new_id uuid;
begin
  if not exists (select 1 from public.staff where id=p_actor and active and role='admin') then raise exception 'FORBIDDEN'; end if;
  perform 1 from public.staff where id=p_staff and role='employee' for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_start is null or p_end is null or p_end <= p_start or p_grace is null or p_grace not between 0 and 120 then
    raise exception 'INVALID_INPUT';
  end if;
  if exists (select 1 from public.shifts s where s.staff_id=p_staff and s.starts_at < p_end and s.ends_at > p_start) then
    raise exception 'SHIFT_OVERLAP';
  end if;
  insert into public.shifts(staff_id,starts_at,ends_at,grace_minutes) values (p_staff,p_start,p_end,p_grace)
    returning id into new_id;
  return new_id;
end $$;
revoke all on function public.admin_create_shift(uuid,uuid,timestamptz,timestamptz,integer) from public,anon,authenticated;
grant execute on function public.admin_create_shift(uuid,uuid,timestamptz,timestamptz,integer) to service_role;
commit;
