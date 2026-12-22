/**
 * @jest-environment node
 *
 * PORTÃO — a TRAVESSIA do levantamento para o orçamento I.A. (dono do produto, 10/11/2026) e o AVISO da tabela congelada.
 * O banco é FALSO e em memória, aplica `eq`/`in`, ordena, projeta o select, reproduz o índice `orcamentista_orcamento_um_por_levantamento`
 * e REGISTRA cada operação — os portões afirmam pelo que foi EMITIDO.
 *
 *   (1) o plano: o que é congelado, o aproveitamento, os itens, e VAZIO NÃO É ZERO (a falta nomeada, nunca o 0 nem o tenant);
 *   (2) as recusas: só o COMPLETO, com esquadria e quantidade; nada é gravado;
 *   (3) a escrita: o orçamento do agente e os itens, SÓ nessas duas tabelas; o levantamento não é tocado;
 *   (4) idempotente: o segundo atravessar recusa nomeando o orçamento; o que existe sem itens recebe os itens (retomada); a corrida no índice;
 *   (5) isolamento: o levantamento de outra empresa é "não encontrado", e nada é lido nem gravado nela;
 *   (6) o cliente e o vendedor LIDOS do levantamento; as faltas lidas das colunas do orçamento;
 *   (1b) a REGRA DO ZERO (11/11/2026): o levantamento, senão a pré-definição do vendedor, senão ZERO explícito — e a origem de cada um;
 *   (7) o gatilho do "sim" ENCADEIA travessia -> cálculo, para na precificação, e nunca lança;
 *   (8) o aviso da tabela congelada: só quando diverge, com as duas tabelas e a diferença pela MESMA cascata; o código ausente é nomeado.
 */
type Linha = Record<string, unknown>
interface Operacao { tabela: string; op: string; carga?: unknown; filtros: [string, string, unknown][] }

const T = 'tenant-de-paula'
const OUTRO = 'tenant-de-outra'
const LEV = '9fb963ac-f9a3-469b-8af7-4668f6a0cb2f'
const LEV_OUTRO = '10000000-0000-4000-8000-000000000099'

const estado = { db: {} as Record<string, Linha[]>, ops: [] as Operacao[], erros: {} as Record<string, Array<{ code: string; message: string }>>,
    /** roda no instante do INSERT no orçamento: o outro chamador que gravou entre a leitura e o INSERT deste */
    antesDoInsert: null as null | (() => void),
    /** o índice de antes (um orçamento por levantamento) ainda no banco: até a 20261123000003 */
    indiceDeAntes: true }
let seq = 0
function executar(tabela: string, op: string, carga: unknown, filtros: [string, string, unknown][], colunas: string | null, ordem: [string, boolean] | null, limite: number | null) {
    estado.ops.push({ tabela, op, carga, filtros })
    const erro = estado.erros[tabela]?.shift()
    if (erro) return { data: null as unknown, error: erro }
    const linhas = (estado.db[tabela] ??= [])
    const casa = (l: Linha) => filtros.every(([tipo, c, v]) => (tipo === 'in' ? (v as unknown[]).includes(l[c]) : tipo === 'is' ? (l[c] ?? null) === v : l[c] === v))
    const projetar = (l: Linha) => (colunas === null || colunas === '*' ? { ...l } : Object.fromEntries(colunas.split(',').map((c) => c.trim()).map((c) => [c, l[c]])))
    if (op === 'select') {
        let r = linhas.filter(casa)
        if (ordem) r = [...r].sort((a, b) => ((a[ordem[0]] as number) - (b[ordem[0]] as number)) * (ordem[1] ? 1 : -1))
        if (limite !== null) r = r.slice(0, limite)
        return { data: r.map(projetar), error: null }
    }
    // como o PostgREST: o update com `.select` devolve as linhas atingidas (a contagem que a escrita confere)
    if (op === 'update') { const at = linhas.filter(casa); at.forEach((l) => Object.assign(l, carga as Linha)); return { data: colunas === null ? null : at.map(projetar), error: null } }
    if (op === 'delete') { estado.db[tabela] = linhas.filter((l) => !casa(l)); return { data: null, error: null } }
    if (op === 'insert' && tabela === 'orcamentista_orcamento' && estado.antesDoInsert) { const f = estado.antesDoInsert; estado.antesDoInsert = null; f() }
    const novas = ((Array.isArray(carga) ? carga : [carga]) as Linha[]).map((l): Linha => ({ id: `novo-${++seq}`, ...l }))
    // os índices parciais do banco: o de antes (um por levantamento), enquanto a 20261123000003 não sai, e o novo (um por levantamento E família)
    if (tabela === 'orcamentista_orcamento' && estado.indiceDeAntes && novas.some((n) => n.levantamento_id && linhas.some((l) => l.levantamento_id === n.levantamento_id))) {
        return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "orcamentista_orcamento_um_por_levantamento"' } }
    }
    if (tabela === 'orcamentista_orcamento' && novas.some((n) => n.levantamento_id && linhas.some((l) => l.levantamento_id === n.levantamento_id && (l.familia ?? '') === (n.familia ?? '')))) {
        return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "orcamentista_orcamento_um_por_familia"' } }
    }
    // a UNIQUE (tenant_id, numero) do banco
    if (tabela === 'orcamentista_orcamento' && novas.some((n) => linhas.some((l) => l.tenant_id === n.tenant_id && l.numero === n.numero))) {
        return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "orcamentista_orcamento_numero_key"' } }
    }
    // o índice ÚNICO PARCIAL da 20261113000002: (orcamento_id, ordem) só entre os itens que NÃO estão removidos
    if (tabela === 'orcamentista_orcamento_item' && novas.some((n) => linhas.some((l) => (l.removido_em ?? null) === null && l.orcamento_id === n.orcamento_id && l.ordem === n.ordem))) {
        return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "orcamentista_orcamento_item_ordem_ativa_key"' } }
    }
    linhas.push(...novas)
    return { data: novas.map(projetar), error: null }
}
function cliente() {
    return {
        from: (tabela: string) => {
            const filtros: [string, string, unknown][] = []
            let op = 'select'
            let carga: unknown
            let colunas: string | null = null
            let ordem: [string, boolean] | null = null
            let limite: number | null = null
            const q: Record<string, unknown> = {}
            const rodar = () => Promise.resolve(executar(tabela, op, carga, filtros, colunas, ordem, limite))
            q.select = (c?: string) => { colunas = c ?? '*'; return q }
            q.order = (c: string, o?: { ascending?: boolean }) => { ordem = [c, o?.ascending !== false]; return q }
            q.limit = (n: number) => { limite = n; return q }
            q.eq = (c: string, v: unknown) => { filtros.push(['eq', c, v]); return q }
            // o `.is(coluna, null)` do PostgREST: a coluna nula (ou ausente na linha de teste, como a `removido_em` de antes da 20261113000002)
            q.is = (c: string, v: null) => { filtros.push(['is', c, v]); return q }
            q.in = (c: string, v: unknown[]) => { filtros.push(['in', c, v]); return q }
            q.update = (c: unknown) => { op = 'update'; carga = c; return q }
            q.delete = () => { op = 'delete'; return q }
            q.insert = (c: unknown) => { op = 'insert'; carga = c; return q }
            q.maybeSingle = () => rodar().then((r) => ({ data: (r.data as Linha[] | null)?.[0] ?? null, error: r.error }))
            q.single = q.maybeSingle
            q.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => rodar().then(ok, ko)
            return q
        },
    }
}
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: cliente() }))
// o cálculo tem portão próprio (`atendimentos-ia-orcamento-calculado.test.ts`); aqui só importa que o "sim" o chama, com o orçamento criado
const calculo = { escolhas: [] as unknown[], chamadas: [] as Array<[string, string]>, resposta: null as null | (() => unknown), parcial: { parcial: false } as unknown, conferidos: [] as string[], versaoGravada: VERSAO_DO_CALCULO }
import { VERSAO_DO_CALCULO } from '@/lib/atendimentos-ia/custo-do-orcamento'

jest.mock('@/lib/atendimentos-ia/orcamento-calculado', () => {
    class ErroDoCalculo extends Error { constructor(readonly recusas: string[]) { super(recusas.join(' | ')) } }
    return {
        ErroDoCalculo,
        calcularOrcamento: async (t: string, id: string, _agora?: unknown, _novoId?: unknown, escolha: unknown = null) => {
            calculo.chamadas.push([t, id])
            calculo.escolhas.push(escolha)
            // o cálculo de verdade grava a VERSÃO DAS REGRAS no orçamento (16/11/2026); o mock faz o mesmo, ou o "sem mudança" nunca valeria
            const o = (estado.db.orcamentista_orcamento ?? []).find((x: Record<string, unknown>) => String(x.id) === id)
            if (o) o.calculo_versao = calculo.versaoGravada
            return calculo.resposta ? calculo.resposta() : { valor_total_liquido: 5240.395, valor_total_bruto: 5483.2, faltas: [], parcial: false }
        },
        // a conferência do PARCIAL tem portão próprio (`atendimentos-ia-orcamento-calculado.test.ts`, (5)); aqui, o que o "sim" faz com ela
        faltaDoParcial: async (_t: string, id: string) => { calculo.conferidos.push(id); return calculo.parcial },
    }
})

import {
    atravessarLevantamento, atravessarNoSim, aproveitamentoDaTravessia, fraseDoPedidoTotal, fraseDoErroDoSistema, ErroDaTravessia, ErroJaAtravessado, faltasDoCongelado, faltasDoOrcamento, fraseDosQuestionamentos,
    fraseJaAtravessado, fraseNaoCompleto, fraseSemItens, fraseSemQuantidade, lerClienteDoLevantamento, levantamentosParaAtravessar, planoDaTravessia,
    FALTA_DO_MODO_DA_COMISSAO, fraseDoIndiceDeAntes, fraseDoItemSemFamilia, fraseDoOrcamentoDeAntes, juntarResultados, origemNaTela, percentuaisDoOrcamento, resolverPercentual,
    type ItemDoLevantamentoNaTravessia, type LevantamentoNaTravessia,
} from '@/lib/atendimentos-ia/travessia-do-levantamento'
import { fraseDoQueMudou, fraseDosAproximados } from '@/lib/atendimentos-ia/travessia-do-levantamento'
import { pedidoDeAtualizar } from '@/lib/atendimentos-ia/resgate-do-orcamento'
import { ErroNaoEncontrado, LIMITE_DO_NOME as LIMITE_DO_NOME_DO_ORCAMENTO } from '@/lib/atendimentos-ia/orcamentos-ia'
import {
    LIMITE_DO_NOME, atualizarOrcamento, diferencaDoOrcamento, edicaoManualMaisNova, fraseDosPercentuaisMantidos, fraseDoNome, fraseDoOrcamentoArquivado, fraseDoParcialQueContinua,
    fraseDoOrcamentoJaAtualizado, mesmaFamilia, type ItemAtivoDoOrcamento, type ItemDoPlanoComparado,
} from '@/lib/atendimentos-ia/travessia-do-levantamento'
import { fraseDoArquivoQueNaoChegou } from '@/lib/atendimentos-ia/arquivo-que-nao-chegou'
import { MOTIVO_DO_FALLBACK } from '@/lib/atendimentos-ia/custo-do-orcamento'
import { avisosDeDivergencia, custoNaTabelaCongelada, type LinhaDaTabelaCongelada } from '@/lib/atendimentos-ia/divergencia-da-tabela'
import type { LinhaDeMaterial } from '@/lib/atendimentos-ia/custo-do-orcamento'

/** O Geraldo Huck como está em produção (lido em 10/11/2026): COMPLETO, 5 / 1 / 10, RT sem responsável, 3 itens sem ambientes nem escolhas. */
const GERALDO: LevantamentoNaTravessia = {
    id: LEV, tenant_id: T, numero: 11, nome: 'Geraldo Huck', estado: 'COMPLETO',
    comissao_percentual: 5, comissao_modo: 'PROPORCIONAL', reserva_tecnica_percentual: 1, reserva_tecnica_responsavel: null, lucro_projetado_percentual: 10,
}
const ITENS: ItemDoLevantamentoNaTravessia[] = [
    { id: 'li-3', ordem: 3, tipologia: 'DP-02', largura_mm: 1600, altura_mm: 1200, quantidade: 2, cor_perfil: 'Branco', vidro: 'incolor 4 mm comum', ambientes: null, escolhas: null },
    { id: 'li-1', ordem: 1, tipologia: 'DP-39', largura_mm: 2500, altura_mm: 2200, quantidade: 1, cor_perfil: 'Branco', vidro: 'comum 6 mm incolor', ambientes: null, escolhas: null },
    { id: 'li-2', ordem: 2, tipologia: 'DP-01', largura_mm: 600, altura_mm: 600, quantidade: 1, cor_perfil: 'Branco', vidro: 'mini boreal', ambientes: [{ ambiente: 'Sala', quantidade: 1 }], escolhas: { N: 2 } },
]

function semear(lev: Partial<LevantamentoNaTravessia> = {}, itens = ITENS) {
    const l = { ...GERALDO, ...lev }
    estado.db.orcamentista_levantamento = [{ ...l, telefone: '51 99999-0000', email: null, endereco: 'Rua A, 10', edificacao: '', obs_obra: null, data_entrega: '2026-12-01', vendedor_nome: 'Paulo', vendedor_employee_id: 'emp-1' },
        { ...GERALDO, id: LEV_OUTRO, tenant_id: OUTRO, numero: 3, nome: 'Da outra empresa' }]
    // a família do item (todos os completos de produção a têm, medido em 23/11/2026): PVC, salvo quando o caso diz outra
    estado.db.orcamentista_levantamento_item = [...itens.map((i) => ({ familia: 'PVC', ...i, tenant_id: l.tenant_id, levantamento_id: l.id })),
        { id: 'li-outra', ordem: 1, tenant_id: OUTRO, levantamento_id: LEV_OUTRO, tipologia: 'DP-02', largura_mm: 1, altura_mm: 1, quantidade: 1, cor_perfil: null, vidro: null, ambientes: null, escolhas: null }]
}
beforeEach(() => { estado.db = {}; estado.ops = []; estado.erros = {}; estado.antesDoInsert = null; estado.indiceDeAntes = true; seq = 0; semear(); calculo.chamadas = []; calculo.resposta = null; calculo.versaoGravada = VERSAO_DO_CALCULO })
const escritas = () => estado.ops.filter((o) => o.op !== 'select')

describe('(0) a comparação do levantamento com o orçamento (13/11/2026), pura', () => {
    const plano = (p: Partial<ItemDoPlanoComparado> = {}): ItemDoPlanoComparado => ({
        ordem: 1, levantamento_item_id: 'li-1', tipologia: 'DP-02', largura_mm: 1200, altura_mm: 1000, quantidade: 1, cor_perfil: 'BRANCO', vidro: 'temperado 5mm',
        ambientes: [{ ambiente: 'Sala', quantidade: 1 }], escolhas: { ARI: 4, MAE: 2 }, familia: 'PVC', ...p,
    })
    const ativo = (p: Partial<ItemAtivoDoOrcamento> = {}): ItemAtivoDoOrcamento => ({
        id: 'oi-1', levantamento_item_id: 'li-1', familia: 'PVC', ordem: 1, tipologia: 'DP-02', largura_mm: 1200, altura_mm: 1000, quantidade: 1, cor_perfil: 'BRANCO',
        vidro: 'temperado 5mm', ambientes: [{ quantidade: 1, ambiente: 'Sala' }], escolhas: { MAE: 2, ARI: 4 }, vidro_codigo: null, ...p,
    })
    const cab: Parameters<typeof diferencaDoOrcamento>[0] = { nome: 'Casa', comissao_percentual: 5, comissao_modo: 'PROPORCIONAL', reserva_tecnica_percentual: 1, reserva_tecnica_responsavel: null, lucro_projetado_percentual: 10 }
    it('tudo igual — as chaves do JSON em outra ordem e o número que volta como texto também — é SEM MUDANÇA', () => {
        expect(diferencaDoOrcamento({ ...cab, comissao_percentual: '5' }, cab, [ativo()], [plano()])).toEqual({ novos: [], mudados: [], removidos: [], cabecalhoMudou: false, semMudanca: true })
    })
    it.each([
        ['ordem', { ordem: 2 }], ['tipologia', { tipologia: 'DP-01' }], ['largura', { largura_mm: 1300 }], ['altura', { altura_mm: 900 }], ['quantidade', { quantidade: 2 }],
        ['cor', { cor_perfil: 'PRETO' }], ['vidro', { vidro: 'temperado 8mm' }], ['ambientes', { ambientes: [{ ambiente: 'Quarto', quantidade: 1 }] }], ['escolhas', { escolhas: { ARI: 3, MAE: 2 } }],
        ['o código do vidro', { vidro_codigo: 'VIN05' }], ['a família', { familia: 'Alumínio' }], ['a família NULA no levantamento', { familia: null }],
    ] as Array<[string, Partial<ItemDoPlanoComparado>]>)('%s diferente: MUDADO', (_c, mudanca) => {
        const d = diferencaDoOrcamento(cab, cab, [ativo()], [plano(mudanca)])
        expect(d.mudados.map((m) => m.id)).toEqual(['oi-1'])
        expect(d.semMudanca).toBe(false)
    })
    it('a família NULA no orçamento (as linhas de antes da 20261113000002) é diferente: a primeira confirmação recalcula', () => {
        expect(diferencaDoOrcamento(cab, cab, [ativo({ familia: null })], [plano()]).mudados).toHaveLength(1)
        expect(mesmaFamilia(null, null)).toBe(false)
        expect(mesmaFamilia('PVC', 'PVC')).toBe(true)
    })
    it('o acrescentado, o removido (vínculo nulo ou que saiu) e o cabeçalho', () => {
        const d = diferencaDoOrcamento(cab, { ...cab, lucro_projetado_percentual: 12 },
            [ativo(), ativo({ id: 'oi-2', levantamento_item_id: null, ordem: 2 }), ativo({ id: 'oi-3', levantamento_item_id: 'li-saiu', ordem: 3 })],
            [plano(), plano({ levantamento_item_id: 'li-4', ordem: 4 })])
        expect(d.novos.map((n) => n.levantamento_item_id)).toEqual(['li-4'])
        expect(d.removidos).toEqual([{ id: 'oi-2', ordem: 2 }, { id: 'oi-3', ordem: 3 }])
        expect(d.cabecalhoMudou).toBe(true)
        // o item novo vai ao orçamento SEM a família (quem a grava é o cálculo)
        expect('familia' in d.novos[0]).toBe(false)
    })
    it('a edição manual mais nova que a última atualização; sem data de atualização, ela é a mais nova; sem edição, nada', () => {
        expect(edicaoManualMaisNova({ editado_manualmente_em: '2026-11-13T11:00:00Z', atualizado_em: '2026-11-13T10:00:00Z' })).toBe(true)
        expect(edicaoManualMaisNova({ editado_manualmente_em: '2026-11-13T10:00:00Z', atualizado_em: '2026-11-13T11:00:00Z' })).toBe(false)
        expect(edicaoManualMaisNova({ editado_manualmente_em: '2026-11-13T10:00:00Z', atualizado_em: null })).toBe(true)
        expect(edicaoManualMaisNova({ editado_manualmente_em: null, atualizado_em: '2026-11-13T11:00:00Z' })).toBe(false)
    })
})

describe('(1) o plano', () => {
    it('congela o que muda preço, com o nome, a origem e o levantamento; o criado_por é nulo (o do agente não tem autor)', () => {
        const p = planoDaTravessia(GERALDO, ITENS, null, null)
        if (!('orcamento' in p)) throw new Error('recusou')
        expect(p.orcamento).toEqual({
            tenant_id: T, origem: 'agente', levantamento_id: LEV, nome: 'Geraldo Huck', obs: null, criado_por: null,
            comissao_percentual: 5, comissao_modo: 'PROPORCIONAL', reserva_tecnica_percentual: 1, reserva_tecnica_responsavel: null, lucro_projetado_percentual: 10,
            aproveitamento_modo: 'SEM', aproveitamento_origem: 'consumo_do_item', aproveitamento_motivo: MOTIVO_DO_FALLBACK, aproveitamento_por: null,
            // o preset da comercialização (dono do produto, 11/11/2026), gravado na criação
            sale_scope: 'INTRAESTADUAL', buyer_type: 'CONSUMIDOR_FINAL', uf_destino: null, ncm_code: null,
        })
    })
    it('NÃO forma preço: o plano não traz valor de venda, operação interna nem totais', () => {
        const p = planoDaTravessia(GERALDO, ITENS, null, null)
        if (!('orcamento' in p)) throw new Error('recusou')
        for (const c of ['valor_venda', 'valor_operacao_interna', 'valor_total_bruto', 'valor_total_liquido']) expect(Object.keys(p.orcamento)).not.toContain(c)
    })
    it('um item por item do levantamento, NA ORDEM, com o levantamento_item_id e os campos copiados (ambientes e escolhas como estão)', () => {
        const p = planoDaTravessia(GERALDO, ITENS, null, null)
        if (!('itens' in p)) throw new Error('recusou')
        expect(p.itens.map((i) => [i.ordem, i.levantamento_item_id, i.tipologia])).toEqual([[1, 'li-1', 'DP-39'], [2, 'li-2', 'DP-01'], [3, 'li-3', 'DP-02']])
        expect(p.itens[2]).toEqual({ ordem: 3, levantamento_item_id: 'li-3', tipologia: 'DP-02', largura_mm: 1600, altura_mm: 1200, quantidade: 2, cor_perfil: 'Branco', vidro: 'incolor 4 mm comum', ambientes: null, escolhas: null })
        expect(p.itens[1].ambientes).toEqual([{ ambiente: 'Sala', quantidade: 1 }])
        expect(p.itens[1].escolhas).toEqual({ N: 2 })
    })
    it('o Geraldo Huck: nenhuma falta — a RT de 1% sem responsável NÃO é falta (nome livre, fora de qualquer cálculo)', () => {
        const p = planoDaTravessia(GERALDO, ITENS, null, null)
        if (!('faltas' in p)) throw new Error('recusou')
        expect(p.faltas).toEqual([])
        expect(p.origens).toEqual({ comissao_percentual: 'levantamento', reserva_tecnica_percentual: 'levantamento', lucro_projetado_percentual: 'levantamento' })
    })
    it('o ZERO dito é zero, e não é falta; RT zero não pede responsável', () => {
        const p = planoDaTravessia({ ...GERALDO, comissao_percentual: 0, reserva_tecnica_percentual: 0, lucro_projetado_percentual: 0 }, ITENS, null, null)
        if (!('orcamento' in p)) throw new Error('recusou')
        expect([p.orcamento.comissao_percentual, p.orcamento.reserva_tecnica_percentual, p.orcamento.lucro_projetado_percentual]).toEqual([0, 0, 0])
        expect(p.faltas).toEqual([])
    })
    it('o numeric do banco chega como texto e vira número; o texto vazio é AUSENTE (vai à pré-definição), nunca o zero de `Number(\'\')`', () => {
        const p = planoDaTravessia({ ...GERALDO, comissao_percentual: '5' as unknown as number, comissao_modo: '  ', lucro_projetado_percentual: '' as unknown as number }, ITENS, null,
            { comissao_percentual: 9, comissao_modo: null, reserva_tecnica_percentual: null, lucro_projetado_percentual: 12 })
        if (!('orcamento' in p)) throw new Error('recusou')
        expect(p.orcamento.comissao_percentual).toBe(5)
        expect(p.orcamento.comissao_modo).toBeNull()
        expect(p.orcamento.lucro_projetado_percentual).toBe(12)
        expect(p.origens.lucro_projetado_percentual).toBe('base_de_conhecimento')
        expect(p.faltas).toEqual([FALTA_DO_MODO_DA_COMISSAO])
    })
    it('o nome do cliente é gravado aparado', () => {
        const p = planoDaTravessia({ ...GERALDO, nome: '  Geraldo Huck  ' }, ITENS, null, null)
        if (!('orcamento' in p)) throw new Error('recusou')
        expect(p.orcamento.nome).toBe('Geraldo Huck')
    })
    it('o aproveitamento: o que a base der vale, com origem base_de_conhecimento e sem motivo nem autor; sem resposta, o fallback SEM', () => {
        expect(aproveitamentoDaTravessia('COM')).toEqual({ aproveitamento_modo: 'COM', aproveitamento_origem: 'base_de_conhecimento', aproveitamento_motivo: null, aproveitamento_por: null })
        expect(aproveitamentoDaTravessia(null)).toEqual({ aproveitamento_modo: 'SEM', aproveitamento_origem: 'consumo_do_item', aproveitamento_motivo: MOTIVO_DO_FALLBACK, aproveitamento_por: null })
    })
})

describe('(1b) a REGRA DO ZERO: levantamento, senão a pré-definição do vendedor, senão zero (dono do produto, 11/11/2026)', () => {
    const VAZIO: LevantamentoNaTravessia = { ...GERALDO, comissao_percentual: null, comissao_modo: null, reserva_tecnica_percentual: null, lucro_projetado_percentual: null }
    const PERFIL = { comissao_percentual: 3, comissao_modo: 'CONGELADA', reserva_tecnica_percentual: 2, lucro_projetado_percentual: 15 }
    it('a ordem, campo a campo: o levantamento vence a base, a base vence o zero, e o zero é o último', () => {
        expect(resolverPercentual(5, 3)).toEqual({ valor: 5, origem: 'levantamento' })
        expect(resolverPercentual(0, 3)).toEqual({ valor: 0, origem: 'levantamento' })
        expect(resolverPercentual(null, 3)).toEqual({ valor: 3, origem: 'base_de_conhecimento' })
        expect(resolverPercentual(null, 0)).toEqual({ valor: 0, origem: 'base_de_conhecimento' })
        expect(resolverPercentual(null, null)).toEqual({ valor: 0, origem: 'zero_por_ausencia' })
        expect(resolverPercentual(undefined, undefined)).toEqual({ valor: 0, origem: 'zero_por_ausencia' })
    })
    it('levantamento vazio e vendedor com pré-definição: os três (e o modo) vêm da base', () => {
        const p = planoDaTravessia(VAZIO, ITENS, null, PERFIL)
        if (!('orcamento' in p)) throw new Error('recusou')
        expect([p.orcamento.comissao_percentual, p.orcamento.comissao_modo, p.orcamento.reserva_tecnica_percentual, p.orcamento.lucro_projetado_percentual]).toEqual([3, 'CONGELADA', 2, 15])
        expect(p.origens).toEqual({ comissao_percentual: 'base_de_conhecimento', reserva_tecnica_percentual: 'base_de_conhecimento', lucro_projetado_percentual: 'base_de_conhecimento' })
        expect(p.faltas).toEqual([])
    })
    it('levantamento vazio e sem pré-definição: ZERO gravado como 0 (nunca nulo), com a origem dita; só o modo falta', () => {
        const p = planoDaTravessia(VAZIO, ITENS, null, null)
        if (!('orcamento' in p)) throw new Error('recusou')
        expect([p.orcamento.comissao_percentual, p.orcamento.reserva_tecnica_percentual, p.orcamento.lucro_projetado_percentual]).toEqual([0, 0, 0])
        expect(p.origens).toEqual({ comissao_percentual: 'zero_por_ausencia', reserva_tecnica_percentual: 'zero_por_ausencia', lucro_projetado_percentual: 'zero_por_ausencia' })
        expect(p.faltas).toEqual([FALTA_DO_MODO_DA_COMISSAO])
    })
    it('misturado: cada campo resolve sozinho', () => {
        const p = planoDaTravessia({ ...VAZIO, comissao_percentual: 5 }, ITENS, null, { ...PERFIL, comissao_percentual: 3, reserva_tecnica_percentual: null })
        if (!('origens' in p)) throw new Error('recusou')
        expect([p.orcamento.comissao_percentual, p.orcamento.reserva_tecnica_percentual, p.orcamento.lucro_projetado_percentual]).toEqual([5, 0, 15])
        expect(p.origens).toEqual({ comissao_percentual: 'levantamento', reserva_tecnica_percentual: 'zero_por_ausencia', lucro_projetado_percentual: 'base_de_conhecimento' })
    })
    it('a observação ausente continua NULA (não zero), e o responsável da RT nulo não é falta', () => {
        const p = planoDaTravessia({ ...GERALDO, reserva_tecnica_percentual: 4, reserva_tecnica_responsavel: null }, ITENS, null, null)
        if (!('orcamento' in p)) throw new Error('recusou')
        expect(p.orcamento.obs).toBeNull()
        expect(p.orcamento.reserva_tecnica_responsavel).toBeNull()
        expect(p.faltas).toEqual([])
        expect(faltasDoCongelado({ comissao_modo: 'PROPORCIONAL' })).toEqual([])
        expect(faltasDoCongelado({ comissao_modo: null })).toEqual([FALTA_DO_MODO_DA_COMISSAO])
    })
    it('pelo servidor: a pré-definição é a do VENDEDOR DO LEVANTAMENTO, na empresa do chamador', async () => {
        semear({ comissao_percentual: null, reserva_tecnica_percentual: null, lucro_projetado_percentual: null })
        // decisao-sob-regra-da-epoca: até 04/12/2026 o perfil era UM por vendedor; desde a 20261204001200 é por vendedor × família (o do PVC aqui)
        estado.db.orcamentista_vendedor_perfil_familia = [
            { tenant_id: OUTRO, employee_id: 'emp-1', familia: 'PVC', comissao_percentual: 50, comissao_modo: 'PROPORCIONAL', reserva_tecnica_percentual: 50, lucro_projetado_percentual: 50 },
            { tenant_id: T, employee_id: 'emp-2', familia: 'PVC', comissao_percentual: 40, comissao_modo: 'PROPORCIONAL', reserva_tecnica_percentual: 40, lucro_projetado_percentual: 40 },
            { tenant_id: T, employee_id: 'emp-1', familia: 'ALUMINIO', comissao_percentual: 30, comissao_modo: 'PROPORCIONAL', reserva_tecnica_percentual: 30, lucro_projetado_percentual: 30 },
            { tenant_id: T, employee_id: 'emp-1', familia: 'PVC', comissao_percentual: 3, comissao_modo: 'PROPORCIONAL', reserva_tecnica_percentual: null, lucro_projetado_percentual: 15 },
        ]
        const [r] = await atravessarLevantamento(T, LEV)
        expect(r.origens).toEqual({ comissao_percentual: 'base_de_conhecimento', reserva_tecnica_percentual: 'zero_por_ausencia', lucro_projetado_percentual: 'base_de_conhecimento' })
        expect(estado.db.orcamentista_orcamento[0]).toEqual(expect.objectContaining({ comissao_percentual: 3, reserva_tecnica_percentual: 0, lucro_projetado_percentual: 15 }))
        expect(estado.ops.filter((o) => o.tabela === 'orcamentista_vendedor_perfil_familia').every((o) => o.filtros.some(([, c, v]) => c === 'tenant_id' && v === T))).toBe(true)
    })
    it('a ORIGEM na tela, por comparação: levantamento, base, zero por ausência, ou alterado no orçamento', () => {
        expect(origemNaTela(5, 5, 3)).toBe('levantamento')
        expect(origemNaTela(7, 5, 3)).toBe('alterado_no_orcamento')
        expect(origemNaTela(3, null, 3)).toBe('base_de_conhecimento')
        expect(origemNaTela(4, null, 3)).toBe('alterado_no_orcamento')
        expect(origemNaTela(0, null, null)).toBe('zero_por_ausencia')
        expect(origemNaTela(2, null, null)).toBe('alterado_no_orcamento')
        expect(origemNaTela(null, 5, 3)).toBeNull()
    })
    it('percentuaisDoOrcamento: os três com a origem; o manual não tem', async () => {
        semear({ comissao_percentual: 5, reserva_tecnica_percentual: null, lucro_projetado_percentual: null })
        estado.db.orcamentista_vendedor_perfil_familia = [{ tenant_id: T, employee_id: 'emp-1', familia: 'PVC', comissao_percentual: null, comissao_modo: null, reserva_tecnica_percentual: null, lucro_projetado_percentual: 15 }]
        estado.db.orcamentista_orcamento = [
            { id: 'o-a', tenant_id: T, origem: 'agente', levantamento_id: LEV, familia: 'PVC', comissao_percentual: 5, reserva_tecnica_percentual: 0, lucro_projetado_percentual: 15 },
            { id: 'o-m', tenant_id: T, origem: 'manual', levantamento_id: null, comissao_percentual: 1, reserva_tecnica_percentual: 1, lucro_projetado_percentual: 1 },
        ]
        expect(await percentuaisDoOrcamento(T, 'o-a')).toEqual([
            { campo: 'comissao_percentual', valor: 5, origem: 'levantamento' },
            { campo: 'reserva_tecnica_percentual', valor: 0, origem: 'zero_por_ausencia' },
            { campo: 'lucro_projetado_percentual', valor: 15, origem: 'base_de_conhecimento' },
        ])
        expect(await percentuaisDoOrcamento(T, 'o-m')).toEqual([])
        expect(await percentuaisDoOrcamento(OUTRO, 'o-a')).toEqual([])
    })
})

describe('(2) as recusas, e nada é gravado', () => {
    it('o nome acima do limite da CHECK do orçamento recusa; o limite é o MESMO de orcamentos-ia', () => {
        expect(LIMITE_DO_NOME).toBe(LIMITE_DO_NOME_DO_ORCAMENTO)
        expect(planoDaTravessia({ ...GERALDO, nome: 'x'.repeat(LIMITE_DO_NOME + 1) }, ITENS, null, null)).toEqual({ ok: false, recusas: [fraseDoNome(11)] })
        expect('orcamento' in planoDaTravessia({ ...GERALDO, nome: 'x'.repeat(LIMITE_DO_NOME) }, ITENS, null, null)).toBe(true)
    })
    it('só o COMPLETO atravessa', () => {
        expect(planoDaTravessia({ ...GERALDO, estado: 'EM_MONTAGEM' }, ITENS, null, null)).toEqual({ ok: false, recusas: [fraseNaoCompleto(11, 'EM_MONTAGEM')] })
    })
    it('sem esquadria, recusa', () => {
        expect(planoDaTravessia(GERALDO, [], null, null)).toEqual({ ok: false, recusas: [fraseSemItens(11)] })
    })
    it('a quantidade nula não vira 1, e a zero também recusa', () => {
        const r = planoDaTravessia(GERALDO, [{ ...ITENS[1], quantidade: null }, { ...ITENS[0], quantidade: 0 }], null, null)
        expect(r).toEqual({ ok: false, recusas: [fraseSemQuantidade(1), fraseSemQuantidade(3)] })
    })
    it('a quantidade fracionária também recusa (vazio e meia esquadria não viram 1)', () => {
        expect(planoDaTravessia(GERALDO, [{ ...ITENS[1], quantidade: 1.5 }], null, null)).toEqual({ ok: false, recusas: [fraseSemQuantidade(1)] })
    })
    it('pela rota do código: a recusa lança ErroDaTravessia e nada é gravado', async () => {
        semear({ estado: 'EM_MONTAGEM' })
        await expect(atravessarLevantamento(T, LEV)).rejects.toBeInstanceOf(ErroDaTravessia)
        expect(escritas()).toEqual([])
    })
})

describe('(3) a escrita', () => {
    it('o orçamento do agente e os 3 itens; só nessas duas tabelas, e o levantamento intacto', async () => {
        const antes = JSON.stringify([estado.db.orcamentista_levantamento, estado.db.orcamentista_levantamento_item])
        const r = await atravessarLevantamento(T, LEV)
        expect(r).toEqual([{ orcamento: { id: expect.any(String), numero: 1 }, familia: 'PVC', itens: 3, faltas: [], retomada: false,
            origens: { comissao_percentual: 'levantamento', reserva_tecnica_percentual: 'levantamento', lucro_projetado_percentual: 'levantamento' } }])
        // o orçamento leva a FAMÍLIA (23/11/2026)
        expect(estado.db.orcamentista_orcamento[0].familia).toBe('PVC')
        expect(new Set(escritas().map((o) => `${o.tabela}:${o.op}`))).toEqual(new Set(['orcamentista_orcamento:insert', 'orcamentista_orcamento_item:insert']))
        expect(JSON.stringify([estado.db.orcamentista_levantamento, estado.db.orcamentista_levantamento_item])).toBe(antes)
        const [o] = estado.db.orcamentista_orcamento
        expect(o).toEqual(expect.objectContaining({ tenant_id: T, numero: 1, origem: 'agente', levantamento_id: LEV, criado_por: null, comissao_percentual: 5, lucro_projetado_percentual: 10 }))
        expect(o).not.toHaveProperty('valor_venda')
        expect(estado.db.orcamentista_orcamento_item.map((i) => [i.tenant_id, i.orcamento_id, i.ordem, i.levantamento_item_id])).toEqual([[T, o.id, 1, 'li-1'], [T, o.id, 2, 'li-2'], [T, o.id, 3, 'li-3']])
    })
    it('o número é o seguinte DA EMPRESA (o de outra empresa não conta)', async () => {
        estado.db.orcamentista_orcamento = [{ id: 'o-outra', tenant_id: OUTRO, numero: 40, levantamento_id: null }, { id: 'o-7', tenant_id: T, numero: 7, levantamento_id: null }]
        expect((await atravessarLevantamento(T, LEV))[0].orcamento.numero).toBe(8)
    })
})

describe('(4) idempotente', () => {
    it('a segunda travessia recusa nomeando o orçamento, e não grava nada', async () => {
        const primeira = await atravessarLevantamento(T, LEV)
        estado.ops = []
        const e = await atravessarLevantamento(T, LEV).catch((x) => x)
        expect(e).toBeInstanceOf(ErroJaAtravessado)
        expect(e.message).toBe(fraseJaAtravessado(11, primeira[0].orcamento.numero))
        expect(escritas()).toEqual([])
        expect(estado.db.orcamentista_orcamento).toHaveLength(1)
    })
    it('o orçamento que existe SEM itens (a travessia interrompida) recebe os itens, sem orçamento novo', async () => {
        estado.db.orcamentista_orcamento = [{ id: 'o-meio', tenant_id: T, numero: 5, levantamento_id: LEV }]
        const r = await atravessarLevantamento(T, LEV)
        expect(r).toEqual([expect.objectContaining({ orcamento: { id: 'o-meio', numero: 5 }, itens: 3, retomada: true })])
        expect(estado.db.orcamentista_orcamento).toHaveLength(1)
        expect(estado.db.orcamentista_orcamento_item.map((i) => i.orcamento_id)).toEqual(['o-meio', 'o-meio', 'o-meio'])
    })
    it('a corrida: o INSERT bate no índice um_por_levantamento e a resposta é "já atravessado", nunca outro número', async () => {
        // o outro chamador grava o orçamento do mesmo levantamento DEPOIS da leitura deste e ANTES do INSERT dele
        estado.antesDoInsert = () => {
            estado.db.orcamentista_orcamento.push({ id: 'o-do-outro', tenant_id: T, numero: 9, levantamento_id: LEV })
            estado.db.orcamentista_orcamento_item = [{ id: 'oi-x', tenant_id: T, orcamento_id: 'o-do-outro', ordem: 1 }]
        }
        const e = await atravessarLevantamento(T, LEV).catch((x) => x)
        expect(e).toBeInstanceOf(ErroJaAtravessado)
        expect(e.orcamentoNumero).toBe(9)
        expect(estado.db.orcamentista_orcamento).toHaveLength(1)
        expect(estado.db.orcamentista_orcamento_item).toHaveLength(1)
    })
})

describe('(4b) a corrida no NÚMERO', () => {
    it('outro orçamento da empresa toma o número entre a leitura e o INSERT: tenta de novo com o seguinte', async () => {
        estado.antesDoInsert = () => { estado.db.orcamentista_orcamento.push({ id: 'o-manual', tenant_id: T, numero: 1, levantamento_id: null }) }
        const [r] = await atravessarLevantamento(T, LEV)
        expect(r.orcamento.numero).toBe(2)
        expect(estado.db.orcamentista_orcamento.map((o) => o.numero)).toEqual([1, 2])
    })
})

describe('(5) isolamento de tenant', () => {
    it('o levantamento de outra empresa é "não encontrado", e nada é gravado', async () => {
        await expect(atravessarLevantamento(T, LEV_OUTRO)).rejects.toBeInstanceOf(ErroNaoEncontrado)
        expect(escritas()).toEqual([])
        for (const o of estado.ops) expect(o.filtros).toContainEqual(['eq', 'tenant_id', T])
    })
    it('toda leitura e escrita da travessia leva o tenant do chamador', async () => {
        await atravessarLevantamento(T, LEV)
        for (const o of estado.ops.filter((x) => x.op === 'select')) expect(o.filtros).toContainEqual(['eq', 'tenant_id', T])
        for (const o of escritas()) for (const l of (Array.isArray(o.carga) ? o.carga : [o.carga]) as Linha[]) expect(l.tenant_id).toBe(T)
    })
    it('a lista da ação manual: só os COMPLETOS da empresa, com os orçamentos de cada um (um por família, em ordem de número)', async () => {
        estado.db.orcamentista_levantamento.push({ ...GERALDO, id: 'lev-montagem', numero: 12, nome: 'Em montagem', estado: 'EM_MONTAGEM' })
        estado.db.orcamentista_orcamento = [{ id: 'o-2', tenant_id: T, numero: 2, levantamento_id: LEV, familia: 'ALUMINIO' }, { id: 'o-1', tenant_id: T, numero: 1, levantamento_id: LEV }]
        expect(await levantamentosParaAtravessar(T)).toEqual([{ id: LEV, numero: 11, nome: 'Geraldo Huck', orcamentos: [{ id: 'o-1', numero: 1, familia: null }, { id: 'o-2', numero: 2, familia: 'ALUMINIO' }] }])
    })
})

describe('(6) o cliente e as faltas, LIDOS', () => {
    it('o cliente e o vendedor vêm do levantamento, no tenant do chamador', async () => {
        expect(await lerClienteDoLevantamento(T, LEV)).toEqual({
            levantamento_numero: 11, nome: 'Geraldo Huck', telefone: '51 99999-0000', email: null, endereco: 'Rua A, 10', edificacao: '', obs_obra: null,
            data_entrega: '2026-12-01', vendedor_nome: 'Paulo', vendedor_employee_id: 'emp-1',
        })
        expect(await lerClienteDoLevantamento(T, LEV_OUTRO)).toBeNull()
        expect(await lerClienteDoLevantamento(T, null)).toBeNull()
    })
    it('as faltas são lidas das COLUNAS do orçamento: só o modo da comissão pode faltar; o manual não tem', async () => {
        estado.db.orcamentista_orcamento = [
            { id: 'o-a', tenant_id: T, origem: 'agente', comissao_percentual: 0, comissao_modo: null, reserva_tecnica_percentual: 0, reserva_tecnica_responsavel: null, lucro_projetado_percentual: 0 },
            { id: 'o-b', tenant_id: T, origem: 'agente', comissao_percentual: 0, comissao_modo: 'PROPORCIONAL', reserva_tecnica_percentual: 4, reserva_tecnica_responsavel: null, lucro_projetado_percentual: 0 },
            { id: 'o-m', tenant_id: T, origem: 'manual', comissao_percentual: null, comissao_modo: null, reserva_tecnica_percentual: null, reserva_tecnica_responsavel: null, lucro_projetado_percentual: null },
        ]
        expect(await faltasDoOrcamento(T, 'o-a')).toEqual([FALTA_DO_MODO_DA_COMISSAO])
        expect(await faltasDoOrcamento(T, 'o-b')).toEqual([])
        expect(await faltasDoOrcamento(T, 'o-m')).toEqual([])
        expect(await faltasDoOrcamento(OUTRO, 'o-a')).toEqual([])
    })
})

describe('(7) o gatilho do "sim" ENCADEIA travessia -> cálculo -> etapa do preço, e nunca lança', () => {
    const TRAVESSIA = 'orcamento=1 itens=3 faltas=0 origens=comissao:levantamento,rt:levantamento,lucro:levantamento'
    const etapa = { chamadas: [] as string[], resposta: (): Promise<{ rastro: string; paraOVendedor: string | null }> => Promise.resolve({ rastro: 'precificacao=ok envio=ok', paraOVendedor: 'enviado' }) }
    const naEtapa = (orcamentoId: string) => { etapa.chamadas.push(orcamentoId); return etapa.resposta() }
    const reenvio = {
        chamadas: [] as Array<{ id: string; numero: number; nome: string }>, semArquivo: false,
        fn: (o: { id: string; numero: number; nome: string }) => {
            reenvio.chamadas.push(o)
            return Promise.resolve(reenvio.semArquivo ? { rastro: 'reenvio=sem_arquivo', paraOVendedor: null, semArquivo: true as const }
                : { rastro: 'reenvio=ok', paraOVendedor: 'reenviado', enviadoPara: '5551999990000', idDoEnvio: 'id-reenvio' })
        },
    }
    beforeEach(() => { etapa.chamadas = []; etapa.resposta = () => Promise.resolve({ rastro: 'precificacao=ok envio=ok', paraOVendedor: 'enviado' }); reenvio.chamadas = []; reenvio.semArquivo = false; calculo.parcial = { parcial: false }; calculo.conferidos = [] })
    it('atravessa, CALCULA o orçamento criado e roda a ETAPA DO PREÇO sobre ele: o rastro e o texto da etapa voltam', async () => {
        expect(await atravessarNoSim(T, LEV, naEtapa)).toEqual({ rastro: `${TRAVESSIA} calculo=ok liquido=5240.40 precificacao=ok envio=ok`, paraOVendedor: 'enviado' })
        const id = estado.db.orcamentista_orcamento[0].id
        expect(calculo.chamadas).toEqual([[T, id]])
        expect(etapa.chamadas).toEqual([id])
    })
    it('4.3 (12/11/2026): o cálculo PARCIAL leva os QUESTIONAMENTOS ao "sim", e o número que recebeu o arquivo segue junto', async () => {
        calculo.resposta = () => ({ valor_total_liquido: 100, valor_total_bruto: 120, parcial: true, faltas: [
            { codigo_do_motor: 'SF92/WOLFF', frase: 'SF92/WOLFF não está na tabela de preço.', esquadria: 1 },
            { codigo_do_motor: 'SF92/WOLFF', frase: 'SF92/WOLFF não está na tabela de preço.', esquadria: 3 },
            { codigo_do_motor: 'VIDRO', frase: 'o vidro “mini boreal” bate com 5 itens', esquadria: 2 },
        ] })
        etapa.resposta = () => Promise.resolve({ rastro: 'precificacao=ok envio=ok', paraOVendedor: 'enviado', enviadoPara: '5551999990000' })
        const r = await atravessarNoSim(T, LEV, naEtapa)
        expect(r.rastro).toContain('calculo=ok liquido=100.00 parcial=sim faltas_de_preco=3')
        expect(r.enviadoPara).toBe('5551999990000')
        expect(r.questionamentos).toBe([
            'O orçamento 1 saiu PARCIAL — faltam 2 valores. Para completar, preciso de:',
            // a frase que começa pelo código não o repete: o código uma vez, e as esquadrias no fim
            '• SF92/WOLFF não está na tabela de preço (itens 1, 3).',
            '• VIDRO (item 2): o vidro “mini boreal” bate com 5 itens.',
        ].join('\n'))
    })
    it('os questionamentos: um valor é "falta 1 valor"; sem falta, nada a perguntar', () => {
        expect(fraseDosQuestionamentos(4, [{ codigo_do_motor: 'X', frase: 'x', esquadria: 1 }])).toBe('O orçamento 4 saiu PARCIAL — falta 1 valor. Para completar, preciso de:\n• X (item 1): x.')
        expect(fraseDosQuestionamentos(4, [])).toBeNull()
    })
    it('a etapa que LANÇA não derruba o "sim": o rastro diz parou=precificacao, e nada do que foi gravado é desfeito', async () => {
        etapa.resposta = () => Promise.reject(new Error('storage fora do ar'))
        expect(await atravessarNoSim(T, LEV, naEtapa)).toEqual({ rastro: `${TRAVESSIA} calculo=ok liquido=5240.40 precificacao=falhou parou=precificacao motivo="storage fora do ar"`, paraOVendedor: fraseDoArquivoQueNaoChegou(null, fraseDoErroDoSistema('a precificação', '1')) })
        expect(estado.db.orcamentista_orcamento).toHaveLength(1)
    })
    it('o NÚMERO EXIBIDO (23/11/2026): com a sigla da família no catálogo, o texto ao vendedor diz <levantamento>-<SIGLA>; o rastro fica com o número próprio', async () => {
        comFamilia('PVC')
        estado.db.orcamentista_familia_catalogo = [{ chave: 'PVC', sigla: 'PVC' }]
        etapa.resposta = () => Promise.reject(new Error('storage fora do ar'))
        const r = await atravessarNoSim(T, LEV, naEtapa)
        expect(r.paraOVendedor).toBe(fraseDoArquivoQueNaoChegou(null, fraseDoErroDoSistema('a precificação', `${GERALDO.numero}-PVC`)))
        expect(r.rastro).toMatch(/^orcamento=1 /)
        // a família sem sigla (e o orçamento de antes, sem família): o número próprio, nunca uma sigla deduzida
        estado.db.orcamentista_familia_catalogo = [{ chave: 'PVC', sigla: null }]
        estado.db.orcamentista_orcamento = []
        estado.db.orcamentista_orcamento_item = []
        expect((await atravessarNoSim(T, LEV, naEtapa)).paraOVendedor).toContain('a precificação do orçamento 1 não foi gravada')
    })
    it('pedido 0034-B: o "sim" com o PEDIDO TOTAL passa a escolha ao cálculo, diz o modo em uma linha, e o "sim sem mudança" RECALCULA em vez de reenviar', async () => {
        calculo.escolhas = []
        const escolha = { modo: 'pedido_total' as const, por: 'vendedor-1' }
        const r = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn, escolha)
        expect(calculo.escolhas).toEqual([escolha])
        expect(r.questionamentos).toBe(fraseDoPedidoTotal('1'))
        // de novo, sem mudança: com a escolha, não reenvia o arquivo de antes — recalcula pelo pedido total
        comFamilia('PVC')
        calculo.escolhas = []
        await atravessarNoSim(T, LEV, naEtapa, reenvio.fn, escolha)
        expect(reenvio.chamadas).toEqual([])
        expect(calculo.escolhas).toEqual([escolha])
        // e sem a escolha, o de sempre: nenhuma escolha chega ao cálculo
        estado.db.orcamentista_orcamento = []
        estado.db.orcamentista_orcamento_item = []
        calculo.escolhas = []
        const s = await atravessarNoSim(T, LEV, naEtapa)
        expect(calculo.escolhas).toEqual([null])
        expect(s.questionamentos).toBeUndefined()
    })
    it('o já atravessado REFAZ a cadeia inteira (0077); a recusa e a falha da travessia param nela', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        calculo.chamadas = []
        etapa.chamadas = []
        // 0077 (30/11/2026): o "sim" de novo, SEM MUDANÇA, refaz a cadeia inteira (cálculo + etapa do preço + PDF) com os dados de hoje — nada é só reenviado
        comFamilia('PVC')
        const de_novo = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(de_novo.rastro).toContain('atualizacao=sem_mudanca'.replace('sem_mudanca', 'sim'))
        expect(de_novo.rastro).toContain('calculo=ok')
        expect(de_novo.rastro).toContain('precificacao=ok')
        expect(calculo.chamadas).toHaveLength(1)
        expect(etapa.chamadas).toHaveLength(1)
        expect(reenvio.chamadas).toEqual([])
        calculo.chamadas = []
        etapa.chamadas = []
        semear({ estado: 'EM_MONTAGEM' })
        estado.db.orcamentista_orcamento = []
        expect(await atravessarNoSim(T, LEV, naEtapa)).toEqual({ rastro: 'recusou=1 parou=travessia', paraOVendedor: expect.stringMatching(/^O arquivo do orçamento não chegou a você: o levantamento não passou para o orçamento\. Falta: o levantamento \d+ completo/) })
        estado.erros.orcamentista_levantamento = [{ code: 'XX000', message: 'o banco caiu' }]
        expect(await atravessarNoSim(T, LEV, naEtapa)).toEqual({ rastro: 'falhou parou=travessia motivo="orcamentista_levantamento: o banco caiu"', paraOVendedor: fraseDoArquivoQueNaoChegou(null, 'a passagem do levantamento para o orçamento falhou. Para tentar de novo, diga o nome do levantamento: o arquivo volta para você conferir, e o "sim" faz o orçamento') })
        expect(calculo.chamadas).toEqual([])
        expect(etapa.chamadas).toEqual([])
    })
    /** A família de todos os itens, no levantamento E no orçamento: o cálculo (falso aqui) não a grava, e nulo conta como diferente. */
    function comFamilia(f: string) {
        for (const l of estado.db.orcamentista_levantamento_item) if (l.tenant_id === T) l.familia = f
        for (const o of estado.db.orcamentista_orcamento_item ?? []) o.familia = f
    }
    const orcamento1 = () => estado.db.orcamentista_orcamento[0]
    const ativos = () => (estado.db.orcamentista_orcamento_item ?? []).filter((i) => (i.removido_em ?? null) === null).sort((a, b) => Number(a.ordem) - Number(b.ordem))
    const nenhumDelete = () => expect(estado.ops.filter((o) => o.op === 'delete')).toEqual([])

    it('A ATUALIZAÇÃO (13/11/2026): o item ACRESCENTADO entra no orçamento 1 — o MESMO número, nenhum segundo orçamento, e o cálculo e a etapa rodam nele', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        calculo.chamadas = []; etapa.chamadas = []
        const doLev = estado.db.orcamentista_levantamento_item
        for (const ordem of [4, 5]) doLev.push({ ...doLev[0], id: `li-${ordem}`, ordem })
        const r = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(r.rastro).toContain('atualizacao=sim novos=2 mudados=0 removidos=0 cabecalho=nao')
        expect(estado.db.orcamentista_orcamento.map((o) => o.numero)).toEqual([1])
        expect(ativos().map((i) => [i.ordem, i.levantamento_item_id])).toEqual([[1, 'li-1'], [2, 'li-2'], [3, 'li-3'], [4, 'li-4'], [5, 'li-5']])
        expect(calculo.chamadas).toEqual([[T, orcamento1().id]])
        expect(etapa.chamadas).toEqual([orcamento1().id])
        expect(reenvio.chamadas).toEqual([])
        expect(r.aviso).toBeUndefined()
        nenhumDelete()
    })
    it('o item que SAIU do levantamento ganha a MARCA de removido: a linha fica, nada é apagado, e ele sai dos ativos', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        estado.db.orcamentista_levantamento_item = estado.db.orcamentista_levantamento_item.filter((l) => l.id !== 'li-2')
        const linhasAntes = estado.db.orcamentista_orcamento_item.length
        const r = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(r.rastro).toContain('atualizacao=sim novos=0 mudados=0 removidos=1')
        expect(estado.db.orcamentista_orcamento_item).toHaveLength(linhasAntes)
        const removido = estado.db.orcamentista_orcamento_item.find((i) => i.levantamento_item_id === 'li-2') as Linha
        expect(typeof removido.removido_em).toBe('string')
        expect(ativos().map((i) => i.levantamento_item_id)).toEqual(['li-1', 'li-3'])
        nenhumDelete()
        // o vínculo NULO (a FK ON DELETE SET NULL, quando o agrupamento apaga a linha do levantamento) também é removido
        estado.db.orcamentista_orcamento_item.find((i) => i.levantamento_item_id === 'li-3')!.levantamento_item_id = null
        expect((await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)).rastro).toContain('novos=1 mudados=0 removidos=1')
        expect(ativos().map((i) => i.levantamento_item_id)).toEqual(['li-1', 'li-3'])
        nenhumDelete()
    })
    it('o MUDADO é atualizado no lugar; o nome e os PERCENTUAIS são RELIDOS do levantamento ("um lugar só manda")', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        const item = estado.db.orcamentista_orcamento_item.find((i) => i.levantamento_item_id === 'li-1') as Linha
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-1')!.largura_mm = 2700
        Object.assign(estado.db.orcamentista_levantamento[0], { comissao_percentual: 7, nome: 'Geraldo Huck Filho' })
        const r = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(r.rastro).toContain('atualizacao=sim novos=0 mudados=1 removidos=0 cabecalho=sim')
        expect(item).toEqual(expect.objectContaining({ largura_mm: 2700, levantamento_item_id: 'li-1' }))
        expect(estado.db.orcamentista_orcamento_item.filter((i) => i.levantamento_item_id === 'li-1')).toHaveLength(1)
        expect(orcamento1()).toEqual(expect.objectContaining({ numero: 1, comissao_percentual: 7, nome: 'Geraldo Huck Filho' }))
        nenhumDelete()
    })
    it('a FAMÍLIA do item gravada NULA no orçamento é mudança — e recalcula', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        estado.db.orcamentista_orcamento_item.find((i) => i.levantamento_item_id === 'li-3')!.familia = null
        expect((await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)).rastro).toContain('mudados=1')
        expect(reenvio.chamadas).toEqual([])
    })
    it('UM ORÇAMENTO POR FAMÍLIA (23/11/2026): o item que muda de família SAI do orçamento da família de antes e vai para o da nova', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-2')!.familia = 'ALUMINIO'
        // com o índice DE ANTES no banco (antes da 20261123000003): a segunda família é recusa NOMEADA — nunca "falhou"
        const antes = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(antes.rastro).toContain('familia=PVC orcamento=1')
        expect(antes.rastro).toContain('removidos=1')
        expect(antes.rastro).toContain('familia=ALUMINIO recusou=1 parou=travessia')
        expect(antes.paraOVendedor).toContain(fraseDoIndiceDeAntes('ALUMINIO'))
        // sem ele: o ALUMINIO ganha o orçamento DELE, com número próprio, e o item 2 está lá
        estado.indiceDeAntes = false
        const depois = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(depois.rastro).toMatch(/familia=ALUMINIO orcamento=2 itens=1/)
        expect(estado.db.orcamentista_orcamento.map((o) => [o.numero, o.familia])).toEqual([[1, 'PVC'], [2, 'ALUMINIO']])
        // O ACORDO DO PO (23/11/2026): cada orçamento carrega OS SEUS percentuais de comissão e de lucro — os do levantamento/vendedor,
        // congelados em CADA um, nunca somados nem divididos entre as famílias; e a margem de contribuição (da empresa) não é gravada aqui.
        const lev = estado.db.orcamentista_levantamento.find((l) => l.id === LEV)!
        expect(lev.comissao_percentual).not.toBeNull()
        for (const o of estado.db.orcamentista_orcamento) {
            expect([o.comissao_percentual, o.lucro_projetado_percentual, o.reserva_tecnica_percentual]).toEqual([lev.comissao_percentual, lev.lucro_projetado_percentual, lev.reserva_tecnica_percentual])
            expect(Object.keys(o).filter((k) => /margem|contribui/i.test(k))).toEqual([])
        }
        const doAlu = estado.db.orcamentista_orcamento_item.filter((i) => i.orcamento_id === estado.db.orcamentista_orcamento[1].id)
        expect(doAlu.map((i) => i.levantamento_item_id)).toEqual(['li-2'])
        // o sim seguinte, sem mudança, não cria terceiro nem quarto
        await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(estado.db.orcamentista_orcamento).toHaveLength(2)
    })
    it('o orçamento DE ANTES (família nula) num levantamento de DUAS famílias: recusa nomeada, nada gravado', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        estado.db.orcamentista_orcamento[0].familia = null
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-2')!.familia = 'ALUMINIO'
        estado.ops = []
        const r = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(r.paraOVendedor).toContain(fraseDoOrcamentoDeAntes(['PVC', 'ALUMINIO']))
        expect(escritas()).toEqual([])
    })
    it('o orçamento DE ANTES num levantamento de UMA família é o dela, como sempre: atualiza, sem criar outro', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        estado.db.orcamentista_orcamento[0].familia = null
        estado.indiceDeAntes = false
        await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(estado.db.orcamentista_orcamento).toHaveLength(1)
    })
    it('o item SEM família no levantamento: recusa nomeada, nenhum orçamento', async () => {
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-2')!.familia = null
        const e = await atravessarLevantamento(T, LEV).catch((x) => x)
        expect(e).toBeInstanceOf(ErroDaTravessia)
        expect(e.recusas).toEqual([fraseDoItemSemFamilia([2])])
        expect(escritas()).toEqual([])
    })
    it('a ação manual com duas famílias (sem o índice de antes): um orçamento por família, cada um com o seu número e os seus itens', async () => {
        estado.indiceDeAntes = false
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-3')!.familia = 'ALUMINIO'
        const r = await atravessarLevantamento(T, LEV)
        expect(r.map((x) => [x.familia, x.orcamento.numero, x.itens])).toEqual([['PVC', 1, 2], ['ALUMINIO', 2, 1]])
        expect(estado.db.orcamentista_orcamento_item.filter((i) => i.orcamento_id === r[1].orcamento.id).map((i) => i.ordem)).toEqual([3])
    })
    it('juntar as respostas: uma família devolve a dela intacta; várias juntam os textos e o rastro com a família', () => {
        const um = { rastro: 'a', paraOVendedor: 'x', enviadoPara: '51', idDoEnvio: 'i' }
        expect(juntarResultados([{ familia: 'PVC', r: um }])).toBe(um)
        expect(juntarResultados([{ familia: 'PVC', r: um }, { familia: 'ALUMINIO', r: { rastro: 'b', paraOVendedor: null, questionamentos: 'q' } }]))
            .toEqual({ rastro: 'familia=PVC a | familia=ALUMINIO b', paraOVendedor: 'x', enviadoPara: '51', idDoEnvio: 'i', questionamentos: 'q' })
    })
    it('0130 — a EDIÇÃO MANUAL: a atualização vale, os PERCENTUAIS editados à mão ficam e a resposta diz desde quando; a marca fica', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        Object.assign(orcamento1(), { atualizado_em: '2026-11-13T10:00:00.000Z', editado_manualmente_em: '2026-11-13T11:00:00.000Z', editado_manualmente_por: 'u-1', comissao_percentual: 7.5, lucro_projetado_percentual: 3, reserva_tecnica_percentual: 2 })
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-1')!.largura_mm = 2700
        const r = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(r.aviso).toBe(fraseDosPercentuaisMantidos(1, '2026-11-13T11:00:00.000Z'))
        expect(r.aviso).toMatch(/percentuais mantidos \(editados à mão em 13\/11 08:00\)/)
        expect(r.rastro).toContain('percentuais=mantidos_da_edicao_manual')
        expect(orcamento1()).toEqual(expect.objectContaining({ editado_manualmente_em: '2026-11-13T11:00:00.000Z', editado_manualmente_por: 'u-1', comissao_percentual: 7.5, lucro_projetado_percentual: 3, reserva_tecnica_percentual: 2 }))
        expect(Date.parse(String(orcamento1().atualizado_em))).toBeGreaterThan(Date.parse('2026-11-13T11:00:00.000Z'))
        // a marca não é apagada por nenhuma atualização, e os percentuais continuam os do orçamento na próxima
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-1')!.largura_mm = 2800
        await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(orcamento1()).toEqual(expect.objectContaining({ editado_manualmente_em: '2026-11-13T11:00:00.000Z', comissao_percentual: 7.5, lucro_projetado_percentual: 3, reserva_tecnica_percentual: 2 }))
        expect(estado.ops.filter((o) => o.op === 'update' && o.carga && typeof o.carga === 'object' && 'editado_manualmente_em' in (o.carga as object))).toEqual([])
    })
    it('0130 — sem edição manual, os percentuais seguem o levantamento (o primeiro orçamento e a atualização dele)', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        Object.assign(orcamento1(), { editado_manualmente_em: null, comissao_percentual: 99 })
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-1')!.largura_mm = 2700
        const r = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(r.aviso).toBeUndefined()
        expect(Number(orcamento1().comissao_percentual)).not.toBe(99)
    })
    it('o orçamento ARQUIVADO recusa a atualização: a falta nomeada, nada gravado, nada calculado — e ele continua arquivado', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        orcamento1().deleted_at = '2026-11-13T12:00:00.000Z'
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-1')!.largura_mm = 2700
        calculo.chamadas = []; etapa.chamadas = []
        const antes = escritas().length
        expect(await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)).toEqual({ rastro: 'orcamento=1 atualizacao=arquivado parou=travessia', paraOVendedor: fraseDoOrcamentoArquivado(1) })
        expect(escritas()).toHaveLength(antes)
        expect(calculo.chamadas).toEqual([])
        expect(orcamento1().deleted_at).toBe('2026-11-13T12:00:00.000Z')
    })
    it('SEM MUDANÇA e SEM arquivo: não há o que mandar — a atualização roda inteira (o cálculo e a etapa)', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        calculo.chamadas = []; etapa.chamadas = []
        reenvio.semArquivo = true
        const r = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(reenvio.chamadas).toHaveLength(0) // 0077: nunca só reenvia
        expect(calculo.chamadas).toHaveLength(1)
        expect(etapa.chamadas).toHaveLength(1)
        expect(r.aviso).toBeUndefined()
        nenhumDelete()
    })
    it('o orçamento com TODOS os itens removidos é um orçamento real: vai à atualização — o arquivado recusa, e nada é inserido nele', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        for (const i of estado.db.orcamentista_orcamento_item) i.removido_em = '2026-11-13T12:00:00.000Z'
        orcamento1().deleted_at = '2026-11-13T12:30:00.000Z'
        const linhas = estado.db.orcamentista_orcamento_item.length
        expect((await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)).paraOVendedor).toBe(fraseDoOrcamentoArquivado(1))
        expect(estado.db.orcamentista_orcamento_item).toHaveLength(linhas)
        // não arquivado: a atualização insere os itens do levantamento e RELÊ o cabeçalho
        orcamento1().deleted_at = null
        estado.db.orcamentista_levantamento[0].comissao_percentual = 9
        expect((await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)).rastro).toContain('atualizacao=sim novos=3 mudados=0 removidos=0 cabecalho=sim')
        expect(orcamento1().comissao_percentual).toBe(9)
        nenhumDelete()
    })
    it('o MUDADO leva o código do vidro do levantamento: o código de antes não fica (sem código no levantamento, nulo)', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        const item = estado.db.orcamentista_orcamento_item.find((i) => i.levantamento_item_id === 'li-1') as Linha
        item.vidro_codigo = 'VIN05'
        expect((await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)).rastro).toContain('mudados=1')
        expect(item.vidro_codigo).toBeNull()
    })
    // O PARCIAL NO "SIM" SEM MUDANÇA (dono do produto, 13/11/2026): o COMPLETO é fotografia; o PARCIAL cujas faltas nomeadas têm preço agora recalcula
    const SF92 = { caminho: 'perfil', codigo_do_motor: 'SF92/WOLFF', cor: 'BRANCO', frase: 'SF92/WOLFF não está na tabela de preço.', esquadria: 1 }
    it('PARCIAL com a falta RESOLVIDA: o "sim" sem mudança RECALCULA o orçamento 1 e roda a etapa (o PDF novo) — nada é reenviado, nenhum segundo orçamento', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        calculo.chamadas = []; etapa.chamadas = []
        calculo.parcial = { parcial: true, nomeadas: 2, continuam: [], recusas: [] }
        const r = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        const id = orcamento1().id
        expect(reenvio.chamadas).toEqual([])
        expect(calculo.chamadas).toEqual([[T, id]])
        expect(etapa.chamadas).toEqual([id])
        expect(r.rastro).toContain('atualizacao=sim novos=0 mudados=0 removidos=0 cabecalho=nao origens=')
        expect(r.rastro).toContain('calculo=ok liquido=5240.40 precificacao=ok envio=ok')
        expect(r.paraOVendedor).toBe('enviado')
        expect(r.aviso).toBeUndefined()
        expect(estado.db.orcamentista_orcamento).toHaveLength(1)
        nenhumDelete()
    })
    it('0077: PARCIAL com a falta DE PÉ: o "sim" também refaz a cadeia inteira — o arquivo é o novo, nada é só reenviado', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        calculo.chamadas = []; etapa.chamadas = []
        calculo.parcial = { parcial: true, nomeadas: 2, continuam: [SF92], recusas: [] }
        const r = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(calculo.chamadas).toHaveLength(1)
        expect(etapa.chamadas).toHaveLength(1)
        expect(reenvio.chamadas).toEqual([])
        expect(r.rastro).not.toContain('sem_mudanca')
        nenhumDelete()
    })
    it('a frase do parcial que continua: dois códigos são "2 valores continuam"', () => {
        expect(fraseDoParcialQueContinua(3, [SF92, { ...SF92, codigo_do_motor: 'X', frase: 'x', esquadria: 2 }]).split('\n')[0])
            .toBe('O orçamento 3 continua PARCIAL: nada mudou no levantamento, e 2 valores continuam sem preço. O arquivo dele foi refeito agora e vai de novo, sem recálculo.')
    })
    it('0077: o COMPLETO sem mudança TAMBÉM recalcula (a tabela de preço e os percentuais de hoje podem ter mudado) e nunca diz só "já está atualizado"', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        calculo.chamadas = []
        const r = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(calculo.chamadas).toHaveLength(1)
        expect(r.aviso).not.toBe(fraseDoOrcamentoJaAtualizado(1))
    })
    /**
     * A VERSÃO DAS REGRAS DE CUSTO (dono do produto, 16/11/2026) — o caso real do orçamento 6: o levantamento não mudou, mas o cálculo
     * foi feito com a regra anterior. Dizer "já está atualizado" e reenviar o PDF velho é o defeito; o certo é RECALCULAR.
     */
    it('CÁLCULO DE OUTRA VERSÃO: o levantamento igual NÃO é "sem mudança" — recalcula em vez de reenviar o arquivo velho', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        orcamento1().calculo_versao = 'barra-inteira-2026-11-09'
        calculo.chamadas = []
        const r = await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(calculo.chamadas).toHaveLength(1)
        expect(r.aviso).not.toBe(fraseDoOrcamentoJaAtualizado(1))
        expect(r.rastro).not.toContain('atualizacao=sem_mudanca')
    })
    it('o orçamento SEM versão gravada (calculado antes da 20261116000002) também recalcula', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        delete orcamento1().calculo_versao
        calculo.chamadas = []
        await atravessarNoSim(T, LEV, naEtapa, reenvio.fn)
        expect(calculo.chamadas).toHaveLength(1)
    })
    it('atualizarOrcamento sem mudança NÃO GRAVA nada', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        const antes = escritas().length
        const a = await atualizarOrcamento(T, LEV, String(orcamento1().id))
        expect(a).toEqual(expect.objectContaining({ semMudanca: true, novos: 0, mudados: 0, removidos: 0, cabecalhoMudou: false, edicaoManualSubstituida: false }))
        expect(escritas()).toHaveLength(antes)
    })

    it('atualizarOrcamento no orçamento DE ANTES (sem família) com o levantamento agora em duas famílias: recusa nomeada e nada gravado — nunca os itens das duas num orçamento só', async () => {
        await atravessarNoSim(T, LEV, naEtapa)
        comFamilia('PVC')
        orcamento1().familia = null
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-2')!.familia = 'ALUMINIO'
        const antes = escritas().length
        await expect(atualizarOrcamento(T, LEV, String(orcamento1().id))).rejects.toThrow(fraseDoOrcamentoDeAntes(['PVC', 'ALUMINIO']))
        expect(escritas()).toHaveLength(antes)
    })

    it('a recusa e a falha do cálculo param no cálculo, com o orçamento gravado, sem a etapa do preço, e não lançam', async () => {
        const { ErroDoCalculo } = jest.requireMock('@/lib/atendimentos-ia/orcamento-calculado') as { ErroDoCalculo: new (r: string[]) => Error }
        calculo.resposta = () => { throw new ErroDoCalculo(['o código 1023 sem preço']) }
        const recusou = await atravessarNoSim(T, LEV, naEtapa)
        expect(recusou.rastro).toBe(`${TRAVESSIA} calculo=recusou recusas=1 parou=calculo motivo="o código 1023 sem preço"`)
        // a parada no cálculo vai ao vendedor como a falta nomeada do arquivo que não chegou (13/11/2026), nunca nula
        expect(recusou.paraOVendedor).toBe(fraseDoArquivoQueNaoChegou(null, 'o cálculo do orçamento 1 recusou. Falta: o código 1023 sem preço. Com isso cadastrado, abra o orçamento 1 na seção Precificação e use Calcular'))
        expect(estado.db.orcamentista_orcamento).toHaveLength(1)
        semear(); estado.db.orcamentista_orcamento = []; estado.db.orcamentista_orcamento_item = []
        calculo.resposta = () => { throw new Error('orcamentista_orcamento_item_material: caiu') }
        const falhou = await atravessarNoSim(T, LEV, naEtapa)
        expect(falhou.rastro).toBe(`${TRAVESSIA} calculo=falhou parou=calculo motivo="orcamentista_orcamento_item_material: caiu"`)
        expect(falhou.paraOVendedor).toBe(fraseDoArquivoQueNaoChegou(null, fraseDoErroDoSistema('o cálculo', '1')))
        expect(etapa.chamadas).toEqual([])
    })

    it('0039-A, item 3: a FALHA da gravação diz ao vendedor que o erro é do sistema e já foi avisado, e o log leva a CHECK INTEIRA, sem corte', async () => {
        // a mensagem real de 26/11/2026, 22:14:38 UTC (log dv68z-1795731251313), com mais de 120 caracteres: o corte de antes perdia o nome da CHECK
        const doBanco = 'orcamentista_orcamento: new row for relation "orcamentista_orcamento" violates check constraint "orcamentista_orcamento_calculo_versao_forma"'
        expect(doBanco.length).toBeGreaterThan(120)
        calculo.resposta = () => { throw new Error(doBanco) }
        const falhou = await atravessarNoSim(T, LEV, naEtapa)
        expect(falhou.rastro).toBe(`${TRAVESSIA} calculo=falhou parou=calculo motivo="${doBanco.replace(/"/g, "'")}"`)
        expect(falhou.paraOVendedor).toBe(fraseDoArquivoQueNaoChegou(null, fraseDoErroDoSistema('o cálculo', '1')))
        // a frase: o erro é do sistema e foi avisado; não manda o vendedor à tela calcular (ele não tem o que corrigir)
        expect(fraseDoErroDoSistema('o cálculo', '1')).toBe('o cálculo do orçamento 1 não foi gravado por um erro do sistema, não por algo que você fez. O erro já ficou registrado e a equipe foi avisada; quando for corrigido, diga "sim" de novo e o orçamento segue')
        expect(fraseDoErroDoSistema('a precificação', '7-PVC')).toBe('a precificação do orçamento 7-PVC não foi gravada por um erro do sistema, não por algo que você fez. O erro já ficou registrado e a equipe foi avisada; quando for corrigido, diga "sim" de novo e o orçamento segue')
    })
})

describe('(8) o aviso da tabela congelada', () => {
    // um material: 2 barras de R$ 100 na vigente (o bruto do material é 200), líquido 160 (o valor não importa ao aviso: é o do cálculo)
    const material = (codigo: string): LinhaDeMaterial => ({
        ordem: 1, caminho: 'perfil', codigo, codigo_na_tabela: codigo, resolucao: 'exato', descricao: null, unidade_compra: 'BR', medida_unidade: 6, custo_bruto_unidade: 100, cred_icms_pct: 12, cred_pis_cofins_pct: 9.25,
        cred_ipi_pct: null, nc_ipi_pct: 0, cred_ibs_pct: null, cred_cbs_pct: null, credito_nao_apurado: null, custo_liquido_unidade: 80, custo_liquido_fracao: 80 / 6,
        consumo_item: 12, custo_bruto_material: 200, custo_liquido_material: 160,
    })
    const congelada: LinhaDaTabelaCongelada[] = [{ codigo: '1001', valor_barra_interno: 110, cred_icms_pct: 12, cred_pis_cofins_pct: 9.25, cred_ipi_pct: null, nc_ipi_pct: 0, cred_ibs_pct: null, cred_cbs_pct: null }]
    const nomes = new Map([['tab-velha', 'Wolff 2026-10.xlsx'], ['tab-nova', 'Wolff 2026-11.xlsx']])

    it('sem tabela congelada (o caso dos 28 itens de produção): nenhum aviso — não houve comparação', () => {
        expect(avisosDeDivergencia([{ ordem: 1, tabelaCongelada: null, tabelasVigentes: ['tab-nova'], materiais: [material('1001')] }], new Map(), nomes)).toEqual([])
    })
    it('a congelada é a vigente: nenhum aviso', () => {
        expect(avisosDeDivergencia([{ ordem: 1, tabelaCongelada: 'tab-nova', tabelasVigentes: ['tab-nova'], materiais: [material('1001')] }], new Map(), nomes)).toEqual([])
    })
    it('diverge: as duas tabelas pelo nome, e o custo na congelada pela CASCATA, com a MESMA quantidade (feito à mão)', () => {
        // 110 bruto; ICMS 12% do bruto = 13,20 → saldo 96,80; PIS/COFINS 9,25% do SALDO = 8,954 → 87,846; IPI sem crédito 0. × 2 barras
        expect(custoNaTabelaCongelada([material('1001')], congelada)).toEqual({ bruto: 220, liquido: expect.closeTo(175.692, 6), ausentes: [] })
        const [a] = avisosDeDivergencia([{ ordem: 2, tabelaCongelada: 'tab-velha', tabelasVigentes: ['tab-nova'], materiais: [material('1001')] }], new Map([['tab-velha', congelada]]), nomes)
        expect(a).toBe('Item 2: o levantamento congelou a tabela "Wolff 2026-10.xlsx"; o cálculo usou a vigente (Wolff 2026-11.xlsx).'
            + ' Com os mesmos materiais, na tabela congelada o custo seria R$ 220,00 bruto e R$ 175,69 líquido, contra R$ 200,00 e R$ 160,00 na vigente (diferença −R$ 15,69 no líquido).')
    })
    it('o código que a congelada não tem é nomeado, e não entra como zero', () => {
        const c = custoNaTabelaCongelada([material('1001'), material('9999')], congelada)
        expect(c.ausentes).toEqual(['9999'])
        expect(c.bruto).toBe(220)
        const [a] = avisosDeDivergencia([{ ordem: 1, tabelaCongelada: 'tab-velha', tabelasVigentes: ['tab-nova'], materiais: [material('1001'), material('9999')] }], new Map([['tab-velha', congelada]]), nomes)
        expect(a.endsWith('; sem preço ou sem crédito apurável na congelada: 9999 (fora da conta, não somados como zero).')).toBe(true)
    })
})

describe('a versão do cálculo subiu com as regras de custo de 26/11/2026 (pedido 0037) e cabe na CHECK do banco (pedido 0039)', () => {
    it('o orçamento calculado com a versão de 16/11 está obsoleto: o próximo "sim" o refaz (#346, #347, #349)', () => {
        expect(VERSAO_DO_CALCULO).not.toBe('consumo-do-item-2026-11-16')
        expect(VERSAO_DO_CALCULO).toBe('calculo-2026-11-26b')
    })
    it('A VERSÃO CABE NA CHECK orcamentista_orcamento_calculo_versao_forma: até 40 caracteres e sem espaço nas pontas (a de 48 parou todo cálculo em 26/11 22:14 UTC)', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { TAMANHO_MAXIMO_DA_VERSAO_DO_CALCULO } = require('@/lib/atendimentos-ia/custo-do-orcamento') as typeof import('@/lib/atendimentos-ia/custo-do-orcamento')
        expect(TAMANHO_MAXIMO_DA_VERSAO_DO_CALCULO).toBe(40)
        // a CHECK como a migração a escreve: o limite do teste é o do banco, não um número copiado
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const sql = (require('fs') as typeof import('fs')).readFileSync(require('path').join(__dirname, '../../../supabase/migrations/20261116000002_versao_do_calculo_no_orcamento.sql'), 'utf8') as string
        const limite = /char_length\(calculo_versao\)\s*<=\s*(\d+)/.exec(sql)
        expect(limite?.[1]).toBe(String(TAMANHO_MAXIMO_DA_VERSAO_DO_CALCULO))
        expect([...VERSAO_DO_CALCULO].length).toBeLessThanOrEqual(TAMANHO_MAXIMO_DA_VERSAO_DO_CALCULO)
        expect(VERSAO_DO_CALCULO).toMatch(/^\S(.*\S)?$/)
    })
})

describe('0077 — a resposta ao vendedor diz o que mudou: custo e preço de venda, de antes → de agora', () => {
    it('mudou: "R$ A → R$ B" nos dois; igual: "(igual)"; sem número de antes, nada a comparar', () => {
        expect(fraseDoQueMudou('1', { custo: 971.04, venda: 1156 }, { custo: 1085.05, venda: 1291.73 }))
            .toBe('Atualizei o orçamento 1 com os dados de hoje: custo R$ 971,04 → R$ 1.085,05; preço de venda R$ 1.156,00 → R$ 1.291,73.')
        expect(fraseDoQueMudou('1', { custo: 100, venda: 120 }, { custo: 100, venda: 120 }))
            .toBe('Atualizei o orçamento 1 com os dados de hoje: custo R$ 100,00 (igual); preço de venda R$ 120,00 (igual).')
        expect(fraseDoQueMudou('1', { custo: null, venda: null }, { custo: 100, venda: 120 })).toBeNull()
        // ausente não é zero: só o lado que tem os dois números é dito
        expect(fraseDoQueMudou('1', { custo: 100, venda: null }, { custo: 90, venda: 120 }))
            .toBe('Atualizei o orçamento 1 com os dados de hoje: custo R$ 100,00 → R$ 90,00.')
    })
})

describe('0117 — atualizar refaz a cadeia e a resposta diz o que mudou (percentuais) e os valores aproximados', () => {
    it('os percentuais entram só quando MUDARAM; igual não se repete', () => {
        const antes = { custo: 100, venda: 130, comissao: 5, reserva: 3, lucro: 20 }
        const depois = { custo: 110, venda: 150, comissao: 5, reserva: 4, lucro: 18.5 }
        expect(fraseDoQueMudou('22', antes, depois))
            .toBe('Atualizei o orçamento 22 com os dados de hoje: custo R$ 100,00 → R$ 110,00; preço de venda R$ 130,00 → R$ 150,00; reserva técnica 3% → 4%; lucro 20% → 18,5%.')
        expect(fraseDoQueMudou('22', antes, { ...antes })).not.toContain('comissão')
        // percentual ausente não é zero
        expect(fraseDoQueMudou('22', { custo: 1, venda: 2 }, { custo: 1, venda: 2, comissao: 5 })).not.toContain('comissão')
    })
    it('os aproximados: uma frase com a contagem e os códigos; sem nenhum, nada', () => {
        expect(fraseDosAproximados('22', [])).toBeNull()
        const t = fraseDosAproximados('22', [{ codigo_do_motor: 'PIV34GLB', frase: 'usei o preço do mais próximo', esquadria: 1 }])
        expect(t).toContain('O orçamento 22 contém valores aproximados (1 código)')
        expect(t).toContain('PIV34GLB')
    })
    it('o pedido de atualizar: "orçamento" + atualizar/recalcular/refazer; sem a palavra de orçamento, não', () => {
        expect(pedidoDeAtualizar('Atualiza o orçamento 39')).toBe(true)
        expect(pedidoDeAtualizar('recalcula o orçamento do Cassiano')).toBe(true)
        expect(pedidoDeAtualizar('refaz o orçamento 1248')).toBe(true)
        expect(pedidoDeAtualizar('me manda o orçamento 39')).toBe(false)
        expect(pedidoDeAtualizar('atualiza o levantamento')).toBe(false)
    })
})

describe('(P) o PERFIL DO VENDEDOR POR FAMÍLIA (dono do produto, 04/12/2026; migração 20261204001200)', () => {
    const perfil = (familia: string, comissao: number | null, modo: string | null, lucro: number | null): Record<string, unknown> =>
        ({ tenant_id: T, employee_id: 'emp-1', familia, comissao_percentual: comissao, comissao_modo: modo, reserva_tecnica_percentual: null, lucro_projetado_percentual: lucro })
    it('duas famílias no mesmo levantamento: cada orçamento leva a comissão, o modo e o lucro do vendedor NAQUELA família', async () => {
        estado.indiceDeAntes = false
        semear({ comissao_percentual: null, comissao_modo: null, reserva_tecnica_percentual: null, lucro_projetado_percentual: null })
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-2')!.familia = 'ALUMINIO'
        estado.db.orcamentista_vendedor_perfil_familia = [perfil('PVC', 5, 'PROPORCIONAL', 10), perfil('ALUMINIO', 8, 'CONGELADA', 20)]
        const r = await atravessarLevantamento(T, LEV)
        expect(r.map((x) => x.familia).sort()).toEqual(['ALUMINIO', 'PVC'])
        const porFamilia = Object.fromEntries(estado.db.orcamentista_orcamento.map((o) => [o.familia, [o.comissao_percentual, o.comissao_modo, o.lucro_projetado_percentual]]))
        expect(porFamilia).toEqual({ PVC: [5, 'PROPORCIONAL', 10], ALUMINIO: [8, 'CONGELADA', 20] })
    })
    it('o DITO no levantamento vence o perfil de TODAS as famílias', async () => {
        estado.indiceDeAntes = false
        semear({ comissao_percentual: 2, comissao_modo: null, reserva_tecnica_percentual: null, lucro_projetado_percentual: null })
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-2')!.familia = 'ALUMINIO'
        estado.db.orcamentista_vendedor_perfil_familia = [perfil('PVC', 5, 'PROPORCIONAL', 10), perfil('ALUMINIO', 8, 'CONGELADA', 20)]
        await atravessarLevantamento(T, LEV)
        expect(estado.db.orcamentista_orcamento.map((o) => o.comissao_percentual)).toEqual([2, 2])
        expect(estado.db.orcamentista_orcamento.map((o) => o.lucro_projetado_percentual).sort()).toEqual([10, 20])
    })
    it('a família sem perfil NÃO herda o de outra: zero por ausência, e falta o modo — nomeado', async () => {
        estado.indiceDeAntes = false
        semear({ comissao_percentual: null, comissao_modo: null, reserva_tecnica_percentual: null, lucro_projetado_percentual: null })
        estado.db.orcamentista_levantamento_item.find((l) => l.id === 'li-2')!.familia = 'ALUMINIO'
        estado.db.orcamentista_vendedor_perfil_familia = [perfil('PVC', 5, 'PROPORCIONAL', 10)]
        const r = await atravessarLevantamento(T, LEV)
        const alu = r.find((x) => x.familia === 'ALUMINIO')!
        expect(alu.origens.comissao_percentual).toBe('zero_por_ausencia')
        expect(alu.faltas).toEqual([FALTA_DO_MODO_DA_COMISSAO])
        expect(estado.db.orcamentista_orcamento.find((o) => o.familia === 'ALUMINIO')).toEqual(expect.objectContaining({ comissao_percentual: 0, comissao_modo: null }))
        expect(r.find((x) => x.familia === 'PVC')!.faltas).toEqual([])
    })
    it('percentuaisDoOrcamento lê o perfil da família DO orçamento', async () => {
        semear({ comissao_percentual: null, reserva_tecnica_percentual: null, lucro_projetado_percentual: null })
        estado.db.orcamentista_vendedor_perfil_familia = [perfil('PVC', 5, 'PROPORCIONAL', 10), perfil('ALUMINIO', 8, 'CONGELADA', 20)]
        estado.db.orcamentista_orcamento = [{ id: 'o-alu', tenant_id: T, origem: 'agente', levantamento_id: LEV, familia: 'ALUMINIO', comissao_percentual: 8, reserva_tecnica_percentual: 0, lucro_projetado_percentual: 20 }]
        expect((await percentuaisDoOrcamento(T, 'o-alu')).map((p) => p.origem)).toEqual(['base_de_conhecimento', 'zero_por_ausencia', 'base_de_conhecimento'])
    })
})

describe('juntarResultados: a falha de uma família não some quando a outra enviou o arquivo (PO, 06/12/2026)', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { juntarResultados } = require('@/lib/atendimentos-ia/travessia-do-levantamento')
    it('a família que não chegou entra no aviso, ao lado do aviso da que chegou', () => {
        const r = juntarResultados([
            { familia: 'PVC', r: { rastro: 'a', paraOVendedor: 'Atualizei o orçamento 39-PVC.', aviso: 'Percentuais mantidos.', enviadoPara: '5547', idDoEnvio: 'x' } },
            { familia: 'PORTA_INTERNA_MJ', r: { rastro: 'b', paraOVendedor: 'O orçamento 39-PMJ não chegou: o cálculo falhou.' } },
        ])
        expect(r.aviso).toContain('Percentuais mantidos.')
        expect(r.aviso).toContain('O orçamento 39-PMJ não chegou')
    })
    it('sem arquivo enviado por ninguém, nada é duplicado no aviso (o paraOVendedor já mostra tudo)', () => {
        const r = juntarResultados([
            { familia: 'PVC', r: { rastro: 'a', paraOVendedor: 'falhou 1' } },
            { familia: 'PI', r: { rastro: 'b', paraOVendedor: 'falhou 2' } },
        ])
        expect(r.aviso).toBeUndefined()
    })
    it('uma família só: o resultado volta intacto', () => {
        const x = { rastro: 'a', paraOVendedor: 'ok', aviso: 'av' }
        expect(juntarResultados([{ familia: 'PVC', r: x }])).toBe(x)
    })
})

describe('22/12/2026: o que falta não vai à conversa — a frase das pendências aponta para Conectividade › Atualizações', () => {
    const { fraseDasPendencias } = jest.requireActual('@/lib/atendimentos-ia/travessia-do-levantamento') as typeof import('@/lib/atendimentos-ia/travessia-do-levantamento')
    it('com pendências, uma linha só, sem código nem frase do que falta', () => {
        expect(fraseDasPendencias('43-ALU', 1)).toBe('O orçamento 43-ALU tem pendências: elas estão em Conectividade › Atualizações.')
    })
    it('sem pendência, nada', () => {
        expect(fraseDasPendencias('43-ALU', 0)).toBeNull()
    })
})
