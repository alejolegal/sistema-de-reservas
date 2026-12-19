-- 016: Rachas. Una semana (de lunes a domingo) "cuenta" si el cliente jugó al menos un turno confirmado
-- (que ya empezó, no suspendido ni marcado ausente). La racha es la cantidad de semanas seguidas jugando.
-- Sigue viva mientras juegue esta semana o haya jugado la anterior (tiene hasta el domingo para salvarla).
-- Como casi todos reservan sin cuenta, la racha va por número de WhatsApp (mismos 10 dígitos que Utils.claveTelefono).

create or replace function public.clave_tel(p text) returns text
language sql immutable as $$
  select nullif(right(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '^0+', ''), '^549?', ''), 10), '')
$$;

create or replace function public.racha_de_clave(p_clave text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_sem     date := date_trunc('week', public.hoy_ar())::date;
  v_semanas date[];
  v_w       date;
  v_actual  int := 0;
  v_mejor   int := 0;
  v_corrida int := 0;
  v_prev    date;
  v_ultimas boolean[] := '{}';
  v_proximo boolean;
  i         int;
begin
  if p_clave is null or length(p_clave) < 8 then
    return jsonb_build_object('actual', 0, 'mejor', 0, 'jugo_esta_semana', false, 'turno_esta_semana', false, 'ultimas', '[]'::jsonb, 'total_semanas', 0);
  end if;

  select coalesce(array_agg(distinct date_trunc('week', r.fecha)::date order by date_trunc('week', r.fecha)::date), '{}')
    into v_semanas
    from public.reservas r
   where public.clave_tel(r.cliente_telefono) = p_clave
     and r.estado = 'confirmada' and r.suspension is null
     and coalesce(r.asistencia, '') <> 'ausente'
     and public.inicio_turno(r.fecha, r.hora_inicio) <= now();

  -- Racha actual: desde esta semana (si ya jugó) o desde la anterior, hacia atrás
  v_w := case when v_sem = any (v_semanas) then v_sem else v_sem - 7 end;
  while v_w = any (v_semanas) loop
    v_actual := v_actual + 1;
    v_w := v_w - 7;
  end loop;

  -- Mejor racha histórica
  foreach v_w in array v_semanas loop
    v_corrida := case when v_prev is not null and v_w = v_prev + 7 then v_corrida + 1 else 1 end;
    v_mejor := greatest(v_mejor, v_corrida);
    v_prev := v_w;
  end loop;

  -- Últimas 8 semanas (de la más vieja a esta)
  for i in reverse 7..0 loop
    v_ultimas := v_ultimas || ((v_sem - 7 * i) = any (v_semanas));
  end loop;

  select exists (
    select 1 from public.reservas r
     where public.clave_tel(r.cliente_telefono) = p_clave and r.estado = 'confirmada' and r.suspension is null
       and r.fecha between public.hoy_ar() and v_sem + 6 and public.inicio_turno(r.fecha, r.hora_inicio) > now()
  ) into v_proximo;

  return jsonb_build_object(
    'actual', v_actual, 'mejor', v_mejor,
    'jugo_esta_semana', v_sem = any (v_semanas),
    'turno_esta_semana', v_proximo,
    'ultimas', to_jsonb(v_ultimas),
    'total_semanas', coalesce(array_length(v_semanas, 1), 0)
  );
end $$;
revoke all on function public.racha_de_clave(text) from public, anon, authenticated;

-- La racha del cliente que está logueado (por el WhatsApp de su perfil o el de sus reservas)
create or replace function public.mi_racha() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_clave text;
begin
  if auth.uid() is null then return null; end if;
  select public.clave_tel(telefono) into v_clave from public.perfiles where id = auth.uid();
  if v_clave is null then
    select public.clave_tel(cliente_telefono) into v_clave from public.reservas where usuario_id = auth.uid() order by creada desc limit 1;
  end if;
  return public.racha_de_clave(v_clave);
end $$;

-- La racha de quien hizo una reserva (página del turno, con su enlace secreto)
create or replace function public.racha_reserva(p_id uuid, p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.racha_de_clave(public.clave_tel(r.cliente_telefono)) from public.reservas r where r.id = p_id and r.token = p_token
$$;

-- Ranking público: solo nombre y la inicial del apellido, rachas vivas de 2 semanas o más
create or replace function public.ranking_rachas(p_limite int default 5) returns table (nombre text, semanas int)
language sql stable security definer set search_path = public as $$
  with claves as (
    select public.clave_tel(r.cliente_telefono) clave,
           (array_agg(r.cliente_nombre order by r.creada desc))[1] ultimo_nombre
      from public.reservas r
     where r.estado = 'confirmada' and r.fecha >= public.hoy_ar() - 21 and public.clave_tel(r.cliente_telefono) is not null
     group by 1
  ), calc as (
    select c.ultimo_nombre, (public.racha_de_clave(c.clave) ->> 'actual')::int actual from claves c
  )
  select trim(initcap(split_part(trim(ultimo_nombre), ' ', 1)) ||
              coalesce(' ' || upper(left(nullif(split_part(trim(ultimo_nombre), ' ', 2), ''), 1)) || '.', '')) as nombre,
         actual as semanas
    from calc where actual >= 2
   order by actual desc, nombre
   limit least(greatest(coalesce(p_limite, 5), 1), 20)
$$;

grant execute on function public.mi_racha() to authenticated;
grant execute on function public.racha_reserva(uuid, uuid) to anon, authenticated;
grant execute on function public.ranking_rachas(int) to anon, authenticated;
