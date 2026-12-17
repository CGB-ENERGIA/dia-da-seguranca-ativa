/**
 * Integração automática com o POC (observações das quartas). Rode uma vez (e de novo só para trocar o segredo):
 *   bun scripts/gerar-poc-integracao.ts
 * Gera, TODOS ignorados pelo git:
 *   supabase/poc-segredo.txt  — o segredo (vai na Vercel como CRON_SECRET; nunca no chat nem no git)
 *   supabase/poc-origem.sql   — roda no Supabase do POC (função de leitura protegida pelo segredo)
 *   supabase/poc-destino.sql  — roda no Supabase do Dia da Segurança Ativa (função de gravação protegida pelo segredo)
 * E atualiza api/_equipes.js (cadastro de prefixos de equipe, usado para padronizar o nome da equipe).
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const ARQ = "supabase/poc-segredo.txt";
const novo = !existsSync(ARQ);
const segredo = novo ? randomBytes(32).toString("hex") : readFileSync(ARQ, "utf8").trim();
if (novo) writeFileSync(ARQ, segredo + "\n");
const hash = (await Bun.password.hash(segredo, { algorithm: "bcrypt", cost: 10 })).replace(/^\$2b\$/, "$2a$"); // pgcrypto lê $2a$

writeFileSync("supabase/poc-origem.sql", `-- Roda no Supabase do POC. Cria uma função que devolve SÓ matrícula, equipe e horário das observações
-- aprovadas, feitas numa quarta-feira e registradas no mesmo dia. Só responde a quem tem o segredo.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.integracao_dsa (id int primary key default 1 check (id = 1), hash text not null);
alter table public.integracao_dsa enable row level security;      -- sem políticas: ninguém lê pela chave pública
revoke all on public.integracao_dsa from anon, authenticated;
insert into public.integracao_dsa (id, hash) values (1, '${hash}')
on conflict (id) do update set hash = excluded.hash;

create or replace function public.dsa_poc_observacoes(p_token text, p_de date, p_ate date)
returns table (id uuid, observada_em timestamptz, matricula text, equipe text)
language plpgsql security definer
set search_path = public, extensions
as $$
begin
  if not exists (select 1 from public.integracao_dsa i where i.hash = crypt(p_token, i.hash)) then
    perform pg_sleep(2);                                          -- freia tentativa de adivinhar
    raise exception 'acesso negado';
  end if;
  return query
    select s.id, s.data, s.matricula, s.equipe
    from public.checklist_submissions s
    where s.status = 'aprovado'
      and (s.data at time zone 'America/Fortaleza')::date between p_de and p_ate
      and extract(dow from s.data at time zone 'America/Fortaleza') = 3                                  -- quarta-feira
      and (s.data at time zone 'America/Fortaleza')::date = (s.created_at at time zone 'America/Fortaleza')::date  -- registrada no mesmo dia
    order by s.data, s.id;
end $$;

revoke all on function public.dsa_poc_observacoes(text, date, date) from public;
grant execute on function public.dsa_poc_observacoes(text, date, date) to anon;

select 'ok: função de leitura do POC criada' as resultado;
`);

writeFileSync("supabase/poc-destino.sql", `-- Roda no Supabase do Dia da Segurança Ativa. Cria a função que grava as observações do POC como ações POC.
-- Só responde a quem tem o segredo; grava só POC, só em quartas-feiras, e não duplica.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.dsa_integracao (id int primary key default 1 check (id = 1), hash text not null);
alter table public.dsa_integracao enable row level security;
revoke all on public.dsa_integracao from anon, authenticated;
insert into public.dsa_integracao (id, hash) values (1, '${hash}')
on conflict (id) do update set hash = excluded.hash;

create or replace function public.dsa_importar_poc(p_token text, p_linhas jsonb)
returns integer
language plpgsql security definer
set search_path = public, extensions
as $$
declare n integer;
begin
  if not exists (select 1 from public.dsa_integracao i where i.hash = crypt(p_token, i.hash)) then
    perform pg_sleep(2);
    raise exception 'acesso negado';
  end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 2000 then
    raise exception 'lote inválido';
  end if;
  insert into public.dsa_registros (id, chapa, equipe, acao, data, hora)
  select (x->>'id')::uuid, (x->>'chapa')::integer, x->>'equipe', 'POC', (x->>'data')::date, x->>'hora'
  from jsonb_array_elements(p_linhas) x
  where extract(dow from (x->>'data')::date) = 3
  on conflict (id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.dsa_importar_poc(text, jsonb) from public;
grant execute on function public.dsa_importar_poc(text, jsonb) to anon;

select 'ok: importação automática do POC ligada' as resultado;
`);

const equipes = JSON.parse(readFileSync("data/equipes.json", "utf8")) as { p: string }[];
writeFileSync("api/_equipes.js", `// Gerado por scripts/gerar-poc-integracao.ts a partir de data/equipes.json (prefixos das equipes).\nexport default ${JSON.stringify(equipes.map(e => e.p))};\n`);
console.log(`${novo ? "segredo novo criado" : "segredo existente mantido"} · SQLs e api/_equipes.js gerados (${equipes.length} equipes)`);
