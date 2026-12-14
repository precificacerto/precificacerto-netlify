-- 20261214000400 -- dono do produto, 14/12/2026: "corrige o rotulo grafite".
--
-- GRAVA DADO DE CONTA (a De Paula, tenant 20e08592-f957-4e72-b7eb-251387e34eb9): na lista de cores do PERFIL do Aluminio VEZA
-- (e02d74ab-ec65-4ad3-a06b-957dff7b36d2), "GRAFITE PEROLIZADO" passa a "GRAFITE PEROLIZADO CINZA", o nome da aba da tabela de perfis da VEZA. Sem
-- isso a cor nao casa com a tabela e todo perfil em grafite cai em falta. A ordem da lista fica; nada mais muda. Com log (antes e depois).
BEGIN;

DO $guarda$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_mp_categoria WHERE id = 'e02d74ab-ec65-4ad3-a06b-957dff7b36d2' AND tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
                 AND categoria_chave = 'PERFIL' AND config->'cores' ? 'GRAFITE PEROLIZADO' AND NOT (config->'cores' ? 'GRAFITE PEROLIZADO CINZA')) THEN
    RAISE EXCEPTION 'guarda: a lista de cores do Aluminio nao e a medida (GRAFITE PEROLIZADO, sem o CINZA). Nada foi gravado.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_tabela_item i JOIN public.orcamentista_tabela t ON t.id = i.tabela_id
                 WHERE t.categoria_chave = 'PERFIL' AND t.familia = 'ALUMINIO' AND t.vigente AND i.cor = 'GRAFITE PEROLIZADO CINZA') THEN
    RAISE EXCEPTION 'guarda: a tabela de perfis da VEZA nao tem a aba GRAFITE PEROLIZADO CINZA. Nada foi gravado.'; END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid; v_antes jsonb;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
  SELECT to_jsonb(c) INTO v_antes FROM public.orcamentista_mp_categoria c WHERE c.id = 'e02d74ab-ec65-4ad3-a06b-957dff7b36d2' FOR UPDATE;
  UPDATE public.orcamentista_mp_categoria
     SET config = jsonb_set(config, '{cores}', (SELECT jsonb_agg(CASE WHEN e = 'GRAFITE PEROLIZADO' THEN 'GRAFITE PEROLIZADO CINZA' ELSE e END ORDER BY n)
                                                 FROM jsonb_array_elements_text(config->'cores') WITH ORDINALITY AS x(e, n))),
         atualizado_por = v_por
   WHERE id = 'e02d74ab-ec65-4ad3-a06b-957dff7b36d2';
  INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
  SELECT '20e08592-f957-4e72-b7eb-251387e34eb9', 'orcamentista_mp_categoria', c.id::text, jsonb_build_object('orcamentista_mp_categoria', v_antes),
         jsonb_build_object('orcamentista_mp_categoria', to_jsonb(c), 'origem', '20261214000400'), v_por FROM public.orcamentista_mp_categoria c WHERE c.id = 'e02d74ab-ec65-4ad3-a06b-957dff7b36d2';
END
$carga$;

DO $verifica$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_mp_categoria WHERE id = 'e02d74ab-ec65-4ad3-a06b-957dff7b36d2'
                 AND config->'cores' ? 'GRAFITE PEROLIZADO CINZA' AND NOT (config->'cores' ? 'GRAFITE PEROLIZADO') AND jsonb_array_length(config->'cores') = 11
                 AND config->>'cor_predominante' = 'BRANCO') THEN
    RAISE EXCEPTION 'verifica: a lista de cores do Aluminio'; END IF;
END
$verifica$;

COMMIT;
