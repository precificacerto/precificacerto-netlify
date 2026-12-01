/**
 * @jest-environment node
 */
/**
 * 0096 parte 2 — a migração que troca as duas CHECKs da natureza e acrescenta a tipologia (PO, 01/12/2026). Só a forma: troca de regra, nada de dado.
 */
import fs from 'fs'
import path from 'path'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { avaliarMigracao } = require('../../../scripts/migracoes/portao.js') as { avaliarMigracao: (arquivo: string, sql: string) => string[] }

const ARQ = '20261201000080_natureza_checks_e_tipologia_0096.sql'
const sql = fs.readFileSync(path.join(__dirname, '../../../supabase/migrations', ARQ), 'utf8')

describe('migração das CHECKs da natureza (0096, parte 2)', () => {
    it('traz a linha do PO, com o texto que ele ditou, e passa no portão da migração', () => {
        expect(sql.split('\n')[0]).toBe('-- AUTORIZADO-PO: 2026-12-01 politica com opcao nula = padrao da tipologia; natureza por linha/formato/tipologia no ALUMINIO (pedido 0096)')
        expect(avaliarMigracao(ARQ, sql)).toEqual([])
    })
    it('troca SÓ as regras pedidas: a CHECK da opção nula, a de linha/formato e a chave única com a tipologia (nenhuma outra DROP)', () => {
        const drops = [...sql.matchAll(/DROP\s+CONSTRAINT\s+(\w+)/gi)].map((m) => m[1]).sort()
        expect(drops).toEqual(['orcamentista_natureza_linha_formato_so_no_vidro', 'orcamentista_natureza_opcao_so_na_politica', 'orcamentista_natureza_uma_por_chave'])
        expect(sql).toContain("CHECK (natureza = 'POLITICA' OR opcao_padrao IS NULL)")
        expect(sql).toContain("CHECK (variavel = 'VIDRO' OR familia = 'ALUMINIO' OR (linha IS NULL AND formato IS NULL AND tipologia IS NULL))")
        expect(sql).toContain('UNIQUE NULLS NOT DISTINCT (tenant_id, familia, linha, formato, tipologia, variavel)')
    })
    it('não grava nem apaga dado: sem INSERT, UPDATE ou DELETE na tabela fora da função; a verificação prova a mesma contagem de linhas', () => {
        const semFuncao = sql.replace(/CREATE OR REPLACE FUNCTION[\s\S]*?\$function\$;/, '')
        expect(semFuncao).not.toMatch(/^\s*(INSERT|UPDATE|DELETE|TRUNCATE)\b/im)
        expect(sql).toContain('FROM _natureza_antes')
        expect(sql).toContain('nenhum dado podia mudar')
    })
    it('a função da tela passa a buscar a linha da chave com tipologia nula (senão pegaria a de uma tipologia)', () => {
        expect(sql).toMatch(/linha IS NULL AND tipologia IS NULL AND formato IS NOT DISTINCT FROM v_formato/)
    })
})
