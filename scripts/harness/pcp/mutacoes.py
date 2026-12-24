#!/usr/bin/env python3
"""Mutações da 20261224000001 (a previsão de entrega e o PCP): cada cópia estragada tem de derrubar um caso (exit 1) ou abortar na base (exit 2).
O CONTROLE (sem mutação) tem de passar (exit 0). A segunda passada tira o bloco $verifica$ e exige que os CASOS, sozinhos, derrubem cada
mutação (ou que a base aborte). Roda sozinho: o harness usa um cluster próprio (mutacao-na-arvore-de-trabalho.md)."""
import os, pathlib, re, subprocess, sys, tempfile

AQUI = pathlib.Path(__file__).resolve().parent
ORIG = (AQUI.parents[2] / "supabase/migrations/20261224000001_previsao_de_entrega_e_pcp.sql").read_text()

MUTACOES = [
    ("C1 a coluna com default", [("ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS delivery_forecast date;", "ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS delivery_forecast date DEFAULT current_date;")]),
    ("C2 a coluna timestamp", [("ADD COLUMN IF NOT EXISTS delivery_forecast date;", "ADD COLUMN IF NOT EXISTS delivery_forecast timestamptz;")]),
    ("F1 a faixa da compra sem teto", [("dias_compra_antes IS NULL OR dias_compra_antes BETWEEN 0 AND 365", "dias_compra_antes IS NULL OR dias_compra_antes >= 0")]),
    ("F2 a faixa do recebimento aceita negativo", [("dias_recebimento_antes IS NULL OR dias_recebimento_antes BETWEEN 0 AND 365", "dias_recebimento_antes IS NULL OR dias_recebimento_antes <= 365")]),
    ("F3 a faixa do preparo some", [("CHECK (dias_preparo_antes IS NULL OR dias_preparo_antes BETWEEN 0 AND 365)", "CHECK (true)")]),
    ("O1 a ordem compra x recebimento some", [("(dias_compra_antes IS NULL OR dias_recebimento_antes IS NULL OR dias_compra_antes >= dias_recebimento_antes)", "true")]),
    ("O2 a ordem recebimento x preparo some", [("(dias_recebimento_antes IS NULL OR dias_preparo_antes IS NULL OR dias_recebimento_antes >= dias_preparo_antes)", "true")]),
    ("O3 a ordem compra x preparo some", [("(dias_compra_antes IS NULL OR dias_preparo_antes IS NULL OR dias_compra_antes >= dias_preparo_antes)", "true")]),
    ("O4 a ordem estrita", [("dias_compra_antes >= dias_recebimento_antes)", "dias_compra_antes > dias_recebimento_antes)")]),
    ("K1 a chave sem forma", [("CHECK (categoria_chave ~ '^[A-Z][A-Z0-9_]{0,39}$')", "CHECK (categoria_chave <> '')")]),
    ("K2 sem a unica por categoria", [(",\n  CONSTRAINT pcp_prazo_categoria_uma_por_categoria UNIQUE (tenant_id, categoria_chave)\n", "\n")]),
    ("K3 a FK para o catalogo", [("categoria_chave text NOT NULL CONSTRAINT", "categoria_chave text NOT NULL REFERENCES public.orcamentista_categoria_catalogo(chave) CONSTRAINT")]),
    ("T1 o tenant sem cascata", [("tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,", "tenant_id uuid NOT NULL REFERENCES public.tenants(id),")]),
    ("R1 a RLS desligada", [("ALTER TABLE public.pcp_prazo_categoria ENABLE ROW LEVEL SECURITY;\n", "")]),
    ("R2 a politica sem o tenant", [("USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin());", "USING (true);")]),
    ("R3 a politica sem o super admin", [("USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin());", "USING (tenant_id = public.get_auth_tenant_id());")]),
    ("R4 a politica FOR ALL", [("ON public.pcp_prazo_categoria FOR SELECT\n", "ON public.pcp_prazo_categoria FOR ALL\n")]),
    ("G1 sem o REVOKE", [("REVOKE ALL ON public.pcp_prazo_categoria FROM PUBLIC, anon, authenticated;\n", "")]),
    ("G2 o REVOKE so de PUBLIC", [("REVOKE ALL ON public.pcp_prazo_categoria FROM PUBLIC, anon, authenticated;", "REVOKE ALL ON public.pcp_prazo_categoria FROM PUBLIC;")]),
    ("G3 o service_role com tudo", [("REVOKE ALL ON public.pcp_prazo_categoria FROM service_role;\n", "")]),
    ("G4 o service_role sem UPDATE", [("GRANT SELECT, INSERT, UPDATE ON public.pcp_prazo_categoria TO service_role;", "GRANT SELECT, INSERT ON public.pcp_prazo_categoria TO service_role;")]),
    ("G5 authenticated le direto", [("GRANT SELECT, INSERT, UPDATE ON public.pcp_prazo_categoria TO service_role;", "GRANT SELECT, INSERT, UPDATE ON public.pcp_prazo_categoria TO service_role;\nGRANT SELECT ON public.pcp_prazo_categoria TO authenticated;")]),
    ("P1 a politica criada sem a conferencia (a reaplicacao duplica)", [("  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pcp_prazo_categoria' AND policyname = 'pcp_prazo_categoria_select_tenant') THEN\n", "  IF true THEN\n")]),
    ("U1 a guarda sem o catalogo", [("'public.users', 'public.orcamentista_categoria_catalogo']) t", "'public.users']) t")]),
    ("U2 a guarda sem a FK da venda", [("  IF v_falta IS NULL AND NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conname = 'sales_budget_id_fkey'", "  IF false AND NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conname = 'sales_budget_id_fkey'")]),
    ("U3 a guarda aceita qualquer tipo", [("  IF v_forma IS NOT NULL AND v_forma <> 'date' THEN", "  IF false THEN")]),
    ("U4 a guarda aceita qualquer forma", [("  IF to_regclass('public.pcp_prazo_categoria') IS NOT NULL\n     AND (SELECT", "  IF false\n     AND (SELECT")]),
]

def sem_verifica(t): return re.sub(r"DO \$verifica\$.*?\$verifica\$;\n", "", t, flags=re.S)

def rodar(t):
    with tempfile.NamedTemporaryFile("w", suffix=".sql", delete=False) as f: f.write(t)
    return subprocess.run(["bash", str(AQUI / "run.sh"), f.name], capture_output=True, text=True).returncode

def aplicar(trocas, tira):
    t = ORIG
    for de, para in trocas: t = t.replace(de, para)
    return sem_verifica(t) if tira else t

if os.environ.get("SO"):
    MUTACOES = [m for m in MUTACOES if m[0].split(" ")[0] in os.environ["SO"].split(",")]
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from trecho_unico import exigir_trecho_unico  # a mutação que não se aplica aborta (mutacao-que-nao-se-aplica.md)
exigir_trecho_unico((m[0], [('a migração', ORIG, de, para) for de, para in m[1]]) for m in MUTACOES)
if "$verifica$" not in ORIG or sem_verifica(ORIG) == ORIG:
    print("O BLOCO $verifica$ NÃO FOI ACHADO na migração"); sys.exit(3)
vivas = {}
for tira in (False, True):
    c = rodar(aplicar([], tira))
    print(f"CONTROLE {'sem' if tira else 'com'} verificação: {'passa' if c == 0 else 'FALHOU exit ' + str(c)}", flush=True)
    if c != 0: sys.exit(1)
    for nome, trocas in MUTACOES:
        r = rodar(aplicar(trocas, tira))
        print(f"{nome} {'MORTA' if r != 0 else 'SOBREVIVEU'} (exit {r}){' sem verificação' if tira else ''}", flush=True)
        if r == 0: vivas.setdefault(nome, []).append('sem verifica' if tira else 'com verifica')
print("SOBREVIVERAM:", vivas)
sys.exit(1 if vivas else 0)
