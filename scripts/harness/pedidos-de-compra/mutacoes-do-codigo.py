#!/usr/bin/env python3
"""Mutações do CÓDIGO novo de 24/12/2026 (o parcelamento do orçamento, o PCP na linha construtiva e o calendário que sempre existe, e os pedidos
de compra): cada troca tem de derrubar uma das suítes do seu grupo. Restaura o arquivo depois de cada uma; o trecho que não aparece exatamente
uma vez aborta com código 3 antes de rodar suíte (mutacao-que-nao-se-aplica.md). Roda sozinho (mutacao-na-arvore-de-trabalho.md).
Uso: python3 mutacoes-do-codigo.py [P1 P2 ...]. Resultado de 24/12/2026: 67 de 67 mortas (a 1ª passada deixou 4 vivas: 3 ganharam
caso de teste; a C3, equivalente — um filtro redundante —, saiu junto com o filtro).
Segunda rodada (as respostas ao #639: o pedido inteiro, a validade, o menu): 16 novas (E1–E11, V1–V3, N1–N2) e as D1–D32 de novo, 48 de 48
(a D28 sobreviveu uma vez — a grade por dia sem editar não tinha caso — e ganhou o caso). Total: 83 de 83."""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
U='src/utils/parcelamento-do-orcamento.ts'; K='src/components/parcelamento-do-orcamento.component.tsx'; O='src/pages/orcamentos/index.tsx'
V='src/pages/vendas/index.tsx'; P='src/utils/pcp/previsao-de-entrega.ts'; D='src/utils/pcp/datas-do-pcp.ts'; C='src/page-parts/pcp/pcp.component.tsx'
Q='src/utils/pcp/pedidos-de-compra.ts'; S='src/lib/pcp/pedidos-de-compra-servidor.ts'; I='src/pages/api/compras/pedidos/index.ts'
A='src/pages/api/compras/pedidos/materiais.ts'; G='src/page-parts/compras/pedidos-de-compra.component.tsx'; PG='src/pages/producao/pedidos.tsx'; PDF='src/lib/create-budget-pdf.ts'; WA='src/pages/api/orcamentos/[id]/send-whatsapp.ts'
VAL='src/utils/validade-do-orcamento.ts'; NAV='src/components/layout/nav.component.tsx'; GAV='src/components/layout/mobile-more-drawer.component.tsx'
CFG='next.config.js'
T='src/utils/__tests__/'
PARC=[T+'parcelamento-do-orcamento.test.ts',T+'parcelamento-do-orcamento-tela.test.tsx',T+'previsao-de-entrega-no-orcamento.test.ts']
PCP=[T+'pcp-datas.test.ts',T+'pcp-tela.test.tsx']
VALID=[T+'validade-some-dos-documentos.test.ts']
MENU=[T+'atendimentos-ia-secao-do-orcamentista-tela.test.tsx']
PED=[T+'pcp-pedidos-de-compra.test.ts',T+'pcp-pedidos-de-compra-rotas.test.ts',T+'pcp-pedidos-de-compra-tela.test.tsx']
M = [
 # o parcelamento
 ('P1 sobra na primeira', U, PARC, "valor: (base + (i === quantidade - 1 ? sobra : 0)) / 100", "valor: (base + (i === 0 ? sobra : 0)) / 100"),
 ('P2 entrada a 30 dias', U, PARC, "(comEntrada ? i : i + 1) * DIAS_ENTRE_PARCELAS", "(i + 1) * DIAS_ENTRE_PARCELAS"),
 ('P3 sem entrada comeca hoje', U, PARC, "(comEntrada ? i : i + 1) * DIAS_ENTRE_PARCELAS", "(comEntrada ? i : i) * DIAS_ENTRE_PARCELAS"),
 ('P4 passo de 31 dias', U, PARC, "export const DIAS_ENTRE_PARCELAS = 30", "export const DIAS_ENTRE_PARCELAS = 31"),
 ('P5 quantidade 13 aceita', U, PARC, "quantidade > QUANTIDADE_MAXIMA) {", "quantidade > QUANTIDADE_MAXIMA + 1) {"),
 ('P6 soma tolera centavo', U, PARC, "    if (soma !== alvo) {", "    if (Math.abs(soma - alvo) > 1) {"),
 ('P7 valor zero aceito', U, PARC, "emCentavos(x.valor) <= 0)", "emCentavos(x.valor) < 0)"),
 ('P8 sem data aceita', U, PARC, "        if (!x.data || !DATA.test(x.data)) return { ok: false, erro: `A parcela ${i + 1} está sem data.` }\n", ""),
 ('P9 debito parcela', U, PARC, "    CARTAO_DEBITO: 'A_VISTA',", "    CARTAO_DEBITO: 'PARCELAS',"),
 ('P10 credito com tabela', U, PARC, "    CARTAO_CREDITO: 'SO_QUANTIDADE',", "    CARTAO_CREDITO: 'PARCELAS',"),
 ('P11 pix uma vez grava tabela', U, PARC, "return formatoExigeParcelas(formato) || quantidade > 1", "return formatoExigeParcelas(formato) || quantidade >= 1"),
 ('P12 boleto sem parcela nao recusa', U, PARC, "return formatoExigeParcelas(formato) ? 'EXIGE_PARCELAS' : 'NAO'", "return 'NAO'"),
 ('P13 entrada inventada como falso', U, PARC, "colunas: { installment_preset: null, installments: quantidade, parcelamento_com_entrada: null }", "colunas: { installment_preset: null, installments: quantidade, parcelamento_com_entrada: false }"),
 ('P14 grava sem conferir', U, PARC, "    if (!c.ok) return { ok: false, erro: `Parcelamento: ${c.erro}` }\n", ""),
 ('P15 quantidade do debito passa', U, PARC, "const quantidade = modo === 'PARCELAS' || modo === 'SO_QUANTIDADE' ? p.quantidade : 1", "const quantidade = p.quantidade"),
 ('P16 entrada nao regera', K, PARC, "        onComEntradaChange(v)\n        onRowsChange(linhasGeradas(total, quantidade, v))", "        onComEntradaChange(v)"),
 ('P17 quantidade nao regera', K, PARC, "        if (modo === 'PARCELAS') onRowsChange(linhasGeradas(total, q, comEntrada))\n", ""),
 ('P18 rotulo da entrada', K, PARC, "{comEntrada ? (idx === 0 ? 'Entrada' : `Parcela ${idx}`) : `Parcela ${idx + 1}`}", "{`Parcela ${idx + 1}`}"),
 ('P19 recalcular sem entrada', K, PARC, "onClick={() => onRowsChange(linhasGeradas(total, quantidade, comEntrada))}", "onClick={() => onRowsChange(linhasGeradas(total, quantidade, false))}"),
 ('P20 a edicao nao confere', O, PARC, "            const parcelamentoConferido = conferirOParcelamentoDoFormulario()\n            if (!parcelamentoConferido.ok) { messageApi.error(parcelamentoConferido.erro); return }\n            const validItems", "            const parcelamentoConferido = conferirOParcelamentoDoFormulario()\n            const validItems"),
 ('P21 a edicao nao rele a entrada', O, PARC, "setBudgetFormWithEntry(parcelamentoGravado.parcelamento_com_entrada === true)", "setBudgetFormWithEntry(false)"),
 ('P22 o valido volta', O, PARC, "                    <Form.Item name=\"payment_method\" label=\"Formato de pagamento\">", "                    <Form.Item name=\"expiration_date\" label=\"Orçamento válido até\"><DatePicker /></Form.Item>\n                    <Form.Item name=\"payment_method\" label=\"Formato de pagamento\">"),
 ('P23 vendas so boleto', V, [T+'parcelamento-do-orcamento.test.ts'], "const usaAsParcelas = efetivacaoDasParcelas(values.payment_method, registerCustomInstallments.filter(r => r.date && r.amount > 0).length) !== 'NAO'", "const usaAsParcelas = values.payment_method === 'BOLETO' || values.payment_method === 'CHEQUE_PRE_DATADO'"),
 ('P24 gravador tira coluna que nao estava', P, PARC, "return CAMPOS_NOVOS.find((c) => c in payload && textos.some((t) => t.includes(c))) ?? null", "return CAMPOS_NOVOS.find((c) => textos.some((t) => t.includes(c))) ?? null"),
 ('P25 gravador nao nomeia a entrada', P, PARC, "semColunas: ok ? tiradas : []", "semColunas: ok ? tiradas.filter((c) => c === CAMPO_DA_PREVISAO) : []"),
 ('P26 gravador tenta so uma vez', P, PARC, "for (let i = 0; i < CAMPOS_NOVOS.length; i++) {", "for (let i = 0; i < 1; i++) {"),
 # o PCP
 ('C1 periodo sem os 7 dias antes', D, PCP, "const inicio = diasAntes(hoje, DIAS_ANTES_DE_HOJE - deslocamento)", "const inicio = diasAntes(hoje, -deslocamento)"),
 ('C2 periodo sem o ultimo dia', D, PCP, "    for (let i = 0; i <= total; i++) {", "    for (let i = 0; i < total; i++) {"),
 ('C4 conta antes errado', D, PCP, "antes: obras.filter((o) => o.entrega < inicio).length", "antes: 0"),
 ('C5 invertido aceito', D, PCP, "    if (total < 0) throw new Error(`período invertido: ${inicio} depois de ${fim}`)\n", ""),
 ('C6 calendario so com obra', C, PCP, "    const linhas: Linha[] = cal.dias.flatMap((d) => (d.obras.length === 0\n        ? [{ obra: null, chave: d.data, dia: d.data, vaoDoDia: 1, situacaoDoDia: d.situacao }]\n        : ", "    const linhas: Linha[] = cal.dias.flatMap((d) => (d.obras.length === 0\n        ? []\n        : "),
 ('C7 ordem antiga das colunas', C, PCP, "    { campo: 'diasPreparo', titulo: 'Preparo (dias antes da entrega, opcional)' },\n    { campo: 'diasRecebimento', titulo: 'Recebimento (dias antes da entrega)' },\n    { campo: 'diasCompra', titulo: 'Compra (dias antes da entrega)' },", "    { campo: 'diasCompra', titulo: 'Compra (dias antes da entrega)' },\n    { campo: 'diasRecebimento', titulo: 'Recebimento (dias antes da entrega)' },\n    { campo: 'diasPreparo', titulo: 'Preparo (dias antes da entrega, opcional)' },"),
 ('C8 celula na ordem antiga', C, PCP, "                        <MarcoNaCelula nome=\"Preparo\" marco={m.preparo} />\n                        <MarcoNaCelula nome=\"Receb.\" marco={m.recebimento} />\n                        <MarcoNaCelula nome=\"Compra\" marco={m.compra} />", "                        <MarcoNaCelula nome=\"Compra\" marco={m.compra} />\n                        <MarcoNaCelula nome=\"Receb.\" marco={m.recebimento} />\n                        <MarcoNaCelula nome=\"Preparo\" marco={m.preparo} />"),
 ('C9 resumo so do periodo', C, PCP, "const resumo = useMemo(() => resumoDasCompras(montarCalendario(dados.obras, dados.colunas, dados.prazos, dados.hoje)), [dados])", "const resumo = useMemo(() => resumoDasCompras(cal.dias), [cal])"),
 ('C10 navegacao de 7', C, PCP, "const PASSO_DA_NAVEGACAO = 30", "const PASSO_DA_NAVEGACAO = 7"),
 # os pedidos de compra
 ('D1 sem as categorias registradas fora das colunas', Q, PED, "for (const categoria of [...colunas, ...extras]) {", "for (const categoria of colunas) {"),
 ('D2 registro de outra obra', Q, PED, "const extras = registros.filter((r) => r.vendaId === o.vendaId && !colunas.includes(r.categoria))", "const extras = registros.filter((r) => !colunas.includes(r.categoria))"),
 ('D3 comprado nao efetiva a compra', Q, PED, "const efetivado = modo === 'COMPRA' ? p.status !== 'ABERTO' : p.status === 'RECEBIDO'", "const efetivado = modo === 'COMPRA' ? p.status === 'RECEBIDO' : p.status === 'RECEBIDO'"),
 ('D4 comprado efetiva o recebimento', Q, PED, "const efetivado = modo === 'COMPRA' ? p.status !== 'ABERTO' : p.status === 'RECEBIDO'", "const efetivado = p.status !== 'ABERTO'"),
 ('D5 modo trocado', Q, PED, "    const marco = modo === 'COMPRA' ? p.limiteCompra : p.limiteRecebimento\n", "    const marco = modo === 'COMPRA' ? p.limiteRecebimento : p.limiteCompra\n"),
 ('D6 sem prazo vira futuro', Q, PED, "    if (marco.estado === 'SEM_PRAZO') return 'SEM_PRAZO'\n", "    if (marco.estado === 'SEM_PRAZO') return 'FUTURO'\n"),
 ('D7 data futura aceita', Q, PED, "    if (diasAte(data, hoje) > 0) return", "    if (diasAte(data, hoje) > 1) return"),
 ('D8 receber sem compra', Q, PED, "    if (atual.status === 'ABERTO' || !atual.compradoEm) return { ok: false, erro: 'Registre a compra antes do recebimento.' }\n", ""),
 ('D9 receber antes da compra', Q, PED, "if (diasAte(acao.data as string, atual.compradoEm) < 0)", "if (diasAte(acao.data as string, atual.compradoEm) < -1)"),
 ('D10 recebido volta a comprado', Q, PED, "        if (atual.status === 'RECEBIDO') return { ok: false, erro: 'O pedido já foi recebido: reabra para mudar a compra.' }\n", ""),
 ('D11 campo extra passa', Q, PED, "    if (extra) return { ok: false, erro: `Campo desconhecido \"${extra}\".` }\n", ""),
 ('D12 categoria fora do catalogo', Q, PED, "if (!categoria || !conhecidas.has(categoria)) return { ok: false, erro: `A categoria", "if (!categoria) return { ok: false, erro: `A categoria"),
 ('D13 grava sem conferir a obra', S, PED, "    if (!(await ehObraDoTenant(tenantId, acao.vendaId))) return { estrutura: true, recusa: 'A venda não é uma obra efetivada desta empresa.' }\n", ""),
 ('D14 obra sem tenant', S, PED, "const { data, error } = await db().from('sales').select('id').eq('tenant_id', tenantId).eq('id', vendaId)", "const { data, error } = await db().from('sales').select('id').eq('id', vendaId)"),
 ('D15 registros sem tenant', S, PED, "select('sale_id, categoria_chave, status, comprado_em, recebido_em').eq('tenant_id', tenantId)", "select('sale_id, categoria_chave, status, comprado_em, recebido_em')"),
 ('D16 registros sem degradar', S, PED, "        if (ehEstruturaAusente(error)) return { estrutura: false, registros: [] }\n", ""),
 ('D17 onConflict errado', S, PED, "{ onConflict: 'tenant_id,sale_id,categoria_chave' }", "{ onConflict: 'sale_id,categoria_chave' }"),
 ('D18 sem autor', S, PED, "        atualizado_por: userId,\n", ""),
 ('D19 materiais de outro tenant', S, PED, "select('id, numero').eq('tenant_id', tenantId).in('numero', numeros)", "select('id, numero').in('numero', numeros)"),
 ('D20 materiais sem conferir a obra', S, PED, "    if (!(await ehObraDoTenant(tenantId, vendaId))) return null\n", ""),
 ('D21 GET sem modulo', I, PED, "        if (!(await podeVerModulo(chamador, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para ver os pedidos.' })\n", ""),
 ('D22 PUT com ver', I, PED, "if (!(await podeEditarModulo(chamador, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para editar os pedidos.' })", "if (!(await podeVerModulo(chamador, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para editar os pedidos.' })"),
 ('D23 PUT sem 409', I, PED, "            if (!g.estrutura) return res.status(409).json({ error: AVISO_PEDIDOS_SEM_ESTRUTURA })\n", ""),
 ('D24 sem o aviso da tabela', I, PED, "        if (!registros.estrutura) avisos.push(AVISO_PEDIDOS_SEM_ESTRUTURA)\n", ""),
 ('D25 materiais sem modulo', A, PED, "    if (!(await podeVerModulo(caller as ChamadorAutorizado, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para ver os pedidos.' })\n", ""),
 ('D26 grade sem o dia limite', G, PED, "                const noLimite = l.limite === dia\n", "                const noLimite = false\n"),
 ('D27 efetivado nao marca o dia', G, PED, "                const noEfetivado = l.efetivadoEm === dia\n", "                const noEfetivado = false\n"),
 ('D28 acoes sem permissao', G, PED, "const podeAgir = dados.podeEditar && dados.estrutura.pedidos\n\n    const colunas: ColumnsType<Linha>", "const podeAgir = dados.estrutura.pedidos\n\n    const colunas: ColumnsType<Linha>"),
 ('D29 urgente nao vem primeiro', G, PED, ".sort((a, b) => ORDEM_DO_DESTAQUE[a.destaque] - ORDEM_DO_DESTAQUE[b.destaque] || ", ".sort((a, b) => "),
 ('D30 filtro de efetivados ignorado', G, PED, ".filter((l) => mostrarEfetivados || l.destaque !== 'EFETIVADO')", ".filter(() => true)"),
 ('D31 reabrir com data', G, PED, "body: JSON.stringify(corpo.data === null ? { vendaId: corpo.vendaId, categoria: corpo.categoria, acao: corpo.acao } : corpo)", "body: JSON.stringify(corpo)"),
 ('D32 pagina sem modulo', PG, PED, "useEffect(() => { if (podeVer) void carregar() }, [podeVer, carregar])", "useEffect(() => { void carregar() }, [podeVer, carregar])"),
 # 24/12/2026, as respostas do dono do produto ao #639: o pedido inteiro, a validade que some, o menu
 ('E1 completo com uma recebida', Q, PED, "p.situacao = p.total > 0 && p.recebidas === p.total ? 'COMPLETO'", "p.situacao = p.recebidas > 0 ? 'COMPLETO'"),
 ('E2 comprado nao conta', Q, PED, "        if (c.status !== 'ABERTO') p.compradas += 1\n", ""),
 ('E3 recebido conta como comprado so', Q, PED, "        if (c.status === 'RECEBIDO') p.recebidas += 1\n", ""),
 ('E4 em andamento vira aberto', Q, PED, ": p.compradas > 0 ? 'EM_ANDAMENTO' : 'ABERTO'", ": 'ABERTO'"),
 ('E5 celula sem ir atras', G, PED, "{receb === 'VENCIDO' && c.status === 'COMPRADO' && <span data-ir-atras=\"\"", "{false && <span data-ir-atras=\"\""),
 ('E6 celula mostra limite ja efetivado', G, PED, "{compra !== 'EFETIVADO' && <MarcoDaCelula nome=\"Comprar até\"", "{<MarcoDaCelula nome=\"Comprar até\""),
 ('E7 celula com acao errada', G, PED, "{podeAgir && c.status === 'COMPRADO' && <AcaoComData rotulo=\"Recebido\"", "{podeAgir && c.status !== 'ABERTO' && <AcaoComData rotulo=\"Recebido\""),
 ('E8 celula age sem permissao', G, PED, "const podeAgir = dados.podeEditar && dados.estrutura.pedidos\n    const colunas: ColumnsType<PedidoDaVenda>", "const podeAgir = dados.estrutura.pedidos\n    const colunas: ColumnsType<PedidoDaVenda>"),
 ('E9 materiais de outra categoria', G, PED, "onClick={() => setMateriaisDe(c)}", "onClick={() => setMateriaisDe({ ...c, categoria: 'PERFIL' })}"),
 ('E10 por dia vira a principal', G, PED, "defaultActiveKey=\"por-cliente\"", "defaultActiveKey=\"por-dia\""),
 ('E11 sem o redirecionamento', CFG, PED, "      { source: '/compras/pedidos', destination: '/producao/pedidos', permanent: false },\n", ""),
 ('V1 validade nao informada volta', VAL, VALID, "    if (!expiracao) return null", "    if (!expiracao) return 'Não informada'"),
 ('V2 pdf sempre com a linha', PDF, VALID, "  if (validity) {\n    doc.text(`Validade: ${validity}`, margin, cursorY)", "  if (true) {\n    doc.text(`Validade: ${validity}`, margin, cursorY)"),
 ('V3 whatsapp sempre com a linha', WA, VALID, "msgPadrao += validity ? `⏰ *Validade:* ${validity}\\n\\n` : `\\n`", "msgPadrao += `⏰ *Validade:* ${validity ?? 'Não informada'}\\n\\n`"),
 ('N1 pedidos de volta em compras', NAV, MENU, "{ key: 'orders', label: 'Pedidos', icon: 'shopping', href: ROUTES.COMPRAS, section: 'estoque', module: MODULES.ORDERS },", "{ key: 'orders', label: 'Pedidos', icon: 'shopping', href: ROUTES.COMPRAS, section: 'compras', module: MODULES.ORDERS },"),
 ('N2 gaveta com pedidos em compras', GAV, MENU, "{ key: 'orders', label: 'Pedidos', href: ROUTES.COMPRAS, icon: iconeDoMenu('orders'), section: 'Produção', sectionKey: 'estoque', module: MODULES.ORDERS },", "{ key: 'orders', label: 'Pedidos', href: ROUTES.COMPRAS, icon: iconeDoMenu('orders'), section: 'Compras', sectionKey: 'compras', module: MODULES.ORDERS },"),
]
vivas=[]
SO = sys.argv[1:]
for nome, arq, testes, de, para in [m for m in M if not SO or m[0].split(" ")[0] in SO]:
    p = R/arq; orig = p.read_text()
    n = orig.count(de)
    if n != 1: print(f'{nome}: TRECHO APARECE {n} VEZES — ABORTA'); sys.exit(3)
    p.write_text(orig.replace(de, para))
    try:
        r = subprocess.run(['npx','jest','--silent',*testes], cwd=R, capture_output=True, text=True).returncode
    finally:
        p.write_text(orig)
    print(f"{nome}: {'MORTA' if r else 'SOBREVIVEU'}", flush=True)
    if not r: vivas.append(nome)
print('SOBREVIVERAM:', vivas)
