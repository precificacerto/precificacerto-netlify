#!/usr/bin/env python3
"""Mutações do CÓDIGO novo da nota que não move o estoque (dono do produto, 31/12/2026): cada troca tem de derrubar uma das suítes do seu
grupo. Restaura o arquivo depois de cada uma; antes de rodar qualquer suíte, todas as trocas são conferidas (`trecho_unico.py`: o trecho que não
aparece exatamente uma vez aborta com código 3, mutacao-que-nao-se-aplica.md). Roda SOZINHO e numa worktree própria
(mutacao-na-arvore-de-trabalho.md). Uso: python3 mutacoes-do-codigo.py [R1 ...].
"""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(R / 'scripts/harness'))
from trecho_unico import exigir_trecho_unico  # noqa: E402
T = 'src/utils/__tests__/'
RT = [T+'sped-rotas.test.ts']; TL = [T+'sped-tela.test.tsx']
RO = 'src/pages/api/sped/saidas-no-estoque.ts'; C = 'src/utils/sped/nota-de-saida-e-estoque.ts'; TE = 'src/page-parts/fiscal/sped.component.tsx'
SP = 'src/lib/sped/sped-servidor.ts'
M = [
 ('R1 a rota responde 200', RO, RT, "    return res.status(410).json(", "    return res.status(200).json("),
 ('R2 a rota sem a frase nomeada', RO, RT, "{ error: `Recusado: ${NOTA_DE_SAIDA_NAO_MOVE_O_ESTOQUE}. O estoque", "{ error: `Recusado. O estoque"),
 ('R3 a rota sem a sessao', RO, RT, "    if (!caller) return\n", ""),
 ('C1 a frase sem acento', C, RT, "'a nota de saída não move o estoque (decisão do dono, 31/12/2026)'", "'a nota de saida nao move o estoque (decisao do dono, 31/12/2026)'"),
 ('C2 a ajuda com outro texto', C, TL, "'As notas de saída servem à apuração; o estoque só baixa na finalização da produção em Pedidos.'", "'As saídas não mexem no estoque.'"),
 ('T1 a tela sem a ajuda', TE, TL, "data-saidas-e-estoque=\"\">{AJUDA_DAS_SAIDAS_NO_ESTOQUE}</p>", "data-saidas-e-estoque=\"\"></p>"),
 ('S1 o fechamento conta um fato a mais (como a saida)', SP, RT, "p_movimentos: Number(contagem.count ?? 0)", "p_movimentos: Number(contagem.count ?? 0) + 1"),
]
SO = sys.argv[1:]
escolhidas = [m for m in M if not SO or m[0].split(' ')[0] in SO]
exigir_trecho_unico([(nome, [(arq, (R/arq).read_text(), de, para)]) for nome, arq, testes, de, para in M])
vivas = []
for nome, arq, testes, de, para in escolhidas:
    p = R/arq; orig = p.read_text()
    p.write_text(orig.replace(de, para))
    try:
        r = subprocess.run(['npx', 'jest', '--silent', *testes], cwd=R, capture_output=True, text=True, timeout=600).returncode
    finally:
        p.write_text(orig)
    print(f"{nome}: {'MORTA' if r else 'SOBREVIVEU'}", flush=True)
    if not r: vivas.append(nome)
print(f'{len(escolhidas) - len(vivas)} de {len(escolhidas)} mortas. SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
