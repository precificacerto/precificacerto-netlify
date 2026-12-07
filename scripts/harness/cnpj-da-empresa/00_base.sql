-- base mínima do esquema medido em produção (06/12/2026): só o que a migração lê ou referencia
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $$;
CREATE TABLE tenants (id uuid PRIMARY KEY, nome text, cnpj_cpf text);
CREATE TABLE users (id uuid PRIMARY KEY);
CREATE TABLE tenant_settings (tenant_id uuid PRIMARY KEY REFERENCES tenants(id), tax_regime text);
CREATE TABLE superadmin_alteracao_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, tabela text, chave text, antes jsonb, depois jsonb, por uuid, em timestamptz DEFAULT now());
CREATE FUNCTION is_super_admin() RETURNS boolean LANGUAGE sql AS $f$ select false $f$;
CREATE TABLE orcamentista_materia_prima (id uuid NOT NULL, tenant_id uuid NOT NULL REFERENCES tenants(id), nome text, ordem int, atualizado_por uuid, atualizado_em timestamptz DEFAULT now(), familia text, formato text,
  PRIMARY KEY (id), UNIQUE (id, tenant_id), UNIQUE (id, tenant_id, familia));
INSERT INTO tenants VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9','De Paula','94.328.960/0001-29');
INSERT INTO tenant_settings VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9','LUCRO_REAL');
INSERT INTO orcamentista_materia_prima (id, tenant_id, nome, familia, formato) VALUES
 ('79d764fe-4acd-43e2-bed9-38e20667ca3d','20e08592-f957-4e72-b7eb-251387e34eb9','PVC','PVC','FABRICACAO'),
 ('55a159b3-c021-4dfe-b93b-b213eb106164','20e08592-f957-4e72-b7eb-251387e34eb9','Alumínio','ALUMINIO','FABRICACAO'),
 ('ba24efb7-e3d8-4a31-9dc9-daf80bb9acff','20e08592-f957-4e72-b7eb-251387e34eb9','Portas Internas MJ','PORTA_INTERNA_MJ','REVENDA'),
 ('e6b0612d-5ffa-40df-a5d5-17ceeac218d8','20e08592-f957-4e72-b7eb-251387e34eb9','Portas Internas NV','PORTA_INTERNA_NV','REVENDA');
