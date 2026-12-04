-- 20261204000600_familias_sem_o_nome_da_empresa.sql
--
-- O NOME DA FAMILIA SEM O NOME DA EMPRESA (dono do produto, 04/12/2026): "dentro de componentes, nos temos as familias, que deve comecar por
-- PVC Wolf, Aluminio VEZA, que sao o nome das familias". O catalogo de familias e GLOBAL (sem tenant) e os rotulos foram gravados com o prefixo
-- "De Paula - ". Medido em 04/12/2026 (so leitura): 4 familias, todas com o prefixo, na ordem PVC (1), ALUMINIO (2), PORTA_INTERNA_MJ (3),
-- PORTA_INTERNA_NV (4).
--
-- O QUE FAZ: tira o prefixo "De Paula - " do ROTULO das familias que o tem. A CHAVE nao muda (nenhuma FK e tocada) e a ordem nao muda.
-- Cada troca vai ao superadmin_alteracao_log (antes e depois, tenant nulo: o catalogo e global). Reaplicar nao muda nem loga nada.
-- Nenhum DROP, TRUNCATE ou DELETE.
--
-- GUARDA (aborta): o catalogo nao existe; o rotulo sem o prefixo ja e o de OUTRA familia (sem olhar a caixa).
-- VERIFICACAO (aborta): nenhuma familia com o prefixo; as chaves e a ordem iguais as de antes.

BEGIN;

DO $guarda$
DECLARE v_colide text;
BEGIN
  IF to_regclass('public.orcamentista_familia_catalogo') IS NULL OR to_regclass('public.superadmin_alteracao_log') IS NULL THEN
    RAISE EXCEPTION 'guarda: o catalogo de familias ou o log nao existe no banco % (usuario %). Nada foi alterado.', current_database(), current_user;
  END IF;
  SELECT string_agg(a.chave || ' -> ' || substr(a.rotulo, 12), ', ') INTO v_colide
    FROM public.orcamentista_familia_catalogo a
    JOIN public.orcamentista_familia_catalogo b ON b.chave <> a.chave AND lower(b.rotulo) = lower(substr(a.rotulo, 12))
   WHERE a.rotulo LIKE 'De Paula - %';
  IF v_colide IS NOT NULL THEN
    RAISE EXCEPTION 'guarda: o nome sem o prefixo ja e de outra familia: %. Nada foi alterado.', v_colide;
  END IF;
END
$guarda$;

DO $troca$
BEGIN
  -- a foto de antes (chaves e ordem) fica num parametro da transacao, para a verificacao comparar
  PERFORM set_config('migracao_000600.antes', (SELECT jsonb_agg(jsonb_build_array(chave, ordem) ORDER BY chave) FROM public.orcamentista_familia_catalogo)::text, true);

  WITH trocadas AS (
    UPDATE public.orcamentista_familia_catalogo f
       SET rotulo = substr(f.rotulo, 12)
      FROM (SELECT chave, rotulo AS antes FROM public.orcamentista_familia_catalogo WHERE rotulo LIKE 'De Paula - %' FOR UPDATE) a
     WHERE f.chave = a.chave
    RETURNING f.chave, a.antes, f.rotulo AS depois
  )
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  SELECT NULL, 'orcamentista_familia_catalogo', t.chave, jsonb_build_object('rotulo', t.antes),
         jsonb_build_object('rotulo', t.depois, 'origem', '20261204000600: sem o nome da empresa'), NULL
    FROM trocadas t;
END
$troca$;

DO $verifica$
DECLARE v_depois jsonb; n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_familia_catalogo WHERE rotulo LIKE 'De Paula - %';
  IF n > 0 THEN RAISE EXCEPTION 'verificacao 1: % familia(s) ainda com o prefixo.', n; END IF;
  SELECT jsonb_agg(jsonb_build_array(chave, ordem) ORDER BY chave) INTO v_depois FROM public.orcamentista_familia_catalogo;
  IF current_setting('migracao_000600.antes')::jsonb IS DISTINCT FROM v_depois THEN RAISE EXCEPTION 'verificacao 2: as chaves ou a ordem das familias mudaram.'; END IF;
  RAISE NOTICE 'familias: %', (SELECT string_agg(rotulo, ' | ' ORDER BY ordem) FROM public.orcamentista_familia_catalogo);
END
$verifica$;

NOTIFY pgrst, 'reload schema';

COMMIT;
