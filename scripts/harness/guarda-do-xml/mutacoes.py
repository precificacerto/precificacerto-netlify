#!/usr/bin/env python3
"""Mutações da MIGRAÇÃO 20261229000002 (a guarda do XML e os destacados): cada troca, aplicada a uma cópia do arquivo, tem de derrubar o harness
(run.sh sai diferente de 0). O trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar (mutacao-que-nao-se-aplica.md). O
arquivo do repositório não é tocado: a cópia mutada vai num diretório temporário próprio. Uso: python3 mutacoes.py [X1 X2 ...]."""
import subprocess, sys, pathlib, tempfile, hashlib
R = pathlib.Path(__file__).resolve().parents[3]
MIG = R/'supabase/migrations/20261229000002_guarda_do_xml.sql'
RUN = pathlib.Path(__file__).resolve().parent/'run.sh'
M = [
 ('X1 o aceite nao guarda o arquivo', "  IF v_xml IS NOT NULL THEN\n", "  IF false THEN\n"),
 ('X2 o aceite nao confere o hash', "    IF encode(sha256(convert_to(v_xml, 'UTF8')), 'hex') IS DISTINCT FROM (p_nota ->> 'xml_sha256') THEN", "    IF false THEN"),
 ('X3 o aceite nao confere a chave', "    IF strpos(v_xml, p_nota ->> 'chave') = 0 THEN\n      RAISE EXCEPTION 'o arquivo XML nao traz a chave % da nota'", "    IF false THEN\n      RAISE EXCEPTION 'o arquivo XML nao traz a chave % da nota'"),
 ('X4 o aceite grava outra origem', "octet_length(convert_to(v_xml, 'UTF8')), 'ACEITE_DO_ESTOQUE', p_por);", "octet_length(convert_to(v_xml, 'UTF8')), 'ANEXADO', p_por);"),
 ('X5 o aceite sem o autor', "octet_length(convert_to(v_xml, 'UTF8')), 'ACEITE_DO_ESTOQUE', p_por);", "octet_length(convert_to(v_xml, 'UTF8')), 'ACEITE_DO_ESTOQUE', NULL);"),
 ('X6 o vProd nao e gravado (contas a pagar)', "            v_prod, v_icms_d, v_pis_d, v_cofins_d, v_ipi_d, p_por);", "            NULL, v_icms_d, v_pis_d, v_cofins_d, v_ipi_d, p_por);"),
 ('X7 o IPI no lugar do ICMS', "            v_prod, v_icms_d, v_pis_d, v_cofins_d, v_ipi_d, p_por);", "            v_prod, v_ipi_d, v_pis_d, v_cofins_d, v_ipi_d, p_por);"),
 ('X8 o PIS lido da chave errada', "v_pis_d numeric := (p_nota #>> '{destacados,pis}')::numeric;", "v_pis_d numeric := (p_nota #>> '{destacados,cofins}')::numeric;"),
 ('X9 os destacados sem financeiro nao sao gravados', "v_cbs, v_ibs, v_is, v_prod, v_icms_d, v_pis_d, v_cofins_d, v_ipi_d, p_por);", "v_cbs, v_ibs, v_is, NULL, NULL, NULL, NULL, NULL, p_por);"),
 ('X10 o anexar nao confere o hash', "  IF v_sha <> v_n.xml_sha256 THEN", "  IF false THEN"),
 ('X11 o anexar sobrescreve o destacado que existe', "      ipi_destacado = coalesce(ipi_destacado, (p_destacados ->> 'ipi')::numeric)", "      ipi_destacado = coalesce((p_destacados ->> 'ipi')::numeric, ipi_destacado)"),
 ('X12 o anexar nao preenche', "      produtos_destacado = coalesce(produtos_destacado, (p_destacados ->> 'produtos')::numeric),", "      produtos_destacado = produtos_destacado,"),
 ('X13 o anexar de outra empresa', "FROM estoque_nota WHERE id = p_nota AND tenant_id = p_tenant;\n  IF NOT FOUND THEN RAISE EXCEPTION 'a nota % nao e desta empresa'", "FROM estoque_nota WHERE id = p_nota;\n  IF NOT FOUND THEN RAISE EXCEPTION 'a nota % nao e desta empresa'"),
 ('X14 o anexar aceita a manual', "  IF v_n.origem <> 'XML' OR v_n.xml_sha256 IS NULL THEN", "  IF v_n.xml_sha256 IS NULL AND false THEN"),
 ('X15 o anexar duas vezes sem a recusa nomeada', "  IF EXISTS (SELECT 1 FROM nota_fiscal_xml WHERE estoque_nota_id = p_nota) THEN", "  IF false THEN"),
 ('X16 o anexar mexe no aceite', "      ipi_destacado = coalesce(ipi_destacado, (p_destacados ->> 'ipi')::numeric)\n", "      ipi_destacado = coalesce(ipi_destacado, (p_destacados ->> 'ipi')::numeric), valor_a_pagar = valor_a_pagar + 0.01\n"),
 ('X17 o documento nao guarda o arquivo', "  v_r := credito_registrar_documento(p_tenant, p_por, p_conta, p_doc);\n", "  v_r := credito_registrar_documento(p_tenant, p_por, p_conta, p_doc);\n  RETURN v_r;\n"),
 ('X18 o documento nao confere a chave', "  IF strpos(p_xml, p_doc ->> 'chave') = 0 THEN", "  IF false THEN"),
 ('X19 sem a CHECK do hash', "CONSTRAINT nota_fiscal_xml_hash_confere CHECK (sha256 = encode(sha256(convert_to(conteudo, 'UTF8')), 'hex'))", "CONSTRAINT nota_fiscal_xml_hash_confere CHECK (sha256 IS NOT NULL)"),
 ('X20 sem o limite de 1 MB', "bytes BETWEEN 1 AND 1048576)", "bytes >= 1)"),
 ('X21 o gatilho nao confere o hash da nota', "    IF v_sha IS DISTINCT FROM NEW.sha256 THEN", "    IF false THEN"),
 ('X22 o dono apaga', "  IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN RETURN OLD; END IF;", "  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;"),
 ('X23 a cascata da empresa barrada', "  IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN RETURN OLD; END IF;", "  IF false THEN RETURN OLD; END IF;"),
 ('X24 o service_role altera', "  GRANT SELECT, INSERT ON public.nota_fiscal_xml TO service_role;", "  GRANT SELECT, INSERT, UPDATE ON public.nota_fiscal_xml TO service_role;"),
 ('X25 aberta ao authenticated', "  REVOKE ALL ON public.nota_fiscal_xml FROM PUBLIC, anon, authenticated;\n", "  GRANT SELECT ON public.nota_fiscal_xml TO authenticated;\n"),
 ('X26 a politica sem o tenant', "FOR SELECT USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin());", "FOR SELECT USING (true);"),
 ('X27 sem RLS', "  ALTER TABLE public.nota_fiscal_xml ENABLE ROW LEVEL SECURITY;", "  PERFORM 1;"),
 ('X28 o anexar aberto a authenticated', "ON FUNCTION public.estoque_anexar_xml(uuid, uuid, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;", "ON FUNCTION public.estoque_anexar_xml(uuid, uuid, uuid, text, jsonb) FROM anon;"),
 ('X29 o documento aberto a authenticated', "ON FUNCTION public.credito_registrar_documento_com_xml(uuid, uuid, uuid, jsonb, text) FROM PUBLIC, anon, authenticated;", "ON FUNCTION public.credito_registrar_documento_com_xml(uuid, uuid, uuid, jsonb, text) FROM anon;"),
 ('X30 a guarda nao confere o corpo', "  IF v_md5 NOT IN (", "  IF v_md5 IS NULL AND v_md5 NOT IN ("),
 ('X31 a guarda nao confere o documento_fiscal', "'public.estoque_nota_financeiro', 'public.documento_fiscal', 'public.despesa_documento']) t", "'public.estoque_nota_financeiro']) t"),
 ('X32 o gatilho confere executavel pelo service_role', "REVOKE ALL ON FUNCTION public.nota_fiscal_xml_confere() FROM PUBLIC, anon, authenticated, service_role;", "REVOKE ALL ON FUNCTION public.nota_fiscal_xml_confere() FROM PUBLIC, anon, authenticated;"),
 ('X33 o anexar INVOKER', "RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $fn$\nDECLARE v_n record;", "RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $fn$\nDECLARE v_n record;"),
]
SO = sys.argv[1:]
texto = MIG.read_text()
faltas = [(nome, texto.count(de)) for nome, de, para in M if texto.count(de) != 1]
if faltas:
    for nome, n in faltas: print(f'{nome}: TRECHO APARECE {n} VEZES — ABORTA')
    sys.exit(3)
lista = [m for m in M if not SO or m[0].split(' ')[0] in SO]
MD5_NOVO = '94f37fe43d49ffa0a1a1c3e54021e303'
def com_o_md5_do_corpo(t):
    # a mutacao no corpo do aceite muda o prosrc: o md5 conferido na guarda e na verificacao passa a ser o do corpo mutado, para que a mutacao
    # tenha de morrer pelos CASOS (e nao so pela verificacao 9)
    i = t.index('CREATE OR REPLACE FUNCTION public.estoque_registrar_nota_com_financeiro')
    a = t.index('$fn$', i) + 4; b = t.index('$fn$', a)
    return t.replace(MD5_NOVO, hashlib.md5(t[a:b].encode()).hexdigest())
assert texto.count(MD5_NOVO) == 2 and com_o_md5_do_corpo(texto) == texto, 'o md5 do corpo no arquivo nao e o do corpo'
vivas = []
with tempfile.TemporaryDirectory(prefix='mutacoes-guarda-do-xml-') as d:
    for nome, de, para in lista:
        alvo = pathlib.Path(d)/'mutada.sql'
        alvo.write_text(com_o_md5_do_corpo(texto.replace(de, para)))
        r = subprocess.run(['bash', str(RUN), str(alvo)], capture_output=True, text=True, env={'HARNESS_DB': 'harness_guarda_do_xml_mut', 'PATH': '/usr/bin:/bin:/usr/local/bin'})
        na_verificacao = r.returncode == 2 and 'verificacao' in r.stdout
        estado = 'MORTA' if r.returncode == 1 else 'MORTA NA VERIFICACAO' if na_verificacao else 'QUEBROU A BASE' if r.returncode else 'SOBREVIVEU'
        print(f"{nome}: {estado}", flush=True)
        if r.returncode == 2 and not na_verificacao: vivas.append(nome + ' (base)')
        if not r.returncode: vivas.append(nome)
print('SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
