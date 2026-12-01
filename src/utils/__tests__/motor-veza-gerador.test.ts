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
 * linhas: conferido) e grava as migrações em `supabase/migrations/`: a 20261201000001 (cria o motor, pela função do importador, com UMA tipologia),
 * as 20261201000010-49 (o resto do conteúdo, em lotes de até LIMITE_DO_LOTE caracteres — a Management API do Supabase responde 413 a um corpo de
 * 3,4 MB, medido no primeiro disparo do pipeline em 01/12/2026) e a 20261201000050 (a conferência). A ligação das etapas é a 20261201000090, à mão.
 * Duas conversões, e só estas, sobre o que o leitor entregou:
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


/** O corpo de uma migração não passa de ~LIMITE_DO_LOTE caracteres de payload: o pipeline manda o arquivo inteiro numa chamada só. */
const LIMITE_DO_LOTE = 250_000

/** As tabelas do motor, na ordem da carga; `tipos` é a definição do `jsonb_to_recordset`, a mesma de `superadmin_criar_motor` (20261117000002). */
const TABELAS: ReadonlyArray<{ lista: string; tabela: string; tipos: string }> = [
    { lista: 'regras', tabela: 'orcamentista_motor_regra', tipos: 'codigo text, descricao text, segmento text, cor text, codigo_wvetro text, linha text, tipo text, eixo text, corte text, formula_medida text, formula_em_lh text, formula_qtde text, condicao text, obs text, tipologias text[]' },
    { lista: 'tipologias', tabela: 'orcamentista_motor_tipologia', tipos: 'tipologia text, linha text, n_regras integer, n_condicionais integer, variaveis text[]' },
    { lista: 'formulas', tabela: 'orcamentista_motor_formula_familia', tipos: 'linha text, linha_original text, variavel text, descricao text, formula text, formula_em_lh text, pct_padrao numeric' },
    { lista: 'detalhes', tabela: 'orcamentista_motor_tipologia_detalhe', tipos: 'ordem integer, linha text, tipologia text, descricao text, tipo text, larg_min_mm integer, larg_max_mm integer, alt_min_mm integer, alt_max_mm integer, fonte_limite text, n_perfis integer, n_vidros integer, n_insumos integer' },
    { lista: 'tempos', tabela: 'orcamentista_motor_tipologia_tempo', tipos: 'tipologia text, tempo_fabricacao_min integer, tempo_origem text' },
    { lista: 'formulas_da_tipologia', tabela: 'orcamentista_motor_formula', tipos: 'ordem integer, linha text, tipologia text, variavel text, descricao text, formula text' },
    { lista: 'perfis', tabela: 'orcamentista_motor_perfil', tipos: 'ordem integer, linha text, tipologia text, perfil text, descricao text, corte text, qtd text, medida text, posicao text, esp_vidro text, condicao text, obs text' },
    { lista: 'vidros', tabela: 'orcamentista_motor_vidro', tipos: 'ordem integer, linha text, tipologia text, vidro text, largura text, altura text, qtd text, fixacao text, condicao text, esp_vidro text' },
    { lista: 'baguetes', tabela: 'orcamentista_motor_baguete', tipos: 'ordem integer, linha text, tipologia text, baguete text, descricao text, espessuras_vidro text, qtd_medida_condicao text' },
    { lista: 'insumos', tabela: 'orcamentista_motor_insumo', tipos: 'ordem integer, linha text, tipologia text, insumo text, descricao text, qtd text, condicao text, obs text, esp_vidro text' },
    { lista: 'variaveis_da_tipologia', tabela: 'orcamentista_motor_variavel', tipos: 'ordem integer, linha text, tipologia text, variavel text, descricao text, padrao text, min_max text, condicao text, opcoes text, condicao_opcoes text' },
    { lista: 'validacoes', tabela: 'orcamentista_motor_validacao', tipos: 'ordem integer, linha text, tipologia text, condicao_valida text, mensagem text' },
    { lista: 'otimizacao', tabela: 'orcamentista_motor_otimizacao', tipos: 'ordem integer, parametro text, valor text' },
]
const NOME_DO_MOTOR = 'VEZA Alumínio v1'
const MOTOR_DO_ARQUIVO = (v: string) => `SELECT m.id INTO ${v} FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id\n   WHERE f.nome ILIKE 'veza%' AND m.nome = '${NOME_DO_MOTOR}' AND m.arquivado_em IS NULL;`

const CABECALHO = (versao: string, titulo: string, corpo: string) => `-- ${versao} — ${titulo}
-- Motor Alumínio VEZA v1 (pedido 0094, dono do produto, 01/12/2026). ${corpo}
-- Gerada por src/utils/__tests__/motor-veza-gerador.test.ts a partir dos 12 arquivos Motor_VEZA_Aluminio_<LINHA>_rev2026-12-01.xlsx (Drive, pasta
-- CICLO-PRECIFICA-CERTO). O portão motor-veza-migracao.test.ts lê o payload DESTES arquivos, a mesma fonte que o banco recebe.
-- Só INSERT em linha nova do motor VEZA; o motor PVC 259035a9 e os demais não são lidos nem alterados. Nenhum DELETE, DROP ou TRUNCATE.
`

function criarMotor(minimo: Record<string, unknown>): string {
    return `${CABECALHO('20261201000001', 'cria o motor "' + NOME_DO_MOTOR + '"', 'Cria o motor pela MESMA função do importador do motor PVC (superadmin_criar_motor),\n-- ligado à família ALUMINIO, com UMA tipologia (a função exige ao menos uma). O resto do conteúdo entra nas 20261201000010-49 e a 20261201000050 confere\n-- tudo; a ligação às etapas é a 20261201000090, que só roda depois da conferência. Até lá o motor existe e nenhuma etapa o usa.')}
BEGIN;

DO $guarda$
DECLARE
  v_n integer;
BEGIN
  IF to_regprocedure('public.superadmin_criar_motor(uuid, uuid, text, text[], text, text, text, jsonb)') IS NULL THEN
    RAISE EXCEPTION 'guarda: a funcao public.superadmin_criar_motor (8 argumentos) nao existe. Nada foi gravado.';
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_fornecedor f WHERE f.nome ILIKE 'veza%';
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'guarda: esperava UM fornecedor com nome VEZA, achei %. Cadastre o fornecedor na tela de fornecedores e reaplique. Nada foi gravado.', v_n;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_familia_catalogo c WHERE c.chave = 'ALUMINIO') THEN
    RAISE EXCEPTION 'guarda: a familia ALUMINIO nao esta no catalogo de familias. Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_categoria_catalogo c WHERE c.chave = 'PERFIL') THEN
    RAISE EXCEPTION 'guarda: a categoria PERFIL nao esta no catalogo de categorias. Nada foi gravado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.is_super_admin IS TRUE) THEN
    RAISE EXCEPTION 'guarda: nao ha super admin para assinar o log da importacao. Nada foi gravado.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
              WHERE f.nome ILIKE 'veza%' AND m.nome = '${NOME_DO_MOTOR}' AND m.arquivado_em IS NULL) THEN
    RAISE EXCEPTION 'guarda: o motor "${NOME_DO_MOTOR}" ja existe e esta ativo. Nada foi gravado.';
  END IF;
END
$guarda$;

DO $carga$
DECLARE
  v_forn    uuid;
  v_por     uuid;
  v_payload jsonb := $veza$${JSON.stringify(minimo)}$veza$::jsonb;
BEGIN
  SELECT f.id INTO v_forn FROM public.orcamentista_fornecedor f WHERE f.nome ILIKE 'veza%';
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
  PERFORM public.superadmin_criar_motor(
    v_por, v_forn, 'PERFIL', ARRAY['ALUMINIO']::text[], '${NOME_DO_MOTOR}',
    v_forn::text || '/motor/Motor_VEZA_Aluminio_rev2026-12-01.xlsx', 'Motor_VEZA_Aluminio_rev2026-12-01 (12 planilhas, uma por linha)', v_payload
  );
END
$carga$;

DO $verifica$
DECLARE
  v_motor uuid;
BEGIN
  ${MOTOR_DO_ARQUIVO('v_motor')}
  IF v_motor IS NULL THEN RAISE EXCEPTION 'verifica: o motor nao foi criado.'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_familia WHERE motor_id = v_motor AND familia = 'ALUMINIO') <> 1
     OR (SELECT count(*) FROM public.orcamentista_motor_familia WHERE motor_id = v_motor) <> 1 THEN
    RAISE EXCEPTION 'verifica: o motor tem de atuar so na familia ALUMINIO';
  END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor) <> ${(minimo.detalhes as unknown[]).length} THEN
    RAISE EXCEPTION 'verifica: o detalhe inicial nao tem ${(minimo.detalhes as unknown[]).length} linha(s)';
  END IF;
END
$verifica$;

COMMIT;
`
}

function lote(versao: string, n: number, lista: string, tabela: string, tipos: string, linhas: unknown[], acumulado: number): string {
    const cols = tipos.split(', ').map((c) => c.split(' ')[0]).join(', ')
    return `${CABECALHO(versao, `carga ${n}: ${lista} (${linhas.length} linhas)`, `Insere em ${tabela} um lote do payload (cumulativo depois deste lote: ${acumulado}).`)}-- LISTA: ${lista}
BEGIN;

DO $guarda$
DECLARE
  v_motor uuid;
BEGIN
  ${MOTOR_DO_ARQUIVO('v_motor')}
  IF v_motor IS NULL THEN RAISE EXCEPTION 'guarda: o motor "${NOME_DO_MOTOR}" nao existe (a 20261201000001 nao foi aplicada). Nada foi gravado.'; END IF;
  IF (SELECT count(*) FROM public.${tabela} WHERE motor_id = v_motor) <> ${acumulado - linhas.length} THEN
    RAISE EXCEPTION 'guarda: ${tabela} do motor nao tem as ${acumulado - linhas.length} linhas que este lote espera (lote repetido ou fora de ordem). Nada foi gravado.';
  END IF;
END
$guarda$;

DO $carga$
DECLARE
  v_motor uuid;
BEGIN
  ${MOTOR_DO_ARQUIVO('v_motor')}
  INSERT INTO public.${tabela} (motor_id, ${cols})
  SELECT v_motor, ${cols.split(', ').map((c) => 'x.' + c).join(', ')}
  FROM jsonb_to_recordset($veza$${JSON.stringify(linhas)}$veza$::jsonb) AS x(${tipos});
END
$carga$;

DO $verifica$
DECLARE
  v_motor uuid;
BEGIN
  ${MOTOR_DO_ARQUIVO('v_motor')}
  IF (SELECT count(*) FROM public.${tabela} WHERE motor_id = v_motor) <> ${acumulado} THEN
    RAISE EXCEPTION 'verifica: ${tabela} tem % linhas (esperado ${acumulado})', (SELECT count(*) FROM public.${tabela} WHERE motor_id = v_motor);
  END IF;
END
$verifica$;

COMMIT;
`
}

function conferencia(total: Record<string, number>): string {
    const linhas = TABELAS.map((t) => `  IF (SELECT count(*) FROM public.${t.tabela} WHERE motor_id = v_motor) <> ${total[t.lista]} THEN RAISE EXCEPTION 'verifica: ${t.tabela} tem % linhas (esperado ${total[t.lista]})', (SELECT count(*) FROM public.${t.tabela} WHERE motor_id = v_motor); END IF;`).join('\n')
    return `${CABECALHO('20261201000050', 'confere o motor inteiro', 'Confere as 13 contagens e acerta, no registro da importação DESTE motor, as contagens que a função gravou com 0 (o motor nasceu com uma tipologia).')}-- É o que a 20261201000090 (ligação às etapas) exige para rodar.
BEGIN;

DO $guarda$
DECLARE
  v_motor uuid;
BEGIN
  ${MOTOR_DO_ARQUIVO('v_motor')}
  IF v_motor IS NULL THEN RAISE EXCEPTION 'guarda: o motor "${NOME_DO_MOTOR}" nao existe. Nada foi gravado.'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_importacao WHERE motor_id = v_motor) <> 1 THEN
    RAISE EXCEPTION 'guarda: esperava UM registro de importacao do motor. Nada foi gravado.';
  END IF;
END
$guarda$;

UPDATE public.orcamentista_importacao i
   SET regras = ${total.regras}, tipologias = ${total.tipologias}
 WHERE i.motor_id = (SELECT m.id FROM public.orcamentista_motor m JOIN public.orcamentista_fornecedor f ON f.id = m.fornecedor_id
                      WHERE f.nome ILIKE 'veza%' AND m.nome = '${NOME_DO_MOTOR}' AND m.arquivado_em IS NULL);

DO $verifica$
DECLARE
  v_motor uuid;
BEGIN
  ${MOTOR_DO_ARQUIVO('v_motor')}
${linhas}
  IF (SELECT count(*) FROM public.orcamentista_importacao WHERE motor_id = v_motor AND regras = ${total.regras} AND tipologias = ${total.tipologias}) <> 1 THEN
    RAISE EXCEPTION 'verifica: o registro da importacao nao ficou com as contagens do motor';
  END IF;
  -- nenhuma regra com virgula decimal ficou (o avaliador a recusa)
  IF (SELECT count(*) FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND (medida ~ '\\d,\\d' OR qtd ~ '\\d,\\d')) <> 0 THEN
    RAISE EXCEPTION 'verifica: ha perfis com virgula decimal';
  END IF;
END
$verifica$;

COMMIT;
`
}

d('gerador do motor VEZA', () => {
    it('lê as 12 planilhas e grava as migrações', async () => {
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
        for (const [aba, colunas] of Object.entries(COLUNAS_DE_FORMULA)) {
            for (const linha of junto[aba]) for (const c of colunas) if (typeof linha[c] === 'string') linha[c] = virgulaParaPonto(linha[c])
        }
        for (const v of junto.variaveis_da_tipologia) if (typeof v.opcoes === 'string') v.opcoes = corNasOpcoes(v.opcoes)
        expect(JSON.stringify(junto)).not.toContain('$veza$')

        // 1. o motor nasce com a PRIMEIRA tipologia (a função exige ao menos uma) e o tempo dela
        const primeira = junto.detalhes[0].tipologia
        const minimo: Record<string, unknown> & { tempos: any[]; detalhes: any[] } = {
            regras: [], tipologias: [], formulas: [], detalhes: [junto.detalhes[0]], formulas_da_tipologia: [], perfis: [], vidros: [], baguetes: [], insumos: [],
            variaveis_da_tipologia: [], validacoes: [], otimizacao: [], tempos: junto.tempos.filter((t: any) => t.tipologia === primeira),
            contagens: { regras: 0, tipologias: 0, normalizados: 0 }, avisos: [],
        }
        const dir = path.join(__dirname, '../../../supabase/migrations')
        for (const f of fs.readdirSync(dir)) if (/^2026120100(000[1-9]|00[1-8]\d)_motor_veza/.test(f)) fs.unlinkSync(path.join(dir, f))
        fs.writeFileSync(path.join(dir, '20261201000001_motor_veza_aluminio.sql'), criarMotor(minimo))

        // 2. o resto, em lotes
        let seq = 10
        const total: Record<string, number> = {}
        for (const t of TABELAS) {
            const todas: unknown[] = junto[t.lista]
            total[t.lista] = todas.length
            const ja = t.lista === 'detalhes' ? 1 : t.lista === 'tempos' ? minimo.tempos.length : 0
            let acumulado = ja
            let pendentes = todas.slice(ja)
            let n = 0
            while (pendentes.length > 0) {
                let tam = 0
                let k = 0
                while (k < pendentes.length && (k === 0 || tam + JSON.stringify(pendentes[k]).length + 1 <= LIMITE_DO_LOTE)) tam += JSON.stringify(pendentes[k++]).length + 1
                const linhas = pendentes.slice(0, k)
                pendentes = pendentes.slice(k)
                acumulado += linhas.length
                n++
                const versao = `2026120100${String(seq).padStart(4, '0')}`
                fs.writeFileSync(path.join(dir, `${versao}_motor_veza_carga_${t.lista}_${n}.sql`), lote(versao, n, t.lista, t.tabela, t.tipos, linhas, acumulado))
                seq++
            }
        }
        expect(seq).toBeLessThan(50)
        fs.writeFileSync(path.join(dir, '20261201000050_motor_veza_conferencia.sql'), conferencia(total))
    }, 300000)
})
