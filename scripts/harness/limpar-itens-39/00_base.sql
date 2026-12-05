-- Base minima do harness 0137: as tabelas tocadas, com o estado medido em producao em 05/12/2026 (levantamento 39 da De Paula com 17 itens).
create table users (id uuid primary key default gen_random_uuid(), is_super_admin boolean, created_at timestamptz default now());
insert into users (is_super_admin) values (true);
create table superadmin_alteracao_log (id bigserial primary key, tenant_id uuid, tabela text, chave text, antes jsonb, depois jsonb, por uuid, criado_em timestamptz default now());
create table orcamentista_levantamento_item (
  id uuid primary key, tenant_id uuid not null, levantamento_id uuid not null, ordem int not null, quantidade int, tipologia text, familia text, motor_id uuid,
  cor_perfil text, largura_mm int, altura_mm int, criado_em timestamptz not null default now(), unique (id, tenant_id));
create table orcamentista_orcamento_item (id uuid primary key default gen_random_uuid(), tenant_id uuid not null, levantamento_item_id uuid,
  foreign key (levantamento_item_id, tenant_id) references orcamentista_levantamento_item (id, tenant_id) on delete set null (levantamento_item_id));
insert into orcamentista_levantamento_item (id, tenant_id, levantamento_id, ordem, quantidade, tipologia, familia, motor_id, cor_perfil, largura_mm, altura_mm, criado_em)
select gen_random_uuid(), '20e08592-f957-4e72-b7eb-251387e34eb9', 'b095cf1a-dfe8-4d49-a4de-e9f88ce93c95', g, 1, 'DP-01', 'PVC', gen_random_uuid(), 'BRANCO', 1000, 1000, '2026-12-04 10:00:00+00' from generate_series(1, 13) g;
insert into orcamentista_levantamento_item values
 ('d6a8b39f-4bf3-400b-ae9e-5962a0bf21dd','20e08592-f957-4e72-b7eb-251387e34eb9','b095cf1a-dfe8-4d49-a4de-e9f88ce93c95',14,4,'PI-GIRO','PORTA_INTERNA_MJ','345f7782-ede9-44dd-bdd5-073a2c089db7','BRANCO',800,2100,'2026-12-04 20:42:24.730778+00'),
 ('5c4b73d4-dfbd-4a0c-98b0-9c540b31a4cd','20e08592-f957-4e72-b7eb-251387e34eb9','b095cf1a-dfe8-4d49-a4de-e9f88ce93c95',15,2,'PI-GIRO','PORTA_INTERNA_MJ','345f7782-ede9-44dd-bdd5-073a2c089db7','PRETO',800,2100,'2026-12-04 20:42:24.730778+00'),
 ('c7a299b5-0d8f-47e2-96e1-c02d9cccf724','20e08592-f957-4e72-b7eb-251387e34eb9','b095cf1a-dfe8-4d49-a4de-e9f88ce93c95',16,4,null,null,null,'BRANCO',null,null,'2026-12-05 02:50:43.478886+00'),
 ('604721ae-bdf2-41ca-8a73-715508367070','20e08592-f957-4e72-b7eb-251387e34eb9','b095cf1a-dfe8-4d49-a4de-e9f88ce93c95',17,2,null,null,null,null,null,null,'2026-12-05 02:50:43.478886+00');
