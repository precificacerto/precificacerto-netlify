#!/usr/bin/env python3
"""Mutações da MIGRAÇÃO 20261229000001 (os juros por atraso): cada troca, aplicada a uma cópia do arquivo, tem de derrubar o harness (run.sh sai
diferente de 0). O trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar (mutacao-que-nao-se-aplica.md). O arquivo do
repositório não é tocado: a cópia mutada vai num diretório temporário próprio. Uso: python3 mutacoes.py [J1 J2 ...]."""
import subprocess, sys, pathlib, tempfile
R = pathlib.Path(__file__).resolve().parents[3]
MIG = R/'supabase/migrations/20261229000001_juros_por_atraso.sql'
RUN = pathlib.Path(__file__).resolve().parent/'run.sh'
M = [
 ('J1 os juros entram no valor da parcela', "amount = coalesce(p_valor, amount), due_date", "amount = coalesce(p_valor, amount) + p_juros, due_date"),
 ('J2 o vencimento recebe a data do pagamento', "due_date = coalesce(p_vencimento, due_date)\n", "due_date = coalesce(p_vencimento, p_pago_em)\n"),
 ('J3 os juros em outra categoria', "'DESPESA_FINANCEIRA', 'Juros', 'ONCE', true, p_por", "'DESPESA_FINANCEIRA', 'Juros e multas', 'ONCE', true, p_por"),
 ('J4 os juros em outro grupo', "'DESPESA_FINANCEIRA', 'Juros', 'ONCE', true, p_por", "'DESPESA_VARIAVEL', 'Juros', 'ONCE', true, p_por"),
 ('J5 os juros em aberto', "p_juros, 'Juros por atraso · ' || coalesce(nullif(btrim(v_conta.description), ''), 'conta sem descricao'), p_pago_em, p_pago_em,",
  "p_juros, 'Juros por atraso · ' || coalesce(nullif(btrim(v_conta.description), ''), 'conta sem descricao'), p_pago_em, NULL,"),
 ('J6 os juros sem a forma', "          p_forma::payment_method, 'JUROS_POR_ATRASO', p_conta", "          NULL, 'JUROS_POR_ATRASO', p_conta"),
 ('J7 os juros sem a descricao da origem', "'Juros por atraso · ' || coalesce(nullif(btrim(v_conta.description), ''), 'conta sem descricao')", "'Juros por atraso'"),
 ('J8 os juros sem o bloco antigo zerado', "true, p_por, 0, 0, 0, 0, 0, 0)", "true, p_por, NULL, NULL, NULL, NULL, NULL, NULL)"),
 ('J9 juros vazio passa', "  IF p_juros IS NULL OR p_juros <= 0 OR", "  IF false OR p_juros <= 0 OR"),
 ('J10 meio centavo passa', "p_juros <= 0 OR round(p_juros, 2) <> p_juros THEN", "p_juros <= 0 THEN"),
 ('J11 a conta de outra empresa', "    FROM cash_entries WHERE id = p_conta AND tenant_id = p_tenant FOR UPDATE;", "    FROM cash_entries WHERE id = p_conta FOR UPDATE;"),
 ('J12 a receita recebe juros', "  IF v_conta.type <> 'EXPENSE' THEN", "  IF false THEN"),
 ('J13 a conta estornada recebe juros', "  IF v_conta.is_active IS FALSE OR v_conta.reversed_at IS NOT NULL THEN", "  IF v_conta.is_active IS FALSE THEN"),
 ('J14 os juros recebem juros', "  IF v_conta.origin_type IN ('JUROS_POR_ATRASO', 'ESTORNO') THEN", "  IF v_conta.origin_type IN ('ESTORNO') THEN"),
 ('J15 juros duas vezes sem a recusa nomeada', "  IF FOUND THEN\n    RAISE EXCEPTION 'juros por atraso: a conta % ja tem juros", "  IF false THEN\n    RAISE EXCEPTION 'juros por atraso: a conta % ja tem juros"),
 ('J16 cancelar nao inativa os juros', "  IF TG_OP = 'DELETE' OR (OLD.paid_date IS NOT NULL AND NEW.paid_date IS NULL) OR", "  IF TG_OP = 'DELETE' OR"),
 ('J17 inativar nao inativa os juros', "OR (NEW.is_active IS FALSE AND OLD.is_active IS NOT FALSE) THEN", "THEN"),
 ('J18 o estorno nao estorna os juros', "  ELSIF NEW.reversed_at IS NOT NULL AND OLD.reversed_at IS NULL THEN", "  ELSIF false THEN"),
 ('J19 o estorno sem o ponteiro', "UPDATE cash_entries SET reversed_at = NEW.reversed_at, reversal_entry_id = v_espelho WHERE id = v_j.id;", "UPDATE cash_entries SET reversed_at = NEW.reversed_at WHERE id = v_j.id;"),
 ('J20 o espelho como despesa', "VALUES (v_j.tenant_id, 'INCOME', v_j.amount", "VALUES (v_j.tenant_id, 'EXPENSE', v_j.amount"),
 ('J21 cancelar inativa juros ja estornados', "AND origin_id = OLD.id AND is_active IS NOT FALSE AND reversed_at IS NULL;", "AND origin_id = OLD.id AND is_active IS NOT FALSE;"),
 ('J22 sem o gatilho da exclusao', "    CREATE TRIGGER juros_acompanham_a_exclusao BEFORE DELETE", "    CREATE TRIGGER juros_acompanham_a_exclusao AFTER INSERT"),
 ('J23 a funcao aberta a authenticated', "numeric, date, numeric) FROM PUBLIC, anon, authenticated;", "numeric, date, numeric) FROM anon;"),
 ('J24 o gatilho executavel pelo service_role', "REVOKE ALL ON FUNCTION public.juros_acompanham_a_conta() FROM PUBLIC, anon, authenticated, service_role;", "REVOKE ALL ON FUNCTION public.juros_acompanham_a_conta() FROM PUBLIC, anon, authenticated;"),
 ('J25 o indice nao e unico', "CREATE UNIQUE INDEX IF NOT EXISTS cash_entries_um_juros_por_conta", "CREATE INDEX IF NOT EXISTS cash_entries_um_juros_por_conta"),
 ('J26 a guarda nao confere o livro', "  IF to_regprocedure('public.credito_acompanha_a_baixa()') IS NULL OR to_regclass('public.credito_lancamento') IS NULL THEN", "  IF false THEN"),
 ('J27 a guarda aceita juros de antes', "  IF EXISTS (SELECT 1 FROM public.cash_entries WHERE origin_type = 'JUROS_POR_ATRASO') THEN\n    RAISE EXCEPTION 'guarda", "  IF false THEN\n    RAISE EXCEPTION 'guarda"),
 ('J28 o valor da tela ignorado', "amount = coalesce(p_valor, amount)", "amount = amount"),
]
SO = sys.argv[1:]
lista = [m for m in M if not SO or m[0].split(' ')[0] in SO]
texto = MIG.read_text()
for nome, de, para in lista:
    n = texto.count(de)
    if n != 1: print(f'{nome}: TRECHO APARECE {n} VEZES — ABORTA'); sys.exit(3)
vivas = []
with tempfile.TemporaryDirectory(prefix='mutacoes-juros-por-atraso-') as d:
    for nome, de, para in lista:
        alvo = pathlib.Path(d)/'mutada.sql'
        alvo.write_text(texto.replace(de, para))
        r = subprocess.run(['bash', str(RUN), str(alvo)], capture_output=True, text=True)
        na_verificacao = r.returncode == 2 and 'verificacao' in r.stdout
        estado = 'MORTA' if r.returncode == 1 else 'MORTA NA VERIFICACAO' if na_verificacao else 'QUEBROU A BASE' if r.returncode else 'SOBREVIVEU'
        print(f"{nome}: {estado}", flush=True)
        if r.returncode == 2 and not na_verificacao: vivas.append(nome + ' (base)')
        if not r.returncode: vivas.append(nome)
print('SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
