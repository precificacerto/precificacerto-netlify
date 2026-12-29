#!/usr/bin/env python3
"""Mutações do CÓDIGO novo da multa por atraso e do resumo da parcela (29/12/2026): cada troca tem de derrubar uma das suítes do seu grupo. Restaura o arquivo depois
de cada uma; o trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar suíte (mutacao-que-nao-se-aplica.md). Roda SOZINHO,
numa worktree própria (mutacao-na-arvore-de-trabalho.md): o caminho do repositório é o da cópia deste arquivo. Uso: python3 mutacoes-do-codigo.py [K1 K2 ...]."""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
T = 'src/utils/__tests__/'
T1 = [T+'multa-por-atraso.test.ts']; T2 = [T+'multa-por-atraso-tela.test.tsx']; T3 = [T+'o-payload-da-baixa.test.ts']; T4 = [T+'resumo-da-parcela.test.ts']
T5 = [T+'creditos-das-despesas.test.ts']
MA = 'src/utils/multa-por-atraso.ts'; RT = 'src/pages/api/cash-entries/pagamento-com-multa.ts'; SV = 'src/lib/creditos/creditos-servidor.ts'
CM = 'src/components/cashflow/campo-da-multa.component.tsx'; CC = 'src/constants/cashier-category.ts'; ER = 'src/constants/expense-categories-by-regime.ts'
SB = 'src/constants/expense-setup-blocks.ts'; RP = 'src/utils/resumo-da-parcela.ts'
M = [
 ('K1 multa vazia vai a rota', MA, T1, "if (valorDaMulta === null || !aceitaMulta(conta)) return", "if (!aceitaMulta(conta)) return"),
 ('K2 zero conta como multa', MA, T1, "if (!Number.isFinite(n) || n <= 0) return null", "if (!Number.isFinite(n) || n < 0) return null"),
 ('K3 a conta de multa recebe multa', MA, T1+T2, "return !ehMultaPorAtraso(e) && e.origin_type !== 'ESTORNO'", "return e.origin_type !== 'ESTORNO'"),
 ('K4 a receita recebe multa', MA, T1+T2, "if (!e || e.type !== 'EXPENSE' || e.is_active === false || e.reversed_at) return false", "if (!e || e.is_active === false || e.reversed_at) return false"),
 ('K5 a multa entra no valor da parcela', MA, T1, "valor: baixa.corrigirValor ? baixa.corrigirValor.para : null,", "valor: baixa.corrigirValor ? baixa.corrigirValor.para + valorDaMulta : null,"),
 ('K6 o vencimento recebe a data do pagamento', MA, T1, "vencimento: baixa.reagendar ? baixa.reagendar.para : null,", "vencimento: baixa.reagendar ? baixa.reagendar.para : baixa.pagoEm,"),
 ('K7 a data no futuro passa', MA, T1, "    if (c.pagoEm > hoje) return", "    if (false) return"),
 ('K8 o corpo aceita os juros', MA, T1, "const permitidos = ['contaId', 'pagoEm', 'forma', 'valor', 'vencimento', 'multa']", "const permitidos = ['contaId', 'pagoEm', 'forma', 'valor', 'vencimento', 'multa', 'juros']"),
 ('K9 meio centavo passa', MA, T1, "c.multa <= 0 || !centavos(c.multa)) {", "c.multa <= 0) {"),
 ('K10 o atraso com o sinal trocado', MA, T1+T2, "return Math.round((b - a) / 86_400_000)", "return Math.round((a - b) / 86_400_000)"),
 ('K11 o caminho sem multa perde o payload de sempre', MA, T1+T3, "return { caminho: 'DIRETO', payload: montarPayloadDaBaixa(baixa) }", "return { caminho: 'DIRETO', payload: { paid_date: baixa.pagoEm } }"),
 ('K12 a recusa duplicada vira 500', RT, T1, "if (codigo === '22023' || codigo === '23505') return", "if (codigo === '22023') return"),
 ('K13 sem a migracao vira 500', RT, T1, "if (codigo === 'PGRST202' || codigo === '42883') return", "if (false) return"),
 ('K14 o tenant do corpo', RT, T1, "            p_tenant: caller.tenant_id,", "            p_tenant: 'x',"),
 ('K15 a multa recebe documento', SV, T1, "    if (ehMultaPorAtraso(origem)) return", "    if (false) return"),
 ('K16 a conta de multa mostra o campo', CM, T2, "    if (ehMultaPorAtraso(conta)) {", "    if (false) {"),
 ('K17 a multa ja lancada some', CM, T2, "    if (jaLancadas && jaLancadas.length > 0) {", "    if (false) {"),
 ('K18 apagar o campo grava zero', CM, T2, "onChange={(v) => onMulta(v === null || v === undefined ? null : Number(v))}", "onChange={(v) => onMulta(v === null || v === undefined ? 0 : Number(v))}"),
 ('K19 o atraso some da tela', CM, T2, "            {atraso && <div", "            {false && <div"),
 ('K20 a multa no catalogo em outro grupo', CC, T1, "value: 'Multa por atraso', group: 'DESPESA_FINANCEIRA' satisfies ExpenseGroupKey }", "value: 'Multa por atraso', group: 'DESPESA_VARIAVEL' satisfies ExpenseGroupKey }"),
 ('K21 a multa fora da lista do Simples no caixa', CC, T1, "  { category: 'Juros', group: 'DESPESA_FINANCEIRA' },\n  { category: 'Multa por atraso', group: 'DESPESA_FINANCEIRA' },\n", "  { category: 'Juros', group: 'DESPESA_FINANCEIRA' },\n"),
 ('K22 a multa fora do bloco de configuracao', SB, T1, "  { key: 'JUROS', label: 'Juros', expense_group: 'DESPESA_FINANCEIRA' },\n  { key: 'MULTA_POR_ATRASO', label: 'Multa por atraso', expense_group: 'DESPESA_FINANCEIRA' },\n  { key: 'TAXAS_CARTAO', label: 'Taxas Cartão'", "  { key: 'JUROS', label: 'Juros', expense_group: 'DESPESA_FINANCEIRA' },\n  { key: 'TAXAS_CARTAO', label: 'Taxas Cartão'"),
 ('K23 a multa fora da lista generica', ER, T1, "  { category: 'Multa por atraso', group: 'DESPESA_FINANCEIRA' },\n  { category: 'Taxas Cartão'", "  { category: 'Taxas Cartão'"),
 ('K24 a multa fora da lista do Simples', ER, T1, "  { category: 'Multa por atraso', group: 'DESPESA_FINANCEIRA' },\n  { category: 'Taxas cartão'", "  { category: 'Taxas cartão'"),
 # o resumo da parcela
 ('K25 o rateio em partes iguais', RP, T4, "return fatiasPorParcela(valorDaNota, ordem.map((p) => p.valor))[i] ?? 0", "return fatiasPorParcela(valorDaNota, ordem.map(() => 1))[i] ?? 0"),
 ('K26 o rateio fora da ordem do livro', RP, T4, "    const ordem = ordemDoLivro(parcelas)\n", "    const ordem = [...parcelas]\n"),
 ('K27 o total pago sem a multa', RP, T4+T2, "valor: c2(pago + (multa ?? 0)), tipo: 'total' }", "valor: pago, tipo: 'total' }"),
 ('K28 o custo liquido sem os creditos', RP, T4+T2, "    const custo = c2(valorDaParcela - creditos)", "    const custo = valorDaParcela"),
 ('K29 o Simples credita', RP, T4, "if (creditaveis.has(t)) porTributo.set(t, c2((porTributo.get(t) ?? 0) + v))", "porTributo.set(t, c2((porTributo.get(t) ?? 0) + v))"),
 ('K30 o estornado abate', RP, T4, "if (c.status === 'ESTORNADO' || !(t in ROTULO)) continue", "if (!(t in ROTULO)) continue"),
 ('K31 o CBS de outra parcela entra', RP, T4+T2, "            if (c.lancamento !== e.parcelaId) continue\n", "\n"),
 ('K32 o ano de teste abate', RP, T4, "            if (c.anoTeste) { anoDeTeste = c2(anoDeTeste + c.valor); continue }\n", "\n"),
 ('K33 a entrada inteira em cada parcela', RP, T4+T2, "        const v = fatia(x.valor)\n", "        const v = x.valor\n"),
 ('K34 sem documento mostra creditos', RP, T4+T2, "    if (!e.comDocumento) {", "    if (false) {"),
 ('K35 o rotulo apropriado sem a data', RP, T4, "situacaoDaLiquidacao.set(t, c.status === 'APROPRIADO' && c.competencia ? rotuloCbsIbsApropriado(c.competencia) : ROTULO_CBS_IBS_A_APROPRIAR)", "situacaoDaLiquidacao.set(t, ROTULO_CBS_IBS_A_APROPRIAR)"),
 ('K36 o centavo do arredondamento vira outros', RP, T4, "        if (Math.abs(sobra) > 0 && Math.abs(sobra) <= CENTAVOS_DO_ARREDONDAMENTO) porDentro = c2(porDentro + sobra)\n", "\n"),
 ('K37 o por dentro ignora o por fora', RP, T4+T2, ": c2(valorDaParcela - somaFora)\n", ": valorDaParcela\n"),
 ('K38 o servidor nao le o destacado', SV, T5, "porFora: { ipi: null, cbs: ouNulo(fin?.cbs_destacado), ibs: ouNulo(fin?.ibs_destacado) }", "porFora: { ipi: null, cbs: null, ibs: ouNulo(fin?.ibs_destacado) }"),
 ('K39 o destacado ausente vira zero', SV, T5, "const ouNulo = (v: unknown) => (v === null || v === undefined ? null : num(v))", "const ouNulo = (v: unknown) => num(v)"),
 ('K40 o destacado de outra empresa', SV, T5, "select('cbs_destacado, ibs_destacado').eq('tenant_id', tenantId)\n", "select('cbs_destacado, ibs_destacado')\n"),
 # o valor alterado à mão (dono do produto, 29/12/2026: o crédito acompanha a nota)
 ('K41 o total pago ignora o digitado', RP, T4+T2, "valor: c2(pago + (multa ?? 0)), tipo: 'total' }", "valor: c2(valorDaParcela + (multa ?? 0)), tipo: 'total' }"),
 ('K42 o aviso nao aparece', RP, T4+T2, "    if (digitado === original) return null\n", "    return null\n"),
 ('K43 o aviso na conta sem documento', RP, T4, "    if (!a.comDocumento || a.valorDaParcela === null", "    if (a.valorDaParcela === null"),
 ('K44 o aviso com o caminho trocado', RP, T4+T2, "    return digitado > original\n", "    return digitado < original\n"),
 ('K45 o aviso em centavo de arredondamento', RP, T4, "    const digitado = c2(a.valorDigitado)\n", "    const digitado = a.valorDigitado\n"),
 ('K46 o modal nao passa o digitado ao aviso', CM, T2, "valorDaParcela: secao.parcelas.find((p) => p.id === contaId)?.valor ?? null, valorDigitado, formatar: formatBRL })", "valorDaParcela: secao.parcelas.find((p) => p.id === contaId)?.valor ?? null, valorDigitado: null, formatar: formatBRL })"),
 ('K47 o resumo usa o digitado como parcela', RP, T4+T2, "    const valorDaParcela = c2(parcela.valor)\n", "    const valorDaParcela = c2(e.valorPago ?? parcela.valor)\n"),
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
