// HARNESS das migrações 20261215000100 a 20261215000600 (83 tipologias da Linha 45 Euro Door que ficaram de fora do #532, em 6 lotes, com a leitura
// do WVetro de 14/12/2026). NÃO TOCA PRODUÇÃO: PGlite em memória com as tabelas do motor na estrutura de produção e as contagens do motor f0c69f9a
// medidas em 15/12/2026 (regras 5371, tipologias 170, detalhes 185, perfis 7135, insumos 3833, variáveis 1722, vidros 188, tempos 181, fórmulas 312). Casos:
//   (A) os 6 lotes em ordem: cada tabela soma o que a carga traz; as 83 com detalhe, tempo e regra de-para; a importação; o outro motor intacto;
//   (E) a leitura do WVetro: nenhum insumo cita CR ou MA; R com 200/350 kg e a ROL-19808 só com R=2; G com o reforço; P sem padrão;
//   (B) reaplicar aborta; (C) a contagem diferente da medida aborta; (D) uma das 83 já no motor aborta; (F) o lote 2 antes do 1 aborta.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/veza-euro-door-restantes/run.mjs
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const MIGS = fs.readdirSync(R + '/supabase/migrations').filter((f) => /^20261215000[1-6]00_veza_euro_door_lote_[1-6]\.sql$/.test(f)).sort().map((f) => R + '/supabase/migrations/' + f)
const M = 'f0c69f9a-a650-49d7-a430-0401bb72779f', OUTRO = '259035a9-0000-4000-8000-000000000000'
const exec = async (db, sql) => { try { return await db.exec(sql) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
const arq = (f) => fs.readFileSync(f, 'utf8').split(String.fromCharCode(13)).join('')
const q = async (db, s) => (await db.query(s)).rows
const DONO = 'tabela_id uuid, motor_id uuid REFERENCES orcamentista_motor(id) ON DELETE RESTRICT, CHECK (num_nonnulls(tabela_id, motor_id) = 1)'
const BASE = `
CREATE TABLE orcamentista_fornecedor (id uuid PRIMARY KEY, nome text NOT NULL);
CREATE TABLE orcamentista_motor (id uuid PRIMARY KEY, fornecedor_id uuid NOT NULL REFERENCES orcamentista_fornecedor(id), nome text NOT NULL, arquivado_em timestamptz);
CREATE TABLE orcamentista_motor_regra (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, codigo text NOT NULL, descricao text, segmento text, cor text, codigo_wvetro text, linha text, tipo text, eixo text, corte text, formula_medida text, formula_em_lh text, formula_qtde text, condicao text, obs text, tipologias text[] NOT NULL, ${DONO});
CREATE TABLE orcamentista_motor_tipologia (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tipologia text NOT NULL, linha text, n_regras integer NOT NULL CHECK (n_regras >= 0), n_condicionais integer NOT NULL CHECK (n_condicionais >= 0), variaveis text[] NOT NULL, tempo_fabricacao_min integer, tempo_origem text,
  CHECK ((tempo_fabricacao_min IS NULL AND tempo_origem IS NULL) OR (tempo_fabricacao_min > 0 AND tempo_origem = ANY (ARRAY['ESTIMADO','IMPORTADO']))), ${DONO});
CREATE UNIQUE INDEX ON orcamentista_motor_tipologia (motor_id, tipologia) WHERE motor_id IS NOT NULL;
CREATE TABLE orcamentista_motor_tipologia_detalhe (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tipologia text NOT NULL, linha text, descricao text NOT NULL, tipo text, larg_min_mm integer, larg_max_mm integer, alt_min_mm integer, alt_max_mm integer, fonte_limite text, n_perfis integer, n_vidros integer, n_insumos integer, atualizado_em timestamptz NOT NULL DEFAULT now(), ordem integer, ${DONO});
CREATE UNIQUE INDEX ON orcamentista_motor_tipologia_detalhe (motor_id, tipologia) WHERE motor_id IS NOT NULL;
CREATE UNIQUE INDEX ON orcamentista_motor_tipologia_detalhe (motor_id, tipologia, ordem) WHERE motor_id IS NOT NULL;
CREATE TABLE orcamentista_motor_perfil (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, ordem integer NOT NULL CHECK (ordem >= 2), linha text, tipologia text NOT NULL, perfil text, descricao text, corte text, qtd text, medida text, posicao text, esp_vidro text, condicao text, obs text, ${DONO});
CREATE UNIQUE INDEX ON orcamentista_motor_perfil (motor_id, tipologia, ordem) WHERE motor_id IS NOT NULL;
CREATE TABLE orcamentista_motor_insumo (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, ordem integer NOT NULL CHECK (ordem >= 2), linha text, tipologia text NOT NULL, insumo text, descricao text, qtd text, condicao text, obs text, esp_vidro text, ${DONO});
CREATE UNIQUE INDEX ON orcamentista_motor_insumo (motor_id, tipologia, ordem) WHERE motor_id IS NOT NULL;
CREATE TABLE orcamentista_motor_variavel (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, ordem integer NOT NULL CHECK (ordem >= 2), linha text, tipologia text NOT NULL, variavel text NOT NULL, descricao text, padrao text, min_max text, condicao text, opcoes text, condicao_opcoes text, ${DONO});
CREATE UNIQUE INDEX ON orcamentista_motor_variavel (motor_id, tipologia, ordem) WHERE motor_id IS NOT NULL;
CREATE UNIQUE INDEX ON orcamentista_motor_variavel (motor_id, tipologia, variavel) WHERE motor_id IS NOT NULL;
CREATE TABLE orcamentista_motor_vidro (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, ordem integer NOT NULL, linha text, tipologia text NOT NULL, vidro text, largura text, altura text, qtd text, fixacao text, condicao text, esp_vidro text, ${DONO});
CREATE TABLE orcamentista_motor_tipologia_tempo (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tipologia text NOT NULL, tempo_fabricacao_min integer NOT NULL CHECK (tempo_fabricacao_min > 0),
  tempo_origem text NOT NULL CHECK (tempo_origem = btrim(tempo_origem) AND char_length(tempo_origem) BETWEEN 1 AND 120), atualizado_por uuid, atualizado_em timestamptz NOT NULL DEFAULT now(), ${DONO});
CREATE TABLE orcamentista_motor_formula (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, ordem integer NOT NULL, linha text, tipologia text NOT NULL, variavel text NOT NULL, descricao text, formula text, ${DONO});
CREATE TABLE users (id uuid PRIMARY KEY, is_super_admin boolean, created_at timestamptz DEFAULT now());
INSERT INTO users VALUES ('99999999-9999-4999-8999-999999999999', true, now());
CREATE TABLE orcamentista_importacao (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tabela_id uuid, itens integer NOT NULL, regras integer NOT NULL, tipologias integer NOT NULL, cruzam integer NOT NULL, nao_cruzam integer NOT NULL, normalizados integer NOT NULL, avisos jsonb NOT NULL, motor_id uuid);
INSERT INTO orcamentista_fornecedor VALUES ('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'VEZA COMÉRCIO DE ALUMINIO LTDA'), ('11111111-1111-4111-8111-111111111111', 'Wolf');
INSERT INTO orcamentista_motor VALUES ('${M}', 'f78703a6-cb62-4bfe-b85f-401b3255ef20', 'VEZA Alumínio v2', NULL), ('822cd509-532a-4a6d-b250-1f34b05102c2', 'f78703a6-cb62-4bfe-b85f-401b3255ef20', 'VEZA Alumínio v1', NULL), ('${OUTRO}', '11111111-1111-4111-8111-111111111111', 'PVC', NULL);
`
const semear = (m, n) => `
INSERT INTO orcamentista_motor_regra (motor_id, codigo, tipologias) SELECT '${m}', 'X'||g, ARRAY['T'||(g%98)] FROM generate_series(1, ${n[0]}) g;
INSERT INTO orcamentista_motor_tipologia (motor_id, tipologia, n_regras, n_condicionais, variaveis) SELECT '${m}', 'T'||g, 1, 0, '{}' FROM generate_series(1, ${n[1]}) g;
INSERT INTO orcamentista_motor_tipologia_detalhe (motor_id, tipologia, descricao, ordem) SELECT '${m}', 'D'||g, 'x', 2 FROM generate_series(1, ${n[2]}) g;
INSERT INTO orcamentista_motor_perfil (motor_id, tipologia, ordem) SELECT '${m}', 'T1', g + 1 FROM generate_series(1, ${n[3]}) g;
INSERT INTO orcamentista_motor_insumo (motor_id, tipologia, ordem) SELECT '${m}', 'T1', g + 1 FROM generate_series(1, ${n[4]}) g;
INSERT INTO orcamentista_motor_variavel (motor_id, tipologia, ordem, variavel) SELECT '${m}', 'T1', g + 1, 'V'||g FROM generate_series(1, ${n[5]}) g;
INSERT INTO orcamentista_motor_vidro (motor_id, tipologia, ordem) SELECT '${m}', 'T1', g + 1 FROM generate_series(1, ${n[6]}) g;
INSERT INTO orcamentista_motor_tipologia_tempo (motor_id, tipologia, tempo_fabricacao_min, tempo_origem) SELECT '${m}', 'T'||g, 10, 'x' FROM generate_series(1, ${n[7]}) g;
INSERT INTO orcamentista_motor_formula (motor_id, tipologia, ordem, variavel) SELECT '${m}', 'T1', g + 1, 'F'||g FROM generate_series(1, ${n[8] ?? 0}) g;
INSERT INTO orcamentista_importacao (motor_id, itens, regras, tipologias, cruzam, nao_cruzam, normalizados, avisos) VALUES ('${m}', 0, ${n[0]}, ${n[1]}, 0, 0, 0, '[]');`
async function novo() {
    const db = new PGlite()
    await exec(db, BASE + semear(M, [5371, 170, 185, 7135, 3833, 1722, 188, 181, 312]) + semear(OUTRO, [10, 3, 3, 5, 5, 5, 2, 2]))
    return db
}
const TAB = ['regra', 'tipologia', 'tipologia_detalhe', 'perfil', 'insumo', 'variavel', 'vidro', 'tipologia_tempo']
const contagens = async (db, m) => Promise.all(TAB.map(async (t) => (await q(db, `select count(*)::int n from orcamentista_motor_${t} where motor_id='${m}'`))[0].n))
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }
const DEPOIS = [7024, 253, 268, 12461, 7060, 2727, 299, 264]

let db = await novo()
t(MIGS.length === 6, 'A0 as 6 migrações')
for (const [i, m] of MIGS.entries()) { try { await exec(db, arq(m)); t(true, `A1 aplica o lote ${i + 1}`) } catch (e) { t(false, `A1 lote ${i + 1}: ` + e.message) } }
t(JSON.stringify(await contagens(db, M)) === JSON.stringify(DEPOIS), 'A2 as contagens somadas: ' + JSON.stringify(await contagens(db, M)))
t(JSON.stringify(await contagens(db, OUTRO)) === JSON.stringify([10, 3, 3, 5, 5, 5, 2, 2]), 'A3 o outro motor não muda')
const det = await q(db, `select d.tipologia from orcamentista_motor_tipologia_detalhe d join orcamentista_motor_tipologia t on t.motor_id=d.motor_id and t.tipologia=d.tipologia
  join orcamentista_motor_tipologia_tempo tt on tt.motor_id=d.motor_id and tt.tipologia=d.tipologia where d.motor_id='${M}' and d.ordem >= 3000`)
t(det.length === 83, 'A4 as 83 com detalhe, tipologia e tempo: ' + det.length)
const sem = await q(db, `select d.tipologia from orcamentista_motor_tipologia_detalhe d where d.motor_id='${M}' and d.ordem >= 3000
  and not exists (select 1 from orcamentista_motor_regra r where r.motor_id=d.motor_id and r.tipologias @> ARRAY[d.tipologia])`)
t(sem.length === 0, 'A5 toda tipologia nova tem regra de-para: ' + sem.map((x) => x.tipologia).join(', '))
const imp = (await q(db, `select regras, tipologias from orcamentista_importacao where motor_id='${M}'`))[0]
t(imp.regras === 7024 && imp.tipologias === 253, 'A6 o registro da importação: ' + JSON.stringify(imp))
const novas = `select tipologia from orcamentista_motor_tipologia_detalhe where motor_id='${M}' and ordem >= 3000`
const crma = await q(db, `select count(*)::int n from orcamentista_motor_insumo where motor_id='${M}' and tipologia in (${novas}) and condicao ~ '\\m(CR|MA|NYL800|NYL900)\\s*='`)
t(crma[0].n === 0, 'E1 nenhum insumo condicionado a CR, MA, NYL800 ou NYL900')
const r = await q(db, `select distinct opcoes from orcamentista_motor_variavel where motor_id='${M}' and variavel='R' and tipologia in (${novas})`)
t(r.length === 1 && /200 KG/.test(r[0].opcoes) && /350 KG/.test(r[0].opcoes), 'E2 R: roldana 200/350 kg por folha')
const r2 = await q(db, `select distinct condicao from orcamentista_motor_insumo where motor_id='${M}' and insumo='ROL-19808' and tipologia in (${novas})`)
t(r2.length === 1 && r2[0].condicao === '(R=2)', 'E3 a ROL-19808 só com R=2')
const g = await q(db, `select tipologia, padrao, opcoes from orcamentista_motor_variavel where motor_id='${M}' and variavel='G' and tipologia in ('JC230','JC232','JC432','JCP310','JCP610','PCB310')`)
t(g.length === 6 && g.every((x) => x.padrao === '1' && /^1 = SEM REFORÇO\b/.test(x.opcoes) && /; 2 = COM REFORÇO MR-2100\b/.test(x.opcoes)), 'E4 o G com as opções do reforço (padrão 1, sem reforço) nas 6 em que o arquivo as punha no P')
const p = await q(db, `select tipologia, padrao, opcoes from orcamentista_motor_variavel where motor_id='${M}' and variavel='P' and tipologia in ('JC230','JC232','JC432','JCP310','JCP610','PCB310')`)
t(p.length === 6 && p.every((x) => x.padrao === null && x.opcoes === null), 'E5 o P é a altura digitada, sem padrão')
try { await exec(db, arq(MIGS[0])); t(false, 'B1') } catch (e) { t(/ja estao no motor/.test(e.message), 'B1 reaplicar o lote 1 aborta') }
t((await contagens(db, M))[0] === 7024, 'B2 nada mudou')

db = await novo()
await db.exec(`insert into orcamentista_motor_insumo (motor_id, tipologia, ordem) values ('${M}', 'T2', 2)`)
try { await exec(db, arq(MIGS[0])); t(false, 'C1') } catch (e) { t(/insumos tem 3834 linhas/.test(e.message), 'C1 contagem diferente da medida aborta') }
t((await contagens(db, M))[0] === 5371, 'C2 nada gravado')

db = await novo()
await db.exec(`insert into orcamentista_motor_tipologia_detalhe (motor_id, tipologia, descricao, ordem) values ('${M}', 'JC230', 'x', 9)`)
try { await exec(db, arq(MIGS[0])); t(false, 'D1') } catch (e) { t(/ja estao no motor/.test(e.message), 'D1 uma das do lote 1 já no motor: aborta') }

db = await novo()
try { await exec(db, arq(MIGS[1])); t(false, 'F1') } catch (e) { t(/guarda: regras tem 5371 linhas/.test(e.message), 'F1 o lote 2 antes do 1 aborta') }
t((await contagens(db, M))[0] === 5371, 'F2 nada gravado')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
