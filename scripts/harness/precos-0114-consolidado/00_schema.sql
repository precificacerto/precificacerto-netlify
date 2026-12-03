-- HARNESS LOCAL da 20261203000300 (0114 consolidado). NÃO TOCA PRODUÇÃO.
-- As colunas e constraints foram lidas de produção (information_schema e pg_constraint) em 03/12/2026; as contagens (72 / 251 / 32) também.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE public.orcamentista_tabela (id uuid PRIMARY KEY, categoria_chave text, familia text, vigente boolean);
CREATE TABLE public.orcamentista_motor (id uuid PRIMARY KEY);
CREATE TABLE public.orcamentista_tabela_item (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tabela_id uuid NOT NULL REFERENCES public.orcamentista_tabela(id), codigo text, descricao text, medida_barra_m numeric,
  unidade text, ncm text, peso numeric, ipi numeric, pacote text, segmento text, custo numeric, secao text, aliquota_interna_pct numeric, vendido_por text,
  valor_metro_interno numeric, valor_barra_interno numeric, valor_metro_12 numeric, valor_barra_12 numeric, cred_icms_pct numeric, cred_pis_cofins_pct numeric,
  cred_ibs_pct numeric, cred_cbs_pct numeric, cred_ipi_pct numeric, nc_ipi_pct numeric, nc_icms_st_pct numeric, nc_difal_pct numeric, nc_is_pct numeric,
  credito_pct numeric, credito_valor numeric, custo_liquido numeric, cor text, codigo_wvetro text, referencia_perfil text);
CREATE TABLE public.orcamentista_motor_tipologia_detalhe (motor_id uuid, tipologia text);
CREATE TABLE public.orcamentista_motor_tipologia_tempo (
  id uuid NOT NULL DEFAULT gen_random_uuid(), motor_id uuid, tabela_id uuid, tempo_fabricacao_min integer NOT NULL, atualizado_por uuid,
  atualizado_em timestamptz NOT NULL DEFAULT now(), tipologia text NOT NULL, tempo_origem text NOT NULL,
  CONSTRAINT orcamentista_motor_tipologia_tempo_pkey PRIMARY KEY (id),
  CONSTRAINT orcamentista_motor_tipologia_tempo_motor_fkey FOREIGN KEY (motor_id) REFERENCES public.orcamentista_motor(id) ON DELETE RESTRICT,
  CONSTRAINT orcamentista_motor_tipologia_tempo_tabela_id_fkey FOREIGN KEY (tabela_id) REFERENCES public.orcamentista_tabela(id) ON DELETE CASCADE,
  CONSTRAINT orcamentista_motor_tipologia_tempo_origem CHECK (((tempo_origem = btrim(tempo_origem)) AND ((char_length(tempo_origem) >= 1) AND (char_length(tempo_origem) <= 120)))),
  CONSTRAINT orcamentista_motor_tipologia_tempo_positivo CHECK ((tempo_fabricacao_min > 0)),
  CONSTRAINT orcamentista_motor_tipologia_tempo_tabela_tipologia_key UNIQUE (tabela_id, tipologia),
  CONSTRAINT orcamentista_motor_tipologia_tempo_um_dono CHECK ((num_nonnulls(tabela_id, motor_id) = 1)));

INSERT INTO public.orcamentista_tabela VALUES
  ('a3d82a15-e07e-4c47-8509-552b4d58b0e4', 'REFORCO', 'PVC', true),
  ('41049655-d22f-473c-be1d-2fea6ee5d348', 'FERRAGENS', 'PVC', true),
  ('df6ca6da-fce3-5b27-b57f-6639d030ceeb', 'FERRAGENS', 'ALUMINIO', true);
INSERT INTO public.orcamentista_motor VALUES ('259035a9-2448-4b2a-81fa-5626e5fa985b');
INSERT INTO public.orcamentista_motor_tipologia_detalhe VALUES ('259035a9-2448-4b2a-81fa-5626e5fa985b', 'DP - L60 5 FOLHAS'), ('259035a9-2448-4b2a-81fa-5626e5fa985b', 'DP-39');
INSERT INTO public.orcamentista_motor_tipologia_tempo (motor_id, tipologia, tempo_fabricacao_min, tempo_origem)
  VALUES ('259035a9-2448-4b2a-81fa-5626e5fa985b', 'DP-39', 63, 'estimado por nº perfis, nº insumos, abertura correr');

-- REFORCO: a 8431 como em produção + 71 vizinhas = 72
INSERT INTO public.orcamentista_tabela_item (tabela_id, codigo, descricao, medida_barra_m, unidade, segmento, custo, vendido_por, valor_metro_interno, valor_barra_interno, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, referencia_perfil)
  VALUES ('a3d82a15-e07e-4c47-8509-552b4d58b0e4', '8431', 'REFORÇO MARCO BR60 AÇO GALVANIZADO (Z275) (PE018-2)', 6, 'MT', 'Reforço', 34.3099, 'barra', 5.7183166666666665, 34.3099, 12, 9.25, 0, '8431');
INSERT INTO public.orcamentista_tabela_item (tabela_id, codigo, custo, referencia_perfil)
  SELECT 'a3d82a15-e07e-4c47-8509-552b4d58b0e4', 'R' || g, 1, 'R' || g FROM generate_series(1, 71) g;
-- FERRAGENS Celsus: a cremona 8431 com a referência repetida + 250 vizinhas = 251
INSERT INTO public.orcamentista_tabela_item (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, custo, cred_icms_pct, cred_pis_cofins_pct, referencia_perfil)
  VALUES ('41049655-d22f-473c-be1d-2fea6ee5d348', '8431', 'CREMONA FIXA E6,5 BALANCIM 1FECHO HBB1341-1590 TRT 222839 | CELSUS', 'UN', 'Ferragem', 'Acessório', 'unidade', 284.93, 12, 9.25, '8431');
INSERT INTO public.orcamentista_tabela_item (tabela_id, codigo, custo, referencia_perfil)
  SELECT '41049655-d22f-473c-be1d-2fea6ee5d348', 'C' || g, 1, 'C' || g FROM generate_series(1, 250) g;
-- FERRAGENS VEZA: 32
INSERT INTO public.orcamentista_tabela_item (tabela_id, codigo, custo, referencia_perfil)
  SELECT 'df6ca6da-fce3-5b27-b57f-6639d030ceeb', 'V' || g, 1, 'V' || g FROM generate_series(1, 32) g;
