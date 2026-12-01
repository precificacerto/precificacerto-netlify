-- 20261201000072_vidro_padrao_aluminio — o VIDRO PADRAO por formato da familia ALUMINIO da De Paula (pedido 0095, item 3; decisao do PO, 01/12/2026).
--
--   Maxim-ar ............ MINI-BOREAL 04MM - COMUM
--   Fixo e Pivotante .... INCOLOR 08MM - TEMPERADO
--   demais formatos ..... INCOLOR 06MM - TEMPERADO
--
-- Mesmo modelo do PVC (20261121000001): variavel VIDRO, POLITICA, formato = o grupo da tipologia como o leitor o diz (abertura + tipo: "janela correr", "porta abrir",
-- "maxim-ar"...), opcao padrao = a REFERENCIA UNICA do vidro (orcamentista_tabela_item.codigo_wvetro) na tabela de vidro VIGENTE da Lajeadense que a conta usa.
-- Os 11 formatos sao os que as 113 tipologias do motor realmente produzem (medidos na aba Detalhe; as 5 de revestimento nao tem vidro): maxim-ar; fixo; porta pivotante;
-- janela correr; porta correr; porta abrir; abrir (a portinhola, sem abertura na descricao); porta porta; janela sanfonada; porta sanfonada; outro.
--
-- A REFERENCIA e RESOLVIDA AQUI, na aplicacao, contra a tabela vigente (descricao igual depois de tirar o que nao e letra ou numero; senao, a descricao que COMECA pelo texto,
-- desde que haja UMA referencia so). Referencia que nao existe, ou que tem duas: o formato fica SEM padrao (nada e inventado) e entra no log.
-- O resultado (formatos gravados com a referencia, e formatos sem padrao com a razao) fica em superadmin_alteracao_log, chave 'vidro-aluminio-0095'.
-- SO INSERT. O PVC e as linhas ja existentes nao sao tocados.
--
-- GUARDA (aborta, nada e gravado): a tabela da natureza ou o log nao existem; a De Paula nao existe.
-- VERIFICA (aborta): toda linha VIDRO ALUMINIO gravada tem como opcao uma referencia que existe na tabela de vidro da Lajeadense da conta; no maximo 11 linhas.

BEGIN;

DO $guarda$
BEGIN
  IF to_regclass('public.orcamentista_natureza_da_variavel') IS NULL OR to_regclass('public.superadmin_alteracao_log') IS NULL
     OR to_regclass('public.orcamentista_tabela_item') IS NULL OR to_regclass('public.orcamentista_conta_tabela') IS NULL THEN
    RAISE EXCEPTION 'guarda: dependencia ausente (natureza, log, tabela_item ou conta_tabela). Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9') THEN
    RAISE EXCEPTION 'guarda: a De Paula (20e08592-...) nao existe. Nada foi gravado.';
  END IF;
END
$guarda$;

DO $carga$
DECLARE
  v_tenant constant uuid := '20e08592-f957-4e72-b7eb-251387e34eb9';
  v_tabelas uuid[];
  r record;
  v_alvo text;
  v_refs text[];
  v_ref text;
  v_id uuid;
  v_gravados jsonb := '[]'::jsonb;
  v_sem jsonb := '[]'::jsonb;
BEGIN
  -- as tabelas de VIDRO da Lajeadense que a conta usa e que VALEM: a unica do grupo, ou a vigente
  SELECT coalesce(array_agg(t.id), ARRAY[]::uuid[]) INTO v_tabelas
    FROM public.orcamentista_conta_tabela ct
    JOIN public.orcamentista_tabela t ON t.id = ct.tabela_id
    JOIN public.orcamentista_fornecedor f ON f.id = t.fornecedor_id
   WHERE ct.tenant_id = v_tenant AND f.nome ILIKE 'lajeadense%' AND t.categoria_chave = 'VIDRO'
     AND (t.vigente IS TRUE OR (SELECT count(*) FROM public.orcamentista_conta_tabela ct2 JOIN public.orcamentista_tabela t2 ON t2.id = ct2.tabela_id
                                 WHERE ct2.tenant_id = v_tenant AND t2.fornecedor_id = t.fornecedor_id AND t2.categoria_chave = t.categoria_chave
                                   AND t2.familia IS NOT DISTINCT FROM t.familia) = 1);
  FOR r IN
    SELECT * FROM (VALUES
      ('maxim-ar',          'MINI-BOREAL 04MM - COMUM'),
      ('fixo',              'INCOLOR 08MM - TEMPERADO'),
      ('porta pivotante',   'INCOLOR 08MM - TEMPERADO'),
      ('janela correr',     'INCOLOR 06MM - TEMPERADO'),
      ('porta correr',      'INCOLOR 06MM - TEMPERADO'),
      ('porta abrir',       'INCOLOR 06MM - TEMPERADO'),
      ('abrir',             'INCOLOR 06MM - TEMPERADO'),
      ('porta porta',       'INCOLOR 06MM - TEMPERADO'),
      ('janela sanfonada',  'INCOLOR 06MM - TEMPERADO'),
      ('porta sanfonada',   'INCOLOR 06MM - TEMPERADO'),
      ('outro',             'INCOLOR 06MM - TEMPERADO')
    ) AS t(formato, vidro)
  LOOP
    v_alvo := regexp_replace(upper(r.vidro), '[^A-Z0-9]', '', 'g');
    v_ref := NULL;
    IF cardinality(v_tabelas) = 0 THEN
      v_sem := v_sem || jsonb_build_object('formato', r.formato, 'vidro', r.vidro, 'razao', 'a conta nao tem tabela de vidro vigente da Lajeadense');
      CONTINUE;
    END IF;
    SELECT array_agg(DISTINCT i.codigo_wvetro) INTO v_refs FROM public.orcamentista_tabela_item i
     WHERE i.tabela_id = ANY (v_tabelas) AND i.codigo_wvetro IS NOT NULL AND btrim(i.codigo_wvetro) <> ''
       AND regexp_replace(upper(coalesce(i.descricao, '')), '[^A-Z0-9]', '', 'g') = v_alvo;
    IF v_refs IS NULL THEN
      SELECT array_agg(DISTINCT i.codigo_wvetro) INTO v_refs FROM public.orcamentista_tabela_item i
       WHERE i.tabela_id = ANY (v_tabelas) AND i.codigo_wvetro IS NOT NULL AND btrim(i.codigo_wvetro) <> ''
         AND left(regexp_replace(upper(coalesce(i.descricao, '')), '[^A-Z0-9]', '', 'g'), length(v_alvo)) = v_alvo;
    END IF;
    IF v_refs IS NULL THEN
      v_sem := v_sem || jsonb_build_object('formato', r.formato, 'vidro', r.vidro, 'razao', 'nenhum item da tabela de vidro vigente tem essa descricao');
      CONTINUE;
    ELSIF cardinality(v_refs) > 1 THEN
      v_sem := v_sem || jsonb_build_object('formato', r.formato, 'vidro', r.vidro, 'razao', 'mais de uma referencia para a descricao: ' || array_to_string(v_refs, ', '));
      CONTINUE;
    END IF;
    v_ref := btrim(v_refs[1]);
    INSERT INTO public.orcamentista_natureza_da_variavel (tenant_id, familia, linha, formato, variavel, natureza, opcao_padrao)
    VALUES (v_tenant, 'ALUMINIO', NULL, r.formato, 'VIDRO', 'POLITICA', v_ref)
    ON CONFLICT ON CONSTRAINT orcamentista_natureza_uma_por_chave DO NOTHING
    RETURNING id INTO v_id;
    IF v_id IS NOT NULL THEN
      v_gravados := v_gravados || jsonb_build_object('formato', r.formato, 'vidro', r.vidro, 'referencia', v_ref);
    END IF;
    v_id := NULL;
  END LOOP;
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  VALUES (v_tenant, 'orcamentista_natureza_da_variavel', 'vidro-aluminio-0095', NULL,
          jsonb_build_object('gravados', v_gravados, 'sem_padrao', v_sem, 'tabelas_de_vidro_usadas', to_jsonb(v_tabelas), 'migracao', '20261201000072'), NULL);
  RAISE NOTICE 'vidro padrao ALUMINIO: % formatos gravados, % sem padrao', jsonb_array_length(v_gravados), jsonb_array_length(v_sem);
END
$carga$;

DO $verifica$
DECLARE
  n int;
  r record;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_natureza_da_variavel WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel = 'VIDRO';
  IF n > 11 THEN RAISE EXCEPTION 'verificacao: % linhas VIDRO ALUMINIO, no maximo 11.', n; END IF;
  FOR r IN SELECT formato, natureza, opcao_padrao FROM public.orcamentista_natureza_da_variavel
            WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND variavel = 'VIDRO' LOOP
    IF r.natureza <> 'POLITICA' OR r.opcao_padrao IS NULL OR r.formato IS NULL THEN
      RAISE EXCEPTION 'verificacao: a linha VIDRO do formato % nao e POLITICA com referencia.', r.formato;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela_item i JOIN public.orcamentista_conta_tabela ct ON ct.tabela_id = i.tabela_id
                    WHERE ct.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND i.codigo_wvetro = r.opcao_padrao) THEN
      RAISE EXCEPTION 'verificacao: a referencia % do formato % nao existe numa tabela da conta.', r.opcao_padrao, r.formato;
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM public.superadmin_alteracao_log WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND chave = 'vidro-aluminio-0095') THEN
    RAISE EXCEPTION 'verificacao: o log do resultado nao foi gravado.';
  END IF;
END
$verifica$;

COMMIT;
