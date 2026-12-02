/**
 * @jest-environment node
 */
/**
 * 0101 (02/12/2026) — as faltas do orçamento 36-ALU que eram de BUSCA, não de preço: a referência do motor nas linhas da NF (20261202000130), a cor do
 * acessório pela cor do perfil, o sólido natural (CL-006/CL-011) sempre em NATURAL. As tabelas vêm DAS MIGRAÇÕES (a mesma fonte do banco).
 */
import fs from 'fs'
import path from 'path'
import { corDoAcessorioDoAluminio, resolverAcessorioDoAluminio, resolverPelaReferencia, type ItemResolvivel } from '@/lib/atendimentos-ia/resolucao-de-referencia'
import { DIR_DAS_MIGRACOES } from './fixtures/motor-veza/payload-da-migracao'

type Item = ItemResolvivel & { custo: number }
const lerLotes = (re: RegExp): Array<Record<string, any>> => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const out: Array<Record<string, any>> = [] // eslint-disable-line @typescript-eslint/no-explicit-any
    for (const f of fs.readdirSync(DIR_DAS_MIGRACOES).filter((x) => re.test(x)).sort()) {
        const sql = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, f), 'utf8')
        out.push(...JSON.parse(sql.slice(sql.indexOf('$veza$') + 6, sql.indexOf('$veza$::jsonb'))))
    }
    return out
}
const sqlRef = fs.readFileSync(path.join(DIR_DAS_MIGRACOES, '20261202000130_veza_referencia_do_motor_nas_tabelas_nf.sql'), 'utf8')
const refPorCodigo = new Map([...sqlRef.matchAll(/\('[0-9a-f-]{36}'::uuid, '([^']+)', '([^']+)'\)/g)].map((m) => [m[1], m[2]]))
const nf = (arq: RegExp): Item[] => lerLotes(arq).map((i) => ({ codigo: i.codigo, descricao: i.descricao, cor: i.cor ?? null, referencia_perfil: refPorCodigo.get(i.codigo) ?? i.referencia_perfil ?? null, custo: i.custo, categoria: 'ACESSORIOS_VEDACAO' }))
const acessorios = nf(/_veza_aluminio_acessorios_vedacao\.sql$/)
const ferragens = nf(/_veza_aluminio_ferragens\.sql$/)
const todos = [...acessorios, ...ferragens]
const achar = (codigo: string, cor: string | null) => resolverAcessorioDoAluminio({ codigoDoMotor: `${codigo}/VEZA`, descricaoDoMotor: null, corPedida: cor }, todos)

describe('0101 — a referência do motor nas linhas da NF', () => {
    it('só UPDATE de preenchimento, com guarda e verificação; as 64 linhas da NF; nenhuma com "/" nem espaço nas pontas', () => {
        expect(sqlRef).toMatch(/\$guarda\$/); expect(sqlRef).toMatch(/\$verifica\$/)
        expect([...sqlRef.replace(/--.*$/gm, '').matchAll(/\b(UPDATE|DELETE|DROP|TRUNCATE|INSERT)\b/g)].map((m) => m[1])).toEqual(['UPDATE'])
        expect(sqlRef).toMatch(/referencia_perfil IS NULL;/)
        expect(refPorCodigo.size).toBe(64)
        for (const r of refPorCodigo.values()) { expect(r).not.toContain('/'); expect(r).toBe(r.trim()) }
    })
    it('toda linha da NF tem referência; as variantes de cor seguem a regra do código VEZA (NYL042B → NYL-042, CON13287P → CON-13287)', () => {
        expect(todos.filter((i) => i.referencia_perfil == null)).toEqual([])
        expect(refPorCodigo.get('NYL042B')).toBe('NYL-042'); expect(refPorCodigo.get('NYL0420000')).toBe('NYL-042')
        expect(refPorCodigo.get('CON13287P')).toBe('CON-13287'); expect(refPorCodigo.get('CRE001B')).toBe('CRE-001')
        expect(refPorCodigo.get('NYL3320000')).toBe('NYL-332'); expect(refPorCodigo.get('ROL295P')).toBe('ROL-295')
    })
    it('(referência, cor) não repete dentro de cada tabela (o índice único do banco)', () => {
        for (const t of [acessorios, ferragens]) { const ks = t.map((i) => `${i.referencia_perfil}|${i.cor}`); expect(new Set(ks).size).toBe(ks.length) }
    })
})

describe('0101 — o acessório do ALUMINIO pela cor do perfil', () => {
    it('o mapa: PINTURA PRETO FOSCO e PRETO → PRETO; BRANCO → BRANCO; o resto, nenhuma', () => {
        expect(corDoAcessorioDoAluminio('PINTURA PRETO FOSCO')).toBe('PRETO'); expect(corDoAcessorioDoAluminio('Preto')).toBe('PRETO')
        expect(corDoAcessorioDoAluminio('BRANCO')).toBe('BRANCO'); expect(corDoAcessorioDoAluminio('NATURAL')).toBeNull(); expect(corDoAcessorioDoAluminio(null)).toBeNull()
    })
    it('as com preço do 36-ALU são achadas em PINTURA PRETO FOSCO, em BRANCO e em NATURAL (cor única vale para qualquer cor)', () => {
        for (const r of ['NYL-190', 'CAL-929', 'CON-381', 'CRE-2560-600', 'CRE-17021-PT60', 'MAC-700', 'MAC-900', 'ROL-413', 'GUA-007', 'NYL-395', 'NYL-398', 'NYL-400', 'CAL-14498', 'BRA-705']) {
            for (const cor of ['PINTURA PRETO FOSCO', 'BRANCO', 'NATURAL']) {
                const x = achar(r, cor)
                // as que existem só com cor (BRA-705 PRETO, NYL-400 PRETO...) nas cores sem variante dizem qual cor faltou; as de cor única são achadas
                if (x !== null && 'item' in x) expect(x.item.referencia_perfil).toBe(r)
                else if (x !== null) expect((x as { frase: string }).frase).toMatch(/não existe na cor/)
            }
        }
        for (const r of ['NYL-190', 'CAL-929', 'CON-381', 'CRE-2560-600', 'CRE-17021-PT60', 'ROL-413', 'GUA-007', 'NYL-395', 'NYL-398', 'CAL-14498']) {
            const x = achar(r, 'NATURAL')
            expect(x !== null && 'item' in x ? x.item.referencia_perfil : x).toBe(r)
        }
    })
    it('item com cor: PINTURA PRETO FOSCO → o PRETO; BRANCO → o BRANCO; NATURAL → a falta diz a cor que faltou (nunca o preto no lugar)', () => {
        const preto = achar('NYL-042', 'PINTURA PRETO FOSCO'); const branco = achar('NYL-042', 'BRANCO')
        expect(preto !== null && 'item' in preto ? preto.item.codigo : preto).toBe('NYL0420000')
        expect(branco !== null && 'item' in branco ? branco.item.codigo : branco).toBe('NYL042B')
        const natural = achar('NYL-042', 'NATURAL')
        expect(natural !== null && 'item' in natural).toBe(false)
        expect(natural !== null && !('item' in natural) ? natural.frase : '').toMatch(/não existe na cor NATURAL \(essa cor de perfil não tem acessório próprio\)/)
    })
    it('a variante-base sem cor da mesma referência vale onde não há a cor (NYL-332: sem cor + BRANCO)', () => {
        const preto = achar('NYL-332', 'PINTURA PRETO FOSCO'); const branco = achar('NYL-332', 'BRANCO')
        expect(preto !== null && 'item' in preto ? preto.item.codigo : preto).toBe('NYL3320000')
        expect(branco !== null && 'item' in branco ? branco.item.codigo : branco).toBe('NYL332B')
    })
    it('sem preço de verdade continua falta: a referência que não está em nenhuma linha não é achada (a escada diz NAO_ACHADA)', () => {
        for (const r of ['ARR556', 'FIT-401', 'FIT-410', 'FIT-424', 'FIT-515', 'PAR4216', 'PAR4832', 'DOB-751', 'FRA-323', 'FEC-170', 'BRA-202']) expect(achar(r, 'BRANCO')).toBeNull()
    })
})

describe('0101 — CL-006 e CL-011 (sólido natural) entram sempre em NATURAL', () => {
    const perfil = [
        { codigo: 'CL-006 NATURAL', referencia_perfil: 'CL-006', cor: 'NATURAL', descricao: 'CANTONEIRA', categoria: 'PERFIL' },
        { codigo: 'CL-011 NATURAL', referencia_perfil: 'CL-011', cor: 'NATURAL', descricao: 'CUNHA', categoria: 'PERFIL' },
        { codigo: 'CL-008 NATURAL', referencia_perfil: 'CL-008', cor: 'NATURAL', descricao: 'X', categoria: 'PERFIL' },
        { codigo: 'CL-008 BRANCO', referencia_perfil: 'CL-008', cor: 'BRANCO', descricao: 'X', categoria: 'PERFIL' },
    ]
    it('em qualquer cor de esquadria, o item NATURAL; a outra referência, só na cor dela', () => {
        for (const cor of ['BRANCO', 'PINTURA PRETO FOSCO', 'PINTURA MADEIRA CEREJEIRA REAL', null]) {
            for (const [ref, achado] of [['CL-006', 'CL-006 NATURAL'], ['CL-011', 'CL-011 NATURAL']] as const) {
                const r = resolverPelaReferencia({ codigoDoMotor: `${ref}/VEZA`, descricaoDoMotor: null, corPedida: cor }, perfil)
                expect(r !== null && 'item' in r ? r.item.codigo : r).toBe(achado)
            }
        }
        const r = resolverPelaReferencia({ codigoDoMotor: 'CL-008/VEZA', descricaoDoMotor: null, corPedida: 'PINTURA PRETO FOSCO' }, perfil)
        expect(r !== null && 'item' in r).toBe(false)
    })
    it('a barra das duas é de 3 m na tabela', () => {
        const itens = lerLotes(/_veza_aluminio_perfil_lote_\d\.sql$/).filter((i) => ['CL-006', 'CL-011'].includes(i.referencia_perfil))
        expect(itens.length).toBeGreaterThan(0)
        for (const i of itens) expect(i.medida_barra_m).toBe(3)
        expect(new Set(itens.filter((i) => i.cor === 'NATURAL').map((i) => i.referencia_perfil))).toEqual(new Set(['CL-006', 'CL-011']))
    })
})

// ── o 36-ALU ("davi dutra"): RO60-JC200 1500x1200, L30-PG100ST 900x2100, MAXL-30-001 600x400, todas em PINTURA PRETO FOSCO ─────────────────────────────
import { avaliarTipologia } from '@/lib/atendimentos-ia/avaliador-de-formulas'
import { lerPayloadDaMigracao, tipologiaDoPayload } from './fixtures/motor-veza/payload-da-migracao'

describe('0101 — o orçamento 36-ALU: só sobram as faltas de PREÇO', () => {
    const p = lerPayloadDaMigracao('v2')
    const COR = 'PINTURA PRETO FOSCO'
    const ITENS = [{ t: 'RO60-JC200', L: 1500, H: 1200 }, { t: 'L30-PG100ST', L: 900, H: 2100 }, { t: 'MAXL-30-001', L: 600, H: 400 }]
    const perfis = lerLotes(/_veza_aluminio_perfil_lote_\d\.sql$/).map((i) => ({ codigo: i.codigo, descricao: i.descricao, cor: i.cor, referencia_perfil: i.referencia_perfil, categoria: 'PERFIL' }))
    const instalacao = lerLotes(/_veza_aluminio_instalacao\.sql$/).map((i) => ({ codigo: i.codigo, descricao: i.descricao, cor: i.cor, referencia_perfil: i.referencia_perfil, categoria: 'INSTALACAO' }))
    const pecas1m = lerLotes(/_veza_aluminio_acessorios_vedacao\.sql$/).filter((i) => i.cor !== undefined && !refPorCodigo.has(i.codigo)).map((i) => ({ codigo: i.codigo, descricao: i.descricao, cor: i.cor, referencia_perfil: i.referencia_perfil, categoria: 'ACESSORIOS_VEDACAO' }))
    const insumosDaTabela = [...todos, ...pecas1m, ...instalacao.map((x) => ({ ...x, custo: 0 }))]
    const calculos = ITENS.map((it) => {
        const r = avaliarTipologia({ tipologia: tipologiaDoPayload(p, it.t), L_mm: it.L, H_mm: it.H, espessura_vidro_mm: 6, escolhas: {} })
        return { it, r }
    })

    it('as três esquadrias calculam (ou a recusa é de variável sem padrão, que a conversa pergunta)', () => {
        for (const { r } of calculos) expect('pecas' in r || 'recusas' in r).toBe(true)
    })
    it('perfis: toda peça de perfil é achada na tabela em PINTURA PRETO FOSCO', () => {
        for (const { r } of calculos) {
            if (!('pecas' in r)) continue
            for (const peca of r.pecas) {
                const x = resolverPelaReferencia({ codigoDoMotor: peca.codigo, descricaoDoMotor: peca.descricao ?? null, corPedida: COR }, [...perfis, ...instalacao])
                expect(x !== null && 'item' in x ? 'achada' : `${peca.codigo}: ${x === null ? 'sem referência na tabela' : (x as { frase: string }).frase}`).toBe('achada')
            }
        }
    })
    it('insumos: o que sobra sem item é só o que não tem preço na VEZA (a lista do PO)', () => {
        const SEM_PRECO = new Set(['ARR556', 'FIT-401', 'FIT-410', 'FIT-424', 'FIT-515', 'PAR4216', 'PAR4832', 'PARFIAPP04216N', 'PARFIPPP04832N', 'PARFIPPP04850N', 'DOB-751', 'FRA-323', 'FEC-170', 'BRA-202'])
        const faltam = new Set<string>()
        let achados = 0
        for (const { r } of calculos) {
            if (!('insumos' in r)) continue
            for (const i of r.insumos) {
                const x = resolverAcessorioDoAluminio({ codigoDoMotor: i.codigo, descricaoDoMotor: i.descricao ?? null, corPedida: COR }, insumosDaTabela)
                if (x !== null && 'item' in x) achados++
                else faltam.add(i.codigo.replace('/VEZA', ''))
            }
        }
        expect(achados).toBeGreaterThan(10)
        expect([...faltam].sort()).toEqual([...SEM_PRECO].sort())
    })
})
