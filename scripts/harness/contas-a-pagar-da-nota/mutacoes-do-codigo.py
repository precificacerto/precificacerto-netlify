#!/usr/bin/env python3
"""Mutações do CÓDIGO novo das contas a pagar da nota e do livro de créditos (28/12/2026): cada troca tem de derrubar uma das suítes do seu
grupo. Restaura o arquivo depois de cada uma; o trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar suíte
(mutacao-que-nao-se-aplica.md). Roda sozinho (mutacao-na-arvore-de-trabalho.md). Uso: python3 mutacoes-do-codigo.py [K1 K2 ...]."""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
T = 'src/utils/__tests__/'
CA = [T+'estoque-contas-a-pagar.test.ts']; CT = [T+'estoque-condicao-tela.test.tsx']; RT = [T+'estoque-rotas.test.ts']; PO = [T+'parcelamento-do-orcamento.test.ts']
CP = 'src/utils/estoque/condicao-de-pagamento.ts'; NF = 'src/utils/estoque/nfe.ts'; VA = 'src/utils/estoque/validacao.ts'; SV = 'src/lib/estoque/estoque-servidor.ts'
CE = 'src/utils/estoque/custo-da-entrada.ts'; PV = 'src/utils/estoque/previa-da-nota.ts'; LV = 'src/utils/creditos/livro-de-creditos.ts'; PA = 'src/utils/parcelamento-do-orcamento.ts'
RE = 'src/lib/estoque/rota-do-estoque.ts'; OR = 'src/pages/api/cash-entries/origem-das-notas.ts'; CF = 'src/pages/api/estoque/notas/confirmar.ts'; MA = 'src/pages/api/estoque/notas/manual.ts'
TC = 'src/page-parts/estoque/condicao-de-pagamento.component.tsx'; TN = 'src/page-parts/estoque/notas-e-contas-a-pagar.component.tsx'
M = [
 ('K1 o detPag ignorado', NF, CA, "const grupos = pags.flatMap((p) => (filhos(p, 'detPag').length ? filhos(p, 'detPag') : filho(p, 'tPag') ? [p] : []))", "const grupos = pags.flatMap((p) => (filho(p, 'tPag') ? [p] : []))"),
 ('K2 o pag ausente vira lista vazia', NF, CA, "        : null\n    const cobr", "        : []\n    const cobr"),
 ('K3 o vencimento invalido passa', NF, CA, "if (!vencimento || !dataValida(vencimento)) throw", "if (!vencimento) throw"),
 ('K4 o vCBS so direto', NF, CA, "const vCbs = numeroDe(filho(ibscbs, 'gCBS'), 'vCBS', onde) ?? numeroDe(ibscbs, 'vCBS', onde)", "const vCbs = numeroDe(ibscbs, 'vCBS', onde)"),
 ('K5 o vIS nao lido', NF, CA, "isValor: numeroDe(filho(imposto, 'IS'), 'vIS', onde),", "isValor: null,"),
 ('M1 o deposito vira transferencia', CP, CA, "'16': { nome: 'Depósito bancário', forma: null },", "'16': { nome: 'Depósito bancário', forma: 'TRANSFERENCIA' },"),
 ('M2 o boleto sem forma', CP, CA, "'15': { nome: 'Boleto bancário', forma: 'BOLETO' },", "'15': { nome: 'Boleto bancário', forma: null },"),
 ('M3 dois meios escolhem o primeiro', CP, CA, "const forma = formas.length === 1 ? formas[0] : null", "const forma = formas[0] ?? null"),
 ('M4 sem duplicatas sugere uma parcela', CP, CA+CT, "if (!dups) return { valorAPagar, origem: 'INFORMAR', parcelas: [], forma", "if (!dups) return { valorAPagar, origem: 'INFORMAR', parcelas: valorAPagar === null ? [] : [{ data: '2026-12-01', valor: valorAPagar, duplicata: null }], forma"),
 ('M5 a duplicata sem numero', CP, CA+CT, "duplicata: d.numero }))", "duplicata: null }))"),
 ('M6 o vLiq nao avisa', CP, CA, "centavos(fat.valorLiquido) !== centavos(valorAPagar)) {", "false) {"),
 ('M7 a categoria padrao chutada', CP, CA, "?? null\n}\n\n/** As categorias de despesa do regime", "?? opcoes[0] ?? null\n}\n\n/** As categorias de despesa do regime"),
 ('M8 a soma nao e conferida', CP, CA+RT, "    if (!conf.ok) return { ok: false, erro: conf.erro }\n", "\n"),
 ('M9 a categoria fora do regime passa', CP, CA, "const grupo = nasOpcoes ? getGroupForCategoryByRegime(regime, c.categoria) : undefined", "const grupo = getGroupForCategoryByRegime(regime, c.categoria) ?? 'CUSTO_PRODUTOS'"),
 ('M10 a duplicata alheia passa', CP, CA, "if (nota.duplicatas && !nota.duplicatas.includes(p.duplicata)) return", "if (false) return"),
 ('M11 a descricao sem o CNPJ', CP, CA, "· ${nota.fornecedor.trim()} · CNPJ ${cnpjFormatado(nota.cnpj)}`", "· ${nota.fornecedor.trim()}`"),
 ('M12 o prazo conta de 30 em 30', CP, CA+CT, "data: somarDiasNaData(dataBase, dias[i])", "data: somarDiasNaData(dataBase, 30 * (i + 1))"),
 ('M13 o total ausente lanca', CP, CA, "if (nota.valorAPagar === null) return { ok: false, erro: `A nota ${nota.numero}-${nota.serie} não traz o valor total", "if (false) return { ok: false, erro: `A nota ${nota.numero}-${nota.serie} não traz o valor total"),
 ('P1 a sobra na primeira', PA, CA+PO, "(base + (i === quantidade - 1 ? sobra : 0)) / 100)", "(base + (i === 0 ? sobra : 0)) / 100)"),
 ('V1 a condicao aceita campo a mais', VA, CA, "const e = campos(v, ['modo', 'forma', 'categoria', 'parcelas'], onde); if (e)", "const e = campos(v, ['modo', 'forma', 'categoria', 'parcelas', 'pago'], onde); if (e)"),
 ('V2 o sem financeiro sem motivo', VA, CA, "        if (!motivo) return { ok: false, erro: `${onde}: lançar sem financeiro exige o motivo", "        if (false) return { ok: false, erro: `${onde}: lançar sem financeiro exige o motivo"),
 ('V3 a manual sem condicao', VA, CA, "const condicao = validarCondicao(corpo.condicao, 'Condição de pagamento', hoje); if ('erro' in condicao) return { ok: false, erro: condicao.erro }", "const condicao = corpo.condicao ? validarCondicao(corpo.condicao, 'Condição de pagamento', hoje) : { ok: true as const, valor: { modo: 'SEM_FINANCEIRO' as const, motivo: 'auto' } }; if ('erro' in condicao) return { ok: false, erro: condicao.erro }"),
 ('V4 a previa aceita condicoes', VA, CA, "...(comCondicoes ? ['condicoes'] : [])]", "'condicoes']"),
 ('S1 sem condicao grava', SV, CA, "        if (!c) { resultado.pendentes.push({ arquivo: p.arquivo, status: 'SEM_CONDICAO', motivo: SEM_CONDICAO }); continue }\n", "        if (!c) { await gravarNota(tenantId, userId, corpoDaNota(p, fiscal, 'XML', p.nota.emitidaEm), { modo: 'SEM_FINANCEIRO', motivo: 'auto' }); continue }\n"),
 ('S2 a condicao recusada grava', SV, CA, "if ('erro' in f) { resultado.pendentes.push({ arquivo: p.arquivo, status: 'CONDICAO_RECUSADA', motivo: f.erro }); continue }", "if ('erro' in f) continue"),
 ('S3 o estoque e o financeiro em duas chamadas', SV, CA+RT, "const r = await db().rpc('estoque_registrar_nota_com_financeiro', { p_tenant: tenantId, p_por: userId, p_nota: corpo, p_financeiro: financeiro })", "await db().rpc('estoque_registrar_nota', { p_tenant: tenantId, p_por: userId, p_nota: corpo }); const r = await db().rpc('estoque_registrar_nota_com_financeiro', { p_tenant: tenantId, p_por: userId, p_nota: corpo, p_financeiro: financeiro })"),
 ('S4 a origem le a descricao', SV, CA, "for (const x of l) saida[String(x.cash_entry_id)] = { ...identificacao(x.nota as Record<string, unknown>),", "for (const x of l) saida[String(x.cash_entry_id)] = { ...identificacao({ ...(x.nota as Record<string, unknown>), fornecedor: { ...((x.nota as Record<string, unknown>).fornecedor as object), razao_social: 'Perfis Ficticios Ltda' } }),"),
 ('S5 a manual sem o total', SV, CA, "valorTotal: m.valorTotal, assinada: false, autorizada: true,", "valorTotal: null, assinada: false, autorizada: true,"),
 ('S6 a sem migracao da o aviso antigo', SV, RT, "throw new SemEstrutura(AVISO_CONTAS_SEM_ESTRUTURA)", "throw new SemEstrutura()"),
 ('D1 os destacados zerados', PV, CA, "return v.length ? Math.round(v.reduce((a, b) => a + b * 100, 0)) / 100 : null", "return v.length ? Math.round(v.reduce((a, b) => a + b * 100, 0)) / 100 : 0"),
 ('D2 os destacados nao vao', PV, CA, "        destacados: tributosDestacados(p.itens),\n", "\n"),
 ('C1 o IS fora do custo', CE, CA, "const st = (t.icmsStValor ?? 0) + (t.fcpStValor ?? 0) + (t.isValor ?? 0)", "const st = (t.icmsStValor ?? 0) + (t.fcpStValor ?? 0)"),
 ('L1 o ano de teste somado ao apropriado', LV, CA, "        else if (l.anoTeste) c.anoTeste = c2(c.anoTeste + l.valor)\n", "\n"),
 ('L2 o estornado soma', LV, CA, "if (l.status === 'ESTORNADO') c.estornado = c2(c.estornado + l.valor)", "if (l.status === 'ESTORNADO') c.aApropriar = c2(c.aApropriar + l.valor)"),
 ('R1 o financeiro sem o modulo cash_flow', RE, CA, "    if (await podeEditarModulo(caller as ChamadorAutorizado, MODULES.CASH_FLOW)) return true\n", "    return true\n"),
 ('R2 a confirmacao nao confere o financeiro', CF, CA, "    if (!(await portaDoFinanceiro(res, caller, v.valor.condicoes.some((c) => c.modo === 'CONTAS_A_PAGAR')))) return\n", "\n"),
 ('R3 a origem sem permissao', OR, CA, "if (!(await podeVerModulo(caller as ChamadorAutorizado, MODULES.CASH_FLOW))) return res.status(403)", "if (false) return res.status(403)"),
 ('R4 a origem aceita campo a mais', OR, CA, "const fora = Object.keys(corpo).filter((k) => k !== 'lancamentos')", "const fora: string[] = []"),
 ('T1 o aceite sem conferir', TC, CT, "disabled={!!conferencia} onClick={confirmar}", "disabled={false} onClick={confirmar}"),
 ('T2 a tela nao preenche as duplicatas', TC, CT, "        return (sugestao?.parcelas ?? []).map((p, i): LinhaDaTabela => ({ chave: i, vencimento: p.data ?? '', valor: p.valor, duplicata: p.duplicata, pagaEm: null, vinculo: null }))", "        return []"),
 ('T3 a parcela excluida aparece em aberto', TN, CT, "    if (!p.lancamento) return { rotulo: 'excluída no Financeiro', cor: 'default' }", "    if (!p.lancamento) return { rotulo: 'em aberto', cor: 'gold' }"),
 ('K6 a ja vinculada e vinculavel', SV, CA, "return new Map(l.filter((x) => !ligadas.has(String(x.id))).map(", "return new Map(l.map("),
 ('K7 a vinculada soma pelo valor enviado', CP, CA, "        parcelas.push({ ...p, valor: v.valor })", "        parcelas.push(p)"),
 ('K8 a sugestao sem limite de dias', CP, CA, ".filter((c) => c.perto <= TOLERANCIA_EM_DIAS)", ".filter(() => true)"),
 ('K9 a sugestao ignora o fornecedor', CP, CA, "pontos: c.motivos.length * 10 +", "pontos: 0 +"),
 ('K10 o pagamento no futuro passa', VA, CA, "if (hoje && pagaEm > hoje) return", "if (false) return"),
 ('K11 a vinculada com data propria passa', VA, CA, "        if (pagaEm && lancamentoExistente) return", "        if (false) return"),
 ('K12 as sugestoes sem o modulo do caixa', 'src/pages/api/estoque/notas/vinculos.ts', CA, "if (!(await podeVerFinanceiro(caller))) return res.status(403)", "if (false) return res.status(403)"),
 ('T4 todas pagas no futuro', TC, CT, "{ ...l, pagaEm: l.vencimento && l.vencimento <= hoje ? l.vencimento : hoje }", "{ ...l, pagaEm: l.vencimento }"),
 ('T5 o vinculo nao troca o valor', TC, CT, "valor: s0.valor, pagaEm: null }", "pagaEm: null }"),
 ('T6 o aceite sem o vinculo', TC, CT, "lancamentoExistente: l.vinculo?.id ?? null", "lancamentoExistente: null"),
]
vivas = []
SO = sys.argv[1:]
lista = [m for m in M if not SO or m[0].split(' ')[0] in SO]
for nome, arq, testes, de, para in lista:
    n = (R/arq).read_text().count(de)
    if n != 1: print(f'{nome}: TRECHO APARECE {n} VEZES — ABORTA'); sys.exit(3)
for nome, arq, testes, de, para in lista:
    p = R/arq; orig = p.read_text()
    p.write_text(orig.replace(de, para))
    try:
        r = subprocess.run(['npx', 'jest', '--silent', *testes], cwd=R, capture_output=True, text=True).returncode
    finally:
        p.write_text(orig)
    print(f"{nome}: {'MORTA' if r else 'SOBREVIVEU'}", flush=True)
    if not r: vivas.append(nome)
print('SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
