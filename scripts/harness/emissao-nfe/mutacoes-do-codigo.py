#!/usr/bin/env python3
"""Mutações do CÓDIGO novo da tela de emissão da NF-e (dono do produto, 29/12/2026): cada troca tem de derrubar uma das suítes do seu grupo.
Restaura o arquivo depois de cada uma; antes de rodar qualquer suíte, todas as trocas são conferidas (`trecho_unico.py`: o trecho que não
aparece exatamente uma vez aborta com código 3, mutacao-que-nao-se-aplica.md). Roda SOZINHO e numa worktree própria
(mutacao-na-arvore-de-trabalho.md). Uso: python3 mutacoes-do-codigo.py [R1 ...].
"""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(R / 'scripts/harness'))
from trecho_unico import exigir_trecho_unico  # noqa: E402
T = 'src/utils/__tests__/'
PU = [T+'nfe-rascunho.test.ts']; XS = [T+'nfe-xsd.test.ts']; RT = [T+'nfe-rotas.test.ts']; TL = [T+'nfe-tela.test.tsx']
RA = 'src/utils/nfe/rascunho-da-nfe.ts'; X = 'src/utils/nfe/xml-da-nfe.ts'; EM = 'src/utils/nfe/emissor.ts'; VA = 'src/utils/nfe/validacao-da-nfe.ts'
SV = 'src/lib/nfe/nfe-servidor.ts'; PO = 'src/lib/nfe/rota-da-nfe.ts'; DA = 'src/page-parts/fiscal/danfe-rascunho.component.tsx'
TE = 'src/page-parts/fiscal/notas-de-saida.component.tsx'; LV = 'src/page-parts/shared/lista-de-vendas.component.tsx'
M = [
 ('R1 o ICMS recalculado em vez de lido', RA, PU, "vICMS: r2(linha.amount) } }", "vICMS: r2(linha.base * 0.18) } }"),
 ('R2 a base do ICMS sem o arredondamento ao centavo', RA, PU, "icms = { grupo: 'ICMS00', orig: orig ?? 0, cst: '00', vBC: r2(linha.base),", "icms = { grupo: 'ICMS00', orig: orig ?? 0, cst: '00', vBC: linha.base + 0.004,"),
 ('R3 o ICMS ausente vira zero', RA, PU, "if (!linha) { if (it.tributos !== null) add('Impostos', `${rot} · ICMS`", "if (!linha) { icms = { grupo: 'ICMS00', orig: orig ?? 0, cst: '00', vBC: 0, pICMS: 0, vICMS: 0 }; if (false) add('Impostos', `${rot} · ICMS`"),
 ('R4 o CFOP sem a UF (sempre interno)', RA, PU, "return `${ue === ud ? '5' : '6'}${fim}`", "return `5${fim}`"),
 ('R5 revenda vira produção', RA, PU, "const fim = t === 'PRODUZIDO' ? '101' : t === 'REVENDA' ? '102' : null", "const fim = t === 'PRODUZIDO' || t === 'REVENDA' ? '101' : null"),
 ('R6 o indicador de IE com padrão 9', RA, PU, "    if (d.contribuinteIcms === true) return 1\n    return null", "    if (d.contribuinteIcms === true) return 1\n    return 9"),
 ('R7 o consumidor final invertido', RA, PU, "indIE === null ? null : indIE === 9 ? 1 : 0", "indIE === null ? null : indIE === 9 ? 0 : 1"),
 ('R8 sem a pendência do IBGE do cliente', RA, PU, "if (!/^\\d{7}$/.test(cMun)) add('Destinatário', 'cMun'", "if (false) add('Destinatário', 'cMun'"),
 ('R9 o IBGE de outra UF aceito', RA, PU, "else if (ufD && CODIGO_DA_UF[ufD] && !cMun.startsWith(CODIGO_DA_UF[ufD]))", "else if (false)"),
 ('R10 a série com padrão', RA, PU, "if (n.serie === null) add(", "if (false) add("),
 ('R11 o IPI na revenda (a matriz ignorada)', RA, PU, "if (existe('IPI') || linhaIpi) {", "if (true) {"),
 ('R12 o IBS/CBS ausente sem pendência', RA, PU, "if (!linhaIbs && it.tributos !== null) add(", "if (false) add("),
 ('R13 a conferência base × alíquota desligada', RA, PU, "if (!a.fecha) add(", "if (false) add("),
 ('R14 o total da nota sem o IPI', RA, PU, "const vNF = r2(vProd - vDesc + vFrete + vOutro + vIPI)", "const vNF = r2(vProd - vDesc + vFrete + vOutro)"),
 ('R15 a soma das parcelas não conferida', RA, PU, "else if (itens.length && somaParcelas !== vNF) add(", "else if (false) add("),
 ('R16 PRONTA com pendência', RA, PU, "(pendencias.length === 0 ? 'PRONTA' : 'RASCUNHO')", "('PRONTA')"),
 ('R17 o boleto como dinheiro', RA, PU, "BOLETO: { tPag: '15', xPag: null }", "BOLETO: { tPag: '01', xPag: null }"),
 ('R18 o FOB/CIF trocados', RA, PU, "v.modoFrete === 'CIF' ? 0 : v.modoFrete === 'FOB' ? 1 : null", "v.modoFrete === 'CIF' ? 1 : v.modoFrete === 'FOB' ? 0 : null"),
 ('R19 sem a pendência do indPres', RA, PU, "if (indPres === null) add(", "if (false) add("),
 ('R20 o CRT do Simples como 3', RA, PU, "if (regime === 'SIMPLES_NACIONAL') return 1", "if (regime === 'SIMPLES_NACIONAL') return 3"),
 ('X1 o XML com pendência', X, PU, "if (pendencias.length) return { ok: false,", "if (false) return { ok: false,"),
 ('X2 o DV da chave com resto 1 = 1', X, PU, "return resto < 2 ? 0 : 11 - resto", "return 11 - resto"),
 ('X3 o pICMS em fração', X, PU, "tag('pICMS', n4(ic.pICMS))", "tag('pICMS', n4(ic.pICMS / 100))"),
 ('X4 sem o grupo IBSCBS', X, PU, "        return `<det nItem=\"${i.nItem}\"><prod>${prod}</prod><imposto><ICMS>${icms}</ICMS>${ipi}${pisCofins('PIS', i.pis!)}${pisCofins('COFINS', i.cofins!)}${ibs}</imposto></det>`", "        return `<det nItem=\"${i.nItem}\"><prod>${prod}</prod><imposto><ICMS>${icms}</ICMS>${ipi}${pisCofins('PIS', i.pis!)}${pisCofins('COFINS', i.cofins!)}</imposto></det>`"),
 ('X5 o vNF do XML sem o total', X, PU, "${tag('vNF', n2(t.vNF))}", "${tag('vNF', n2(t.vProd))}"),
 ('X6 o tpAmb de produção', X, PU, "tag('tpAmb', 2)", "tag('tpAmb', 1)"),
 ('R21 o pIBSUF fora de 0,1% em 2026 aceito', RA, PU, "if (ano <= 2026 && linhaIbs && r4(linhaIbs.rate_pct * 100) !== 0.1) add(", "if (false) add("),
 ('R22 o pCBS fora de 0,9% em 2026 aceito', RA, PU, "if (ano <= 2026 && linhaCbs && r4(linhaCbs.rate_pct * 100) !== 0.9) add(", "if (false) add("),
 ('R23 o IBS/CBS do Simples montado', RA, PU, "if ((crt === 1 || crt === 4) && (linhaIbs || linhaCbs)) {", "if (false) {"),
 ('X7 o verProc longo', X, PU+XS, "tag('verProc', 'Precifica Certo')", "tag('verProc', 'Precifica Certo rascunho')"),
 ('X8 o IBSCBS antes do PIS (fora da ordem do XSD)', X, XS, "${ipi}${pisCofins('PIS', i.pis!)}${pisCofins('COFINS', i.cofins!)}${ibs}</imposto></det>`", "${ipi}${ibs}${pisCofins('PIS', i.pis!)}${pisCofins('COFINS', i.cofins!)}</imposto></det>`"),
 ('X9 o tPag 99 sem a descrição', X, XS, "${tag('tPag', x.tPag)}${tag('xPag', x.xPag)}", "${tag('tPag', x.tPag)}${tag('xPag', null)}"),
 ('X10 o vol com o peso antes da quantidade', X, XS, "`<vol>${vo.quantidade ? tag('qVol', vo.quantidade) : ''}${vo.pesoLiquido ? tag('pesoL', vo.pesoLiquido.toFixed(3)) : ''}", "`<vol>${vo.pesoLiquido ? tag('pesoL', vo.pesoLiquido.toFixed(3)) : ''}${vo.quantidade ? tag('qVol', vo.quantidade) : ''}"),
 ('E1 o emissor que finge emitir', EM, PU+RT, "const recusa = async (): Promise<ResultadoDoEmissor> => ({ ok: false, recusa: RECUSA_EMISSOR_NAO_CONFIGURADO })", "const recusa = async (): Promise<ResultadoDoEmissor> => ({ ok: true, situacao: 'AUTORIZADA', chave: null, protocolo: null, xmlAutorizado: null, motivo: null })"),
 ('V1 o IBGE de 5 dígitos aceito', VA, PU, "if (cMun.valor && !/^\\d{7}$/.test(cMun.valor))", "if (false)"),
 ('V2 a série 1000 aceita', VA, PU, "(serie as number) <= 999))", "(serie as number) <= 9999))"),
 ('S1 a venda de outro tenant lida', SV, RT, "        .eq('tenant_id', tenantId).eq('id', saleId).maybeSingle()) as Record<string, unknown> | null\n    // a venda de outra empresa", "        .eq('id', saleId).maybeSingle()) as Record<string, unknown> | null\n    // a venda de outra empresa"),
 ('S2 o rascunho de outro tenant lido', SV, RT, "const l = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').select(COLUNAS).eq('tenant_id', tenantId).eq('id', id).maybeSingle())", "const l = conferir('fiscal_nfe_rascunho', await db().from('fiscal_nfe_rascunho').select(COLUNAS).eq('id', id).maybeSingle())"),
 ('S3 a parcela estornada entra', SV, RT, "filter((c) => c.is_active !== false && !c.reversal_of_entry_id && c.due_date)", "filter((c) => !!c.due_date)"),
 ('S4 dois rascunhos abertos da mesma venda', SV, RT, "    if (aberto) return lerRascunho(tenantId, aberto.id)\n", "\n"),
 ('S5 a estrutura ausente vira 500', SV, RT, "        if (ehEstruturaAusente(r.error)) throw new NfeSemEstrutura()\n", "\n"),
 ('S6 o rascunho escreve no estoque', SV, RT, "    const escolhas: EscolhasDoRascunho = {}\n    const r = conferir(", "    const escolhas: EscolhasDoRascunho = {}\n    await db().from('estoque_movimento').insert({ tenant_id: tenantId })\n    const r = conferir("),
 ('P1 criar só com ver', PO, RT, "const pode = acesso === 'ver' ? await podeVerModulo(caller as ChamadorAutorizado, MODULES.FISCAL) : await podeEditarModulo(caller as ChamadorAutorizado, MODULES.FISCAL)", "const pode = await podeVerModulo(caller as ChamadorAutorizado, MODULES.FISCAL) || true"),
 ('D1 o DANFE sem a tarja', DA, TL, "{TARJA_DO_RASCUNHO}</div>\n            <div style={{ border: '2px solid #c00'", "</div>\n            <div style={{ border: '2px solid #c00'"),
 ('D2 o DANFE com o total dos produtos no lugar do total da nota', DA, TL, "v={<b>{brl(t.vNF)}</b>}", "v={<b>{brl(t.vProd)}</b>}"),
 ('T1 a pendência fora da seção', TE, TL, "const daSecao = lista.filter((p) => p.secao === secao)", "const daSecao = lista"),
 ('T2 emitir com pendência', TE, TL, "disabled={aberto.situacao !== 'PRONTA'}", "disabled={false}"),
 ('T3 quem só vê o Fiscal edita', TE, TL, "const editavel = podeEditar && !fechado", "const editavel = !fechado"),
 ('L1 o botão habilitado sem o Fiscal', LV, TL, "data-emitir-nfe disabled={!emissao.podeEmitir}", "data-emitir-nfe disabled={false}"),
 ('L2 a venda cancelada emite', LV, TL, "export const vendaEmiteNota = (status: string) => status === 'COMPLETED'", "export const vendaEmiteNota = (status: string) => !!status"),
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
