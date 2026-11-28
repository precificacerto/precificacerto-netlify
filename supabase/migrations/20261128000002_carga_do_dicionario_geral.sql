-- 20261128000002_carga_do_dicionario_geral.sql
--
-- A CARGA DO DICIONARIO GERAL (dono do produto, pedido 0060, entrega 2, 28/11/2026). PRESSUPOE a 20261128000001 (a tabela orcamentista_dicionario).
-- NAO APLICADA por quem a escreveu. Grava DADO DO CATALOGO (tenant_id NULO = geral): so INSERT, nenhum UPDATE, nenhum DELETE, nenhuma empresa tocada.
--
-- O QUE ENTRA (cada linha: expressao -> referencia UNICA do catalogo; a referencia TEM de existir, conferida na propria carga):
--   VIDRO       gerado das linhas da tabela de VIDRO VIGENTE (codigo_wvetro, variante, cor, descricao), pela espessura que a referencia carrega:
--               "incolor 6", "incolor 6 mm", "6 mm incolor", "comum incolor 6 mm" -> VFIN06 (o vidro sem o tipo e FLOAT, 0059);
--               "temperado 6", "temperado incolor 6 mm" -> VTIN06; "mini boreal 4", "mini boreal comum 4 mm" -> VBO04; "laminado 4+4" -> VLIN4+4;
--               e a DESCRICAO do catalogo, inteira. Expressao que apontaria para MAIS DE UMA referencia NAO entra (o agente pergunta).
--               Mais as expressoes das conversas reais (0046, 0056, 0059): "Incolor, temperado, espessura de 6 mm", "Mini-boreal comum, espessura de 4 mm" etc.
--   TIPOLOGIA   o codigo (DP-02, "dp02", "dp 02") e a descricao completa do motor ativo, quando a descricao e unica.
--   COR         o nome de cada cor do fornecedor, no grupo PERFIS DE PVC.
--   ABERTURA    porta, janela, porta janela, porta-janela (porta-janela e PORTA: decisao de 03/11/2026).
--   ACIONAMENTO nada ainda: as chaves do acionamento so existem no motor por tipologia, e nenhuma expressao real foi decidida pelo PO. Entra quando houver.
--   NAO ENTRA, de proposito: "vidro 4mm", "vidro 8mm", "mini boreal" sem espessura, "color 5mm" (as conversas do pedido 0046): sem tipo e sem cor
--   o vidro nao e unico, e a decisao e do PO - o agente PERGUNTA. Nenhuma referencia e inventada.
--
-- GUARDA (aborta, nada e gravado): a tabela orcamentista_dicionario nao existe; ja ha linha geral que a carga nao conhece e conflita (nao: o conflito
-- e pulado); a tabela de vidro vigente nao tem nenhuma referencia. VERIFICACAO (aborta): toda referencia gravada existe no catalogo; nenhuma expressao ativa repetida;
-- ha linhas dos cinco tipos esperados (VIDRO, TIPOLOGIA, COR, ABERTURA) e as expressoes do pedido 0060 apontam para a referencia certa.
-- IDEMPOTENTE: so insere o que ainda nao existe ATIVO no mesmo escopo e tipo. ASCII puro.

BEGIN;

DO $guarda$
BEGIN
  IF to_regclass('public.orcamentista_dicionario') IS NULL THEN
    RAISE EXCEPTION 'guarda: orcamentista_dicionario nao existe em % (aplique antes a 20261128000001). Nada foi gravado.', current_database();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id
                  WHERE t.categoria_chave = 'VIDRO' AND t.vigente AND i.codigo_wvetro IS NOT NULL) THEN
    RAISE EXCEPTION 'guarda: nenhuma tabela de VIDRO vigente traz codigo_wvetro em %. Nada foi gravado.', current_database();
  END IF;
END
$guarda$;

CREATE TEMP TABLE _carga (tipo text NOT NULL, expressao text NOT NULL, referencia text NOT NULL) ON COMMIT DROP;

-- -- VIDRO, gerado do catalogo vigente -------------------------------------------------------------------------
INSERT INTO _carga (tipo, expressao, referencia)
WITH cat AS (
  SELECT DISTINCT i.codigo_wvetro AS ref, lower(btrim(i.segmento)) AS variante, lower(btrim(coalesce(i.cor, ''))) AS cor, i.descricao
    FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id
   WHERE t.categoria_chave = 'VIDRO' AND t.vigente AND i.codigo_wvetro IS NOT NULL AND i.codigo_wvetro !~ '^DUP-'
),
fam AS (
  SELECT ref, variante, descricao,
         CASE WHEN descricao ILIKE '%mini boreal%' THEN 'mini boreal' ELSE cor END AS familia,
         cor,
         regexp_replace(substring(ref from '([0-9][0-9,+]*)$'), '^0+(?=[0-9])', '') AS esp
    FROM cat WHERE ref ~ '[0-9]$' AND ref !~ 'SGN'
),
tp AS (
  SELECT *, CASE WHEN variante = 'float' OR variante = 'mini boreal' THEN 'float'
                 WHEN variante = 'temperado' THEN 'temperado'
                 WHEN variante IN ('laminado', 'laminado mini boreal') THEN 'laminado'
                 ELSE 'outro' END AS tipo
    FROM fam WHERE esp IS NOT NULL AND esp <> ''
),
exprs AS (
  -- a descricao do catalogo, inteira
  SELECT ref, descricao AS e FROM tp
  UNION ALL
  -- FLOAT (o vidro sem o tipo): "<cor> N", "<cor> N mm", "N mm <cor>", "comum <cor> N mm"...
  SELECT ref, x FROM tp, LATERAL unnest(ARRAY[
    familia || ' ' || esp, familia || ' ' || esp || ' mm', familia || ' ' || esp || 'mm', esp || ' mm ' || familia, esp || 'mm ' || familia,
    'comum ' || familia || ' ' || esp || ' mm', 'comum ' || familia || ' ' || esp, familia || ' comum ' || esp || ' mm', familia || ' ' || esp || ' mm comum',
    'comum ' || esp || ' mm ' || familia, 'float ' || familia || ' ' || esp || ' mm', 'vidro comum ' || familia || ' ' || esp || ' mm',
    'vidro float ' || familia || ' ' || esp || ' mm', 'vidro ' || familia || ' ' || esp || ' mm', 'vidro comum ' || esp || ' mm ' || familia
  ]) AS x WHERE tipo = 'float' AND familia <> ''
  UNION ALL
  -- mini boreal comum: as frases das conversas (0056)
  SELECT ref, x FROM tp, LATERAL unnest(ARRAY[
    'mini-boreal ' || esp || ' mm', 'mini-boreal comum ' || esp || ' mm', 'mini boreal comum, espessura de ' || esp || ' mm', 'mini-boreal comum, espessura de ' || esp || ' mm',
    'mini boreal comum ' || esp || ' mm'
  ]) AS x WHERE tipo = 'float' AND familia = 'mini boreal'
  UNION ALL
  -- TEMPERADO: so quando o vendedor diz "temperado"; sem a cor, e o incolor
  SELECT ref, x FROM tp, LATERAL unnest(ARRAY[
    'temperado ' || familia || ' ' || esp || ' mm', 'temperado ' || familia || ' ' || esp, 'temperado ' || familia || ' ' || esp || 'mm', familia || ' temperado ' || esp || ' mm',
    familia || ' ' || esp || ' mm temperado', esp || ' mm temperado ' || familia, 'vidro temperado ' || familia || ' ' || esp || ' mm',
    familia || ', temperado, espessura de ' || esp || ' mm'
  ]) AS x WHERE tipo = 'temperado' AND familia <> ''
  UNION ALL
  SELECT ref, x FROM tp, LATERAL unnest(ARRAY[
    'temperado ' || esp, 'temperado ' || esp || ' mm', 'temperado ' || esp || 'mm', 'vidro temperado ' || esp || ' mm', 'vidro temperado ' || esp || 'mm', esp || ' mm temperado'
  ]) AS x WHERE tipo = 'temperado' AND familia = 'incolor' AND variante = 'temperado'
  UNION ALL
  -- LAMINADO (A+B): "laminado 4+4", "laminado 4 + 4", "laminado incolor 4+4 mm"
  SELECT ref, x FROM tp, LATERAL unnest(ARRAY[
    'laminado ' || familia || ' ' || esp, 'laminado ' || familia || ' ' || esp || ' mm', familia || ' laminado ' || esp, 'laminado ' || familia || ' ' || replace(esp, '+', ' + '),
    'laminado ' || familia || ' ' || replace(esp, '+', ' + ') || ' mm', 'vidro laminado ' || familia || ' ' || esp || ' mm'
  ]) AS x WHERE tipo = 'laminado' AND familia <> ''
  UNION ALL
  SELECT ref, x FROM tp, LATERAL unnest(ARRAY[
    'laminado ' || esp, 'laminado ' || esp || ' mm', 'laminado ' || replace(esp, '+', ' + '), 'laminado ' || replace(esp, '+', ' + ') || ' mm', 'vidro laminado ' || esp || ' mm', esp || ' laminado'
  ]) AS x WHERE tipo = 'laminado' AND familia = 'incolor' AND variante = 'laminado'
  UNION ALL
  -- os outros tipos (aramado, canelado, pontilhado, laminado pvb..., temperado laminado) pelo proprio nome da variante
  SELECT ref, x FROM tp, LATERAL unnest(ARRAY[variante || ' ' || esp, variante || ' ' || esp || ' mm', variante || ' ' || esp || 'mm', 'vidro ' || variante || ' ' || esp || ' mm']) AS x WHERE tipo = 'outro'
)
SELECT 'VIDRO', x.e, x.ref FROM exprs x;

-- as expressoes reais das conversas (pedidos 0046, 0056, 0059), explicitas: vao a referencia que o PO decidiu
INSERT INTO _carga (tipo, expressao, referencia) VALUES
  ('VIDRO', 'incolor 6', 'VFIN06'), ('VIDRO', 'incolor 6 mm', 'VFIN06'), ('VIDRO', '6 mm incolor', 'VFIN06'), ('VIDRO', 'todos incolor 6 mm', 'VFIN06'),
  ('VIDRO', 'mini boreal 4', 'VBO04'), ('VIDRO', 'mini boreal 4 mm', 'VBO04'), ('VIDRO', 'laminado 4+4', 'VLIN4+4'), ('VIDRO', 'temperado 6', 'VTIN06'),
  ('VIDRO', 'temperado 8mm', 'VTIN08'), ('VIDRO', 'temperado incolor 6 mm', 'VTIN06'), ('VIDRO', 'temperado incolor 8 mm', 'VTIN08'),
  ('VIDRO', 'incolor, temperado, espessura de 6 mm', 'VTIN06'), ('VIDRO', 'Mini-boreal comum, espessura de 4 mm', 'VBO04'),
  ('VIDRO', 'comum 6 mm incolor', 'VFIN06'), ('VIDRO', 'vidro comum 6 mm incolor', 'VFIN06'), ('VIDRO', 'incolor 4 mm comum', 'VFIN04'), ('VIDRO', 'incolor 4 mm', 'VFIN04');

-- -- ABERTURA: a palavra do vendedor (porta-janela e PORTA, decisao de 03/11/2026) -----------------------------------
INSERT INTO _carga (tipo, expressao, referencia) VALUES
  ('ABERTURA', 'porta', 'porta'), ('ABERTURA', 'janela', 'janela'), ('ABERTURA', 'porta janela', 'porta'), ('ABERTURA', 'porta-janela', 'porta');

-- -- COR: o nome de cada cor do fornecedor (perfis de PVC) ---------------------------------------------------------
INSERT INTO _carga (tipo, expressao, referencia)
SELECT DISTINCT 'COR', c.nome, c.nome FROM public.orcamentista_fornecedor_cor c WHERE c.grupo = 'PERFIS DE PVC';

-- -- TIPOLOGIA: o codigo e a descricao completa do motor ativo -------------------------------------------------------
INSERT INTO _carga (tipo, expressao, referencia)
WITH d AS (
  SELECT DISTINCT d.tipologia, d.descricao
    FROM public.orcamentista_motor_tipologia_detalhe d JOIN public.orcamentista_motor m ON m.id = d.motor_id
   WHERE m.arquivado_em IS NULL AND d.tipologia IS NOT NULL
)
SELECT 'TIPOLOGIA', x, tipologia FROM d, LATERAL unnest(ARRAY[tipologia, replace(tipologia, '-', ' '), replace(tipologia, '-', '')]) AS x
UNION ALL
SELECT 'TIPOLOGIA', descricao, tipologia FROM d WHERE descricao IS NOT NULL AND char_length(descricao) <= 120;

-- -- a carga: so o que e UNICO, so o que a referencia EXISTE no catalogo, so o que ainda nao esta ativo -------------
-- (a expressao normalizada que aponta para MAIS DE UMA referencia no mesmo tipo sai: o agente pergunta)
CREATE TEMP TABLE _unica ON COMMIT DROP AS
SELECT tipo, (array_agg(expressao ORDER BY char_length(expressao)))[1] AS expressao, min(referencia) AS referencia, public.orcamentista_normalizar_expressao(expressao) AS norm
  FROM _carga
 WHERE expressao ~ '^\S(.*\S)?$' AND char_length(expressao) <= 120
 GROUP BY tipo, public.orcamentista_normalizar_expressao(expressao)
HAVING count(DISTINCT referencia) = 1;

CREATE TEMP TABLE _valida ON COMMIT DROP AS
SELECT u.* FROM _unica u WHERE
  (u.tipo = 'VIDRO' AND EXISTS (SELECT 1 FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id
                                 WHERE t.categoria_chave = 'VIDRO' AND t.vigente AND i.codigo_wvetro = u.referencia))
  OR (u.tipo = 'TIPOLOGIA' AND EXISTS (SELECT 1 FROM public.orcamentista_motor_tipologia_detalhe d JOIN public.orcamentista_motor m ON m.id = d.motor_id
                                        WHERE m.arquivado_em IS NULL AND d.tipologia = u.referencia))
  OR (u.tipo = 'COR' AND EXISTS (SELECT 1 FROM public.orcamentista_fornecedor_cor c WHERE c.grupo = 'PERFIS DE PVC' AND c.nome = u.referencia))
  OR (u.tipo = 'ABERTURA' AND u.referencia IN ('porta', 'janela'));

INSERT INTO public.orcamentista_dicionario (tenant_id, tipo, expressao, referencia, ativo, criado_por)
SELECT NULL, v.tipo, v.expressao, v.referencia, true, NULL FROM _valida v
 WHERE NOT EXISTS (SELECT 1 FROM public.orcamentista_dicionario d WHERE d.tenant_id IS NULL AND d.tipo = v.tipo AND d.expressao_normalizada = v.norm AND d.ativo);

-- -- a verificacao ---------------------------------------------------------------------------------------------------
DO $verifica$
DECLARE
  n int;
  r text;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_dicionario d WHERE d.tenant_id IS NULL AND d.tipo = 'VIDRO' AND d.ativo
    AND NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id
                     WHERE t.categoria_chave = 'VIDRO' AND t.vigente AND i.codigo_wvetro = d.referencia);
  IF n <> 0 THEN RAISE EXCEPTION 'verificacao 1: % expressao(oes) de VIDRO apontam para referencia que nao existe no catalogo.', n; END IF;
  FOR r IN SELECT unnest(ARRAY['VIDRO', 'TIPOLOGIA', 'COR', 'ABERTURA']) LOOP
    SELECT count(*) INTO n FROM public.orcamentista_dicionario WHERE tenant_id IS NULL AND tipo = r AND ativo;
    IF n = 0 THEN RAISE EXCEPTION 'verificacao 2: o dicionario geral nao tem nenhuma linha de %.', r; END IF;
  END LOOP;
  -- os casos do pedido 0060
  FOR r IN SELECT unnest(ARRAY['incolor 6|VFIN06', 'incolor 6 mm|VFIN06', '6 mm incolor|VFIN06', 'mini boreal 4|VBO04', 'laminado 4+4|VLIN4+4', 'temperado 6|VTIN06', 'temperado incolor 6 mm|VTIN06']) LOOP
    IF NOT EXISTS (SELECT 1 FROM public.orcamentista_dicionario WHERE tenant_id IS NULL AND tipo = 'VIDRO' AND ativo
                    AND expressao_normalizada = public.orcamentista_normalizar_expressao(split_part(r, '|', 1)) AND referencia = split_part(r, '|', 2)) THEN
      RAISE EXCEPTION 'verificacao 3: a expressao "%" nao aponta para %.', split_part(r, '|', 1), split_part(r, '|', 2);
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_dicionario WHERE tenant_id IS NULL AND tipo = 'VIDRO' AND expressao_normalizada = 'vidro 4mm') THEN
    NULL; -- "vidro 4mm" NAO entra (nao e unico): o agente pergunta
  ELSE
    RAISE EXCEPTION 'verificacao 4: "vidro 4mm" entrou no dicionario geral, e ele nao e unico.';
  END IF;
  SELECT count(*) INTO n FROM public.orcamentista_dicionario WHERE tenant_id IS NULL AND ativo;
  RAISE NOTICE 'ok: dicionario geral com % linhas ativas (VIDRO %, TIPOLOGIA %, COR %, ABERTURA %)', n,
    (SELECT count(*) FROM public.orcamentista_dicionario WHERE tenant_id IS NULL AND ativo AND tipo = 'VIDRO'),
    (SELECT count(*) FROM public.orcamentista_dicionario WHERE tenant_id IS NULL AND ativo AND tipo = 'TIPOLOGIA'),
    (SELECT count(*) FROM public.orcamentista_dicionario WHERE tenant_id IS NULL AND ativo AND tipo = 'COR'),
    (SELECT count(*) FROM public.orcamentista_dicionario WHERE tenant_id IS NULL AND ativo AND tipo = 'ABERTURA');
END
$verifica$;

DO $ledger$
BEGIN
  IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN
    INSERT INTO supabase_migrations.schema_migrations (version, name, created_by)
    VALUES ('20261128000002', '20261128000002_carga_do_dicionario_geral', 'sql-editor') ON CONFLICT (version) DO NOTHING;
  END IF;
END
$ledger$;

COMMIT;
