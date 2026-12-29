#!/usr/bin/env python3
"""Mutações da MIGRAÇÃO 20261229000100: cada troca, aplicada a uma cópia do .sql, tem de derrubar o harness (run.sh sai diferente de 0). O
trecho que não aparece exatamente uma vez aborta com código 3 (mutacao-que-nao-se-aplica.md). Roda sozinho, numa worktree própria. O
resultado está no PR. Uso: python3 mutacoes.py [Q1 Q2 ...].
"""
import subprocess, sys, pathlib, tempfile
S = pathlib.Path(__file__).resolve().parent
R = S.parents[2]
MIG = R/'supabase/migrations/20261229000100_fechamento_do_mes_e_sped.sql'
M = [
 ('Q1 o gatilho so no mes exato', "AND competencia >= date_trunc('month', NEW.data)::date;", "AND competencia = date_trunc('month', NEW.data)::date;"),
 ('Q2 o gatilho desligado', "  IF v_comp IS NOT NULL THEN\n    RAISE EXCEPTION 'mes fechado:", "  IF false THEN\n    RAISE EXCEPTION 'mes fechado:"),
 ('Q3 o mes reaberto continua travando', "WHERE tenant_id = NEW.tenant_id AND reaberto_em IS NULL AND competencia", "WHERE tenant_id = NEW.tenant_id AND competencia"),
 ('Q4 a contagem nao e conferida', "  IF v_contagem <> p_movimentos THEN", "  IF false THEN"),
 ('Q5 a quantidade nao e conferida', "  IF v_diverge IS NOT NULL THEN", "  IF false THEN"),
 ('Q6 o item ausente passa', " OR (b.item_id IS NOT NULL AND e.item_id IS NULL);", ";"),
 ('Q7 o mes corrente fecha', "  IF v_fim >= v_hoje THEN", "  IF false THEN"),
 ('Q8 o usuario comum reabre', "role IN ('admin', 'super_admin')", "role IN ('admin', 'super_admin', 'user')"),
 ('Q9 o admin de outra empresa reabre', "((tenant_id = p_tenant AND role IN ('admin', 'super_admin')) OR is_super_admin IS TRUE)", "(role IN ('admin', 'super_admin') OR is_super_admin IS TRUE)"),
 ('Q10 reabre o mes do meio', "  IF v_ultimo > p_competencia THEN", "  IF false THEN"),
 ('Q11 reabre sem motivo', "  IF p_motivo IS NULL OR char_length(btrim(p_motivo)) < 5 THEN", "  IF false THEN"),
 ('Q12 o UPDATE em todas as colunas', "  GRANT UPDATE (reaberto_em, reaberto_por, reaberto_motivo) ON public.estoque_fechamento TO service_role;", "  GRANT UPDATE ON public.estoque_fechamento TO service_role;"),
 ('Q13 o saldo sem a FK composta', "  CONSTRAINT estoque_fechamento_saldo_item FOREIGN KEY (item_id, tenant_id) REFERENCES public.estoque_item(id, tenant_id)\n", "  CONSTRAINT estoque_fechamento_saldo_item FOREIGN KEY (item_id) REFERENCES public.estoque_item(id)\n"),
 ('Q14 o historico editavel', "    IF v_t IN ('estoque_item_fiscal', 'sped_configuracao') THEN", "    IF v_t IN ('estoque_item_fiscal', 'sped_configuracao', 'sped_geracao', 'estoque_fechamento_saldo') THEN"),
]
orig = MIG.read_text()
SO = sys.argv[1:]
escolhidas = [m for m in M if not SO or m[0].split(' ')[0] in SO]
for nome, de, para in escolhidas:
    n = orig.count(de)
    if n != 1: print(f'{nome}: TRECHO APARECE {n} VEZES — ABORTA'); sys.exit(3)
vivas = []
for nome, de, para in escolhidas:
    with tempfile.NamedTemporaryFile('w', suffix='.sql', delete=False) as f:
        f.write(orig.replace(de, para)); caminho = f.name
    r = subprocess.run(['bash', str(S/'run.sh'), caminho], capture_output=True, text=True).returncode
    pathlib.Path(caminho).unlink()
    print(f"{nome}: {'MORTA' if r else 'SOBREVIVEU'}", flush=True)
    if not r: vivas.append(nome)
print(f'{len(escolhidas) - len(vivas)} de {len(escolhidas)} mortas. SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
