create table users (id uuid primary key default gen_random_uuid(), is_super_admin boolean, created_at timestamptz default now());
insert into users (is_super_admin) values (true);
create table superadmin_alteracao_log (id bigserial primary key, tenant_id uuid, tabela text, chave text, antes jsonb, depois jsonb, por uuid);
create table orcamentista_levantamento (id uuid primary key, tenant_id uuid, numero int, nome text, estado text, atualizado_em timestamptz default now());
insert into orcamentista_levantamento values ('2213cbe5-8357-459d-9ff9-5988a136c3e3','20e08592-f957-4e72-b7eb-251387e34eb9',41,'39','EM_MONTAGEM');
create table orcamentista_levantamento_item (id uuid primary key default gen_random_uuid(), levantamento_id uuid, tipologia text);
insert into orcamentista_levantamento_item (levantamento_id) values ('2213cbe5-8357-459d-9ff9-5988a136c3e3');
create table orcamentista_orcamento (id uuid primary key default gen_random_uuid(), levantamento_id uuid);
