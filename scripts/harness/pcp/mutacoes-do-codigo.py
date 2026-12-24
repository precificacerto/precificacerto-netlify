#!/usr/bin/env python3
"""Mutações do CÓDIGO da previsão de entrega e do PCP (24/12/2026): cada troca tem de derrubar uma das suítes. Restaura o arquivo depois de cada
uma. Roda sozinho (mutacao-na-arvore-de-trabalho.md). Uso: python3 mutacoes-do-codigo.py [M1 M2 ...]. Resultado de 24/12/2026: 39 de 39 mortas."""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
D='src/utils/pcp/datas-do-pcp.ts'; P='src/utils/pcp/previsao-de-entrega.ts'; S='src/lib/pcp/pcp-servidor.ts'
I='src/pages/api/producao/pcp/index.ts'; Z='src/pages/api/producao/pcp/prazos.ts'; C='src/page-parts/pcp/pcp.component.tsx'
G='src/pages/producao/pcp.tsx'; O='src/pages/orcamentos/index.tsx'
TESTES = ['src/utils/__tests__/pcp-datas.test.ts','src/utils/__tests__/pcp-rotas.test.ts','src/utils/__tests__/pcp-tela.test.tsx','src/utils/__tests__/previsao-de-entrega-no-orcamento.test.ts','src/utils/__tests__/precificacoes-ia-no-orcamento.test.ts']
M = [
 ('M1 vencido inclui hoje', D, "    if (d < 0) return 'VENCIDO'", "    if (d <= 0) return 'VENCIDO'"),
 ('M2 janela estrita', D, "    if (d <= janela) return 'PROXIMO'", "    if (d < janela) return 'PROXIMO'"),
 ('M3 nulo vira zero', D, "    if (dias === null || dias === undefined) return { estado: 'SEM_PRAZO' }", "    if (dias === undefined) return { estado: 'SEM_PRAZO' }"),
 ('M4 soma em vez de subtrair', D, "return deUtc(paraUtc(data) - dias * DIA_MS)", "return deUtc(paraUtc(data) + dias * DIA_MS)"),
 ('M5 dias em ordem inversa', D, ".sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))", ".sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))"),
 ('M6 resumo conta o futuro como proximo', D, "if (x.estado === 'DATA' && x.situacao !== 'FUTURO') fora[k][x.situacao] += 1", "if (x.estado === 'DATA') fora[k][x.situacao === 'FUTURO' ? 'PROXIMO' : x.situacao] += 1"),
 ('M7 ordem estrita', D, "if (c !== null && r !== null && c < r)", "if (c !== null && r !== null && c <= r)"),
 ('M8 categoria fora do catalogo passa', D, "if (!categoria || !conhecidas.has(categoria))", "if (!categoria)"),
 ('M9 campo extra passa', D, "        if (extra) return { ok: false, erro: `Campo desconhecido \"${extra}\".` }\n", ""),
 ('M10 teto 366', D, "v < 0 || v > LIMITE_DE_DIAS)", "v < 0 || v > LIMITE_DE_DIAS + 1)"),
 ('M11 PGRST205 nao e estrutura', D, "'42P01', 'PGRST205'])", "'42P01'])"),
 ('M12 hoje em UTC', D, "timeZone: 'America/Sao_Paulo'", "timeZone: 'UTC'"),
 ('M13 qualquer coluna ausente regrava', P, "    return [e.message, e.details, e.hint].some((t) => typeof t === 'string' && t.includes(CAMPO_DA_PREVISAO))", "    return [e.message, e.details, e.hint].some((t) => typeof t === 'string')"),
 ('M14 semEstrutura mesmo com erro', P, "return { ...segunda, semEstrutura: !segunda.error }", "return { ...segunda, semEstrutura: true }"),
 ('M15 formato da data', P, "valor.format('YYYY-MM-DD')", "valor.format('DD/MM/YYYY')"),
 ('M16 sem status COMPLETED', S, ".eq('status', 'COMPLETED')", ""),
 ('M17 sem is_active', S, ".eq('is_active', true).not(", ".not("),
 ('M18 vendas sem tenant', S, ".eq('tenant_id', tenantId).eq('status', 'COMPLETED')", ".eq('status', 'COMPLETED')"),
 ('M19 orcamento de outro tenant entra', S, "v.tenant_id === tenantId && v.budget && v.budget.tenant_id === tenantId", "v.tenant_id === tenantId && v.budget"),
 ('M20 familia sem tenant', S, "select('numero, familia').eq('tenant_id', tenantId).in(", "select('numero, familia').in("),
 ('M21 sem o catalogo inteiro de reserva', S, "return escolhidas.length ? escolhidas : categorias.map((c) => c.chave)", "return escolhidas"),
 ('M22 usada nao conta', S, "categorias.filter((c) => c.usada || comPrazo.has(c.chave))", "categorias.filter((c) => comPrazo.has(c.chave))"),
 ('M23 prazos sem degradar', S, "        if (ehEstruturaAusente(error)) return { estrutura: false, prazos: [] }\n", ""),
 ('M24 CHECK vira 500', S, "        if (error.code === '23514')", "        if (error.code === 'XXXXX')"),
 ('M25 onConflict errado', S, "{ onConflict: 'tenant_id,categoria_chave' }", "{ onConflict: 'categoria_chave' }"),
 ('M26 sem autor', S, "        atualizado_por: userId,\n", ""),
 ('M27 GET sem modulo', I, "    if (!(await podeVerModulo(chamador, MODULES.PCP))) return res.status(403).json({ error: 'Sem permissão para ver o PCP.' })\n", ""),
 ('M28 prazo orfao aparece', I, "const prazosDoCatalogo = prazos.prazos.filter((p) => conhecidas.has(p.categoria))", "const prazosDoCatalogo = prazos.prazos"),
 ('M29 PUT com ver', Z, "if (!(await podeEditarModulo(caller as ChamadorAutorizado, MODULES.PCP)))", "if (!(await podeEditarModulo({ ...(caller as ChamadorAutorizado), role: 'admin' }, MODULES.PCP)))"),
 ('M30 PUT sem 409', Z, "        if (!g.estrutura) return res.status(409).json({ error: AVISO_ESTRUTURA_AUSENTE })\n", ""),
 ('M31 sem rowSpan', C, "onCell: (l) => ({ rowSpan: l.vaoDoDia }),", "onCell: () => ({ rowSpan: 1 }),"),
 ('M32 sem prazo se so a compra falta', C, "if (!m || (m.compra.estado === 'SEM_PRAZO' && m.recebimento.estado === 'SEM_PRAZO' && m.preparo.estado === 'SEM_PRAZO'))", "if (!m || m.compra.estado === 'SEM_PRAZO' || m.recebimento.estado === 'SEM_PRAZO')"),
 ('M33 manda todas as categorias', C, "const mudados = dados.categorias.filter((c) => CAMPOS.some(({ campo }) => rascunho[c.chave]?.[campo] !== inicial[c.chave]?.[campo]))", "const mudados = dados.categorias"),
 ('M34 edita sem permissao', C, "const travado = !dados.podeEditar || !dados.estrutura.prazos", "const travado = !dados.estrutura.prazos"),
 ('M35 pagina chama a rota sem o modulo', G, "useEffect(() => { if (podeVer) void carregar() }, [podeVer, carregar])", "useEffect(() => { void carregar() }, [podeVer, carregar])"),
 ('M36 previsao nao obrigatoria', O, "<Form.Item name=\"delivery_forecast\" label=\"Previsão de entrega\" rules={[{ required: true, message: 'Informe a previsão de entrega' }]}>", "<Form.Item name=\"delivery_forecast\" label=\"Previsão de entrega\">"),
 ('M37 a edicao nao rele a previsao', O, "            delivery_forecast: record.delivery_forecast ? dayjs(record.delivery_forecast) : undefined,\n", ""),
 ('M38 o aviso some na edicao', O, "            if (previsaoSemEstruturaUpd) messageApi.warning(AVISO_PREVISAO_SEM_ESTRUTURA)\n", ""),
 ('M39 previsao abaixo da observacao', O, None, None),
]
vivas=[]
SO = sys.argv[1:]
for nome, arq, de, para in [m for m in M if not SO or m[0].split(" ")[0] in SO]:
    p = R/arq; orig = p.read_text()
    if de is None:
        a = orig.index('                    {/* 24/12/2026 (dono do produto): "abaixo deles, acima da observação')
        b = orig.index('                    <Form.Item name="notes" label="Observação">')
        e = orig.index('</Form.Item>', b) + len('</Form.Item>\n')
        novo = orig[:a] + orig[b:e] + orig[a:b] + orig[e:]
    else:
        n = orig.count(de)
        if n != 1: print(f'{nome}: TRECHO APARECE {n} VEZES — ABORTA'); sys.exit(3)
        novo = orig.replace(de, para)
    p.write_text(novo)
    try:
        r = subprocess.run(['npx','jest','--silent',*TESTES], cwd=R, capture_output=True, text=True).returncode
    finally:
        p.write_text(orig)
    print(f"{nome}: {'MORTA' if r else 'SOBREVIVEU'}", flush=True)
    if not r: vivas.append(nome)
print('SOBREVIVERAM:', vivas)
