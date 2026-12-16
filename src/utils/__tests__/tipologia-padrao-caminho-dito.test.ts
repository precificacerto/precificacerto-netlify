/**
 * @jest-environment node
 */
/**
 * O CAMINHO DITO (dono do produto, 15/12/2026) — o caso Anderson Mateus Fuhr (De Paula, 15/12/2026 20:18 UTC): "Segue dados clientes no cabeçalho, em
 * aluminio belissima 65 preto, alguns itens em cerejeira", com a ficha na foto. Nos itens 3, 4 e 8 (fixos) o código perguntou entre os fixos do VEZA
 * inteiro — "Fixo 01 módulo na horizontal" cinco vezes —, porque a linha do ARQUIVO do motor é a mesma para todos ("VEZA | FIXO"). O organograma
 * (20261216000200) sabe: o fixo da Belíssima é um só, o FIXO L-25. Candidatas: as tipologias REAIS do motor VEZA v2 (o payload da migração), com o
 * caminho que o organograma de produção dá a cada uma.
 */
jest.mock('@/supabase/admin', () => ({ supabaseAdmin: { from: () => ({}) } }))
import { daSerieDita, doCaminhoDito, fraseDoPadraoQueFalta, linhaDoCaminho, padraoDaEsquadria, type DecisaoDoPadrao } from '@/lib/atendimentos-ia/tipologia-padrao'
import { trechosDoAcumulado } from '@/lib/atendimentos-ia/tipologias-candidatas'
import { itemVazio } from '@/lib/atendimentos-ia/levantamento-em-montagem'
import { lerPayloadDaMigracao } from './fixtures/motor-veza/payload-da-migracao'

/** O caminho de produção (orcamentista_fornecedor_tipologia, 15/12/2026) dos códigos do payload, pela mesma regra confirmada pelo dono do produto. */
function caminhoDeProducao(codigo: string): string {
    const fixos: Record<string, string> = {
        'FIXO L-25 (25-001)': 'LINHA 25 (BELÍSSIMA) › FIXO', 'FIXO L-30 (30-003) A': 'LINHA 30 › FIXO', 'FIXO L-30 (30-052) A': 'LINHA 30 › FIXO',
        'FIXO L-30(30-052/VZ)': 'LINHA 30 › FIXO', 'FIXO L-30 (30-082) A': 'LINHA 30 › 100', 'FIXO ROMANA (LG-083)': 'LINHA 32 (ROMANA) › FIXO',
        'FIXO MINIMALISTA': 'INDEPENDENTES › A DEFINIR',
    }
    if (fixos[codigo]) return fixos[codigo]
    const bl = /^BL(40|65|80)-/.exec(codigo)
    if (bl) return `LINHA 25 (BELÍSSIMA) › ${bl[1]}`
    const ro = /^RO(60|80|125)-/.exec(codigo)
    if (ro) return `LINHA 32 (ROMANA) › ${ro[1]}`
    if (/^L-?30-|^L30-/.test(codigo)) return 'LINHA 30 › 100'
    if (/^L42-/.test(codigo)) return 'LINHA 42 › 100'
    return 'INDEPENDENTES › A DEFINIR'
}
const p = lerPayloadDaMigracao('v2')
const doMotor = (comCaminho: boolean) => p.detalhes.map((d) => ({
    tipologia: d.tipologia as string, descricao: d.descricao as string, tipo: d.tipo as string | null, familia: 'ALUMINIO', rotulo: 'Alumínio', fornecedor: 'VEZA', linha: d.linha as string | null,
    larg_min_mm: d.larg_min_mm ?? null, larg_max_mm: d.larg_max_mm ?? null, alt_min_mm: d.alt_min_mm ?? null, alt_max_mm: d.alt_max_mm ?? null,
    ...(comCaminho ? { caminho: caminhoDeProducao(d.tipologia as string) } : {}),
}))
const candidatos = doMotor(true)
const tipos = [...new Set(candidatos.map((c) => c.tipo).filter((t): t is string => typeof t === 'string'))]
const PEDIDO = '[imagem] Segue dados clientes no cabeçalho, em aluminio belissima 65 preto, alguns itens em cerejeira'
const item = (l: number, a: number) => ({ ...itemVazio(3), largura_mm: l, altura_mm: a })
const decide = (textoDoItem: string, l: number, a: number, pedido: string[] = [PEDIDO], cands = candidatos) =>
    padraoDaEsquadria(item(l, a), null, trechosDoAcumulado([textoDoItem], tipos), cands, undefined, '', pedido)
const tipologiaDe = (d: DecisaoDoPadrao) => ('tipologia' in d ? d.tipologia : null)

describe('o caso Anderson: "alumínio Belíssima 65" no pedido decide o fixo da Belíssima', () => {
    it('o fixo 1000 x 500 sai FIXO L-25 (25-001), sem pergunta', () => {
        expect(tipologiaDe(decide('fixo 1000x500', 1000, 500).decisao)).toBe('FIXO L-25 (25-001)')
    })
    it('sem a Belíssima no pedido: a pergunta continua, mas cada fixo de descrição repetida diz a LINHA', () => {
        const r = decide('fixo 1000x500', 1000, 500, ['preto, alguns itens em cerejeira'])
        expect('motivo' in r.decisao && r.decisao.motivo).toBe('SEM_NATURAL')
        const frase = fraseDoPadraoQueFalta(r.decisao) as string
        expect(frase).toContain('“Fixo 01 módulo na horizontal — LINHA 25 (BELÍSSIMA)”')
        expect(frase).toContain('“Fixo 01 módulo na horizontal — LINHA 30”')
        expect(frase).toContain('“Fixo 01 módulo na horizontal — LINHA 32 (ROMANA)”')
        // a opção de descrição única fica como era
        expect(frase).not.toMatch(/03 na vertical — /)
    })
    it('sem caminho nas candidatas (organograma não lido): a decisão e a pergunta de antes', () => {
        const r = decide('fixo 1000x500', 1000, 500, [PEDIDO], doMotor(false))
        expect('motivo' in r.decisao && r.decisao.motivo).toBe('SEM_NATURAL')
        expect(fraseDoPadraoQueFalta(r.decisao)).not.toContain(' — LINHA')
    })
})

describe('a série dita escolhe dentro da linha; o item vale antes do pedido', () => {
    it('"Belíssima 65" no pedido: a janela de 2 folhas fica só entre as da Belíssima 65 (com "40", as da 40); sem o pedido, era a falta da linha padrão', () => {
        // sem tipo dito, a janela é de correr (20/11/2026), e sem persiana dita não é a INTEGRADA (a com persiana, 16/12/2026): a comum DA SÉRIE dita
        expect(tipologiaDe(decide('janela 2 folhas 1500x1200', 1500, 1200).decisao)).toBe('BL65-JC200')
        expect(tipologiaDe(decide('janela 2 folhas 1500x1200', 1500, 1200, ['em aluminio belissima 40 preto']).decisao)).toBe('BL40-JC200')
        // com a persiana dita, a integrada da série — e a LARGURA escolhe entre a simples e a dupla (dono do produto, 16/12/2026: "a largura precisa
        // de 1 ou 2 panos?"): 1500 cabe na simples (até 1600), que é a menor que comporta; 1800 só cabe na dupla (até 2200)
        expect(tipologiaDe(decide('janela 2 folhas com persiana 1500x1200', 1500, 1200).decisao)).toBe('BL65-JCI200')
        expect(tipologiaDe(decide('janela 2 folhas com persiana 1800x1200', 1800, 1200).decisao)).toBe('BL65-JCI201')
        // sem a linha no pedido: as três linhas, e a falta da linha padrão da empresa (o de antes)
        expect(decide('janela 2 folhas 1500x1200', 1500, 1200, ['preto']).decisao).toMatchObject({ motivo: 'LINHA' })
    })
    it('o item que diz "linha 30" vale sobre a Belíssima do pedido: só os fixos da Linha 30 sobram', () => {
        const r = decide('fixo linha 30 1000x500', 1000, 500)
        expect('motivo' in r.decisao && r.decisao.motivo).toBe('SEM_NATURAL')
        if (!('motivo' in r.decisao) || r.decisao.motivo !== 'SEM_NATURAL') throw new Error('era SEM_NATURAL')
        expect(r.decisao.candidatas.every((c) => c.startsWith('FIXO L-30'))).toBe(true)
        expect(r.decisao.candidatas.length).toBeGreaterThan(1)
    })
})

describe('doCaminhoDito, puro', () => {
    const c = (tipologia: string, caminho?: string) => ({ tipologia, ...(caminho ? { caminho } : {}) })
    const wolf = [c('DP-02', 'LINHA 42 (EUROPA)'), c('DP-113', 'LINHA 60 (EUROPA)'), c('DP-01', 'LINHA DESIGN')]
    const codigos = (xs: ReadonlyArray<{ tipologia: string }>) => xs.map((x) => x.tipologia)
    it('o nome que se repete precisa do número: "europa" sozinho não decide; "europa 60", "linha 42" e "design" decidem', () => {
        expect(codigos(doCaminhoDito(wolf, ['pvc europa branco']))).toEqual(['DP-02', 'DP-113', 'DP-01'])
        expect(codigos(doCaminhoDito(wolf, ['pvc europa 60 branco']))).toEqual(['DP-113'])
        expect(codigos(doCaminhoDito(wolf, ['é da Linha 42']))).toEqual(['DP-02'])
        expect(codigos(doCaminhoDito(wolf, ['linha design']))).toEqual(['DP-01'])
    })
    it('duas linhas ditas no mesmo texto não decidem; o texto seguinte pode decidir', () => {
        expect(codigos(doCaminhoDito(wolf, ['linha 42 e europa 60']))).toEqual(['DP-02', 'DP-113', 'DP-01'])
        expect(codigos(doCaminhoDito(wolf, ['linha 42 e europa 60', 'europa 60']))).toEqual(['DP-113'])
    })
    it('a linha dita que não tem candidata não zera a lista; INDEPENDENTES nunca é dita; sem caminho, nada muda', () => {
        const veza = [c('A', 'LINHA 25 (BELÍSSIMA) › FIXO'), c('B', 'LINHA 30 › FIXO'), c('C', 'INDEPENDENTES › A DEFINIR')]
        expect(codigos(doCaminhoDito(veza, ['romana 60']))).toEqual(['A', 'B', 'C'])
        expect(codigos(doCaminhoDito(veza, ['independentes']))).toEqual(['A', 'B', 'C'])
        expect(codigos(doCaminhoDito([c('A'), c('B')], ['belissima']))).toEqual(['A', 'B'])
        // uma linha só entre as candidatas: dizê-la não tira a que não tem caminho
        expect(codigos(doCaminhoDito([c('A', 'LINHA 30 › FIXO'), c('B')], ['linha 30']))).toEqual(['A', 'B'])
    })
    it('a linha não filtra pela série: "belíssima 65" deixa toda a Belíssima (o fixo dela continua)', () => {
        const veza = [c('F', 'LINHA 25 (BELÍSSIMA) › FIXO'), c('J65', 'LINHA 25 (BELÍSSIMA) › 65'), c('J40', 'LINHA 25 (BELÍSSIMA) › 40'), c('L30', 'LINHA 30 › 100')]
        expect(codigos(doCaminhoDito(veza, ['belissima 65']))).toEqual(['F', 'J65', 'J40'])
    })
    it('daSerieDita: a série dita pelo número depois do nome, de "série" ou de "linha N"; sem série ou com duas, a lista como veio', () => {
        const veza = [c('J65', 'LINHA 25 (BELÍSSIMA) › 65'), c('J40', 'LINHA 25 (BELÍSSIMA) › 40'), c('F', 'LINHA 25 (BELÍSSIMA) › FIXO')]
        expect(codigos(daSerieDita(veza, ['belissima 65']))).toEqual(['J65'])
        expect(codigos(daSerieDita(veza, ['serie 40']))).toEqual(['J40'])
        expect(codigos(daSerieDita(veza, ['linha 25 65']))).toEqual(['J65'])
        expect(codigos(daSerieDita(veza, ['belissima']))).toEqual(['J65', 'J40', 'F'])
        expect(codigos(daSerieDita(veza, ['belissima 65 e belissima 40']))).toEqual(['J65', 'J40', 'F'])
        // o número solto não é série; o item (primeiro texto) vale antes do pedido
        expect(codigos(daSerieDita(veza, ['65 peças']))).toEqual(['J65', 'J40', 'F'])
        expect(codigos(daSerieDita(veza, ['serie 40', 'belissima 65']))).toEqual(['J40'])
        // uma série só entre as candidatas: nada a escolher
        expect(codigos(daSerieDita([c('J65', 'LINHA 25 (BELÍSSIMA) › 65'), c('F', 'LINHA 25 (BELÍSSIMA) › FIXO')], ['belissima 65']))).toEqual(['J65', 'F'])
    })
    it('a linha do caminho', () => {
        expect(linhaDoCaminho('LINHA 25 (BELÍSSIMA) › 40')).toBe('LINHA 25 (BELÍSSIMA)')
        expect(linhaDoCaminho('LINHA 42 (EUROPA)')).toBe('LINHA 42 (EUROPA)')
    })
})
