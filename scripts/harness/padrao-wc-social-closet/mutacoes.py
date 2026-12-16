# Mutações da 20261216000400: cada uma tem de derrubar o harness. Uso: PGLITE=... python3 scripts/harness/padrao-wc-social-closet/mutacoes.py
import os, subprocess, tempfile, sys
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
ARQ = os.path.join(R, 'supabase/migrations/20261216000400_padrao_wc_social_e_closet.sql')
SQL = open(ARQ, encoding='utf-8').read()
MUTACOES = [
    ("AND lower(ambiente) IN ('wc social', 'closet')", "AND ambiente IN ('WC Social', 'Closet')"),
    ("IF NOT EXISTS (SELECT 1 FROM public.tenants", "IF FALSE AND NOT EXISTS (SELECT 1 FROM public.tenants"),
    ("'Closet', 'mini boreal 4 mm', 'maxim-ar', v_por)", "'Closet', 'mini boreal 4 mm', NULL, v_por)"),
    ("WHERE u.is_super_admin IS TRUE ORDER BY", "WHERE TRUE ORDER BY"),
    ("'origem', '20261216000400'), v_por);", "'origem', 'outra'), v_por);"),
    ("<> 2 THEN\n    RAISE EXCEPTION 'padrao wc social e closet verifica: as 2 linhas", "<> 3 THEN\n    RAISE EXCEPTION 'padrao wc social e closet verifica: as 2 linhas"),
]
mortas = 0
for o, n in MUTACOES:
    if SQL.count(o) != 1:
        print('ABORTA: trecho não aparece uma vez:', o); sys.exit(3)
    with tempfile.NamedTemporaryFile('w', suffix='.sql', delete=False, encoding='utf-8') as f:
        f.write(SQL.replace(o, n)); caminho = f.name
    r = subprocess.run(['node', os.path.join(os.path.dirname(__file__), 'run.mjs'), caminho], capture_output=True, text=True)
    os.unlink(caminho)
    print('MORTA' if r.returncode else 'VIVA', '|', o[:60].replace('\n', ' '))
    mortas += 1 if r.returncode else 0
print(f'{mortas}/{len(MUTACOES)} mortas')
sys.exit(0 if mortas == len(MUTACOES) else 1)
