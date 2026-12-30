import subprocess, sys, os
# MUTACOES da linha menor (dono do produto, 30/12/2026: "O agente comeca sempre da linha MENOR para a MAIOR, e caso seja outra linha, vai ser
# informado"; e "Assumir a 40"): a LINHA e a SERIE assumidas, a ordem do organograma (linha, depois serie), o nome com a linha, e a etapa 1 que nao pergunta a linha.
# Roda SOZINHO numa worktree propria (nada le a arvore enquanto roda). SO=<trecho> roda so as mutacoes cujo texto contem o trecho.
# O trecho que nao aparece UMA vez aborta (codigo 3) antes de rodar suite.
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/'
U = 'src/utils/__tests__/'
T = [U + 'tipologia-padrao-quadro-de-esquadrias.test.ts', U + 'atendimentos-ia-levantamento-por-nome.test.ts']
L = 'src/lib/atendimentos-ia/'
TP, CI = L + 'tipologia-padrao.ts', L + 'conversa-da-ia.ts'
M = [
 (TP, "    if (!('motivo' in d) || (d.motivo !== 'SEM_NATURAL' && d.motivo !== 'LINHA' && d.motivo !== 'SERIE')) return null", "    if (!('motivo' in d) || d.motivo !== 'SEM_NATURAL') return null"),
 (TP, "    if (!('motivo' in d) || (d.motivo !== 'SEM_NATURAL' && d.motivo !== 'LINHA' && d.motivo !== 'SERIE')) return null", "    if (!('motivo' in d) || (d.motivo !== 'SEM_NATURAL' && d.motivo !== 'LINHA')) return null"),
 (TP, "    const linha = d.motivo === 'SEM_NATURAL' ? null : linhaDaAssumida(principal)", "    const linha = d.motivo !== 'LINHA' ? null : linhaDaAssumida(principal)"),
 (TP, "(semAcento(linha).startsWith(semAcento(x).trim()) ? '' : fim))", "(semAcento(linha) === semAcento(x).trim() ? '' : fim))"),
 (TP, "        return serie && /^\\d+$/.test(serie.trim()) ? (/\\d/.test(nome) ? `${nome}, série ${serie.trim()}` : `${nome} ${serie.trim()}`) : nome", "        return nome"),
 (TP, "    return c.linha ? linhaNoNome(c.linha) : null", "    return null"),
 (CI, "padrao.motivo === 'LINHA' || padrao.motivo === 'SERIE')) || !(etapaUm", "padrao.motivo === 'LINHA')) || !(etapaUm"),
 (TP, "|| posicaoDaLinha(a.linha) - posicaoDaLinha(b.linha) || compararPelaLinhaMenor(a, b) || compararNaSecao(a, b))", "|| posicaoDaLinha(a.linha) - posicaoDaLinha(b.linha) || compararNaSecao(a, b))"),
 (TP, "    return ordemNumerica(linha(a), linha(b)) || ordemNumerica(serie(a), serie(b))", "    return ordemNumerica(linha(a), linha(b))"),
 (TP, "    return ordemNumerica(linha(a), linha(b)) || ordemNumerica(serie(a), serie(b))", "    return ordemNumerica(serie(a), serie(b)) || ordemNumerica(linha(a), linha(b))"),
 (TP, "const ordemNumerica = (x: number, y: number) => (x === y ? 0 : x < y ? -1 : 1)", "const ordemNumerica = (x: number, y: number) => (x === y ? 0 : x > y ? -1 : 1)"),
 (TP, "/^\\d+$/.test(t.trim()) ? Number(t.trim()) : Number.POSITIVE_INFINITY)", "/^\\d+$/.test(t.trim()) ? Number(t.trim()) : 0)"),
 (TP, "    if (linha === null) return { tipologia: principal.tipologia, nome }", "    if (true) return { tipologia: principal.tipologia, nome }"),
 (TP, "(semAcento(linha).startsWith(semAcento(x).trim()) ? '' : fim))", "(fim))"),
 (TP, "(linha.split('|').pop() ?? linha).trim()", "linha.trim()"),
 (CI, "                else if ((('motivo' in padrao && (padrao.motivo === 'LINHA' || padrao.motivo === 'SERIE')) || !(etapaUm", "                else if ((false || !(etapaUm"),
]
M = [x for x in M if os.environ.get('SO', '') in x[1]]
for arq, a, b in M:
    n = open(R + arq).read().count(a)
    if n != 1: print('ABORTA', arq, a[:70], n); sys.exit(3)
mortas = 0
for arq, a, b in M:
    s = open(R + arq).read()
    open(R + arq, 'w').write(s.replace(a, b))
    try:
        r = subprocess.run(['npx', 'jest', *T], cwd=R, capture_output=True, text=True)
    finally:
        open(R + arq, 'w').write(s)
    m = r.returncode != 0; mortas += m
    print(('MORTA ' if m else 'VIVA  ') + arq.split('/')[-1] + ' | ' + a[:70].replace('\n', ' ') + '  =>  ' + b[:70].replace('\n', ' '), flush=True)
print(f'{mortas}/{len(M)}')
