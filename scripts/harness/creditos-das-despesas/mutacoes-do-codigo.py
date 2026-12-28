#!/usr/bin/env python3
"""Mutações do CÓDIGO novo da seção Créditos das despesas e da tela Créditos de impostos (28/12/2026): cada troca tem de derrubar uma das
suítes do seu grupo. Restaura o arquivo depois de cada uma; o trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar
suíte (mutacao-que-nao-se-aplica.md). Roda SOZINHO, numa worktree própria (mutacao-na-arvore-de-trabalho.md): o caminho do repositório é o da
cópia deste arquivo. Uso: python3 mutacoes-do-codigo.py [C1 C2 ...]."""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
T = 'src/utils/__tests__/'
T1 = [T+'creditos-das-despesas.test.ts']; T2 = [T+'creditos-das-despesas-tela.test.tsx']
CD = 'src/utils/creditos/credito-da-despesa.ts'; VD = 'src/utils/creditos/validacao-dos-creditos.ts'; DX = 'src/utils/creditos/documento-do-xml.ts'
DU = 'src/utils/creditos/duplicidade.ts'; QD = 'src/utils/creditos/quadro-de-creditos.ts'; SV = 'src/lib/creditos/creditos-servidor.ts'
PT = 'src/lib/creditos/porta-dos-creditos.ts'; DS = 'src/utils/creditos/documento-da-secao.ts'; SC = 'src/components/creditos/secao-creditos.component.tsx'
CI = 'src/page-parts/creditos/creditos-de-impostos.component.tsx'; AD = 'src/components/creditos/aviso-de-duplicidade.component.tsx'
CP = 'src/utils/estoque/condicao-de-pagamento.ts'; NA = 'src/utils/creditos/creditos-das-notas-antigas.ts'; QR = 'src/pages/api/creditos/quadro.ts'
# o livro novo na DRE, no Hub e na Análise Financeira, e os dois grupos do crédito (28/12/2026)
T3 = [T+'creditos-do-livro-na-dre.test.ts']
LD = 'src/utils/creditos/creditos-do-livro-na-dre.ts'; BL = 'src/utils/creditos/buscar-creditos-do-livro.ts'; RD = 'src/pages/api/creditos/dre.ts'
YE = 'src/utils/dre-ano-entradas.ts'; HE = 'src/utils/hub-engine.ts'; DF = 'src/pages/dfc/index.tsx'; CU = 'src/utils/custo-produtos-no-dre.ts'
M = [
 ('C1 o CBS na entrada', CD, T1, "COFINS: 'ENTRADA', CBS: 'LIQUIDACAO', IBS: 'LIQUIDACAO',", "COFINS: 'ENTRADA', CBS: 'ENTRADA', IBS: 'LIQUIDACAO',"),
 ('C2 o ICMS de 2026 vira teste', CD, T1+T2, "return (tributo === 'CBS' || tributo === 'IBS') && !!emitidaEm", "return !!emitidaEm"),
 ('C3 o PIS lido na bandeira do ICMS', CD, T1, "PIS: 'PIS_COFINS', COFINS: 'PIS_COFINS'", "PIS: 'ICMS', COFINS: 'PIS_COFINS'"),
 ('C4 o vedado nao e recusado', CD, T1, "    if (vedados.length) return", "    if (false) return"),
 ('C5 a previa sem a sobra na ultima', CD, T1+T2, "const f = i === parcelas.length - 1 ?", "const f = false ?"),
 ('C6 o IS sem a recusa nomeada', VD, T1, "    if ('IS' in v) return { ok: false, erro: RECUSA_DO_IS }\n", "\n"),
 ('C7 o corpo aceita o tenant', VD, T1, "campos(corpo, ['contaId', 'documento', 'estoqueNotaId', 'anexo'], 'corpo')", "campos(corpo, ['contaId', 'documento', 'estoqueNotaId', 'anexo', 'tenant_id'], 'corpo')"),
 ('C8 o anexo pelo nome', VD, T1, "    const extensao = extensaoDoAnexo(bytes)\n", "    const extensao = extensaoDoAnexo(bytes) ?? 'pdf'\n"),
 ('C9 a entrada no futuro passa', VD, T1, "    if (dataEntrada > hoje) return", "    if (false) return"),
 ('C10 o NF3e sem o nome', DX, T1, "    if (outro) return", "    if (false) return"),
 ('C11 o ICMS do CST 60 sugerido', DX, T1, "const icmsOk = t.icmsCst ? cstIcmsGeraCredito(t.icmsCst) !== false : true", "const icmsOk = true"),
 ('C12 o mesmo CNPJ nao pesa', DU, T1+T2, "if (ident.cnpj && c.referencia?.cnpj === ident.cnpj)", "if (false)"),
 ('C13 o numero vazio casa tudo', CP, T1, "const numero = semZeros ? new RegExp(`(^|[^0-9])0*${semZeros}([^0-9]|$)`) : null", "const numero = new RegExp(`(^|[^0-9])0*${semZeros}([^0-9]|$)`)"),
 ('C14 o saldo nao acumula', QD, T1, "            saldo = disponivel\n", "            saldo = inicial\n"),
 ('C15 o estornado sem mes', QD, T1, "l.status === 'ESTORNADO' && l.competencia?.slice(0, 7) === mes).reduce", "l.status === 'ESTORNADO').reduce"),
 ('C16 a matriz nao confere no servidor', SV, T1, "        if ('recusa' in conferido) return", "        if (false) return"),
 ('C17 o XML de outra empresa passa', SV, T1, "if (d.destinatarioCnpj && cnpjDaEmpresa && d.destinatarioCnpj !== cnpjDaEmpresa) {", "if (false) {"),
 ('C18 o anexo fica orfao', SV, T1, "        if (anexo) await supabaseAdmin.storage.from(BUCKET_DOS_ANEXOS).remove([anexo])\n", "\n"),
 ('C19 a gravacao so pede ver', PT, T1, "const pode = acesso === 'ver' ?", "const pode = acesso !== 'nada' ?"),
 ('C20 a ligada aparece sem documento', SV, T1, "return l.filter((x) => !comDocumento.has(String(x.id)) && ", "return l.filter((x) => true && "),
 # C21 era tirar o `.is('purchase_invoice_id', null)` da consulta da lista "sem documento": desde 28/12/2026 (as notas antigas) a mesma conta sai
 # também pelo `temCreditoAntigo`, e o filtro da consulta virou só economia de leitura (mutação equivalente). A troca agora é no critério.
 ('C21 a nota de compra antiga nao conta como nota antiga', SV, T1, "const temCreditoAntigo = (c: Record<string, unknown>) => !!c.purchase_invoice_id ||", "const temCreditoAntigo = (c: Record<string, unknown>) => false ||"),
 ('C22 a conta de outra empresa e lida', SV, T1, ".eq('tenant_id', tenantId).eq('id', contaId).eq('type', 'EXPENSE')", ".eq('id', contaId).eq('type', 'EXPENSE')"),
 ('C23 sem documento abre as linhas', DS, T2, "export const linhasHabilitadas = (d: DocumentoDaSecao) => d.modo === 'MANUAL' || d.modo === 'XML'", "export const linhasHabilitadas = (d: DocumentoDaSecao) => !!d"),
 ('C24 o vedado fica aberto', SC, T2, "const desabilitada = !habilitadas || l.vedado", "const desabilitada = !habilitadas"),
 ('C25 o aviso some', SC, T2, "type=\"warning\" showIcon message={AVISO_SEM_DOCUMENTO} description={AVISO_DEVERIA_HAVER_NOTA}", "type=\"warning\" showIcon message=\"\" description={AVISO_DEVERIA_HAVER_NOTA}"),
 ('C26 2026 sem a marca na tela', CI, T2, "            {tem2026 && (", "            {false && ("),
 ('C27 o clique nao mostra a origem', CI, T2, "linhas={aberto.map((id) => porId.get(id)).filter((l): l is LinhaComOrigem => !!l)}", "linhas={[]}"),
 ('C28 o vinculo esquece que ja tem documento', AD, T2, "jaTemDocumento: !!alvo.referencia })", "jaTemDocumento: false })"),
 # as notas antigas na tela (o mesmo que a DRE lê) e os comprovantes que não são nota fiscal (dono do produto, 28/12/2026)
 ('C29 a nota antiga nao paga entra apropriada', NA, T1, "status: paga ? 'APROPRIADO' : 'A_APROPRIAR'", "status: 'APROPRIADO'"),
 ('C30 a nota antiga inativa entra', NA, T1, "if (c.ativa !== true || c.grupo", "if (c.grupo"),
 ('C31 a nota antiga ignora o regime', NA, T1, "const tributos = tributosCreditaveisDoRegime(regime)", "const tributos = tributosCreditaveisDoRegime('LUCRO_REAL')"),
 ('C32 a nota antiga de outro grupo entra', NA, T1, "|| c.grupo !== 'CUSTO_PRODUTOS' ||", "||"),
 ('C33 o CBS antigo de 2026 nao e teste', NA, T1, "anoTeste: NA_LIQUIDACAO.has(tributo) && c.vencimento.slice(0, 4) === '2026'", "anoTeste: false"),
 ('C34 a nota antiga no mes do pagamento', NA, T1, "competencia: paga ? c.vencimento : null", "competencia: paga ? c.pagoEm : null"),
 ('C35 o quadro sem as notas antigas', QR, T1, "const linhas = [...doLivro, ...antigas]", "const linhas = [...doLivro]"),
 ('C36 o bloco antigo sem nota de compra passa', SV, T1, "|| VALORES_DO_BLOCO_ANTIGO.some(", "|| false && VALORES_DO_BLOCO_ANTIGO.some("),
 ('C37 o zero do bloco antigo conta como credito', SV, T1, "return Number.isFinite(v) && v !== 0 })", "return Number.isFinite(v) })"),
 ('C38 o comprovante exige numero', VD, T1, "if (!vazio(d.numero) || exigeNumeroECnpj(tipo)) {", "if (true) {"),
 ('C39 o comprovante exige CNPJ', VD, T1, "if (!vazio(d.emitenteCnpj) || exigeNumeroECnpj(tipo)) {", "if (true) {"),
 ('C40 a nota fiscal sem numero passa', VD, T1, "if (!vazio(d.numero) || exigeNumeroECnpj(tipo)) {", "if (!vazio(d.numero)) {"),
 ('C41 todo tipo exige numero e CNPJ', CD, T1+T2, "NOTAS_FISCAIS.includes(tipo)", "true"),
 ('C42 a tela pede numero da fatura', DS, T1, "const falta = [nota && !d.numero.trim() && 'o número',", "const falta = [!d.numero.trim() && 'o número',"),
 ('C43 a tela manda o CNPJ vazio', DS, T1, "if (digitos) documento.emitenteCnpj = d.emitenteCnpj", "documento.emitenteCnpj = d.emitenteCnpj"),
 ('C44 a frase sem o tipo do comprovante', DU, T1, "d.referencia.rotulo ?? 'documento'", "'documento'"),
 ('C45 a referencia sem o rotulo', SV, T1, "rotulo: ROTULO_DO_TIPO[d.tipo as TipoDeDocumento] ?? String(d.tipo), ", ""),
 ('C46 a secao nao ve o bloco antigo', SV, T1, "if (serie.some(temCreditoAntigo))", "if (serie.some((x) => x.purchase_invoice_id))"),
 ('C47 o numero da fatura parece obrigatorio', SC, T2, "placeholder={exigeNumeroECnpj(valor.tipo) ? 'Número' : 'Número (opcional)'}", "placeholder=\"Número\""),
 ('C48 a explicacao do comprovante some', SC, T2, "{valor.modo === 'MANUAL' && !exigeNumeroECnpj(valor.tipo) && (", "{false && ("),
 ('C49 a marca de nota antiga some', CI, T2, "{l.origem.notaAntiga && <Tag", "{false && <Tag"),
 ('C50 o aviso de nota antiga some', CI, T2, "{antigas.length > 0 && (", "{false && ("),
 ('C51 a nota antiga sem numero e fornecedor', CI, T2, "    if (l.origem.notaAntiga) {", "    if (false) {"),
 ('C52 o numero da nota de compra se perde', SV, T1, "numero: (n.invoice_number as string | null) ?? null", "numero: null"),
 ('C53 o livro sem o filtro do status', LD, T3, "if (l.status !== 'APROPRIADO' || !l.competencia) continue", "if (!l.competencia) continue"),
 ('C54 a conta inativa entra', LD, T3, "c.ativa !== true || ", ""),
 ('C55 a conta de outro grupo entra', LD, T3, "c.grupo !== 'CUSTO_PRODUTOS' || ", ""),
 ('C56 a nota antiga duplica pelo livro', LD, T3, " || contaPeloCaminhoAntigo(c.tributosAntigos)) continue", ") continue"),
 ('C57 o IS vira credito', LD, T3, "IBS: 'ibs' }", "IBS: 'ibs', IS: 'ibs', ICMS_ST: 'icms', DIFAL: 'icms' }"),
 ('C58 o bloco antigo em zero bloqueia o livro', LD, T3, "return Number.isFinite(v) && v !== 0 })", "return t[k] != null })"),
 ('C59 o livro ignora o regime', LD, T3, "creditoRecuperavelDaCompra(tributos, regime)", "creditoRecuperavelDaCompra(tributos, 'LUCRO_REAL')"),
 ('C60 a DRE nao soma o livro', YE, T3, "    acumularCreditoDoLivro(creditoDeCompraPorMes, tributosDaCompraPorMes, monthDef.value, tributos, regime)\n", "\n"),
 ('C61 a DRE soma o livro de outro ano', YE, T3, "    if (mesIso.slice(0, 4) !== String(_year)) continue\n", "\n"),
 ('C62 a DRE perde o mes so com credito', YE, T3, "Array.from(new Set([...Object.keys(custoProdutosBrutoPorMes), ...Object.keys(creditoDeCompraPorMes)]))", "Object.keys(custoProdutosBrutoPorMes)"),
 ('C63 o Hub soma o mes corrente', HE, T3, "    if (mes > endCutoffStr.slice(0, 7)) continue\n", "\n"),
 ('C64 o Hub do mes anterior soma todos', HE, T3, "    if (mes !== prevMonthStr.slice(0, 7)) continue\n", "\n"),
 ('C65 o Hub perde o mes so com credito', HE, T3, "Array.from(new Set([...Object.keys(brutoPorMes), ...Object.keys(creditoPorMes)]))", "Object.keys(brutoPorMes)"),
 ('C66 a DFC nao tira do custo liquido', DF, T3, "    data.custoProduto[monthKey] -= credito\n", "\n"),
 ('C67 a DFC nao poe nos recuperaveis', DF, T3, "    data.impostosRecuperaveisCusto[monthKey] += credito\n", "\n"),
 ('C68 a DFC soma outro ano', DF, T3, "    if (mesIso.slice(0, 4) !== String(livro?.ano)) continue\n", "\n"),
 ('C69 a DFC ignora o regime', DF, T3, "creditoRecuperavelDaCompra(tributos, livro?.regime)", "creditoRecuperavelDaCompra(tributos, 'LUCRO_REAL')"),
 ('C70 a rota sem permissao', RD, T3, "const pode = await podeVerModulo(caller as ChamadorAutorizado, MODULES.CASH_FLOW) || await podeVerModulo(caller as ChamadorAutorizado, MODULES.DFC)", "const pode = true"),
 ('C71 a rota recusa a Analise Financeira', RD, T3, " || await podeVerModulo(caller as ChamadorAutorizado, MODULES.DFC)", ""),
 ('C72 a rota le outra empresa', SV, T3, ".eq('tenant_id', tenantId).eq('status', 'APROPRIADO')", ".eq('status', 'APROPRIADO')"),
 ('C73 a rota le o estornado', SV, T3, ".eq('status', 'APROPRIADO').gte('competencia', de)", ".gte('competencia', de)"),
 ('C74 a rota le depois do periodo', SV, T3, ".gte('competencia', de).lte('competencia', ate).order('id')", ".gte('competencia', de).order('id')"),
 ('C75 a rota le a conta de outra empresa', SV, T3, "`id, expense_group, is_active, ${VALORES_DO_BLOCO_ANTIGO.join(', ')}`).eq('tenant_id', tenantId)", "`id, expense_group, is_active, ${VALORES_DO_BLOCO_ANTIGO.join(', ')}`)"),
 ('C76 sem a tabela vira aviso', BL, T3, "        if (r.status === 409) return { porMes: {}, aviso: null }\n", "\n"),
 ('C77 a falha sem aviso', BL, T3, "if (!r.ok) return { porMes: {}, aviso: AVISO_DO_LIVRO_NAO_LIDO }", "if (!r.ok) return { porMes: {}, aviso: null }"),
 ('C78 o IPI por dentro', CU, T3, "campos: ['icms', 'pis', 'cofins'] }", "campos: ['icms', 'pis', 'cofins', 'ipi'] }"),
 ('C79 o PIS por fora', CU, T3, "return (GRUPOS_DO_CREDITO.porDentro.campos as readonly string[]).includes(campo) ? 'porDentro' : 'porFora'", "return (['icms'] as readonly string[]).includes(campo) ? 'porDentro' : 'porFora'"),
 ('C80 o grupo sem subtotal', CU, T3, "    linhas.push({ key: g.key, label: g.label, ordem: g.ordem, valor: doGrupo.reduce((a, d) => a + d.valor, 0), grupo: true })\n", "\n"),
 ('C81 o grupo depois dos tributos', CU, T3, "ordem: 9_993.5, campos", "ordem: 9_996.5, campos"),
 ('C82 a tela sem o grupo', CU, T2, "return ROTULO_DO_GRUPO_DO_CREDITO[grupoDoCredito(campo as keyof TributosDaCompra)]", "return null"),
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
