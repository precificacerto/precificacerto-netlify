import subprocess, sys, os
# MUTACOES da parede abaixo da janela (dono do produto, 30/12/2026: "A terceira medida representa o tamanho da parede que sera embaixo da janela"):
# a leitura da terceira medida, a gravacao no item, o arquivo do levantamento, o resumo refeito do gravado e a OBS do orcamento.
# Roda SOZINHO numa worktree propria (nada le a arvore enquanto roda). SO=<trecho> roda so as mutacoes cujo texto contem o trecho.
# O trecho que nao aparece UMA vez aborta (codigo 3) antes de rodar suite.
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')) + '/'
U = 'src/utils/__tests__/'
T = [U + 'parede-abaixo.test.ts', U + 'atendimentos-ia-levantamento-por-nome.test.ts', U + 'atendimentos-ia-arquivo-do-orcamento-servidor.test.ts']
L = 'src/lib/atendimentos-ia/'
PA, PS, CI, AL, FL, AO, AOS = (L + x for x in ['parede-abaixo.ts', 'parede-abaixo-servidor.ts', 'conversa-da-ia.ts', 'arquivo-do-levantamento.ts',
    'folha-do-levantamento.ts', 'arquivo-do-orcamento.ts', 'arquivo-do-orcamento-servidor.ts'])
M = [
 # a leitura
 (PA, "        if (l === item.largura_mm && a === item.altura_mm) return emMilimetros(m[3])", "        if (l === item.largura_mm) return emMilimetros(m[3])"),
 (PA, "        if (l === item.largura_mm && a === item.altura_mm) return emMilimetros(m[3])", "        if (l === item.largura_mm && a === item.altura_mm) return emMilimetros(m[2])"),
 (PA, "        if (numeroCru(m[1]) * 10 === item.largura_mm && numeroCru(m[2]) * 10 === item.altura_mm) {", "        if (false) {"),
 (PA, "            const mm = Math.round(numeroCru(m[3]) * 10)", "            const mm = Math.round(numeroCru(m[3]))"),
 (PA, "    if (item.largura_mm === null || item.altura_mm === null) return null\n", ""),
 (PA, "    return ditas.size === 1 ? [...ditas][0] : null", "    return ditas.size >= 1 ? [...ditas][0] : null"),
 (PA, "(?!\\s*(?:un\\w*|p[cç]\\w*|pe[cç]\\w*|fl\\w*|fo\\w*|[x×]))/gi", "/gi"),
 (PA, "(?!\\d|[.,]\\d)(?!", "(?![\\d.,])(?!"),
 (PA, "\\s*\\/\\s*(\\d+(?:[.,]\\d+)?)", "\\s*\\/?\\s*(\\d+(?:[.,]\\d+)?)"),
 # a gravacao
 (PS, "        if (colunaAusente(error)) return 'sem_migracao'\n        if (error) throw new Error(`orcamentista_levantamento_item (parede_abaixo_mm, item", "        if (error) throw new Error(`orcamentista_levantamento_item (parede_abaixo_mm, item"),
 (PS, "    if (!itens.some((i) => typeof i.parede_abaixo_mm !== 'number')) return [...itens]\n", "    return [...itens]\n"),
 (CI, "                return p !== null && p !== i.parede_abaixo_mm ? [[i.ordem, p]] : []", "                return p !== null ? [[i.ordem, 0]] : []"),
 (CI, "            const textosDaParede = [c.texto, ", "            const textosDaParede = [''," ),
 (CI, "    const itens = await comAsParedesGravadas(tenantId, levantamentoId, lidos)", "    const itens = lidos"),
 # o arquivo do levantamento e o resumo
 (AL, "    const comParede = await comAsParedesGravadas(a.tenantId, a.levantamentoId, a.itens)", "    const comParede = a.itens"),
 (AL, "            paredeAbaixo_mm: typeof i.parede_abaixo_mm === 'number' ? i.parede_abaixo_mm : null,", "            paredeAbaixo_mm: null,"),
 (AL, "+ `${typeof i.paredeAbaixo_mm === 'number' ? `; ${fraseDaParedeAbaixo(i.paredeAbaixo_mm)}` : ''}.`),", "+ '.'),"),
 (FL, "        ...(typeof i.paredeAbaixo_mm === 'number' ? [{ tipo: 'uma' as const, rotulo: ROTULO_DA_PAREDE_ABAIXO", "        ...(i.paredeAbaixo_mm !== undefined ? [{ tipo: 'uma' as const, rotulo: ROTULO_DA_PAREDE_ABAIXO"),
 (FL, "        ...(typeof i.paredeAbaixo_mm === 'number' ? [{ tipo: 'uma' as const, rotulo: ROTULO_DA_PAREDE_ABAIXO", "        ...(false ? [{ tipo: 'uma' as const, rotulo: ROTULO_DA_PAREDE_ABAIXO"),
 # a OBS do orcamento
 (AO, "textoDaObs([...(typeof i.paredeAbaixo_mm === 'number' ? [fraseDaParedeAbaixo(i.paredeAbaixo_mm)] : []), ", "textoDaObs([...(i.paredeAbaixo_mm !== undefined ? [fraseDaParedeAbaixo(Number(i.paredeAbaixo_mm))] : []), "),
 (AO, "textoDaObs([...(typeof i.paredeAbaixo_mm === 'number' ? [fraseDaParedeAbaixo(i.paredeAbaixo_mm)] : []), ", "textoDaObs([...("),
 (AOS, "        if (semMigracao(r.error)) r = await doItem('id, familia')\n", ""),
 (AOS, "paredeAbaixo_mm: paredes.get(String(l.levantamento_item_id)) ?? null,", "paredeAbaixo_mm: null,"),
 (AOS, "        let r = await doItem('id, familia, parede_abaixo_mm')", "        let r = await doItem('id, familia')"),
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
        r = subprocess.run(['npx', 'jest', *T, '-t', 'parede|terceira|peitoril|PAREDE|aparece'], cwd=R, capture_output=True, text=True)
    finally:
        open(R + arq, 'w').write(s)
    m = r.returncode != 0; mortas += m
    print(('MORTA ' if m else 'VIVA  ') + arq.split('/')[-1] + ' | ' + a[:70].replace('\n', ' ') + '  =>  ' + b[:70].replace('\n', ' '), flush=True)
print(f'{mortas}/{len(M)}')
