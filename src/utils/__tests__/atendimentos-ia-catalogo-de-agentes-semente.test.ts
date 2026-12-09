/**
 * @jest-environment node
 *
 * PORTÃO — a SEMENTE do catálogo de agentes (0135, 04/12/2026, migração 20261204001300): o texto que a migração grava é o texto que o código tinha, byte a byte.
 * É a "paridade da semente": a fixture dos testes (`fixtures/agentes-do-catalogo.ts`) e o SQL contam a mesma coisa; se um mudar sem o outro, este portão fica vermelho.
 * Cada asserção falha sem a correção: tirar uma seção do SQL, ou mudar uma letra do texto, derruba a linha que a contém.
 *
 * 0140 (05/12/2026, migração 20261205000300): o BASE e o LEVANTAMENTO (ANTES) foram reorganizados por passo do atendimento. A fixture é o texto de
 * DEPOIS dela; os blocos das duas migrações contam juntos, e as linhas da semente que a 0140 trocou estão nomeadas em `TROCADAS_NA_0140`.
 */
import { createHash } from 'crypto'
import { readFileSync } from 'fs'
import { join } from 'path'
import { LEITURA_DO_CROQUI_300, LEITURA_DO_CROQUI_750, TEXTOS_DOS_AGENTES } from '@/utils/__tests__/fixtures/agentes-do-catalogo'

const ler = (f: string) => readFileSync(join(__dirname, '../../../supabase/migrations', f), 'utf8').replace(/\r\n/g, '\n')
const SQL = ler('20261204001300_catalogo_de_agentes.sql')
const SQL_POR_PASSO = ler('20261205000300_textos_do_agente_por_passo.sql')
const SQL_CROQUI = ler('20261208000300_agente_leitura_de_croqui.sql')
const SQL_PLANTA = ler('20261208000750_leitura_de_planta_baixa.sql')
const SQL_QUESTIONAMENTO = ler('20261209000200_questionamento_da_planta_e_do_relatorio.sql')
const blocosDe = (sql: string) => [...sql.matchAll(/\$t\$([\s\S]*?)\$t\$/g)].map((m) => m[1])
const BLOCOS = blocosDe(SQL)
const BLOCOS_POR_PASSO = blocosDe(SQL_POR_PASSO)
/** As linhas da semente que a 0140 trocou de propósito: a regra 9 (contradizia a 5), "Regras:" e os três títulos que viraram título de passo ou saíram. */
export const TROCADAS_NA_0140 = [
    '9. O vendedor nunca lê o número interno do orçamento ("orçamento 13-PVC"), e o resumo não traz quantidade de itens nem cor.',
    'Regras:', 'IDENTIFICAÇÃO — REGRAS INVIOLÁVEIS', 'O QUE JÁ ESTÁ DEFINIDO', 'O QUE VOCÊ NUNCA FAZ',
]

describe('a semente do catálogo de agentes é o texto do código', () => {
    it('a migração tem os 19 textos de seção + as 4 instruções da família entre $t$…$t$', () => {
        // 19 seções semeadas dos quatro agentes + as 4 instruções (as 4 etapas 1 da De Paula, copiadas por SELECT, não entram como bloco): o piso protege contra seção perdida
        expect(BLOCOS.length).toBeGreaterThanOrEqual(19)
    })

    it.each(Object.entries(TEXTOS_DOS_AGENTES))('o texto "%s" da fixture: toda linha dele está num bloco da semente, e nenhum bloco é só ruído', (_campo, texto) => {
        const doSql = [...BLOCOS, ...BLOCOS_POR_PASSO, ...blocosDe(SQL_CROQUI), ...blocosDe(SQL_PLANTA), ...blocosDe(SQL_QUESTIONAMENTO)].join('\n')
        const faltam = texto.split('\n').filter((l) => l.trim() !== '').filter((l) => !doSql.includes(l))
        expect(faltam).toEqual([])
    })

    it('o inverso: toda linha de bloco da semente que é de agente existe em algum texto da fixture (nada semeado a mais)', () => {
        const juntos = Object.values(TEXTOS_DOS_AGENTES).join('\n')
        // os blocos de instrução da família (levantamento da empresa) não são texto de agente: ficam fora desta conta
        // o TEXTO de cada seção é o bloco que vem depois de em_branco_antes (true/false) e fecha a linha do INSERT; os outros blocos são agente, slot, tipo e título
        const blocosDeAgente = [...SQL.matchAll(/, (?:true|false), \$t\$([\s\S]*?)\$t\$\)/g)].map((m) => m[1])
        expect(blocosDeAgente.length).toBeGreaterThanOrEqual(19)
        // por LINHA INTEIRA (0140): um título curto como "Regras:" está DENTRO de outras linhas, e a busca por trecho o dava por presente
        const linhas = new Set(juntos.split('\n'))
        const sobras = blocosDeAgente.flatMap((b) => b.split('\n')).filter((l) => l.trim() !== '').filter((l) => !linhas.has(l))
        // as linhas trocadas na 0140 sobram da semente, e só elas
        expect(sobras.sort()).toEqual([...TROCADAS_NA_0140].sort())
    })

    it('0140: toda linha dos blocos da migração por passo está na fixture (nada gravado que o teste não conheça)', () => {
        const juntos = Object.values(TEXTOS_DOS_AGENTES).join('\n')
        const linhas = new Set(juntos.split('\n'))
        // os blocos de TEXTO (os outros são títulos de seção e a descrição do REFERENCIA, que não entram no prompt): 10 do BASE + 7 do LEVANTAMENTO
        const deAgente = BLOCOS_POR_PASSO.filter((b) => b.includes('\n'))
        expect(deAgente).toHaveLength(17)
        expect(deAgente.flatMap((b) => b.split('\n')).filter((l) => !linhas.has(l))).toEqual([])
    })

    it('08/12/2026: o texto da seção do agente CROQUI na migração é o da fixture, byte a byte, e o md5 da verificação é o dele', () => {
        const secao = SQL_CROQUI.match(/'CROQUI', 'UNICO', 22, 'REGRAS', \$t\$[^$]*\$t\$, false, \$t\$([\s\S]*?)\$t\$, v_por\)/)
        expect(secao?.[1]).toBe(LEITURA_DO_CROQUI_300)
        const md5 = createHash('md5').update(LEITURA_DO_CROQUI_300, 'utf8').digest('hex')
        expect(SQL_CROQUI).toContain(`IS DISTINCT FROM '${md5}'`)
        // só INSERT: nada apagado nem reescrito
        expect(SQL_CROQUI.replace(/--.*$/gm, '')).not.toMatch(/\b(DELETE\s+FROM|DROP\s|TRUNCATE|UPDATE\s)/i)
    })

    it('08/12/2026, 20261208000750: o texto novo do CROQUI é o da fixture byte a byte; a guarda exige o md5 do texto da 300, e a verificação o do novo', () => {
        const blocos = blocosDe(SQL_PLANTA)
        expect(blocos).toEqual([LEITURA_DO_CROQUI_750])
        const md5 = (t: string) => createHash('md5').update(t, 'utf8').digest('hex')
        // a guarda: o texto de hoje em produção tem de ser o da 300 (o super admin pode tê-lo editado); a verificação: o novo
        expect(SQL_PLANTA).toContain(`IS DISTINCT FROM '${md5(LEITURA_DO_CROQUI_300)}' THEN\n    RAISE EXCEPTION 'croqui v2 guarda`)
        expect(SQL_PLANTA).toContain(`IS DISTINCT FROM '${md5(LEITURA_DO_CROQUI_750)}' THEN\n    RAISE EXCEPTION 'croqui v2 verifica`)
        // só o UPDATE da seção CROQUI/UNICO e o INSERT do log: nada apagado, nenhuma seção criada
        const executavel = SQL_PLANTA.replace(/--.*$/gm, '').replace(/\$t\$[\s\S]*?\$t\$/g, '')
        expect(executavel).not.toMatch(/\b(DELETE\s+FROM|DROP\s|TRUNCATE)/i)
        expect(executavel.match(/\bUPDATE\s+public\.\w+/g)).toEqual(['UPDATE public.orcamentista_agente_secao'])
        expect(executavel.match(/\bINSERT\s+INTO\s+public\.\w+/g)).toEqual(['INSERT INTO public.superadmin_alteracao_log'])
        expect(executavel).toContain("WHERE s.agente = 'CROQUI' AND s.slot = 'UNICO' FOR UPDATE")
    })

    it('09/12/2026, 20261209000200: o texto do CROQUI é o da fixture byte a byte; a guarda exige o da 750, a verificação o novo; e o padrão por ambiente é da De Paula, sem DELETE', () => {
        const md5 = (t: string) => createHash('md5').update(t, 'utf8').digest('hex')
        expect(blocosDe(SQL_QUESTIONAMENTO)).toEqual([TEXTOS_DOS_AGENTES.leituraDoCroqui])
        expect(SQL_QUESTIONAMENTO).toContain(`IS DISTINCT FROM '${md5(LEITURA_DO_CROQUI_750)}' THEN\n    RAISE EXCEPTION 'questionamento guarda`)
        expect(SQL_QUESTIONAMENTO).toContain(`IS DISTINCT FROM '${md5(TEXTOS_DOS_AGENTES.leituraDoCroqui)}' THEN\n    RAISE EXCEPTION 'questionamento verifica`)
        const executavel = SQL_QUESTIONAMENTO.replace(/--.*$/gm, '').replace(/\$t\$[\s\S]*?\$t\$/g, '')
        expect(executavel).not.toMatch(/\b(DELETE\s+FROM|DROP\s|TRUNCATE)/i)
        // o dado de conta é SÓ da De Paula: todo INSERT/UPDATE em padrao_ambiente nomeia o tenant
        for (const m of executavel.matchAll(/(INSERT INTO|UPDATE) public\.orcamentista_padrao_ambiente[\s\S]*?;/g)) expect(m[0]).toContain('20e08592-f957-4e72-b7eb-251387e34eb9')
    })

    it('o texto novo do CROQUI traz os dez critérios da leitura de referência e guarda o trecho do quadro de esquadrias', () => {
        const t = TEXTOS_DOS_AGENTES.leituraDoCroqui
        for (const n of ['1. O QUE É ABERTURA', '2. A ANOTAÇÃO', '3. PORTA OU JANELA', '4. EXTERNA OU INTERNA', '5. AMBIENTE', '6. CONTAGEM', '7. CARIMBO', '8. TIPOLOGIA', '9. COMO REGISTRAR', '10. NUNCA meça']) expect(t).toContain(n)
        expect(t).toContain('Códigos como J1, J2, P1, PJ1 remetem ao QUADRO DE ESQUADRIAS do desenho')
        expect(t).toContain('NUNCA lance a mesma medida em duas linhas de 1')
        expect(t).not.toContain('\r')
    })

    it('sem a razão social da empresa de origem no texto semeado, e sem CR', () => {
        expect(SQL.toLowerCase().replace(/--.*$/gm, '')).not.toMatch(/\$t\$[^$]*de paula[^$]*\$t\$/)
        expect(BLOCOS.some((b) => b.includes('\r'))).toBe(false)
    })

    it('não apaga nada: a migração não tem DROP, TRUNCATE nem DELETE', () => {
        const semComentario = SQL.replace(/--.*$/gm, '')
        // instruções destrutivas: `ON DELETE …` (FK) e `FOR DELETE` (política) não apagam nada e ficam de fora
        expect(semComentario).not.toMatch(/\b(DELETE\s+FROM|DROP\s+(TABLE|COLUMN|CONSTRAINT|FUNCTION|TRIGGER|POLICY|INDEX|SCHEMA)|TRUNCATE|ALTER\s+TABLE[^;]*\bDROP\b)/i)
    })
})
