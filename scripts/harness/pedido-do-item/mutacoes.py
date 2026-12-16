"""Mutações da 20261216000600 (o pedido do item). Cada uma tem de derrubar o harness (saída != 0).
Uso: PGLITE=<index.js do pglite> python3 scripts/harness/pedido-do-item/mutacoes.py"""
import os, subprocess, sys, tempfile
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
SQL = os.path.join(R, 'supabase/migrations/20261216000600_pedido_do_item.sql')
MUT = [
    ('G1 vazio aceito', 'BETWEEN 1 AND 500', 'BETWEEN 0 AND 500'),
    ('G2 limite maior', 'BETWEEN 1 AND 500', 'BETWEEN 1 AND 5000'),
    ('G3 sem a forma das pontas', 'AND pedido = btrim(pedido)))', '))'),
    ('G4 sem a guarda do tipo', "  IF v_tipo IS NOT NULL AND v_tipo <> 'text' THEN", '  IF false THEN'),
    ('G5 sem a guarda da tabela', "  IF to_regclass('public.orcamentista_levantamento_item') IS NULL THEN", '  IF false THEN'),
]
texto = open(SQL, encoding='utf-8').read()
vivas = 0
for nome, de, para in MUT:
    if texto.count(de) != 1:
        print(f'ABORTA: o trecho de {nome} aparece {texto.count(de)} vez(es)'); sys.exit(3)
    with tempfile.NamedTemporaryFile('w', suffix='.sql', delete=False, encoding='utf-8') as f:
        f.write(texto.replace(de, para)); caminho = f.name
    r = subprocess.run(['node', os.path.join(R, 'scripts/harness/pedido-do-item/run.mjs'), caminho], capture_output=True, text=True)
    morta = r.returncode != 0
    vivas += 0 if morta else 1
    print(f"{'morta' if morta else 'VIVA '} {nome}")
print(f'{len(MUT) - vivas}/{len(MUT)} mortas')
sys.exit(1 if vivas else 0)
