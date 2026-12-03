-- Vincular un turno ya cargado con la seña a favor de un turno suspendido del mismo cliente
-- (para cuando el turno nuevo se cargó "a mano" sin usar la seña a favor).
create or replace function public.vincular_credito(p_origen uuid, p_destino uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_o public.reservas; v_d public.reservas;
begin
  if not public.es_staff() then raise exception 'No tenés permisos para esta acción.' using errcode = 'P0001'; end if;
  select * into v_o from public.reservas where id = p_origen for update;
  select * into v_d from public.reservas where id = p_destino for update;
  if v_o.id is null or v_d.id is null then raise exception 'Reserva no encontrada.' using errcode = 'P0001'; end if;
  if v_o.credito_estado is distinct from 'a_favor' then raise exception 'Esa seña ya se usó o no está a favor.' using errcode = 'P0001'; end if;
  if v_d.estado <> 'confirmada' or v_d.reprogramada_de is not null then raise exception 'Ese turno no se puede vincular.' using errcode = 'P0001'; end if;
  if v_d.metodo_pago not in ('manual', 'fijo') then raise exception 'Solo se vinculan turnos cargados a mano.' using errcode = 'P0001'; end if;

  update public.reservas
     set pago_estado = 'credito', reprogramada_de = v_o.id, monto_senia = least(v_o.monto_senia, precio_total),
         notas = trim(both ' .' from 'Seña a favor del turno ' || v_o.codigo || '. ' || coalesce(notas, ''))
   where id = v_d.id returning * into v_d;
  update public.reservas set credito_estado = 'usado' where id = v_o.id;
  return to_jsonb(v_d);
end $$;
revoke execute on function public.vincular_credito(uuid, uuid) from public, anon;
grant execute on function public.vincular_credito(uuid, uuid) to authenticated;

-- Al suspender se limpia la asistencia y el cobro del saldo (el turno no se jugó)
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
     set estado = 'cancelada', cancelada_en = now(), suspension = p_tipo, asistencia = null, saldo_cobrado = false,
         credito_estado = case when v_pagada then 'a_favor' end,
         motivo = case when p_tipo = 'clima' then 'Suspendido por lluvia / tormenta' else 'Suspendido por el complejo' end
                  || case when coalesce(trim(p_nota), '') <> '' then ': ' || trim(p_nota) else '' end
                  || case when v_pagada then '. La seña queda a favor para otro turno.' else '.' end
   where id = p_id returning * into v_r;
  return to_jsonb(v_r);
end $$;
