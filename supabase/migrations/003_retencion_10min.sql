-- El horario se aparta 10 minutos (antes 15) mientras se paga con Mercado Pago.
update public.ajustes set datos = jsonb_set(datos, '{minutosRetencionMP}', '10'::jsonb) where id = 1;
