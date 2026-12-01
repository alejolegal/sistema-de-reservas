-- "Empleado" pasa a llamarse "Control" y sus permisos se acotan:
-- ve turnos, clientes y pagos, carga turnos a mano y cobra el saldo,
-- pero no maneja turnos fijos, estadísticas, precios, ajustes ni roles.

alter table public.perfiles drop constraint if exists perfiles_rol_check;
update public.perfiles set rol = 'control' where rol = 'empleado';
alter table public.perfiles add constraint perfiles_rol_check check (rol in ('cliente', 'control', 'duenio'));

create or replace function public.es_staff() returns boolean
language sql stable as $$ select public.mi_rol() in ('control', 'duenio') $$;

create or replace function public.cambiar_rol(p_usuario uuid, p_rol text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_duenio() then raise exception 'Solo el dueño puede cambiar roles.' using errcode = 'P0001'; end if;
  if p_rol not in ('cliente', 'control') then raise exception 'Rol no válido.' using errcode = 'P0001'; end if;
  if p_usuario = auth.uid() then raise exception 'No podés cambiar tu propio rol.' using errcode = 'P0001'; end if;
  update public.perfiles set rol = p_rol where id = p_usuario and rol <> 'duenio';
end $$;

-- Turnos fijos: solo el dueño
drop policy if exists "turnos fijos: personal" on public.turnos_fijos;
create policy "turnos fijos: dueño" on public.turnos_fijos for all using (public.es_duenio()) with check (public.es_duenio());

create or replace function public.baja_turno_fijo(p_id uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.es_duenio() then raise exception 'Solo el dueño maneja los turnos fijos.' using errcode = 'P0001'; end if;
  update public.turnos_fijos set activo = false, hasta = least(coalesce(hasta, public.hoy_ar()), public.hoy_ar()) where id = p_id;
  update public.reservas set estado = 'cancelada', motivo = 'Turno fijo dado de baja', cancelada_en = now()
   where turno_fijo_id = p_id and estado = 'confirmada' and public.inicio_turno(fecha, hora_inicio) > now();
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.generar_turnos_fijos(p_dias int default 56) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cfg      jsonb := (select datos from public.ajustes where id = 1);
  t        record;
  d        date;
  v_hoy    date := public.hoy_ar();
  v_total  int;
  v_desc   int;
  v_creadas int := 0;
  v_conf   jsonb := '[]'::jsonb;
begin
  if not (public.es_sistema() or public.es_duenio()) then raise exception 'Solo el dueño maneja los turnos fijos.' using errcode = 'P0001'; end if;

  for t in
    select tf.*, c.nombre as c_nombre, c.precio_hora
      from public.turnos_fijos tf join public.canchas c on c.id = tf.cancha_id
     where tf.activo and not c.archivada
  loop
    for d in
      select g::date from generate_series(greatest(t.desde, v_hoy), least(coalesce(t.hasta, v_hoy + p_dias), v_hoy + p_dias), interval '1 day') g
       where extract(dow from g) = t.dia_semana
    loop
      continue when exists (select 1 from public.reservas where turno_fijo_id = t.id and fecha = d);
      continue when exists (select 1 from public.fechas_cerradas where fecha = d);
      continue when public.inicio_turno(d, t.hora_inicio + t.horas) <= now();

      v_desc := 0;
      if coalesce((cfg ->> 'descuentoActivo')::boolean, false) and t.horas >= 2 then
        v_desc := round(t.precio_hora * coalesce((cfg ->> 'descuentoSegundaHora')::numeric, 0) / 100);
      end if;
      v_total := t.precio_hora * t.horas - v_desc;

      begin
        insert into public.reservas (
          usuario_id, cliente_nombre, cliente_telefono, cancha_id, cancha_nombre, fecha, hora_inicio, horas,
          precio_total, descuento, monto_senia, estado, metodo_pago, pago_estado, turno_fijo_id, creada_por
        ) values (
          t.usuario_id, t.cliente_nombre, t.cliente_telefono, t.cancha_id, t.c_nombre, d, t.hora_inicio, t.horas,
          v_total, v_desc, 0, 'confirmada', 'fijo', 'en_cancha', t.id, t.creado_por
        );
        v_creadas := v_creadas + 1;
      exception when exclusion_violation then
        v_conf := v_conf || jsonb_build_object('turno_fijo_id', t.id, 'cliente', t.cliente_nombre, 'fecha', d);
      end;
    end loop;
  end loop;

  return jsonb_build_object('creadas', v_creadas, 'conflictos', v_conf);
end $$;
