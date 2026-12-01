-- "Gana el que paga primero": pagar con Mercado Pago ya no aparta el horario.
-- El intento queda en estado 'pagando' (fuera de la regla anti-superposición) y recién al
-- acreditarse el pago pasa a 'confirmada'. Si otra persona pagó antes, el servidor devuelve la plata.

alter table public.reservas drop constraint if exists reservas_estado_check;
alter table public.reservas add constraint reservas_estado_check
  check (estado in ('pagando', 'pendiente_pago', 'confirmada', 'cancelada', 'vencida'));

-- Los intentos viejos que aún apartaban horario pasan a 'pagando' (ya no bloquean)
update public.reservas set estado = 'pagando'
 where estado = 'pendiente_pago' and metodo_pago = 'mercadopago' and mp_payment_id is null;

create or replace function public.vencer_pendientes() returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.reservas
     set estado = 'vencida', motivo = coalesce(motivo, 'Pago no completado'), cancelada_en = now()
   where estado in ('pendiente_pago', 'pagando') and vence_en is not null and vence_en < now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.vencer_pendientes() from public, anon, authenticated;

-- El link de pago dura 20 minutos (ya no es un tiempo de espera: el horario no se aparta)
update public.ajustes set datos = jsonb_set(datos, '{minutosRetencionMP}', '20'::jsonb) where id = 1;

create or replace function public.crear_reserva(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cfg        jsonb := (select datos from public.ajustes where id = 1);
  v_staff    boolean := public.es_staff();
  v_sistema  boolean := public.es_sistema();
  v_metodo   text := coalesce(p ->> 'metodo', 'mercadopago');
  v_fecha    date;
  v_hora     int;
  v_horas    int;
  v_cancha   public.canchas;
  v_hoy      date := public.hoy_ar();
  v_apertura int := coalesce((cfg ->> 'horaApertura')::int, 9);
  v_cierre   int := coalesce((cfg ->> 'horaCierre')::int, 24);
  v_max      int := coalesce((cfg ->> 'maxHorasReserva')::int, 2);
  v_dias     int := coalesce((cfg ->> 'diasAnticipacion')::int, 7);
  v_tol      int := coalesce((cfg ->> 'toleranciaMinutos')::int, 25);
  v_total    int;
  v_desc     int := 0;
  v_senia    int;
  v_estado   text;
  v_pago     text;
  v_vence    timestamptz;
  v_nombre   text := trim(coalesce(p ->> 'nombre', ''));
  v_tel      text := regexp_replace(coalesce(p ->> 'telefono', ''), '\D', '', 'g');
  v_usuario  uuid := nullif(p ->> 'usuario_id', '')::uuid;
  v_ip       text := p ->> 'ip';
  v_r        public.reservas;
begin
  if not (v_sistema or v_staff) then
    raise exception 'No tenés permisos para crear reservas directamente.' using errcode = 'P0001';
  end if;
  if v_metodo not in ('mercadopago', 'transferencia', 'manual') then
    raise exception 'Método de pago no válido.' using errcode = 'P0001';
  end if;
  if v_metodo = 'manual' and not v_staff then
    raise exception 'Solo el personal puede cargar reservas manuales.' using errcode = 'P0001';
  end if;
  if v_metodo = 'mercadopago' and not coalesce((cfg ->> 'pagoMercadoPago')::boolean, true) then
    raise exception 'El pago con Mercado Pago no está habilitado.' using errcode = 'P0001';
  end if;
  if v_metodo = 'transferencia' and not coalesce((cfg ->> 'pagoTransferencia')::boolean, false) then
    raise exception 'El pago por transferencia no está habilitado.' using errcode = 'P0001';
  end if;

  begin
    v_fecha := (p ->> 'fecha')::date;
    v_hora  := split_part(p ->> 'hora', ':', 1)::int;
    v_horas := coalesce((p ->> 'horas')::int, 1);
  exception when others then
    raise exception 'Los datos del turno no son válidos.' using errcode = 'P0001';
  end;

  if length(v_nombre) < 2 then raise exception 'Ingresá el nombre y apellido.' using errcode = 'P0001'; end if;
  if v_metodo <> 'manual' and (length(v_tel) < 8 or length(v_tel) > 13) then
    raise exception 'Ingresá un WhatsApp válido (con característica, sin 0 ni 15).' using errcode = 'P0001';
  end if;

  select * into v_cancha from public.canchas where id = p ->> 'cancha_id' and activa and not archivada;
  if not found then raise exception 'La cancha elegida no está disponible.' using errcode = 'P0001'; end if;

  if v_fecha < v_hoy then raise exception 'No se pueden reservar fechas que ya pasaron.' using errcode = 'P0001'; end if;
  if not v_staff and v_fecha > v_hoy + (v_dias - 1) then
    raise exception 'Solo se puede reservar con hasta % días de anticipación.', v_dias using errcode = 'P0001';
  end if;
  if exists (select 1 from public.fechas_cerradas where fecha = v_fecha) then
    raise exception 'El complejo está cerrado ese día.' using errcode = 'P0001';
  end if;
  if v_horas < 1 or v_horas > v_max then
    raise exception 'Se pueden reservar entre 1 y % hora(s) seguidas.', v_max using errcode = 'P0001';
  end if;
  if v_hora < v_apertura or v_hora + v_horas > v_cierre then
    raise exception 'El turno está fuera del horario del complejo.' using errcode = 'P0001';
  end if;
  if public.inicio_turno(v_fecha, v_hora) + make_interval(mins => v_tol) < now() then
    raise exception 'Ese horario ya pasó.' using errcode = 'P0001';
  end if;

  perform public.vencer_pendientes();

  -- Si esta persona ya tenía un intento de pago sin terminar (por ejemplo, cerró la app
  -- de Mercado Pago), el intento nuevo reemplaza al anterior: se libera el horario viejo.
  if not v_staff and v_metodo = 'mercadopago' then
    update public.reservas
       set estado = 'vencida', motivo = 'Pago no completado', cancelada_en = now()
     where estado in ('pendiente_pago', 'pagando') and metodo_pago = 'mercadopago' and mp_payment_id is null
       and cliente_telefono = v_tel;
  end if;

  -- Anti-abuso: nadie puede "trabar" muchos turnos sin pagar
  if not v_staff and v_metodo = 'transferencia' and (
       (select count(*) from public.reservas where estado = 'pendiente_pago' and cliente_telefono = v_tel) >= 1
    or (v_ip is not null and (select count(*) from public.reservas where estado = 'pendiente_pago' and origen_ip = v_ip) >= 2)
  ) then
    raise exception 'Tenés un pago sin terminar. Completalo o esperá unos minutos.' using errcode = 'P0001';
  end if;

  v_total := v_cancha.precio_hora * v_horas;
  if coalesce((cfg ->> 'descuentoActivo')::boolean, false) and v_horas >= 2 then
    v_desc := round(v_cancha.precio_hora * coalesce((cfg ->> 'descuentoSegundaHora')::numeric, 0) / 100);
  end if;
  v_total := v_total - v_desc;
  v_senia := least(coalesce((cfg ->> 'montoSenia')::int, 5000), v_total);

  if v_metodo = 'manual' then
    v_senia  := least(greatest(coalesce((p ->> 'senia')::int, 0), 0), v_total);
    v_estado := 'confirmada';
    v_pago   := 'manual';
  elsif v_metodo = 'transferencia' then
    v_estado := 'pendiente_pago';
    v_pago   := 'pendiente';
    v_vence  := now() + make_interval(mins => coalesce((cfg ->> 'minutosRetencionTransferencia')::int, 30));
  else
    v_estado := 'pagando';
    v_pago   := 'pendiente';
    v_vence  := now() + make_interval(mins => coalesce((cfg ->> 'minutosRetencionMP')::int, 20));
  end if;

  -- Gana el que paga primero: el intento de pago no aparta el horario, pero tiene que estar libre ahora.
  if v_metodo = 'mercadopago' and exists (
    select 1 from public.reservas
     where cancha_id = v_cancha.id and fecha = v_fecha
       and franja && int4range(v_hora, v_hora + v_horas)
       and estado in ('pendiente_pago', 'confirmada')
  ) then
    raise exception 'Ese horario ya está reservado. Elegí otro.' using errcode = 'P0001';
  end if;

  begin
    insert into public.reservas (
      usuario_id, cliente_nombre, cliente_telefono, cliente_email, cancha_id, cancha_nombre,
      fecha, hora_inicio, horas, precio_total, descuento, monto_senia, estado, metodo_pago, pago_estado,
      vence_en, notas, creada_por, origen_ip
    ) values (
      v_usuario, v_nombre, v_tel, nullif(lower(trim(coalesce(p ->> 'email', ''))), ''), v_cancha.id, v_cancha.nombre,
      v_fecha, v_hora, v_horas, v_total, v_desc, v_senia, v_estado, v_metodo, v_pago,
      v_vence, coalesce(p ->> 'notas', ''), coalesce(auth.uid(), nullif(p ->> 'creada_por', '')::uuid), v_ip
    ) returning * into v_r;
  exception when exclusion_violation then
    raise exception 'Ese horario se acaba de ocupar. Elegí otro.' using errcode = 'P0001';
  end;

  return to_jsonb(v_r);
end $$;
