/**
 * @jest-environment node
 */
/**
 * GERADOR da migração do Motor Alumínio VEZA v1 (pedido 0094, 01/12/2026). NÃO é portão: só roda quando `VEZA_ZIP_DIR` aponta a pasta com as 12
 * planilhas (Motor_VEZA_Aluminio_<LINHA>_rev2026-12-01.xlsx) — sem a variável, a suíte inteira é pulada. O portão do que foi gerado é
 * `motor-veza-migracao.test.ts` e `motor-veza-gabarito-661.test.ts`.
 *
 *   VEZA_ZIP_DIR=/pasta/das/planilhas npx jest --ci src/utils/__tests__/motor-veza-gerador.test.ts
 *
 * Lê cada planilha pelo MESMO leitor do importador do motor PVC (`lerArquivoDoMotor`), junta as 12 num motor só (as tipologias não se repetem entre as
 * linhas: conferido) e grava `supabase/migrations/20261201000001_motor_veza_aluminio.sql`. Duas conversões, e só estas, sobre o que o leitor entregou:
 *   1. VÍRGULA DECIMAL → PONTO nas colunas de FÓRMULA e CONDIÇÃO (`(L-FLEE)/2-92,5` → `(L-FLEE)/2-92.5`): o motor VEZA escreve decimal com vírgula, o
 *      avaliador lê ponto (e RECUSA a vírgula, que é o separador de argumento). Só dígito-vírgula-dígito; nenhum IIF do motor tem argumento nessa forma
 *      (medido: 9 IIF, os 9 com vírgula de argumento colada em ")" ou em dígito+"(" — nunca entre dois dígitos). Descrições, listas ("3,4,5,6") e os
 *      colchetes das opções não são tocados.
 *   2. AS CORES do pedido (decisão do PO, 01/12/2026): nas opções das variáveis, `PINTURA BRANCO BRILHANTE` → `BRANCO` e `PINTURA GRAFITE PEROLIZADO
 *      CINZA` → `GRAFITE PEROLIZADO`. Os demais nomes do mapa (PRETO FO, ANODIZADO BRON…) não aparecem em lugar nenhum do motor: medido, 0 ocorrências.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'fs'
import path from 'path'
import { lerArquivoDoMotor, montarPayloadDoMotor } from '@/utils/atendimentos-ia-importacao'

const DIR = process.env.VEZA_ZIP_DIR
const d = DIR ? describe : describe.skip

const MAPA_DE_CORES: ReadonlyArray<readonly [string, string]> = [
    ['PINTURA PRETO FO', 'PINTURA PRETO FOSCO'], ['PINTURA PRETO', 'PINTURA PRETO FOSCO'], ['PRETO', 'PINTURA PRETO FOSCO'],
    ['PINTURA BRANCO BRILHANTE', 'BRANCO'], ['PINTURA BRANCO', 'BRANCO'],
    ['PINTURA MADEIRA', 'PINTURA MADEIRA CEREJEIRA REAL'],
    ['PINTURA GRAFITE PEROLIZADO CINZA', 'GRAFITE PEROLIZADO'], ['GRAFITE PEROLIZA', 'GRAFITE PEROLIZADO'],
    ['ANODIZADO BRON', 'ANODIZADO BRONZE'],
]

const COLUNAS_DE_FORMULA: Record<string, string[]> = {
    regras: ['formula_medida', 'formula_em_lh', 'formula_qtde', 'condicao'],
    formulas: ['formula', 'formula_em_lh'],
    perfis: ['qtd', 'medida', 'condicao'], insumos: ['qtd', 'condicao'], vidros: ['largura', 'altura', 'qtd', 'condicao'],
    formulas_da_tipologia: ['formula'], variaveis_da_tipologia: ['condicao', 'condicao_opcoes'], validacoes: ['condicao_valida'],
}
const virgulaParaPonto = (t: string) => t.replace(/(\d),(\d)/g, '$1.$2')

/** Troca o nome de cor só quando ele é o rótulo INTEIRO de uma opção ("2 = NOME [2]"), nunca um pedaço de outro nome. */
function corNasOpcoes(opcoes: string): string {
    return opcoes.replace(/(\d+ = )([^[;]*?)( \[\d+(?:,\d+)?\])/g, (_m, a: string, nome: string, c: string) => {
        const alvo = MAPA_DE_CORES.find(([de]) => de === nome.trim())
        return alvo ? `${a}${alvo[1]}${c}` : _m
    })
}

d('gerador do motor VEZA', () => {
    it('lê as 12 planilhas e grava a migração', async () => {
        const arquivos = fs.readdirSync(DIR!).filter((f) => f.endsWith('.xlsx')).sort()
        expect(arquivos).toHaveLength(12)
        const junto: Record<string, any> = { regras: [], tipologias: [], formulas: [], tempos: [], contagens: { regras: 0, tipologias: 0, normalizados: 0 }, avisos: [] }
        for (const f of arquivos) {
            const r = await lerArquivoDoMotor({ nome: f, bytes: new Uint8Array(fs.readFileSync(path.join(DIR!, f))) })
            if (r.ok === false) throw new Error(`${f}: ${r.erro}`)
            const p = montarPayloadDoMotor(r) as Record<string, any>
            for (const [k, v] of Object.entries(p)) {
                if (k === 'contagens') { for (const c of Object.keys(junto.contagens)) junto.contagens[c] += v[c]; continue }
                junto[k] = [...(junto[k] ?? []), ...v]
            }
        }
        // o que o motor PVC faz com a coluna `ordem` das abas é por arquivo; no motor único ela segue a ordem em que as linhas entram
        for (const [aba, colunas] of Object.entries(COLUNAS_DE_FORMULA)) {
            for (const linha of junto[aba]) for (const c of colunas) if (typeof linha[c] === 'string') linha[c] = virgulaParaPonto(linha[c])
        }
        for (const v of junto.variaveis_da_tipologia) if (typeof v.opcoes === 'string') v.opcoes = corNasOpcoes(v.opcoes)
        const json = JSON.stringify(junto)
        expect(json).not.toContain('$veza$')
        const sql = fs.readFileSync(path.join(__dirname, 'fixtures/motor-veza/modelo-da-migracao.sql'), 'utf8')
            .replace(/__N_(\w+)__/g, (_m, k: string) => String(junto[k.toLowerCase()].length))
            .replace('__PAYLOAD__', () => json)
        fs.writeFileSync(path.join(__dirname, '../../../supabase/migrations/20261201000001_motor_veza_aluminio.sql'), sql)
    }, 300000)
})
