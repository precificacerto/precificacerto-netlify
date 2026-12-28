#!/usr/bin/env python3
"""Mutações do CÓDIGO novo do estoque por lotes (28/12/2026): cada troca tem de derrubar uma das suítes do seu grupo. Restaura o arquivo depois
de cada uma; o trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar suíte (mutacao-que-nao-se-aplica.md). Roda sozinho
(mutacao-na-arvore-de-trabalho.md): nada lê nem escreve a árvore enquanto ele roda. Uso: python3 mutacoes-do-codigo.py [X1 X2 ...].
O resultado está no PR.
"""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
T = 'src/utils/__tests__/'
NC = [T+'estoque-nfe-e-credito.test.ts']; PB = [T+'estoque-peps-e-baixa.test.ts']; RT = [T+'estoque-rotas.test.ts']
AL = [T+'estoque-arquivos-do-lote.test.ts']; TL = [T+'estoque-movimentacoes-tela.test.tsx']; PT = [T+'pcp-tela.test.tsx']
XS = 'src/utils/estoque/xml-seguro.ts'; NF = 'src/utils/estoque/nfe.ts'; CE = 'src/utils/estoque/custo-da-entrada.ts'; PE = 'src/utils/estoque/peps.ts'
BX = 'src/utils/estoque/baixa-da-producao.ts'; VA = 'src/utils/estoque/validacao.ts'; PV = 'src/utils/estoque/previa-da-nota.ts'; AQ = 'src/utils/estoque/arquivos-do-lote.ts'
SV = 'src/lib/estoque/estoque-servidor.ts'; PS = 'src/lib/pcp/pedidos-de-compra-servidor.ts'; PQ = 'src/utils/pcp/pedidos-de-compra.ts'
MV = 'src/page-parts/estoque/movimentacoes.component.tsx'; CC = 'src/page-parts/estoque/catalogo-da-conta.component.tsx'; PC = 'src/page-parts/pcp/pcp.component.tsx'
M = [
 ('X1 o DOCTYPE passa', XS, NC, "if (/<!DOCTYPE/i.test(xml) || /<!ENTITY/i.test(xml)) throw", "if (false) throw"),
 ('X2 a entidade desconhecida vira vazio', XS, NC, "        if (valor === null) throw new XmlRecusado(`entidade não permitida: ${m[0]}`)\n", "        if (valor === null) valor = ''\n"),
 ('X3 sem o limite de tamanho', XS, NC, "if (xml.length > TAMANHO_MAXIMO_DO_XML) throw", "if (false) throw"),
 ('X4 o fechamento trocado passa', XS, NC, "if (!aberto || aberto.nome !== nome) throw", "if (!aberto) throw"),
 ('X5 a entidade decodificada duas vezes', XS, NC, "        saida += valor\n        i = amp + m[0].length", "        saida += valor === '&' ? decodificar('&' + texto.slice(amp + m[0].length)) : valor\n        i = valor === '&' ? texto.length : amp + m[0].length"),
 ('N1 a NFC-e entra', NF, NC, "if (modelo !== '55') return", "if (modelo === 'x') return"),
 ('N2 o digito da chave nao e conferido', NF, NC, "if (digitoDaChave(chave.slice(0, 43)) !== Number(chave[43])) return", "if (false) return"),
 ('N3 o emitente sem CNPJ de 14', NF, NC, "if (!cnpj || !/^\\d{14}$/.test(cnpj)) return", "if (!cnpj) return"),
 ('N4 o numero com virgula passa', NF, NC, "const NUMERO = /^-?\\d{1,15}(\\.\\d{1,10})?$/", "const NUMERO = /^.+$/"),
 ('C1 o IPI credita sempre', CE, NC+RT, "ipi: centavos(credito(flagsPis.IPI.ativo,", "ipi: centavos(credito(true,"),
 ('C2 o PIS credita sempre', CE, NC, "pis: centavos(credito(flagsPis.PIS_COFINS.ativo,", "pis: centavos(credito(true,"),
 ('C3 o desconto soma', CE, NC, "+ (item.outras ?? 0) - (item.desconto ?? 0)", "+ (item.outras ?? 0) + (item.desconto ?? 0)"),
 ('C4 a ST fora do custo', CE, NC, "const st = (t.icmsStValor ?? 0) + (t.fcpStValor ?? 0)", "const st = 0"),
 ('C5 o CSOSN nao credita', CE, NC, "t.icmsCsosn ? (t.icmsCreditoSimples ?? 0)", "t.icmsCsosn ? 0"),
 ('C6 o imposto sem valor vira zero', CE, NC, "        if (cstCredita === true) return { recusa:", "        if (false) return { recusa:"),
 ('C7 a industria compra para revenda', CE, NC+RT, "{ INDUSTRIALIZACAO: 'INSUMO', REVENDA: 'REVENDA' }", "{ INDUSTRIALIZACAO: 'REVENDA', REVENDA: 'REVENDA' }"),
 ('C8 o fator zero vira 1', CE, NC, "if (fator === null || !Number.isFinite(fator) || !(fator > 0)) return", "if (fator === null) return"),
 ('C9 o regime ausente nao recusa', CE, NC, "    if (!regime) return 'A empresa não tem o regime", "    if (false) return 'A empresa não tem o regime"),
 ('P1 a saida consome o lote mais novo', PE, PB, "            for (const lote of lotes) {\n                if (falta <= 0) break", "            for (const lote of [...lotes].reverse()) {\n                if (falta <= 0) break"),
 ('P2 a ordem pelo lancamento', PE, PB, "(a.data < b.data ? -1 : a.data > b.data ? 1 : peso(a.tipo) - peso(b.tipo) ||", "(peso(a.tipo) - peso(b.tipo) ||"),
 ('P3 no mesmo dia a saida antes', PE, PB, "(ehEntrada(t) ? 0 : t === 'ESTORNO' ? 2 : 1)", "(ehEntrada(t) ? 1 : t === 'ESTORNO' ? 2 : 0)"),
 ('P4 o saldo cortado em zero', PE, PB, "            saldoQuantidade = q6(saldoQuantidade - m.quantidade)", "            saldoQuantidade = Math.max(0, q6(saldoQuantidade - m.quantidade))"),
 ('P5 o estorno nao devolve ao lote', PE, PB, "                lote.restante = q6(lote.restante + c.quantidade)\n", "\n"),
 ('P6 a entrada nao paga o sem custo', PE, PB, "while (pendentes.length && lote.restante > 0)", "while (false)"),
 ('P7 o estorno nao cancela a falta', PE, PB, "            if (i >= 0) pendentes.splice(i, 1)\n", "\n"),
 ('P8 as saidas sem valor no panorama', PE, PB, "    saidas.valor = c2(inicial.valor + entradas.valor - final.valor)", "    saidas.valor = 0"),
 ('B1 o perfil em BR pelo consumo', BX, PB+RT, "if (u === 'BR') return { ok: true, quantidade: barras,", "if (u === 'BR') return { ok: true, quantidade: m.quantidade,"),
 ('B2 o perfil em M pelo consumo', BX, PB, "const metros = q6(plano.reduce((s, p) => s + (p.barras * p.barraMm) / 1000, 0))", "const metros = q6(m.quantidade)"),
 ('B3 a unidade de compra nao e conferida', BX, PB, "if (compra && compra === u) return", "if (true) return"),
 ('B4 o sem item some', BX, PB+RT, "pendencias.push({ codigo: m.codigoTabela, descricao: m.descricao, unidade, quantidade: m.quantidade, motivo: 'SEM_ITEM', detalhe: 'sem item de estoque ligado' })\n", "\n"),
 ('B5 o codigo normalizado', BX, PB, "const ligado = ligados.get(m.codigoTabela)", "const ligado = ligados.get(m.codigoTabela.trim().replace(/\\/.*$/, ''))"),
 ('B6 o perfil somado por precificacao', BX, PB, "const chave = `${m.codigoTabela ?? `\\u0000${m.codigoMotor}`}\\u0000${m.caminho === 'perfil' ? 'perfil' : m.unidade}`", "const chave = `${m.codigoTabela ?? `\\u0000${m.codigoMotor}`}\\u0000${m.caminho}\\u0000${m.quantidade}`"),
 ('V1 a ligacao aceita campo a mais', VA, RT, "const e = campos(l, ['cnpj', 'codigo', 'unidadeComercial', 'fator', 'itemId', 'novo'], onde); if (e)", "const e = campos(l, ['cnpj', 'codigo', 'unidadeComercial', 'fator', 'itemId', 'novo', 'custoUnitario'], onde); if (e)"),
 ('V2 a chave repetida no lote passa', SV, RT, "        if (lida.ok) chaves.add(lida.nota.chave)\n", "\n"),
 ('V3 o destinatario nao e conferido', PV, RT, "if (ctx.cnpjDaEmpresa && n.destinatario.cnpj !== ctx.cnpjDaEmpresa) {", "if (false) {"),
 ('V4 a chave importada passa', PV, RT, "if (ctx.chavesImportadas.has(n.chave)) return", "if (false) return"),
 ('V5 a segunda nota sem o item', PV, RT, ": { item_id: l.itemId || null },", ": { item_id: null },"),
 ('V6 a manual como XML', SV, RT, "corpoDaNota(p, fiscal, 'MANUAL', m.dataEntrada)", "corpoDaNota(p, fiscal, 'XML', m.dataEntrada)"),
 ('V7 o item de outra empresa na manual', PV, RT, "if (e.itemId && !existente) return", "if (false) return"),
 ('V8 mais de 50 arquivos', VA, RT, "if (v.length > ARQUIVOS_POR_ENVIO) return", "if (false) return"),
 ('S1 a baixa no dia de hoje', PS, RT, "p_venda: vendaId, p_em: em, p_data: dia,", "p_venda: vendaId, p_em: em, p_data: hojeEmSaoPaulo(agora),"),
 ('S2 a data no futuro passa', PQ, RT, "if (hoje && data > hoje) return", "if (false) return"),
 ('S3 o calculo nao congelado', PS, RT, "p_calculos: preparada.calculos.map(", "p_calculos: [].map("),
 ('S4 as pendencias nao vao', PS, RT, "p_pendencias: preparada.pendencias.map(", "p_pendencias: [].map("),
 ('S5 sem o estoque a finalizacao para', PS, RT, "    if (r.error.code !== 'PGRST202' && r.error.code !== '42883') throw new FalhaNaLeituraDoPcp(", "    if (true) throw new FalhaNaLeituraDoPcp("),
 ('S6 um plano por precificacao', SV, RT, "            pecas.push(...b.pecas)\n", "            for (const p of montarBarrasDoPedido(b.pecas, new Map()).perfis) planos.push({ codigo: p.codigo, barras: p.n_barras, barraMm: p.barra_mm })\n"),
 ('T1 o negativo sem vermelho', MV, TL, "style={{ color: negativo ? VERMELHO : undefined, whiteSpace: 'nowrap' }}", "style={{ color: undefined, whiteSpace: 'nowrap' }}"),
 ('T2 o sem custo some', MV, TL, "{l.semCusto > 0 ? <Tooltip title=\"Saída sem lote", "{false ? <Tooltip title=\"Saída sem lote"),
 ('T3 a ficha sem os lotes', MV, TL, "{l.consumos.map((c) => <div key={c.loteId + c.em}>", "{[].map((c) => <div key={c.loteId + c.em}>"),
 ('T4 quem so ve importa', MV, TL, "{podeEditar ? <Button type=\"primary\" onClick={() => setModal('xml')}", "{true ? <Button type=\"primary\" onClick={() => setModal('xml')}"),
 ('T5 o pop-up sem a data', PC, PT, "const r = await aoFinalizar(venda.vendaId, true, data)", "const r = await aoFinalizar(venda.vendaId, true)"),
 ('T6 o pop-up aceita o futuro', PC, PT, "if (data > hojeSP()) { setErro(", "if (false) { setErro("),
 ('T7 o pop-up sem os sem cadastro', PC, PT, "{baixa.frase ? <span data-materiais-sem-cadastro=\"\"", "{false ? <span data-materiais-sem-cadastro=\"\""),
 ('T8 o saldo do componente sem unidade', CC, TL, "maximumFractionDigits: 3 })} {saldo.unidade}</span>", "maximumFractionDigits: 3 })}</span>"),
 ('A1 o zip aceita o que nao e xml', AQ, AL, "            if (!/\\.xml$/i.test(entrada.name)) { recusados.push(", "            if (false) { recusados.push("),
 ('A2 sem o limite da descompactacao', AQ, AL, "            if ('excedeu' in lido) {", "            if (false) {"),
 ('A3 o caminho no zip passa', AQ, AL, "if (/[\\\\/]/.test(original) || original.includes('..')) {", "if (false) {"),
 ('A4 mais de 50 xmls', AQ, AL, "if (xmls.length > LIMITE_DE_ARQUIVOS) {", "if (false) {"),
 ('A5 o envio acima de 20 MB', AQ, AL, "if (enviados > LIMITE_DO_ENVIO_BYTES) {", "if (false) {"),
]
vivas=[]
SO = sys.argv[1:]
for nome, arq, testes, de, para in [m for m in M if not SO or m[0].split(" ")[0] in SO]:
    p = R/arq; orig = p.read_text()
    n = orig.count(de)
    if n != 1: print(f'{nome}: TRECHO APARECE {n} VEZES — ABORTA'); sys.exit(3)
for nome, arq, testes, de, para in [m for m in M if not SO or m[0].split(" ")[0] in SO]:
    p = R/arq; orig = p.read_text()
    p.write_text(orig.replace(de, para))
    try:
        r = subprocess.run(['npx','jest','--silent',*testes], cwd=R, capture_output=True, text=True).returncode
    finally:
        p.write_text(orig)
    print(f"{nome}: {'MORTA' if r else 'SOBREVIVEU'}", flush=True)
    if not r: vivas.append(nome)
print('SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
