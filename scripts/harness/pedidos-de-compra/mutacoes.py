#!/usr/bin/env python3
"""Mutações da 20261224000002 (a entrada do parcelamento e os pedidos de compra): cada cópia estragada tem de derrubar um caso (exit 1) ou abortar
na base (exit 2). O CONTROLE (sem mutação) tem de passar (exit 0). A segunda passada tira o bloco $verifica$ e exige que os CASOS, sozinhos,
derrubem cada mutação (ou que a base aborte). Roda sozinho: o harness usa um cluster próprio (mutacao-na-arvore-de-trabalho.md).
Resultado de 24/12/2026: 20 de 20 mortas nas duas passadas (40 de 40); com a cotação, 25 de 25 (50 de 50); com a instalação (25/12/2026), 30 de 30 (60 de 60); com o fim da produção manual (26/12/2026), 41 de 41 (82 de 82); com o ADICIONAL (26/12/2026), 48 de 48 (96 de 96); com a producao finalizada (27/12/2026), 54 de 54 (108 de 108). A CHECK do status em lista saiu: era redundante com a das datas.
"""
import os, pathlib, re, subprocess, sys, tempfile

AQUI = pathlib.Path(__file__).resolve().parent
ORIG = (AQUI.parents[2] / "supabase/migrations/20261224000002_parcelamento_e_pedidos_de_compra.sql").read_text()
T = "pcp_pedido_de_compra"
MUTACOES = [
    ("C1 a entrada com default", [("ADD COLUMN IF NOT EXISTS parcelamento_com_entrada boolean;", "ADD COLUMN IF NOT EXISTS parcelamento_com_entrada boolean DEFAULT false;")]),
    ("C2 a entrada como text", [("ADD COLUMN IF NOT EXISTS parcelamento_com_entrada boolean;", "ADD COLUMN IF NOT EXISTS parcelamento_com_entrada text;")]),
    ("S1 um quarto status", [("        (status = 'ABERTO' AND comprado_em IS NULL AND recebido_em IS NULL)", "        (status IN ('ABERTO', 'PERDIDO') AND comprado_em IS NULL AND recebido_em IS NULL)")]),
    ("S2 aberto com data", [("(status = 'ABERTO' AND comprado_em IS NULL AND recebido_em IS NULL)", "(status = 'ABERTO')")]),
    ("S3 comprado sem data", [("(status = 'COMPRADO' AND comprado_em IS NOT NULL AND recebido_em IS NULL)", "(status = 'COMPRADO')")]),
    ("S4 recebido antes da compra", [(" AND recebido_em >= comprado_em))", "))")]),
    ("S5 recebido no mesmo dia recusado", [("recebido_em >= comprado_em))", "recebido_em > comprado_em))")]),
    ("K1 a chave sem forma", [("CHECK (categoria_chave ~ '^[A-Z][A-Z0-9_]{0,39}$')", "CHECK (categoria_chave <> '')")]),
    ("K2 sem a unica", [(",\n  CONSTRAINT pcp_pedido_de_compra_um_por_obra_e_categoria UNIQUE (tenant_id, sale_id, categoria_chave)\n", "\n")]),
    ("V1 a venda sem cascata", [("CONSTRAINT pcp_pedido_de_compra_venda REFERENCES public.sales(id) ON DELETE CASCADE,", "CONSTRAINT pcp_pedido_de_compra_venda REFERENCES public.sales(id),")]),
    ("R1 a RLS desligada", [(f"ALTER TABLE public.{T} ENABLE ROW LEVEL SECURITY;\n", "")]),
    ("R2 a politica sem o tenant", [(f"ON public.{T} FOR SELECT\n      USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin());", f"ON public.{T} FOR SELECT\n      USING (true);")]),
    ("R3 a politica sem o super admin", [(f"ON public.{T} FOR SELECT\n      USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin());", f"ON public.{T} FOR SELECT\n      USING (tenant_id = public.get_auth_tenant_id());")]),
    ("G1 sem o REVOKE", [(f"REVOKE ALL ON public.{T} FROM PUBLIC, anon, authenticated;\n", "")]),
    ("G2 o service_role com tudo", [(f"REVOKE ALL ON public.{T} FROM service_role;\n", "")]),
    ("G3 o service_role sem UPDATE", [(f"GRANT SELECT, INSERT, UPDATE ON public.{T} TO service_role;", f"GRANT SELECT, INSERT ON public.{T} TO service_role;")]),
    ("G4 authenticated le direto", [(f"GRANT SELECT, INSERT, UPDATE ON public.{T} TO service_role;", f"GRANT SELECT, INSERT, UPDATE ON public.{T} TO service_role;\nGRANT SELECT ON public.{T} TO authenticated;")]),
    ("U1 a guarda sem o PCP", [("'public.budget_installment_rows', 'public.pcp_prazo_categoria']) t", "'public.budget_installment_rows']) t")]),
    ("U2 a guarda aceita qualquer tipo", [("  IF v_forma IS NOT NULL AND v_forma <> 'boolean' THEN", "  IF false THEN")]),
    ("Q1 a cotacao com default", [("ADD COLUMN IF NOT EXISTS dias_cotacao integer;", "ADD COLUMN IF NOT EXISTS dias_cotacao integer DEFAULT 0;")]),
    ("Q2 a cotacao sem teto", [("CHECK (dias_cotacao IS NULL OR dias_cotacao BETWEEN 0 AND 365)", "CHECK (dias_cotacao IS NULL OR dias_cotacao >= 0)")]),
    ("Q3 a cotacao aceita negativo", [("CHECK (dias_cotacao IS NULL OR dias_cotacao BETWEEN 0 AND 365)", "CHECK (dias_cotacao IS NULL OR dias_cotacao <= 365)")]),
    ("Q4 a cotacao sem a compra", [("CHECK (dias_cotacao IS NULL OR dias_compra_antes IS NOT NULL)", "CHECK (true)")]),
    ("Q5 a guarda aceita a cotacao de outro tipo", [("column_name = 'dias_cotacao';\n  IF v_forma IS NOT NULL AND v_forma <> 'integer' THEN", "column_name = 'dias_cotacao';\n  IF false THEN")]),
    ("N1 a instalacao com default", [("ADD COLUMN IF NOT EXISTS dias_instalacao integer;", "ADD COLUMN IF NOT EXISTS dias_instalacao integer DEFAULT 1;")]),
    ("N2 a instalacao aceita zero", [("CHECK (dias_instalacao IS NULL OR dias_instalacao BETWEEN 1 AND 365)", "CHECK (dias_instalacao IS NULL OR dias_instalacao BETWEEN 0 AND 365)")]),
    ("N3 a instalacao sem teto", [("CHECK (dias_instalacao IS NULL OR dias_instalacao BETWEEN 1 AND 365)", "CHECK (dias_instalacao IS NULL OR dias_instalacao >= 1)")]),
    ("N4 a instalacao como text", [("ADD COLUMN IF NOT EXISTS dias_instalacao integer;", "ADD COLUMN IF NOT EXISTS dias_instalacao text;")]),
    ("N5 a guarda aceita a instalacao de outro tipo", [("column_name = 'dias_instalacao';\n  IF v_forma IS NOT NULL AND v_forma <> 'integer' THEN", "column_name = 'dias_instalacao';\n  IF false THEN")]),
    ("U3 a guarda aceita qualquer forma", [(f"  IF to_regclass('public.{T}') IS NOT NULL\n     AND (SELECT", "  IF false\n     AND (SELECT")]),
    # o ADICIONAL, o item livre do pedido (26/12/2026)
    ("A1 sem a CHECK do adicional", [("  CONSTRAINT pcp_pedido_de_compra_adicional CHECK (\n        (categoria_chave = 'ADICIONAL' AND descricao IS NOT NULL AND char_length(btrim(descricao)) BETWEEN 1 AND 500 AND limite_compra IS NOT NULL\n         AND (limite_recebimento IS NULL OR limite_recebimento >= limite_compra))\n     OR (categoria_chave <> 'ADICIONAL' AND descricao IS NULL AND limite_compra IS NULL AND limite_recebimento IS NULL)),\n", "")]),
    ("A2 a descricao sem teto", [("char_length(btrim(descricao)) BETWEEN 1 AND 500", "char_length(btrim(descricao)) >= 1")]),
    ("A3 a descricao so de espacos", [("char_length(btrim(descricao)) BETWEEN 1 AND 500", "char_length(descricao) BETWEEN 1 AND 500")]),
    ("A4 o adicional sem o limite de compra", [("BETWEEN 1 AND 500 AND limite_compra IS NOT NULL", "BETWEEN 1 AND 500")]),
    ("A5 o recebimento antes da compra", [("AND (limite_recebimento IS NULL OR limite_recebimento >= limite_compra))", ")")]),
    ("A6 as colunas livres fora do adicional", [("OR (categoria_chave <> 'ADICIONAL' AND descricao IS NULL AND limite_compra IS NULL AND limite_recebimento IS NULL)),", "OR (categoria_chave <> 'ADICIONAL')),")]),
    ("A7 a descricao com default", [("  descricao text,\n", "  descricao text DEFAULT '',\n")]),
    # o fim da producao manual (pcp_obra, 26/12/2026)
    ("O1 o fim manual com default", [("  fim_producao_manual date,\n", "  fim_producao_manual date DEFAULT current_date,\n")]),
    ("O2 o fim manual como text", [("  fim_producao_manual date,\n", "  fim_producao_manual text,\n")]),
    ("O3 a obra sem a unica", [(",\n  CONSTRAINT pcp_obra_uma_por_venda UNIQUE (tenant_id, sale_id)\n", "\n")]),
    ("O4 a obra sem cascata", [("CONSTRAINT pcp_obra_venda REFERENCES public.sales(id) ON DELETE CASCADE,", "CONSTRAINT pcp_obra_venda REFERENCES public.sales(id),")]),
    ("O5 a RLS da obra desligada", [("ALTER TABLE public.pcp_obra ENABLE ROW LEVEL SECURITY;\n", "")]),
    ("O6 a politica da obra sem o tenant", [("ON public.pcp_obra FOR SELECT\n      USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin());", "ON public.pcp_obra FOR SELECT\n      USING (true);")]),
    ("O7 a politica da obra sem o super admin", [("ON public.pcp_obra FOR SELECT\n      USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin());", "ON public.pcp_obra FOR SELECT\n      USING (tenant_id = public.get_auth_tenant_id());")]),
    ("O8 a obra sem o REVOKE", [("REVOKE ALL ON public.pcp_obra FROM PUBLIC, anon, authenticated;\n", "")]),
    ("O9 o service_role com tudo na obra", [("REVOKE ALL ON public.pcp_obra FROM service_role;\n", "")]),
    ("O10 o service_role sem UPDATE na obra", [("GRANT SELECT, INSERT, UPDATE ON public.pcp_obra TO service_role;", "GRANT SELECT, INSERT ON public.pcp_obra TO service_role;")]),
    # a producao finalizada (27/12/2026)
    ("F1 sem o instante da finalizacao", [("  producao_finalizada_em timestamptz,\n", "")]),
    ("F2 a finalizacao com default", [("  producao_finalizada_em timestamptz,\n", "  producao_finalizada_em timestamptz DEFAULT now(),\n")]),
    ("F3 a finalizacao como date", [("  producao_finalizada_em timestamptz,\n", "  producao_finalizada_em date,\n")]),
    ("F4 quem finalizou sem a FK", [("  producao_finalizada_por uuid REFERENCES public.users(id) ON DELETE SET NULL,\n", "  producao_finalizada_por uuid,\n")]),
    ("F5 quem finalizou sem o SET NULL", [("  producao_finalizada_por uuid REFERENCES public.users(id) ON DELETE SET NULL,\n", "  producao_finalizada_por uuid REFERENCES public.users(id),\n")]),
    ("F6 a finalizacao obrigatoria", [("  producao_finalizada_em timestamptz,\n", "  producao_finalizada_em timestamptz NOT NULL DEFAULT now(),\n")]),
    ("O11 a guarda aceita a obra de qualquer forma", [("  IF to_regclass('public.pcp_obra') IS NOT NULL\n     AND (SELECT", "  IF false\n     AND (SELECT")]),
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
