-- OS CASOS do harness da 20261231000400 (depois da migracao aplicada DUAS vezes). Cada caso imprime "ok: <nome>" ou aborta com "FALHOU".
\set ON_ERROR_STOP 1
DO $casos$
DECLARE v_n bigint; v_txt text;
  recusa text[][] := ARRAY[
    ['ncm_code = ''3925200''', 'NCM com 7 digitos'], ['ncm_code = ''3925.20.00''', 'NCM com pontos (o banco guarda so os 8 digitos)'],
    ['cest = ''123456''', 'CEST com 6 digitos'], ['origem_mercadoria = 9', 'origem 9'], ['unidade_fiscal = ''UN ID''', 'unidade com espaco'],
    ['unidade_fiscal = ''UNIDADE''', 'unidade com 7 caracteres'], ['cst_icms = ''99''', 'CST do ICMS fora da lista'], ['cst_ipi = ''00''', 'CST do IPI de entrada'],
    ['ipi_enquadramento = ''9A9''', 'cEnq com letra'], ['cst_pis_cofins = ''50''', 'CST do PIS/COFINS de entrada'],
    ['cst_ibs_cbs_code = ''000''', 'CST do IBS/CBS sem o cClassTrib'], ['cclass_trib = ''000001''', 'cClassTrib sem o CST'],
    ['cst_ibs_cbs_code = ''00'', cclass_trib = ''000001''', 'CST do IBS/CBS com 2 digitos'], ['cst_ibs_cbs_code = ''000'', cclass_trib = ''00001''', 'cClassTrib com 5 digitos']];
  i int;
BEGIN
  -- 1. nada gravado: as categorias de antes continuam, vazias
  SELECT count(*) INTO v_n FROM public.product_sections WHERE num_nonnulls(ncm_code, cest, origem_mercadoria, unidade_fiscal, cst_icms, cst_ipi, ipi_enquadramento, cst_pis_cofins, cst_ibs_cbs_code, cclass_trib) > 0;
  IF v_n <> 0 OR (SELECT count(*) FROM public.product_sections) <> 2 THEN RAISE EXCEPTION 'FALHOU caso 1: % categoria(s) com classificacao', v_n; END IF;
  IF (SELECT count(*) FROM public.tenant_settings WHERE crt_do_simples_hibrido IS NOT NULL) <> 0 THEN RAISE EXCEPTION 'FALHOU caso 1: CRT gravado'; END IF;
  RAISE NOTICE 'ok: caso 1 — nada gravado: 2 categorias, nenhuma com classificacao, nenhum CRT respondido';
  -- 2. a categoria completa entra
  UPDATE public.product_sections SET ncm_code = '39252000', cest = '1001700', origem_mercadoria = 0, unidade_fiscal = 'UN', cst_icms = '00', cst_ipi = '50', ipi_enquadramento = '999',
         cst_pis_cofins = '01', cst_ibs_cbs_code = '000', cclass_trib = '000001' WHERE id = 'a0000000-0000-0000-0000-00000000000a';
  UPDATE public.product_sections SET cst_icms = '102' WHERE id = 'a0000000-0000-0000-0000-00000000000b';
  RAISE NOTICE 'ok: caso 2 — a categoria completa entra (e o CSOSN 102 tambem)';
  -- 3. cada forma fora do leiaute e recusada pela CHECK
  FOR i IN 1 .. array_length(recusa, 1) LOOP
    BEGIN
      EXECUTE format('UPDATE public.product_sections SET %s WHERE id = %L', recusa[i][1], 'a0000000-0000-0000-0000-00000000000b');
      RAISE EXCEPTION 'FALHOU caso 3: aceitou %', recusa[i][2];
    EXCEPTION WHEN check_violation THEN NULL;
    END;
  END LOOP;
  RAISE NOTICE 'ok: caso 3 — % formas fora do leiaute recusadas pela CHECK', array_length(recusa, 1);
  -- 4. o CRT do Simples hibrido: 1 e 2 entram; 3 e recusado
  UPDATE public.tenant_settings SET crt_do_simples_hibrido = 2 WHERE tenant_id = '14363adf-857e-48fe-9b18-1bceb7856ee9';
  BEGIN UPDATE public.tenant_settings SET crt_do_simples_hibrido = 3 WHERE tenant_id = '14363adf-857e-48fe-9b18-1bceb7856ee9'; RAISE EXCEPTION 'FALHOU caso 4: aceitou o CRT 3';
  EXCEPTION WHEN check_violation THEN NULL; END;
  RAISE NOTICE 'ok: caso 4 — o CRT do Simples hibrido aceita 1 e 2 e recusa 3';
  -- 5. o produto nao mudou (a heranca e na leitura): o NCM com pontos do produto continua como estava
  SELECT string_agg(name || ':' || coalesce(ncm_code, '-') || ':' || coalesce(section_id::text, '-'), ', ' ORDER BY name) INTO v_txt FROM public.products;
  IF v_txt IS DISTINCT FROM 'Janela ficticia:3925.20.00:a0000000-0000-0000-0000-00000000000a, Porta ficticia:-:-' THEN RAISE EXCEPTION 'FALHOU caso 5: %', v_txt; END IF;
  RAISE NOTICE 'ok: caso 5 — os produtos nao mudaram (nem o NCM com pontos que ja existia)';
  -- 6. a RLS da categoria continua ligada
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.product_sections'::regclass) THEN RAISE EXCEPTION 'FALHOU caso 6'; END IF;
  RAISE NOTICE 'ok: caso 6 — a RLS da product_sections continua ligada';
END
$casos$;
