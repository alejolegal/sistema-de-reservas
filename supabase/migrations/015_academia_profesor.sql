-- 015: Panel del profesor de la Academia.
-- Rol nuevo "profesor": ve y maneja a los alumnos (inscripciones), cobra las cuotas y toma asistencia.
-- No ve turnos, clientes ni la plata de las canchas (no es "personal": es_staff() sigue siendo control y dueño).
-- El dueño ve todo lo mismo desde su panel.

alter table public.perfiles drop constraint if exists perfiles_rol_check;
alter table public.perfiles add constraint perfiles_rol_check check (rol in ('cliente', 'control', 'duenio', 'profesor'));

-- Profesor o dueño
create or replace function public.es_academia() returns boolean
language sql stable as $$ select public.mi_rol() in ('profesor', 'duenio') $$;

-- El dueño puede dar el rol de profesor desde la lista de clientes o por email
create or replace function public.cambiar_rol(p_usuario uuid, p_rol text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_duenio() then raise exception 'Solo el dueño puede cambiar roles.' using errcode = 'P0001'; end if;
  if p_rol not in ('cliente', 'control', 'profesor') then raise exception 'Rol no válido.' using errcode = 'P0001'; end if;
  if p_usuario = auth.uid() then raise exception 'No podés cambiar tu propio rol.' using errcode = 'P0001'; end if;
  update public.perfiles set rol = p_rol where id = p_usuario and rol <> 'duenio';
end $$;

create or replace function public.asignar_profesor(p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_nombre text; v_rol text;
begin
  if not public.es_duenio() then raise exception 'Solo el dueño puede asignar profesores.' using errcode = 'P0001'; end if;
  select u.id, p.nombre, p.rol into v_id, v_nombre, v_rol
    from auth.users u join public.perfiles p on p.id = u.id
   where lower(u.email) = lower(trim(p_email));
  if v_id is null then
    raise exception 'No hay ninguna cuenta con ese email. Primero tiene que registrarse en la web con ese correo.' using errcode = 'P0001';
  end if;
  if v_rol = 'duenio' then raise exception 'Esa cuenta es del dueño.' using errcode = 'P0001'; end if;
  update public.perfiles set rol = 'profesor' where id = v_id;
  return jsonb_build_object('nombre', v_nombre);
end $$;

create or replace function public.profesores() returns table (id uuid, nombre text, email text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nombre, u.email::text from public.perfiles p join auth.users u on u.id = p.id
   where p.rol = 'profesor' and public.es_duenio() order by p.nombre
$$;

revoke all on function public.asignar_profesor(text) from public;
revoke all on function public.profesores() from public;
grant execute on function public.asignar_profesor(text) to authenticated;
grant execute on function public.profesores() to authenticated;

-- Alumnos: estado "activo" (ya viene a clases) y horario asignado por el profesor
alter table public.inscripciones drop constraint if exists inscripciones_estado_check;
alter table public.inscripciones add constraint inscripciones_estado_check check (estado in ('inscripto', 'contactado', 'activo', 'baja'));
alter table public.inscripciones add column if not exists horario text check (horario in ('manana', 'tarde'));

drop policy if exists "inscripciones: profesor ve" on public.inscripciones;
drop policy if exists "inscripciones: profesor edita" on public.inscripciones;
create policy "inscripciones: profesor ve" on public.inscripciones for select using (public.es_academia());
create policy "inscripciones: profesor edita" on public.inscripciones for update using (public.es_academia()) with check (public.es_academia());

-- Cuotas cobradas (una por alumno y mes)
create table if not exists public.academia_pagos (
  id            uuid primary key default gen_random_uuid(),
  inscripcion_id uuid not null references public.inscripciones(id) on delete cascade,
  periodo       date not null check (extract(day from periodo) = 1),   -- primer día del mes que paga
  monto         integer not null check (monto >= 0 and monto <= 1000000),
  metodo        text not null default 'efectivo' check (metodo in ('efectivo', 'transferencia', 'otro')),
  fecha         date not null default public.hoy_ar(),
  notas         text,
  cobrado_por   uuid default auth.uid() references public.perfiles(id) on delete set null,
  creada        timestamptz not null default now(),
  unique (inscripcion_id, periodo)
);
alter table public.academia_pagos enable row level security;
drop policy if exists "academia pagos: profesor y dueño" on public.academia_pagos;
create policy "academia pagos: profesor y dueño" on public.academia_pagos for all using (public.es_academia()) with check (public.es_academia());

-- Asistencia por clase
create table if not exists public.academia_asistencias (
  id            uuid primary key default gen_random_uuid(),
  inscripcion_id uuid not null references public.inscripciones(id) on delete cascade,
  fecha         date not null,
  presente      boolean not null,
  tomada_por    uuid default auth.uid() references public.perfiles(id) on delete set null,
  creada        timestamptz not null default now(),
  unique (inscripcion_id, fecha)
);
alter table public.academia_asistencias enable row level security;
drop policy if exists "academia asistencias: profesor y dueño" on public.academia_asistencias;
create policy "academia asistencias: profesor y dueño" on public.academia_asistencias for all using (public.es_academia()) with check (public.es_academia());

grant select, insert, update, delete on public.academia_pagos, public.academia_asistencias to authenticated;
create index if not exists academia_pagos_periodo on public.academia_pagos (periodo);
create index if not exists academia_asistencias_fecha on public.academia_asistencias (fecha);
