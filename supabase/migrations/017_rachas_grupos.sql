-- 017: Rachas en grupo. Un grupo de amigos comparte la racha: la semana (lunes a domingo) cuenta si
-- CUALQUIERA del grupo jugó un turno confirmado. Se cuenta desde la semana en que se creó el grupo.
-- Justicia: la semana con un turno suspendido por lluvia no corta la racha ("protegida"), y cada amigo
-- invitado que se suma y juega le da al grupo un comodín (máximo 2 guardados) que salva una semana sin jugar.
-- Sin ranking público: se compite por metas (4, 8, 12... semanas); premios y beneficios los define el complejo.
-- Acceso por código de invitación (sin cuenta), como casi todos los clientes.

create table if not exists public.racha_grupos (
  id       uuid primary key default gen_random_uuid(),
  codigo   text not null unique,
  nombre   text not null check (length(nombre) between 2 and 40),
  creada   timestamptz not null default now(),
  origen_ip text
);
create table if not exists public.racha_miembros (
  id       uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.racha_grupos(id) on delete cascade,
  nombre   text not null check (length(nombre) between 2 and 60),
  clave    text not null,               -- clave_tel del WhatsApp
  creador  boolean not null default false,
  unido    timestamptz not null default now(),
  unique (grupo_id, clave)
);
alter table public.racha_grupos enable row level security;
alter table public.racha_miembros enable row level security;
drop policy if exists "racha grupos: dueño" on public.racha_grupos;
drop policy if exists "racha miembros: dueño" on public.racha_miembros;
create policy "racha grupos: dueño" on public.racha_grupos for all using (public.es_duenio()) with check (public.es_duenio());
create policy "racha miembros: dueño" on public.racha_miembros for all using (public.es_duenio()) with check (public.es_duenio());
create index if not exists racha_miembros_clave on public.racha_miembros (clave);

-- Nombre corto para mostrar: "Juan P."
create or replace function public.nombre_corto(p text) returns text
language sql immutable as $$
  select trim(initcap(split_part(trim(coalesce(p, '')), ' ', 1)) ||
         coalesce(' ' || upper(left(nullif(split_part(trim(coalesce(p, '')), ' ', 2), ''), 1)) || '.', ''))
$$;

-- Estado de la racha de un grupo
create or replace function public.racha_grupo(p_grupo uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  g         public.racha_grupos;
  v_sem     date := date_trunc('week', public.hoy_ar())::date;
  v_ini     date;
  v_jugadas date[];
  v_lluvia  date[];
  v_ganados int;
  v_usados  int := 0;
  v_stock   int;
  v_actual  int := 0;
  v_mejor   int := 0;
  v_w       date;
  v_marca   text;
  v_marcas  jsonb := '{}'::jsonb;
  v_ultimas jsonb := '[]'::jsonb;
  v_proximo boolean;
  i         int;
begin
  select * into g from public.racha_grupos where id = p_grupo;
  if g.id is null then return null; end if;
  v_ini := date_trunc('week', (g.creada at time zone 'America/Argentina/Buenos_Aires'))::date;

  select coalesce(array_agg(distinct date_trunc('week', r.fecha)::date), '{}') into v_jugadas
    from public.reservas r join public.racha_miembros m on m.grupo_id = g.id and m.clave = public.clave_tel(r.cliente_telefono)
   where r.estado = 'confirmada' and r.suspension is null and coalesce(r.asistencia, '') <> 'ausente'
     and r.fecha >= v_ini and public.inicio_turno(r.fecha, r.hora_inicio) <= now();

  select coalesce(array_agg(distinct date_trunc('week', r.fecha)::date), '{}') into v_lluvia
    from public.reservas r join public.racha_miembros m on m.grupo_id = g.id and m.clave = public.clave_tel(r.cliente_telefono)
   where r.suspension = 'clima' and r.fecha >= v_ini and r.fecha <= public.hoy_ar();

  -- Comodines ganados: amigos invitados (no el creador) que jugaron después de sumarse
  select count(*) into v_ganados from public.racha_miembros m
   where m.grupo_id = g.id and not m.creador and exists (
     select 1 from public.reservas r where public.clave_tel(r.cliente_telefono) = m.clave and r.estado = 'confirmada'
        and r.suspension is null and r.fecha >= (m.unido at time zone 'America/Argentina/Buenos_Aires')::date
        and public.inicio_turno(r.fecha, r.hora_inicio) <= now());

  -- Semanas cerradas (desde la creación hasta la anterior a esta)
  v_w := v_ini;
  while v_w < v_sem loop
    v_stock := least(2, v_ganados - v_usados);
    if v_w = any (v_jugadas) then v_actual := v_actual + 1; v_marca := 'si';
    elsif v_w = any (v_lluvia) then v_marca := 'lluvia';
    elsif v_stock > 0 then v_usados := v_usados + 1; v_marca := 'comodin';
    else v_actual := 0; v_marca := 'no';
    end if;
    v_mejor := greatest(v_mejor, v_actual);
    v_marcas := v_marcas || jsonb_build_object(v_w::text, v_marca);
    v_w := v_w + 7;
  end loop;
  -- Esta semana (todavía en juego)
  if v_sem = any (v_jugadas) then v_actual := v_actual + 1; v_marcas := v_marcas || jsonb_build_object(v_sem::text, 'si'); end if;
  v_mejor := greatest(v_mejor, v_actual);

  for i in reverse 7..0 loop
    v_ultimas := v_ultimas || to_jsonb(coalesce(v_marcas ->> (v_sem - 7 * i)::text, case when v_sem - 7 * i < v_ini then 'antes' else 'no' end));
  end loop;

  select exists (select 1 from public.reservas r join public.racha_miembros m on m.grupo_id = g.id and m.clave = public.clave_tel(r.cliente_telefono)
     where r.estado = 'confirmada' and r.suspension is null and r.fecha between public.hoy_ar() and v_sem + 6
       and public.inicio_turno(r.fecha, r.hora_inicio) > now()) into v_proximo;

  return jsonb_build_object(
    'id', g.id, 'codigo', g.codigo, 'nombre', g.nombre,
    'actual', v_actual, 'mejor', v_mejor,
    'jugo_esta_semana', v_sem = any (v_jugadas), 'turno_esta_semana', v_proximo,
    'comodines', greatest(0, least(2, v_ganados - v_usados)), 'comodines_usados', v_usados,
    'ultimas', v_ultimas,
    'miembros', (select coalesce(jsonb_agg(jsonb_build_object('nombre', public.nombre_corto(m.nombre), 'creador', m.creador) order by m.creador desc, m.unido), '[]')
                   from public.racha_miembros m where m.grupo_id = g.id)
  );
end $$;
revoke all on function public.racha_grupo(uuid) from public, anon, authenticated;

create or replace function public.limite_ip_rachas() returns void
language plpgsql security definer set search_path = public as $$
declare v_ip text;
begin
  begin
    v_ip := nullif(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1), '');
  exception when others then v_ip := null; end;
  if v_ip is not null and (select count(*) from public.racha_grupos where origen_ip = v_ip and creada > now() - interval '1 hour') >= 10 then
    raise exception 'Se crearon muchos grupos desde esta conexión. Probá de nuevo en un rato.' using errcode = 'P0001';
  end if;
end $$;

-- Crear un grupo (queda el creador como primer integrante)
create or replace function public.crear_grupo_racha(p_nombre text, p_mi_nombre text, p_telefono text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_clave text := public.clave_tel(p_telefono); v_cod text; v_id uuid; v_ip text;
begin
  if length(trim(coalesce(p_nombre, ''))) < 2 then raise exception 'Ponele un nombre al grupo.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_mi_nombre, ''))) < 2 then raise exception 'Completá tu nombre.' using errcode = 'P0001'; end if;
  if v_clave is null or length(v_clave) <> 10 then raise exception 'Revisá tu WhatsApp: 10 números, con característica y sin 0 ni 15.' using errcode = 'P0001'; end if;
  if (select count(*) from public.racha_miembros where clave = v_clave) >= 5 then raise exception 'Ya estás en 5 grupos, que es el máximo.' using errcode = 'P0001'; end if;
  perform public.limite_ip_rachas();
  begin v_ip := nullif(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1), ''); exception when others then v_ip := null; end;
  loop
    v_cod := upper(substr(translate(md5(random()::text || clock_timestamp()::text), '01', ''), 1, 6));
    exit when length(v_cod) = 6 and not exists (select 1 from public.racha_grupos where codigo = v_cod);
  end loop;
  insert into public.racha_grupos (codigo, nombre, origen_ip) values (v_cod, left(trim(p_nombre), 40), v_ip) returning id into v_id;
  insert into public.racha_miembros (grupo_id, nombre, clave, creador) values (v_id, left(trim(p_mi_nombre), 60), v_clave, true);
  return public.racha_grupo(v_id);
end $$;

-- Sumarse a un grupo con el código de invitación
create or replace function public.unirse_grupo_racha(p_codigo text, p_mi_nombre text, p_telefono text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_clave text := public.clave_tel(p_telefono); v_id uuid;
begin
  select id into v_id from public.racha_grupos where codigo = upper(trim(coalesce(p_codigo, '')));
  if v_id is null then raise exception 'No encontramos ese grupo. Revisá el link de invitación.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_mi_nombre, ''))) < 2 then raise exception 'Completá tu nombre.' using errcode = 'P0001'; end if;
  if v_clave is null or length(v_clave) <> 10 then raise exception 'Revisá tu WhatsApp: 10 números, con característica y sin 0 ni 15.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.racha_miembros where grupo_id = v_id and clave = v_clave) then return public.racha_grupo(v_id); end if;
  if (select count(*) from public.racha_miembros where grupo_id = v_id) >= 20 then raise exception 'El grupo ya tiene 20 integrantes, que es el máximo.' using errcode = 'P0001'; end if;
  if (select count(*) from public.racha_miembros where clave = v_clave) >= 5 then raise exception 'Ya estás en 5 grupos, que es el máximo.' using errcode = 'P0001'; end if;
  insert into public.racha_miembros (grupo_id, nombre, clave) values (v_id, left(trim(p_mi_nombre), 60), v_clave);
  return public.racha_grupo(v_id);
end $$;

-- Ver grupos por código (los que el celular tiene guardados) o los del usuario logueado
create or replace function public.ver_grupos_racha(p_codigos text[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.racha_grupo(g.id) order by g.creada), '[]')
    from public.racha_grupos g where g.codigo = any ((coalesce(p_codigos, '{}'::text[]))[1:10])
$$;

create or replace function public.mis_grupos_racha() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.racha_grupo(m.grupo_id)), '[]')
    from public.racha_miembros m
   where auth.uid() is not null and m.clave = (select public.clave_tel(telefono) from public.perfiles where id = auth.uid())
$$;

-- Para el inicio: cuántos grupos y personas tienen la racha viva (sin nombres)
create or replace function public.rachas_resumen() returns jsonb
language sql stable security definer set search_path = public as $$
  with gr as (select public.racha_grupo(id) r from public.racha_grupos)
  select jsonb_build_object(
    'grupos_vivos', (select count(*) from gr where (r ->> 'actual')::int > 0),
    'grupos', (select count(*) from gr),
    'jugadores', (select count(distinct clave) from public.racha_miembros))
$$;

revoke execute on function public.ranking_rachas(int) from anon, authenticated;
grant execute on function public.crear_grupo_racha(text, text, text), public.unirse_grupo_racha(text, text, text),
  public.ver_grupos_racha(text[]), public.rachas_resumen() to anon, authenticated;
grant execute on function public.mis_grupos_racha() to authenticated;
