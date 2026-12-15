# AS MUTACOES da 20261216000300. Rode da raiz do repositorio, com o Postgres do harness no ar. Cada trecho aparece UMA vez (senao aborta com 3).
import subprocess, sys, shutil, tempfile, os
M = 'supabase/migrations/20261216000300_organograma_wolf_sem_serie.sql'
ORIG = tempfile.mktemp(suffix='.sql'); shutil.copy(M, ORIG)
muts = [
 ("o 60 vira linha 42", "WHEN linha = 'EUROPA' AND serie = '60' THEN 'LINHA 60 (EUROPA)'", "WHEN linha = 'EUROPA' AND serie = '60' THEN 'LINHA 42 (EUROPA)'"),
 ("sem o DROP NOT NULL", "ALTER TABLE public.orcamentista_fornecedor_tipologia ALTER COLUMN serie DROP NOT NULL;", ""),
 ("a serie fica", "         serie = NULL\n", "         serie = serie\n"),
 ("o update sem o fornecedor", "   WHERE fornecedor_id = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654';\nEND\n$carga$", "   WHERE true;\nEND\n$carga$"),
 ("Design com outro nome", "THEN 'LINHA DESIGN' END", "THEN 'DESIGN' END"),
 ("a guarda da reaplicacao some", "AND column_name = 'serie' AND is_nullable = 'NO') THEN", "AND column_name = 'serie') THEN"),
 ("a guarda da Wolf aceita qualquer", "IF v_atual IS DISTINCT FROM 'DESIGN/ÚNICA=1, EUROPA/42=111, EUROPA/60=58' THEN", "IF false THEN"),
]
mortas = 0
try:
    for nome, a, b in muts:
        s = open(ORIG, encoding='utf-8').read()
        if s.count(a) != 1: print('NAO SE APLICA: ' + nome); sys.exit(3)
        open(M, 'w', encoding='utf-8').write(s.replace(a, b))
        r = subprocess.run(['bash', 'scripts/harness/organograma-wolf-sem-serie/run.sh'], env={**os.environ, 'NAO_RECONSTROI': '1'}, capture_output=True, text=True)
        mortas += r.returncode != 0
        print(('morreu' if r.returncode else 'SOBREVIVEU') + ' | ' + nome)
finally:
    shutil.copy(ORIG, M)
print('%d de %d mortas' % (mortas, len(muts)))
