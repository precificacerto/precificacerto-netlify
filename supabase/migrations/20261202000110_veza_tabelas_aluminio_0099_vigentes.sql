-- 20261202000110_veza_tabelas_aluminio_0099_vigentes - ULTIMA parte das tabelas VEZA/ALUMINIO: confere a contagem de itens de cada tabela e SO ENTAO as torna vigentes (pedido 0099, parte 2).
-- GUARDA (aborta sem ligar nada): cada tabela com TODOS os seus itens; nenhuma outra tabela vigente do fornecedor VEZA + familia ALUMINIO + categoria (indice unico parcial).
-- So UPDATE de vigente nas 4 tabelas desta carga (por id).
BEGIN;

DO $guarda$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f';
  IF n <> 2175 THEN RAISE EXCEPTION 'guarda: % itens na PERFIL, esperados 2175; falta lote, nada foi tornado vigente.', n; END IF;
   SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '2ea401c4-bc9b-5611-bbfe-43766fff7cfc';
  IF n <> 12 THEN RAISE EXCEPTION 'guarda: % itens na INSTALACAO, esperados 12; falta lote, nada foi tornado vigente.', n; END IF;
   SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '5e101057-ed8b-53c4-92f2-9ce98d6f4036';
  IF n <> 54 THEN RAISE EXCEPTION 'guarda: % itens na ACESSORIOS_VEDACAO, esperados 54; falta lote, nada foi tornado vigente.', n; END IF;
   SELECT count(*) INTO n FROM public.orcamentista_tabela_item WHERE tabela_id = '06af42e7-9f3d-509b-95bf-6ce5893f3c9b';
  IF n <> 30 THEN RAISE EXCEPTION 'guarda: % itens na FERRAGENS, esperados 30; falta lote, nada foi tornado vigente.', n; END IF;
  SELECT count(*) INTO n FROM public.orcamentista_tabela WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' AND familia = 'ALUMINIO' AND vigente AND id NOT IN ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f','2ea401c4-bc9b-5611-bbfe-43766fff7cfc','5e101057-ed8b-53c4-92f2-9ce98d6f4036','06af42e7-9f3d-509b-95bf-6ce5893f3c9b');
  IF n <> 0 THEN RAISE EXCEPTION 'guarda: ja ha % tabela(s) vigente(s) da VEZA ALUMINIO fora desta carga. Nada foi tornado vigente.', n; END IF;
END
$guarda$;

UPDATE public.orcamentista_tabela SET vigente = true WHERE id IN ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f','2ea401c4-bc9b-5611-bbfe-43766fff7cfc','5e101057-ed8b-53c4-92f2-9ce98d6f4036','06af42e7-9f3d-509b-95bf-6ce5893f3c9b');

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_tabela t WHERE t.id = '769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f' AND t.vigente;
  IF n <> 1 THEN RAISE EXCEPTION 'verificacao: PERFIL nao ficou vigente.'; END IF;
   SELECT count(*) INTO n FROM public.orcamentista_tabela t WHERE t.id = '2ea401c4-bc9b-5611-bbfe-43766fff7cfc' AND t.vigente;
  IF n <> 1 THEN RAISE EXCEPTION 'verificacao: INSTALACAO nao ficou vigente.'; END IF;
   SELECT count(*) INTO n FROM public.orcamentista_tabela t WHERE t.id = '5e101057-ed8b-53c4-92f2-9ce98d6f4036' AND t.vigente;
  IF n <> 1 THEN RAISE EXCEPTION 'verificacao: ACESSORIOS_VEDACAO nao ficou vigente.'; END IF;
   SELECT count(*) INTO n FROM public.orcamentista_tabela t WHERE t.id = '06af42e7-9f3d-509b-95bf-6ce5893f3c9b' AND t.vigente;
  IF n <> 1 THEN RAISE EXCEPTION 'verificacao: FERRAGENS nao ficou vigente.'; END IF;
END
$verifica$;

COMMIT;
