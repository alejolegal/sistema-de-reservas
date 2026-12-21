-- 018 · Turnos de la Academia
-- El dueño o el personal reservan horarios para los entrenamientos de la Academia desde "Cargar turno".
-- No se cobran (precio 0) y en la web pública el horario se ve como "Academia" en vez de "Ocupado".

alter table public.reservas add column if not exists academia boolean not null default false;

-- Crea el turno (y, si se pide, el mismo turno las semanas siguientes). Los días cerrados o con
-- el horario ocupado se saltean y se informan; no pisa a nadie.
create or replace function public.crear_turno_academia(
  p_cancha text, p_fecha date, p_hora int, p_horas int default 1, p_semanas int default 1, p_notas text default ''
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cfg        jsonb := (select datos from public.ajustes where id = 1);
  v_apertura int := coalesce((cfg ->> 'horaApertura')::int, 9);
  v_cierre   int := coalesce((cfg ->> 'horaCierre')::int, 24);
  v_cancha   public.canchas;
  v_fecha    date;
  v_r        public.reservas;
  v_creados  jsonb := '[]'::jsonb;
  v_salteados jsonb := '[]'::jsonb;
begin
  if not public.es_staff() then
    raise exception 'Solo el personal puede cargar turnos de la Academia.' using errcode = 'P0001';
  end if;
  select * into v_cancha from public.canchas where id = p_cancha and not archivada;
  if not found then raise exception 'La cancha elegida no está disponible.' using errcode = 'P0001'; end if;
  if p_fecha is null or p_fecha < public.hoy_ar() - 7 then
    raise exception 'Elegí una fecha de esta semana en adelante.' using errcode = 'P0001';
  end if;
  if p_horas is null or p_horas < 1 or p_horas > 4 then
    raise exception 'El entrenamiento puede durar entre 1 y 4 horas.' using errcode = 'P0001';
  end if;
  if p_hora is null or p_hora < v_apertura or p_hora + p_horas > v_cierre then
    raise exception 'El turno está fuera del horario del complejo.' using errcode = 'P0001';
  end if;
  if p_semanas is null or p_semanas < 1 or p_semanas > 12 then
    raise exception 'Se puede repetir hasta 12 semanas.' using errcode = 'P0001';
  end if;

  perform public.vencer_pendientes();

  for i in 0 .. p_semanas - 1 loop
    v_fecha := p_fecha + i * 7;
    if exists (select 1 from public.fechas_cerradas where fecha = v_fecha) then
      v_salteados := v_salteados || jsonb_build_object('fecha', v_fecha, 'motivo', 'El complejo está cerrado');
      continue;
    end if;
    begin
      insert into public.reservas (
        cliente_nombre, cliente_telefono, cancha_id, cancha_nombre, fecha, hora_inicio, horas,
        precio_total, descuento, monto_senia, cargo_servicio, estado, metodo_pago, pago_estado,
        saldo_cobrado, academia, notas, creada_por, confirmada_en
      ) values (
        'Academia Un Show Más', '', v_cancha.id, v_cancha.nombre, v_fecha, p_hora, p_horas,
        0, 0, 0, 0, 'confirmada', 'manual', 'manual',
        true, true, trim(coalesce(p_notas, '')), auth.uid(), now()
      ) returning * into v_r;
      v_creados := v_creados || jsonb_build_object('id', v_r.id, 'codigo', v_r.codigo, 'fecha', v_r.fecha);
    exception when exclusion_violation then
      v_salteados := v_salteados || jsonb_build_object('fecha', v_fecha, 'motivo', 'Ese horario ya estaba ocupado');
    end;
  end loop;

  return jsonb_build_object('creados', v_creados, 'salteados', v_salteados);
end $$;

revoke all on function public.crear_turno_academia(text, date, int, int, int, text) from public, anon;
grant execute on function public.crear_turno_academia(text, date, int, int, int, text) to authenticated;

-- La web pública ve los turnos de la Academia como "Academia" (columna nueva: hay que recrearla).
drop function if exists public.ocupacion(date, date);
create function public.ocupacion(p_desde date, p_hasta date)
returns table(cancha_id text, fecha date, hora_inicio smallint, horas smallint, estado text, nombre_corto text, fijo boolean, academia boolean)
language sql stable security definer set search_path = public as $$
  select r.cancha_id, r.fecha, r.hora_inicio, r.horas, r.estado,
         case when r.academia then 'Academia'
              when r.estado = 'confirmada' and coalesce((select (datos ->> 'mostrarNombres')::boolean from ajustes where id = 1), true)
              then split_part(trim(r.cliente_nombre), ' ', 1)
                   || coalesce(' ' || nullif(upper(left(split_part(trim(r.cliente_nombre), ' ', 2), 1)), '') || '.', '')
         end,
         r.turno_fijo_id is not null,
         r.academia
    from public.reservas r
   where r.fecha between p_desde and least(p_hasta, p_desde + 62)
     and (r.estado = 'confirmada' or (r.estado = 'pendiente_pago' and (r.vence_en is null or r.vence_en > now())))
$$;
grant execute on function public.ocupacion(date, date) to anon, authenticated;
