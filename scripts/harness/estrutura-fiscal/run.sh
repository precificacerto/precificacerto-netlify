#!/usr/bin/env bash
# HARNESS da 20261208000100_estrutura_fiscal_para_emissao_e_sped, num Postgres 16 local. A base reproduz as colunas que a
# migração pressupõe, como medidas em produção em 08/12/2026 (só as que ela lê ou referencia). Falha por código de saída.
# MIG pode apontar outra cópia do arquivo (é como as mutações rodam).
set -uo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$AQUI/../../.." && pwd)"
MIG="${MIG:-$RAIZ/supabase/migrations/20261208000100_estrutura_fiscal_para_emissao_e_sped.sql}"
PSQL=(psql -h "${PGHOST:-/tmp/harness-pg}" -p "${PGPORT:-54329}" -U postgres -v ON_ERROR_STOP=1 -q -At)
BANCO=harness_estrutura_fiscal
falhas=0
ok()  { echo "ok    $1"; }
nao() { echo "FALHA $1"; falhas=$((falhas + 1)); }
q()   { "${PSQL[@]}" -d $BANCO -c "$1"; }
aplica() { "${PSQL[@]}" -d $BANCO -f "$MIG" 2>&1; }
TA=00000000-0000-4000-8000-0000000000a1
TB=00000000-0000-4000-8000-0000000000a2
UA=00000000-0000-4000-8000-0000000000b1
UB=00000000-0000-4000-8000-0000000000b2
# executa como "authenticated" do usuário $1 (a sessão diz quem é; as funções leem a GUC, como auth.uid() lê o JWT)
como() { "${PSQL[@]}" -d $BANCO -c "SET ROLE authenticated; SET app.uid = '$1'; $2" 2>&1; }

base() {
  "${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS $BANCO" -c "CREATE DATABASE $BANCO" >/dev/null 2>&1
  "${PSQL[@]}" -d $BANCO <<SQL >/dev/null
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF;
END \$\$;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
CREATE TABLE public.tenants (id uuid PRIMARY KEY, name text);
CREATE TABLE public.users (id uuid PRIMARY KEY, tenant_id uuid REFERENCES public.tenants(id), papel text NOT NULL);
CREATE FUNCTION public.get_auth_tenant_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER AS
  \$f\$ SELECT tenant_id FROM public.users WHERE id = nullif(current_setting('app.uid', true), '')::uuid \$f\$;
CREATE FUNCTION public.is_admin_or_manager() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS
  \$f\$ SELECT coalesce((SELECT papel IN ('admin', 'gerente') FROM public.users WHERE id = nullif(current_setting('app.uid', true), '')::uuid), false) \$f\$;
GRANT EXECUTE ON FUNCTION public.get_auth_tenant_id(), public.is_admin_or_manager() TO authenticated;
CREATE TABLE public.items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), name text NOT NULL,
  ncm_code text, cst_icms text, cst_ipi text, cst_pis_cofins text);
CREATE TABLE public.products (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), name text NOT NULL, ncm_code text);
CREATE TABLE public.customers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), name text NOT NULL, ie text);
CREATE TABLE public.suppliers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), name text NOT NULL);
CREATE TABLE public.sales (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id));
CREATE TABLE public.purchase_invoices (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  access_key text, reversed_at date, deactivated_at date);
CREATE TABLE public.stock (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), item_id uuid);
CREATE TABLE public.stock_movements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), stock_id uuid NOT NULL REFERENCES public.stock(id), delta_quantity numeric NOT NULL,
  reason text, created_at timestamptz NOT NULL DEFAULT now(), created_by uuid);
CREATE TABLE public.productions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), product_id uuid, quantity numeric);
CREATE TABLE public.production_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), production_id uuid REFERENCES public.productions(id), item_id uuid, quantity_used numeric);
CREATE TABLE public.orcamentista_empresa_cnpj (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), cnpj text NOT NULL,
  CONSTRAINT orcamentista_empresa_cnpj_id_tenant_key UNIQUE (id, tenant_id));
INSERT INTO public.tenants VALUES ('$TA', 'A'), ('$TB', 'B');
INSERT INTO public.users VALUES ('$UA', '$TA', 'admin'), ('$UB', '$TB', 'vendedor');
-- uma nota de compra legada com chave fora da forma: a CHECK nova entra NOT VALID e não pode abortar a migração por ela
INSERT INTO public.purchase_invoices (tenant_id, access_key) VALUES ('$TA', 'chave-legada');
SQL
}

# ── 1. aplica na base medida, e a verificação interna passa ───────────────────────────────────────────────────────────
base
saida=$(aplica)
if [ $? -eq 0 ]; then ok "aplica sobre a base medida"; else nao "aplica sobre a base medida: $saida"; fi

# ── 2. reaplica sem erro (idempotente) ───────────────────────────────────────────────────────────────────────────────
saida=$(aplica)
if [ $? -eq 0 ]; then ok "reaplica sem erro"; else nao "reaplica: $saida"; fi
[ "$(q "SELECT count(*) FROM pg_constraint WHERE conname = 'items_cest_forma'")" = "1" ] && ok "reaplicar não duplica CHECK" || nao "CHECK duplicada"

# ── 3. a guarda aborta num banco sem os CSTs do item, e nada fica ────────────────────────────────────────────────────
base
q "ALTER TABLE public.items RENAME COLUMN cst_icms TO cst_icms_x" >/dev/null
saida=$(aplica)
if [ $? -ne 0 ] && echo "$saida" | grep -q "items.cst_icms nao existe"; then ok "guarda aborta sem items.cst_icms"; else nao "guarda: $saida"; fi
[ "$(q "SELECT to_regclass('public.fiscal_estabelecimentos') IS NULL")" = "t" ] && ok "abortada, não deixa tabela" || nao "abortada deixou tabela"

# ── 4. multiempresa: A não vê nem grava em B ─────────────────────────────────────────────────────────────────────────
base; aplica >/dev/null
EA=$(q "INSERT INTO public.fiscal_estabelecimentos (tenant_id, cnpj, razao_social) VALUES ('$TA', '11111111000111', 'A') RETURNING id")
EB=$(q "INSERT INTO public.fiscal_estabelecimentos (tenant_id, cnpj, razao_social) VALUES ('$TB', '22222222000122', 'B') RETURNING id")
[ "$(como $UA "SELECT count(*) FROM public.fiscal_estabelecimentos" | tail -1)" = "1" ] && ok "A vê só o seu estabelecimento" || nao "A vê o de B"
saida=$(como $UA "INSERT INTO public.fiscal_estabelecimentos (tenant_id, cnpj, razao_social) VALUES ('$TB', '33333333000133', 'X')")
echo "$saida" | grep -q "row-level security" && ok "A não grava estabelecimento em B" || nao "A gravou em B: $saida"
saida=$(como $UB "INSERT INTO public.fiscal_estabelecimentos (tenant_id, cnpj, razao_social) VALUES ('$TB', '44444444000144', 'Y')")
echo "$saida" | grep -q "row-level security" && ok "vendedor não cadastra estabelecimento" || nao "vendedor cadastrou: $saida"
saida=$(como $UA "INSERT INTO public.fiscal_estabelecimentos (tenant_id, cnpj, razao_social) VALUES ('$TA', '55555555000155', 'A2')")
echo "$saida" | grep -qi "error" && nao "admin de A não cadastrou: $saida" || ok "admin cadastra estabelecimento no próprio tenant"

# ── 5. nota de saída: o navegador só lê ──────────────────────────────────────────────────────────────────────────────
saida=$(como $UA "INSERT INTO public.fiscal_notas_saida (tenant_id, estabelecimento_id, modelo) VALUES ('$TA', '$EA', '55')")
echo "$saida" | grep -q "permission denied" && ok "authenticated não grava nota de saída" || nao "authenticated gravou nota: $saida"
N=$(q "SET ROLE service_role; INSERT INTO public.fiscal_notas_saida (tenant_id, estabelecimento_id, modelo) VALUES ('$TA', '$EA', '55') RETURNING id" | tail -1)
[ -n "$N" ] && ok "service_role grava nota" || nao "service_role não gravou nota"
[ "$(como $UB "SELECT count(*) FROM public.fiscal_notas_saida" | tail -1)" = "0" ] && ok "B não vê a nota de A" || nao "B vê a nota de A"
[ "$(como $UA "SELECT count(*) FROM public.fiscal_notas_saida" | tail -1)" = "1" ] && ok "A vê a própria nota" || nao "A não vê a própria nota"
saida=$(q "UPDATE public.fiscal_notas_saida SET situacao = 'AUTORIZADA' WHERE id = '$N'" 2>&1)
echo "$saida" | grep -q "fns_autorizada_tem_chave" && ok "AUTORIZADA sem chave/número/protocolo é recusada" || nao "autorizada sem chave passou: $saida"
saida=$(q "INSERT INTO public.fiscal_notas_saida (tenant_id, estabelecimento_id, modelo) VALUES ('$TB', '$EA', '55')" 2>&1)
echo "$saida" | grep -q "fns_estab_fk" && ok "nota de B não aponta estabelecimento de A" || nao "FK composta não segurou: $saida"

# ── 6. formas: CFOP, NCM, GTIN, IBGE, justificativa ──────────────────────────────────────────────────────────────────
saida=$(q "INSERT INTO public.fiscal_notas_saida_itens (tenant_id, nota_id, numero_item, codigo, descricao, ncm, cfop, unidade, quantidade, valor_unitario, valor_total, origem_mercadoria, cst_icms, cst_pis, cst_cofins)
           VALUES ('$TA', '$N', 1, 'P1', 'Janela', '7610100', '5102', 'UN', 1, 10, 10, 0, '00', '01', '01')" 2>&1)
echo "$saida" | grep -q "fnsi_ncm_forma" && ok "NCM de 7 dígitos é recusado" || nao "NCM curto passou: $saida"
saida=$(q "INSERT INTO public.fiscal_notas_saida_itens (tenant_id, nota_id, numero_item, codigo, descricao, ncm, cfop, unidade, quantidade, valor_unitario, valor_total, origem_mercadoria, cst_icms, cst_pis, cst_cofins)
           VALUES ('$TA', '$N', 1, 'P1', 'Janela', '76101000', '5102', 'UN', 1, 10, 10, 0, '00', '01', '01') RETURNING id" 2>&1)
NI=$(echo "$saida" | tail -1)
echo "$NI" | grep -qE '^[0-9a-f-]{36}$' && ok "item de nota válido grava" || nao "item válido não gravou: $saida"
saida=$(q "UPDATE public.items SET gtin = '123' WHERE false; INSERT INTO public.items (tenant_id, name, gtin) VALUES ('$TA', 'x', '123')" 2>&1)
echo "$saida" | grep -q "items_gtin_forma" && ok "GTIN fora da forma é recusado" || nao "GTIN ruim passou: $saida"
saida=$(q "INSERT INTO public.items (tenant_id, name, gtin, efd_tipo_item) VALUES ('$TA', 'x', 'SEM GTIN', '01')" 2>&1)
echo "$saida" | grep -qi error && nao "SEM GTIN recusado: $saida" || ok "'SEM GTIN' aceito"
saida=$(q "INSERT INTO public.customers (tenant_id, name, codigo_municipio_ibge) VALUES ('$TA', 'c', '431490')" 2>&1)
echo "$saida" | grep -q "customers_ibge_forma" && ok "IBGE de 6 dígitos é recusado" || nao "IBGE curto passou: $saida"
saida=$(q "INSERT INTO public.fiscal_nota_eventos (tenant_id, nota_id, tipo, justificativa) VALUES ('$TA', '$N', 'CANCELAMENTO', 'curta')" 2>&1)
echo "$saida" | grep -q "fne_justificativa_tamanho" && ok "justificativa com menos de 15 caracteres é recusada" || nao "justificativa curta passou: $saida"

# ── 7. estoque por documento ─────────────────────────────────────────────────────────────────────────────────────────
S=$(q "INSERT INTO public.stock (tenant_id) VALUES ('$TA') RETURNING id")
saida=$(q "INSERT INTO public.stock_movements (stock_id, delta_quantity, origem_tipo) VALUES ('$S', 1, 'NOTA_SAIDA')" 2>&1)
echo "$saida" | grep -q "stock_movements_origem_coerente" && ok "NOTA_SAIDA sem o item da nota é recusada" || nao "movimento sem documento passou: $saida"
saida=$(q "INSERT INTO public.stock_movements (stock_id, delta_quantity, origem_tipo, nota_saida_item_id) VALUES ('$S', -1, 'NOTA_SAIDA', '$NI')" 2>&1)
echo "$saida" | grep -qi error && nao "movimento com nota recusado: $saida" || ok "movimento com o item da nota grava"
saida=$(q "INSERT INTO public.stock_movements (stock_id, delta_quantity, origem_tipo, nota_saida_item_id) VALUES ('$S', -1, 'NOTA_SAIDA', '$NI')" 2>&1)
echo "$saida" | grep -q "stock_movements_nsi_key" && ok "o mesmo item de nota não baixa o estoque duas vezes" || nao "baixa dupla passou: $saida"
saida=$(q "INSERT INTO public.stock_movements (stock_id, delta_quantity) VALUES ('$S', 5)" 2>&1)
echo "$saida" | grep -qi error && nao "movimento antigo (sem origem) recusado: $saida" || ok "movimento sem origem continua aceito (o código antigo segue gravando)"

# ── 8. inventário ─────────────────────────────────────────────────────────────────────────────────────────────────────
I=$(q "INSERT INTO public.fiscal_inventarios (tenant_id, estabelecimento_id, data_inventario, motivo) VALUES ('$TA', '$EA', '2026-12-31', '01') RETURNING id")
IT=$(q "SELECT id FROM public.items WHERE gtin = 'SEM GTIN'")
saida=$(q "INSERT INTO public.fiscal_inventario_itens (tenant_id, inventario_id, item_id, unidade, quantidade, valor_unitario, valor_total, ind_prop) VALUES ('$TA', '$I', '$IT', 'M', 10, 2, 20, 1)" 2>&1)
echo "$saida" | grep -q "finvi_participante_quando_terceiro" && ok "IND_PROP 1 sem participante é recusado" || nao "terceiro sem participante passou: $saida"
saida=$(q "UPDATE public.fiscal_inventarios SET situacao = 'FECHADO' WHERE id = '$I'" 2>&1)
echo "$saida" | grep -q "finv_fechado_coerente" && ok "fechar sem data e total é recusado" || nao "fechou sem total: $saida"

# ── 9. a verificação interna morde: um GRANT de escrita a authenticated na nota aborta a reaplicação ─────────────────
q "GRANT INSERT ON public.fiscal_nota_eventos TO authenticated" >/dev/null
# a migração revoga e regrava os grants antes de verificar: a reaplicação devolve o estado certo
saida=$(aplica)
[ $? -eq 0 ] && [ "$(q "SELECT has_table_privilege('authenticated', 'public.fiscal_nota_eventos', 'INSERT')")" = "f" ] \
  && ok "reaplicar retira grant de escrita indevido" || nao "grant indevido ficou: $saida"

echo
if [ $falhas -eq 0 ]; then echo "harness estrutura-fiscal: tudo verde"; exit 0; else echo "harness estrutura-fiscal: $falhas falha(s)"; exit 1; fi
