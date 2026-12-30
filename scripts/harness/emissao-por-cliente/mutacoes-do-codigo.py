#!/usr/bin/env python3
"""Mutações do CÓDIGO novo da emissão por cliente e família e dos itens reprecificados (dono do produto, 30/12/2026): cada troca tem de derrubar
uma das suítes do seu grupo. Restaura o arquivo depois de cada uma; antes de rodar qualquer suíte, todas as trocas são conferidas
(`trecho_unico.py`: o trecho que não aparece exatamente uma vez aborta com código 3, mutacao-que-nao-se-aplica.md). Roda SOZINHO e numa
worktree própria (mutacao-na-arvore-de-trabalho.md). Uso: python3 mutacoes-do-codigo.py [C1 ...].
"""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(R / 'scripts/harness'))
from trecho_unico import exigir_trecho_unico  # noqa: E402
T = 'src/utils/__tests__/'
UN = [T+'nfe-itens-reprecificados.test.ts']; RO = [T+'nfe-emissao-por-cliente.test.ts']; DC = [T+'nfe-tributos-pela-decupagem.test.ts']; TE = [T+'nfe-emissao-por-cliente-tela.test.tsx']; XS = [T+'nfe-xsd.test.ts']; NR = [T+'nfe-rotas.test.ts']
IR = 'src/utils/nfe/itens-reprecificados.ts'; SV = 'src/lib/nfe/nfe-servidor.ts'; IS = 'src/lib/nfe/itens-reprecificados-servidor.ts'; RA = 'src/utils/nfe/rascunho-da-nfe.ts'
X = 'src/utils/nfe/xml-da-nfe.ts'; VA = 'src/utils/nfe/validacao-da-nfe.ts'; GR = 'src/pages/api/fiscal/nfe/itens-reprecificados.ts'; EC = 'src/page-parts/fiscal/emissao-por-cliente.component.tsx'; DG = 'src/utils/decomposicao-da-venda-gravada.ts'
M = [
 ('C1 o 1º degrau sem fechar no total da venda', IR, UN, "if (dif !== 0 && Math.abs(dif) <= linhas.length && brutos.every((b) => b >= 0) && soma > 0) familias = repartirCentavos(alvo, brutos)", "if (false) familias = repartirCentavos(alvo, brutos)"),
 ('C2 a diferença grande do 1º degrau calada', IR, UN, "else if (dif !== 0 && linhas.some(", "else if (false && linhas.some("),
 ('C3 a família repartida pelo por dentro (sem o por fora)', IR, UN+RO, "        const totais = repartirCentavos(V, gTotal)", "        const totais = repartirCentavos(V, gDentro)"),
 ('C4 o fator sem a quantidade da linha', IR, UN, "const fator = Math.round((V / (somaGravada * Q)) * 1e8) / 1e8", "const fator = Math.round((V / somaGravada) * 1e8) / 1e8 + 0.001"),
 ('C5 o unitário de antes sem a quantidade do item', IR, UN, "valorUnitarioAntes: r10(r(gTotal[j]) / i.quantidade), fator,", "valorUnitarioAntes: r10(r(gTotal[j])), fator,"),
 ('C6 o vProd com o por fora (o IPI dobraria)', IR, UN+RO+NR, "valorUnitario: r10(r(dentro[j]) / q), valorTotal: r(dentro[j]),", "valorUnitario: r10(r(totais[j]) / q), valorTotal: r(totais[j]),"),
 ('C7 o IPI da linha somado de novo', IR, UN, "const valoresFora: Array<Record<string, number> | null> = its.map((i, j) => {", "const valoresFora: Array<Record<string, number> | null> = its.map((i, j) => { if (j === 0 && foraDaLinha?.some((t) => t.type === 'IPI')) fora[j] += 45000;"),
 ('C8 sem o aviso do IPI por cima', IR, UN, "if (foraGravadoNaLinha > 0 && !dec) avisosDaFamilia.push(", "if (false) avisosDaFamilia.push("),
 ('C9 os por dentro da linha inteiros em cada item', IR, UN, "    return pesos.map((_, k) => partes.map(({ t, bases, valores }) => ({ type: t.type, base: r(bases[k]), rate_pct: t.rate_pct, amount: r(valores[k]) })))", "    return pesos.map(() => partes.map(({ t }) => ({ ...t })))"),
 ('C10 o por fora sem o detalhe vira zero', IR, UN, "            if (!i.porFora || i.porFora.ibs + i.porFora.cbs + i.porFora.is + i.porFora.ipi <= 0) return null", "            if (!i.porFora || i.porFora.ibs + i.porFora.cbs + i.porFora.is + i.porFora.ipi <= 0) return {}"),
 ('C11 a base do IBS e a da CBS diferentes (uma por tributo)', IR, XS, "            return [t.type, { rate: t.rate_pct, bases: foraDosItens > 0 ? repartirCentavos(baseTotal, fora) : repartirCentavos(c(t.base), totais) }] as const", "            return [t.type, { rate: t.rate_pct, bases: repartirCentavos(c(t.base), totais) }] as const"),
 ('C12 a precificação sem valor por item desdobrada', IR, UN+RO+NR, "    if (semValor.length) return `a precificação", "    if (false) return `a precificação"),
 ('C13 a precificação não achada sem aviso (some)', IR, UN, "    if (!itens || itens.length === 0) return `a precificação ${nome} não foi achada", "    if (!itens) return null; if (itens.length === 0) return `a precificação ${nome} não foi achada"),
 ('C14 o valor da família sem o por fora', IR, UN+RO, "g.itens.push(it); g.valor = r(c(g.valor) + c(it.origem === 'PRECIFICACAO' ? it.valorTotalComPorFora : it.valorTotal))", "g.itens.push(it); g.valor = r(c(g.valor) + c(it.valorTotal))"),
 ('C15 o item da nota sem o pedido', IR, UN+RO+XS, "        pedido: { saleId: pedido.saleId, codigo: pedido.codigo, nItemPed: pedido.nItemPed },", ""),
 ('C16 o por fora sem base entra como zero', IR, UN, "    const fora = (it.tributosPorFora ?? []).filter((t) => t.base !== null && t.rate_pct !== null)", "    const fora = (it.tributosPorFora ?? [])"),
 ('D1 a decupagem ignorada (os tributos de antes do desconto)', IR, DC+RO, "        const dec = e.decupagem?.get(l.saleItemId) ?? null", "        const dec = null as TributosDaFamilia | null"),
 ('D2 o PIS/COFINS da decupagem sem abrir em PIS e COFINS', IR, DC, "        if (pc && (pc.pctPerItem[k] ?? 0) > 0 && pis > 0 && cofins > 0) {", "        if (false) {"),
 ('D3 o PIS e o COFINS com a alíquota somada', IR, DC, "rate_pct: pc.pctPerItem[k] * pis / (pis + cofins),", "rate_pct: pc.pctPerItem[k],"),
 ('D4 o por fora pelo peso de cada tributo (bases diferentes do IBS e da CBS)', IR, DC, "                const w = totais\n", "                const w = t.type === 'CBS' ? its.map((i) => c(i.porFora?.cbs ?? 0)) : totais\n"),
 ('D5 o vProd sem tirar o por fora da decupagem', IR, DC, "            dentro = totais.map((t, j) => t - fora[j])", "            dentro = totais.map((t) => t)"),
 ('D6 o ICMS da decupagem pelo por dentro do item', IR, DC, "            trDentro = repartirTributos(dec.porDentro, totais)", "            trDentro = repartirTributos(dec.porDentro, totais.map((t, j) => (j === 0 ? t * 2 : t)))"),
 ('D7 a linha comum sem a decupagem', IR, DC, "if (numero === null) { itens.push(dec ? itemDaLinhaPelaDecupagem(", "if (numero === null) { itens.push(false ? itemDaLinhaPelaDecupagem("),
 ('D8 sem o aviso de sem decupagem', IR, DC+UN, "    if (semDecupagem) avisos.push(AVISO_SEM_DECUPAGEM)", ""),
 ('D9 o servidor não monta a decupagem', IS, RO, "    const { decupagem, aviso } = await decupagemDaVenda(tenantId, brutas)", "    const { decupagem, aviso } = { decupagem: null, aviso: null as string | null }"),
 ('D10 o híbrido recalculado sem a dedução', IS, RO, "    if (regime === 'SIMPLES_HIBRIDO') return {", "    if (false) return {"),
 ('D11 a venda gravada com item sem o congelado entra', DG, [T+'a-decomposicao-na-venda-gravada.test.ts'], "    if (congelados.some((c: any) => c == null)) return { estado: 'ANTERIOR_AO_CONGELAMENTO' }", ""),
 ('G1 gravar de novo regrava', IS, RO, "    if (ja.length) { const its = ja.map(itemDaLinhaGravada); return { jaGravado: true,", "    if (false) { const its = ja.map(itemDaLinhaGravada); return { jaGravado: true,"),
 ('G2 a venda de outra empresa', IS, RO, "        .eq('tenant_id', tenantId).eq('id', saleId).maybeSingle()) as Record<string, unknown> | null\n    // a venda de outra empresa", "        .eq('id', saleId).maybeSingle()) as Record<string, unknown> | null\n    // a venda de outra empresa"),
 ('G3 o calculado agora sem o aviso', IS, RO+NR, "avisos: temFamilia ? [AVISO_CALCULADO_AGORA, ...c.avisos] : c.avisos, gravado: false }", "avisos: c.avisos, gravado: false }"),
 ('G4 o gravado lido como calculado', IS, RO, "        return { cabecalho, linhas, itens: gravados, avisos, gravado: true }", "        return { cabecalho, linhas, itens: gravados, avisos, gravado: false }"),
 ('G5 gravar sem conferir a permissão', GR, RO, "    if (!pode) return res.status(403).json({ error: RECUSA_SEM_EFETIVAR })", ""),
 ('S1 o painel de outro cliente (sem o tenant)', SV, RO, "    const c = conferir('customers', await db().from('customers').select('id, name, document').eq('tenant_id', tenantId).eq('id', clienteId).maybeSingle())", "    const c = conferir('customers', await db().from('customers').select('id, name, document').eq('id', clienteId).maybeSingle())"),
 ('S2 o pedido de outro cliente entra na nota', SV, RO, "        if (cab.customerId !== clienteId) throw new RecusaDaNfe(422,", "        if (false) throw new RecusaDaNfe(422,"),
 ('S3 cada envio cria outra nota (não acumula)', SV, RO, "    const aberta = await notaAbertaDoCliente(tenantId, clienteId)\n    const dadosAntes", "    const aberta = null as Record<string, unknown> | null\n    const dadosAntes"),
 ('S4 a quantidade padrão é a vendida (não o saldo)', SV, RO, "            const quantidade = e.quantidade ?? (saldo > 0 ? saldo : it.quantidade)", "            const quantidade = e.quantidade ?? it.quantidade"),
 ('S5 o saldo sem as notas por cliente', SV, RO, "    const porCliente = (r.error ? [] : (r.data ?? [])) as Array<Record<string, unknown>>", "    const porCliente = [] as Array<Record<string, unknown>>"),
 ('S6 o serviço vai à NF-e', SV, RO, "            if (it.servico) throw new RecusaDaNfe(422,", "            if (false) throw new RecusaDaNfe(422,"),
 ('S7 acrescentar item vale na nota por cliente', SV, RO, "        if (origem !== 'MANUAL') throw new RecusaDaNfe(409,", "        if (false) throw new RecusaDaNfe(409,"),
 ('S8 o item manual com tributo zero inventado', SV, RO, "quantidade: e.quantidade, valorUnitario: e.valorUnitario, desconto: null, frete: null, outras: null, regimeDaFormacao: null, tributos: [],", "quantidade: e.quantidade, valorUnitario: e.valorUnitario, desconto: null, frete: null, outras: null, regimeDaFormacao: null, tributos: [{ type: 'ICMS', base: 0, rate_pct: 0, amount: 0 }],"),
 ('S9 a lista de clientes sem descontar as notas', SV, RO, "        if (x && origemDe(n) !== 'MANUAL') x.emNotas", "        if (false) x.emNotas"),
 ('S10 a nota por cliente sem o histórico do envio', SV, RO, "historico: [...((aberta.historico as EntradaDoHistorico[]) ?? []), entrada]", "historico: [...((aberta.historico as EntradaDoHistorico[]) ?? [])]"),
 ('R1 a nota por cliente cobra a forma de pagamento da venda', RA, RO, "    const formaDaNota = (escolhas.formaPagamento ?? '').trim() || v.formaPagamento", "    const formaDaNota = v.formaPagamento"),
 ('R2 a nota por cliente cobra as parcelas', RA, RO+XS, "    if (parcelas.length === 0 && origem === 'VENDA') add(", "    if (parcelas.length === 0) add("),
 ('R3 o vNF + IBS/CBS vira pendência', RA, NR, "const fechaComIbsCbs = v.valorFinal !== null && ibsCbsPorFora > 0 &&", "const fechaComIbsCbs = false &&"),
 ('R4 sem o xPed', RA, UN+RO+XS, "...(it.pedido ? { xPed: (it.pedido.codigo ?? '').slice(0, 15) || null,", "...(false ? { xPed: (it.pedido.codigo ?? '').slice(0, 15) || null,"),
 ('R5 a manual manda corrigir na venda (que não existe)', RA, RO, "const pendencias = origem === 'MANUAL' ? p.map(", "const pendencias = false ? p.map("),
 ('T7 o histórico do envio como alteração', 'src/page-parts/fiscal/notas-de-saida.component.tsx', TE, "h.tipo === 'ITENS_ENVIADOS' ? `enviou itens dos pedidos para a nota: ${h.item ?? '—'}` : ", ""),
 ('X1 o XML sem o pedido', X, XS, "i.xPed ? tag('xPed', i.xPed) : '', i.xPed && i.nItemPed ? tag('nItemPed', i.nItemPed) : '',", "'', '',"),
 ('X2 o travessão no XML', X, XS, "s.replace(/[\\u2012-\\u2015]/g, '-')", "s"),
 ('V1 o envio sem o uuid do pedido', VA, RO, "        if (!ehUuid(o.saleId)) return { erro: `itens[${k}].saleId: o id do pedido (uuid)` }", ""),
 ('V2 a forma de pagamento fora da lista aceita', VA, RO, "        if (typeof o.formaPagamento !== 'string' || !FORMAS_DE_PAGAMENTO.includes(o.formaPagamento)) return", "        if (typeof o.formaPagamento !== 'string') return"),
 ('T1 a família marca o item sem saldo', EC, TE, "if (sim) { if (!n[k] && i.saldo > 0) n[k] =", "if (sim) { if (!n[k]) n[k] ="),
 # T2 trocada: "enviar sem o Fiscal" (tirar o !podeEditar do botão) é EQUIVALENTE na tela — sem o Fiscal as caixas ficam travadas e nada se
 # seleciona, e o botão já fica desligado pela lista vazia; a trava que conta é a do servidor (403, nfe-emissao-por-cliente.test.ts). A mutação
 # passa a ser a da caixa da família, que é o que de fato abriria a seleção.
 ('T2 a caixa da família habilitada sem o Fiscal', EC, TE, "<Checkbox data-marcar-familia={familia.codigo ?? familia.ordem} disabled={!podeEditar || !itens.length}", "<Checkbox data-marcar-familia={familia.codigo ?? familia.ordem} disabled={!itens.length}"),
 ('T3 o Emitir da venda não filtra o pedido', EC, TE, "            void abrirCliente(x.dado.clienteId, vendaInicial)", "            void abrirCliente(x.dado.clienteId)"),
 ('T4 a busca não filtra', EC, TE, "return b ? clientes.filter((c) => c.nome.toLowerCase().includes(b)) : clientes", "return clientes"),
 ('T5 sem a marca do calculado agora', EC, TE, "<Tag color=\"gold\" data-calculado-agora>calculado agora, não gravado</Tag>", "null"),
 ('T6 a cor fixa no rodapé', EC, TE, "background: 'var(--bg-card)'", "background: '#0f1a2e'"),
]
SO = sys.argv[1:]
escolhidas = [m for m in M if not SO or m[0].split(' ')[0] in SO]
exigir_trecho_unico([(nome, [(arq, (R/arq).read_text(), de, para)]) for nome, arq, testes, de, para in M])
vivas = []
for nome, arq, testes, de, para in escolhidas:
    p = R/arq; orig = p.read_text()
    p.write_text(orig.replace(de, para))
    try:
        r = subprocess.run(['npx', 'jest', '--silent', *testes], cwd=R, capture_output=True, text=True, timeout=600).returncode
    finally:
        p.write_text(orig)
    print(f"{nome}: {'MORTA' if r else 'SOBREVIVEU'}", flush=True)
    if not r: vivas.append(nome)
print(f'{len(escolhidas) - len(vivas)} de {len(escolhidas)} mortas. SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
