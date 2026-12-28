#!/usr/bin/env python3
"""Mutações da MIGRAÇÃO 20261228000003 (os créditos das despesas): cada troca, aplicada a uma cópia do arquivo, tem de derrubar o harness
(run.sh sai diferente de 0). O trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar (mutacao-que-nao-se-aplica.md).
O arquivo do repositório não é tocado: a cópia mutada vai num diretório temporário próprio. Uso: python3 mutacoes.py [D1 D2 ...]."""
import subprocess, sys, pathlib, tempfile
R = pathlib.Path(__file__).resolve().parents[3]
MIG = R/'supabase/migrations/20261228000003_creditos_das_despesas.sql'
RUN = pathlib.Path(__file__).resolve().parent/'run.sh'
M = [
 ('D1 o IS passa', "  IF v_creditos ? 'IS' THEN", "  IF false THEN"),
 ('D2 o documento repetido sem a recusa nomeada', "  IF v_ja IS NOT NULL THEN\n    RAISE EXCEPTION 'documento ja registrado", "  IF false THEN\n    RAISE EXCEPTION 'documento ja registrado"),
 ('D3 o numero do documento sem indice unico', "CREATE UNIQUE INDEX IF NOT EXISTS documento_fiscal_uma_por_numero", "CREATE INDEX IF NOT EXISTS documento_fiscal_uma_por_numero"),
 ('D4 o ICMS vira ano de teste', "'ENTRADA', 'APROPRIADO', v_entrada, false, v_ids[1]", "'ENTRADA', 'APROPRIADO', v_entrada, true, v_ids[1]"),
 ('D5 a fatia sem a sobra na ultima', "v_fatia := CASE WHEN v_i = v_n THEN v_valor - v_acum ELSE round(v_valor * v_valores[v_i] / v_soma, 2) END;", "v_fatia := round(v_valor * v_valores[v_i] / v_soma, 2);"),
 ('D6 a parcela paga fica a apropriar', "v_status := CASE WHEN v_pagas[v_i] IS NULL THEN 'A_APROPRIAR' ELSE 'APROPRIADO' END;", "v_status := 'A_APROPRIAR';"),
 ('D7 2026 nao e teste', "v_teste := extract(year FROM (p_doc ->> 'emitida_em')::date) = 2026;", "v_teste := false;"),
 ('D8 a serie nao e ligada inteira', "AND (id = p_conta OR (v_conta.installment_group_id IS NOT NULL AND installment_group_id = v_conta.installment_group_id))", "AND id = p_conta"),
 ('D9 a nota de compra antiga passa', "WHERE id = ANY (v_ids) AND purchase_invoice_id IS NOT NULL;", "WHERE id = ANY (v_ids) AND false;"),
 ('D10 a parcela de nota passa', "  IF v_ja IS NOT NULL THEN\n    RAISE EXCEPTION 'a conta ja e parcela", "  IF false THEN\n    RAISE EXCEPTION 'a conta ja e parcela"),
 ('D11 a conta com documento sem a recusa nomeada', "IF EXISTS (SELECT 1 FROM despesa_documento WHERE cash_entry_id = ANY (v_ids)) THEN", "IF false THEN"),
 ('D12 a nota com contas a pagar se vincula', "    IF v_fin.modo = 'CONTAS_A_PAGAR' THEN", "    IF false THEN"),
 ('D13 a nota de outro total se vincula', "    IF v_nota.valor_total IS NULL OR v_soma <> v_nota.valor_total THEN", "    IF false THEN"),
 ('D14 a NF-e do estoque vira documento novo', "WHERE n.tenant_id = p_tenant AND ((p_doc ->> 'chave') IS NOT NULL AND n.chave = p_doc ->> 'chave'", "WHERE false AND ((p_doc ->> 'chave') IS NOT NULL AND n.chave = p_doc ->> 'chave'"),
 ('D15 a conta de outra empresa', "WHERE id = p_conta AND tenant_id = p_tenant AND type = 'EXPENSE'", "WHERE id = p_conta AND type = 'EXPENSE'"),
 ('D16 a exclusao estorna em vez de passar adiante', "      IF v_outra IS NOT NULL THEN\n        UPDATE credito_lancamento SET cash_entry_id = v_outra", "      IF false THEN\n        UPDATE credito_lancamento SET cash_entry_id = v_outra"),
 ('D17 a reativacao nao devolve', "SET status = 'APROPRIADO', cash_entry_id = v_id, atualizado_em = now()", "SET cash_entry_id = v_id, atualizado_em = now()"),
 ('D18 a funcao aberta a authenticated', "REVOKE ALL ON FUNCTION public.credito_registrar_documento(uuid, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;", "REVOKE ALL ON FUNCTION public.credito_registrar_documento(uuid, uuid, uuid, jsonb) FROM anon;"),
 ('D19 o service_role altera as tabelas', "    EXECUTE format('GRANT SELECT, INSERT ON public.%I TO service_role', v_t);", "    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', v_t);"),
 ('D20 a ligacao barra a exclusao', "REFERENCES public.cash_entries(id) ON DELETE CASCADE,\n  tenant_id", "REFERENCES public.cash_entries(id),\n  tenant_id"),
 ('D21 o livro sem o indice do documento', "CREATE UNIQUE INDEX IF NOT EXISTS credito_lancamento_um_por_documento", "CREATE INDEX IF NOT EXISTS credito_lancamento_um_por_documento"),
 ('D22 a inativacao nao estorna a entrada', "v_sai := TG_OP = 'DELETE' OR NEW.is_active IS FALSE;", "v_sai := TG_OP = 'DELETE';"),
 ('D23 a nota inteira em cada parcela', "v_fatia := CASE WHEN v_i = v_n THEN v_destacado - v_acum ELSE round(v_destacado * v_valores[v_i] / v_soma, 2) END;", "v_fatia := v_destacado;"),
 ('D24 o credito maior que a conta passa', " OR v::numeric > v_soma;", ";"),
 ('D25 a nota ja vinculada se vincula de novo', "    IF EXISTS (SELECT 1 FROM despesa_documento WHERE estoque_nota_id = v_nota.id) THEN", "    IF false THEN"),
 ('D26 a liquidacao do gatilho some', "  ELSIF NEW.paid_date IS NOT NULL AND NEW.reversed_at IS NULL THEN", "  ELSIF false THEN"),
 ('D27 a nota fiscal sem numero ou sem CNPJ passa', "CHECK (tipo NOT IN ('NFE', 'NFSE', 'NF3E', 'NFCOM') OR (numero IS NOT NULL AND emitente_cnpj IS NOT NULL))", "CHECK (true OR (numero IS NOT NULL AND emitente_cnpj IS NOT NULL))"),
 ('D28 o credito do bloco fiscal antigo passa', "     AND (coalesce(valor_icms, 0) <> 0 OR", "     AND false AND (coalesce(valor_icms, 0) <> 0 OR"),
 ('D29 o livro recebe o tipo do comprovante', "v_tipo_livro := CASE WHEN v_tipo IN ('NFE', 'NFSE', 'NF3E', 'NFCOM') THEN v_tipo ELSE 'OUTRO' END;", "v_tipo_livro := v_tipo;"),
 ('D30 o numero volta a ser obrigatorio', "  numero text CONSTRAINT documento_fiscal_numero_forma", "  numero text NOT NULL CONSTRAINT documento_fiscal_numero_forma"),
 ('D31 o boleto fora da lista', "'FATURA', 'BOLETO', 'CUPOM', 'RECIBO', 'OUTRO')),", "'FATURA', 'CUPOM', 'RECIBO', 'OUTRO')),"),
 ('D32 o CNPJ volta a ser obrigatorio', "  emitente_cnpj text CONSTRAINT documento_fiscal_cnpj_forma", "  emitente_cnpj text NOT NULL CONSTRAINT documento_fiscal_cnpj_forma"),
 ('D33 o zero do bloco antigo conta como credito', "     AND (coalesce(valor_icms, 0) <> 0 OR coalesce(valor_pis, 0) <> 0 OR", "     AND (valor_icms IS NOT NULL OR coalesce(valor_pis, 0) <> 0 OR"),
]
SO = sys.argv[1:]
lista = [m for m in M if not SO or m[0].split(' ')[0] in SO]
texto = MIG.read_text()
for nome, de, para in lista:
    n = texto.count(de)
    if n != 1: print(f'{nome}: TRECHO APARECE {n} VEZES — ABORTA'); sys.exit(3)
vivas = []
with tempfile.TemporaryDirectory(prefix='mutacoes-creditos-das-despesas-') as d:
    for nome, de, para in lista:
        alvo = pathlib.Path(d)/'mutada.sql'
        alvo.write_text(texto.replace(de, para))
        r = subprocess.run(['bash', str(RUN), str(alvo)], capture_output=True, text=True)
        # 1 = um caso falhou; 2 = a migracao abortou: vale se foi a VERIFICACAO dela; outro aborto (sintaxe) nao prova nada e e listado como vivo
        na_verificacao = r.returncode == 2 and 'verificacao' in r.stdout
        estado = 'MORTA' if r.returncode == 1 else 'MORTA NA VERIFICACAO' if na_verificacao else 'QUEBROU A BASE' if r.returncode else 'SOBREVIVEU'
        print(f"{nome}: {estado}", flush=True)
        if r.returncode == 2 and not na_verificacao: vivas.append(nome + ' (base)')
        if not r.returncode: vivas.append(nome)
print('SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
