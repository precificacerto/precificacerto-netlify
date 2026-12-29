#!/usr/bin/env python3
"""Mutações do CÓDIGO novo das saídas no estoque (31/12/2026): cada troca tem de derrubar uma das suítes do seu grupo. Restaura o arquivo
depois de cada uma; antes de rodar qualquer suíte, todas as trocas são conferidas (`trecho_unico.py`: o trecho que não aparece exatamente
uma vez aborta com código 3, mutacao-que-nao-se-aplica.md). Roda SOZINHO e numa worktree própria (mutacao-na-arvore-de-trabalho.md).
Uso: python3 mutacoes-do-codigo.py [P1 ...].
"""
import subprocess, sys, pathlib
R = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(R / 'scripts/harness'))
from trecho_unico import exigir_trecho_unico  # noqa: E402
T = 'src/utils/__tests__/'
ES = [T+'estoque-saidas-no-estoque.test.ts']; RT = [T+'sped-rotas.test.ts']; TL = [T+'sped-tela.test.tsx']; MV = [T+'estoque-movimentacoes-tela.test.tsx']
P = 'src/utils/estoque/peps.ts'; F = 'src/utils/estoque/saida-da-nfe.ts'; SV = 'src/lib/estoque/saidas-no-estoque.ts'; EST = 'src/lib/estoque/estoque-servidor.ts'
SP = 'src/lib/sped/sped-servidor.ts'; VA = 'src/utils/sped/validacao-do-sped.ts'; TE = 'src/page-parts/fiscal/sped.component.tsx'; MC = 'src/page-parts/estoque/movimentacoes.component.tsx'
M = [
 ('P1 a NF-e fora das saidas', P, ES, "export const TIPOS_DE_SAIDA: readonly TipoDeMovimento[] = ['BAIXA', 'AJUSTE_SAIDA', 'SAIDA_NFE']", "export const TIPOS_DE_SAIDA: readonly TipoDeMovimento[] = ['BAIXA', 'AJUSTE_SAIDA']"),
 ('F1 a mesma unidade sem fator 1', F, ES+RT, "    if (u === unidadeNormalizada(item.unidadeEstoque)) return { fator: 1 }", "    if (false) return { fator: 1 }"),
 ('F2 a unidade sem normalizar', F, ES, "export const unidadeNormalizada = (u: string) => u.trim().toUpperCase()", "export const unidadeNormalizada = (u: string) => u"),
 ('F3 dois fatores escolhe o primeiro', F, ES, "    if (fatores.length === 1) return { fator: fatores[0] }", "    if (fatores.length >= 1) return { fator: fatores[0] }"),
 ('F4 sem fator vira 1', F, ES+RT, "    if (fatores.length === 1) return { fator: fatores[0] }", "    if (fatores.length <= 1) return { fator: fatores[0] ?? 1 }"),
 ('PL1 sem classificacao nao baixa e passa', F, ES+RT, "    if (!vinculo) return { ok: false, motivo: 'SEM_CLASSIFICACAO'", "    if (!vinculo) return { ok: true, classe: 'SEM_ESTOQUE', quantidadeNoEstoque: null, corpo: { n_item: item.numero, codigo: item.codigo, data: nota.data, quantidade_comercial: item.quantidade, unidade_comercial: item.unidade, fator: null } }\n    if (!vinculo) return { ok: false, motivo: 'SEM_CLASSIFICACAO'"),
 ('PL2 a obra baixa como mercadoria', F, ES+RT, "    if (vinculo.classe !== 'ESTOQUE') return", "    if (vinculo.classe === 'SEM_ESTOQUE') return"),
 ('PL3 a quantidade sem o fator', F, ES, "quantidadeNoEstoque: Math.round(item.quantidade * f.fator * 1e6) / 1e6", "quantidadeNoEstoque: item.quantidade"),
 ('D1 so o saldo do dia', F, ES, "        else depois = Math.min(depois, saldo)", "        else depois = depois"),
 ('D2 o estorno como saida', F, ES, "TIPOS_DE_ENTRADA.includes(m.tipo) || m.tipo === 'ESTORNO' ? 1 : -1", "TIPOS_DE_ENTRADA.includes(m.tipo) ? 1 : -1"),
 ('L1 a data da emissao no lugar da saida', F, ES, "            chave: s.nota.chave, numero: s.nota.numero, serie: s.nota.serie, emitidaEm: s.nota.emitidaEm, data: dataDaSaida(s.nota),", "            chave: s.nota.chave, numero: s.nota.numero, serie: s.nota.serie, emitidaEm: s.nota.emitidaEm, data: s.nota.emitidaEm,"),
 ('TR1 o saldo sem traducao', F, ES+RT, "    if (m) return `Saldo insuficiente: o item", "    if (false) return `Saldo insuficiente: o item"),
 ('SV1 classificar aplica outros codigos', SV, RT, "            if (filtro.codigo !== undefined && it.codigo !== filtro.codigo) continue\n", ""),
 ('SV2 aplica de novo o aplicado', SV, RT, "            if (aplicadas.has(`${n.id}|${it.numero}`)) continue\n", ""),
 ('SV3 as notas sem o tenant', SV, RT, "select('id, numero, serie, chave, conteudo, emitida_em').eq('tenant_id', tenantId)", "select('id, numero, serie, chave, conteudo, emitida_em')"),
 ('SV4 o item de outra empresa vai ao banco', SV, RT, "        if (!it) return { recusa: 'O item não é desta empresa.' }", "        if (false) return { recusa: 'O item não é desta empresa.' }"),
 ('SV5 a tela sem o saldo que falta', SV, RT, "                    if (disp < q) motivo =", "                    if (false) motivo ="),
 ('SV6 a tela sem o mes fechado', SV, RT, "                if (plano.classe === 'ESTOQUE' && fechadoAte && n.lida.data <= fechadoAte) {", "                if (false) {"),
 ('SV7 o pendente nao e pendencia', SV, RT, "            if (!aplicadas.has(`${n.id}|${it.numero}`)) saida.push(", "            if (false) saida.push("),
 ('SV8 o estorno repete', SV, RT, "        if (feitos.has(s.id)) continue\n", ""),
 ('SV9 a importacao nao aplica', SV, RT, "        return { resultado: ids.length ? await aplicarPendentes(", "        return { resultado: false ? await aplicarPendentes("),
 ('ES1 a contagem sem as saidas', EST, RT, "    return Number(s.count ?? 0) + Number(e.count ?? 0)", "    return 0"),
 ('ES2 o estorno sem a saida', EST, RT, "estorno_de: x.saida_id, motivo: x.motivo", "estorno_de: null, motivo: x.motivo"),
 ('ES3 as movimentacoes sem as saidas', EST, RT, "    const movs = [...movsDoEstoque, ...(await lerFatosDeSaida(tenantId, ate)).movimentos]", "    const movs = [...movsDoEstoque]"),
 ('ES4 a saida da obra vira movimento', EST, RT, ".eq('tenant_id', tenantId).eq('classe', 'ESTOQUE').lte('data', ate).order('data').order('created_at').range(a, b))", ".eq('tenant_id', tenantId).lte('data', ate).order('data').order('created_at').range(a, b))"),
 ('SP1 o SPED sem a pendencia da saida', SP, RT, "            for (const p of await pendenciasDeSaida(tenantId, { competencia })) {", "            for (const p of (await pendenciasDeSaida(tenantId, { competencia })).slice(0, 0)) {"),
 ('SP2 o fechamento com saida pendente', SP, RT, "    if (pendentes.length) {\n        const lista", "    if (false) {\n        const lista"),
 ('SP3 a contagem do fechamento sem as saidas', SP, RT, "p_movimentos: Number(contagem.count ?? 0) + contagemDasSaidas", "p_movimentos: Number(contagem.count ?? 0)"),
 ('VA1 a obra com item passa', VA, ES, "    if ((corpo.classe === 'ESTOQUE') !== (itemId !== null)) return", "    if (false) return"),
 ('VA2 campo a mais passa', VA, ES, "    const fora = foraDaLista(corpo, ['acao', 'codigo', 'classe', 'itemId', 'descricao'])", "    const fora = null"),
 ('TE1 salvar sem a classe', TE, TL, "!onClassificar || !e.classe || (e.classe === 'ESTOQUE' && !e.itemId)}", "!onClassificar || (e.classe === 'ESTOQUE' && !e.itemId)}"),
 ('TE2 a mercadoria sem o item', TE, TL, "itemId: e.classe === 'ESTOQUE' ? e.itemId ?? null : null, descricao: i.descricao", "itemId: null, descricao: i.descricao"),
 ('MC1 o estorno da NF-e como estorno da baixa', MC, MV, "    l.tipo === 'ESTORNO' && l.origem === 'NFE_SAIDA' ?", "    false ?"),
 ('MC2 a ficha sem a NF-e de saida', MC, MV, "    if (l.saida) {", "    if (false) {"),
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
