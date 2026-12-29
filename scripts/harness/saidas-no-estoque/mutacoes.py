#!/usr/bin/env python3
"""Mutações da MIGRAÇÃO 20261231000100 (as saídas no estoque): cada troca, aplicada a uma cópia do .sql, tem de derrubar o harness (run.sh sai
diferente de 0). Antes de rodar o harness, todas as trocas são conferidas (`trecho_unico.py`: o trecho que não aparece exatamente uma vez
aborta com código 3, mutacao-que-nao-se-aplica.md). Roda sozinho, numa worktree própria. Uso: python3 mutacoes.py [Z1 Z2 ...].
As trocas DENTRO da estoque_fechar_mes (Z8) morrem pela verificação 12 (o md5 do corpo): é o instrumento que segura o corpo; o comportamento
dele é o caso 13.
"""
import subprocess, sys, pathlib, tempfile
S = pathlib.Path(__file__).resolve().parent
R = S.parents[2]
sys.path.insert(0, str(R / 'scripts/harness'))
from trecho_unico import exigir_trecho_unico  # noqa: E402
MIG = R/'supabase/migrations/20261231000100_saidas_no_estoque.sql'
M = [
 ('Z1 o saldo nao e conferido', "    IF v_disp < v_q THEN", "    IF false THEN"),
 ('Z2 so o saldo do dia (a retroativa passa)', "coalesce((SELECT min(saldo) FROM dia WHERE data > v_data), 'Infinity'::numeric)", "'Infinity'::numeric"),
 ('Z3 o estorno fora do saldo', "      UNION ALL SELECT data, quantidade FROM estoque_saida_estorno WHERE tenant_id = p_tenant AND item_id = v_v.item_id\n", ""),
 ('Z4 a classe ESTOQUE nao confere nada', "  IF v_v.classe = 'ESTOQUE' THEN\n    SELECT descricao", "  IF false THEN\n    SELECT descricao"),
 ('Z5 o mes fechado recusa a obra', "  FOR EACH ROW WHEN (NEW.classe = 'ESTOQUE') EXECUTE FUNCTION", "  FOR EACH ROW EXECUTE FUNCTION"),
 ('Z6 a nota de outra empresa', "  IF NOT EXISTS (SELECT 1 FROM sped_nota_saida WHERE id = p_nota AND tenant_id = p_tenant) THEN", "  IF false THEN"),
 ('Z7 a nota sem a FK composta', "  CONSTRAINT estoque_saida_nota FOREIGN KEY (nota_saida_id, tenant_id) REFERENCES public.sped_nota_saida(id, tenant_id),", "  CONSTRAINT estoque_saida_nota FOREIGN KEY (nota_saida_id) REFERENCES public.sped_nota_saida(id),"),
 ('Z8 o fechamento sem as saidas', "    UNION ALL SELECT item_id, -quantidade FROM estoque_saida WHERE tenant_id = p_tenant AND classe = 'ESTOQUE' AND data <= v_fim\n", ""),
 ('Z9 o vinculo editavel inteiro', "  GRANT UPDATE (classe, item_id, alterado_por, updated_at) ON public.estoque_saida_vinculo TO service_role;", "  GRANT UPDATE ON public.estoque_saida_vinculo TO service_role;"),
 ('Z10 o estorno duas vezes', "  CONSTRAINT estoque_saida_estorno_um_por_saida UNIQUE (saida_id),\n", ""),
 ('Z11 o estorno antes da saida', "  IF p_data IS NULL OR p_data < v_s.data THEN", "  IF false THEN"),
 ('Z12 o estorno da obra', "  IF v_s.classe <> 'ESTOQUE' THEN RAISE", "  IF false THEN RAISE"),
 ('Z13 a mercadoria sem item', "  IF (p_classe = 'ESTOQUE') <> (p_item IS NOT NULL) THEN", "  IF false THEN"),
 ('Z14 a quantidade sem o fator', "    v_q := round(v_qcom * v_fator, 6);", "    v_q := v_qcom;"),
 ('Z15 sem fator passa', "    IF v_fator IS NULL OR v_fator <= 0 THEN", "    IF false THEN"),
 ('Z16 o mesmo item duas vezes', "  CONSTRAINT estoque_saida_um_por_item UNIQUE (tenant_id, nota_saida_id, n_item),\n", ""),
 ('Z17 a saida editavel', "    EXECUTE format('GRANT SELECT, INSERT ON public.%I TO service_role', v_t);", "    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', v_t);"),
]
orig = MIG.read_text()
SO = sys.argv[1:]
escolhidas = [m for m in M if not SO or m[0].split(' ')[0] in SO]
exigir_trecho_unico([(nome, [(str(MIG), orig, de, para)]) for nome, de, para in M])
vivas = []
for nome, de, para in escolhidas:
    with tempfile.NamedTemporaryFile('w', suffix='.sql', delete=False) as f:
        f.write(orig.replace(de, para)); caminho = f.name
    r = subprocess.run(['bash', str(S/'run.sh'), caminho], capture_output=True, text=True, timeout=1200).returncode
    pathlib.Path(caminho).unlink()
    print(f"{nome}: {'MORTA' if r else 'SOBREVIVEU'}", flush=True)
    if not r: vivas.append(nome)
print(f'{len(escolhidas) - len(vivas)} de {len(escolhidas)} mortas. SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
