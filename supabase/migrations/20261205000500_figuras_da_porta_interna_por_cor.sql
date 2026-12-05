-- 20261205000500 — Pedido 0141 (PO, 05/12/2026): a figura da porta interna segue a cor do item (BRANCO e PRETO).
--
-- ESTA MIGRAÇÃO GRAVA NO CATÁLOGO DA PLATAFORMA (não é dado de conta): 4 linhas em orcamentista_tipologia_desenho, fonte por_variavel, grupo "Porta interna",
-- para PI-GIRO e PI-CORRER, uma por cor. A condição lê COR_BRANCO / COR_PRETO, que o código injeta a partir da cor do perfil do item (valoresDoDesenho).
-- Cor sem figura própria cai na figura "principal" que já existe (a sem condição). Só INSERT: não apaga, não troca e não toca nas 5 linhas de antes.
-- As 4 imagens foram enviadas ao Storage pelo PO, pela aba Desenhos, em 05/12/2026 (bucket atendimentos-ia, tipologias/proprio-porta-interna/).
-- ATENÇÃO: reimportar o índice de desenhos APAGA E REGRAVA esta tabela (classe tabela-que-a-importacao-apaga). Estas 4 linhas somem na reimportação a
-- menos que o CSV do índice as traga; quem reimportar deve acrescentá-las.
-- GUARDA (aborta sem gravar): os 4 objetos existem no Storage; as 5 linhas principais existem; nenhuma das 4 já existe. VERIFICA: as 4 linhas e as 5 de antes intactas.

BEGIN;

DO $guarda$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM storage.objects o
   WHERE o.bucket_id = 'atendimentos-ia'
     AND o.name IN ('tipologias/proprio-porta-interna/PI-GIRO-BRANCO.png', 'tipologias/proprio-porta-interna/PI-GIRO-PRETO.png',
                    'tipologias/proprio-porta-interna/PI-CORRER-BRANCO.png', 'tipologias/proprio-porta-interna/PI-CORRER-PRETO.png');
  IF v_n <> 4 THEN RAISE EXCEPTION 'guarda: esperava os 4 arquivos das figuras no Storage, achei %. Envie-os pela aba Desenhos antes. Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tipologia_desenho d
   WHERE d.fonte = 'principal' AND d.codigo IN ('PI-GIRO', 'PI-CORRER', 'PI-ALCAPAO-70', 'PI-PORTINHOLA-1F', 'PI-PORTINHOLA-2F');
  IF v_n <> 5 THEN RAISE EXCEPTION 'guarda: esperava as 5 linhas principais da porta interna, achei %. Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tipologia_desenho d WHERE d.fonte = 'por_variavel' AND d.codigo IN ('PI-GIRO', 'PI-CORRER');
  IF v_n <> 0 THEN RAISE EXCEPTION 'guarda: ja existem % linhas por_variavel de PI-GIRO/PI-CORRER. Nada foi gravado.', v_n; END IF;
END
$guarda$;

INSERT INTO public.orcamentista_tipologia_desenho (fonte, grupo, codigo, descricao, liberado_para_venda, condicao, caminho_no_storage) VALUES
  ('por_variavel', 'Porta interna', 'PI-GIRO',   'PORTA INTERNA DE GIRO - BRANCA',   true, '(COR_BRANCO=1)', 'tipologias/proprio-porta-interna/PI-GIRO-BRANCO.png'),
  ('por_variavel', 'Porta interna', 'PI-GIRO',   'PORTA INTERNA DE GIRO - PRETA',    true, '(COR_PRETO=1)',  'tipologias/proprio-porta-interna/PI-GIRO-PRETO.png'),
  ('por_variavel', 'Porta interna', 'PI-CORRER', 'PORTA INTERNA DE CORRER - BRANCA', true, '(COR_BRANCO=1)', 'tipologias/proprio-porta-interna/PI-CORRER-BRANCO.png'),
  ('por_variavel', 'Porta interna', 'PI-CORRER', 'PORTA INTERNA DE CORRER - PRETA',  true, '(COR_PRETO=1)',  'tipologias/proprio-porta-interna/PI-CORRER-PRETO.png');

INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
SELECT NULL, 'migracao_0141', '20261205000500', NULL,
       jsonb_build_object('linhas', 4, 'codigos', jsonb_build_array('PI-GIRO', 'PI-CORRER'), 'cores', jsonb_build_array('BRANCO', 'PRETO')),
       (SELECT u.id FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1);

DO $verifica$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tipologia_desenho d
   WHERE d.fonte = 'por_variavel' AND d.codigo IN ('PI-GIRO', 'PI-CORRER') AND d.condicao IN ('(COR_BRANCO=1)', '(COR_PRETO=1)')
     AND d.caminho_no_storage LIKE 'tipologias/proprio-porta-interna/PI-%-%.png';
  IF v_n <> 4 THEN RAISE EXCEPTION 'verifica: esperava 4 linhas por cor, achei %.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_tipologia_desenho d WHERE d.fonte = 'principal' AND d.caminho_no_storage LIKE 'tipologias/proprio-porta-interna/%';
  IF v_n <> 5 THEN RAISE EXCEPTION 'verifica: as 5 linhas principais mudaram (%).', v_n; END IF;
END
$verifica$;

COMMIT;
