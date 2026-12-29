#!/usr/bin/env python3
"""Mutações do CÓDIGO novo dos juros e da multa por atraso (29/12/2026): cada troca tem de derrubar uma das suítes do seu grupo. Restaura o arquivo depois
de cada uma; o trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar suíte (mutacao-que-nao-se-aplica.md). Roda SOZINHO,
numa worktree própria (mutacao-na-arvore-de-trabalho.md): o caminho do repositório é o da cópia deste arquivo. Uso: python3 mutacoes-do-codigo.py [K1 K2 ...]."""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
T = 'src/utils/__tests__/'
T1 = [T+'juros-por-atraso.test.ts']; T2 = [T+'juros-por-atraso-tela.test.tsx']; T3 = [T+'o-payload-da-baixa.test.ts']
JA = 'src/utils/juros-por-atraso.ts'; RT = 'src/pages/api/cash-entries/pagamento-com-acrescimos.ts'; SV = 'src/lib/creditos/creditos-servidor.ts'
CJ = 'src/components/cashflow/campos-dos-acrescimos.component.tsx'; CC = 'src/constants/cashier-category.ts'; ER = 'src/constants/expense-categories-by-regime.ts'
SB = 'src/constants/expense-setup-blocks.ts'
M = [
 ('K1 os dois vazios vao a rota', JA, T1, "if ((juros === null && multa === null) || !aceitaAcrescimos(conta)) return", "if (!aceitaAcrescimos(conta)) return"),
 ('K2 zero conta como acrescimo', JA, T1, "if (!Number.isFinite(n) || n <= 0) return null", "if (!Number.isFinite(n) || n < 0) return null"),
 ('K3 a conta de acrescimo recebe acrescimos', JA, T1+T2, "return !ehAcrescimoPorAtraso(e) && e.origin_type !== 'ESTORNO'", "return e.origin_type !== 'ESTORNO'"),
 ('K4 a receita recebe acrescimos', JA, T1+T2, "if (!e || e.type !== 'EXPENSE' || e.is_active === false || e.reversed_at) return false", "if (!e || e.is_active === false || e.reversed_at) return false"),
 ('K5 os juros entram no valor da parcela', JA, T1, "valor: baixa.corrigirValor ? baixa.corrigirValor.para : null,", "valor: baixa.corrigirValor ? baixa.corrigirValor.para + (juros ?? 0) : null,"),
 ('K6 o vencimento recebe a data do pagamento', JA, T1, "vencimento: baixa.reagendar ? baixa.reagendar.para : null,", "vencimento: baixa.reagendar ? baixa.reagendar.para : baixa.pagoEm,"),
 ('K7 a data no futuro passa', JA, T1, "    if (c.pagoEm > hoje) return", "    if (false) return"),
 ('K8 o corpo aceita o tenant', JA, T1, "const permitidos = ['contaId', 'pagoEm', 'forma', 'valor', 'vencimento', 'juros', 'multa']", "const permitidos = ['contaId', 'pagoEm', 'forma', 'valor', 'vencimento', 'juros', 'multa', 'tenant_id']"),
 ('K9 meio centavo passa', JA, T1, "v > 0 && centavos(v))", "v > 0)"),
 ('K10 o atraso com o sinal trocado', JA, T1+T2, "return Math.round((b - a) / 86_400_000)", "return Math.round((a - b) / 86_400_000)"),
 ('K11 outra categoria dos juros', JA, T1, "export const CATEGORIA_DOS_JUROS = CATEGORIA_JUROS", "export const CATEGORIA_DOS_JUROS = 'Juros e multas'"),
 ('K12 outro grupo', JA, T1, "export const GRUPO_DOS_ACRESCIMOS = 'DESPESA_FINANCEIRA'", "export const GRUPO_DOS_ACRESCIMOS = 'DESPESA_VARIAVEL'"),
 ('K13 o caminho sem acrescimo perde o payload de sempre', JA, T1+T3, "return { caminho: 'DIRETO', payload: montarPayloadDaBaixa(baixa) }", "return { caminho: 'DIRETO', payload: { paid_date: baixa.pagoEm } }"),
 ('K14 a multa some do corpo', JA, T1, "            juros,\n            multa,\n", "            juros,\n            multa: null,\n"),
 ('K15 os dois vazios passam na rota', JA, T1, "    if ((c.juros ?? null) === null && (c.multa ?? null) === null) return", "    if (false) return"),
 ('K16 a multa invalida passa', JA, T1, "    if (!acrescimoValido(c.multa)) return", "    if (false) return"),
 ('K17 a recusa duplicada vira 500', RT, T1, "if (codigo === '22023' || codigo === '23505') return", "if (codigo === '22023') return"),
 ('K18 sem a migracao vira 500', RT, T1, "if (codigo === 'PGRST202' || codigo === '42883') return", "if (false) return"),
 ('K19 o tenant do corpo', RT, T1, "            p_tenant: caller.tenant_id,", "            p_tenant: 'x',"),
 ('K20 a multa nao vai a funcao', RT, T1, "            p_multa: p.multa,", "            p_multa: null,"),
 ('K21 o acrescimo recebe documento', SV, T1, "    if (ehAcrescimoPorAtraso(origem)) return", "    if (false) return"),
 ('K22 a multa recebe documento', JA, T1+T2, "export const ORIGENS_DOS_ACRESCIMOS = [ORIGEM_DOS_JUROS, ORIGEM_DA_MULTA] as const", "export const ORIGENS_DOS_ACRESCIMOS = [ORIGEM_DOS_JUROS] as const"),
 ('K23 a conta de acrescimo mostra os campos', CJ, T2, "    if (ehAcrescimoPorAtraso(conta)) {", "    if (false) {"),
 ('K24 os acrescimos ja lancados somem', CJ, T2, "    if (jaLancados && jaLancados.length > 0) {", "    if (false) {"),
 ('K25 apagar o campo grava zero', CJ, T2, "onChange={(v) => props.onChange(v === null || v === undefined ? null : Number(v))}", "onChange={(v) => props.onChange(v === null || v === undefined ? 0 : Number(v))}"),
 ('K26 o atraso some da tela', CJ, T2, "            {atraso && <div", "            {false && <div"),
 ('K27 a multa no campo dos juros', CJ, T2, "<CampoEmReais rotulo={ROTULO_DO_CAMPO_DE_MULTA} valor={multa} onChange={onMulta} />", "<CampoEmReais rotulo={ROTULO_DO_CAMPO_DE_MULTA} valor={multa} onChange={onJuros} />"),
 ('K28 a multa no catalogo em outro grupo', CC, T1, "value: 'Multa por atraso', group: 'DESPESA_FINANCEIRA' satisfies ExpenseGroupKey }", "value: 'Multa por atraso', group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey }"),
 ('K29 a multa fora da lista do Simples no caixa', CC, T1, "  { category: 'Juros', group: 'DESPESA_FINANCEIRA' },\n  { category: 'Multa por atraso', group: 'DESPESA_FINANCEIRA' },\n", "  { category: 'Juros', group: 'DESPESA_FINANCEIRA' },\n"),
 ('K30 a multa fora do bloco de configuracao', SB, T1, "  { key: 'JUROS', label: 'Juros', expense_group: 'DESPESA_FINANCEIRA' },\n  { key: 'MULTA_POR_ATRASO', label: 'Multa por atraso', expense_group: 'DESPESA_FINANCEIRA' },\n  { key: 'TAXAS_CARTAO', label: 'Taxas Cartão'", "  { key: 'JUROS', label: 'Juros', expense_group: 'DESPESA_FINANCEIRA' },\n  { key: 'TAXAS_CARTAO', label: 'Taxas Cartão'"),
 ('K31 a multa fora da lista generica', ER, T1, "  { category: 'Multa por atraso', group: 'DESPESA_FINANCEIRA' },\n  { category: 'Taxas Cartão'", "  { category: 'Taxas Cartão'"),
 ('K32 a multa fora da lista do Simples', ER, T1, "  { category: 'Multa por atraso', group: 'DESPESA_FINANCEIRA' },\n  { category: 'Taxas cartão'", "  { category: 'Taxas cartão'"),
]
SO = sys.argv[1:]
lista = [m for m in M if not SO or m[0].split(' ')[0] in SO]
for nome, arq, _, de, _p in lista:
    n = (R/arq).read_text().count(de)
    if n != 1: print(f'{nome}: TRECHO APARECE {n} VEZES em {arq} — ABORTA'); sys.exit(3)
vivas = []
for nome, arq, suites, de, para in lista:
    alvo = R/arq; original = alvo.read_text()
    try:
        alvo.write_text(original.replace(de, para))
        r = subprocess.run(['npx', 'jest', '--silent', *suites], cwd=R, capture_output=True, text=True)
        estado = 'MORTA' if r.returncode else 'SOBREVIVEU'
    finally:
        alvo.write_text(original)
    print(f'{nome}: {estado}', flush=True)
    if not r.returncode: vivas.append(nome)
print('SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
