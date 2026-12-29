#!/usr/bin/env python3
"""Mutações do CÓDIGO novo da apuração, do 1010 e das saídas do SPED (30/12/2026): cada troca tem de derrubar uma das suítes do seu grupo.
Restaura o arquivo depois de cada uma; o trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar suíte
(mutacao-que-nao-se-aplica.md). Roda SOZINHO e numa worktree própria (mutacao-na-arvore-de-trabalho.md). Uso: python3 mutacoes-do-codigo.py [A1 ...].
"""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
T = 'src/utils/__tests__/'
AP = [T+'sped-apuracao.test.ts']; EF = [T+'sped-efd.test.ts']; RT = [T+'sped-rotas.test.ts']; TL = [T+'sped-tela.test.tsx']
A = 'src/utils/sped/apuracao.ts'; CS = 'src/utils/sped/bloco-c-saidas.ts'; NS = 'src/utils/sped/nfe-de-saida.ts'; G = 'src/utils/sped/gerador.ts'
V = 'src/utils/sped/validador.ts'; L = 'src/utils/sped/leiaute.ts'; C = 'src/utils/sped/bloco-c.ts'; VA = 'src/utils/sped/validacao-do-sped.ts'
S = 'src/lib/sped/sped-servidor.ts'; TE = 'src/page-parts/fiscal/sped.component.tsx'
M = [
 ('A1 o 1010 sem resposta passa', A, AP+RT, "        if (r === null) faltas.push(", "        if (false) faltas.push("),
 ('A2 o S do 1010 passa', A, AP, "        else if (r === 'S') faltas.push(", "        else if (false) faltas.push("),
 ('A3 os debitos das entradas', A, AP, "if (operacao === '1') debitos += centavos(r[6]); else if (operacao === '0') creditos", "if (operacao === '0') debitos += centavos(r[6]); else if (operacao === '1') creditos"),
 ('A4 o saldo anterior fora da conta', A, AP, "    const expressao = c(debitos) - c(creditos) - c(o.saldo.icms)", "    const expressao = c(debitos) - c(creditos)"),
 ('A5 o credor nao transporta', A, AP, "    const transportar = expressao < 0 ? -expressao : 0", "    const transportar = 0"),
 ('A6 o E116 sem codigo passa', A, AP, "        if (!codReceita) o.faltas.push(", "        if (false) o.faltas.push("),
 ('A7 o vencimento no mesmo mes', A, AP, "    const [ano, mes] = m === 12 ? [a + 1, 1] : [a, m + 1]", "    const [ano, mes] = [a, m]"),
 ('A8 o dia que nao existe vira o ultimo', A, AP, "    return dia > ultimo ? null :", "    return dia > ultimo ? `${ano}-${String(mes).padStart(2, '0')}-${ultimo}` :"),
 ('A9 o primeiro mes sem saldo passa', A, AP, "        if (inicial.icms === null) {", "        if (false) {"),
 ('A10 o saldo da configuracao nos meses seguintes', A, AP, "    if (competencia === inicial.competencia) {", "    if (competencia >= inicial.competencia) {"),
 ('A11 sem a geracao anterior passa com zero', A, AP, "    if (!anterior || anterior.competencia !== antes || anterior.icms === null) {", "    if (false) {"),
 ('A12 o IPI de saida vira credito', A, AP, "            if ('56'.includes(g.cfop[0])) deb += g.ipi; else cred += g.ipi", "            cred += g.ipi"),
 ('A13 o saldo anterior do IPI fora', A, AP, "        const exp = deb - c(o.saldo.ipi ?? 0) - cred", "        const exp = deb - cred"),
 ('A14 o E500 do nao contribuinte', A, AP, "    if (o.contribuinteIpi) {\n        r.push(['E500'", "    if (true) {\n        r.push(['E500'"),
 ('A15 janeiro sem o ano anterior', A, AP, "    return m === 1 ? `${a - 1}-12` :", "    return m === 1 ? `${a}-12` :"),
 ('A16 o E116 sem o mes de referencia', A, AP, "`${o.competencia.slice(5, 7)}${o.competencia.slice(0, 4)}`])", "''])"),
 ('G1 o mes sem saidas e sem declaracao passa', G, AP+RT, "    if (!d.saidas.length && !d.semSaidas) falta(", "    if (false) falta("),
 ('G2 o 1001 sem dados', G, AP+EF, "    registros.push(['1001', '0'], linha1010, ['1990', '?'])", "    registros.push(['1001', '1'], ['1990', '?'])"),
 ('G3 o fornecedor-cliente com dois 0150', G, AP, "(doc) => codigoDoFornecedor.get(doc) ?? null)", "() => null)"),
 ('G4 sem as saidas no bloco C', G, AP+RT, "    const registrosDoC = [...blocoC.c, ...saidas.c]", "    const registrosDoC = [...blocoC.c]"),
 ('G5 o contribuinte pelo IND_ATIV 1', G, AP+EF, "    const contribuinteIpi = cfg.indAtiv === '0'", "    const contribuinteIpi = cfg.indAtiv !== '9'"),
 ('S1 a saida com ST passa', CS, AP, "            if (n0(it.vSt) > 0.005 || n0(it.vFcpSt) > 0.005) {", "            if (false) {"),
 ('S2 o DIFAL passa', CS, AP, "        if (n.difal > 0.005) {", "        if (false) {"),
 ('S3 a saida do Simples passa', CS, AP, "            if (it.csosn) { falta('C190', 'CST_ICMS'", "            if (false) { falta('C190', 'CST_ICMS'"),
 ('S4 o DT_E_S do mes seguinte', CS, AP, "n.saidaEm >= n.emitidaEm && n.saidaEm <= fim ?", "n.saidaEm >= n.emitidaEm ?"),
 ('S5 a saida emite como terceiros', CS, AP+RT, "        c.push(['C100', '1', '0', codPart,", "        c.push(['C100', '1', '1', codPart,"),
 ('S6 o IPI fora do VL_OPR da saida', CS, AP, "            g.opr += operacao + n0(it.vIpi)", "            g.opr += operacao"),
 ('S7 o contribuinte sem CST_IPI passa', CS, AP, "            if (contribuinteIpi && !it.cstIpi) {", "            if (false) {"),
 ('S8 a exportacao passa', CS, AP, "        if (ds.estrangeiro || (ds.codPais !== null && ds.codPais !== '1058')) {", "        if (false) {"),
 ('S9 a complementar passa', CS, AP, "        if (n.finalidade !== '1' && n.finalidade !== '4') {", "        if (false) {"),
 ('S10 a IE do nao contribuinte', CS, AP, "const ie = ds.indIEDest === '1' ? (ds.ie ?? '')", "const ie = true ? (ds.ie ?? '')"),
 ('N1 a nota de outro emitente entra', NS, AP+RT, "    if (n.emitente.cnpj !== cnpjDaEmpresa) {", "    if (false) {"),
 ('N2 a nota sem protocolo entra', NS, AP, "    if (!n.autorizada) return", "    if (false) return"),
 ('N3 a nota de entrada entra', NS, AP, "    if (tpNF !== '1') return", "    if (false) return"),
 ('N4 o DIFAL nao e lido', NS, AP, "difal: somar(numero(tot, 'vICMSUFDest'),", "difal: somar(0,"),
 ('L1 o 50 sem credito vira 00', L, AP+EF, "    const espelho: Record<string, string> = { '50': '49',", "    const espelho: Record<string, string> = { '50': '00',"),
 ('L2 sem o grupo do IPI fica vazio', L, AP+EF, "    if (cstDoFornecedor === null) return '49'", "    if (cstDoFornecedor === null) return ''"),
 ('C1 o contribuinte sem o CST_IPI de entrada', C, AP+EF+RT, "const cstIpi = contribuinteIpi ? cstIpiDeEntrada(it.cstIpi, creditaIpi) :", "const cstIpi = false ? cstIpiDeEntrada(it.cstIpi, creditaIpi) :"),
 ('C2 a base do IPI creditado ausente passa', C, AP+EF, "            if (contribuinteIpi && creditaIpi && it.bcIpi === null) falta(", "            if (false) falta("),
 ('V1 o E110 nao e conferido contra os C190', V, AP, "        if (v(1) !== debitos) erro(", "        if (false) erro("),
 ('V2 o E520 nao e conferido contra os E510', V, AP, "        if (v(2) !== deb) erro(", "        if (false) erro("),
 ('V3 o IND_ATIV no campo errado', V, AP, "if (r0 && r0[14] === '0' && !de('E500').length)", "if (r0 && r0[15] === '0' && !de('E500').length)"),
 ('V4 o E116 nao e conferido', V, AP, "        if (e116 !== v(12) + v(14)) erro(", "        if (false) erro("),
 ('V5 o 1001 sem o 1010 passa', V, AP, "    if (r1001 && !de('1010').length) erro(", "    if (false) erro("),
 ('V6 o E510 nao fecha com os C190', V, AP, "        if (total !== ipiDosC190) erro(", "        if (false) erro("),
 ('VA1 o 1010 aceita X', VA, AP, "confere: (v: string) => (v === 'S' || v === 'N' ? v : null)", "confere: (v: string) => v"),
 ('VA2 o saldo negativo passa', VA, AP, "    return /^\\d{1,13}(\\.\\d{1,2})?$/.test(t) ? t : null", "    return t"),
 ('VA3 a declaracao aceita string', VA, AP, "    if (typeof v.declarar !== 'boolean') return", "    if (false) return"),
 ('R1 a chave repetida entra de novo', S, RT, "        if (ja) { resultado.push({ nome: a.nome, status: 'DUPLICADA'", "        if (false) { resultado.push({ nome: a.nome, status: 'DUPLICADA'"),
 ('R2 o mes declarado aceita a nota', S, RT, "        if (await declaracaoDoMes(tenantId, competencia)) {", "        if (false) {"),
 ('R3 o historico sem o saldo a transportar', S, RT, "icms_saldo_credor_transportar: r.apuracao.icmsTransportar,", ""),
 ('R4 a declaracao com nota no mes', S, RT, "    if (Number(contagem.count ?? 0) > 0) return", "    if (false) return"),
 ('R5 desfazer apaga quem', S, RT, ".update({ desfeito_em: new Date().toISOString(), desfeito_por: userId })", ".update({ desfeito_em: new Date().toISOString() })"),
 ('R6 a nota de outro tenant no mes', S, RT, "db().from('sped_nota_saida').select('id, chave, numero, serie, conteudo')\n        .eq('tenant_id', tenantId)", "db().from('sped_nota_saida').select('id, chave, numero, serie, conteudo')\n        .eq('tenant_id', tenantId).eq('numero', 'nenhum')"),
 ('T1 o declarar sempre visivel', TE, TL, "{!lista.length && <Button", "{<Button"),
 ('T2 a pergunta sem resposta sem marca', TE, TL, "{!v(q.chave) && <Tag color=\"red\"", "{false && <Tag color=\"red\""),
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
        r = subprocess.run(['npx', 'jest', '--silent', *testes], cwd=R, capture_output=True, text=True, timeout=600).returncode
    finally:
        p.write_text(orig)
    print(f"{nome}: {'MORTA' if r else 'SOBREVIVEU'}", flush=True)
    if not r: vivas.append(nome)
print(f'{len(escolhidas) - len(vivas)} de {len(escolhidas)} mortas. SOBREVIVERAM:', vivas)
sys.exit(1 if vivas else 0)
