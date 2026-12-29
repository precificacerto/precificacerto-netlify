#!/usr/bin/env python3
"""Mutações do CÓDIGO novo do SPED (29/12/2026): cada troca tem de derrubar uma das suítes do seu grupo. Restaura o arquivo depois de cada uma;
o trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar suíte (mutacao-que-nao-se-aplica.md). Roda SOZINHO e numa
worktree própria (mutacao-na-arvore-de-trabalho.md). Uso: python3 mutacoes-do-codigo.py [G1 G2 ...]. O resultado está no PR.
"""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
T = 'src/utils/__tests__/'
EF = [T+'sped-efd.test.ts']; RT = [T+'sped-rotas.test.ts']; TL = [T+'sped-tela.test.tsx']
G = 'src/utils/sped/gerador.ts'; V = 'src/utils/sped/validador.ts'; C = 'src/utils/sped/bloco-c.ts'; F = 'src/utils/sped/formato.ts'; L = 'src/utils/sped/leiaute.ts'
D = 'src/utils/sped/documentos.ts'; VA = 'src/utils/sped/validacao-do-sped.ts'; S = 'src/lib/sped/sped-servidor.ts'; RS = 'src/lib/sped/rota-do-sped.ts'
MF = 'src/utils/sped/mes-fechado.ts'; PS = 'src/lib/pcp/pedidos-de-compra-servidor.ts'; NX = 'src/utils/sped/nfe-para-efd.ts'; TE = 'src/page-parts/fiscal/sped.component.tsx'
RE = 'src/pages/api/sped/reabrir.ts'
M = [
 ('G1 o mes nao fechado gera o K200', G, EF+RT, "    if (leiauteK && !d.fechamentoDoMes) falta(", "    if (false) falta("),
 ('G2 dezembro nao fechado gera o H010', G, EF, "        if (!d.fechamentoDoInventario) falta(", "        if (false) falta("),
 ('G3 sem a IE passa', G, EF, "    if (!(e.ie ?? '').replace(/[^0-9A-Za-z]/g, '')) falta(", "    if (false) falta("),
 ('G4 o municipio de outra UF passa', G, EF, "cfg.codMun.slice(0, 2) !== CODIGO_IBGE_DA_UF[uf]", "false"),
 ('G5 o perfil C exige o contador', G, EF, "    const exigeContador = cfg.perfil === 'A' || cfg.perfil === 'B'", "    const exigeContador = true"),
 ('G6 o NCM exigido de todos', G, EF, "if (d.config.indAtiv === '0' && i.tipo && !TIPOS_SEM_NCM.includes(i.tipo)", "if (i.tipo"),
 ('G7 o saldo negativo passa', G, EF, "    for (const s of k200) if (s.quantidade < 0) falta(", "    for (const s of k200) if (false) falta("),
 ('G8 a obra com dois produtos no completo', G, EF, "        if (leiauteK === '1' && p.produtos.length > 1) {", "        if (false) {"),
 ('G9 o simplificado com K235', G, EF, "                if (leiauteK === '1') {\n", "                if (leiauteK !== '2') {\n"),
 ('G10 o Simples com Bloco K', G, EF, "    if (simples) c.avisos.push(", "    if (false) c.avisos.push("),
 ('G11 o 9900 sem contar a si', G, EF+RT, "reg === '9900' ? n9900 :", "reg === '9900' ? n9900 - 1 :"),
 ('G12 o 9990 sem o 9999', G, EF, "    bloco9.push(['9990', String(bloco9.length + 2)])", "    bloco9.push(['9990', String(bloco9.length + 1)])"),
 ('G13 o impedimento nao barra', G, EF+RT, "    const c: Contexto = { faltas: [...d.impedimentos], avisos: [] }", "    const c: Contexto = { faltas: [], avisos: [] }"),
 ('G14 o inventario em qualquer mes', G, EF, "    return m === 12 ? `${a}-12-31` : `${a - 1}-12-31`", "    return `${a}-12-31`"),
 ('G15 o motivo 02 passa', G, EF, "        else if (cfg.inventarioMotivo !== '01') falta(", "        else if (false) falta("),
 ('G16 o fator duplicado passa', G, EF, "            if (Math.abs(antes - x.fator) > 1e-9) {", "            if (false) {"),
 ('G17 a lista repete o campo', G, EF, "if (c.faltas.length) return { ok: false, faltas: semRepetir(c.faltas)", "if (c.faltas.length) return { ok: false, faltas: (c.faltas)"),
 ('F1 o ponto decimal', F, EF+RT, "    return limpo ? `${sinalLimpo},${limpo}` : sinalLimpo", "    return limpo ? `${sinalLimpo}.${limpo}` : sinalLimpo"),
 ('F2 o pipe fica no texto', F, EF, "t = t.replace(/[\\u0000-\\u001F\\u007F|]/g, ' ')", "t = t.replace(/[\\u0000-\\u001F\\u007F]/g, ' ')"),
 ('F3 o CR LF vira LF', F, EF+RT, "export const FIM_DE_LINHA = '\\r\\n'", "export const FIM_DE_LINHA = '\\n'"),
 ('F4 fora do Latin-1 passa', F, EF, "filter((c) => c.charCodeAt(0) > 0xff)", "filter((c) => c.charCodeAt(0) > 0xffff)"),
 ('L1 o leiaute 020 em 2027', L, EF, "    if (ano === 2027) return { ok: true, codVer: '021' }", "    if (ano === 2027) return { ok: true, codVer: '020' }"),
 ('L2 qualquer ano passa', L, EF, "    return { ok: false, motivo: `o leiaute", "    return { ok: true, codVer: '020' } as never; return { ok: false, motivo: `o leiaute"),
 ('V1 o 9900 nao e conferido', V, EF, "if ((contagem[l.campos[1]] ?? 0) !== Number(l.campos[2])) erro(", "if (false) erro("),
 ('V2 a hierarquia nao e conferida', V, EF, "if (pilha[pilha.length - 1] !== def.pai) erro(", "if (false) erro("),
 ('V3 a data fora do periodo passa', V, EF, "                        if (!dentro) erro(", "                        if (false) erro("),
 ('V4 o C190 nao e somado', V, EF, "if (soma !== centavos(valor(g.campos[gi]))) erro(", "if (false) erro("),
 ('V5 o campo a menos passa', V, EF, "if (campos.length !== def.campos.length) erro(", "if (false) erro("),
 ('V6 o 0000 fora do Bloco 0', V, EF, "new Map<string, number>(r0.reg === '0000' ? [['0', 1]] : [])", "new Map<string, number>([])"),
 ('V7 o H005 nao e somado', V, EF, "if (soma !== centavos(valor(l.campos[2]))) erro(l.n, 'H005'", "if (false) erro(l.n, 'H005'"),
 ('C1 credita sem direito', C, EF+RT, "            const creditaIcms = it.creditoIcms > 0.005", "            const creditaIcms = true"),
 ('C2 o IPI sem credito fora do VL_ITEM', C, EF+RT, "const vlItem = r2(it.valorProduto + (creditaIpi ? 0 : vIpi) + vSt)", "const vlItem = r2(it.valorProduto + vSt)"),
 ('C3 o ST fora do VL_ITEM', C, EF, "const vlItem = r2(it.valorProduto + (creditaIpi ? 0 : vIpi) + vSt)", "const vlItem = r2(it.valorProduto + (creditaIpi ? 0 : vIpi))"),
 ('C4 o CFOP de saida', C, EF+RT, "    if (COMPRAS.includes(fim)) return `${ini}", "    if (COMPRAS.includes(fim)) return `${c[0]}"),
 ('C5 a revenda como industrializacao', C, EF, "dest === 'industrializacao' ? '101' : dest === 'revenda' ? '102' : '556'", "dest === 'uso_consumo' ? '556' : '101'"),
 ('C6 o CFOP de remessa passa', C, EF, "    return null\n}\n\nexport function montarBlocoC", "    return `${ini}${fim}`\n}\n\nexport function montarBlocoC"),
 ('C7 o CSOSN passa', C, EF, "            if (it.csosn) { falta(", "            if (false) { falta("),
 ('C8 o CST sem a origem', C, EF+RT, "            const cst = `${it.origem}${it.cst}`", "            const cst = `${it.cst}`"),
 ('C9 o VL_OPR sem o IPI', C, EF+RT, "            g.opr += operacao + vSt + vIpi", "            g.opr += operacao + vSt"),
 ('C10 o VL_RED_BC zerado', C, EF, "                if (/^(20|70)$/.test(it.cst)) g.red +=", "                if (false) g.red +="),
 ('C11 a serie sem tres posicoes', C, EF+RT, "n.serie.padStart(3, '0')", "n.serie"),
 ('C12 a IE ISENTO no 0150', C, EF, "(p.ie ?? '').toUpperCase() === 'ISENTO' ? ''", "false ? ''"),
 # o PVA 6.2.1 (29/12/2026): o CST_IPI da entrada com crédito
 ('C13 o CST_IPI do fornecedor na entrada', C, EF+RT, "creditaIpi ? CST_IPI_ENTRADA_COM_CREDITO : ''", "creditaIpi ? (it.cstIpi ?? '') : ''"),
 ('C14 o CST do fornecedor que nao e 50 passa', C, EF, "            else if (creditaIpi && it.cstIpi !== CST_IPI_SAIDA_TRIBUTADA) falta(", "            else if (false) falta("),
 ('C15 o CST_IPI sem credito escrito', C, EF, "creditaIpi ? CST_IPI_ENTRADA_COM_CREDITO : ''", "CST_IPI_ENTRADA_COM_CREDITO"),
 ('N1 a origem do item nao e lida', NX, RT, "origemDoItem[n] = textoEm(icms?.filhos[0] ?? null, 'orig')", "origemDoItem[n] = null"),
 ('N2 o municipio do emitente nao e lido', NX, RT, "codMun: textoEm(end, 'cMun')", "codMun: null"),
 ('D1 o CPF sem digito', D, EF+RT, "    return dv(9) === Number(d[9]) && dv(10) === Number(d[10])", "    return true"),
 ('D2 o CNPJ sem digito', D, EF, "    return dv(12) === Number(d[12]) && dv(13) === Number(d[13])", "    return true"),
 ('A1 a configuracao aceita campo a mais', VA, RT, "    const e = foraDaLista(v, [...CAMPOS_DA_CONFIGURACAO, 'inscricaoEstadual']); if (e)", "    const e = null; if (e)"),
 ('A2 o vazio vira texto vazio', VA, RT, "{ colunas[regra.coluna] = null; continue }", "{ colunas[regra.coluna] = ''; continue }"),
 ('S1 o saldo sem o PEPS', S, RT, "valor: p.final.valor, custo_unitario:", "valor: 0, custo_unitario:"),
 ('S2 a contagem nao vai', S, RT, "p_movimentos: Number(contagem.count ?? 0)", "p_movimentos: 0"),
 ('S3 o mes corrente fecha', S, RT, "    if (fim >= hojeEmSaoPaulo()) return { recusa:", "    if (false) return { recusa:"),
 ('S4 a nota manual passa', S, RT, "        if (n.origem === 'MANUAL') { impedimentos.push(", "        if (false) { impedimentos.push("),
 ('S5 a obra estornada no mes entra', S, RT, "    const ativas = baixas.filter((b) => !estornadasNoMes.has(String(b.id)))", "    const ativas = baixas"),
 ('S6 o estorno antigo passa', S, RT, "    if (antigas.length) {", "    if (false) {"),
 ('S7 o historico sem o sha dos bytes', S, RT, "createHash('sha256').update(bytes).digest('hex')", "createHash('sha256').update(r.texto).digest('hex')"),
 ('S8 a geracao grava com falta', S, RT, "    if ('faltas' in r) return { ok: false, faltas: r.faltas, avisos: r.avisos }", "    if ('faltas' in r) { await db().from('sped_geracao').insert({ tenant_id: tenantId }); return { ok: false, faltas: r.faltas, avisos: r.avisos } }"),
 ('S9 o fechamento de outro tenant', S, RT, "db().from('estoque_fechamento').select('id').eq('tenant_id', tenantId).eq('competencia'", "db().from('estoque_fechamento').select('id').eq('competencia'"),
 ('R1 o comum reabre', RE, RT, "    if (!ehAdministrador(caller)) return res.status(403)", "    if (false) return res.status(403)"),
 ('R2 sem o modulo fiscal', RS, RT, "    if (!pode) { res.status(403)", "    if (false) { res.status(403)"),
 ('M1 a recusa do mes fechado crua', MF, RT, "        'Mês fechado: o lançamento de $1", "        'mes fechado: o lançamento de $1"),
 ('M2 a obra no mes fechado vira 502', PS, RT, "    if (r.error.code === '22023' && ehMesFechado(r.error.message)) return", "    if (false) return"),
 ('T1 gerar com pendencia', TE, TL, "disabled={!p.podeEditar || p.ocupado || faltas.length > 0 || errosDoValidador.length > 0}", "disabled={!p.podeEditar || p.ocupado || errosDoValidador.length > 0}"),
 ('T2 reabrir para o comum', TE, TL, "<Button danger disabled={!e?.podeReabrir || p.ocupado}", "<Button danger disabled={p.ocupado}"),
]
vivas = []
SO = sys.argv[1:]
escolhidas = [m for m in M if not SO or m[0].split(' ')[0] in SO]
for nome, arq, testes, de, para in escolhidas:
    n = (R/arq).read_text().count(de)
    if n != 1: print(f'{nome}: TRECHO APARECE {n} VEZES — ABORTA'); sys.exit(3)
for nome, arq, testes, de, para in escolhidas:
    p = R/arq; orig = p.read_text()
    p.write_text(orig.replace(de, para))
    try:
        r = subprocess.run(['npx', 'jest', '--silent', *testes], cwd=R, capture_output=True, text=True).returncode
    finally:
        p.write_text(orig)
    print(f"{nome}: {'MORTA' if r else 'SOBREVIVEU'}", flush=True)
    if not r: vivas.append(nome)
print(f'{len(escolhidas) - len(vivas)} de {len(escolhidas)} mortas. SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
