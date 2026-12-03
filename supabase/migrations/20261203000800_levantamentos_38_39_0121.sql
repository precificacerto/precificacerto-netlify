-- 0121: conserta os levantamentos 38 (Francine Villa) e 39 (Cassiano José Steffen). PO 03/12/2026.
-- O agente gravou a tabela do 1225 (Cassiano) no levantamento da Francine e refez o do Cassiano com tipologias e vidros trocados.
-- Ordem: (1) tabela de histórico; (2) cópia dos 26 itens atuais com data e motivo; (3) confere a cópia; (4) troca os itens.
-- 39 recebe os 13 itens do gabarito 1225; 38 recebe os 8 itens do gabarito 1247 (docs/gabaritos/). Nada é apagado sem estar no histórico.
-- Variáveis em escolhas: código numérico do dicionário orcamentista_motor_variavel (motor 259035a9). Fora do escolhas, por recusa nomeada:
--   FV ("calço 5 mm" admite 3, 4 ou 5 no dicionário), X e Y (padrão é código de perfil, não número), HI/CA/RL só onde o gabarito traz.
-- Vidro dos itens da Francine: texto informado no gabarito; vidro_codigo NULL (catálogo sem código para o laminado refletivo HABITAT CINZA).
BEGIN;

DO $guarda$
DECLARE n38 int; n39 int;
BEGIN
  SELECT count(*) INTO n38 FROM orcamentista_levantamento_item i JOIN orcamentista_levantamento l ON l.id=i.levantamento_id WHERE l.tenant_id='20e08592-f957-4e72-b7eb-251387e34eb9' AND l.numero=38;
  SELECT count(*) INTO n39 FROM orcamentista_levantamento_item i JOIN orcamentista_levantamento l ON l.id=i.levantamento_id WHERE l.tenant_id='20e08592-f957-4e72-b7eb-251387e34eb9' AND l.numero=39;
  IF n38 <> 13 OR n39 <> 13 THEN
    RAISE EXCEPTION '0121: esperava 13 itens no levantamento 38 e 13 no 39, achei % e %', n38, n39;
  END IF;
  IF to_regclass('public.orcamentista_levantamento_item_historico') IS NOT NULL THEN
    RAISE EXCEPTION '0121: o histórico já existe; migração já aplicada?';
  END IF;
END
$guarda$;

CREATE TABLE orcamentista_levantamento_item_historico (LIKE orcamentista_levantamento_item EXCLUDING ALL);
ALTER TABLE orcamentista_levantamento_item_historico
  ADD COLUMN historico_id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ADD COLUMN copiado_em timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN motivo text NOT NULL;
ALTER TABLE orcamentista_levantamento_item_historico ENABLE ROW LEVEL SECURITY;

INSERT INTO orcamentista_levantamento_item_historico
  (id, tenant_id, levantamento_id, ordem, tipologia, largura_mm, altura_mm, quantidade, cor_perfil, vidro, escolhas, criado_em, atualizado_em, tabela_id, motor_id, familia, motor_familia_exigida, ambientes, obs, vidro_codigo, limite_tipologia, limite_largura_mm, limite_altura_mm, limite_pedido_em, limite_autorizado_por, limite_autorizado_em, motivo)
SELECT i.id, i.tenant_id, i.levantamento_id, i.ordem, i.tipologia, i.largura_mm, i.altura_mm, i.quantidade, i.cor_perfil, i.vidro, i.escolhas, i.criado_em, i.atualizado_em, i.tabela_id, i.motor_id, i.familia, i.motor_familia_exigida, i.ambientes, i.obs, i.vidro_codigo, i.limite_tipologia, i.limite_largura_mm, i.limite_altura_mm, i.limite_pedido_em, i.limite_autorizado_por, i.limite_autorizado_em,
       '0121: levantamento gravado no cliente errado / tipologias trocadas'
FROM orcamentista_levantamento_item i JOIN orcamentista_levantamento l ON l.id=i.levantamento_id
WHERE l.tenant_id='20e08592-f957-4e72-b7eb-251387e34eb9' AND l.numero IN (38,39);

DO $copia$
DECLARE n int; d int;
BEGIN
  SELECT count(*) INTO n FROM orcamentista_levantamento_item_historico;
  SELECT count(*) INTO d FROM orcamentista_levantamento_item i JOIN orcamentista_levantamento l ON l.id=i.levantamento_id
    JOIN orcamentista_levantamento_item_historico h ON h.id=i.id
    WHERE l.tenant_id='20e08592-f957-4e72-b7eb-251387e34eb9' AND l.numero IN (38,39)
      AND h.tipologia IS NOT DISTINCT FROM i.tipologia AND h.largura_mm IS NOT DISTINCT FROM i.largura_mm AND h.altura_mm IS NOT DISTINCT FROM i.altura_mm
      AND h.quantidade IS NOT DISTINCT FROM i.quantidade AND h.vidro IS NOT DISTINCT FROM i.vidro AND h.escolhas IS NOT DISTINCT FROM i.escolhas;
  IF n <> 26 OR d <> 26 THEN
    RAISE EXCEPTION '0121: cópia para o histórico não confere (linhas %, iguais %)', n, d;
  END IF;
END
$copia$;

CREATE TEMP TABLE _0121_39(ordem int PRIMARY KEY, tipologia text, largura_mm int, altura_mm int, quantidade int, vidro text, vidro_codigo text, escolhas jsonb, obs text);
INSERT INTO _0121_39 VALUES
  (1,'DP-69',2150,2200,1,'VIDRO TEMPERADO INCOLOR 06MM','VTIN06','{"AE":1,"CA":1,"HI":1,"ID":1,"INT":2,"LA":3,"LT":1,"MD":1,"MFE":3,"MFI":1,"MFV":6,"MODM":2,"MT":2,"PP":57,"QI":2,"RD":1,"RL":2,"RT":1,"TB":2,"TM":2,"UT":2}'::jsonb,'PJPT 01 Suíte'),
  (2,'DP-142',500,2200,2,'VIDRO TEMPERADO INCOLOR 06MM','VTIN06','{"CA":1,"M":1,"N":1,"RL":2}'::jsonb,'FIXO 01 Lareira'),
  (3,'DP-169',1100,2200,1,NULL,NULL,'{"CA":1,"LF":1,"MF":2,"RL":2,"UP":2,"UT":2}'::jsonb,'PIVO 01 Hall'),
  (4,'DP-88',2400,2200,1,'VIDRO TEMPERADO INCOLOR 08MM','VTIN08','{"CA":1,"HI":1,"ID":1,"INT":2,"IRM":1,"LT":2,"MFE":3,"MFI":1,"MFV":6,"MODM":2,"MT":2,"PTM":2,"QI":2,"RD":1,"RL":2,"RT":1,"UT":2}'::jsonb,'PJT 01 Jantar'),
  (5,'DP-88',2500,2200,1,'VIDRO TEMPERADO INCOLOR 08MM','VTIN08','{"CA":1,"HI":1,"ID":1,"INT":2,"IRM":1,"LT":2,"MFE":3,"MFI":1,"MFV":6,"MODM":2,"MT":2,"PTM":2,"QI":2,"RD":1,"RL":2,"RT":1,"UT":2}'::jsonb,'PJT 02 Jantar'),
  (6,'DP-142',1700,2200,1,'VIDRO TEMPERADO INCOLOR 08MM','VTIN08','{"CA":1,"M":1,"N":1,"RL":2}'::jsonb,'FIXO 02 Jantar/Estar'),
  (7,'DP-12',2000,1000,1,'VIDRO TEMPERADO INCOLOR 06MM','VTIN06','{"CA":1,"INT":2,"LT":2,"MFE":2,"MFI":1,"MFV":5,"MODM":2,"MT":2,"QI":2,"RD":4,"RL":2,"RT":4,"TM":2}'::jsonb,'JT 01 Cozinha'),
  (8,'DP-100',5200,2200,1,'VIDRO TEMPERADO INCOLOR 08MM','VTIN08','{"CA":1,"HI":1,"INT":2,"MFE":3,"MFI":1,"MFV":6,"MODM":2,"MT":2,"QI":2,"RD":1,"RL":2,"RT":1,"TM":2,"UT":2}'::jsonb,'PJT 03 Cozinha'),
  (9,'DP-153',800,2100,1,NULL,NULL,'{"CA":1,"DC":1,"LF":3,"MF":2,"RL":2,"TA":2,"TD":2,"UT":2}'::jsonb,'GIRO 01 Área de serviço'),
  (10,'DP-12',1500,1000,1,'VIDRO TEMPERADO INCOLOR 06MM','VTIN06','{"CA":1,"INT":2,"LT":2,"MFE":2,"MFI":1,"MFV":5,"MODM":2,"MT":2,"QI":2,"RD":4,"RL":2,"RT":4,"TM":2}'::jsonb,'JT 02 Lavanderia'),
  (11,'DP-12',1000,1200,2,'VIDRO TEMPERADO INCOLOR 06MM','VTIN06','{"CA":1,"INT":2,"LT":2,"MFE":2,"MFI":1,"MFV":5,"MODM":2,"MT":2,"QI":2,"RD":4,"RL":2,"RT":4,"TM":2}'::jsonb,'JT 03 Escritório'),
  (12,'DP-01',600,600,2,'VIDRO MINI BOREAL 04MM','VBO04','{"CA":1,"N":1,"RL":2,"USALI":1}'::jsonb,'MAX 01 WC'),
  (13,'DP-17',1800,1200,2,'VIDRO TEMPERADO INCOLOR 06MM','VTIN06','{"AE":1,"CA":1,"INT":2,"LA":2,"LR":2,"LT":1,"MD":2,"MFE":2,"MFI":1,"MFV":5,"MODM":2,"MT":2,"PP":57,"QI":2,"RD":4,"RL":2,"RT":4,"TB":2,"TM":2}'::jsonb,'JPT 01 Dormitórios');
UPDATE orcamentista_levantamento_item i SET tipologia=n.tipologia, largura_mm=n.largura_mm, altura_mm=n.altura_mm, quantidade=n.quantidade, cor_perfil='BRANCO', vidro=n.vidro, vidro_codigo=n.vidro_codigo, escolhas=n.escolhas, obs=n.obs, atualizado_em=now()
FROM _0121_39 n WHERE i.levantamento_id=(select id from orcamentista_levantamento where tenant_id='20e08592-f957-4e72-b7eb-251387e34eb9' and numero=39) AND i.tenant_id='20e08592-f957-4e72-b7eb-251387e34eb9' AND i.ordem=n.ordem;

CREATE TEMP TABLE _0121_38(ordem int PRIMARY KEY, tipologia text, largura_mm int, altura_mm int, quantidade int, vidro text, vidro_codigo text, escolhas jsonb, obs text);
INSERT INTO _0121_38 VALUES
  (1,'DP-88',4000,2480,2,'TEMP 6+CAM 9+LAM 4+4 REFLETIVO HABITAT CINZA',NULL,'{"ARE":1,"ARI":2,"CA":2,"HI":1,"ID":1,"INT":2,"IRM":1,"LT":2,"MAE":2,"MFE":3,"MFI":1,"MFV":6,"MODM":2,"MT":2,"PTM":2,"QI":2,"RD":1,"RL":2,"RT":1,"TI":1,"UT":2}'::jsonb,'JA V02 Sala de jogos'),
  (2,'DP-28',4000,1400,1,'TEMP 6+CAM 9+LAM 4+4 REFLETIVO HABITAT CINZA',NULL,'{"ARE":1,"ARI":2,"CA":2,"INT":2,"IRM":1,"LT":2,"MAE":2,"MFE":2,"MFI":1,"MFV":5,"MODM":2,"MT":2,"MTE":1,"PTM":2,"QI":2,"RD":4,"RL":2,"RT":4,"TI":1}'::jsonb,'JA V01 Cinema'),
  (3,'DP-128',450,1400,1,'TEMP 4+CAM 9+LAM 3+3 REFLETIVO HABITAT CINZA',NULL,'{"ARE":1,"ARI":2,"CA":2,"MAE":2,"MF":1,"MTE":1,"N":1,"RL":2,"TI":1,"USALI":2}'::jsonb,'JA V03'),
  (4,'DP-12',1850,1400,1,'TEMP 6+CAM 9+LAM 3+3 REFLETIVO HABITAT CINZA',NULL,'{"ARE":1,"ARI":2,"CA":2,"INT":2,"LT":2,"MAE":2,"MFE":2,"MFI":1,"MFV":5,"MODM":2,"MT":2,"MTE":1,"QI":2,"RD":4,"RL":2,"RT":4,"TI":1,"TM":2}'::jsonb,'JA V04'),
  (5,'DP-12',1670,1900,1,'TEMP 6+CAM 9+LAM 3+3 REFLETIVO HABITAT CINZA',NULL,'{"ARE":1,"ARI":2,"CA":2,"INT":2,"LT":2,"MAE":2,"MFE":2,"MFI":1,"MFV":5,"MODM":2,"MT":2,"MTE":1,"QI":2,"RD":4,"RL":2,"RT":4,"TI":1,"TM":2}'::jsonb,'JA V05'),
  (6,'DP-12',2200,1900,2,'TEMP 6+CAM 9+LAM 3+3 REFLETIVO HABITAT CINZA',NULL,'{"ARE":1,"ARI":2,"CA":2,"INT":2,"LT":2,"MAE":2,"MFE":2,"MFI":1,"MFV":5,"MODM":2,"MT":2,"MTE":1,"QI":2,"RD":4,"RL":2,"RT":4,"TI":1,"TM":2}'::jsonb,'JA V06'),
  (7,'DP-122',700,1400,4,'TEMP 6+CAM 9+LAM 3+3 REFLETIVO HABITAT CINZA',NULL,'{"ARE":1,"ARI":2,"CA":2,"LM":2,"MAE":2,"MTE":1,"RL":2,"TI":1}'::jsonb,'JA V07'),
  (8,'DP - L60 5 FOLHAS',10000,2800,1,'TEMP 8+CAM 9+LAM 4+4 REFLETIVO HABITAT CINZA',NULL,'{"ARE":1,"ARI":2,"CA":2,"ID":1,"MAE":2,"MFE":3,"MFI":1,"RD":7,"RL":2,"TI":1,"UT":2}'::jsonb,'JA V08');
UPDATE orcamentista_levantamento_item i SET tipologia=n.tipologia, largura_mm=n.largura_mm, altura_mm=n.altura_mm, quantidade=n.quantidade, cor_perfil='PRETO LISO', vidro=n.vidro, vidro_codigo=n.vidro_codigo, escolhas=n.escolhas, obs=n.obs, atualizado_em=now()
FROM _0121_38 n WHERE i.levantamento_id=(select id from orcamentista_levantamento where tenant_id='20e08592-f957-4e72-b7eb-251387e34eb9' and numero=38) AND i.tenant_id='20e08592-f957-4e72-b7eb-251387e34eb9' AND i.ordem=n.ordem;

-- AUTORIZADO-PO: 2026-12-03 0121 apagar os 5 itens excedentes do levantamento 38 (Francine Villa) depois de copiados para orcamentista_levantamento_item_historico; dados do 1225 Cassiano gravados por engano
DELETE FROM orcamentista_levantamento_item i USING orcamentista_levantamento l
WHERE l.id=i.levantamento_id AND l.tenant_id='20e08592-f957-4e72-b7eb-251387e34eb9' AND l.numero=38 AND i.ordem > 8
  AND EXISTS (SELECT 1 FROM orcamentista_levantamento_item_historico h WHERE h.id=i.id);

DO $verifica$
DECLARE n38 int; n39 int; nh int; q38 int; q39 int;
BEGIN
  SELECT count(*), COALESCE(sum(i.quantidade),0) INTO n38, q38 FROM orcamentista_levantamento_item i JOIN orcamentista_levantamento l ON l.id=i.levantamento_id WHERE l.tenant_id='20e08592-f957-4e72-b7eb-251387e34eb9' AND l.numero=38;
  SELECT count(*), COALESCE(sum(i.quantidade),0) INTO n39, q39 FROM orcamentista_levantamento_item i JOIN orcamentista_levantamento l ON l.id=i.levantamento_id WHERE l.tenant_id='20e08592-f957-4e72-b7eb-251387e34eb9' AND l.numero=39;
  SELECT count(*) INTO nh FROM orcamentista_levantamento_item_historico;
  IF n38 <> 8 OR n39 <> 13 OR nh <> 26 OR q38 <> 13 OR q39 <> 17 THEN
    RAISE EXCEPTION '0121: verificação falhou (38=% itens/% un; 39=% itens/% un; histórico=%)', n38, q38, n39, q39, nh;
  END IF;
END
$verifica$;

COMMIT;
