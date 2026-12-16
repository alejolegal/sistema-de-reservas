-- 011: Inscripciones a la Escuelita de fútbol y a la Pretemporada.
--  · Se inscriben desde la web (inscripcion.html) con la función crear_inscripcion (sin cuenta).
--  · Abren el 17/12/2026 a las 12:00 (hora AR): antes de eso la base rechaza la inscripción.
--  · Escuelita: desde 7 años. Pretemporada: desde 12 años. Menores de 18: datos del padre, madre o tutor.
--  · Solo el dueño ve y edita las inscripciones (tienen datos de salud).

create table if not exists public.inscripciones (
  id                   uuid primary key default gen_random_uuid(),
  numero               bigint generated always as identity,
  actividad            text not null check (actividad in ('escuelita', 'pretemporada')),
  nombre               text not null,
  apellido             text not null,
  dni                  text not null,
  fecha_nacimiento     date not null,
  domicilio            text not null,
  localidad            text not null,
  telefono             text not null,          -- WhatsApp de contacto (del participante o del tutor)
  email                text,
  tutor_nombre         text,
  tutor_dni            text,
  tutor_vinculo        text,
  obra_social          text,
  emergencia_nombre    text not null,
  emergencia_telefono  text not null,
  lesion               boolean not null default false,
  lesion_detalle       text,
  turno_preferido      text not null default 'indistinto' check (turno_preferido in ('manana', 'tarde', 'indistinto')),
  acepta_salud         boolean not null,
  acepta_imagen        boolean not null,
  estado               text not null default 'inscripto' check (estado in ('inscripto', 'contactado', 'baja')),
  notas                text not null default '',
  origen_ip            text,
  creada               timestamptz not null default now(),
  unique (actividad, dni)
);

alter table public.inscripciones enable row level security;
drop policy if exists "inscripciones: dueño" on public.inscripciones;
create policy "inscripciones: dueño" on public.inscripciones
  for all using (public.es_duenio()) with check (public.es_duenio());

create or replace function public.crear_inscripcion(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_abre      timestamptz := '2026-12-17 12:00:00-03';
  v_act       text := coalesce(p ->> 'actividad', '');
  v_nombre    text := left(trim(coalesce(p ->> 'nombre', '')), 60);
  v_apellido  text := left(trim(coalesce(p ->> 'apellido', '')), 60);
  v_dni       text := regexp_replace(coalesce(p ->> 'dni', ''), '\D', '', 'g');
  v_nac       date;
  v_edad      int;
  v_dom       text := left(trim(coalesce(p ->> 'domicilio', '')), 120);
  v_loc       text := left(trim(coalesce(p ->> 'localidad', '')), 60);
  v_tel       text := regexp_replace(coalesce(p ->> 'telefono', ''), '\D', '', 'g');
  v_email     text := nullif(lower(left(trim(coalesce(p ->> 'email', '')), 120)), '');
  v_tnom      text := nullif(left(trim(coalesce(p ->> 'tutor_nombre', '')), 80), '');
  v_tdni      text := nullif(regexp_replace(coalesce(p ->> 'tutor_dni', ''), '\D', '', 'g'), '');
  v_tvin      text := nullif(left(trim(coalesce(p ->> 'tutor_vinculo', '')), 30), '');
  v_obra      text := nullif(left(trim(coalesce(p ->> 'obra_social', '')), 60), '');
  v_enom      text := left(trim(coalesce(p ->> 'emergencia_nombre', '')), 80);
  v_etel      text := regexp_replace(coalesce(p ->> 'emergencia_telefono', ''), '\D', '', 'g');
  v_lesion    boolean := coalesce((p ->> 'lesion')::boolean, false);
  v_ldet      text := nullif(left(trim(coalesce(p ->> 'lesion_detalle', '')), 500), '');
  v_turno     text := coalesce(nullif(p ->> 'turno_preferido', ''), 'indistinto');
  v_ip        text;
  v_fila      public.inscripciones;
begin
  if now() < v_abre and not public.es_duenio() then
    raise exception 'Las inscripciones abren el jueves 17 de diciembre a las 12 del mediodía.' using errcode = 'P0001';
  end if;
  if v_act not in ('escuelita', 'pretemporada') then raise exception 'Elegí la Escuelita de fútbol o la Pretemporada.' using errcode = 'P0001'; end if;
  if length(v_nombre) < 2 or length(v_apellido) < 2 then raise exception 'Completá nombre y apellido.' using errcode = 'P0001'; end if;
  if length(v_dni) < 7 or length(v_dni) > 9 then raise exception 'Revisá el DNI: solo números, sin puntos.' using errcode = 'P0001'; end if;
  begin
    v_nac := (p ->> 'fecha_nacimiento')::date;
  exception when others then
    raise exception 'Revisá la fecha de nacimiento.' using errcode = 'P0001';
  end;
  if v_nac is null or v_nac > public.hoy_ar() or v_nac < date '1920-01-01' then
    raise exception 'Revisá la fecha de nacimiento.' using errcode = 'P0001';
  end if;
  v_edad := extract(year from age(public.hoy_ar(), v_nac))::int;
  if v_act = 'escuelita' and v_edad < 7 then raise exception 'La Escuelita de fútbol es desde los 7 años.' using errcode = 'P0001'; end if;
  if v_act = 'pretemporada' and v_edad < 12 then raise exception 'La Pretemporada es desde los 12 años. Para chicos más chicos está la Escuelita de fútbol.' using errcode = 'P0001'; end if;
  if length(v_dom) < 3 or length(v_loc) < 2 then raise exception 'Completá el domicilio y la localidad o barrio.' using errcode = 'P0001'; end if;
  if length(v_tel) < 8 or length(v_tel) > 13 then raise exception 'Revisá el WhatsApp: con característica, sin 0 ni 15.' using errcode = 'P0001'; end if;
  if v_edad < 18 and (v_tnom is null or length(v_tnom) < 3 or v_tdni is null or length(v_tdni) < 7 or v_tvin is null) then
    raise exception 'Completá los datos del padre, madre o tutor.' using errcode = 'P0001';
  end if;
  if length(v_enom) < 2 or length(v_etel) < 8 or length(v_etel) > 13 then raise exception 'Completá el contacto de emergencia.' using errcode = 'P0001'; end if;
  if v_lesion and v_ldet is null then raise exception 'Contanos qué lesión o problema de salud tiene.' using errcode = 'P0001'; end if;
  if v_turno not in ('manana', 'tarde', 'indistinto') then v_turno := 'indistinto'; end if;
  if coalesce((p ->> 'acepta_salud')::boolean, false) is not true or coalesce((p ->> 'acepta_imagen')::boolean, false) is not true then
    raise exception 'Para inscribirte tenés que aceptar las dos autorizaciones.' using errcode = 'P0001';
  end if;

  -- Anti abuso: hasta 15 inscripciones por conexión por hora (una familia puede anotar a varios)
  begin
    v_ip := nullif(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1), '');
  exception when others then v_ip := null;
  end;
  if v_ip is not null and (select count(*) from public.inscripciones where origen_ip = v_ip and creada > now() - interval '1 hour') >= 15 then
    raise exception 'Se hicieron muchas inscripciones desde esta conexión. Probá de nuevo en un rato.' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.inscripciones where actividad = v_act and dni = v_dni and estado <> 'baja') then
    raise exception 'Ese DNI ya está inscripto en esta actividad. Si querés cambiar algún dato, escribinos por WhatsApp.' using errcode = 'P0001';
  end if;
  delete from public.inscripciones where actividad = v_act and dni = v_dni and estado = 'baja';

  insert into public.inscripciones (actividad, nombre, apellido, dni, fecha_nacimiento, domicilio, localidad, telefono, email,
    tutor_nombre, tutor_dni, tutor_vinculo, obra_social, emergencia_nombre, emergencia_telefono, lesion, lesion_detalle,
    turno_preferido, acepta_salud, acepta_imagen, origen_ip)
  values (v_act, v_nombre, v_apellido, v_dni, v_nac, v_dom, v_loc, v_tel, v_email,
    case when v_edad < 18 then v_tnom end, case when v_edad < 18 then v_tdni end, case when v_edad < 18 then v_tvin end,
    v_obra, v_enom, v_etel, v_lesion, case when v_lesion then v_ldet end, v_turno, true, true, v_ip)
  returning * into v_fila;

  return jsonb_build_object('numero', v_fila.numero, 'actividad', v_fila.actividad, 'nombre', v_fila.nombre);
end $$;

revoke all on function public.crear_inscripcion(jsonb) from public;
grant execute on function public.crear_inscripcion(jsonb) to anon, authenticated;
