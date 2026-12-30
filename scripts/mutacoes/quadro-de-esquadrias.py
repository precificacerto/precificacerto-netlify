import subprocess, sys, os
# MUTACOES do quadro de esquadrias (dono do produto, 30/12/2026): a familia dita na linha da ficha, a bandeira fixa, um modulo natural, a medida
# entre linhas do organograma, o par PC200/PC200CT, a frase do SEM_NATURAL e a duvida que sobra assumida ("Remova o bloqueio").
# Roda SOZINHO numa worktree propria (nada le a arvore enquanto roda). SO=<trecho> roda so as mutacoes cujo texto contem o trecho.
# O trecho que nao aparece UMA vez aborta (codigo 3) antes de rodar suite.
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/'
U = 'src/utils/__tests__/'
T = [U + 'tipologia-padrao-quadro-de-esquadrias.test.ts', U + 'atendimentos-ia-levantamento-por-nome.test.ts']
L = 'src/lib/atendimentos-ia/'
TP, CI = L + 'tipologia-padrao.ts', L + 'conversa-da-ia.ts'
M = [
 # a familia dita
 (TP, "    return das(CATEGORIA_DITA) ?? das(MATERIAL_DITO)", "    return das(MATERIAL_DITO)"),
 (TP, "    const t = semAcento(texto).replace(/\\btrilhos?\\s+(?:de\\s+)?(?:alumini\\w*|pvc)\\b/g, ' ')", "    const t = semAcento(texto)"),
 (TP, "        return ditas.length === 1 ? ditas[0] : null", "        return ditas.length >= 1 ? ditas[0] : null"),
 (TP, ".filter((s) => s.size > 0)\n", "\n"),
 (TP, "        doCaminho = doCaminho.filter((c) => daFamiliaDita.has(c.familia))\n", ""),
 (TP, "        familia = familiaNaFrase(candidatos.filter((c) => daFamiliaDita.has(c.familia)))", "        familia = familiaNaFrase(candidatos)"),
 # a bandeira e os modulos
 (TP, "        if (!embaixo) bandeiraDoFixo = true\n", ""),
 (TP, "        if (conferem.length > 0) doTipo = conferem\n", ""),
 (TP, "return b === null || b === bandeiraDita })", "return b === bandeiraDita })"),
 (TP, "    if (/\\bbandeiras?\\s+(?:de\\s+)?maxim/.test(t)) return 'maxim-ar'\n", ""),
 (TP, "        exatas = exatas.filter(({ c }) => modulosHorizontaisDaDescricao(c.descricao) !== 'variavel')\n", ""),
 (TP, "    if (/\"n\"\\s+modulos?\\b(?!\\s+vertica)/.test(t)) return 'variavel'\n", ""),
 # a medida, o codigo repetido, a travessa, o vidro
 (TP, "    if (restantes.length > 1 && new Set(restantes.map(({ c }) => c.tipologia)).size === 1) return", "    if (false) return"),
 (TP, "        if (linhasDoOrganograma.size > 1 && comportam.length > 0 && comportam.length < restantes.length) return", "        if (false) return"),
 (TP, "        if (linhasDoOrganograma.size > 1 && comportam.length > 0", "        if (comportam.length > 0"),
 (TP, " || (!/CT$/i.test(t) && candidatas.some((x) => x.toUpperCase() === `${t.toUpperCase()}CT`)))", ")"),
 (TP, "    if ('candidatas' in decisao && semVidroNaLista && VIDRO_DITO.test(textoDoItem) && !lambriNaResposta) {", "    if ('candidatas' in decisao && VIDRO_DITO.test(textoDoItem) && !lambriNaResposta) {"),
 # a frase do SEM_NATURAL
 (TP, "        decisao = { ...decisao, candidatas: codigos, descricoes: nomesDasOpcoes(", "        if (false) decisao = { ...decisao, candidatas: codigos, descricoes: nomesDasOpcoes("),
 (TP, "Este item pode ser ${[...new Set(d.descricoes)].map(", "Este item pode ser ${[...d.descricoes].map("),
 # a duvida assumida
 (TP, "    const [principal] = [...cs].sort((a, b) => Number(!cabeNosLimites(a, item)) - Number(!cabeNosLimites(b, item))\n        || ", "    const [principal] = [...cs].sort((a, b) => "),
 (TP, " || numero(a) - numero(b) || compararNaSecao(a, b))", " || compararNaSecao(a, b))"),
 (TP, "    if (!('motivo' in d) || d.motivo !== 'SEM_NATURAL') return null", "    if (!('motivo' in d)) return null"),
 (TP, "    return m === null ? null : m[1].replace(/\\s+/g, '').toUpperCase()", "    return null"),
 (CI, "                else if (!(etapaUm && opcoesDoItem(padrao, tabela.candidatos).length > 0) && tipologiaAssumida(", "                else if (tipologiaAssumida("),
 (CI, "                    assumidas.push(fraseDaTipologiaAssumida(codigo ?? `Item ${item.ordem}`, assumida.nome))\n", ""),
 (CI, "                    item.tipologia = assumida.tipologia; rastro.tipologiasPadrao += 1;", "                    rastro.tipologiasPadrao += 1;"),
 (CI, "        if (assumidas.length) relatoDoTurno = ", "        if (false) relatoDoTurno = "),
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
