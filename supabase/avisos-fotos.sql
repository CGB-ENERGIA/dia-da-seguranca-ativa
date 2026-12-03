-- AVISO DA GALERIA COM O APP FECHADO (1 h antes de a foto ser apagada).
-- SQL Editor > New query > cole tudo > Run. Pode rodar de novo sem problema.
-- O celular informa só o endereço de notificação e o horário do aviso (nenhuma foto sai do aparelho).
-- Para DESLIGAR: select cron.unschedule('dsa-avisos-fotos');

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.dsa_avisos (
  endpoint  text not null,
  p256dh    text not null,
  auth      text not null,
  enviar_em timestamptz not null,
  primary key (endpoint, enviar_em)
);
alter table public.dsa_avisos enable row level security;   -- sem políticas: o app não lê nem grava direto
revoke all on public.dsa_avisos from anon, authenticated;

-- o app chama esta função: troca os avisos futuros deste aparelho pelos atuais
create or replace function public.dsa_agendar_avisos(p_endpoint text, p_p256dh text, p_auth text, p_horarios timestamptz[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_endpoint !~ '^https://' or length(p_endpoint) > 600 or length(p_p256dh) > 200 or length(p_auth) > 100
     or coalesce(array_length(p_horarios, 1), 0) > 200 then
    raise exception 'Pedido de aviso inválido';
  end if;
  delete from dsa_avisos where endpoint = p_endpoint and enviar_em > now();
  insert into dsa_avisos (endpoint, p256dh, auth, enviar_em)
  select p_endpoint, p_p256dh, p_auth, h from unnest(p_horarios) h
  where h > now() and h < now() + interval '25 hours'
  on conflict do nothing;
end $$;
revoke all on function public.dsa_agendar_avisos(text, text, text, timestamptz[]) from public;
grant execute on function public.dsa_agendar_avisos(text, text, text, timestamptz[]) to anon, authenticated;

-- o agendamento chama esta função: tira da fila o que venceu e manda para a Vercel enviar
create or replace function public.dsa_disparar_avisos()
returns void language plpgsql security definer set search_path = public as $$
declare corpo jsonb;
begin
  with vencidos as (
    delete from dsa_avisos where enviar_em <= now() returning *
  ), aparelhos as (
    select distinct on (endpoint) endpoint, p256dh, auth from vencidos
    where enviar_em > now() - interval '55 minutes'   -- atrasado demais: a foto já venceu
    order by endpoint, enviar_em desc
  )
  select jsonb_agg(to_jsonb(aparelhos)) into corpo from aparelhos;

  if corpo is not null then
    perform net.http_post(
      url  := 'https://dia-da-seguranca-ativa.vercel.app/api/avisar',
      body := jsonb_build_object('avisos', corpo)
    );
  end if;
end $$;
revoke all on function public.dsa_disparar_avisos() from public, anon, authenticated;

select cron.schedule('dsa-avisos-fotos', '*/5 * * * *', 'select public.dsa_disparar_avisos()');

select 'ok: avisos da Galeria ligados' as resultado;
