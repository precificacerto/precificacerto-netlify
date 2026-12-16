# Mutações da 20261216000500: cada uma tem de derrubar o harness. Uso: PGLITE=... python3 scripts/harness/secao-leitura-e-conducao/mutacoes.py
import os, subprocess, tempfile, sys
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
ARQ = os.path.join(R, 'supabase/migrations/20261216000500_secao_leitura_e_conducao.sql')
SQL = open(ARQ, encoding='utf-8').read()
MUTACOES = [
    ("IS DISTINCT FROM 'f40c4d54c6504c2861095ad3c2c442d2' THEN", "IS DISTINCT FROM 'f40c4d54c6504c2861095ad3c2c442d2' AND FALSE THEN"),
    ("WHERE titulo = 'Leitura da mensagem e condução') THEN", "WHERE titulo = 'outro') THEN"),
    ("('BASE', 'UNICO', 11, 'REGRAS', 'Leitura da mensagem e condução', true,", "('BASE', 'UNICO', 11, 'REGRAS', 'Leitura da mensagem e condução', false,"),
    ("('BASE', 'UNICO', 11, 'REGRAS',", "('BASE', 'UNICO', 11, 'PAPEL',"),
    ("WHERE u.is_super_admin IS TRUE ORDER BY", "WHERE TRUE ORDER BY"),
    ("'origem', '20261216000500'), v_por);", "'origem', 'outra'), v_por);"),
    ("cada linha vale para o item do número, e só para ele.", "cada linha vale para o item do número."),
]
mortas = 0
for o, n in MUTACOES:
    if SQL.count(o) != 1:
        print('ABORTA: trecho não aparece uma vez:', o); sys.exit(3)
    with tempfile.NamedTemporaryFile('w', suffix='.sql', delete=False, encoding='utf-8') as f:
        f.write(SQL.replace(o, n)); caminho = f.name
    r = subprocess.run(['node', os.path.join(os.path.dirname(__file__), 'run.mjs'), caminho], capture_output=True, text=True)
    os.unlink(caminho)
    print('MORTA' if r.returncode else 'VIVA', '|', o[:60])
    mortas += 1 if r.returncode else 0
print(f'{mortas}/{len(MUTACOES)} mortas')
sys.exit(0 if mortas == len(MUTACOES) else 1)
