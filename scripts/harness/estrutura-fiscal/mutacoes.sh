#!/usr/bin/env bash
# Mutações da 20261208000100: cada uma tira UMA defesa da migração, numa cópia fora da árvore, e o harness tem de ficar
# vermelho. O trecho mutado tem de aparecer exatamente uma vez no arquivo, ou a bateria aborta com código 3 antes de rodar
# (mutacao-que-nao-se-aplica.md). Roda sozinha: nada lê a árvore enquanto ela roda.
set -uo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$AQUI/../../.." && pwd)"
ORIG="$RAIZ/supabase/migrations/20261208000100_estrutura_fiscal_para_emissao_e_sped.sql"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

MUTACOES=(
  "guarda do cst_icms#AND column_name = 'cst_icms') THEN#AND column_name = 'nao_existe') THEN NULL; END IF; IF false THEN"
  "nota autorizada sem chave#CONSTRAINT fns_autorizada_tem_chave CHECK (situacao NOT IN ('AUTORIZADA', 'CANCELADA') OR#CONSTRAINT fns_autorizada_tem_chave CHECK (true OR"
  "FK composta da nota#CONSTRAINT fns_estab_fk FOREIGN KEY (estabelecimento_id, tenant_id) REFERENCES public.fiscal_estabelecimentos (id, tenant_id) ON DELETE RESTRICT,#"
  "grant de escrita na nota#EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);#EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO authenticated', t);"
  "escrita sem papel#AND (SELECT is_admin_or_manager()) = true)', t || '_insert', t);#)', t || '_insert', t);"
  "baixa dupla#CREATE UNIQUE INDEX IF NOT EXISTS stock_movements_nsi_key#CREATE INDEX IF NOT EXISTS stock_movements_nsi_key"
  "origem sem documento#(origem_tipo IS DISTINCT FROM 'NOTA_SAIDA' OR nota_saida_item_id IS NOT NULL)#(true)"
  "terceiro sem participante#CHECK (ind_prop = 0 OR participante_doc IS NOT NULL)#CHECK (true)"
  "forma do NCM#CONSTRAINT fnsi_ncm_forma CHECK (ncm ~ '^[0-9]{8}\$'),#"
  "justificativa curta#char_length(justificativa) BETWEEN 15 AND 1000#char_length(justificativa) BETWEEN 1 AND 1000"
)

# pré-checagem: cada trecho aparece exatamente uma vez
for m in "${MUTACOES[@]}"; do
  IFS='#' read -r nome de para <<<"$m"
  n=$(python3 -c 'import sys; print(open(sys.argv[1]).read().count(sys.argv[2]))' "$ORIG" "$de")
  if [ "$n" != "1" ]; then echo "ABORTA: a mutação '$nome' casa $n vez(es)"; exit 3; fi
done

mortas=0; vivas=0
for m in "${MUTACOES[@]}"; do
  IFS='#' read -r nome de para <<<"$m"
  python3 -c 'import sys; s=open(sys.argv[1]).read(); open(sys.argv[2],"w").write(s.replace(sys.argv[3], sys.argv[4]))' "$ORIG" "$TMP/m.sql" "$de" "$para"
  if MIG="$TMP/m.sql" "$AQUI/run.sh" >/dev/null 2>&1; then echo "VIVA  $nome"; vivas=$((vivas + 1)); else echo "morta $nome"; mortas=$((mortas + 1)); fi
done
echo; echo "mutações: $mortas mortas, $vivas vivas"
[ $vivas -eq 0 ]
