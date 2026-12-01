/**
 * @jest-environment node
 *
 * PORTÃO — pedido 0098: a instrução da etapa 1 da família ALUMINIO e as duas alterações no contexto do atendimento
 * entram por migração de dado. O texto vai ao banco byte a byte; este teste lê o arquivo da migração.
 *
 * Fica vermelho se: o texto da instrução mudar (md5 e comprimento do arquivo escrito pelo chat), passar de 4.000 caracteres,
 * a migração perder a guarda ou o `$verifica$`, ou tocar em etapa fora da família ALUMINIO, número 1.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const SQL = readFileSync(join(process.cwd(), 'supabase/migrations/20261201000090_instrucao_aluminio_e_contexto_0098.sql'), 'utf8')
const INSTRUCAO = /\$ins\$([\s\S]*?)\$ins\$/.exec(SQL)?.[1] ?? ''
const DE_PAULA = '20e08592-f957-4e72-b7eb-251387e34eb9'

describe('0098 — instrução do ALUMINIO e contexto do atendimento', () => {
  it('a instrução é a escrita pelo chat: 3.644 caracteres, md5 fixo, dentro do teto de 4.000', () => {
    expect(INSTRUCAO.length).toBe(3644)
    expect(createHash('md5').update(INSTRUCAO, 'utf8').digest('hex')).toBe('d3973e9dd97e04cbbb5124f28f16e79f')
    expect(INSTRUCAO.length).toBeLessThanOrEqual(4000)
  })

  it('a instrução traz as regras do alumínio (cor é tratamento, linha na tipologia, vidro é texto)', () => {
    expect(INSTRUCAO).toContain('Aqui é ALUMÍNIO')
    expect(INSTRUCAO).toContain('"Preto" = PINTURA PRETO FOSCO')
    expect(INSTRUCAO).toContain('pergunte a linha uma vez, para todos os itens')
    expect(INSTRUCAO).toContain('Nunca mostre código de tipologia')
  })

  it('a migração tem guarda e verifica, em transação, só do tenant De Paula', () => {
    expect(SQL).toMatch(/^BEGIN;$/m)
    expect(SQL).toMatch(/^COMMIT;$/m)
    expect(SQL).toContain('DO $guarda$')
    expect(SQL).toContain('DO $verifica$')
    expect(SQL).not.toMatch(/\bDELETE\s+FROM\b|\bDROP\b|\bTRUNCATE\b/i)
    const comTenant = SQL.match(new RegExp(DE_PAULA, 'g')) ?? []
    expect(comTenant.length).toBeGreaterThanOrEqual(6)
    // os dois UPDATEs levam o tenant no WHERE; a instrução só entra onde estava vazia
    expect(SQL).toMatch(/UPDATE public\.orcamentista_familia_etapa[\s\S]*?e\.familia = 'ALUMINIO' AND e\.numero = 1 AND e\.instrucao = ''/)
    expect(SQL).toMatch(/UPDATE public\.orcamentista_contexto_do_atendimento[\s\S]*?WHERE c\.tenant_id = '20e08592/)
  })

  it('a guarda confere a frase antiga 1 vez, "A LISTA DO LEVANTAMENTO" 1 vez e o teto do contexto', () => {
    expect(SQL).toContain('a frase antiga aparece % vez(es) no contexto (esperado 1)')
    expect(SQL).toContain('"A LISTA DO LEVANTAMENTO" aparece % vez(es) no contexto (esperado 1)')
    expect(SQL).toContain('teto 4000')
  })

  it('o arquivo é só texto do domínio: a etapa 2 e o PVC ficam fora, conferidos por hash no verifica', () => {
    expect(SQL).toContain("app.p0098_outras")
    expect(SQL).toContain('outra etapa (a 2, o PVC ou outro tenant) mudou de instrucao')
  })
})
