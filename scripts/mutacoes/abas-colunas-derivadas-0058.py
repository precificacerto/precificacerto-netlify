import subprocess
I='src/utils/atendimentos-ia-importacao.ts'; R='src/lib/atendimentos-ia/referencia-por-numero.ts'; C='src/lib/atendimentos-ia/conversa-da-ia.ts'
M=[(I,"Math.round((custo / barra) * 1e6) / 1e6","custo / barra"),
(I,"metroDoArquivo ?? metroDerivado","metroDerivado"),
(I,"metroDoArquivo === null && custo !== null && barra !== null && barra > 0","custo !== null && barra !== null && barra > 0"),
(I,"valor_metro_12: opcNumero('valor_metro_12'), valor_barra_12: opcNumero('valor_barra_12'),","valor_metro_12: null, valor_barra_12: null,"),
(I,"...bloco,\n            }\n            conferirBlocoDoItem(l, ws.name, r, item, foraDaRegra)","...blocoVazio(),\n            }\n            conferirBlocoDoItem(l, ws.name, r, item, foraDaRegra)"),
(I,"unidade: opcTexto('unidade'), ncm: opcTexto('ncm'), peso: opcNumero('peso_kg_por_m')","unidade: null, ncm: null, peso: null"),
(I,"if (opcRepetidas.length) { recusas.push(fraseDaAbaComColunaRepetida(ws.name, opcRepetidas)); continue }","/* sem recusa */"),
(I,"if (invalidasOpc.length) recusas.push(","if (false) recusas.push("),
(I,"if (metroDerivados.length) avisos.push(","if (false) avisos.push("),
(I,"if (itens.length > 0 && colunasOpcSemNenhuma.size > 0) {","if (false) {"),
(I,"valor_metro_interno: metroDoArquivo ?? metroDerivado, valor_barra_interno: custo,","valor_metro_interno: metroDoArquivo ?? metroDerivado, valor_barra_interno: null,"),
(R,"o.numeroExibido && o.numeroExibido !== '' ? o.numeroExibido : o.numero","o.numero"),
(C,"fraseDoArquivoQueNaoChegou(null, `o cálculo do orçamento ${exibido} recusou.","fraseDoArquivoQueNaoChegou(null, `o cálculo do orçamento ${n} recusou.")]
vivos=0
T=['src/utils/__tests__/atendimentos-ia-abas-colunas-derivadas.test.ts','src/utils/__tests__/referencia-por-numero.test.ts','src/utils/__tests__/atendimentos-ia-abas-por-cor.test.ts','src/utils/__tests__/atendimentos-ia-levantamento-por-nome.test.ts']
for f,a,b in M:
    src=open(f,encoding='utf-8').read()
    if src.count(a)!=1: print('NAO APLICA',src.count(a),a[:60]); vivos+=1; continue
    open(f,'w',encoding='utf-8').write(src.replace(a,b,1))
    r=subprocess.run(['npx','jest']+T,capture_output=True,text=True)
    open(f,'w',encoding='utf-8').write(src)
    out=r.stdout+r.stderr
    morto='failed' in out.split('Tests:')[-1] if 'Tests:' in out else True
    print('MORTA' if morto else 'SOBREVIVEU',a[:60]); vivos+=0 if morto else 1
print('vivos',vivos)
