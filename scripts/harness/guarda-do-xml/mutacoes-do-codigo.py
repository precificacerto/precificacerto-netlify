#!/usr/bin/env python3
"""Mutações do CÓDIGO novo da guarda do XML e dos destacados (29/12/2026): cada troca tem de derrubar uma das suítes do seu grupo. Restaura o
arquivo depois de cada uma; o trecho que não aparece exatamente uma vez aborta com código 3 antes de rodar suíte (mutacao-que-nao-se-aplica.md).
Roda SOZINHO, numa worktree própria (mutacao-na-arvore-de-trabalho.md): o caminho do repositório é o da cópia deste arquivo.
Uso: python3 mutacoes-do-codigo.py [G1 G2 ...]."""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
T = 'src/utils/__tests__/'
TG = [T+'guarda-do-xml.test.ts']; TT = [T+'guarda-do-xml-tela.test.tsx']; TC = [T+'estoque-contas-a-pagar.test.ts']
NF = 'src/utils/estoque/nfe.ts'; PV = 'src/utils/estoque/previa-da-nota.ts'; ES = 'src/lib/estoque/estoque-servidor.ts'; CS = 'src/lib/creditos/creditos-servidor.ts'
RX = 'src/pages/api/estoque/notas/xml.ts'; RC = 'src/pages/api/creditos/xml-da-conta.ts'; RE = 'src/lib/estoque/rota-do-estoque.ts'
NC = 'src/page-parts/estoque/notas-e-contas-a-pagar.component.tsx'; SC = 'src/components/creditos/secao-creditos.component.tsx'; AL = 'src/utils/estoque/arquivos-do-lote.ts'
M = [
 ('G1 o vProd nao e lido', NF, TG, "produtos: numeroDe(inf, 'total/ICMSTot/vProd', 'total')", "produtos: null"),
 ('G2 o IPI lido do ICMS', NF, TG, "ipi: numeroDe(inf, 'total/ICMSTot/vIPI', 'total')", "ipi: numeroDe(inf, 'total/ICMSTot/vICMS', 'total')"),
 ('G3 os totais nao vao a funcao', PV, TG+TC, "        destacados: destacadosDaNota(p.nota, p.itens),", "        destacados: tributosDestacados(p.itens),"),
 ('G4 o ausente vira zero', PV, TG+TC, "produtos: t?.produtos ?? null,", "produtos: t?.produtos ?? 0,"),
 ('G5 o arquivo nao vai a funcao', ES, TG, "{ ...corpoDaNota(p, fiscal, 'XML', p.nota.emitidaEm), xml: arquivo.texto }", "corpoDaNota(p, fiscal, 'XML', p.nota.emitidaEm)"),
 ('G6 sem a guarda grava assim mesmo', ES, TG, "    if (arquivos.length) await exigirGuardaDoXml(tenantId)\n", "\n"),
 ('G7 sem o limite de bytes', ES, TG, "    if (bytes > LIMITE_DO_ARQUIVO_XML) return", "    if (false) return"),
 ('G8 o limite em caracteres', ES, TG, "    const bytes = Buffer.byteLength(texto, 'utf8')\n", "    const bytes = texto.length\n"),
 ('G9 o arquivo de outra empresa', ES, TG, "select('chave, sha256, conteudo').eq('tenant_id', tenantId).eq(coluna, id)", "select('chave, sha256, conteudo').eq(coluna, id)"),
 ('G10 o anexar sem conferir o hash', ES, TG, "    if (sha !== n.xml_sha256) return", "    if (false) return"),
 ('G11 o anexar sem conferir a chave', ES, TG, "    if (lida.nota.chave !== n.chave) return", "    if (false) return"),
 ('G12 o anexar da nota de outra empresa', ES, TG, "select('id, numero, serie, chave, xml_sha256, origem').eq('tenant_id', tenantId).eq('id', notaId)", "select('id, numero, serie, chave, xml_sha256, origem').eq('id', notaId)"),
 ('G13 o anexar sem os totais', ES, TG, "p_destacados: { produtos: t?.produtos ?? null,", "p_destacados: { produtos: null,"),
 ('G14 o anexar na manual', ES, TG, "    if (n.origem !== 'XML' || !n.xml_sha256 || !n.chave) return", "    if (!n.xml_sha256 || !n.chave) return"),
 ('G15 a lista sem o arquivo', ES, TG, "xmlGuardado: n.origem !== 'XML' || comXml === null ? null : comXml.has(String(n.id)),", "xmlGuardado: n.origem !== 'XML' || comXml === null ? null : true,"),
 ('G16 a lista quebra sem a guarda', ES, TG, "        if (r.error) { if (estruturaAusente(r.error)) return null;", "        if (r.error) {"),
 ('G17 a rota sem o modulo', RX, TG, "    const caller = await portaDoEstoque(req, res, metodo, metodo === 'GET' ? 'ver' : 'editar')", "    const caller = await portaDoEstoque(req, res, metodo, 'ver')"),
 ('G18 a rota aceita campo a mais', RX, TG, "Object.keys(b).some((k) => k !== 'notaId' && k !== 'xml')", "false"),
 ('G19 o download renderizavel', RE, TG, "    res.setHeader('X-Content-Type-Options', 'nosniff')\n", "\n"),
 ('G20 o download em cache', RE, TG, "    res.setHeader('Cache-Control', 'private, no-store')\n", "\n"),
 ('G21 o download inline', RE, TG, "`attachment; filename=\"NFe${a.chave}.xml\"`", "`inline; filename=\"NFe${a.chave}.xml\"`"),
 ('G22 o id sem conferencia', RX, TG, "            if (!UUID.test(id)) return res.status(400)", "            if (false) return res.status(400)"),
 ('G23 o documento pela funcao antiga', CS, TG, "    const comXml = p.documento.origem === 'XML'\n", "    const comXml = false\n"),
 ('G24 o documento sem a guarda vira 500', CS, TG, "        if (comXml && (r.error.code === 'PGRST202' || r.error.code === '42883')) throw", "        if (false) throw"),
 ('G25 o resumo sem o vProd', CS, TG, "            valorDosProdutos: ouNulo(fin?.produtos_destacado),", "            valorDosProdutos: null,"),
 ('G26 o resumo sem o ICMS contido', CS, TG, "contidos: { icms: ouNulo(fin?.icms_destacado),", "contidos: { icms: null,"),
 ('G27 o resumo sem o IPI por fora', CS, TG, "porFora: { ipi: ouNulo(fin?.ipi_destacado),", "porFora: { ipi: null,"),
 ('G28 o ausente vira zero no resumo', CS, TG, "        const ouNulo = (v: unknown) => (v === null || v === undefined ? null : num(v))\n        // os totais", "        const ouNulo = (v: unknown) => num(v ?? 0)\n        // os totais"),
 ('G29 o select sem os destacados', CS, TG, "    const r = await ler('cbs_destacado, ibs_destacado, produtos_destacado, icms_destacado, pis_destacado, cofins_destacado, ipi_destacado')", "    const r = await ler('cbs_destacado, ibs_destacado')"),
 ('G30 o XML da conta de outra empresa', CS, TG, "    const serie = await lerSerie(tenantId, contaId)\n    if (!serie) return null\n    const ids = serie.map((x) => String(x.id))\n    const [ligacoes, deNota] = await Promise.all([\n        db().from('despesa_documento').select('cash_entry_id, documento_id, estoque_nota_id').eq('tenant_id', tenantId)",
  "    const serie = await lerSerie(tenantId, contaId)\n    if (!serie) return null\n    const ids = serie.map((x) => String(x.id))\n    const [ligacoes, deNota] = await Promise.all([\n        db().from('despesa_documento').select('cash_entry_id, documento_id, estoque_nota_id')"),
 ('G31 a rota da conta sem o modulo', RC, TG, "    const caller = await portaDosCreditos(req, res, 'GET', 'ver')", "    const caller = await portaDosCreditos(req, res, 'GET', 'ver').catch(() => null) ?? { tenant_id: 'x', user_id: 'x' }"),
 ('G32 a secao sem o xml guardado', CS, TG, "xmlGuardado: n.origem === 'XML' ? await temArquivo(tenantId, { estoqueNotaId: notaId }) : null },", "xmlGuardado: null },"),
 ('G33 o botao baixar sempre', NC, TT, "    if (nota.xmlGuardado) {", "    if (nota.xmlGuardado !== null) {"),
 ('G34 o anexar para quem so ve', NC, TT, "            {podeEditar ? (", "            {true ? ("),
 ('G35 a nota manual com aviso', NC, TT, "    if (nota.xmlGuardado === null) return null\n", "\n"),
 ('G36 o link da conta sempre', SC, TT, "{s.documento.xmlGuardado && <>", "{s.documento && <>"),
 ('G37 o texto com a marca de ordem', AL, TG, "export const textoDoXml = (bytes: Uint8Array | ArrayBuffer) => decodificador().decode(bytes)", "export const textoDoXml = (bytes: Uint8Array | ArrayBuffer) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)"),
]
SO = sys.argv[1:]
faltas = [(nome, arq, (R/arq).read_text().count(de)) for nome, arq, _, de, _p in M if (R/arq).read_text().count(de) != 1]
if faltas:
    for nome, arq, n in faltas: print(f'{nome}: TRECHO APARECE {n} VEZES em {arq} — ABORTA')
    sys.exit(3)
lista = [m for m in M if not SO or m[0].split(' ')[0] in SO]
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
