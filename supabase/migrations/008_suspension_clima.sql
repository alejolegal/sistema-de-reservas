-- Turnos suspendidos por clima (o por otro motivo del complejo) con la seña "a favor" del cliente.
-- Paso 1: suspender_reserva -> el turno se cancela, la seña NO se devuelve y queda a favor.
-- Paso 2: usar_credito      -> se crea el turno nuevo con esa seña ya pagada y vinculada al original.

alter table public.reservas add column if not exists suspension text check (suspension in ('clima', 'otro'));
alter table public.reservas add column if not exists credito_estado text check (credito_estado in ('a_favor', 'usado'));
alter table public.reservas add column if not exists reprogramada_de uuid references public.reservas (id) on delete set null;
create index if not exists reservas_credito_idx on public.reservas (credito_estado) where credito_estado = 'a_favor';

alter table public.reservas drop constraint if exists reservas_pago_estado_check;
alter table public.reservas add constraint reservas_pago_estado_check
  check (pago_estado in ('pendiente', 'aprobado', 'demo', 'en_cancha', 'manual', 'confirmado_admin',
                         'reembolsado', 'reembolso_pendiente', 'sin_reembolso', 'credito'));

-- Paso 1: suspender un turno (puede ser de hoy, futuro o de hasta 14 días atrás)
create or replace function public.suspender_reserva(p_id uuid, p_tipo text default 'clima', p_nota text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_r public.reservas;
  v_pagada boolean;
begin
  if not public.es_staff() then raise exception 'No tenés permisos para esta acción.' using errcode = 'P0001'; end if;
  if p_tipo not in ('clima', 'otro') then raise exception 'Motivo no válido.' using errcode = 'P0001'; end if;
  select * into v_r from public.reservas where id = p_id for update;
  if not found then raise exception 'Reserva no encontrada.' using errcode = 'P0001'; end if;
  if v_r.estado <> 'confirmada' then raise exception 'Solo se pueden suspender turnos confirmados.' using errcode = 'P0001'; end if;
  if v_r.fecha < public.hoy_ar() - 14 then raise exception 'Ese turno es de hace más de 14 días.' using errcode = 'P0001'; end if;

  v_pagada := v_r.monto_senia > 0 and v_r.pago_estado in ('aprobado', 'demo', 'confirmado_admin', 'manual', 'credito');
  update public.reservas
     set estado = 'cancelada', cancelada_en = now(), suspension = p_tipo,
         credito_estado = case when v_pagada then 'a_favor' end,
         motivo = case when p_tipo = 'clima' then 'Suspendido por lluvia / tormenta' else 'Suspendido por el complejo' end
                  || case when coalesce(trim(p_nota), '') <> '' then ': ' || trim(p_nota) else '' end
                  || case when v_pagada then '. La seña queda a favor para otro turno.' else '.' end
   where id = p_id returning * into v_r;
  return to_jsonb(v_r);
end $$;

-- Paso 2: crear el turno nuevo usando la seña a favor de un turno suspendido
create or replace function public.usar_credito(p_origen uuid, p_cancha text, p_fecha date, p_hora int, p_horas int default 1, p_notas text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_o public.reservas;
  v_n jsonb;
  v_r public.reservas;
begin
  if not public.es_staff() then raise exception 'No tenés permisos para esta acción.' using errcode = 'P0001'; end if;
  select * into v_o from public.reservas where id = p_origen for update;
  if not found then raise exception 'No se encontró el turno suspendido.' using errcode = 'P0001'; end if;
  if v_o.credito_estado is distinct from 'a_favor' then raise exception 'Esa seña ya se usó o no está a favor.' using errcode = 'P0001'; end if;

  -- Mismas validaciones que cualquier turno cargado a mano (horario, día cerrado, superposición)
  v_n := public.crear_reserva(jsonb_build_object(
    'cancha_id', p_cancha, 'fecha', p_fecha, 'hora', p_hora::text || ':00', 'horas', p_horas,
    'nombre', v_o.cliente_nombre, 'telefono', v_o.cliente_telefono, 'email', v_o.cliente_email,
    'usuario_id', v_o.usuario_id, 'metodo', 'manual', 'senia', v_o.monto_senia,
    'notas', trim(both ' .' from 'Seña a favor del turno ' || v_o.codigo || '. ' || coalesce(p_notas, ''))
  ));

  update public.reservas
     set pago_estado = 'credito', reprogramada_de = v_o.id,
         monto_senia = least(v_o.monto_senia, precio_total)
   where id = (v_n ->> 'id')::uuid returning * into v_r;
  update public.reservas set credito_estado = 'usado' where id = v_o.id;
  return to_jsonb(v_r);
end $$;

revoke execute on function public.suspender_reserva(uuid, text, text) from public, anon;
revoke execute on function public.usar_credito(uuid, text, date, int, int, text) from public, anon;
grant execute on function public.suspender_reserva(uuid, text, text) to authenticated;
grant execute on function public.usar_credito(uuid, text, date, int, int, text) to authenticated;
