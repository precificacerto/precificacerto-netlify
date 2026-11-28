import subprocess,sys
A='src/lib/atendimentos-ia/vidro-do-catalogo.ts'; B='src/lib/atendimentos-ia/conversa-da-ia.ts'
M=[(A,"return refs.size === 1 ? [...refs][0] : null","return refs.size >= 1 ? [...refs][0] : null"),
(A,"referencia === null || referencia.trim() === ''","false"),
(A,".trim() === t)","=== t)"),
(B,"if (typeof ordem === 'number') ordensComVidroNaoResolvido.add(ordem)","if (false) ordensComVidroNaoResolvido.add(0)"),
(B,"referenciaDaDescricao(catalogoDoVidro, i.vidro) ??","null ??"),
(B,"if (catalogoDoVidro.length === 0) return texto","if (false) return texto"),
(B,"if (aplicada.itens.some((i) => typeof i.vidro === 'string' && i.vidro.trim() !== '')) await lerCatalogoDoVidro()","/*x*/"),
(B,"motivosDoVidroNaoResolvido.length > 0 ? fraseDoVidroQueNaoResolveu(motivosDoVidroNaoResolvido) : fraseDosItensSemNada(lidosComCampos)","fraseDosItensSemNada(lidosComCampos)"),
(B,"if (propostosComVidro) await lerCatalogoDoVidro()","/*x*/")]
vivos=0
for f,a,b in M:
    src=open(f,encoding='utf-8').read()
    n=src.count(a)
    if n!=1: print('NAO APLICA',n,a[:50]); vivos+=1; continue
    open(f,'w',encoding='utf-8').write(src.replace(a,b,1))
    r=subprocess.run(['npx','jest','src/utils/__tests__/vidro-do-catalogo.test.ts','src/utils/__tests__/atendimentos-ia-levantamento-por-nome.test.ts'],capture_output=True,text=True)
    open(f,'w',encoding='utf-8').write(src)
    morto='failed' in (r.stdout+r.stderr).split('Tests:')[-1] if 'Tests:' in r.stdout+r.stderr else True
    print('MORTA' if morto else 'SOBREVIVEU',a[:60]); vivos+= 0 if morto else 1
print('vivos',vivos)
