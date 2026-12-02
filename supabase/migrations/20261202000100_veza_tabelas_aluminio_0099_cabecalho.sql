-- 20261202000100_veza_tabelas_aluminio_0099_cabecalho - cria as 4 tabelas de preco ALUMINIO da VEZA (PERFIL, INSTALACAO, ACESSORIOS_VEDACAO, FERRAGENS), AINDA NAO VIGENTES (pedido 0099, parte 2).
-- Uma tabela = uma categoria (tabela-de-preco-por-categoria). Os itens entram nas migracoes 000101 a 000107; a 000110 confere as contagens e SO ENTAO torna as tabelas vigentes.
-- arquivo_path/arquivo_nome sao o REGISTRO da planilha de origem (rev4 e NF rev1 de 01/12/2026): a migracao nao sobe arquivo ao Storage.
-- SO INSERT; reaplicar e seguro (ON CONFLICT DO NOTHING).
BEGIN;

DO $guarda$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_fornecedor WHERE id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20') THEN
    RAISE EXCEPTION 'guarda: o fornecedor VEZA (f78703a6-cb62-4bfe-b85f-401b3255ef20) nao existe. Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_familia_catalogo WHERE chave = 'ALUMINIO') THEN RAISE EXCEPTION 'guarda: familia ALUMINIO nao existe. Nada foi gravado.'; END IF;
END
$guarda$;

INSERT INTO public.orcamentista_tabela (id, fornecedor_id, familia, categoria_chave, arquivo_path, arquivo_nome, vigencia, vigente)
SELECT t.id::uuid, 'f78703a6-cb62-4bfe-b85f-401b3255ef20', 'ALUMINIO', t.cat, t.path, t.nome, '01/12/2026', false
  FROM (VALUES
      ('769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', 'PERFIL', 'f78703a6-cb62-4bfe-b85f-401b3255ef20/arquivo/8d8768b9-64b2-53a5-b9b1-32c992b44c1f-VEZA_Aluminio_PERFIL_por_cor_rev4_01-12-2026.xlsx', 'VEZA_Aluminio_PERFIL_por_cor_rev4_01-12-2026.xlsx'),
      ('2ea401c4-bc9b-5611-bbfe-43766fff7cfc', 'INSTALACAO', 'f78703a6-cb62-4bfe-b85f-401b3255ef20/arquivo/1e6961b5-9e92-5827-a5d9-fb63834a9bff-VEZA_Aluminio_INSTALACAO_por_cor_rev4_01-12-2026.xlsx', 'VEZA_Aluminio_INSTALACAO_por_cor_rev4_01-12-2026.xlsx'),
      ('5e101057-ed8b-53c4-92f2-9ce98d6f4036', 'ACESSORIOS_VEDACAO', 'f78703a6-cb62-4bfe-b85f-401b3255ef20/arquivo/ef433dee-c3c8-56e1-b488-af3851049189-VEZA_Aluminio_ACESSORIOS_VEDACAO_pecas_1m_rev4_e_NF_rev1_01-12-2026.xlsx', 'VEZA_Aluminio_ACESSORIOS_VEDACAO_pecas_1m_rev4_e_NF_rev1_01-12-2026.xlsx'),
      ('06af42e7-9f3d-509b-95bf-6ce5893f3c9b', 'FERRAGENS', 'f78703a6-cb62-4bfe-b85f-401b3255ef20/arquivo/849bb13b-ec4b-58c3-9141-0911e00e9677-VEZA_Aluminio_FERRAGENS_ACESSORIOS_NF_rev1_01-12-2026.xlsx', 'VEZA_Aluminio_FERRAGENS_ACESSORIOS_NF_rev1_01-12-2026.xlsx')
  ) AS t(id, cat, path, nome)
ON CONFLICT (id) DO NOTHING;

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_tabela WHERE fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' AND familia = 'ALUMINIO' AND categoria_chave IN ('PERFIL','INSTALACAO','ACESSORIOS_VEDACAO','FERRAGENS');
  IF n <> 4 THEN RAISE EXCEPTION 'verificacao: % tabelas VEZA ALUMINIO, esperadas 4.', n; END IF;
END
$verifica$;

COMMIT;
