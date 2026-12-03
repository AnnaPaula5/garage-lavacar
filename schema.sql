-- =====================================================================
-- Lava Jato — caixa e agenda. Projeto NOVO no Supabase, separado
-- do Gastos de Casa e do Ranking de Corrida.
--
-- 1. Crie um projeto novo em supabase.com.
--    No plano grátis só 2 projetos ficam ligados. Se gastos e corrida
--    já estão ligados, pause um antes, ou este terceiro não abre.
-- 2. Cole este arquivo no SQL Editor e clique em Run.
-- 3. Em Authentication → Users, crie o e-mail e a senha de quem usa.
--    Pode desligar "Enable sign ups" para ninguém criar conta sozinho.
-- 4. Copie a Project URL e a chave anon para o config.js.
-- =====================================================================

create extension if not exists pgcrypto;

create table if not exists categorias (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  tipo       text not null check (tipo in ('entrada','saida')),
  cor        text not null default '#ea580c',
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);

create table if not exists clientes (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null check (char_length(trim(nome)) between 1 and 80),
  telefone   text,
  carro      text,
  criado_em  timestamptz not null default now()
);

create table if not exists lancamentos (
  id              uuid primary key default gen_random_uuid(),
  tipo            text not null check (tipo in ('entrada','saida')),
  data            date not null,
  descricao       text not null,
  categoria_id    uuid references categorias(id) on delete set null,
  valor           numeric(12,2) not null check (valor > 0),
  forma           text not null default 'pix' check (forma in ('dinheiro','pix','debito','cartao')),
  agendamento_id  uuid,
  criado_em       timestamptz not null default now()
);
create index if not exists lanc_data_idx on lancamentos (data);

create table if not exists agendamentos (
  id             uuid primary key default gen_random_uuid(),
  cliente_id     uuid references clientes(id) on delete set null,
  nome           text not null,
  telefone       text,
  carro          text,
  data           date not null,
  hora           text not null,
  servico        text not null,
  valor          numeric(12,2),
  forma          text not null default 'pix' check (forma in ('dinheiro','pix','debito','cartao')),
  status         text not null default 'marcado' check (status in ('marcado','confirmado','feito','faltou','cancelado')),
  aviso_em       timestamptz,
  lancamento_id  uuid references lancamentos(id) on delete set null,
  criado_em      timestamptz not null default now()
);
create index if not exists ag_data_idx on agendamentos (data);

insert into categorias (nome, tipo, cor)
select v.nome, v.tipo, v.cor
from (values
  ('Lavagem','entrada','#ea580c'),
  ('Outros serviços','entrada','#16a34a'),
  ('Produtos','saida','#0284c7'),
  ('Água e luz','saida','#0ea5e9'),
  ('Aluguel','saida','#7c3aed'),
  ('Funcionários','saida','#db2777'),
  ('Manutenção','saida','#ca8a04'),
  ('Outros','saida','#64748b')
) as v(nome, tipo, cor)
where not exists (select 1 from categorias);

alter table categorias enable row level security;
alter table clientes enable row level security;
alter table lancamentos enable row level security;
alter table agendamentos enable row level security;

drop policy if exists "tudo categorias" on categorias;
drop policy if exists "tudo clientes" on clientes;
drop policy if exists "tudo lancamentos" on lancamentos;
drop policy if exists "tudo agendamentos" on agendamentos;
create policy "tudo categorias" on categorias for all to authenticated using (true) with check (true);
create policy "tudo clientes" on clientes for all to authenticated using (true) with check (true);
create policy "tudo lancamentos" on lancamentos for all to authenticated using (true) with check (true);
create policy "tudo agendamentos" on agendamentos for all to authenticated using (true) with check (true);

revoke all on categorias, clientes, lancamentos, agendamentos from anon, public;
grant select, insert, update, delete on categorias, clientes, lancamentos, agendamentos to authenticated;
