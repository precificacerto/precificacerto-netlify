#!/usr/bin/env python3
"""Mutações do CÓDIGO novo de 24/12/2026 (o parcelamento do orçamento, o PCP na linha construtiva e o calendário que sempre existe, e os pedidos
de compra): cada troca tem de derrubar uma das suítes do seu grupo. Restaura o arquivo depois de cada uma; o trecho que não aparece exatamente
uma vez aborta com código 3 antes de rodar suíte (mutacao-que-nao-se-aplica.md). Roda sozinho (mutacao-na-arvore-de-trabalho.md).
Uso: python3 mutacoes-do-codigo.py [P1 P2 ...]. Resultado de 24/12/2026: 67 de 67 mortas (a 1ª passada deixou 4 vivas: 3 ganharam
caso de teste; a C3, equivalente — um filtro redundante —, saiu junto com o filtro).
Segunda rodada (as respostas ao #639: o pedido inteiro, a validade, o menu): 16 novas (E1–E11, V1–V3, N1–N2) e as D1–D32 de novo, 48 de 48
(a D28 sobreviveu uma vez — a grade por dia sem editar não tinha caso — e ganhou o caso). Total: 83 de 83.
Terceira rodada (a correção do dono do produto: o PCP cliente × categoria, a linha do tempo dos Pedidos, a cotação, o mesmo leitor): a grade por
dia e a visão por cliente de Pedidos saíram (9 mutações delas foram retiradas), 26 novas (F1–F26). Rodada inteira: 99 de 100; a F24 (a
atrasada fora das colunas de dia) era equivalente — a coluna de dia começa hoje, e a atrasada é de antes — e saiu junto com o filtro redundante.
Total: 99 de 99.
Quarta rodada (25/12/2026: o PCP numa visão só que cabe no A4, e o funil dos Pedidos pela entrega): saíram as mutações do calendário e da
ordem pela bandeira mais próxima (10), entraram 17 (G1–G17) e as 7 do modo exemplo (H1–H7).
Quinta rodada (25/12/2026: as barras dentro da linha da obra, uma régua de cor só): saíram 8 mutações da sublinha e das bandeiras pontuais,
entraram 17 (I1–I17).
Sexta rodada (25/12/2026: os dois eixos de dias — a entrega na vertical, a ação na horizontal — e a instalação): a I13 e a I14 seguiram o
trecho novo (e a I12, a indentação nova); entraram 26 (J1–J26; a instalação passou a vir depois da entrega, na faixa dela, e a J1 seguiu).
Sétima rodada (25/12/2026: a agenda vertical do comprador e o cronograma entrega → instalação → produção): a grade de dois eixos saiu, e
com ela as mutações dela (I2, I3, I4, I5, I6, I8, I9, I10, I11, I12, I13, I14, I17, J1, J25, J26, J2, J3, J4, J5, J6, J7, J8, J16, J17, J18, J19, J20, J22, J23); entraram 34 (K1–K34).
Oitava rodada (25/12/2026: o tema escuro do sistema, a altura padrão, o "+N"): saíram as que o trecho novo tirou (K20, K26, K27, K28, K34); entraram
16 (L1–L16).
Nona rodada (26/12/2026: os cinco estados — aguardando transparente com borda, época de comprar amarela): entraram 12 (M1–M12); a I1 saiu (o mapa de cores mudou; a M5 a substitui).
Décima rodada (26/12/2026: a troca de nomes PCP ↔ Pedidos): a D32 seguiu a página (o quadro); entraram 10 (T1–T10).
Décima primeira rodada (26/12/2026: todas as categorias, o "—" e o relatório por família): entraram 18 (U1–U18).
Na mesma rodada saíram as que o código de rodadas anteriores já tinha tirado e que abortariam o script (código 3): C7, D21, D22, D25, E11, F1, F6, F7, F8, F11, G2, G9, G10, G11, G12, G13, G14, G15, G16.
Décima segunda rodada (26/12/2026: o fim da produção manual, a borda direita fim | cliente | término, e as ações no pop-up da célula): entraram
W1–W32; a T6 saiu (a ação passou a aceitar o editar do PCP OU dos Pedidos; a W18 e a W19 a substituem). 38 de 38 mortas (com F20, I16, K1, K2,
K3 e K5, que seguiram o trecho novo).
Décima terceira rodada (26/12/2026: larguras iguais e o A4, e o pedido que agrupa as precificações — consolidado e por precificação): X1–X16, 16 de 16 mortas (e a M8 e a U9, que seguiram o trecho novo).
Décima quarta rodada (26/12/2026: o cliente à esquerda, a zebra, as datas centradas, a instalação em dias úteis com o padrão de 5, e as colunas de
portas): Y1–Y20 e D19b, 21 de 21 mortas (a Y12 e a Y13 com a suíte pura das portas; a D19 seguiu para a leitura dos materiais e ganhou a D19b, a das colunas da obra, com o orçamento de outra empresa no caso); seguiram o trecho novo, e morreram, H4, K1, K2, K3, K29, L13, U1, U2, U7, U17, W21 e X5. Os cabeçalhos sem palavra partida: Y21–Y24.
Décima quinta rodada (26/12/2026: o traço, o ADICIONAL — o item livre —, o Marco em Portas internas e a coluna da obra que saiu): Z1–Z24, 24 de 24 mortas; a Y5
saiu com a coluna da obra; seguiram o trecho novo, e morreram, D15, D16, D17, H5, K4, U1, U2, U9, U17, W5, X5, X15, Y1 e Y15.
Décima sexta rodada (26/12/2026: o pop-up enxuto e o "Acessar PDF" — o PDF dos Relatórios I.A.): AA1–AA18; a U16 saiu com o "Imprimir" do
relatório da tela, e a Z14 seguiu o trecho novo (o item do adicional no pop-up). Décima sétima (26/12/2026: a COMPRA por família, o total do
pedido, e os Relatórios I.A. abertos por quem vê os Pedidos ou o PCP): AA1–AA20 reescritas e AB1–AB15. Décima oitava (26/12/2026: os relatórios
NA TELA com "Gerar PDF", e o PDF dos Pedidos igual ao display, na folha BRANCA): AC1–AC21 (a AC19 saiu com a regra própria da agenda).
Décima nona (27/12/2026: o PCP fora do menu, o FINALIZAR PRODUÇÃO e a aba Finalizados): AD1–AD20; W11, W12, W15 e W17 seguiram o trecho novo. A caixa na última coluna (27/12/2026): AE1–AE11."""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
U='src/utils/parcelamento-do-orcamento.ts'; K='src/components/parcelamento-do-orcamento.component.tsx'; O='src/pages/orcamentos/index.tsx'
V='src/pages/vendas/index.tsx'; P='src/utils/pcp/previsao-de-entrega.ts'; D='src/utils/pcp/datas-do-pcp.ts'; C='src/page-parts/pcp/pcp.component.tsx'
Q='src/utils/pcp/pedidos-de-compra.ts'; EX='src/utils/pcp/pcp-exemplo.ts'; MX='src/page-parts/pcp/modo-exemplo.component.tsx'; SV='src/lib/pcp/pcp-servidor.ts'; S='src/lib/pcp/pedidos-de-compra-servidor.ts'; I='src/pages/api/compras/pedidos/index.ts'
A='src/pages/api/compras/pedidos/materiais.ts'; G='src/page-parts/compras/pedidos-de-compra.component.tsx'; PG='src/pages/producao/pedidos.tsx'; PP='src/pages/producao/pcp.tsx'; AP='src/pages/api/producao/pcp/index.ts'; RC='src/page-parts/pcp/relatorio-da-categoria.component.tsx'; APF='src/pages/api/producao/pcp/fim-da-producao.ts'; PD='src/page-parts/pcp/painel-da-categoria.component.tsx'; APZ='src/pages/api/producao/pcp/prazos.ts'; PDF='src/lib/create-budget-pdf.ts'; WA='src/pages/api/orcamentos/[id]/send-whatsapp.ts'
VAL='src/utils/validade-do-orcamento.ts'; NAV='src/components/layout/nav.component.tsx'; GAV='src/components/layout/mobile-more-drawer.component.tsx'
CFG='next.config.js'
PDFC='src/page-parts/pcp/pdfs-da-categoria.component.tsx'; PDU='src/utils/pcp/pdf-da-categoria.ts'
T='src/utils/__tests__/'
PORTAS=[T+'pcp-colunas-de-portas.test.ts']
PARC=[T+'parcelamento-do-orcamento.test.ts',T+'parcelamento-do-orcamento-tela.test.tsx',T+'previsao-de-entrega-no-orcamento.test.ts']
PCP=[T+'pcp-datas.test.ts',T+'pcp-tela.test.tsx',T+'pcp-rotas.test.ts']
VALID=[T+'validade-some-dos-documentos.test.ts']
MENU=[T+'atendimentos-ia-secao-do-orcamentista-tela.test.tsx']
EXE=[T+'pcp-exemplo.test.tsx']
PDFS=[T+'relatorios-ia-pelos-pedidos.test.ts']
NT=[T+'relatorio-na-tela.test.tsx',T+'atendimentos-ia-levantamentos-e-relatorios-ia-tela.test.tsx',T+'relatorios-em-pdf.test.ts']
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
 ('D15 registros sem tenant', S, PED, "select('sale_id, categoria_chave, status, comprado_em, recebido_em, descricao, limite_compra, limite_recebimento').eq('tenant_id', tenantId)", "select('sale_id, categoria_chave, status, comprado_em, recebido_em, descricao, limite_compra, limite_recebimento')"),
 ('D16 registros sem degradar', S, PED, "        if (ehEstruturaAusente(error)) return { estrutura: false, registros: [], adicionais: new Map() }\n", ""),
 ('D17 onConflict errado', S, PED, "        recebido_em: t.estado.recebidoEm,\n        atualizado_por: userId,\n        updated_at: new Date().toISOString(),\n    }, { onConflict: 'tenant_id,sale_id,categoria_chave' })", "        recebido_em: t.estado.recebidoEm,\n        atualizado_por: userId,\n        updated_at: new Date().toISOString(),\n    }, { onConflict: 'tenant_id,categoria_chave' })"),
 ('D18 sem autor', S, PED, "        atualizado_por: userId,\n", ""),
 ('D19 materiais de outro tenant', S, PED, "select('id, numero, familia, nome, levantamento_id').eq('tenant_id', tenantId).in('numero', numeros)", "select('id, numero, familia, nome, levantamento_id').in('numero', numeros)"),
 ('D19b as colunas da obra com o orcamento de outro tenant', S, PED, "select('id, numero, familia').eq('tenant_id', tenantId).in('numero', numeros).is('deleted_at', null)\n    if (o.error) return resultado", "select('id, numero, familia').in('numero', numeros).is('deleted_at', null)\n    if (o.error) return resultado"),
 ('D20 materiais sem conferir a obra', S, PED, "    if (!(await ehObraDoTenant(tenantId, vendaId))) return null\n", ""),
 ('D23 PUT sem 409', I, PED, "            if (!g.estrutura) return res.status(409).json({ error: AVISO_PEDIDOS_SEM_ESTRUTURA })\n", ""),
 ('D31 reabrir com data', G, PED, "body: JSON.stringify(corpo.data === null ? { vendaId: corpo.vendaId, categoria: corpo.categoria, acao: corpo.acao } : corpo)", "body: JSON.stringify(corpo)"),
 ('D32 pagina sem modulo', PG, PCP, "useEffect(() => { if (podeVer) void carregar() }, [podeVer, carregar])", "useEffect(() => { void carregar() }, [podeVer, carregar])"),
 # 24/12/2026, as respostas do dono do produto ao #639: o pedido inteiro, a validade que some, o menu
 ('E1 completo com uma recebida', Q, PED, "p.situacao = p.total > 0 && p.recebidas === p.total ? 'COMPLETO'", "p.situacao = p.recebidas > 0 ? 'COMPLETO'"),
 ('E2 comprado nao conta', Q, PED, "        if (c.status !== 'ABERTO') p.compradas += 1\n", ""),
 ('E3 recebido conta como comprado so', Q, PED, "        if (c.status === 'RECEBIDO') p.recebidas += 1\n", ""),
 ('E4 em andamento vira aberto', Q, PED, ": p.compradas > 0 ? 'EM_ANDAMENTO' : 'ABERTO'", ": 'ABERTO'"),
 ('V1 validade nao informada volta', VAL, VALID, "    if (!expiracao) return null", "    if (!expiracao) return 'Não informada'"),
 ('V2 pdf sempre com a linha', PDF, VALID, "  if (validity) {\n    doc.text(`Validade: ${validity}`, margin, cursorY)", "  if (true) {\n    doc.text(`Validade: ${validity}`, margin, cursorY)"),
 ('V3 whatsapp sempre com a linha', WA, VALID, "msgPadrao += validity ? `⏰ *Validade:* ${validity}\\n\\n` : `\\n`", "msgPadrao += `⏰ *Validade:* ${validity ?? 'Não informada'}\\n\\n`"),
 ('N1 pedidos de volta em compras', NAV, MENU, "{ key: 'orders', label: 'Pedidos', icon: 'shopping', href: ROUTES.COMPRAS, section: 'estoque', module: MODULES.ORDERS },", "{ key: 'orders', label: 'Pedidos', icon: 'shopping', href: ROUTES.COMPRAS, section: 'compras', module: MODULES.ORDERS },"),
 ('N2 gaveta com pedidos em compras', GAV, MENU, "{ key: 'orders', label: 'Pedidos', href: ROUTES.COMPRAS, icon: iconeDoMenu('orders'), section: 'Produção', sectionKey: 'estoque', module: MODULES.ORDERS },", "{ key: 'orders', label: 'Pedidos', href: ROUTES.COMPRAS, icon: iconeDoMenu('orders'), section: 'Compras', sectionKey: 'compras', module: MODULES.ORDERS },"),
 # 24/12/2026, a correção do dono do produto: o PCP cliente × categoria com as cores, a linha do tempo dos Pedidos, a cotação, o mesmo leitor
 ('F2 cotacao sem compra aceita', D, PCP, "        if (q !== null && c === null) return", "        if (false) return"),
 ('F3 cotacao fora da validacao', D, PCP, "diasPreparo: 'preparo', diasCotacao: 'cotação' } as const", "diasPreparo: 'preparo' } as const"),
 ('F4 pcp ignora o recebimento vencido', Q, PED+PCP, " || destaqueDoPedido(p, 'RECEBIMENTO', hoje) === 'VENCIDO') return 'VENCIDO'", ") return 'VENCIDO'"),
 ('F5 pcp vencido antes do recebido', Q, PED+PCP, "    if (p.status === 'RECEBIDO') return 'RECEBIDO'\n    if (destaqueDoPedido", "    if (destaqueDoPedido"),
 ('F12 o quadro sem o estado dos pedidos', S, PED, "registros.registros.filter((r) => conhecidas.has(r.categoria)), hoje)", "[], hoje)"),
 ('F13 o quadro sem o aviso da tabela', S, PED, "    if (!registros.estrutura) avisos.push(AVISO_PEDIDOS_SEM_ESTRUTURA)\n", ""),
 ('F14 o quadro sem o aviso da cotacao', S, PCP, "    if (prazos.estrutura && !prazos.cotacao) avisos.push(AVISO_COTACAO_SEM_ESTRUTURA)\n", ""),
 ('F15 leitor da cotacao sem a volta', SV, PCP, "    if (r.error && faltaACotacao(r.error)) {\n        cotacao = false", "    if (false) {\n        cotacao = false"),
 ('F16 gravador da cotacao sem a volta', SV, PCP, "    if (error && faltaACotacao(error)) {\n        semCotacao = true", "    if (false) {\n        semCotacao = true"),
 ('F17 gravador sem a cotacao', SV, PCP, "        dias_cotacao: p.diasCotacao,\n", ""),
 ('F19 pcp linha completa nunca', C, PCP, "onRow={(v) => ({ 'data-linha-completa': v.situacao === 'COMPLETO' ? 'sim' : 'nao',", "onRow={(v) => ({ 'data-linha-completa': v.situacao === 'EM_ANDAMENTO' ? 'sim' : 'nao',"),
 ('F20 pcp fora da ordem da entrega', C, PCP, "a.fimProducao.localeCompare(b.fimProducao) || a.entrega.localeCompare(b.entrega) ||", "b.fimProducao.localeCompare(a.fimProducao) || a.entrega.localeCompare(b.entrega) ||"),
 ('F21 pcp abre nos prazos', C, PCP, "defaultActiveKey=\"pcp\"", "defaultActiveKey=\"prazos\""),
 ('F22 cotacao editavel sem a coluna', C, PCP, "disabled={travado || (campo === 'diasCotacao' && !dados.estrutura.cotacao)}", "disabled={travado}"),
 # 25/12/2026: o PCP unificado (que cabe no A4) e o funil dos Pedidos pela entrega
 ('G1 dia da semana deslocado', D, PCP, "const DIAS_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const", "const DIAS_DA_SEMANA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'] as const"),
 ('G3 impressao em retrato sem tamanho', C, PCP, "  @page { size: A4 landscape; margin: 8mm; }", "  @page { margin: 8mm; }"),
 ('G4 impressao com o menu', C, PCP, "  body * { visibility: hidden !important; }", ""),
 ('G5 categoria sem abreviar', C, PCP, "    return `${r.split(/\\s+/)[0].slice(0, 4)}.`", "    return r"),
 ('G6 imprimir sem imprimir', C, PCP, "        try { window.print() } finally { setImprimindo(false) }", "        try { /* sem imprimir */ } finally { setImprimindo(false) }"),
 ('G7 celula comprado sem o recebimento', C, PCP, "    if (e === 'COMPRADO') return `rec. até ${dd(limiteNoModo(c, 'RECEBIMENTO')) || '—'}`", "    if (e === 'COMPRADO') return 'comprado'"),
 ('G8 celula vencida sempre recebimento', C, PCP, "c.status === 'ABERTO' && compra !== null && compra < hoje ? `comprar até", "false ? `comprar até"),
 # 25/12/2026: o modo exemplo
 ('H1 exemplo em producao', EX, EXE, "    return ambiente !== 'production'", "    return true"),
 ('H2 exemplo nunca', EX, EXE, "    return ambiente !== 'production'", "    return ambiente === 'production'"),
 ('H3 exemplo sem a transicao do motor', EX, EXE, "    if (!t.ok) return { ok: false, erro: t.erro }", "    if (!t.ok) return { ok: true, registros: [...registros] }"),
 ('H4 exemplo envelhece', EX, EXE, "entrega: n === 8 ? entregaDaObra8(hoje) : diasAntes(hoje, -dias),", "entrega: n === 8 ? entregaDaObra8(hoje) : diasAntes('2026-12-25', -dias),"),
 ('H5 exemplo sem a venda toda recebida', EX, EXE, "        ...CATEGORIAS_DAS_OBRAS[1].map((c) => rec(1, c, 60, 40)),\n", ""),
 ('H6 acao do exemplo nao guarda', MX, EXE, "        const novo = { ...estado, registros: r.registros }\n        guardar(novo)", "        const novo = { ...estado, registros: r.registros }"),
 ('H7 exemplo sem a faixa', MX, EXE, "{ativo && <Alert type=\"info\" showIcon banner", "{false && <Alert type=\"info\" showIcon banner"),
 # 25/12/2026: as barras dentro da linha da obra, as cores únicas, a obra entregue sai, o painel da barra
 ('I7 entregue com material faltando sai', Q, PED, "    return v.situacao === 'COMPLETO' && diasAte(v.entrega, hoje) < 0", "    return diasAte(v.entrega, hoje) < 0"),
 ('I15 painel age sem permissao', G, PED, "    const podeAgir = dados.podeEditar && dados.estrutura.pedidos", "    const podeAgir = dados.estrutura.pedidos"),
 ('I16 recebido no comprado errado', PD, PED, "{podeAgir && c.status === 'COMPRADO' && <Button", "{podeAgir && c.status !== 'ABERTO' && <Button"),

 # 25/12/2026: os dois eixos de dias e a instalação
 ('J9 montar sem a instalacao', Q, PED, "                diasInstalacao: o.diasInstalacao,\n", "                diasInstalacao: null,\n"),
 ('J10 servidor sem o recuo da coluna', SV, PCP, "    if (r.error && faltaAColuna(r.error, COLUNA_DA_INSTALACAO)) {", "    if (false) {"),
 ('J11 servidor nao le a instalacao', SV, PCP, "        diasInstalacao: inteiroOuNulo(v.budget?.dias_instalacao),", "        diasInstalacao: null,"),
 ('J12 quadro sem o aviso da instalacao', S, PCP+PED, "    if (obras.estrutura && !obras.instalacao) avisos.push(AVISO_INSTALACAO_SEM_ESTRUTURA)\n", ""),
 ('J13 instalacao vazia vira 1', P, PARC, "    if (valor === null || valor === undefined || valor === '') return null", "    if (valor === null || valor === undefined || valor === '') return 1"),
 ('J14 instalacao aceita zero', P, PARC, "n >= DIAS_DE_INSTALACAO_MIN && n <= DIAS_DE_INSTALACAO_MAX ? n : null", "n >= 0 && n <= DIAS_DE_INSTALACAO_MAX ? n : null"),
 ('J15 gravador nao tira a instalacao', P, PARC, "const CAMPOS_NOVOS = [CAMPO_DA_PREVISAO, CAMPO_DA_ENTRADA, CAMPO_DA_INSTALACAO] as const", "const CAMPOS_NOVOS = [CAMPO_DA_PREVISAO, CAMPO_DA_ENTRADA] as const"),
 ('J21 campo da instalacao sem a faixa', O, PARC, "min={DIAS_DE_INSTALACAO_MIN} max={DIAS_DE_INSTALACAO_MAX} precision={0}", "min={0}"),
 ('J24 edicao nao rele a instalacao', O, PARC, "dias_instalacao: (record as unknown as { dias_instalacao?: number | null }).dias_instalacao ?? undefined,", "dias_instalacao: undefined,"), # 25/12/2026: a agenda do comprador (vertical) e o cronograma entrega → instalação → produção
 ('K1 a instalacao conta o fim de semana', D, PCP+PED, "function diaUtilAnterior(data: string): string {\n    let d = diasAntes(data, 1)\n    while (ehFimDeSemana(d)) d = diasAntes(d, 1)", "function diaUtilAnterior(data: string): string {\n    let d = diasAntes(data, 1)\n    while (false) d = diasAntes(d, 1)"),
 ('K2 a obra no sabado conta o sabado', D, PCP+PED, "    while (ehFimDeSemana(d)) d = diasAntes(d, 1)\n    while (dias.length < n) {", "    while (dias.length < n) {"),
 ('K3 sem os dias, sem o padrao', D, PCP+PED, "const n = informado ? (diasInstalacao as number) : DIAS_DE_INSTALACAO_PADRAO", "const n = informado ? (diasInstalacao as number) : 1"),
 ('K4 motor conta da entrega', Q, PED+EXE, ": marcosDaCategoria(cron.fimProducao, categoria,", ": marcosDaCategoria(o.entrega, categoria,"),
 ('K5 calendario do pcp conta da entrega', D, PCP, "marcosDaCategoria(cronogramaDaObra(o.entrega, o.diasInstalacao, o.fimProducaoManual).fimProducao, c,", "marcosDaCategoria(o.entrega, c,"),
 ('K6 orcar vencido repetido', Q, PED, "        if (vencida && tipo === 'ORCAR') return\n", ""),
 ('K7 feita passada aparece', Q, PED, "        if (feita && diasAte(inicio, hoje) < 0) return\n", ""),
 ('K8 vencida nao sobe para hoje', Q, PED, "dia: antes ? hoje : inicio, ate,", "dia: inicio, ate,"),
 ('K9 sem o desde', Q, PED, "desde: !vencida && antes ? inicio : null,", "desde: null,"),
 ('K10 recebido sem verde', Q, PED, "const cor: EstadoNoPcp = p.status === 'RECEBIDO' ? 'RECEBIDO' : vencida ?", "const cor: EstadoNoPcp = vencida ?"),
 ('K11 orcar sem cotacao', Q, PED, "if (cotacao && compra && cotacao < compra) por('ORCAR'", "if (compra) por('ORCAR'"),
 ('K12 instalacao passada aparece', Q, PED, "if (diasAte(dia, hoje) >= 0) fora.push({ tipo: 'INSTALACAO'", "fora.push({ tipo: 'INSTALACAO'"),
 ('K13 producao passada aparece', Q, PED, "if (diasAte(v.fimProducao, hoje) >= 0) fora.push(", "fora.push("),
 ('K14 vencidas nao vem primeiro', Q, PED, "(a.venceu ? 0 : 1) - (b.venceu ? 0 : 1) || ", ""),
 ('K15 agenda de 90 dias', Q, PED, "export const DIAS_MINIMOS_DA_AGENDA = 120", "export const DIAS_MINIMOS_DA_AGENDA = 90"),
 ('K16 dias vazios somem', Q, PED, "    for (let dia = hoje; dia <= fim; dia = diasAntes(dia, -1)) continuos.push(dia)\n", ""),
 ('K17 entrega passada some', Q, PED, "...[...porDia.keys()].filter((d) => d < hoje), ", ""),
 ('K18 codigo sempre', Q, PED+EXE, "(contagem.get(v.entrega) ?? 0) > 1", "(contagem.get(v.entrega) ?? 0) >= 1"),
 ('K19 entregue nao sai', Q, PED, "pedidosPorVenda(celulas).filter((v) => !vendaEntregue(v, hoje))", "pedidosPorVenda(celulas)"),
 ('K21 chip com a cor propria', G, PED, "const cor = corDoEstado(t.cor)", "const cor = '#000000'"),
 ('K22 chip sem o venceu', G, PED, "const extra = t.venceu ? ` · venceu ${ddmm(t.venceu)}` :", "const extra = t.venceu ? '' :"),
 ('K23 mouse nao destaca', G, PED, "onMouseEnter: () => setDestacada(vendaId),", "onMouseEnter: () => undefined,"),
 ('K24 sem a regra de impressao', G, PED, "            <style>{REGRA_DE_IMPRESSAO}</style>\n            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10", "            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10"),
 ('K25 rola para o lado', G, PED, "overflowY: 'auto', overflowX: 'hidden'", "overflow: 'auto'"),
 ('K29 instalacao sem o nome', G, PED+EXE, "`${nome} · ${m.n}/${v.diasDeInstalacao}`", "`${m.n}/${v.diasDeInstalacao}`"),
 ('K30 obra do joaozinho fora de 15/04', EX, EXE, "{ n: 10, dias: 111, instalacao: 5 }", "{ n: 10, dias: 110, instalacao: 5 }"),
 ('K31 perfil do exemplo fora de 15/02', EX, EXE, "{ categoria: 'PERFIL', diasCompra: 48,", "{ categoria: 'PERFIL', diasCompra: 49,"),
 ('K32 impressao com a rolagem', C, PCP+PED, ", .pcp-folha .pcp-rolagem { overflow: visible !important; max-height: none !important; }", " { overflow: visible !important; }"),
 ('K33 orcar na data errada', Q, PED, "if (cotacao && compra && cotacao < compra) por('ORCAR', cotacao, compra, compra)", "if (cotacao && compra && cotacao < compra) por('ORCAR', compra, compra, compra)"),

 # 25/12/2026: o tema do sistema, a altura padrão e o "+N"
 ('L1 domingo com a altura normal', G, PED, "const altura = domingo ? ALTURA_DO_DOMINGO : ALTURA_DA_LINHA", "const altura = ALTURA_DA_LINHA"),
 ('L2 domingo sem a divisao', G, PED, "borderBottomWidth: domingo ? 2 : 1", "borderBottomWidth: 1"),
 ('L3 sem o mais', G, PED, "const visiveis = sobra > 0 ? itens.slice(0, cabem) : itens", "const visiveis = itens"),
 ('L4 cabem demais', G, PED, "Math.max(1, Math.floor((altura - 4) / ALTURA_DO_CHIP))", "Math.max(1, Math.ceil((altura - 4) / ALTURA_DO_CHIP))"),
 ('L5 a celula cresce', G, PED, "style={{ height: altura - 4, overflow: 'hidden' }}", "style={{}}"),
 ('L6 fundo claro', G, PED, "    fundo: 'var(--bg-card)',", "    fundo: '#ffffff',"),
 ('L7 o chip quebra', G, PED, "marginBottom: 2, whiteSpace: 'nowrap', overflow: 'hidden',", "marginBottom: 2, whiteSpace: 'normal', overflow: 'hidden',"),
 ('L8 selo sem verde', G, PED, "background: completo ? corDoEstado('RECEBIDO') :", "background: completo ? TEMA.cabecalho :"),
 ('L9 entrega sem o titulo', G, PED, "data-destacada={destacada === v.vendaId ? 'sim' : undefined} title={titulo}", "data-destacada={destacada === v.vendaId ? 'sim' : undefined}"),
 ('L10 cabecalho nao fixo', G, PED, "position: 'sticky', top: 0, zIndex: 1, background: TEMA.cabecalho", "position: 'static', top: 0, zIndex: 1, background: TEMA.cabecalho"),
 ('L11 hoje opaco e claro', G, PED, "    hoje: 'rgba(234, 88, 12, 0.16)',", "    hoje: '#fff7ed',"),
 ('L12 chip com o nome do cliente', G, PED, "const texto = `${ROTULO_DA_TAREFA[t.tipo]} ${rotulo(p.categoria)} · ${paraA(p.vendaId, p.entrega)}${extra}`", "const texto = `${ROTULO_DA_TAREFA[t.tipo]} ${rotulo(p.categoria)} · ${p.cliente} ${paraA(p.vendaId, p.entrega)}${extra}`"),
 ('L13 sem o aviso do padrao', G, PED, "? <span data-sem-instalacao=\"\" style={{ color: 'var(--color-warning)', flex: 'none' }}>padrão {v.diasDeInstalacao} d</span>", "? null"),
 ('L14 a entrega sem o nome', G, PED+EXE, ">{v.cliente ?? 'cliente não informado'}</strong>", "></strong>"),
 ('L15 a lista do mais so com os visiveis', G, PED, "maxWidth: 360 }}>{itens}</div>}", "maxWidth: 360 }}>{visiveis}</div>}"),
 ('L16 impressao escura', C, PED, " { background: #fff !important; color: #111827 !important; border-color: #d1d5db !important; }\n", "\n"),
 # 26/12/2026: os cinco estados (aguardando transparente, época de comprar amarela)
 ('M1 epoca nunca', Q, PED+EXE+PCP, "    return epocaDeComprar(p, hoje) ? 'EPOCA_DE_COMPRAR' : 'AGUARDANDO'\n", "    return 'AGUARDANDO'\n"),
 ('M2 epoca so no limite', Q, PED+EXE+PCP, "const inicio = p.inicioCotacao.estado === 'DATA' ? p.inicioCotacao.data : p.limiteCompra.estado === 'DATA' ? p.limiteCompra.data : null", "const inicio = p.limiteCompra.estado === 'DATA' ? p.limiteCompra.data : null"),
 ('M3 epoca um dia depois', Q, PED+EXE+PCP, "return inicio !== null && diasAte(inicio, hoje) <= 0", "return inicio !== null && diasAte(inicio, hoje) < 0"),
 ('M4 aguardando sem borda', Q, PED+PCP, "border: `1px solid ${e === 'AGUARDANDO' ? texto : 'transparent'}`", "border: '1px solid transparent'"),
 ('M5 outro amarelo', Q, PED+PCP, "EPOCA_DE_COMPRAR: '#eab308', VENCIDO: '#dc2626', AGUARDANDO: 'transparent',", "EPOCA_DE_COMPRAR: '#ca8a04', VENCIDO: '#dc2626', AGUARDANDO: 'transparent',"),
 ('M6 aguardando opaco', Q, PED+PCP+EXE, "EPOCA_DE_COMPRAR: '#eab308', VENCIDO: '#dc2626', AGUARDANDO: 'transparent',", "EPOCA_DE_COMPRAR: '#eab308', VENCIDO: '#dc2626', AGUARDANDO: '#9ca3af',"),
 ('M7 tarefa sem a epoca', Q, PED+EXE, ": p.status === 'COMPRADO' ? 'COMPRADO' : epocaDeComprar(p, hoje) ? 'EPOCA_DE_COMPRAR' : 'AGUARDANDO'", ": p.status === 'COMPRADO' ? 'COMPRADO' : 'AGUARDANDO'"),
 ('M8 celula do pcp sem a funcao', C, PCP, "style={{ ...estiloDoEstado(e), ...tamanhoDoEstado(categorias.length), cursor", "style={{ background: COR_NO_PCP[e], ...tamanhoDoEstado(categorias.length), cursor"),
 ('M9 material sem a funcao', G, PED+EXE, "style={{ ...umaLinha, cursor: 'pointer', ...estiloDoEstado(t.cor) }}", "style={{ ...umaLinha, cursor: 'pointer' }}"),
 ('M10 impressao sem a borda do aguardando', C, PED, "\n  .pcp-folha [data-estado=\"AGUARDANDO\"] { color: #374151 !important; border-color: #374151 !important; }", ""),
 ('M11 legenda do pcp sem o aguardando', C, PCP, "'EPOCA_DE_COMPRAR', 'VENCIDO', 'AGUARDANDO'] as const).map", "'EPOCA_DE_COMPRAR', 'VENCIDO'] as const).map"),
 ('M12 legenda dos pedidos fora da funcao', G, PED, "style={{ ...legenda, ...estiloDoEstado(e) }}", "style={{ ...legenda }}"),
 # 26/12/2026: a troca de nomes (o quadro é Pedidos, módulo orders; a agenda é PCP, módulo pcp)
 ('T1 quadro aberto pelo modulo pcp', PG, PCP, "const podeVer = canView(MODULES.ORDERS)", "const podeVer = canView(MODULES.PCP)"),
 ('T2 agenda aberta pelo modulo orders', PP, PED, "const podeVer = canView(MODULES.PCP)", "const podeVer = canView(MODULES.ORDERS)"),
 ('T3 rota do quadro pelo modulo pcp', AP, PCP+PED, "if (!(await podeVerModulo(chamador, MODULES.ORDERS))) return res.status(403)", "if (!(await podeVerModulo(chamador, MODULES.PCP))) return res.status(403)"),
 ('T4 rota da agenda pelo modulo orders', I, PED, "if (!(await podeVerModulo(chamador, MODULES.PCP))) return res.status(403)", "if (!(await podeVerModulo(chamador, MODULES.ORDERS))) return res.status(403)"),
 ('T5 prazos pelo modulo pcp', APZ, PCP, "if (!(await podeEditarModulo(caller as ChamadorAutorizado, MODULES.ORDERS)))", "if (!(await podeEditarModulo(caller as ChamadorAutorizado, MODULES.PCP)))"),
 ('T7 agenda com o titulo antigo', PP, PED, "<Layout title=\"PCP\" subtitle=", "<Layout title=\"Pedidos\" subtitle="),
 ('T8 quadro com o titulo antigo', PG, PCP, "<Layout title=\"Pedidos\" subtitle=", "<Layout title=\"PCP\" subtitle="),
 ('T9 redirecionamento antigo', CFG, PED, "{ source: '/compras/pedidos', destination: '/producao/pcp', permanent: false }", "{ source: '/compras/pedidos', destination: '/producao/pedidos', permanent: false }"),
 ('T10 aba do quadro com o nome antigo', C, PCP, "{ key: 'pcp', label: 'Quadro', children:", "{ key: 'pcp', label: 'PCP', children:"),
 # 26/12/2026: todas as categorias, o "—" da categoria que a obra não usa e o relatório por família
 ('U1 toda categoria se aplica', Q, PED+EXE, ": (o.categoriasComMaterial === null || o.categoriasComMaterial.includes(categoria) || !!r) && !semTipo,", ": true,"),
 ('U2 o registrado deixa de valer', Q, PED, ": (o.categoriasComMaterial === null || o.categoriasComMaterial.includes(categoria) || !!r) && !semTipo,", ": (o.categoriasComMaterial === null || o.categoriasComMaterial.includes(categoria)) && !semTipo,"),
 ('U3 o que nao se aplica entra na conta', Q, PED+PCP, "        if (!c.seAplica) continue\n", ""),
 ('U4 tarefa do que nao se aplica', Q, PED, "    if (!p.seAplica) return fora\n", ""),
 ('U5 colunas so as usadas', SV, PCP+PED, "    return categorias.map((c) => c.chave)\n}", "    return categorias.filter((c) => c.usada).map((c) => c.chave)\n}"),
 ('U6 item sem calculo nao anula a lista', S, PED, "if (semCalculo.has(venda) || nums.some((n) => !categoriasDoNumero.has(n))) continue", "if (nums.some((n) => !categoriasDoNumero.has(n))) continue"),
 ('U7 categoria vazia conta como usada', S, PED, "for (const c of r.categorias.filter((x) => x.materiais.length > 0)) {", "for (const c of r.categorias) {"),
 ('U8 falha vira lista vazia', S, PED, "        } catch {\n            // a leitura que falha", "        } catch {\n            categoriasDoNumero.set(Number(orc.numero), new Set())\n            // a leitura que falha"),
 ('U9 material sem a familia', S, PED, "materiais.push({ ...m, origem: `IA-${orc.numero}`, familia: orc.familia ?? null, produto,", "materiais.push({ ...m, origem: `IA-${orc.numero}`, familia: null, produto,"),
 ('U10 relatorio so pelo pcp', A, PED, "if (!(await podeVerModulo(chamador, MODULES.PCP)) && !(await podeVerModulo(chamador, MODULES.ORDERS)))", "if (!(await podeVerModulo(chamador, MODULES.PCP)))"),
 ('U11 sem o traco', C, PCP, "if (!c.seAplica) return <span", "if (false) return <span"),
 ('U12 tudo sem familia', RC, PCP, "const chave = x.familia ?? SEM_FAMILIA", "const chave = SEM_FAMILIA"),
 ('U13 sem familia nao por ultimo', RC, PCP, "return [...grupos.values()].sort((a, b) => (a.chave === SEM_FAMILIA ? 1 : 0) - (b.chave === SEM_FAMILIA ? 1 : 0))", "return [...grupos.values()].reverse()"),
 ('U14 uma familia nao abre sozinha', RC, PCP, "const escolhida = familia ?? (grupos.length === 1 ? grupos[0].chave : null)", "const escolhida = familia"),
 ('U15 sem todas as familias', RC, PCP, "{grupos.length > 1 && botao(TODAS_AS_FAMILIAS", "{false && botao(TODAS_AS_FAMILIAS"),
 ('U17 exemplo sem a lista da obra 10', EX, EXE, "categoriasComMaterial: n === 10 ? colunasDaObra10() : [...CATEGORIAS_DAS_OBRAS[n]],", "categoriasComMaterial: n === 10 ? null : [...CATEGORIAS_DAS_OBRAS[n]],"),
 ('U18 rotulo da familia ignorado', RC, PCP, "rotuloDe.get(chave) ?? chave", "chave"),
 # 26/12/2026: o fim da produção manual, a borda direita e as ações no pop-up
 ('W1 o manual ignorado no cronograma', D, PCP, "fimProducao: manual ?? calculado,", "fimProducao: calculado,"),
 ('W2 nunca manual', D, PCP, "fimProducaoManual: manual !== null,", "fimProducaoManual: false,"),
 ('W3 aceita um dia depois da entrega', D, PCP, "return fim > entrega", "return fim > diasAntes(entrega, -1)"),
 ('W4 recusa o proprio dia da entrega', D, PCP, "return fim > entrega", "return fim >= entrega"),
 ('W5 aceita campo a mais', D, PCP, "if (extras.length) return { ok: false, erro: `Campo não aceito: ${extras.join(', ')}.` }\n    if (typeof c.vendaId !== 'string' || !UUID.test(c.vendaId)) return { ok: false, erro: 'A venda (vendaId) é obrigatória.' }\n    if (c.data === null)", "if (false) return { ok: false, erro: `Campo não aceito: ${extras.join(', ')}.` }\n    if (typeof c.vendaId !== 'string' || !UUID.test(c.vendaId)) return { ok: false, erro: 'A venda (vendaId) é obrigatória.' }\n    if (c.data === null)"),
 ('W6 aceita a data fora da forma', D, PCP, "typeof c.data === 'string' && /^\\d{4}-\\d{2}-\\d{2}$/.test(c.data) ? dataValida(c.data) : null", "dataValida(c.data)"),
 ('W7 ordena pela entrega', Q, PED, "a.cron.fimProducao.localeCompare(b.cron.fimProducao) || ", ""),
 ('W8 o montador ignora o manual', Q, PED+PCP, "cronogramaDaObra(o.entrega, o.diasInstalacao, o.fimProducaoManual) }))", "cronogramaDaObra(o.entrega, o.diasInstalacao, null) }))"),
 ('W9 o calendario ignora o manual', D, PCP, "cronogramaDaObra(o.entrega, o.diasInstalacao, o.fimProducaoManual).fimProducao", "cronogramaDaObra(o.entrega, o.diasInstalacao, null).fimProducao"),
 ('W10 o servidor ignora a pcp_obra', S, PED, "fimProducaoManual: fins.fins.get(o.vendaId) ?? null", "fimProducaoManual: null"),
 ('W11 a pcp_obra sem o tenant', S, PED, ".from('pcp_obra').select('sale_id, fim_producao_manual, producao_finalizada_em, producao_finalizada_por').eq('tenant_id', tenantId)", ".from('pcp_obra').select('sale_id, fim_producao_manual, producao_finalizada_em, producao_finalizada_por')"),
 ('W12 sem a pcp_obra vira 502', S, PED, "        if (ehEstruturaAusente(error)) return { estrutura: false, fins: new Map(), finalizadas: new Map() }\n", ""),
 ('W13 sem o aviso do fim manual', S, PED, "    if (!fins.estrutura) avisos.push(AVISO_FIM_MANUAL_SEM_ESTRUTURA)\n", ""),
 ('W14 grava depois da entrega', S, PED, "        if (recusa) return { estrutura: true, recusa }\n", ""),
 ('W15 a estrutura do fim sempre verdadeira', S, PED, "instalacao: obras.instalacao, fimManual: fins.estrutura, finalizacao: fins.estrutura },", "instalacao: obras.instalacao, fimManual: true, finalizacao: fins.estrutura },"),
 ('W16 o fim pelo modulo pcp', APF, PED, "MODULES.ORDERS", "MODULES.PCP"),
 ('W17 o fim sem a gravacao ausente', S, PED, "    }, { onConflict: 'tenant_id,sale_id' })\n    if (error) {\n        if (ehEstruturaAusente(error)) return { estrutura: false }\n        throw new FalhaNaLeituraDoPcp('pcp_obra', error.message)\n    }\n    return { estrutura: true }\n}", "    }, { onConflict: 'tenant_id,sale_id' })\n    if (error) {\n        throw new FalhaNaLeituraDoPcp('pcp_obra', error.message)\n    }\n    return { estrutura: true }\n}"),
 ('AD20 finalizar sem a gravacao ausente', S, PED, "        if (ehEstruturaAusente(error)) return { estrutura: false }\n        throw new FalhaNaLeituraDoPcp('pcp_obra', error.message)\n    }\n    return { estrutura: true, em }", "        throw new FalhaNaLeituraDoPcp('pcp_obra', error.message)\n    }\n    return { estrutura: true, em }"),
 ('W18 a acao so pelo pcp', I, PED, "if (!pcp && !pedidos)", "if (!pcp)"),
 ('W19 a acao so pelos pedidos', I, PED, "if (!pcp && !pedidos)", "if (!pedidos)"),
 ('W20 o quadro pela entrega', C, PCP, "a.fimProducao.localeCompare(b.fimProducao) || a.entrega", "a.entrega"),
 ('W21 sem a marca manual', C, PCP, "{v.fimProducaoManual && <span data-marca-manual", "{false && <span data-marca-manual"),
 ('W22 alterar sem a estrutura', C, PCP, "const podeMudarFim = dados.podeEditar && dados.estrutura.fimManual", "const podeMudarFim = dados.podeEditar"),
 ('W23 sem voltar a calculada', C, PCP, "{venda.fimProducaoManual && (", "{false && ("),
 ('W24 pop-up sem as acoes', C, PCP, "podeAgir={dados.podeEditar && dados.estrutura.pedidos}", "podeAgir={false}"),
 ('W25 o fim sem fechar o pop-up', C, PCP, "if (e) setErro(e); else aoFechar()", "if (e) setErro(e)"),
 ('W26 a rota do fim errada', PG, PCP, "'/api/producao/pcp/fim-da-producao'", "'/api/producao/pcp/fim'"),
 ('W27 o fim sem reler', PG, PCP, "Falha ao gravar o fim da produção (${r.status}).`\n            await carregar()\n", "Falha ao gravar o fim da produção (${r.status}).`\n"),
 ('W28 o exemplo ignora os fins', EX, EXE, "fimProducaoManual: fins[id(n)] ?? null,", "fimProducaoManual: null,"),
 ('W29 o exemplo sem a recusa', EX, EXE, "return recusa ? { ok: false, erro: recusa } :", "return false ? { ok: false, erro: recusa } :"),
 ('W30 o painel sem o manual', PD, PCP, "{c.fimProducaoManual ? ' (manual)' : ''}", "{''}"),
 ('W31 o modo exemplo nao guarda o fim', MX, EXE, "const novo = { ...estado, fins: r.fins }", "const novo = { ...estado }"),
 ('X1 a largura sem dividir igual', C, PCP, "return Math.floor((LARGURA_UTIL_DO_A4_PAISAGEM - SOMA_DA_DIREITA) / Math.max(1, quantas))", "return Math.ceil((LARGURA_UTIL_DO_A4_PAISAGEM - SOMA_DA_DIREITA) / Math.max(1, quantas))"),
 ('X2 a categoria com largura fixa', C, PCP, "key: `cat-${cat}`, width: largura,", "key: `cat-${cat}`, width: 68,"),
 ('X3 o botao sem altura fixa', C, PCP, "height: ALTURA_DO_ESTADO, margin: '0 auto',", "margin: '0 auto',"),
 ('X4 o botao sem o tamanho', C, PCP, "style={{ ...estiloDoEstado(e), ...tamanhoDoEstado(categorias.length), cursor: 'pointer' }}", "style={{ ...estiloDoEstado(e), cursor: 'pointer' }}"),
 ('X5 os rotulos antigos da direita', C, PCP, "export const COLUNAS_DA_BORDA_DIREITA = ['Finalização da produção'] as const", "export const COLUNAS_DA_BORDA_DIREITA = ['Fim da produção'] as const"),
 ('X6 a consolidacao normaliza a caixa', RC, PCP+EXE, "const chave = JSON.stringify([m.codigo, m.unidade])", "const chave = JSON.stringify([m.codigo.toUpperCase().trim(), m.unidade])"),
 ('X7 a consolidacao ignora a unidade', RC, PCP+EXE, "const chave = JSON.stringify([m.codigo, m.unidade])", "const chave = JSON.stringify([m.codigo])"),
 ('X8 a consolidacao nao soma', RC, PCP+EXE, "l.quantidade = arredondar(l.quantidade + m.quantidade)", "l.quantidade = m.quantidade"),
 ('X9 a parcela repetida nao soma', RC, PCP, "if (p) p.quantidade = arredondar(p.quantidade + m.quantidade); else", "if (p) p.quantidade = m.quantidade; else"),
 ('X10 a familia repetida', RC, PCP, "if (!l.familias.includes(familia)) l.familias.push(familia)", "l.familias.push(familia)"),
 ('X11 as parcelas fora de ordem', RC, PCP+EXE, "    for (const l of porChave.values()) l.parcelas.sort(pelaOrigem)\n", ""),
 ('X12 os blocos fora de ordem', RC, PCP, "return [...blocos.values()].sort(pelaOrigem)", "return [...blocos.values()]"),
 ('X13 a ordem pelo texto', RC, PCP, "return m ? Number(m[1]) : Number.POSITIVE_INFINITY }", "return m ? Number(m[1].slice(0, 1)) : Number.POSITIVE_INFINITY }"),
 ('X14 por precificacao sem o produto', RC, PCP, "b = { origem: m.origem, produto: m.produto ?? null, materiais: [] }", "b = { origem: m.origem, produto: null, materiais: [] }"),
 ('X15 o servidor sem o produto', S, PED, "familia: orc.familia ?? null, produto, parte:", "familia: orc.familia ?? null, produto: null, parte:"),
 ('X16 a visao padrao por precificacao', RC, PCP, "useState<Visao>('CONSOLIDADO')", "useState<Visao>('POR_PRECIFICACAO')"),
 # 26/12/2026: o cliente à esquerda, a zebra, as datas centradas, os dias úteis com o padrão de 5, e as colunas de portas
 ('Y1 o cliente a direita', C, PCP, "key: 'cliente', width: LARGURA_DA_DIREITA.cliente, fixed: 'left',", "key: 'cliente', width: LARGURA_DA_DIREITA.cliente, fixed: 'right',"),
 ('Y2 sem a zebra', C, PCP, "rowClassName={(_, i) => (i % 2 === 1 ? 'pcp-linha-ofuscada' : 'pcp-linha-clara')}", "rowClassName={() => 'pcp-linha-clara'}"),
 ('Y3 a zebra com cor fixa', C, PCP, "tr.pcp-linha-ofuscada > td { background: var(--bg-page) !important; }", "tr.pcp-linha-ofuscada > td { background: #0a1628 !important; }"),
 ('Y4 cabecalho a esquerda', C, PCP, "const CABECALHO_CENTRADO = () => ({ style: { padding: 3, textAlign: 'center' as const } })", "const CABECALHO_CENTRADO = () => ({ style: { padding: 3 } })"),
 ('Y6 a producao com o ano', C, PCP, "<span data-data-do-fim=\"\" style={FONTE_DAS_DATAS}>{dataBR(v.fimProducao).slice(0, 5)}</span>", "<span data-data-do-fim=\"\" style={FONTE_DAS_DATAS}>{dataBR(v.fimProducao)}</span>"),
 ('Y7 o lapis no fluxo', C, PCP, "style={{ position: 'absolute', top: 1, right: 1, padding: '0 2px',", "style={{ padding: '0 2px',"),
 ('Y8 sem a marca do padrao', C, PCP, "{!v.fimProducaoManual && v.instalacaoPadrao && <span data-instalacao-padrao", "{false && <span data-instalacao-padrao"),
 ('Y9 o padrao de 4 dias', D, PCP+PED, "export const DIAS_DE_INSTALACAO_PADRAO = 5", "export const DIAS_DE_INSTALACAO_PADRAO = 4"),
 ('Y10 o domingo e util', D, PCP+PED, "return d === 0 || d === 6", "return d === 6"),
 ('Y11 o padrao como informado', D, PCP+PED, "instalacaoPadrao: !informado,", "instalacaoPadrao: false,"),
 ('Y12 a porta nv fora', 'src/utils/pcp/colunas-de-portas.ts', PCP+PED+PORTAS, "PORTA_INTERNA: ['PORTA_INTERNA_MJ', 'PORTA_INTERNA_NV'],", "PORTA_INTERNA: ['PORTA_INTERNA_MJ'],"),
 ('Y13 a porta adivinhada pelo nome', 'src/utils/pcp/colunas-de-portas.ts', PCP+PED+PORTAS, "    for (const c of COLUNAS_DE_PORTA) if (FAMILIAS_DA_COLUNA_DE_PORTA[c.chave].includes(familia)) return c.chave\n    return null", "    for (const c of COLUNAS_DE_PORTA) if (FAMILIAS_DA_COLUNA_DE_PORTA[c.chave].includes(familia)) return c.chave\n    return familia.toUpperCase().includes('PORTA') ? 'PORTA_INTERNA' : null"),
 ('Y14 a porta sem tipo vira traco', Q, PED+PCP, "const semTipo = ehColunaDePorta(categoria) && o.portasSemTipo.length > 0", "const semTipo = false && o.portasSemTipo.length > 0"),
 ('Y15 a coluna de porta le todas as familias', S, PED, "                if (colunaDeExibicao(cat, orc.familia ?? null).coluna !== categoria) continue\n", ""),
 ('Y16 a porta continua uma coluna', SV, PCP+PED, "return categoriasDeExibicao(((cat.data ?? [])", "return (((cat.data ?? [])"),
 ('Y17 a porta sem tipo nao e nomeada', S, PED, "if (e.coluna) colunas.add(e.coluna); else semTipoDoNumero.set(Number(orc.numero), [orc.familia ?? 'sem família'])", "if (e.coluna) colunas.add(e.coluna)"),
 ('Y18 a recusa vira estado', C, PCP, "if (c.recusa) return <span data-celula-do-pcp", "if (false) return <span data-celula-do-pcp"),
 ('Y19 o exemplo sem portas internas', EX, EXE, "familia: 'PORTA_INTERNA_MJ', origem: 'IA-904'", "familia: 'PORTA_X', origem: 'IA-904'"),
 ('Y20 o rotulo antigo na agenda', G, PED, "{ chave: 'entrega', titulo: 'Finalização da obra', largura: '22%' },", "{ chave: 'entrega', titulo: 'Entrega', largura: '22%' },"),
 ('Y21 a palavra do cabecalho quebra', C, PCP, "<span data-palavra-do-cabecalho=\"\" style={{ whiteSpace: 'nowrap' }}>", "<span data-palavra-do-cabecalho=\"\">"),
 ('Y22 o cabecalho em caixa alta', C, PCP, "text-align: center !important; text-transform: none !important;", "text-align: center !important;"),
 ('Y23 a acabamentos inteira', C, PCP, "(p.length > 10 ? `${p.slice(0, 6)}.` : p)", "p"),
 ('Y24 sem o rotulo curto na coluna estreita', C, PCP, "@container (max-width: 66px) { .pcp-folha .pcp-rotulo-cheio { display: none; }", "@container (max-width: 1px) { .pcp-folha .pcp-rotulo-cheio { display: none; }"),
 # 26/12/2026: o traço, o ADICIONAL (o item livre), o Marco em Portas internas e a coluna da obra que saiu
 ('Z1 o adicional sem item se aplica', Q, PED+PCP, "seAplica: categoria === CATEGORIA_ADICIONAL ? !!o.adicional :", "seAplica: categoria === CATEGORIA_ADICIONAL ? true :"),
 ('Z2 o adicional conta do fim da producao', Q, PED+PCP, "const m = adicional ? marcosDoAdicional(adicional, prazoDe.get(categoria), hoje) :", "const m = false ? marcosDoAdicional(adicional, prazoDe.get(categoria), hoje) :"),
 ('Z3 o recebimento vazio sem a compra', Q, PED, "recebimento: marcoNaData(item.limiteRecebimento ?? item.limiteCompra, hoje),", "recebimento: item.limiteRecebimento ? marcoNaData(item.limiteRecebimento, hoje) : { estado: 'SEM_PRAZO' },"),
 ('Z4 o adicional sem a cotacao', Q, PED, "cotacao: cotacao !== null && cotacao !== undefined ? marcoNaData(diasAntes(item.limiteCompra, cotacao), hoje) : { estado: 'SEM_PRAZO' },", "cotacao: { estado: 'SEM_PRAZO' },"),
 ('Z5 a descricao fora da celula', Q, PED+PCP, "descricao: adicional?.descricao ?? null,", "descricao: null,"),
 ('Z6 a acao sem item passa', S, PED, "    if (acao.categoria === CATEGORIA_ADICIONAL && !linha) return { estrutura: true, recusa: RECUSA_DO_ADICIONAL_SEM_ITEM }\n", ""),
 ('Z7 o adicional grava o status', S, PED, "descricao: item.descricao, limite_compra: item.limiteCompra, limite_recebimento: item.limiteRecebimento,", "descricao: item.descricao, limite_compra: item.limiteCompra, limite_recebimento: item.limiteRecebimento, status: 'ABERTO',"),
 ('Z8 o adicional sem conferir a obra', S, PED, "    if (!(await ehObraDoTenant(tenantId, vendaId))) return { estrutura: true, recusa: 'A venda não é uma obra efetivada desta empresa.' }\n    const { error } = await db().from('pcp_pedido_de_compra').upsert({\n        tenant_id: tenantId, sale_id: vendaId, categoria_chave: CATEGORIA_ADICIONAL,", "    const { error } = await db().from('pcp_pedido_de_compra').upsert({\n        tenant_id: tenantId, sale_id: vendaId, categoria_chave: CATEGORIA_ADICIONAL,"),
 ('Z9 o adicional nao e lido', S, PED, "adicional: registros.adicionais.get(o.vendaId) ?? null,", "adicional: null,"),
 ('Z10 a rota do adicional so pelo pcp', 'src/pages/api/compras/pedidos/adicional.ts', PED, "if (!pcp && !pedidos)", "if (!pcp)"),
 ('Z11 o adicional sem teto', D, PCP, "if (descricao.length > TAMANHO_MAXIMO_DO_ADICIONAL) return", "if (false) return"),
 ('Z12 o recebimento antes da compra', D, PCP, "if (limiteRecebimento < limiteCompra) return", "if (false) return"),
 ('Z13 o adicional sem o mais', C, PCP, "—{dados.podeEditar && dados.estrutura.pedidos && (", "—{false && ("),
 ('Z14 o adicional sem o item no pop-up', C, PCP, "{aberta.categoria === CATEGORIA_ADICIONAL && (", "{false && ("),
 ('Z15 o adicional em outra rota', PG, PCP, "'/api/compras/pedidos/adicional'", "'/api/compras/pedidos/adicionais'"),
 ('Z16 o marco fora de portas internas', 'src/utils/pcp/colunas-de-portas.ts', PCP+PED+PORTAS, "    if (categoria === CATEGORIA_MARCO) return { coluna: 'PORTA_INTERNA' }\n", ""),
 ('Z17 o marco continua coluna', 'src/utils/pcp/colunas-de-portas.ts', PCP+PED+PORTAS, "if (c.chave === CATEGORIA_MARCO) return temPorta ? [] :", "if (c.chave === CATEGORIA_MARCO) return temPorta ? [c] :"),
 ('Z18 portas internas sem o marco', 'src/utils/pcp/colunas-de-portas.ts', PCP+PED+PORTAS, "if (coluna === 'PORTA_INTERNA') return [CATEGORIA_PORTA, CATEGORIA_MARCO]", "if (coluna === 'PORTA_INTERNA') return [CATEGORIA_PORTA]"),
 ('Z19 a parte trocada', 'src/utils/pcp/colunas-de-portas.ts', PCP+PED+PORTAS+EXE, "(categoria === CATEGORIA_MARCO ? 'Marco' : 'Porta')", "(categoria === CATEGORIA_MARCO ? 'Porta' : 'Marco')"),
 ('Z20 o relatorio sem a parte', RC, PCP, "const comParte = linhas.some((m) => !!m.parte)", "const comParte = false"),
 ('Z21 o exemplo com todas as categorias', EX, EXE, "categoriasComMaterial: n === 10 ? colunasDaObra10() : [...CATEGORIAS_DAS_OBRAS[n]],", "categoriasComMaterial: n === 10 ? colunasDaObra10() : null,"),
 ('Z22 o exemplo sem o adicional', EX, EXE, "adicional: adicionais[id(n)] ?? null,", "adicional: null,"),
 ('Z23 o exemplo age sem item', EX, EXE, "    if (acao.categoria === CATEGORIA_ADICIONAL && !adicionais[acao.vendaId]) return { ok: false, erro: RECUSA_DO_ADICIONAL_SEM_ITEM }\n", ""),
 ('Z24 o adicional nao le a descricao', S, PED, "if (String(l.categoria_chave) === CATEGORIA_ADICIONAL && typeof l.descricao === 'string' && compra) {", "if (false) {"),
 ('AA1 o perfil abre o de materiais', PDU, PCP, "if (categoria === 'PERFIL') return { tipo: 'barras'", "if (categoria === 'PERFIL') return { tipo: 'materiais'"),
 ('AA2 o adicional sem a recusa', PDU, PCP, "    if (categoria === CATEGORIA_ADICIONAL) return { recusa: RECUSA_DO_PDF_DO_ADICIONAL }\n", ""),
 ('AA3 o vidro como componente', PDU, PCP, "    if (categoria === 'VIDRO') return { tipo: 'materiais', titulo: 'Compra de vidros', nota: NOTA_DA_COMPRA_DE_VIDROS }\n", ""),
 ('AA4 a familia de um so agrupa', PDU, PCP+EXE, "if (ps.length === 1) return individual(ps[0], `familia:${f}`, rotulo, clienteDaObra)", "if (ps.length === 0) return individual(ps[0], `familia:${f}`, rotulo, clienteDaObra)"),
 ('AA5 o sem familia agrupa', PDU, PCP, "for (const p of precificacoes) if (p.familia) porFamilia.set(p.familia,", "for (const p of precificacoes) porFamilia.set(p.familia ?? 'sem familia',"),
 ('AA6 o cliente da obra ignorado', PDU, PCP, "cliente: p.cliente ?? clienteDaObra ?? ''", "cliente: p.cliente ?? ''"),
 ('AA7 o rotulo sem o total do pedido', PDU, PCP+EXE, "— ${pdf.titulo} (total do pedido)`", "— ${pdf.titulo}`"),
 ('AA8 o agrupado sem os ids', PDU, PCP+EXE, "agrupado: { ids: ps.map((p) => p.orcamentoId) }", "agrupado: { ids: [ps[0].orcamentoId] }"),
 ('AA9 o exemplo liga o botao', PDFC, PCP+EXE, "disabled={!pdfReal}", "disabled={false}"),
 ('AA10 a folha sempre de materiais', PDFC, PCP, "return pdf.tipo === 'barras' ? <BarrasDoPedidoDoOrcamento {...comum} /> : <RelatorioDeMateriais {...comum} />", "return <RelatorioDeMateriais {...comum} />"),
 ('AA11 a folha sem o agrupado', PDFC, PCP, "agrupado: botao.agrupado ?? undefined", "agrupado: undefined"),
 ('AA12 o consolidado abre direto', PDFC, PCP, "const [consolidado, setConsolidado] = useState(false)", "const [consolidado, setConsolidado] = useState(true)"),
 ('AA13 o adicional le os materiais', PDFC, PCP, "        if (recusa) return\n", ""),
 ('AA14 o exemplo sem a frase', PDFC, PCP+EXE, "{!pdfReal && botoes.length > 0 &&", "{false &&"),
 ('AA15 a precificacao sem material entra', S, PED, "if (materiais.length > antes) {", "if (true) {"),
 ('AA16 o numero exibido ignorado', S, PED, "numero: exibidos.get(orc.id) ?? String(orc.numero)", "numero: String(orc.numero)"),
 ('AA17 a falha do numero derruba', S, PED, "} catch { /* o número próprio */ }", "} finally { /* o número próprio */ }"),
 ('AA18 a pagina do exemplo com o pdf real', PG, EXE, "pdfReal={false}", "pdfReal={true}"),
 ('AA19 o recolhivel comeca aberto', PDFC, PCP, "const [porPrecificacao, setPorPrecificacao] = useState(false)", "const [porPrecificacao, setPorPrecificacao] = useState(true)"),
 ('AA20 sem os botoes por precificacao', PDFC, PCP, "{porPrecificacao && <div", "{false && <div"),
 ('AB1 o pcp nao abre', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, " || (await podeVerModulo(c, MODULES.PCP))", ""),
 ('AB2 qualquer um entra pela obra', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, "    if (!vePedidos) return autorizarNoOrcamentista(c, res, 'ver', MODULO_DO_ORCAMENTISTA)\n", ""),
 ('AB3 o orcamentista com a secao desligada', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, "if ((await podeVerModulo(c, MODULO_DO_ORCAMENTISTA)) && (await secaoLigada(c.tenant_id))) return c", "if (await podeVerModulo(c, MODULO_DO_ORCAMENTISTA)) return c"),
 ('AB4 a obra sem conferir', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, "        if (await orcamentosEmObrasDoTenant(c.tenant_id, ids)) return c\n", "        return c\n"),
 ('AB5 o orcamento de outro tenant', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, "select('id, numero').eq('tenant_id', tenantId).in('id', unicos)", "select('id, numero').in('id', unicos)"),
 ('AB6 o apagado vale', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, ".in('id', unicos).is('deleted_at', null)", ".in('id', unicos)"),
 ('AB7 basta um dos ids', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, "    if (orcs.length !== unicos.length) return false\n", ""),
 ('AB8 o produto de outro tenant', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, "select('id, code').eq('tenant_id', tenantId)", "select('id, code')"),
 ('AB9 a venda de outro tenant', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, "select('id').eq('tenant_id', tenantId).in('id', [...new Set(itens.map((x) => x.sale_id))])", "select('id').in('id', [...new Set(itens.map((x) => x.sale_id))])"),
 ('AB10 a venda nao efetivada vale', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, ".eq('status', 'COMPLETED').eq('is_active', true)", ".eq('is_active', true)"),
 ('AB11 a venda inativa vale', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, ".eq('status', 'COMPLETED').eq('is_active', true).not('budget_id', 'is', null)", ".eq('status', 'COMPLETED').not('budget_id', 'is', null)"),
 ('AB12 basta um codigo em obra', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, "return codigos.every((c) => emObra.has(c))", "return codigos.some((c) => emObra.has(c))"),
 ('AB13 a falha do elo vira 200', 'src/lib/atendimentos-ia/acesso-pelos-pedidos.ts', PDFS, "        res.status(502).json({ error: FRASE_DA_LEITURA_DO_ELO })\n        return null\n", "        return c\n"),
 ('AB14 o agrupado confere so o primeiro', 'src/pages/api/atendimentos-ia/relatorios-agrupados.ts', PDFS, "chamadorDosRelatoriosIA(req, res, ids)", "chamadorDosRelatoriosIA(req, res, ids.slice(0, 1))"),
 ('AB15 as barras sem o acesso pelos pedidos', 'src/pages/api/atendimentos-ia/orcamentos/[id]/barras-do-pedido.ts', PDFS, "chamadorDosRelatoriosIA(req, res, [id])", "chamadorDosRelatoriosIA(req, res, [])"),
 ('AC1 a tabela da tela sem a primeira linha', 'src/page-parts/atendimentos-ia/relatorio-na-tela.component.tsx', NT, "{b.linhas.map((l, i) => (", "{b.linhas.slice(1).map((l, i) => ("),
 ('AC2 o tom do paragrafo perdido', 'src/page-parts/atendimentos-ia/relatorio-na-tela.component.tsx', NT, "data-paragrafo-na-tela={b.tom}", "data-paragrafo-na-tela=\"normal\""),
 ('AC3 o grupo comeca aberto', 'src/page-parts/atendimentos-ia/relatorio-na-tela.component.tsx', NT, "const [aberto, setAberto] = useState(false)", "const [aberto, setAberto] = useState(true)"),
 ('AC4 o pdf sem a classe da impressao', 'src/page-parts/atendimentos-ia/relatorio-na-tela.component.tsx', NT, "    document.body.classList.add(CLASSE_DA_IMPRESSAO)\n", ""),
 ('AC5 o pdf sem marcar o relatorio', 'src/page-parts/atendimentos-ia/relatorio-na-tela.component.tsx', NT, "    elemento.setAttribute('data-imprimindo', '')\n", ""),
 ('AC6 o titulo nao volta', 'src/page-parts/atendimentos-ia/relatorio-na-tela.component.tsx', NT, "        document.title = tituloDeAntes\n", ""),
 ('AC7 o relatorio impresso escuro', 'src/page-parts/atendimentos-ia/relatorio-na-tela.component.tsx', NT, ".relatorio-na-tela, .relatorio-na-tela * { background: #fff !important;", ".relatorio-na-tela, .relatorio-na-tela * { background: #0a1628 !important;"),
 ('AC8 o cabecalho da tabela nao repete', 'src/page-parts/atendimentos-ia/relatorio-na-tela.component.tsx', NT, ".relatorio-na-tela thead { display: table-header-group; }", ".relatorio-na-tela thead { display: table-row-group; }"),
 ('AC9 o recolhido nao sai no pdf', 'src/page-parts/atendimentos-ia/relatorio-na-tela.component.tsx', NT, "  .relatorio-na-tela .rnt-recolhido { display: block !important; }\n", ""),
 ('AC10 o cabecalho sem o cliente', 'src/page-parts/atendimentos-ia/relatorio-em-folha.component.tsx', NT, ": `Orçamento ${numero} — ${cliente}`", ": `Orçamento ${numero}`"),
 ('AC11 o nome do arquivo de outro tipo', 'src/page-parts/atendimentos-ia/relatorio-em-folha.component.tsx', NT, "m.nomeDoRelatorio(tipoDoArquivo, numero, cliente)", "m.nomeDoRelatorio('materiais', numero, cliente)"),
 ('AC12 o documento sem o agrupado', 'src/page-parts/atendimentos-ia/relatorio-em-folha.component.tsx', NT+PCP, "documento(m, corpo.relatorio, !!doAgrupado)", "documento(m, corpo.relatorio, false)"),
 ('AC13 o total da categoria some', 'src/lib/atendimentos-ia/relatorios-em-pdf.ts', NT, "        blocos.push(paragrafo(textoDoTotal(`Total de ${cat.rotulo}`, cat.total)))\n", ""),
 ('AC14 o bloco do codigo sem o cabe', 'src/lib/atendimentos-ia/relatorios-em-pdf.ts', NT, "tom: 'normal', cabe: 20 }", "tom: 'normal' }"),
 ('AC15 o quadro impresso escuro', C, PCP, "  html, body { background: #fff !important; }", "  html, body { background: var(--bg-page) !important; }"),
 ('AC16 o quadro sem repetir o cabecalho', C, PCP, "  .pcp-folha thead { display: table-header-group !important; }\n", ""),
 ('AC17 o pdf do quadro empilha', C, PCP, "className={imprimindo ? 'no-mobile-stack' : undefined}", "className={undefined}"),
 ('AC18 a zebra escura no pdf', C, PCP, "tr.pcp-linha-ofuscada > td { background: #f6f7f9 !important; }", "tr.pcp-linha-ofuscada > td { background: var(--bg-page) !important; }"),
 ('AC22 a zebra escura fora da tela', C, PCP, "@media screen {\n  /* a ZEBRA (26/12/2026", "@media all {\n  /* a ZEBRA (26/12/2026"),
 ('AC20 o botao volta a acessar pdf', PDU, PCP, "export const ROTULO_DO_BOTAO_DO_PDF = 'Ver relatório'", "export const ROTULO_DO_BOTAO_DO_PDF = 'Acessar PDF'"),
 ('AC21 os chips sem cor no pdf', C, PCP, "  .pcp-folha [data-estado], .pcp-folha [data-estado] * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }\n", ""),
 ('AD1 o quadro nao separa as finalizadas', Q, PCP+PED+EXE, "        if (!o.producaoFinalizada) { noQuadro.push(o); continue }", "        if (true) { noQuadro.push(o); continue }"),
 ('AD2 as finalizadas fora de ordem', Q, PCP, "    finalizadas.sort((a, b) => b.finalizada.em.localeCompare(a.finalizada.em))\n", ""),
 ('AD3 o recebido falta', Q, PCP+EXE, "c.seAplica && c.status !== 'RECEBIDO'", "c.seAplica"),
 ('AD4 o que nao se aplica falta', Q, PCP, "c.seAplica && c.status !== 'RECEBIDO'", "c.status !== 'RECEBIDO'"),
 ('AD5 a finalizacao aceita campo a mais', Q, PED, "    if (fora.length) return { ok: false, erro: `Campo não aceito: ${fora.join(', ')}.` }\n    if (typeof o.vendaId", "    if (typeof o.vendaId"),
 ('AD6 finalizar sem conferir a obra', S, PED, "    if (!(await ehObraDoTenant(tenantId, vendaId))) return { estrutura: true, recusa: 'A venda não é uma obra efetivada desta empresa.' }\n    const em = finalizada", "    const em = finalizada"),
 ('AD7 reabrir guarda quem finalizou', S, PED, "producao_finalizada_por: finalizada ? userId : null", "producao_finalizada_por: userId"),
 ('AD8 o quadro com as finalizadas', S, PED, "    const { noQuadro: obrasComCategorias, finalizadas } = separarFinalizadas(todas)", "    const { finalizadas } = separarFinalizadas(todas)\n    const obrasComCategorias = todas"),
 ('AD9 o nome de outra empresa', S, PED, "select('id, name').eq('tenant_id', tenantId)", "select('id, name')"),
 ('AD10 finalizar sem o editar dos pedidos', 'src/pages/api/producao/pcp/finalizar-producao.ts', PED, "    if (!(await podeEditarModulo(caller as ChamadorAutorizado, MODULES.ORDERS))) return res.status(403).json({ error: 'Sem permissão para editar os pedidos.' })\n", ""),
 ('AD11 o check sem editar', C, PCP, "const podeFinalizar = dados.podeEditar && !!dados.estrutura.finalizacao", "const podeFinalizar = !!dados.estrutura.finalizacao"),
 ('AD12 a confirmacao sem o que falta', C, PCP+EXE, "<span data-faltam=\"\">{fraseDasQueFaltam(faltam)}</span>", "<span data-faltam=\"\"></span>"),
 ('AD13 reabrir finaliza', C, PCP+EXE, "aoFinalizar(o.vendaId, false)", "aoFinalizar(o.vendaId, true)"),
 ('AD14 a pagina em outra rota', PG, PCP, "'/api/producao/pcp/finalizar-producao'", "'/api/producao/pcp/finalizar'"),
 ('AD15 o exemplo sem a finalizada', EX, EXE, "    return { [id(N_DA_OBRA_FINALIZADA)]: { em: `${diasAntes(hoje, 1)}T20:00:00.000Z`, por: 'Usuário do exemplo' } }", "    return {}"),
 ('AD16 o exemplo nao reabre', EX, EXE, "por: 'Você (exemplo)' } } : resto }", "por: 'Você (exemplo)' } } : finalizadas }"),
 ('AD17 o menu mostra o pcp', 'src/components/layout/nav.component.tsx', MENU, "module: MODULES.PCP, hidden: true },", "module: MODULES.PCP },"),
 ('AD18 a gaveta mostra o pcp', 'src/components/layout/mobile-more-drawer.component.tsx', MENU, "module: MODULES.PCP, hidden: true },", "module: MODULES.PCP },"),
 ('AD19 a leitura sem a finalizacao', S, PED, "if (typeof l.producao_finalizada_em === 'string' && l.producao_finalizada_em) finalizadas.set(", "if (false) finalizadas.set("),
 ('AE1 a caixa no pdf', C, PCP, "        ...(imprimindo ? [] : [{", "        ...(false ? [] : [{"),
 ('AE2 a regra nao esconde a caixa', C, PCP, "  .pcp-folha .pcp-coluna-finalizar { display: none !important; }\n", ""),
 ('AE3 cancelar nao desmarca', C, PCP, "const cancelar = () => { setConfirmando(false); setMarcada(false); setErro(null) }", "const cancelar = () => { setConfirmando(false); setErro(null) }"),
 ('AE4 marcar finaliza sem perguntar', C, PCP+EXE, "if (e.target.checked && !marcada) { setMarcada(true); setConfirmando(true) }", "if (e.target.checked && !marcada) { setMarcada(true); void aoFinalizar(venda.vendaId, true) }"),
 ('AE5 confirmar sem gravar', C, PCP+EXE, "        const r = await aoFinalizar(venda.vendaId, true)\n", "        const r = null as string | null\n"),
 ('AE6 a recusa some', C, PCP, "        if (r) { setErro(r); return }", "        if (r) { return }"),
 ('AE7 a pergunta sem o cliente', Q, PCP, "`Finalizar a produção da obra de ${cliente ?? 'cliente não informado'}?`", "'Finalizar a produção?'"),
 ('AE9 a largura da caixa no papel', C, PCP, "  .pcp-folha table:has(th.pcp-coluna-finalizar) colgroup col:last-child { width: 0 !important; }\n", ""),
 ('AE10 a caixa redonda', C, PCP, "height: 16px !important; border-radius: 3px !important;", "height: 16px !important; border-radius: 50% !important;"),
 ('AE11 marcada sem o verde', C, PCP, ".ant-checkbox-checked .ant-checkbox-inner { background: #16a34a !important; border-color: #16a34a !important; }", ".ant-checkbox-checked .ant-checkbox-inner { }"),
 ('AE8 a caixa sem editar', C, PCP, "render: (_: unknown, v: PedidoDaVenda) => podeFinalizar ?", "render: (_: unknown, v: PedidoDaVenda) => true ?"),
 ('W32 a acao do quadro em outra rota', PG, PCP, "const r = await fetch('/api/compras/pedidos', { method: 'PUT'", "const r = await fetch('/api/producao/pcp', { method: 'PUT'"),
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
