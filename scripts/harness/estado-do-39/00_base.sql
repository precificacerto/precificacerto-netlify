create table users (id uuid primary key default gen_random_uuid(), is_super_admin boolean, created_at timestamptz default now());
insert into users (is_super_admin) values (true);
create table superadmin_alteracao_log (id bigserial primary key, tenant_id uuid, tabela text, chave text, antes jsonb, depois jsonb, por uuid, criado_em timestamptz default now());
create table orcamentista_levantamento (id uuid primary key, tenant_id uuid not null, numero int, estado text not null, atualizado_em timestamptz default now());
insert into orcamentista_levantamento values ('b095cf1a-dfe8-4d49-a4de-e9f88ce93c95','20e08592-f957-4e72-b7eb-251387e34eb9',39,'EM_MONTAGEM', '2026-12-05 02:50:43+00');
create table orcamentista_levantamento_item (id uuid primary key default gen_random_uuid(), levantamento_id uuid, ordem int, quantidade int, tipologia text, familia text, largura_mm int, altura_mm int);
insert into orcamentista_levantamento_item (levantamento_id, ordem, quantidade, tipologia, familia, largura_mm, altura_mm)
select 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95', g, 1, 'DP-01', 'PVC', 1000, 1000 from generate_series(1,15) g;
