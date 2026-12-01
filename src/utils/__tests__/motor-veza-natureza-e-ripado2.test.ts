/**
 * @jest-environment node
 */
/**
 * PORTÃO — pedido 0095 (01/12/2026): a natureza das variáveis e o vidro padrão da família ALUMINIO, e a RIPADO 2 do motor VEZA (migrações
 * 20261201000070, 20261201000071 e 20261201000072). O payload é o das migrações da carga (a fonte do banco); a correção da 0095 é lida do SQL dela.
 * Cada asserção falha sem a migração que ela guarda.
 */
import fs from 'fs'
import path from 'path'
import { avaliarTipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { traduzirPolitica } from '@/lib/atendimentos-ia/politica-da-empresa'
import { atributosDaDescricao } from '@/lib/atendimentos-ia/tipologia-padrao'
import { formatoDoGrupo } from '@/lib/atendimentos-ia/natureza-da-variavel'
import { DIR_DAS_MIGRACOES, lerPayloadDaMigracao, tipologiaDoPayload } from './fixtures/motor-veza/payload-da-migracao'

const lerSql = (nome: string) => fs.readFileSync(path.join(DIR_DAS_MIGRACOES, nome), 'utf8')
const EER_SQL = lerSql('20261201000070_veza_ripado2_eer.sql')
const NATUREZA_SQL = lerSql('20261201000071_natureza_das_variaveis_aluminio.sql')
const VIDRO_SQL = lerSql('20261201000072_vidro_padrao_aluminio.sql')
const payload = lerPayloadDaMigracao()
const ANTIGO = 'ESPAÇOENTRERIPADO'
const norm = (s: string) => s.trim().replace(/\s*=\s*$/, '').replace(/\s+/g, ' ')

/** O SQL com os `'texto' || chr(n) || 'texto'` resolvidos: o que o banco grava. */
function resolverChr(sql: string): string {
    return sql.replace(/'((?:[^']|'')*)'(?:\s*\|\|\s*(?:chr\((\d+)\)|'((?:[^']|'')*)'))+/g, (todo) => {
        let saida = ''
        for (const m of todo.matchAll(/'((?:[^']|'')*)'|chr\((\d+)\)/g)) saida += m[2] !== undefined ? String.fromCharCode(Number(m[2])) : m[1].replace(/''/g, "'")
        return `'${saida.replace(/'/g, "''")}'`
    })
}

describe('RIPADO 2 — a variável EER (0095, item 4)', () => {
    // o que a migração 70 faz, lido do SQL dela: o nome antigo vira EER nas fórmulas das regras e dos perfis; a EER perde o padrão e a opção quebrada
    const corrigido = () => {
        expect(EER_SQL).toContain("replace(formula_qtde, v_antigo, 'EER')")
        expect(EER_SQL).toContain("replace(qtd, v_antigo, 'EER')")
        expect(EER_SQL).toMatch(/SET padrao = NULL, min_max = '5' \|\| chr\(8211\) \|\| '60', opcoes = NULL/)
        const t = tipologiaDoPayload(payload, 'RIPADO 2 /VEZA')
        return {
            ...t,
            perfis: t.perfis.map((p) => ({ ...p, qtd: p.qtd.split(ANTIGO).join('EER') })),
            variaveis: t.variaveis.map((v) => (v.variavel === 'EER' ? { ...v, padrao: null, opcoes: null } : v)),
        }
    }

    it('o nome antigo é o que o payload da carga tem (4 regras e 4 perfis, como a guarda da migração confere)', () => {
        const regras = payload.regras.filter((r) => String(r.formula_qtde ?? '').includes(ANTIGO))
        const perfis = payload.perfis.filter((p) => String(p.qtd ?? '').includes(ANTIGO))
        expect({ regras: regras.length, perfis: perfis.length }).toEqual({ regras: 4, perfis: 4 })
        expect(regras.every((r) => ['RP-043', 'RP-044'].includes(r.codigo))).toBe(true)
        expect(EER_SQL).toContain('n_r = 4 AND n_p = 4')
        const eer = payload.variaveis_da_tipologia.find((v) => v.tipologia === 'RIPADO 2 /VEZA' && v.variavel === 'EER')
        expect(eer).toEqual(expect.objectContaining({ padrao: '1', opcoes: '1 = 50.00 NÃO [1]' }))
        expect(resolverChr(EER_SQL)).toContain("'1 = 50.00 NÃO [1]'")
    })

    it('com a medida informada, a RIPADO 2 calcula: ripas = TRUNC((L+62)/(43+EER)) — e cada valor da lista vista dá a conta', () => {
        for (const eer of [5, 10, 15, 20, 25, 30, 50, 60]) {
            const r = avaliarTipologia({ tipologia: corrigido(), L_mm: 1000, H_mm: 2000, escolhas: { EER: eer }, espessura_vidro_mm: 8 })
            expect(r).toHaveProperty('pecas')
            if (!('pecas' in r)) continue
            const horizontais = r.pecas.filter((p) => p.codigo.startsWith('RP-043') || p.codigo.startsWith('RP-044'))
            expect(horizontais.length).toBeGreaterThan(0)
            expect(horizontais.some((p) => p.quantidade === Math.trunc((1000 + 62) / (43 + eer)) || p.quantidade === Math.trunc((2000 + 22) / (42 + eer)))).toBe(true)
        }
    })

    it('sem a medida a dúvida bloqueia: a recusa NOMEIA a EER (não há padrão), e o nome antigo deixou de existir', () => {
        const r = avaliarTipologia({ tipologia: corrigido(), L_mm: 1000, H_mm: 2000, espessura_vidro_mm: 8 })
        expect('pecas' in r).toBe(false)
        if ('pecas' in r) return
        expect([...new Set(r.recusas.map((x) => `${x.motivo}:${x.variavel}`))]).toEqual(['VARIAVEL_SEM_VALOR:EER'])
        expect(JSON.stringify(corrigido())).not.toContain(ANTIGO)
    })

    it('a migração só faz UPDATE do motor VEZA: nenhuma linha entra ou sai', () => {
        const sem = EER_SQL.replace(/--[^\n]*/g, '')
        expect(sem).not.toMatch(/\b(INSERT|DELETE|DROP|TRUNCATE)\b/i)
        expect(sem.match(/\bUPDATE\b/g)).toHaveLength(3)
    })
})

describe('natureza das variáveis do ALUMINIO (0095, itens 1 e 2)', () => {
    type Linha = { variavel: string; natureza: string; opcao: string | null; descricao: string }
    const linhas = (): Linha[] => {
        const sql = resolverChr(NATUREZA_SQL)
        const corpo = sql.slice(sql.indexOf('SELECT * FROM (VALUES'), sql.indexOf(') AS t(variavel'))
        return [...corpo.matchAll(/\('([A-Z0-9]+)', '(POLITICA|ITEM|CALCULO)', (NULL|'(?:[^']|'')*'), '((?:[^']|'')*)'\)/g)].map((m) => ({
            variavel: m[1], natureza: m[2], opcao: m[3] === 'NULL' ? null : m[3].slice(1, -1).replace(/''/g, "'"), descricao: m[4].replace(/''/g, "'"),
        }))
    }

    it('entram 36 linhas (11 POLITICA, 21 ITEM, 4 CALCULO), cada sigla uma vez, e a forma é a da tabela', () => {
        const ls = linhas()
        expect(ls).toHaveLength(36)
        expect(new Set(ls.map((l) => l.variavel)).size).toBe(36)
        const por = (n: string) => ls.filter((l) => l.natureza === n).length
        expect([por('POLITICA'), por('ITEM'), por('CALCULO')]).toEqual([11, 21, 4])
        for (const l of ls) {
            expect(l.variavel).toMatch(/^[A-Z][A-Z0-9_]{0,39}$/)
            // CHECK orcamentista_natureza_opcao_so_na_politica: opção se e somente se POLITICA; e a forma da opção
            expect(l.opcao !== null).toBe(l.natureza === 'POLITICA')
            if (l.opcao !== null) { expect(l.opcao).toBe(l.opcao.trim()); expect(l.opcao.length).toBeLessThanOrEqual(120) }
        }
    })

    it('cada linha liga à sigla pela DESCRIÇÃO: a descrição do WVetro é a da variável no motor, e a sigla não é repartida com outra descrição', () => {
        const porSigla = new Map<string, Set<string>>()
        for (const v of payload.variaveis_da_tipologia) porSigla.set(v.variavel, new Set([...(porSigla.get(v.variavel) ?? []), norm(String(v.descricao))]))
        for (const l of linhas()) expect({ sigla: l.variavel, descricoes: [...(porSigla.get(l.variavel) ?? [])] }).toEqual({ sigla: l.variavel, descricoes: [norm(l.descricao)] })
    })

    it('ficam de fora as cores (a), a POLITICA sem padrão (b) e as siglas repartidas: nenhuma delas é gravada', () => {
        const siglas = new Set(linhas().map((l) => l.variavel))
        const sigla = (d: string) => payload.variaveis_da_tipologia.filter((v) => norm(String(v.descricao)) === d).map((v) => v.variavel)
        for (const d of ['MARCO', 'TIPO DE MARCO', 'MÃO DE AMIGO', 'MÃO DE AMIGO INTERNA COM REFORÇO LG-021', 'COR DO RIPADO LB-075 EXTERNO VERTICAL',
            'COR DO LAMBRI EXTERNO JB-008 HORIZONTAL', 'ROLDANA', 'REVESTIMENTO', 'ALTURA DO PEITORIL', 'ACABAMENTO DA PORTA', 'CANTONEIRA CONTORNO', 'FECHO CONCHA OU CREMONA', 'TIPO DE CAIXA']) {
            const s = sigla(d)
            expect({ d, achou: s.length > 0 }).toEqual({ d, achou: true })
            for (const x of s) expect({ d, x, gravada: siglas.has(x) }).toEqual({ d, x, gravada: false })
        }
    })

    it('as medidas "— (informar)" e a EER são ITEM sem padrão (2c)', () => {
        const por = new Map(linhas().map((l) => [l.variavel, l]))
        for (const s of ['AMAF', 'AFJ', 'ABF', 'AT', 'LP', 'EER']) expect({ s, natureza: por.get(s)?.natureza, opcao: por.get(s)?.opcao }).toEqual({ s, natureza: 'ITEM', opcao: null })
    })

    it('nenhuma POLITICA gravada recusa o orçamento em tipologia alguma: a opção casa uma só, ou a tipologia não a oferece e vale o padrão dela', () => {
        const politicas = linhas().filter((l) => l.natureza === 'POLITICA')
        const recusas: string[] = []
        for (const l of politicas) {
            for (const v of payload.variaveis_da_tipologia.filter((x) => x.variavel === l.variavel)) {
                const r = traduzirPolitica(String(v.tipologia), { variavel: v.variavel, opcoes: v.opcoes ?? null, padrao: v.padrao ?? null },
                    { porVariavel: { [l.variavel]: { natureza: 'POLITICA', opcao: l.opcao } } })
                if (r !== null && 'recusa' in r) recusas.push(`${v.tipologia}/${l.variavel}`)
            }
        }
        expect(recusas).toEqual([])
    })

    it('só INSERT, no ALUMINIO da De Paula; o PVC não é tocado', () => {
        const sem = NATUREZA_SQL.replace(/--[^\n]*/g, '')
        expect(sem).not.toMatch(/\b(UPDATE|DELETE|DROP|TRUNCATE)\b/i)
        expect(sem).toContain("VALUES (v_tenant, 'ALUMINIO', NULL, NULL, r.variavel, r.natureza, r.opcao)")
        expect(sem).not.toMatch(/'PVC'\s*,\s*NULL/)
    })
})

describe('vidro padrão por formato do ALUMINIO (0095, item 3)', () => {
    it('os 11 formatos da migração são exatamente os que as tipologias com vidro produzem (o leitor do padrão casa o par abertura + tipo)', () => {
        const dosMotor = new Set(payload.detalhes.filter((d) => Number(d.n_vidros) > 0).map((d) => {
            const a = atributosDaDescricao({ descricao: d.descricao, tipo: d.tipo, linha: d.linha })
            return formatoDoGrupo(a.tipo === null ? null : { abertura: a.abertura, tipo: a.tipo })
        }))
        const formatos = [...VIDRO_SQL.matchAll(/^\s*\('([a-z -]+)',\s+'([A-Z0-9 -]+)'\)/gm)].map((m) => ({ formato: m[1], vidro: m[2] }))
        const semVidro = new Set(payload.detalhes.filter((d) => Number(d.n_vidros) === 0).map((d) => d.tipologia))
        const dosComVidro = [...dosMotor].filter((f): f is string => f !== null).sort()
        // as tipologias sem vidro (revestimento, acople) também têm formato na lista, sem dano: o leitor as ignora (0074). O que não pode faltar é formato de tipologia COM vidro.
        expect(formatos.map((f) => f.formato).sort()).toEqual(expect.arrayContaining(dosComVidro))
        expect(formatos).toHaveLength(11)
        expect(semVidro.size).toBeGreaterThan(0)
    })

    it('as decisões do PO: maxim-ar MINI-BOREAL 4 mm comum; fixo e pivotante INCOLOR 8 mm temperado; os demais INCOLOR 6 mm temperado', () => {
        const formatos = new Map([...VIDRO_SQL.matchAll(/^\s*\('([a-z -]+)',\s+'([A-Z0-9 -]+)'\)/gm)].map((m) => [m[1], m[2]]))
        expect(formatos.get('maxim-ar')).toBe('MINI-BOREAL 04MM - COMUM')
        expect(formatos.get('fixo')).toBe('INCOLOR 08MM - TEMPERADO')
        expect(formatos.get('porta pivotante')).toBe('INCOLOR 08MM - TEMPERADO')
        for (const [f, v] of formatos) if (!['maxim-ar', 'fixo', 'porta pivotante'].includes(f)) expect({ f, v }).toEqual({ f, v: 'INCOLOR 06MM - TEMPERADO' })
    })

    it('a referência vem da tabela da Lajeadense na aplicação, nunca de um código escrito à mão; referência ausente deixa o formato sem padrão e no log', () => {
        expect(VIDRO_SQL).toContain("f.nome ILIKE 'lajeadense%'")
        expect(VIDRO_SQL).toContain('i.codigo_wvetro')
        expect(VIDRO_SQL).toContain("'razao'")
        expect(VIDRO_SQL).toContain("'vidro-aluminio-0095'")
        expect(VIDRO_SQL).toContain("VALUES (v_tenant, 'ALUMINIO', NULL, r.formato, 'VIDRO', 'POLITICA', v_ref)")
        expect(VIDRO_SQL.replace(/--[^\n]*/g, '')).not.toMatch(/\b(UPDATE|DELETE|DROP|TRUNCATE)\b/i)
    })
})
