"""Mutações da 20261231000700 (a parede abaixo da janela). Cada uma tem de derrubar o harness (saída != 0).
Roda sozinha (`mutacao-na-arvore-de-trabalho.md`): o .sql mutado vai a um arquivo temporário; a árvore não é tocada.
Uso: python3 scripts/harness/parede-abaixo-da-janela/mutacoes.py"""
import os, subprocess, sys, tempfile
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
SQL = os.path.join(R, 'supabase/migrations/20261231000700_parede_abaixo_da_janela.sql')
RUN = os.path.join(R, 'scripts/harness/parede-abaixo-da-janela/run.sh')
MUT = [
    ('M1 zero aceito', 'BETWEEN 100 AND 20000);', 'BETWEEN 0 AND 20000);'),
    ('M2 limite maior', 'BETWEEN 100 AND 20000);', 'BETWEEN 100 AND 200000);'),
    ('M3 sem a CHECK', 'parede_abaixo_mm IS NULL OR parede_abaixo_mm BETWEEN 100 AND 20000);', 'true);'),
    ('M4 outro tipo', 'ADD COLUMN IF NOT EXISTS parede_abaixo_mm integer;', 'ADD COLUMN IF NOT EXISTS parede_abaixo_mm numeric;'),
    ('M5 com default zero', 'ADD COLUMN IF NOT EXISTS parede_abaixo_mm integer;', 'ADD COLUMN IF NOT EXISTS parede_abaixo_mm integer DEFAULT 0;'),
    ('M6 sem a guarda do tipo', "  IF v_tipo IS NOT NULL AND v_tipo <> 'integer' THEN", '  IF false THEN'),
    ('M7 sem a guarda da tabela', "  IF to_regclass('public.orcamentista_levantamento_item') IS NULL THEN", '  IF false THEN'),
    ('M8 reaplicar duplica a CHECK', "  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orcamentista_levantamento_item_parede_abaixo_faixa') THEN\n    ALTER", "  IF true THEN\n    ALTER"),
]
texto = open(SQL, encoding='utf-8').read()
vivas = 0
for nome, de, para in MUT:
    if texto.count(de) != 1:
        print(f'ABORTA: o trecho de {nome} aparece {texto.count(de)} vez(es)'); sys.exit(3)
    with tempfile.NamedTemporaryFile('w', suffix='.sql', delete=False, encoding='utf-8') as f:
        f.write(texto.replace(de, para)); caminho = f.name
    os.chmod(caminho, 0o644)
    r = subprocess.run(['bash', RUN, caminho], capture_output=True, text=True)
    os.unlink(caminho)
    morta = r.returncode != 0
    vivas += 0 if morta else 1
    print(f"{'morta' if morta else 'VIVA '} {nome}")
print(f'{len(MUT) - vivas}/{len(MUT)} mortas')
sys.exit(1 if vivas else 0)
