-- 20261214000200 -- precos Euro Door lidos no WVetro (tabela 31452, so leitura, 11 e 14/12/2026), dono do produto, 14/12/2026.
--
-- GRAVA DADO DO CATALOGO (sem tenant): ate 20 linhas na tabela vigente VEZA FERRAGENS aluminio (df6ca6da-fce3-5b27-b57f-6639d030ceeb). So INSERT se nao existe (mesmo codigo,
-- ou mesma referencia_perfil + cor). Nada e apagado, nada e recalculado para tras.
-- Preco BRUTO em `custo`, por UNIDADE do motor, como a tabela 31452 do WVetro o da. Bloco tributario o mesmo dos itens VEZA do cadastro WVetro
-- (CRE17021, MAC700P): ICMS 12 + PIS/COFINS 9,25 sobre o saldo = 20,14%, IPI 0.
-- Acabamento NATURAL (cremonas e a roldana de 200 kg) vai com `cor` NULL, como a CRE17021 (cor unica): serve a qualquer cor pedida.
-- "PRETO / BRANCO" com o mesmo preco vira duas linhas, uma por cor. ROL-19808 so existe em PRETO no WVetro.
-- FICAM DE FORA, esperando o dono do produto dizer se o preco e da embalagem ou da unidade: CAL-19528, DRE-450 (2 UN), CON-320 e CON-321 (10 UN),
-- SUP-650P (6UN), TAM-017 e TAM-018 (20 UNI). Os 16 da "rev3" da planilha ja estao na tabela com o mesmo valor (medido em 14/12/2026).
BEGIN;

DO $guarda$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela WHERE id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND categoria_chave = 'FERRAGENS' AND familia = 'ALUMINIO' AND vigente) THEN
    RAISE EXCEPTION 'guarda: a tabela VEZA FERRAGENS vigente (df6ca6da-fce3-5b27-b57f-6639d030ceeb) nao existe como esperado. Nada foi alterado.';
  END IF;
  IF (SELECT count(*) FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND codigo IN ('CRE17021', 'MAC700P', 'MAC900P') AND credito_pct = 20.14) <> 3 THEN
    RAISE EXCEPTION 'guarda: CRE17021, MAC700P e MAC900P (o formato e o bloco de referencia) nao estao na VEZA FERRAGENS como medido. Nada foi alterado.';
  END IF;
END
$guarda$;

INSERT INTO public.orcamentista_tabela_item
  (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, cor, custo, pacote, cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, credito_pct, credito_valor, custo_liquido, referencia_perfil)
SELECT 'df6ca6da-fce3-5b27-b57f-6639d030ceeb', v.codigo, v.descricao, 'UN', 'Ferragem', 'WVetro tabela 31452 (Produtos da Tabela), lida em 11 e 14/12/2026', 'unidade', v.cor, v.custo, NULL,
       12, 9.25, 0, 20.14, v.custo * 20.14 / 100, v.custo - v.custo * 20.14 / 100, v.ref
  FROM (VALUES
  ('CRE1560', U&'CREMONA ROMA./EUROD./MINIMA. 600 MM NATURAL', NULL::text, 33.71::numeric, 'CRE-1560-600'),
  ('CRE15160', U&'CREMONA ROMA./EUROD./MINIMA. 1600 MM NATURAL', NULL::text, 55.00::numeric, 'CRE-15160-1600'),
  ('CRE1540', U&'CREMONA ROMA./EUROD./MINIMA. 400 MM NATURAL (UNI)', NULL::text, 27.00::numeric, 'CRE-1540-400'),
  ('CRE15907', U&'CREMONA PR\00C1TIKA ROMA./EUROD./MINIMA. 400 MM NATURAL (UNI)', NULL::text, 35.00::numeric, 'CRE-15907-PT40'),
  ('ROL20089', U&'ROLDANA DUPLA AT\00C9 200 KG POR FOLHA NATURAL', NULL::text, 89.50::numeric, 'ROL-20089'),
  ('ROL19808', U&'ROLDANA DUPLA AT\00C9 350 KG POR FOLHA PRETO', 'PRETO', 172.00::numeric, 'ROL-19808'),
  ('MAC800B', U&'MA\00C7ANETA ROMA./EUROD./MINIMA. COM CHAVE BRANCO (UNI)', 'BRANCO', 118.00::numeric, 'MAC-800'),
  ('MAC800P', U&'MA\00C7ANETA ROMA./EUROD./MINIMA. COM CHAVE PRETO (UNI)', 'PRETO', 118.00::numeric, 'MAC-800'),
  ('MAC700B', U&'MA\00C7ANETA ROMA./EUROD./MINIMA. SEM CHAVE BRANCO (UNI)', 'BRANCO', 39.00::numeric, 'MAC-700'),
  ('MAC900B', U&'FECHO CONCHA PR\00C1TIKA ROMA./EUROD./MINIMA. BRANCO', 'BRANCO', 39.00::numeric, 'MAC-900'),
  ('MAC15097', U&'MA\00C7ANETA DUPLA STRONG LINE BRANCO', 'BRANCO', 124.20::numeric, 'MAC-15097'),
  ('MAC17600', U&'MA\00C7ANETA DUPLA STRONG LINE PRETO', 'PRETO', 136.00::numeric, 'MAC-17600'),
  ('KITCREMONAB', U&'KIT CREMONA STRONG LINE C/CHAVE BRANCO', 'BRANCO', 680.00::numeric, 'KITCREMONA'),
  ('KITCREMONAP', U&'KIT CREMONA STRONG LINE C/CHAVE PRETO', 'PRETO', 680.00::numeric, 'KITCREMONA'),
  ('BRA764B', U&'BRA\00C7O MAX 950 MM ROMANA BRANCO (PAR)', 'BRANCO', 279.20::numeric, 'BRA-764'),
  ('BRA764P', U&'BRA\00C7O MAX 950 MM ROMANA PRETO (PAR)', 'PRETO', 279.20::numeric, 'BRA-764'),
  ('FEC0026B', U&'FECHO ALAVANCA DIREITO ROMANA BRANCO (UN)', 'BRANCO', 25.75::numeric, 'FEC-0026'),
  ('FEC0026P', U&'FECHO ALAVANCA DIREITO ROMANA PRETO (UN)', 'PRETO', 25.75::numeric, 'FEC-0026'),
  ('FEC695B', U&'FECHO DUPLO JANELA CAMAR\00C3O BRANCO (UN)', 'BRANCO', 6.50::numeric, 'FEC-695'),
  ('FEC695P', U&'FECHO DUPLO JANELA CAMAR\00C3O PRETO (UN)', 'PRETO', 6.50::numeric, 'FEC-695')
  ) AS v(codigo, descricao, cor, custo, ref)
 WHERE NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela_item i WHERE i.tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb'
                    AND (i.codigo = v.codigo OR (i.referencia_perfil = v.ref AND i.cor IS NOT DISTINCT FROM v.cor)));

DO $verifica$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tabela_item
   WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND unidade = 'UN' AND vendido_por = 'unidade' AND cred_icms_pct = 12 AND cred_pis_cofins_pct = 9.25 AND cred_ipi_pct = 0 AND credito_pct = 20.14
     AND codigo IN ('CRE1560','CRE15160','CRE1540','CRE15907','ROL20089','ROL19808','MAC800B','MAC800P','MAC700B','MAC900B','MAC15097','MAC17600','KITCREMONAB','KITCREMONAP','BRA764B','BRA764P','FEC0026B','FEC0026P','FEC695B','FEC695P')
     AND abs(credito_valor - custo * credito_pct / 100) < 0.00005 AND abs(custo_liquido - (custo - credito_valor)) < 0.00005;
  IF v_n <> 20 THEN RAISE EXCEPTION 'verifica: esperava as 20 linhas gravadas, achei %', v_n; END IF;
  IF (SELECT count(*) FROM public.orcamentista_tabela_item WHERE tabela_id = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb' AND referencia_perfil IN ('CAL-19528','DRE-450','CON-320','CON-321','SUP-650P','TAM-017','TAM-018')) <> 0 THEN
    RAISE EXCEPTION 'verifica: um codigo de embalagem em aberto entrou na tabela';
  END IF;
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
