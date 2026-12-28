#!/usr/bin/env python3
"""Mutações da 20261228000001 (o estoque por lotes): cada cópia estragada tem de derrubar um caso (exit 1) ou abortar na base (exit 2). O
CONTROLE (sem mutação) tem de passar (exit 0). A segunda passada tira o bloco $verifica$ e exige que os CASOS, sozinhos, derrubem cada mutação
(ou que a base aborte). Roda sozinho: o harness usa um cluster próprio (mutacao-na-arvore-de-trabalho.md). O resultado está no PR.
"""
import os, pathlib, re, subprocess, sys, tempfile

AQUI = pathlib.Path(__file__).resolve().parent
ORIG = (AQUI.parents[2] / "supabase/migrations/20261228000001_estoque_por_lotes.sql").read_text()
MUTACOES = [
    ("L1 o liquido que nao fecha", [("  CONSTRAINT estoque_lote_liquido_fecha CHECK (abs(valor_liquido - (valor_bruto - credito_icms - credito_pis - credito_cofins - credito_ipi)) < 0.005),\n", "")]),
    ("L2 o unitario que nao fecha", [("  CONSTRAINT estoque_lote_unitario_fecha CHECK (abs(custo_unitario * quantidade - valor_liquido) <= 0.01 + quantidade * 0.000001),\n", "")]),
    ("L3 o lote sem a FK composta do item", [("  CONSTRAINT estoque_lote_item FOREIGN KEY (item_id, tenant_id) REFERENCES public.estoque_item(id, tenant_id),\n", "  CONSTRAINT estoque_lote_item FOREIGN KEY (item_id) REFERENCES public.estoque_item(id),\n")]),
    ("L4 o movimento sem a FK composta do item", [("  CONSTRAINT estoque_movimento_item FOREIGN KEY (item_id, tenant_id) REFERENCES public.estoque_item(id, tenant_id),\n", "  CONSTRAINT estoque_movimento_item FOREIGN KEY (item_id) REFERENCES public.estoque_item(id),\n")]),
    ("L5 a pendencia sem a FK composta da baixa", [("  CONSTRAINT estoque_pendencia_baixa FOREIGN KEY (baixa_id, tenant_id) REFERENCES public.estoque_baixa(id, tenant_id),\n", "  CONSTRAINT estoque_pendencia_baixa FOREIGN KEY (baixa_id) REFERENCES public.estoque_baixa(id),\n")]),
    ("L6 a ligacao sem a FK composta do item", [("  CONSTRAINT estoque_item_fornecedor_item FOREIGN KEY (item_id, tenant_id) REFERENCES public.estoque_item(id, tenant_id)\n", "  CONSTRAINT estoque_item_fornecedor_item FOREIGN KEY (item_id) REFERENCES public.estoque_item(id)\n")]),
    ("B1 duas baixas ativas", [("CREATE UNIQUE INDEX IF NOT EXISTS estoque_baixa_uma_ativa ON public.estoque_baixa (tenant_id, sale_id) WHERE estornada_em IS NULL;\n", "")]),
    ("B2 a venda apagada leva a baixa", [("CONSTRAINT estoque_baixa_venda REFERENCES public.sales(id) ON DELETE SET NULL,", "CONSTRAINT estoque_baixa_venda REFERENCES public.sales(id) ON DELETE CASCADE,")]),
    ("M1 entrada sem lote", [("    (tipo IN ('ENTRADA', 'AJUSTE_ENTRADA')) = (lote_id IS NOT NULL)\n    AND (tipo = 'ESTORNO')", "    (tipo = 'ESTORNO')")]),
    ("M2 estorno sem a saida", [("    AND (tipo = 'ESTORNO') = (estorno_de IS NOT NULL)\n", "\n")]),
    ("M3 baixa sem a baixa", [("    AND (tipo IN ('BAIXA', 'ESTORNO')) = (baixa_id IS NOT NULL)\n", "\n")]),
    ("M4 ajuste sem motivo", [("    AND (tipo LIKE 'AJUSTE%') = (motivo IS NOT NULL)\n", "\n")]),
    ("M5 ajuste com outra origem", [("    AND (tipo LIKE 'AJUSTE%') = (origem = 'INVENTARIO')\n", "\n")]),
    ("M6 dois estornos da mesma saida", [("  CONSTRAINT estoque_movimento_um_estorno UNIQUE (estorno_de),\n", "")]),
    ("N1 a nota xml sem chave", [("  CONSTRAINT estoque_nota_origem_e_xml CHECK ((origem = 'XML') = (chave IS NOT NULL AND xml_sha256 IS NOT NULL AND assinatura <> 'SEM_XML')),\n", "")]),
    ("N2 a nota manual repetida", [("  CONSTRAINT estoque_nota_uma_por_numero UNIQUE (tenant_id, fornecedor_id, serie, numero),\n", ""),
                                   ("  IF EXISTS (SELECT 1 FROM estoque_nota WHERE tenant_id = p_tenant AND fornecedor_id = v_fornecedor\n              AND serie = p_nota ->> 'serie' AND numero = p_nota ->> 'numero') THEN", "  IF false THEN")]),
    ("F1 a chave repetida sem a frase", [("  IF v_origem = 'XML' AND EXISTS (SELECT 1 FROM estoque_nota WHERE tenant_id = p_tenant AND chave = p_nota ->> 'chave') THEN", "  IF false THEN")]),
    ("F2 a ligacao divergente aceita", [("         OR (v_i ->> 'fator_conversao')::numeric <> v_existente.fator_conversao THEN", "         OR false THEN")]),
    ("F3 finalizar baixa duas vezes", [("  SELECT id, geracao INTO v_baixa, v_geracao FROM estoque_baixa WHERE tenant_id = p_tenant AND sale_id = p_venda AND estornada_em IS NULL;\n  IF FOUND THEN", "  SELECT id, geracao INTO v_baixa, v_geracao FROM estoque_baixa WHERE tenant_id = p_tenant AND sale_id = p_venda AND estornada_em IS NULL;\n  IF false THEN")]),
    ("F4 finalizar a venda de outra empresa", [("  IF NOT EXISTS (SELECT 1 FROM sales WHERE id = p_venda AND tenant_id = p_tenant) THEN\n    RAISE EXCEPTION 'a venda nao e desta empresa' USING ERRCODE = '42501';\n  END IF;\n  INSERT INTO pcp_obra (tenant_id, sale_id, producao_finalizada_em, producao_finalizada_por, atualizado_por, updated_at)\n    VALUES (p_tenant, p_venda, p_em, p_por", "  INSERT INTO pcp_obra (tenant_id, sale_id, producao_finalizada_em, producao_finalizada_por, atualizado_por, updated_at)\n    VALUES (p_tenant, p_venda, p_em, p_por")]),
    ("F5 reabrir nao marca a baixa", [("  UPDATE estoque_baixa SET estornada_em = p_em, estornada_por = p_por WHERE id = v_baixa;\n", "")]),
    ("F6 reabrir nao estorna", [("    INSERT INTO estoque_movimento (tenant_id, item_id, data, tipo, origem, quantidade, baixa_id, estorno_de, criado_por)\n      VALUES (p_tenant, v_m.item_id, p_data, 'ESTORNO', 'PRODUCAO', v_m.quantidade, v_baixa, v_m.id, p_por);\n", "")]),
    ("F7 o ajuste de entrada sem custo", [("    IF p_custo_unitario IS NULL THEN RAISE EXCEPTION 'o ajuste de entrada exige o custo unitario' USING ERRCODE = '22023'; END IF;\n", "")]),
    ("F8 o ajuste de saida com custo", [("  ELSIF p_custo_unitario IS NOT NULL THEN\n    RAISE EXCEPTION 'o ajuste de saida nao recebe custo: o custo sai dos lotes (PEPS)' USING ERRCODE = '22023';\n", "")]),
    ("F9 a pendencia da baixa estornada", [("  IF v_p.estornada_em IS NOT NULL THEN RAISE EXCEPTION 'a baixa desta pendencia foi estornada (a obra foi reaberta)' USING ERRCODE = '22023'; END IF;\n", "")]),
    ("F10 a pendencia resolvida de novo", [("  IF v_p.resolvida_em IS NOT NULL THEN RAISE EXCEPTION 'a pendencia ja foi resolvida' USING ERRCODE = '23505'; END IF;\n", "")]),
    ("F11 a pendencia de outra empresa", [("   WHERE p.id = p_pendencia AND p.tenant_id = p_tenant FOR UPDATE OF p;", "   WHERE p.id = p_pendencia FOR UPDATE OF p;")]),
    ("F12 a pendencia nao liga o codigo", [("  IF v_codigo IS NULL THEN UPDATE estoque_item SET codigo_ligado = v_p.codigo, updated_at = now() WHERE id = p_item; END IF;\n", "")]),
    ("F13 a pendencia baixa em outra data", [("    VALUES (p_tenant, p_item, v_p.data, 'BAIXA', 'PRODUCAO', p_quantidade, v_p.baixa_id, p_por) RETURNING id INTO v_mov;", "    VALUES (p_tenant, p_item, current_date, 'BAIXA', 'PRODUCAO', p_quantidade, v_p.baixa_id, p_por) RETURNING id INTO v_mov;")]),
    ("R1 a RLS desligada", [("    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_t);\n", "")]),
    ("R2 a politica sem o tenant", [("USING (tenant_id = public.get_auth_tenant_id() OR public.is_super_admin())', v_t || '_select_tenant', v_t);", "USING (true)', v_t || '_select_tenant', v_t);")]),
    ("G1 o lote aceita UPDATE", [("      EXECUTE format('GRANT SELECT, INSERT ON public.%I TO service_role', v_t);", "      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO service_role', v_t);")]),
    ("G2 as funcoes abertas a authenticated", [("    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_f);\n", "    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_f);\n")]),
    ("G3 as tabelas abertas a authenticated", [("    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', v_t);\n", "")]),
    ("U1 a guarda sem a pcp_obra", [("FROM unnest(ARRAY['public.tenants', 'public.users', 'public.sales', 'public.pcp_obra']) t WHERE to_regclass(t) IS NULL;", "FROM unnest(ARRAY['public.tenants', 'public.users', 'public.sales']) t WHERE to_regclass(t) IS NULL;")]),
    ("U2 a guarda aceita outra forma", [("      IF v_forma IS DISTINCT FROM v_esperado ->> v_t THEN\n        RAISE EXCEPTION 'guarda:", "      IF false THEN\n        RAISE EXCEPTION 'guarda:")]),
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
