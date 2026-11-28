import subprocess
V='src/lib/atendimentos-ia/vidro-da-tabela.ts'; C='src/lib/atendimentos-ia/conversa-da-ia.ts'
M=[(V,"todosOsCandidatos.length > 1 ? desempatarOTipoPeloFloat(todosOsCandidatos) : todosOsCandidatos","todosOsCandidatos"),
(V,"return g.length === 1 || !g.some(ehFloat) || ehFloat(i)","return true"),
(V,"return g.length === 1 || !g.some(ehFloat) || ehFloat(i)","return ehFloat(i)"),
(V,"semEspacoSobrando(normal(varianteDo(i))) === 'FLOAT' :","semEspacoSobrando(normal(varianteDo(i))) === 'TEMPERADO' :"),
(V,"!v.composto && v.tipos.includes('COMUM')","v.tipos.includes('TEMPERADO')"),
(C,"proposta_.itens.splice(i, 1); removidos.push(ordem)","removidos.push(ordem)"),
(C,"if (i < 0) { naoFeitos.push(`o item ${ordem} não existe`); continue }","if (i < 0) continue"),
(C,"const faltam = proposta_.itens.filter((i) => (i.vidro === null || i.vidro === undefined) && !ordensComVidroNaoResolvido.has(i.ordem))","const faltam = proposta_.itens"),
(C,"for (const i of faltam) i.vidro = descricao","for (const i of faltam.slice(0, 1)) i.vidro = descricao"),
(C,"if (podado === null) naoFeitos.push(`o vidro “${bruto}” não está na sua mensagem`)","if (false) naoFeitos.push('x')"),
(C,"const texto = relatoDoTurno ? `${relatoDoTurno}\\n\\n${comFala}` : comFala","const texto = comFala"),
(C,"if (propostosComVidro || vidroDeTodosDito) await lerCatalogoDoVidro()","if (propostosComVidro) await lerCatalogoDoVidro()"),
(C,"for (const [ordem, motivo] of relatoDoVidroDoItem) {\n            if (removidos.includes(ordem)) continue","for (const [ordem, motivo] of relatoDoVidroDoItem) {\n            if (true) continue"),
(C,"if (r.motivo !== 'VIDRO_NAO_TRADUZIDO') {","if (true) {")]
T=['src/utils/__tests__/vidro-do-catalogo.test.ts','src/utils/__tests__/atendimentos-ia-levantamento-por-nome.test.ts','src/utils/__tests__/atendimentos-ia-abas-colunas-derivadas.test.ts']
vivos=0
for f,a,b in M:
    src=open(f,encoding='utf-8').read()
    if src.count(a)!=1: print('NAO APLICA',src.count(a),a[:60]); vivos+=1; continue
    open(f,'w',encoding='utf-8').write(src.replace(a,b,1))
    r=subprocess.run(['npx','jest']+T,capture_output=True,text=True)
    open(f,'w',encoding='utf-8').write(src)
    out=r.stdout+r.stderr
    morto='failed' in out.split('Tests:')[-1] if 'Tests:' in out else True
    print('MORTA' if morto else 'SOBREVIVEU',a[:70]); vivos+=0 if morto else 1
print('vivos',vivos)
