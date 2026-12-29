#!/usr/bin/env python3
"""Mutações do CÓDIGO novo das abas do SPED (dono do produto, 31/12/2026): cada troca tem de derrubar uma das suítes do seu grupo. Restaura o
arquivo depois de cada uma; antes de rodar qualquer suíte, todas as trocas são conferidas (`trecho_unico.py`: o trecho que não aparece
exatamente uma vez aborta com código 3, mutacao-que-nao-se-aplica.md). Roda SOZINHO e numa worktree própria (mutacao-na-arvore-de-trabalho.md).
Uso: python3 mutacoes-do-codigo.py [L1 ...].
"""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(R / 'scripts/harness'))
from trecho_unico import exigir_trecho_unico  # noqa: E402
T = 'src/utils/__tests__/'
AB = [T+'sped-abas.test.tsx']; RT = [T+'sped-rotas.test.ts']; PG = [T+'sped-pagina-acesso.test.tsx']
L = 'src/utils/sped/leitura-do-arquivo.ts'; A = 'src/page-parts/fiscal/sped-abas.component.tsx'; TE = 'src/page-parts/fiscal/sped.component.tsx'
SP = 'src/lib/sped/sped-servidor.ts'; PA = 'src/pages/fiscal/sped.tsx'
M = [
 ('L1 os campos deslocados', L, AB, ".split('|').slice(1, -1)", ".split('|').slice(0, -1)"),
 ('L2 o C170 fora da nota', L, AB, "case 'C170': a.documentos[a.documentos.length - 1]?.c170.push(r); break", "case 'C170': break"),
 ('L3 o campo vazio vira zero', L, AB, "if (v === undefined || v === '') return null", "if (v === undefined) return null"),
 ('L4 o filtro troca entrada e saida', L, AB, "(op === 'entradas' ? '0' : '1')", "(op === 'entradas' ? '1' : '0')"),
 ('L5 a origem do debito pelas entradas', L, AB, "documentosDa(a, saidas ? 'saidas' : 'entradas')", "documentosDa(a, saidas ? 'entradas' : 'saidas')"),
 ('L6 a falta do K em nenhuma aba', L, AB, "b === 'H' || b === 'K' ||", "b === 'H' ||"),
 ('L7 o K235 fora da obra', L, AB, "case 'K235': a.producoes[a.producoes.length - 1]?.k235.push(r); break", "case 'K235': break"),
 ('L8 a soma em float', L, AB, "centavos += Math.round(v * 100)", "centavos += v * 100"),
 ('S1 o estado sem o arquivo', SP, RT, "arquivo: v.ok ? r.linhas : null", "arquivo: null"),
 ('T1 o rotulo sem a contagem', TE, AB, "const n = x.bloco ? faltasDoBloco(faltas, x.bloco).length", "const n = x.bloco ? 0"),
 ('T2 a tela nao le o arquivo', TE, AB, "e?.pendencias.arquivo ? lerArquivo(e.pendencias.arquivo) : null", "null"),
 ('T3 o resumo com o debito no lugar do recolher', TE, AB, "reaisDoCampo(e110?.VL_ICMS_RECOLHER)", "reaisDoCampo(e110?.VL_TOT_DEBITOS)"),
 ('A1 o H fora do mes sem a mensagem', A, AB, "    if (!dtInv) {", "    if (false) {"),
 ('A2 o E110 sempre o debito', A, AB, "{reaisDoCampo(r.campos[campo])}", "{reaisDoCampo(r.campos.VL_TOT_DEBITOS)}"),
 ('A3 a pendencia do K no bloco E', A, AB, "<PendenciasDoBloco faltas={faltasDoBloco(faltas, 'K')} semArquivo={!a} />", "<PendenciasDoBloco faltas={faltasDoBloco(faltas, 'E')} semArquivo={!a} />"),
 ('A4 o total do ICMS com a operacao', A, AB, "<b data-total=\"VL_ICMS\">{reais(somaTotal('vlIcms'))}</b>", "<b data-total=\"VL_ICMS\">{reais(somaTotal('vlOpr'))}</b>"),
 ('A5 o vazio vira zero na tela', A, AB, "return n === null ? TRACO : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) }", "return (n ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) }"),
 ('A6 o 1010 nao aparece', A, AB, "{a?.r1010 && (", "{false && ("),
 ('A7 o K200 com a quantidade da K230', A, AB, "<span data-k200={r.campos.COD_ITEM}>{quantidadeDoCampo(r.campos.QTD)}</span>", "<span data-k200={r.campos.COD_ITEM}>{quantidadeDoCampo(r.campos.IND_EST)}</span>"),
 ('A8 o H005 sem o valor', A, AB, "<b key=\"v\" data-campo=\"VL_INV\">{reaisDoCampo(h5.VL_INV)}</b>", "<b key=\"v\" data-campo=\"VL_INV\">{reaisDoCampo(h5.MOT_INV)}</b>"),
 ('P1 a pagina le sem o modulo', PA, PG, "useEffect(() => { if (podeVer) void ler() }, [ler, podeVer])", "useEffect(() => { void ler() }, [ler, podeVer])"),
 ('P2 a pagina abre sem o modulo', PA, PG, "    if (!podeVer) return", "    if (false) return"),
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
