/**
 * @jest-environment node
 */
/**
 * 0094 — GERADOR (não é portão): lê os 12 arquivos do Motor Alumínio VEZA com o MESMO leitor da importação (`lerArquivoDoMotor`), junta numa
 * carga só e escreve as duas migrações (a carga e a ligação à família). Só roda com GERAR_VEZA=1 e VEZA_DIR=<pasta dos .xlsx>; sem isso, o jest o pula.
 * Reaproveita a função do banco `superadmin_criar_motor` (a mesma do catálogo de motores), então grava as mesmas tabelas e o mesmo registro de importação.
 */
import fs from 'node:fs'
import path from 'node:path'
import { lerArquivoDoMotor, montarPayloadDoMotor } from '@/utils/atendimentos-ia-importacao'
import { mapearCoresDoMotorVeza, renomearVariavelComAcento } from '@/lib/atendimentos-ia/motor-veza-aluminio'

const roda = process.env.GERAR_VEZA === '1' ? describe : describe.skip

const FORNECEDOR_VEZA = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
const SUPER_ADMIN = '7a32fbd1-2b58-4e12-89f1-6604d086f1a0'
const NOME_DO_MOTOR = 'VEZA Alumínio rev 2026-12-01'
const ARQUIVO = 'Motor_VEZA_Aluminio_rev2026-12-01.zip'
const ASCII = (s: string) => s.replace(/[\u0080-￿]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
const semNulos = (v: unknown): unknown => (Array.isArray(v) ? v.map(semNulos) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, semNulos(x)])) : v)

roda('gerar motor VEZA', () => {
    it('lê os 12 arquivos, junta e escreve as migrações', async () => {
        const dir = process.env.VEZA_DIR as string
        const saida = process.env.VEZA_SAIDA || path.join(__dirname, '../../../supabase/migrations')
        const arquivos = fs.readdirSync(dir).filter((f) => f.endsWith('.xlsx')).sort()
        expect(arquivos.length).toBe(12)
        const juntos: Record<string, any[]> = {}
        let normalizados = 0
        let otimizacao: any[] | null = null
        for (const nome of arquivos) {
            const r = await lerArquivoDoMotor({ nome, bytes: new Uint8Array(fs.readFileSync(path.join(dir, nome))) })
            if (r.ok === false) throw new Error(r.erro)
            const p = montarPayloadDoMotor(r) as Record<string, any>
            normalizados += p.contagens.normalizados
            for (const [k, v] of Object.entries(p)) {
                if (!Array.isArray(v)) continue
                if (k === 'otimizacao') { // parâmetro do FORNECEDOR: os 12 trazem os mesmos 7; entra uma vez (índice único por motor)
                    if (otimizacao === null) otimizacao = v
                    else expect(JSON.stringify(v.map((o: any) => [o.parametro, o.valor]))).toBe(JSON.stringify(otimizacao.map((o: any) => [o.parametro, o.valor])))
                    continue
                }
                ;(juntos[k] ||= []).push(...v)
            }
        }
        juntos.otimizacao = otimizacao as any[]
        // as 113 tipologias não se repetem entre as linhas (medido): o índice único (motor, tipologia, ordem) fecha
        const tips = juntos.detalhes.map((d) => d.tipologia)
        expect(new Set(tips).size).toBe(tips.length)
        // item 3 do pedido (cores) e item 4 (a variável com acento)
        juntos.variaveis_da_tipologia = mapearCoresDoMotorVeza(juntos.variaveis_da_tipologia)
        for (const k of ['regras', 'perfis', 'vidros', 'insumos', 'baguetes']) juntos[k] = renomearVariavelComAcento(juntos[k])
        const contagens = { regras: juntos.regras.length, tipologias: juntos.tipologias.length, normalizados }
        const payload = semNulos({ ...juntos, contagens })
        const json = ASCII(JSON.stringify(payload))
        expect(json.includes('$json$')).toBe(false)
        const n: Record<string, number> = Object.fromEntries(Object.entries(juntos).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length]))
        const esperado = `regras ${n.regras}, tipologias ${n.tipologias}, formulas ${n.formulas}, detalhes ${n.detalhes}, formulas_da_tipologia ${n.formulas_da_tipologia}, perfis ${n.perfis}, vidros ${n.vidros}, baguetes ${n.baguetes}, insumos ${n.insumos}, variaveis ${n.variaveis_da_tipologia}, validacoes ${n.validacoes}, otimizacao ${n.otimizacao}, tempos ${n.tempos}`
        const linhasDoVerifica = [
            ['regras', n.regras], ['tipologias', n.tipologias], ['formulas', n.formulas], ['detalhes', n.detalhes], ['formulas_da_tipologia', n.formulas_da_tipologia], ['perfis', n.perfis],
            ['vidros', n.vidros], ['baguetes', n.baguetes], ['insumos', n.insumos], ['variaveis_da_tipologia', n.variaveis_da_tipologia], ['validacoes', n.validacoes],
            ['otimizacao', n.otimizacao], ['tempos', n.tempos],
        ].map(([k, v]) => `  IF coalesce((v->>'${k}')::integer, -1) <> ${v} THEN RAISE EXCEPTION 'verificacao: ${k} gravado % <> ${v}', v->>'${k}'; END IF;`).join('\n')
        const sql1 = `-- 20261201000001_motor_veza_aluminio.sql
--
-- 0094 (dono do produto, 01/12/2026): carga do MOTOR ALUMINIO VEZA v1, rev 2026-12-01 (12 linhas: ACOPLE, BELISSIMA 40, BELISSIMA 65, LINHA 25, LINHA 30, LINHA 42,
-- MAXIM-AR BELISSIMA, MINIMALISTA, PORTOES, REVESTIMENTO, ROMANA 60, ROMANA 80), num motor so, da familia ALUMINIO. So INSERT: nada do motor PVC e alterado.
-- Os 12 arquivos foram lidos pelo MESMO leitor da importacao (lerArquivoDoMotor) e gravados pela MESMA funcao do catalogo de motores (superadmin_criar_motor),
-- que escreve as nove abas por motor_id e o registro da importacao. O arquivo do motor nao esta no Storage: o caminho e so o nome de registro.
-- Tratamentos do pedido: (3) nomes de cor das opcoes de variavel levados aos tratamentos da familia; (4) a variavel com acento ESPACOENTRERIPADO, que as formulas de
-- RP-043/RP-044 (RIPADO 2 /VEZA) usam, vira a sigla EER (a variavel cadastrada, "ESPACO ENTRE RIPADO"). Payload: ${esperado}.
-- Pressupoe: fornecedor VEZA ${FORNECEDOR_VEZA}, categoria PERFIL, familia ALUMINIO e o super admin ${SUPER_ADMIN}.
-- ASCII puro (os acentos vao como escapes \\uXXXX do JSON).
BEGIN;

DO $guarda$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_fornecedor WHERE id = '${FORNECEDOR_VEZA}') THEN RAISE EXCEPTION 'guarda: fornecedor VEZA nao existe (banco errado?)'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_categoria_catalogo WHERE chave = 'PERFIL') THEN RAISE EXCEPTION 'guarda: categoria PERFIL nao existe'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_familia_catalogo WHERE chave = 'ALUMINIO') THEN RAISE EXCEPTION 'guarda: familia ALUMINIO nao existe'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = '${SUPER_ADMIN}' AND is_super_admin IS TRUE) THEN RAISE EXCEPTION 'guarda: o autor nao e super admin'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_motor WHERE fornecedor_id = '${FORNECEDOR_VEZA}' AND nome = U&'${ASCII(NOME_DO_MOTOR).replace(/\\u00ed/g, '\\00ED')}') THEN RAISE EXCEPTION 'guarda: o motor VEZA ja existe (carga ja aplicada)'; END IF;
END
$guarda$;

DO $carga$
DECLARE
  v jsonb;
BEGIN
  v := public.superadmin_criar_motor(
    '${SUPER_ADMIN}'::uuid,
    '${FORNECEDOR_VEZA}'::uuid,
    'PERFIL',
    ARRAY['ALUMINIO']::text[],
    U&'${ASCII(NOME_DO_MOTOR).replace(/\\u00ed/g, '\\00ED')}',
    '${FORNECEDOR_VEZA}/motor/${ARQUIVO}',
    '${ARQUIVO}',
    $json$${json}$json$::jsonb
  );
${linhasDoVerifica.replace(/v->>/g, "v->>")}
  IF (v->>'motor_id') IS NULL THEN RAISE EXCEPTION 'verificacao: sem motor_id'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_familia WHERE motor_id = (v->>'motor_id')::uuid AND familia = 'ALUMINIO') <> 1 THEN
    RAISE EXCEPTION 'verificacao: o motor nao ficou ligado a familia ALUMINIO';
  END IF;
END
$carga$;

DO $verifica$
DECLARE
  m uuid;
BEGIN
  SELECT id INTO m FROM public.orcamentista_motor WHERE fornecedor_id = '${FORNECEDOR_VEZA}' AND nome = U&'${ASCII(NOME_DO_MOTOR).replace(/\\u00ed/g, '\\00ED')}' AND arquivado_em IS NULL;
  IF m IS NULL THEN RAISE EXCEPTION 'verificacao: motor VEZA nao encontrado'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_perfil WHERE motor_id = m) <> ${n.perfis} THEN RAISE EXCEPTION 'verificacao: perfis do motor <> ${n.perfis}'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = m) <> ${n.detalhes} THEN RAISE EXCEPTION 'verificacao: detalhes do motor <> ${n.detalhes}'; END IF;
  IF (SELECT count(*) FROM public.orcamentista_motor_variavel WHERE motor_id = m AND variavel = 'EER') < 1 THEN RAISE EXCEPTION 'verificacao: a variavel EER nao entrou'; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_motor_perfil WHERE motor_id = m AND qtd ~ '[^ -~]') THEN RAISE EXCEPTION 'verificacao: ainda ha formula de quantidade com caractere fora do ASCII'; END IF;
END
$verifica$;

COMMIT;
`
        fs.writeFileSync(path.join(saida, '20261201000001_motor_veza_aluminio.sql'), sql1)
        const sql2 = `-- 20261201000002_liga_motor_veza_a_familia_aluminio.sql
--
-- 0094 (dono do produto, 01/12/2026), item 2: liga o motor VEZA Aluminio as etapas 1 e 2 da familia ALUMINIO do tenant De Paula (20e08592-f957-4e72-b7eb-251387e34eb9):
-- motor_id = o motor da 20261201000001 e motor_familia_exigida = 'ALUMINIO'. So UPDATE nessas duas linhas (as etapas ja existem, medidas em 01/12/2026 com motor_id nulo);
-- nada e apagado. Pressupoe a 20261201000001.
BEGIN;

DO $guarda$
DECLARE
  n integer;
  m integer;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_familia_etapa
   WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND familia = 'ALUMINIO' AND numero IN (1, 2) AND motor_id IS NULL;
  IF n <> 2 THEN RAISE EXCEPTION 'guarda: esperava as etapas 1 e 2 da familia ALUMINIO sem motor, achei % (dado ja mudou?)', n; END IF;
  SELECT count(*) INTO m FROM public.orcamentista_motor WHERE fornecedor_id = '${FORNECEDOR_VEZA}' AND nome = U&'${ASCII(NOME_DO_MOTOR).replace(/\\u00ed/g, '\\00ED')}' AND arquivado_em IS NULL;
  IF m <> 1 THEN RAISE EXCEPTION 'guarda: o motor VEZA nao esta no banco (aplique a 20261201000001 antes)'; END IF;
END
$guarda$;

UPDATE public.orcamentista_familia_etapa e
   SET motor_id = m.id, motor_familia_exigida = 'ALUMINIO'
  FROM public.orcamentista_motor m
 WHERE m.fornecedor_id = '${FORNECEDOR_VEZA}' AND m.nome = U&'${ASCII(NOME_DO_MOTOR).replace(/\\u00ed/g, '\\00ED')}' AND m.arquivado_em IS NULL
   AND e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.familia = 'ALUMINIO' AND e.numero IN (1, 2) AND e.motor_id IS NULL;

DO $verifica$
DECLARE
  n integer;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_familia_etapa e JOIN public.orcamentista_motor m ON m.id = e.motor_id
   WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.familia = 'ALUMINIO' AND e.numero IN (1, 2)
     AND e.motor_familia_exigida = 'ALUMINIO' AND m.fornecedor_id = '${FORNECEDOR_VEZA}';
  IF n <> 2 THEN RAISE EXCEPTION 'verificacao: as duas etapas deviam apontar o motor VEZA, apontam %', n; END IF;
END
$verifica$;

COMMIT;
`
        fs.writeFileSync(path.join(saida, '20261201000002_liga_motor_veza_a_familia_aluminio.sql'), sql2)
        fs.writeFileSync('/tmp/veza/n.json', JSON.stringify(n))
    }, 300000)
})
