#!/usr/bin/env python3
"""Mutações da MIGRAÇÃO 20261231000600 (o CBS e o IBS em teste até 28/02/2027): cada troca, aplicada a uma cópia do arquivo, tem de derrubar o
harness (run.sh sai diferente de 0). O trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar (mutacao-que-nao-se-aplica.md).
O arquivo do repositório não é tocado: a cópia mutada vai num diretório temporário próprio. Uso: python3 mutacoes.py [T1 T2 ...]."""
import subprocess, sys, pathlib, tempfile, hashlib
R = pathlib.Path(__file__).resolve().parents[3]
MIG = R/'supabase/migrations/20261231000600_teste_ate_fevereiro_2027.sql'
RUN = pathlib.Path(__file__).resolve().parent/'run.sh'
A = "  SELECT data_entrada, emitida_em >= date '2026-01-01' AND emitida_em < date '2027-03-01' INTO v_data_entrada, v_teste"
N = "    v_teste := v_nota.emitida_em >= date '2026-01-01' AND v_nota.emitida_em < date '2027-03-01';"
D = "  v_teste := (p_doc ->> 'emitida_em')::date >= date '2026-01-01' AND (p_doc ->> 'emitida_em')::date < date '2027-03-01';"
M = [
 ('T1 o aceite volta a regra do ano', A, "  SELECT data_entrada, extract(year FROM emitida_em) = 2026 INTO v_data_entrada, v_teste"),
 ('T2 o aceite sem o inicio do teste', A, A.replace("emitida_em >= date '2026-01-01' AND ", "")),
 ('T3 o aceite com 01/03/2027 no teste', A, A.replace("emitida_em < date '2027-03-01'", "emitida_em <= date '2027-03-01'")),
 ('T4 o aceite termina em 28/02 exclusivo', A, A.replace("date '2027-03-01'", "date '2027-02-28'")),
 ('T5 a nota vinculada volta a regra do ano', N, "    v_teste := extract(year FROM v_nota.emitida_em) = 2026;"),
 ('T6 a nota vinculada sem o inicio', N, N.replace("v_nota.emitida_em >= date '2026-01-01' AND ", "")),
 ('T7 a nota vinculada com 01/03/2027 no teste', N, N.replace("< date '2027-03-01'", "<= date '2027-03-01'")),
 ('T8 o documento volta a regra do ano', D, "  v_teste := extract(year FROM (p_doc ->> 'emitida_em')::date) = 2026;"),
 ('T9 o documento com 01/01/2026 fora', D, D.replace(">= date '2026-01-01'", "> date '2026-01-01'")),
 ('T10 o documento com 01/03/2027 no teste', D, D.replace("< date '2027-03-01'", "<= date '2027-03-01'")),
 ('T11 a guarda nao confere o corpo', "  IF v_md5 NOT IN ('0ca6574ba701ac2741ee23e414b877c5',", "  IF v_md5 IS NULL AND v_md5 NOT IN ('0ca6574ba701ac2741ee23e414b877c5',"),
 ('T12 a guarda nao confere a nota_fiscal_xml', ", 'public.despesa_documento', 'public.nota_fiscal_xml']) t", ", 'public.despesa_documento']) t"),
 ('T13 o documento aberto a authenticated', "REVOKE ALL ON FUNCTION public.credito_registrar_documento(uuid, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;", "REVOKE ALL ON FUNCTION public.credito_registrar_documento(uuid, uuid, uuid, jsonb) FROM anon;"),
]
SO = sys.argv[1:]
texto = MIG.read_text()
faltas = [(nome, texto.count(de)) for nome, de, para in M if texto.count(de) != 1]
if faltas:
    for nome, n in faltas: print(f'{nome}: TRECHO APARECE {n} VEZES — ABORTA')
    sys.exit(3)
lista = [m for m in M if not SO or m[0].split(' ')[0] in SO]
CORPOS = {'public.estoque_registrar_nota_com_financeiro': '7cf6d68fba26f20763a0f69e5a31db25', 'public.credito_registrar_documento': 'b45aa316cb040400481ddb1997af6420'}
def com_o_md5_dos_corpos(t):
    # a mutacao no corpo muda o prosrc: o md5 conferido na guarda e na verificacao passa a ser o do corpo mutado, para que a mutacao tenha de
    # morrer pelos CASOS (e nao so pelas verificacoes 1 e 2)
    for f, md5 in CORPOS.items():
        i = t.index('CREATE OR REPLACE FUNCTION ' + f + '(')
        a = t.index('$fn$', i) + 4; b = t.index('$fn$', a)
        t = t.replace(md5, hashlib.md5(t[a:b].encode()).hexdigest())
    return t
assert all(texto.count(m) == 2 for m in CORPOS.values()) and com_o_md5_dos_corpos(texto) == texto, 'o md5 de um corpo no arquivo nao e o do corpo'
vivas = []
with tempfile.TemporaryDirectory(prefix='mutacoes-teste-ate-fevereiro-2027-') as d:
    for nome, de, para in lista:
        alvo = pathlib.Path(d)/'mutada.sql'
        alvo.write_text(com_o_md5_dos_corpos(texto.replace(de, para)))
        r = subprocess.run(['bash', str(RUN), str(alvo)], capture_output=True, text=True, env={'HARNESS_DB': 'harness_teste_ate_fev_mut', 'PATH': '/usr/bin:/bin:/usr/local/bin'})
        na_verificacao = r.returncode == 2 and 'verificacao' in r.stdout
        estado = 'MORTA' if r.returncode == 1 else 'MORTA NA VERIFICACAO' if na_verificacao else 'QUEBROU A BASE' if r.returncode else 'SOBREVIVEU'
        print(f"{nome}: {estado}", flush=True)
        if r.returncode == 2 and not na_verificacao: vivas.append(nome + ' (base)')
        if not r.returncode: vivas.append(nome)
print('SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
