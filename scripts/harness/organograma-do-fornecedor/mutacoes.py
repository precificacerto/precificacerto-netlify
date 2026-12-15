# AS MUTACOES da 20261216000200. Rode da raiz do repositorio, com o Postgres do harness no ar e a base ja construida (REUSA_BASE=1).
# Cada trecho aparece UMA vez no arquivo (senao aborta com 3, antes de rodar suite: mutacao-que-nao-se-aplica.md); o original volta no fim.
import subprocess, sys, shutil, tempfile
M='supabase/migrations/20261216000200_organograma_do_fornecedor.sql'
ORIG=tempfile.mktemp(suffix='.sql'); shutil.copy(M, ORIG)
muts=[
 ("tira o passo novo do arrasto", "      || jsonb_build_object('t', 'orcamentista_fornecedor_tipologia', 'acao', 'sai', 'filtro', 'x.fornecedor_id = $1::uuid', 'nome', 'x.rotulo', 'rotulo', 'tipologia do organograma do fornecedor')\n", ""),
 ("o filtro do passo errado", "'filtro', 'x.fornecedor_id = $1::uuid', 'nome', 'x.rotulo'", "'filtro', 'x.fornecedor_id <> $1::uuid', 'nome', 'x.rotulo'"),
 ("portinhola com um espaco so", "'L30-PORTINHOLA  PV'", "'L30-PORTINHOLA PV'"),
 ("MAXL-30 na Linha 25", "WHEN t.tipologia LIKE 'MAXL-30-%' THEN 'LINHA 30'", "WHEN t.tipologia LIKE 'MAXL-30-%' THEN 'LINHA 25 (BELÍSSIMA)'"),
 ("serie 58 vira 25", "THEN '58'", "THEN '25'"),
 ("sem o REVOKE", "REVOKE ALL ON TABLE public.orcamentista_fornecedor_tipologia FROM PUBLIC, anon, authenticated;", ""),
 ("rotulo com hifen", "t.descricao || ' — ' || t.tipologia\n      FROM t CROSS", "t.descricao || ' - ' || t.tipologia\n      FROM t CROSS"),
 ("sem a guarda do md5", "IF v_md5 <> '6a7f73765b7d6f459905d569df9daefe' THEN", "IF false THEN"),
 ("sem a CHECK de forma do rotulo", "AND rotulo = btrim(rotulo) AND char_length(rotulo) BETWEEN 1 AND 400),", "AND true),"),
 ("sem a CHECK de forma da linha", "linha = btrim(linha) AND char_length(linha) BETWEEN 1 AND 80", "true"),
 ("rotulo nao unico", "  CONSTRAINT orcamentista_fornecedor_tipologia_rotulo_unico UNIQUE (fornecedor_id, rotulo)\n", "  CONSTRAINT orcamentista_fornecedor_tipologia_rotulo_unico CHECK (true)\n"),
 ("sem a politica de update", "CREATE POLICY orcamentista_fornecedor_tipologia_update_super_admin ON public.orcamentista_fornecedor_tipologia FOR UPDATE USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());\n", ""),
 ("a guarda de 263 aceita qualquer", "IF v_n <> 263 THEN RAISE EXCEPTION 'organograma guarda: % tipologias do VEZA", "IF false THEN RAISE EXCEPTION 'organograma guarda: % tipologias do VEZA"),
 ("o fixo 30-082 na serie FIXO", "WHEN 'FIXO L-30 (30-082) A' THEN '100' WHEN", "WHEN 'FIXO L-30 (30-082) A' THEN 'FIXO' WHEN"),
]
mortas=0
for nome,a,b in muts:
    s=open(ORIG,encoding='utf-8').read()
    n=s.count(a)
    if n!=1:
        print('NAO SE APLICA (%d): %s'%(n,nome)); shutil.copy(ORIG,M); sys.exit(3)
    open(M,'w',encoding='utf-8').write(s.replace(a,b))
    r=subprocess.run(['bash','scripts/harness/organograma-do-fornecedor/run.sh'],env={**__import__('os').environ,'REUSA_BASE':'1'},capture_output=True,text=True)
    morreu=r.returncode!=0
    mortas+=morreu
    print(('morreu' if morreu else 'SOBREVIVEU')+' | '+nome)
shutil.copy(ORIG,M)
print('%d de %d mortas'%(mortas,len(muts)))
