#!/usr/bin/env python3
"""Mutações da MIGRAÇÃO 20261228000002: cada troca, aplicada a uma cópia do arquivo, tem de derrubar o harness (run.sh sai diferente de 0).
O trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar (mutacao-que-nao-se-aplica.md). O arquivo do repositório não é
tocado: a cópia mutada vai num diretório temporário próprio. Uso: python3 mutacoes.py [G1 G2 ...]."""
import subprocess, sys, pathlib, tempfile
R = pathlib.Path(__file__).resolve().parents[3]
MIG = R/'supabase/migrations/20261228000002_contas_a_pagar_da_nota.sql'
RUN = pathlib.Path(__file__).resolve().parent/'run.sh'
M = [
 ('G1 sem condicao grava', "  IF v_modo IS NULL OR v_modo NOT IN ('CONTAS_A_PAGAR', 'SEM_FINANCEIRO') THEN", "  IF false THEN"),
 ('G2 a soma nao e conferida', "  IF v_soma <> v_total THEN", "  IF false THEN"),
 ('G3 o valor a pagar nao e o total da nota', "  IF v_valor_nota IS NULL OR v_total IS DISTINCT FROM v_valor_nota THEN", "  IF false THEN"),
 ('G4 a forma fora do caixa passa', "'CARTAO_DEBITO', 'CHEQUE', 'CHEQUE_PRE_DATADO') THEN\n      RAISE EXCEPTION 'a forma", "'CARTAO_DEBITO', 'CHEQUE', 'CHEQUE_PRE_DATADO', 'LANCAMENTOS_A_RECEBER') THEN\n      RAISE EXCEPTION 'a forma"),
 ('G5 o centavo partido passa', "OR round((x ->> 'valor')::numeric, 2) <> (x ->> 'valor')::numeric ", ""),
 ('G6 a conta sem a origem da nota', "v_p.p ->> 'descricao', 'ESTOQUE_NOTA', v_nota, 'ONCE',", "v_p.p ->> 'descricao', 'MANUAL', NULL, 'ONCE',"),
 ('G7 a parcela sem a duplicata', "nullif(v_p.p ->> 'duplicata', ''), 'CRIADA');", "NULL, 'CRIADA');"),
 ('G8 a conta a pagar vira receita', "VALUES (p_tenant, 'EXPENSE', v_valor_parcela,", "VALUES (p_tenant, 'INCOME', v_valor_parcela,"),
 ('G9 a exclusao apaga a ligacao', "REFERENCES public.cash_entries(id) ON DELETE SET NULL,\n  parcela integer", "REFERENCES public.cash_entries(id) ON DELETE CASCADE,\n  parcela integer"),
 ('G10 o service_role altera a ligacao', "    EXECUTE format('GRANT SELECT, INSERT ON public.%I TO service_role', v_t);", "    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', v_t);"),
 ('G11 a fatia sem a sobra na ultima', "IF v_p.ordem = v_n THEN v_valor := v_destacado", "IF false THEN v_valor := v_destacado"),
 ('G12 2026 nao e teste', "extract(year FROM emitida_em) = 2026 INTO", "false INTO"),
 ('G13 o ICMS fica a apropriar', "SELECT p_tenant, t.tributo, t.valor, 'ENTRADA', 'APROPRIADO', v_data_entrada,", "SELECT p_tenant, t.tributo, t.valor, 'ENTRADA', 'A_APROPRIAR', NULL::date,"),
 ('G14 a baixa nao apropria', "  ELSIF NEW.paid_date IS NOT NULL AND NEW.reversed_at IS NULL THEN", "  ELSIF false THEN"),
 ('G15 o estorno nao volta', "  ELSIF NEW.paid_date IS NOT NULL AND NEW.reversed_at IS NULL THEN", "  ELSIF NEW.paid_date IS NOT NULL THEN"),
 ('G16 a exclusao nao estorna', "    CREATE TRIGGER credito_acompanha_a_exclusao BEFORE DELETE ON public.cash_entries", "    CREATE TRIGGER credito_acompanha_a_exclusao AFTER DELETE ON public.cash_entries"),
 ('G17 o gatilho sem DEFINER', "RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path", "RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path"),
 ('G18 o livro sem o indice da liquidacao', "CREATE UNIQUE INDEX IF NOT EXISTS credito_lancamento_um_por_conta ON", "CREATE INDEX IF NOT EXISTS credito_lancamento_um_por_conta ON"),
 ('G19 CBS na entrada passa', "  CONSTRAINT credito_lancamento_cbs_ibs_na_liquidacao CHECK (tributo NOT IN ('CBS', 'IBS') OR momento = 'LIQUIDACAO'),\n", ""),
 ('G20 a funcao aberta a authenticated', "REVOKE ALL ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;", "REVOKE ALL ON FUNCTION public.estoque_registrar_nota_com_financeiro(uuid, uuid, jsonb, jsonb) FROM anon;"),
 ('G21 a vinculada vira conta nova', "    IF (v_p.p ->> 'lancamento_existente') IS NOT NULL THEN\n      -- VINCULADA", "    IF false THEN\n      -- VINCULADA"),
 ('G22 a soma pelo valor enviado da vinculada', "ELSE (SELECT c.amount FROM cash_entries c WHERE c.id = (x ->> 'lancamento_existente')::uuid AND c.tenant_id = p_tenant) END", "ELSE (x ->> 'valor')::numeric END"),
 ('G23 a ja vinculada sem a recusa nomeada', "      IF v_ja IS NOT NULL THEN", "      IF false THEN"),
 ('G24 a conta de outra empresa ou receita vinculavel', "PERFORM 1 FROM cash_entries WHERE id = v_p.id AND tenant_id = p_tenant AND type = 'EXPENSE' AND", "PERFORM 1 FROM cash_entries WHERE id = v_p.id AND"),
 ('G25 a ja paga nasce em aberto', "    IF (v_p.p ->> 'lancamento_existente') IS NULL AND (v_p.p ->> 'paga_em') IS NOT NULL THEN", "    IF false THEN"),
 ('G26 a vinculada paga fica a apropriar', "v_status := CASE WHEN v_existente.paid_date IS NOT NULL THEN 'APROPRIADO' ELSE 'A_APROPRIAR' END; v_competencia := v_existente.paid_date;", "v_status := 'A_APROPRIAR'; v_competencia := NULL;"),
 ('G27 o pagamento no futuro passa', "                   OR (x ->> 'paga_em')::date > (now() AT TIME ZONE 'America/Sao_Paulo')::date)) THEN", ")) THEN"),
 ('G28 sem o indice da conta unica', "  CONSTRAINT estoque_nota_parcela_uma_por_lancamento UNIQUE (cash_entry_id),\n", ""),
 ('G29 a vinculada altera a conta existente', "        VALUES (p_tenant, v_nota, v_lancamento, v_p.ordem::int, v_n, nullif(v_p.p ->> 'duplicata', ''), 'VINCULADA');", "        VALUES (p_tenant, v_nota, v_lancamento, v_p.ordem::int, v_n, nullif(v_p.p ->> 'duplicata', ''), 'VINCULADA');\n      UPDATE cash_entries SET description = 'NF ' || v_nota WHERE id = v_lancamento;"),
]
SO = sys.argv[1:]
lista = [m for m in M if not SO or m[0].split(' ')[0] in SO]
texto = MIG.read_text()
for nome, de, para in lista:
    n = texto.count(de)
    if n != 1: print(f'{nome}: TRECHO APARECE {n} VEZES — ABORTA'); sys.exit(3)
vivas = []
with tempfile.TemporaryDirectory(prefix='mutacoes-contas-a-pagar-') as d:
    for nome, de, para in lista:
        alvo = pathlib.Path(d)/'mutada.sql'
        alvo.write_text(texto.replace(de, para))
        r = subprocess.run(['bash', str(RUN), str(alvo)], capture_output=True, text=True)
        # 1 = um caso falhou; 2 = a migracao abortou: vale se foi a VERIFICACAO dela (o bloco $verifica$, que viaja com o arquivo);
        # outro aborto (sintaxe) nao prova nada e e listado como vivo
        na_verificacao = r.returncode == 2 and 'verificacao' in r.stdout
        estado = 'MORTA' if r.returncode == 1 else 'MORTA NA VERIFICACAO' if na_verificacao else 'QUEBROU A BASE' if r.returncode else 'SOBREVIVEU'
        print(f"{nome}: {estado}", flush=True)
        if r.returncode == 2 and not na_verificacao: vivas.append(nome + ' (base)')
        if not r.returncode: vivas.append(nome)
print('SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
