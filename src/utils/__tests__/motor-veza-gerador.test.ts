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

/** A tabela do banco e as colunas de cada lista do payload — as MESMAS que `superadmin_criar_motor` grava (20261029000003 e 20261117000002). */
const TABELAS: Record<string, { tabela: string; colunas: Array<[string, string]>; extra?: string }> = {
    regras: { tabela: 'orcamentista_motor_regra', colunas: [['codigo', 'text'], ['descricao', 'text'], ['segmento', 'text'], ['cor', 'text'], ['codigo_wvetro', 'text'], ['linha', 'text'], ['tipo', 'text'], ['eixo', 'text'], ['corte', 'text'], ['formula_medida', 'text'], ['formula_em_lh', 'text'], ['formula_qtde', 'text'], ['condicao', 'text'], ['obs', 'text'], ['tipologias', 'text[]']] },
    tipologias: { tabela: 'orcamentista_motor_tipologia', colunas: [['tipologia', 'text'], ['linha', 'text'], ['n_regras', 'integer'], ['n_condicionais', 'integer'], ['variaveis', 'text[]']] },
    formulas: { tabela: 'orcamentista_motor_formula_familia', colunas: [['linha', 'text'], ['linha_original', 'text'], ['variavel', 'text'], ['descricao', 'text'], ['formula', 'text'], ['formula_em_lh', 'text'], ['pct_padrao', 'numeric']] },
    detalhes: { tabela: 'orcamentista_motor_tipologia_detalhe', colunas: [['ordem', 'integer'], ['linha', 'text'], ['tipologia', 'text'], ['descricao', 'text'], ['tipo', 'text'], ['larg_min_mm', 'integer'], ['larg_max_mm', 'integer'], ['alt_min_mm', 'integer'], ['alt_max_mm', 'integer'], ['fonte_limite', 'text'], ['n_perfis', 'integer'], ['n_vidros', 'integer'], ['n_insumos', 'integer']] },
    tempos: { tabela: 'orcamentista_motor_tipologia_tempo', colunas: [['tipologia', 'text'], ['tempo_fabricacao_min', 'integer'], ['tempo_origem', 'text']], extra: 'v_por' },
    formulas_da_tipologia: { tabela: 'orcamentista_motor_formula', colunas: [['ordem', 'integer'], ['linha', 'text'], ['tipologia', 'text'], ['variavel', 'text'], ['descricao', 'text'], ['formula', 'text']] },
    perfis: { tabela: 'orcamentista_motor_perfil', colunas: [['ordem', 'integer'], ['linha', 'text'], ['tipologia', 'text'], ['perfil', 'text'], ['descricao', 'text'], ['corte', 'text'], ['qtd', 'text'], ['medida', 'text'], ['posicao', 'text'], ['esp_vidro', 'text'], ['condicao', 'text'], ['obs', 'text']] },
    vidros: { tabela: 'orcamentista_motor_vidro', colunas: [['ordem', 'integer'], ['linha', 'text'], ['tipologia', 'text'], ['vidro', 'text'], ['largura', 'text'], ['altura', 'text'], ['qtd', 'text'], ['fixacao', 'text'], ['condicao', 'text'], ['esp_vidro', 'text']] },
    baguetes: { tabela: 'orcamentista_motor_baguete', colunas: [['ordem', 'integer'], ['linha', 'text'], ['tipologia', 'text'], ['baguete', 'text'], ['descricao', 'text'], ['espessuras_vidro', 'text'], ['qtd_medida_condicao', 'text']] },
    insumos: { tabela: 'orcamentista_motor_insumo', colunas: [['ordem', 'integer'], ['linha', 'text'], ['tipologia', 'text'], ['insumo', 'text'], ['descricao', 'text'], ['qtd', 'text'], ['condicao', 'text'], ['obs', 'text'], ['esp_vidro', 'text']] },
    variaveis_da_tipologia: { tabela: 'orcamentista_motor_variavel', colunas: [['ordem', 'integer'], ['linha', 'text'], ['tipologia', 'text'], ['variavel', 'text'], ['descricao', 'text'], ['padrao', 'text'], ['min_max', 'text'], ['condicao', 'text'], ['opcoes', 'text'], ['condicao_opcoes', 'text']] },
    validacoes: { tabela: 'orcamentista_motor_validacao', colunas: [['ordem', 'integer'], ['linha', 'text'], ['tipologia', 'text'], ['condicao_valida', 'text'], ['mensagem', 'text']] },
    otimizacao: { tabela: 'orcamentista_motor_otimizacao', colunas: [['ordem', 'integer'], ['parametro', 'text'], ['valor', 'text']] },
}
/** A API de gestão do Supabase recusa corpo grande (413 medido: 3,4 MB). Cada migração de carga fica abaixo disto, em bytes de SQL. */
const LIMITE_DO_LOTE = 600_000
const LIMITE_DA_PECA = 300_000
const MOTOR = `v_motor`
const BUSCA_DO_MOTOR = `SELECT m.id INTO v_motor FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
   WHERE f.nome ILIKE 'veza%' AND m.nome = 'VEZA Alumínio v1' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL THEN RAISE EXCEPTION 'carga: o motor "VEZA Alumínio v1" nao existe (a 20261201000001 nao foi aplicada). Nada foi gravado.'; END IF;`
const DIR_MIGRACOES = path.join(__dirname, '../../../supabase/migrations')

function inserir(lista: string, linhas: any[]): string {
    const t = TABELAS[lista]
    const cols = t.colunas.map(([c]) => c)
    return `  -- @@LISTA ${lista} ${linhas.length}
  INSERT INTO public.${t.tabela} (motor_id, ${cols.join(', ')}${t.extra ? ', atualizado_por' : ''})
  SELECT ${MOTOR}, ${cols.map((c) => `x.${c}`).join(', ')}${t.extra ? `, ${t.extra}` : ''}
  FROM jsonb_to_recordset($veza$${JSON.stringify(linhas)}$veza$::jsonb) AS x(${t.colunas.map(([c, ty]) => `${c} ${ty}`).join(', ')});`
}

function escreverMigracoes(junto: Record<string, any>) {
    const prefixo = '20261201'
    for (const f of fs.readdirSync(DIR_MIGRACOES)) if (/^20261201\d+_motor_veza_aluminio.*\.sql$/.test(f) || f === '20261201000060_liga_motor_veza_a_aluminio.sql') fs.unlinkSync(path.join(DIR_MIGRACOES, f))
    const semente = junto.detalhes[0]
    const restoDetalhes = junto.detalhes.slice(1)
    // 1) as peças: cada lista fatiada em pedaços de até LIMITE_DA_PECA bytes de JSON (detalhes sem a linha da semente)
    const pecas: Array<{ lista: string; linhas: any[] }> = []
    for (const lista of Object.keys(TABELAS)) {
        const linhas: any[] = lista === 'detalhes' ? restoDetalhes : junto[lista]
        let atual: any[] = []
        let tam = 0
        for (const l of linhas) {
            const n = JSON.stringify(l).length
            if (atual.length > 0 && tam + n > LIMITE_DA_PECA) { pecas.push({ lista, linhas: atual }); atual = []; tam = 0 }
            atual.push(l); tam += n
        }
        if (atual.length > 0) pecas.push({ lista, linhas: atual })
    }
    // 2) os lotes: peças em ordem, até LIMITE_DO_LOTE
    const lotes: Array<typeof pecas> = []
    let corrente: typeof pecas = []
    let tam = 0
    for (const p of pecas) {
        const n = JSON.stringify(p.linhas).length
        if (corrente.length > 0 && tam + n > LIMITE_DO_LOTE) { lotes.push(corrente); corrente = []; tam = 0 }
        corrente.push(p); tam += n
    }
    if (corrente.length > 0) lotes.push(corrente)
    expect(lotes.length).toBeLessThan(45)

    const nomeDoLote = (i: number) => `${prefixo}${String(i + 2).padStart(6, '0')}_motor_veza_aluminio_carga_${String(i + 1).padStart(2, '0')}.sql`
    const acumulado: Record<string, number> = Object.fromEntries(Object.keys(TABELAS).map((k) => [k, k === 'detalhes' ? 1 : 0]))
    const semFuncao = (k: string) => k
    // a semente (20261201000001): o motor, pela função do importador, com UMA tipologia
    const vazios = Object.keys(TABELAS).filter((k) => !['detalhes', 'regras', 'tipologias', 'formulas'].includes(k)).map((k) => `'${k}', '[]'::jsonb`)
    const modelo = fs.readFileSync(path.join(__dirname, 'fixtures/motor-veza/modelo-da-semente.sql'), 'utf8')
    fs.writeFileSync(path.join(DIR_MIGRACOES, `${prefixo}000001_motor_veza_aluminio.sql`), modelo
        .replace('__LOTES__', String(lotes.length))
        .replace('__VAZIOS__', () => vazios.join(', '))
        .replace('__SEMENTE__', () => `  -- @@LISTA detalhes 1\n  v_semente := $veza$${JSON.stringify([semente])}$veza$::jsonb;`))
    lotes.forEach((lote, i) => {
        const porLista = new Map<string, number>()
        const inserts = lote.map((p) => { porLista.set(p.lista, (porLista.get(p.lista) ?? 0) + p.linhas.length); return inserir(p.lista, p.linhas) })
        for (const [l, n] of porLista) acumulado[l] += n
        const verifica = [...porLista.keys()].map((l) => `  SELECT count(*) INTO v_n FROM public.${TABELAS[l].tabela} WHERE motor_id = v_motor;\n  IF v_n <> ${acumulado[l]} THEN RAISE EXCEPTION 'verifica: ${l} % (esperado ${acumulado[l]})', v_n; END IF;`).join('\n')
        fs.writeFileSync(path.join(DIR_MIGRACOES, nomeDoLote(i)), `-- ${nomeDoLote(i).replace('.sql', '')} — carga ${i + 1} de ${lotes.length} do motor "VEZA Alumínio v1" (pedido 0094, 01/12/2026).
--
-- A API de gestão do Supabase recusa corpo grande (413 medido com a carga inteira, 3,4 MB), então a carga vai em ${lotes.length} migrações pequenas, em ordem, SÓ INSERT em linha
-- nova, todas por motor_id, com as MESMAS colunas que a função do importador grava. Listas deste lote: ${[...porLista].map(([l, n]) => `${l} ${n}`).join(', ')}.
-- GUARDA: o motor existe (a semente 20261201000001 foi aplicada) e este lote ainda não entrou (a contagem das tabelas é a do lote anterior).
-- VERIFICA: a contagem de cada tabela mexida é a acumulada até este lote. Se um lote falhar, os anteriores ficam (cada migração é uma transação) e o
-- pipeline retoma deste; as etapas só são ligadas na ÚLTIMA migração (20261201000060), depois da conferência da carga inteira.

BEGIN;

DO $guarda$
DECLARE
  v_motor uuid;
  v_n integer;
BEGIN
  ${BUSCA_DO_MOTOR}
${[...porLista.keys()].map((l) => `  SELECT count(*) INTO v_n FROM public.${TABELAS[l].tabela} WHERE motor_id = v_motor;\n  IF v_n <> ${acumulado[l] - (porLista.get(l) as number)} THEN RAISE EXCEPTION 'guarda: ${l} ja tem % linhas (esperado ${acumulado[l] - (porLista.get(l) as number)}); este lote ja entrou ou a ordem esta errada. Nada foi gravado.', v_n; END IF;`).join('\n')}
END
$guarda$;

DO $carga$
DECLARE
  v_motor uuid;
  v_por uuid;
BEGIN
  ${BUSCA_DO_MOTOR}
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
${inserts.join('\n')}
END
$carga$;

DO $verifica$
DECLARE
  v_motor uuid;
  v_n integer;
BEGIN
  ${BUSCA_DO_MOTOR}
${verifica}
END
$verifica$;

COMMIT;
`)
    })
    // a ÚLTIMA PARTE (20261201000060): confere o total de cada tabela, acerta o registro da importação e SÓ ENTÃO liga as etapas
    const total = Object.fromEntries(Object.keys(TABELAS).map((k) => [k, k === 'detalhes' ? junto.detalhes.length : junto[k].length]))
    const conf = Object.entries(TABELAS).map(([lista, t]) => `  SELECT count(*) INTO v_n FROM public.${t.tabela} WHERE motor_id = v_motor;\n  IF v_n <> ${total[lista]} THEN RAISE EXCEPTION 'verifica: ${lista} % (esperado ${total[lista]}); falta lote da carga, nada foi ligado', v_n; END IF;`).join('\n')
    fs.writeFileSync(path.join(DIR_MIGRACOES, `${prefixo}000060_liga_motor_veza_a_aluminio.sql`), fs.readFileSync(path.join(__dirname, 'fixtures/motor-veza/modelo-da-ligacao.sql'), 'utf8')
        .replace(/__TOTAIS__/g, () => conf)
        .replace('__CONTAGENS__', JSON.stringify({ regras: junto.regras.length, tipologias: junto.tipologias.length, normalizados: junto.contagens.normalizados }))
        .replace('__N_REGRAS__', String(junto.regras.length)).replace('__N_TIPOLOGIAS__', String(junto.tipologias.length)).replace('__N_NORMALIZADOS__', String(junto.contagens.normalizados)))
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
        // A OTIMIZAÇÃO é parâmetro do FORNECEDOR: os 12 arquivos trazem os mesmos 7 (índice único por motor em `ordem` e em `parametro`). Entra UMA vez.
        const o = junto.otimizacao as any[]
        const sete = o.slice(0, o.length / 12)
        expect(o.length % 12).toBe(0)
        for (let k = 0; k < 12; k++) expect(o.slice(k * sete.length, (k + 1) * sete.length).map((x) => [x.ordem, x.parametro, x.valor])).toEqual(sete.map((x) => [x.ordem, x.parametro, x.valor]))
        junto.otimizacao = sete
        const sem = (v: any): any => (Array.isArray(v) ? v.map(sem) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, sem(x)])) : v)
        for (const k of Object.keys(TABELAS)) junto[k] = sem(junto[k])
        escreverMigracoes(junto)
    }, 300000)
})
