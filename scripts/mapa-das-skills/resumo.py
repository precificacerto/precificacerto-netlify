import sys, re
sys.path.insert(0, sys.argv[2]); from dados import FAMILIAS
raiz=sys.argv[1]
for fam,_,skills in FAMILIAS:
    for slug,nome,papel,regras,ordem,instr in skills:
        p=f'{raiz}/.claude/skills/{slug}/SKILL.md'
        s=open(p).read()
        # a seção vai do título dela até o próximo título "## " (não até "## Conceito": entre os dois pode haver seção escrita à mão)
        s=re.sub(r'\n## Resumo: papel, regras, ordem e instruções\n.*?(?=\n## )', '', s, flags=re.S)
        bloco = ('\n## Resumo: papel, regras, ordem e instruções\n\n'
                 '> Mesmo conteúdo do ramo desta etapa em `docs/mapa-das-skills.png`.\n\n'
                 f'- **Papel da skill:** {papel}.\n'
                 '- **Regras:**\n' + ''.join(f'  - {r}.\n' for r in regras) +
                 '- **Ordem de construção:**\n' + ''.join(f'  {i}. {o}.\n' for i,o in enumerate(ordem,1)) +
                 '- **Instruções:**\n' + ''.join(f'  - {x}.\n' for x in instr))
        # entra logo antes do primeiro título "## " depois do título da skill
        i=s.index('\n## ')
        s=s[:i]+bloco+s[i:]
        open(p,'w').write(s)
print('ok')
