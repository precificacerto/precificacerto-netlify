-- O estado do VEZA e da Wolf como em producao em 15/12/2026 (contagens e codigos medidos): as tipologias de cada motor com o texto da linha do arquivo, e a
-- Detalhe com a descricao. Os codigos dos grupos que a regra do organograma separa por codigo sao os REAIS (L30, Fixo, Maxim-ar, Portoes, Acople,
-- Revestimento, Pivotante, Strong Line); os demais sao sinteticos, com a contagem real de cada linha. Insercao com as chaves desligadas (fixture).
SET session_replication_role = replica;
INSERT INTO public.orcamentista_fornecedor (id, nicho_id, nome)
  SELECT 'f78703a6-cb62-4bfe-b85f-401b3255ef20', nicho_id, 'VEZA COMERCIO DE ALUMINIO LTDA' FROM public.orcamentista_fornecedor WHERE id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654';
INSERT INTO public.orcamentista_motor (id, fornecedor_id, arquivo_nome, arquivo_path, categoria_chave, nome) VALUES
  ('f0c69f9a-a650-49d7-a430-0401bb72779f', 'f78703a6-cb62-4bfe-b85f-401b3255ef20', 'v2.xlsx', 'f/v2.xlsx', 'PERFIL', 'VEZA Alumínio'),
  ('822cd509-532a-4a6d-b250-1f34b05102c2', 'f78703a6-cb62-4bfe-b85f-401b3255ef20', 'v1.xlsx', 'f/v1.xlsx', 'PERFIL', 'VEZA Alumínio v1'),
  ('259035a9-2448-4b2a-81fa-5626e5fa985b', '44c5c0fe-a0d3-4aab-802d-20a6eff3f654', 'w.xlsx', 'f/w.xlsx', 'PERFIL', 'Wolf PVC');

CREATE TEMP TABLE h_v2 (tip text, linha text);
-- os grupos com codigo real
INSERT INTO h_v2 VALUES
 ('L30-208FV','VEZA | LINHA 30'),('L30-PG100ST','VEZA | LINHA 30'),('L30-PG101CT','VEZA | LINHA 30'),('L30-PG102CL','VEZA | LINHA 30'),('L30-PG102RP','VEZA | LINHA 30'),
 ('L30-PG103CL','VEZA | LINHA 30'),('L30-PG104CL','VEZA | LINHA 30'),('L30-PG107VVZ','VEZA | LINHA 30'),('L30-PG200CT','VEZA | LINHA 30'),('L30-PG201ST','VEZA | LINHA 30'),
 ('L30-PG203CL','VEZA | LINHA 30'),('L30-PG205CV','VEZA | LINHA 30'),('L30-PGVLB-10','VEZA | LINHA 30'),('L30-PGVLB-20','VEZA | LINHA 30'),('L30-PG202BCT','VEZA | LINHA 30'),
 ('L-30-PCLB','VEZA | LINHA 30'),('L-30-PCVI','VEZA | LINHA 30'),('L-30-PCVI2F','VEZA | LINHA 30'),('L30-PPILB-020','VEZA | LINHA 30'),('L30-PPILB-075','VEZA | LINHA 30'),
 ('L30-PPILB-075EI','VEZA | LINHA 30'),('L30-PPIVVID','VEZA | LINHA 30'),
 ('L30-PG106CV','VEZA | LINHA 30'),('L-30-PCLB2F','VEZA | LINHA 30'),('L-30-PCVZ','VEZA | LINHA 30'),
 ('L30-PORTINHOLA 01 F','VEZA | LINHA 30'),('L30-PORTINHOLA 01 FF','VEZA | LINHA 30'),('L30-PORTINHOLA 02 F','VEZA | LINHA 30'),('L30-PORTINHOLA 02 FF','VEZA | LINHA 30'),
 ('L30-PORTINHOLA 02 PV','VEZA | LINHA 30'),('L30-PORTINHOLA 02LBF','VEZA | LINHA 30'),('L30-PORTINHOLA  PV','VEZA | LINHA 30'),('L30-PORTINHOLA 01LBF','VEZA | LINHA 30'),
 ('L25-PORTINHOLA 02 F','VEZA | LINHA 25'),('L25-PORTINHOLA 02 FF','VEZA | LINHA 25'),('L25-PORTINHOLA 02 LB','VEZA | LINHA 25'),('L25-PORTINHOLA 02LBF','VEZA | LINHA 25'),
 ('L-25-PG102CTVZ','VEZA | LINHA 25'),('L-25-PG104CLB-036','VEZA | LINHA 25'),('L25-PORTINHOLA 01 F','VEZA | LINHA 25'),('L25-PORTINHOLA 01 FF','VEZA | LINHA 25'),
 ('L25-PORTINHOLA 01 LB','VEZA | LINHA 25'),('L25-PORTINHOLA 01LBF','VEZA | LINHA 25'),
 ('L42-215VCB','VEZA | LINHA 42'),('L42-PGCBLB-020','VEZA | LINHA 42'),('L42-PG100CT','VEZA | LINHA 42'),('L42-PG101ST','VEZA | LINHA 42'),('L42-PG201ST','VEZA | LINHA 42'),
 ('L42-PG104CL','VEZA | LINHA 42'),('L42-PPVLB-020','VEZA | LINHA 42'),('L42-PPVLB-030','VEZA | LINHA 42'),
 ('BELMAX-001','VEZA | MAXIM-AR'),('BELMAX-100','VEZA | MAXIM-AR'),('BELMAX-200','VEZA | MAXIM-AR'),('BELMAX-204','VEZA | MAXIM-AR'),('MAXL-30-001','VEZA | MAXIM-AR'),
 ('MAXL-30-002','VEZA | MAXIM-AR'),('MAXL-30-100','VEZA | MAXIM-AR'),('MAXL-30-200','VEZA | MAXIM-AR'),('MAXL-30-204','VEZA | MAXIM-AR'),('ROMAX-200','VEZA | MAXIM-AR'),
 ('FIXO L-25 (25-001)','VEZA | FIXO'),('FIXO L-30 (30-003) A','VEZA | FIXO'),('FIXO L-30 (30-052) A','VEZA | FIXO'),('FIXO L-30 (30-082) A','VEZA | FIXO'),
 ('FIXO L-30(30-026/VZ)','VEZA | FIXO'),('FIXO L-30(30-052/VZ)','VEZA | FIXO'),('FIXO L-42 (42-032) A','VEZA | FIXO'),('FIXO MINIMALISTA','VEZA | FIXO'),('FIXO ROMANA (LG-083)','VEZA | FIXO'),
 ('MINIMALISTAPIVO HV','VEZA | PIVOTANTE MINIMALISTA'),('MINIMALISTAPIVO HV08','VEZA | PIVOTANTE MINIMALISTA'),('MINIMALISTA-JC200','VEZA | STRONG LINE MINIMALISTA'),
 ('PCP JUMBO/VEZA','VEZA | PORTÃO CONTRA PESO'),('PCP JUMBO/VEZA CF','VEZA | PORTÃO CONTRA PESO'),('PCP JUMBO/VEZA CP','VEZA | PORTÃO CONTRA PESO'),
 ('PC JUMBO/VEZA','VEZA | PORTÃO DE CORRER'),('PC JUMBO/VEZA G1F','VEZA | PORTÃO DE GIRO'),
 ('ACOPLE. JVD04','VEZA | ACOPLE'),('ACOPLE. PVD02','VEZA | ACOPLE'),('ACOPLE. PVN02 LBA','VEZA | ACOPLE'),('ACOPLE. PVNRIP04','VEZA | ACOPLE'),('ACOPLE. PVNRIP04  AM','VEZA | ACOPLE'),('ACOPLE. PVNRIPADO','VEZA | ACOPLE'),
 ('REVESTIMENTO','VEZA | REVESTIMENTO'),('REVESTIMENTO (V)','VEZA | REVESTIMENTO'),('RIPADO 1 /VEZA','VEZA | REVESTIMENTO'),('RIPADO 2 /VEZA','VEZA | REVESTIMENTO');
-- os grupos sinteticos, com a contagem real de cada linha
INSERT INTO h_v2 SELECT 'BL40-' || lpad(g::text, 3, '0'), 'VEZA | BELÍSSIMA 40' FROM generate_series(1, 17) g;
INSERT INTO h_v2 SELECT 'BL65-' || lpad(g::text, 3, '0'), 'VEZA | BELÍSSIMA 65' FROM generate_series(1, 30) g;
INSERT INTO h_v2 SELECT 'BL80-' || lpad(g::text, 3, '0'), 'VEZA | BELÍSSIMA 80' FROM generate_series(1, 2) g;
INSERT INTO h_v2 SELECT 'RO60-' || lpad(g::text, 3, '0'), 'VEZA | ROMANA 60' FROM generate_series(1, 20) g;
INSERT INTO h_v2 SELECT 'RO80-' || lpad(g::text, 3, '0'), 'VEZA | ROMANA 80' FROM generate_series(1, 6) g;
INSERT INTO h_v2 SELECT 'RO125-' || lpad(g::text, 3, '0'), 'VEZA | ROMANA 125' FROM generate_series(1, 1) g;
INSERT INTO h_v2 SELECT 'ED-' || lpad(g::text, 3, '0'), 'VEZA | LINHA 45 EURO DOOR' FROM generate_series(1, 99) g;
INSERT INTO public.orcamentista_motor_tipologia (motor_id, tipologia, linha, n_regras, n_condicionais, variaveis) SELECT 'f0c69f9a-a650-49d7-a430-0401bb72779f', tip, linha, 1, 0, ARRAY[]::text[] FROM h_v2;
-- a Detalhe: a descricao de cada uma; os 5 fixos "01 MODULO NA HORIZONTAL" repetem a descricao (35 se repetem no VEZA real)
INSERT INTO public.orcamentista_motor_tipologia_detalhe (motor_id, tipologia, linha, descricao, ordem)
  SELECT 'f0c69f9a-a650-49d7-a430-0401bb72779f', tip, linha,
         CASE WHEN tip IN ('FIXO L-25 (25-001)', 'FIXO L-30 (30-003) A', 'FIXO L-30 (30-052) A', 'FIXO L-30 (30-082) A', 'FIXO ROMANA (LG-083)') THEN 'FIXO 01 MÓDULO NA HORIZONTAL' ELSE 'DESCRICAO ' || tip END,
         row_number() OVER ()::int FROM h_v2;
-- o v1: 98 tipologias, todas ja existentes no v2 (medido: so_no_v1 = 0)
INSERT INTO public.orcamentista_motor_tipologia (motor_id, tipologia, linha, n_regras, n_condicionais, variaveis) SELECT '822cd509-532a-4a6d-b250-1f34b05102c2', tip, linha, 1, 0, ARRAY[]::text[] FROM (SELECT * FROM h_v2 ORDER BY tip LIMIT 98) x;
-- a Wolf: 170 (EUROPA 42 x 111, EUROPA 60 x 58, DESIGN x 1); duas com a mesma descricao (169 distintas)
CREATE TEMP TABLE h_w (tip text, linha text);
INSERT INTO h_w SELECT 'DP-' || lpad(g::text, 3, '0'), 'EUROPA 42' FROM generate_series(1, 111) g;
INSERT INTO h_w SELECT 'DE-' || lpad(g::text, 3, '0'), 'EUROPA 60' FROM generate_series(1, 58) g;
INSERT INTO h_w VALUES ('DS-001', 'DESIGN');
INSERT INTO public.orcamentista_motor_tipologia (motor_id, tipologia, linha, n_regras, n_condicionais, variaveis) SELECT '259035a9-2448-4b2a-81fa-5626e5fa985b', tip, linha, 1, 0, ARRAY[]::text[] FROM h_w;
INSERT INTO public.orcamentista_motor_tipologia_detalhe (motor_id, tipologia, linha, descricao, ordem)
  SELECT '259035a9-2448-4b2a-81fa-5626e5fa985b', tip, linha, CASE WHEN tip IN ('DP-001', 'DP-002') THEN 'JANELA 2 FOLHAS' ELSE 'DESCRICAO ' || tip END, row_number() OVER ()::int FROM h_w;
SET session_replication_role = origin;
