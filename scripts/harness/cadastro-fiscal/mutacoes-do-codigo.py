#!/usr/bin/env python3
"""Mutações do CÓDIGO novo do cadastro fiscal para emitir (dono do produto, 29/12/2026): cada troca tem de derrubar uma das suítes do seu grupo.
Restaura o arquivo depois de cada uma; antes de rodar qualquer suíte, todas as trocas são conferidas (`trecho_unico.py`: o trecho que não
aparece exatamente uma vez aborta com código 3, mutacao-que-nao-se-aplica.md). Roda SOZINHO e numa worktree própria
(mutacao-na-arvore-de-trabalho.md). Uso: python3 mutacoes-do-codigo.py [I1 ...].
"""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(R / 'scripts/harness'))
from trecho_unico import exigir_trecho_unico  # noqa: E402
T = 'src/utils/__tests__/'
RG = [T+'cadastro-fiscal-regras.test.ts']; RO = [T+'cadastro-fiscal-rotas.test.ts']; TL = [T+'cadastro-fiscal-tela.test.tsx']; XS = [T+'nfe-xsd.test.ts']; NR = [T+'nfe-rascunho.test.ts']
IE = 'src/utils/fiscal/inscricao-estadual.ts'; ED = 'src/utils/fiscal/emitente-e-destinatario.ts'; CP = 'src/utils/fiscal/classificacao-do-produto.ts'; CF = 'src/utils/fiscal/cfop.ts'
PA = 'src/utils/fiscal/pronto-para-emitir.ts'; VC = 'src/utils/fiscal/validacao-do-cadastro-fiscal.ts'; CO = 'src/utils/fiscal/consulta-publica.ts'; CG = 'src/utils/fiscal/cliente-para-gravar.ts'
SV = 'src/lib/fiscal/cadastro-fiscal-servidor.ts'; CS = 'src/lib/fiscal/consulta-publica-servidor.ts'; PO = 'src/lib/fiscal/rota-do-cadastro-fiscal.ts'
RA = 'src/utils/nfe/rascunho-da-nfe.ts'; X = 'src/utils/nfe/xml-da-nfe.ts'; VA = 'src/utils/nfe/validacao-da-nfe.ts'; SP = 'src/lib/sped/sped-servidor.ts'
API = 'src/pages/api/fiscal/'; BL = 'src/page-parts/clientes/bloco-fiscal-do-cliente.component.tsx'; CFG = 'src/page-parts/fiscal/configuracao-fiscal.component.tsx'
M = [
 ('I1 o SP sem o 2º verificador', IE, RG, "?? confere((soma(d, [3, 2, 10, 9, 8, 7, 6, 5, 4, 3, 2]) % 11) % 10, d, 11, 'o 2º dígito verificador'),", ","),
 # (a 1ª bateria trocava onzeMenos por mod11 no RS: as duas dão 0 no resto 0 e no resto 1 — mutante EQUIVALENTE, trocado por este)
 ('I2 o RS com o 1º peso trocado', IE, RG, "    RS: (d) => tamanho(d, 10) ?? confere(onzeMenos(soma(d, [2, 9, 8, 7, 6, 5, 4, 3, 2])), d, 9),", "    RS: (d) => tamanho(d, 10) ?? confere(onzeMenos(soma(d, [3, 9, 8, 7, 6, 5, 4, 3, 2])), d, 9),"),
 ('I3 o MG sem somar os algarismos', IE, RG, "return t + Math.floor(p / 10) + (p % 10) }, 0)", "return t + p }, 0)"),
 ('I4 a BA com o módulo trocado', IE, RG, "const modulo10 = ['0', '1', '2', '3', '4', '5', '8'].includes(chave)", "const modulo10 = true"),
 ('I5 a IE sem conferir o tamanho', IE, RG, "const tamanho = (d: string, ...t: number[]) => (t.includes(d.length) ? null :", "const tamanho = (d: string, ...t: number[]) => (true ? null :"),
 ('I6 ISENTO aceito', IE, RG, "    if (bruto === 'ISENTO') return { ok: false,", "    if (bruto === 'ISENTO') return { ok: true, digitos: bruto } as ResultadoDaIe\n    if (false) return { ok: false,"),
 ('E1 o CNPJ do emitente sem o dígito', ED, RG+RO, "    else if (!cnpjValido(e.cnpj)) add('CNPJ'", "    else if (false) add('CNPJ'"),
 ('E2 a IE do emitente sem a UF', ED, RG+RO, "    else if (tem(e.uf)) { const v = validarInscricaoEstadual(e.ie, e.uf); if ('motivo' in v) add('IE'", "    else if (false) { const v = validarInscricaoEstadual(e.ie, e.uf); if ('motivo' in v) add('IE'"),
 ('E3 o híbrido com padrão 1', ED, RG+RO, "if (regime === 'SIMPLES_HIBRIDO') return crtDoSimplesHibrido === 1 || crtDoSimplesHibrido === 2 ? crtDoSimplesHibrido : null", "if (regime === 'SIMPLES_HIBRIDO') return crtDoSimplesHibrido === 2 ? 2 : 1"),
 ('E4 o indIEDest com padrão', ED, RG+RO, "    if (ind !== 1 && ind !== 2 && ind !== 9) add('indIEDest'", "    if (false) add('indIEDest'"),
 ('E5 o contribuinte sem IE aceito', ED, RG, "    if (ind === 1 && !ie) add('IE'", "    if (false) add('IE'"),
 ('E6 o IBGE de outra UF aceito', ED, RG+RO, "    if (u && CODIGO_DA_UF[u] && !c.startsWith(CODIGO_DA_UF[u])) return", "    if (false) return"),
 ('E7 o CPF/CNPJ do cliente sem o dígito', ED, RG, "    else if (pj ? !cnpjValido(doc) : !cpfValido(doc)) add(", "    else if (false) add("),
 ('C1 a categoria vence o produto', CP, RG+RO, "r[c] = presente(p) ? { valor: p as string | number, origem: 'PRODUTO' } : presente(k)", "r[c] = presente(k) ? { valor: k as string | number, origem: 'CATEGORIA' } : presente(p)"),
 ('C2 sem herança', CP, RG+RO, ": presente(k) ? { valor: k as string | number, origem: 'CATEGORIA' } : { valor: null, origem: null }", ": { valor: null, origem: null }"),
 ('C3 o NCM de 7 dígitos aceito', CP, RG+RO, "return d.length === 8 ? { valor: d } : { erro:", "return d.length >= 7 ? { valor: d } : { erro:"),
 ('C4 a origem 9 aceita', CP, RG, "case 'origem_mercadoria': return /^[0-8]$/.test(t)", "case 'origem_mercadoria': return /^[0-9]$/.test(t)"),
 ('C5 o par do IBS/CBS solto', CP, RG, "if (('cst_ibs_cbs_code' in valores || 'cclass_trib' in valores) && (valores.cst_ibs_cbs_code == null) !== (valores.cclass_trib == null)) {", "if (false) {"),
 ('C6 campo desconhecido aceito', CP, RG+RO, "if (!(permitidos as readonly string[]).includes(k)) { erros.push(", "if (false) { erros.push("),
 ('C7 o CST do regime normal no Simples', CP, RG, "else if (simples && !(CSOSN as readonly string[]).includes(icms)) f.push(", "else if (false) f.push("),
 ('C8 o IPI sem cobrança onde existe', CP, RG+RO, "    if (opts.existeIpi) {", "    if (false) {"),
 ('F1 o não contribuinte vira contribuinte', CF, RG+TL, "        else if (a.indIEDest === 9) quem = 'NAO_CONTRIBUINTE'", "        else if (a.indIEDest === 9) quem = 'CONTRIBUINTE'"),
 ('F2 o isento com regra', CF, RG, "        else if (a.indIEDest === 2) return { cfop: null,", "        else if (a.indIEDest === 2) quem = 'CONTRIBUINTE'\n        else if (false) return { cfop: null,"),
 ('F3 a 6108 trocada pela 6102', CF, RG, "cfop: '6108', descricao", "cfop: '6102', descricao"),
 ('F4 o destino pela UF invertido', CF, RG+RO, "const destino: Destino = ue === ud ? 'INTERNA' : 'INTERESTADUAL'", "const destino: Destino = ue !== ud ? 'INTERNA' : 'INTERESTADUAL'"),
 ('F5 o CFOP escolhido de entrada aceito', CF, RG, "return /^[56]\\d{3}$/.test(t)", "return /^\\d{4}$/.test(t)"),
 ('N1 o CFOP escolhido ignorado', RA, TL, "        if (escolhido) {\n            cfop = escolhido", "        if (false) {\n            cfop = escolhido"),
 ('N2 o CFOP escolhido sem conferir o destino', RA, TL, "if (idDest && escolhido[0] !== (idDest === 1 ? '5' : '6')) add(", "if (false) add("),
 ('N3 o CRT 2 sem CST', RA, XS, "        } else if (crt === 2 || crt === 3) {", "        } else if (crt === 3) {"),
 ('N4 a IM longa vai ao XML', RA, NR+XS+RG, "if ((e.inscricaoMunicipal ?? '').trim().length > 15) add(", "if (false) add("),
 ('N5 o gRed não acusado', RA, NR+RO+TL+XS+RG, "if (['011', '200', '515'].includes(cst)) add(", "if (false) add("),
 ('X1 o XML sem a IM e o CNAE', X, XS, "${so(e.inscricaoMunicipal) ? `${tag('IM', (e.inscricaoMunicipal ?? '').trim())}${so(e.cnae).length === 7 ? tag('CNAE', so(e.cnae)) : ''}` : ''}", ""),
 ('V1 o cfopPorItem sem conferir', VA, NR+RG, "            const c = validarCfopEscolhido(v)\n            if ('erro' in c) return", "            const c = { cfop: String(v) }\n            if (false) return"),
 ('P1 o painel conta o cliente incompleto', PA, RO+RG, ".filter((c) => c.faltas.length > 0)\n", ".filter((c) => c.faltas.length > 99)\n"),
 ('P2 o painel com 0% no total zero', PA, TL+RO+RG, "const pct = (completos: number, total: number) => (total === 0 ? null :", "const pct = (completos: number, total: number) => (total === 0 ? 0 :"),
 ('P3 pronto sem a empresa completa', PA, RO+RG, "pronto: faltasEmpresa.length === 0 && clientesCompletos > 0 && produtosCompletos > 0,", "pronto: clientesCompletos > 0 && produtosCompletos > 0,"),
 ('A1 a empresa aceita CNPJ inválido', VC, RO, "        else if (!cnpjValido(b.cnpj)) erros.push(", "        else if (false) erros.push("),
 ('A2 a empresa aceita IE de outra UF', VC, RO, "else { const v = validarInscricaoEstadual(b.ie, uf); if ('motivo' in v) erros.push(", "else { const v = validarInscricaoEstadual(b.ie, uf); if (false) erros.push("),
 ('A3 a empresa aceita campo desconhecido', VC, RO, "const erros: string[] = Object.keys(b).filter((k) => !(CAMPOS as readonly string[]).includes(k))", "const erros: string[] = Object.keys(b).filter(() => false)"),
 ('A4 o IBGE da empresa sem a UF', VC, RO, "            const motivo = ibgeDaUf(c, uf, 'da empresa')\n", "            const motivo = ibgeDaUf(c, null, 'da empresa')\n"),
 ('Q1 o IBGE de outra UF aceito na busca', CO, RO, "return d.length === 7 && !ibgeDaUf(d, uf, '') ? d : null", "return d.length === 7 ? d : null"),
 ('Q2 sem o "erro" do ViaCEP', CO, RO, "    if (o.erro === true || o.erro === 'true') return null\n", "\n"),
 ('Q3 sem o tipo do logradouro', CO, RO, "logradouro: logr ? (tipo && !logr.toUpperCase().startsWith(tipo.toUpperCase()) ? `${tipo} ${logr}`.slice(0, 60) : logr) : null,", "logradouro: logr,"),
 ('K1 sem cache', CS, RO, "    if (c && c.ate > agora) return c.valor as Consulta<T>\n", "\n"),
 ('K2 sem limite', CS, RO, "    if (janela.length >= BUSCAS_POR_MINUTO) { usos.set(userId, janela); return false }\n", "\n"),
 ('K3 a falha no cache', CS, RO, "    if (!('falha' in r)) {\n", "    if (true) {\n"),
 ('K4 sem timeout', CS, RO, "    const relogio = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS)", "    const relogio = setTimeout(() => undefined, TEMPO_LIMITE_MS)"),
 ('S1 a categoria de outra empresa gravada', SV, RO, "    const ja = conferir('product_sections', await db().from('product_sections').select('id').eq('tenant_id', tenantId).eq('id', id).maybeSingle())", "    const ja = conferir('product_sections', await db().from('product_sections').select('id').eq('id', id).maybeSingle())"),
 ('S2 sem a queda para o produto sozinho', SV, RO, "    if (r.error && ehEstruturaAusente(r.error) && /product_sections/.test(r.error.message ?? '')) return", "    if (false) return"),
 ('S3 sem reler os ajustes sem o CRT', SV, RO, "    if (ajustesLidos.error && ehEstruturaAusente(ajustesLidos.error)) ajustesLidos =", "    if (false) ajustesLidos ="),
 ('S4 a IE gravada na tabela errada', SV, RO, "    if ('ie' in m) dosAjustes.inscricao_estadual = m.ie", "    if ('ie' in m) daConfig.inscricao_estadual = m.ie"),
 ('S5 o NCM efetivo sem a categoria na nota', SV, RO, "    const e = classificacaoEfetiva(valores(p), valores(cat))\n    return {\n        codigo:", "    const e = classificacaoEfetiva(valores(p), null)\n    return {\n        codigo:"),
 ('O1 a empresa gravada por quem não é admin', PO, RO, "    if (acesso === 'admin' && !(caller.role === 'admin' || caller.is_super_admin)) {", "    if (false) {"),
 ('B1 o SPED com o emitente da leitura antiga', SP, RO, "            nome: emitente.razaoSocial, cnpj: emitente.cnpj,", "            nome: emitente.fantasia, cnpj: emitente.cnpj,"),
 ('B2 o 0200 sem o NCM herdado', SP, RO, "const f = produtoFiscalDaLinha(p); itens.push({ codigo: p.id, descricao: p.name, unidade: (p.unit ?? '').toUpperCase(), tipo: '04', ncm: digitos(f.ncm) || null,", "const f = produtoFiscalDaLinha(p); itens.push({ codigo: p.id, descricao: p.name, unidade: (p.unit ?? '').toUpperCase(), tipo: '04', ncm: digitos(p.ncm_code as string) || null,"),
 ('G1 o cliente grava o indicador com padrão 9', CG, TL, "c.ind_ie_dest = v.ind_ie_dest === 1 || v.ind_ie_dest === 2 || v.ind_ie_dest === 9 ? v.ind_ie_dest : null", "c.ind_ie_dest = v.ind_ie_dest === 1 || v.ind_ie_dest === 2 || v.ind_ie_dest === 9 ? v.ind_ie_dest : 9"),
 ('G2 o cliente aceita IE inválida', CG, TL, "if (ie) { const r = validarInscricaoEstadual(ie, uf || null); if ('motivo' in r) e.push(", "if (ie) { const r = validarInscricaoEstadual(ie, uf || null); if (false) e.push("),
 ('U1 a busca do CEP sem o IBGE', BL, TL, "        form.setFieldValue(n('codigo_municipio_ibge'), e.codigoMunicipio)\n    }", "    }"),
 ('U2 a IE do bloco sem a UF', BL, TL, "                            const x = validarInscricaoEstadual(v, getFieldValue(n('state_code')))", "                            const x = { ok: true } as { ok: true } | { motivo: string }"),
 ('U3 a sugestão aplicada sozinha', CFG, TL, "<Button size=\"small\" onClick={() => { setAberta(c); setValores({ ...c.valores }) }}>", "<Button size=\"small\" onClick={() => { setAberta(c); setValores({ ...c.valores, ncm_code: ncmDaFamilia(c.nome) }) }}>"),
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
