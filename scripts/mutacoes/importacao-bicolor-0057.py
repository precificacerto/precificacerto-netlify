import subprocess
U='src/utils/atendimentos-ia-abas-por-cor.ts'; P='src/pages/super-admin/atendimentos-ia/tabelas/[id]/importacao.tsx'; C='src/page-parts/atendimentos-ia/perfis-por-cor.component.tsx'
M=[(U,"&& !ehCorBicolor(c)))].sort()","))].sort()"),
(U,"Number(a.bicolor) - Number(b.bicolor) ||","0 ||"),
(U,"if (bicolores.length > 0) abas.push","if (false) abas.push"),
(U,"/\\bLADO\\s+(MAIOR|MENOR)\\b/i","/\\bLADO\\s+(MAIOR)\\b/i"),
(P,"conteudo.itens > 0 && previa === null && pendente === null && !importando","conteudo.itens > 0 && previa === null && !importando"),
(P,"const jaImportada = !!ultima && ","const jaImportada = true || "),
(P,"`Importada em ${quandoFoiImportado(ultima!.importado_em)}`","`Importada`"),
(C,"dataSource={perfis.quadro.filter((q) => !q.bicolor)}","dataSource={perfis.quadro}"),
(C,"{bicolores.length > 0 && (","{false && ("),
(C,"...(a.cor === ABA_DAS_BICOLORES ?","...(false ?")]
vivos=0
for f,a,b in M:
    src=open(f,encoding='utf-8').read()
    if src.count(a)!=1: print('NAO APLICA',src.count(a),a[:50]); vivos+=1; continue
    open(f,'w',encoding='utf-8').write(src.replace(a,b,1))
    r=subprocess.run(['npx','jest','src/utils/__tests__/atendimentos-ia-importacao-a-tela.test.tsx','src/utils/__tests__/atendimentos-ia-abas-por-cor.test.ts','src/utils/__tests__/atendimentos-ia-importar-ao-salvar.test.tsx'],capture_output=True,text=True)
    open(f,'w',encoding='utf-8').write(src)
    out=r.stdout+r.stderr
    morto='failed' in out.split('Tests:')[-1] if 'Tests:' in out else True
    print('MORTA' if morto else 'SOBREVIVEU',a[:60]); vivos+=0 if morto else 1
print('vivos',vivos)
