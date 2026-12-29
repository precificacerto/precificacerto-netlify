#!/usr/bin/env python3
"""Mutações da MIGRAÇÃO 20261231000200 (a nota de saída não move o estoque): cada troca, aplicada a uma cópia do .sql, tem de derrubar o harness
(run.sh sai diferente de 0). Antes de rodar o harness, todas as trocas são conferidas (`trecho_unico.py`: o trecho que não aparece exatamente
uma vez aborta com código 3, mutacao-que-nao-se-aplica.md). Roda sozinho, numa worktree própria. Uso: python3 mutacoes.py [N1 N2 ...].
"""
import subprocess, sys, pathlib, tempfile
S = pathlib.Path(__file__).resolve().parent
R = S.parents[2]
sys.path.insert(0, str(R / 'scripts/harness'))
from trecho_unico import exigir_trecho_unico  # noqa: E402
MIG = R/'supabase/migrations/20261231000200_nota_de_saida_nao_move_o_estoque.sql'
M = [
 ('N1 o vinculo so recusa INSERT', "BEFORE INSERT OR UPDATE ON public.estoque_saida_vinculo", "BEFORE INSERT ON public.estoque_saida_vinculo"),
 ('N2 a guarda aceita linhas gravadas', "  IF v_linhas IS NOT NULL THEN", "  IF false THEN"),
 ('N3 a guarda aceita qualquer corpo do fechamento', "  IF v_md5 NOT IN (", "  IF false AND v_md5 NOT IN ("),
 ('N4 a recusa com outro codigo', "    USING ERRCODE = '0A000', DETAIL", "    USING ERRCODE = 'P0001', DETAIL"),
 ('N5 a funcao do gatilho aberta a anon', "REVOKE ALL ON FUNCTION public.estoque_saida_recusar_gravacao() FROM PUBLIC, anon, authenticated, service_role;", "REVOKE ALL ON FUNCTION public.estoque_saida_recusar_gravacao() FROM service_role;"),
 ('N6 o fechamento ainda conta as saidas', "  SELECT count(*) INTO v_contagem FROM estoque_movimento WHERE tenant_id = p_tenant AND data <= v_fim;",
  "  SELECT (SELECT count(*) FROM estoque_movimento WHERE tenant_id = p_tenant AND data <= v_fim) + (SELECT count(*) FROM estoque_saida WHERE tenant_id = p_tenant AND data <= v_fim) INTO v_contagem;"),
 ('N7 as funcoes da baixa seguem executaveis', "    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', v_f);\n", ""),
 ('N8 so a estoque_saida bloqueada', "CREATE OR REPLACE TRIGGER estoque_saida_estorno_bloqueada BEFORE INSERT OR UPDATE ON public.estoque_saida_estorno\n  FOR EACH ROW EXECUTE FUNCTION public.estoque_saida_recusar_gravacao();\n", ""),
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
