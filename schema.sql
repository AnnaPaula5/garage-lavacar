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
  grupo_id        uuid,
  parcela         int,
  parcelas        int,
  criado_em       timestamptz not null default now()
);
alter table lancamentos add column if not exists grupo_id uuid;
alter table lancamentos add column if not exists parcela int;
alter table lancamentos add column if not exists parcelas int;
alter table lancamentos add column if not exists cartao_id uuid;
alter table lancamentos add column if not exists fatura_mes date;
alter table lancamentos add column if not exists compra_id uuid;
alter table lancamentos add column if not exists total_parcelas int default 1;
alter table lancamentos add column if not exists estorno boolean not null default false;
alter table lancamentos add column if not exists antecipado boolean not null default false;

create table if not exists cartoes (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null,
  dia_fechamento  int not null check (dia_fechamento between 1 and 31),
  dia_vencimento  int not null check (dia_vencimento between 1 and 31),
  cor             text not null default '#7c3aed',
  ativo           boolean not null default true,
  criado_em       timestamptz not null default now()
);

create table if not exists faturas (
  id               uuid primary key default gen_random_uuid(),
  cartao_id        uuid not null references cartoes(id) on delete cascade,
  mes              date not null,
  valor_banco      numeric(12,2),
  paga             boolean not null default false,
  data_pagamento   date,
  valor_pago       numeric(12,2),
  parcelado_vezes  int,
  parcelado_inicio date,
  parcelado_resto  numeric(12,2),
  parcelado_valores jsonb,
  criado_em        timestamptz not null default now(),
  unique (cartao_id, mes)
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

-- Serviços do lava-jato. O preço é opcional. Um carro pode levar vários.
create table if not exists servicos (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null check (char_length(trim(nome)) between 1 and 40),
  preco      numeric(12,2) check (preco is null or preco >= 0),
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);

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

insert into servicos (nome)
select v.nome from (values
  ('Lavagem simples'),
  ('Lavagem completa'),
  ('Cera'),
  ('Higienização'),
  ('Polimento'),
  ('Motor')
) as v(nome)
where not exists (select 1 from servicos);

alter table categorias enable row level security;
alter table clientes enable row level security;
alter table lancamentos enable row level security;
alter table agendamentos enable row level security;
alter table servicos enable row level security;
alter table cartoes enable row level security;
alter table faturas enable row level security;

drop policy if exists "tudo categorias" on categorias;
drop policy if exists "tudo clientes" on clientes;
drop policy if exists "tudo lancamentos" on lancamentos;
drop policy if exists "tudo agendamentos" on agendamentos;
drop policy if exists "tudo servicos" on servicos;
drop policy if exists "tudo cartoes" on cartoes;
drop policy if exists "tudo faturas" on faturas;
create policy "tudo categorias" on categorias for all to authenticated using (true) with check (true);
create policy "tudo clientes" on clientes for all to authenticated using (true) with check (true);
create policy "tudo lancamentos" on lancamentos for all to authenticated using (true) with check (true);
create policy "tudo agendamentos" on agendamentos for all to authenticated using (true) with check (true);
create policy "tudo servicos" on servicos for all to authenticated using (true) with check (true);
create policy "tudo cartoes" on cartoes for all to authenticated using (true) with check (true);
create policy "tudo faturas" on faturas for all to authenticated using (true) with check (true);

revoke all on categorias, clientes, lancamentos, agendamentos, servicos, cartoes, faturas from anon, public;
grant select, insert, update, delete on categorias, clientes, lancamentos, agendamentos, servicos, cartoes, faturas to authenticated;
