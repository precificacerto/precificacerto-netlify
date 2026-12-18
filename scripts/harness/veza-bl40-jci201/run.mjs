// HARNESS da migração 20261218000100 (a BL40-JCI201 completa). NÃO TOCA PRODUÇÃO: PGlite em memória com as tabelas do motor na estrutura de produção,
// as contagens do motor f0c69f9a medidas em 18/12/2026 (regras 8143, tipologias 271, detalhes 286, perfis 13653, insumos 7507, variáveis 2908, vidros
// 327, tempos 282, fórmulas 336; organograma da VEZA 271) e a CASCA da BL40-JCI201 como está (o detalhe 0/0/0, 2200 x 1690, as 10 variáveis). Casos:
//   (A) aplica: as contagens somadas; a lista, a série 40, o organograma, as opções de M e P só com a 1, o detalhe com 19/1/24, a importação;
//   (B) reaplicar aborta; (C) contagem diferente aborta; (D) a casca com outro detalhe aborta; (E) as opções de M já mudadas abortam;
//   (F) a tipologia já no organograma aborta; (G) o motor com outro nome aborta.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/veza-bl40-jci201/run.mjs
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const MIG = process.env.MIGRACAO || R + '/supabase/migrations/20261218000100_veza_bl40_jci201.sql'
const M = 'f0c69f9a-a650-49d7-a430-0401bb72779f', OUTRO = '259035a9-0000-4000-8000-000000000000', VEZA = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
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
ALTER TABLE orcamentista_motor_tipologia ADD COLUMN serie text GENERATED ALWAYS AS (
  substring(CASE WHEN position(' |' in btrim(linha)) > 0 THEN btrim(substr(btrim(linha), position(' |' in btrim(linha)) + 2)) ELSE btrim(linha) END from '^.*\\S\\s+(\\d+)$')) STORED;
CREATE UNIQUE INDEX ON orcamentista_motor_tipologia (motor_id, tipologia) WHERE motor_id IS NOT NULL;
CREATE TABLE orcamentista_fornecedor_tipologia (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, fornecedor_id uuid NOT NULL REFERENCES orcamentista_fornecedor(id), linha text NOT NULL, serie text NOT NULL, tipologia text NOT NULL, rotulo text NOT NULL,
  CONSTRAINT forma CHECK (linha = btrim(linha) AND char_length(linha) BETWEEN 1 AND 80 AND serie = btrim(serie) AND char_length(serie) BETWEEN 1 AND 80 AND tipologia = btrim(tipologia) AND char_length(tipologia) BETWEEN 1 AND 200 AND rotulo = btrim(rotulo) AND char_length(rotulo) BETWEEN 1 AND 400),
  UNIQUE (fornecedor_id, tipologia), UNIQUE (fornecedor_id, rotulo));
CREATE TABLE orcamentista_motor_tipologia_detalhe (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tipologia text NOT NULL, linha text, descricao text NOT NULL, tipo text, larg_min_mm integer, larg_max_mm integer, alt_min_mm integer, alt_max_mm integer, fonte_limite text, n_perfis integer, n_vidros integer, n_insumos integer, atualizado_em timestamptz NOT NULL DEFAULT now(), ordem integer, ${DONO});
CREATE UNIQUE INDEX ON orcamentista_motor_tipologia_detalhe (motor_id, tipologia) WHERE motor_id IS NOT NULL;
CREATE UNIQUE INDEX ON orcamentista_motor_tipologia_detalhe (motor_id, tipologia, ordem) WHERE motor_id IS NOT NULL;
CREATE TABLE orcamentista_motor_perfil (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, ordem integer NOT NULL CHECK (ordem >= 2), linha text, tipologia text NOT NULL, perfil text, descricao text, corte text, qtd text, medida text, posicao text, esp_vidro text, condicao text, obs text, cor_fixa text, ${DONO});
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
INSERT INTO orcamentista_motor VALUES ('${M}', 'f78703a6-cb62-4bfe-b85f-401b3255ef20', 'VEZA Alumínio', NULL), ('822cd509-532a-4a6d-b250-1f34b05102c2', 'f78703a6-cb62-4bfe-b85f-401b3255ef20', 'VEZA Alumínio v1', NULL), ('${OUTRO}', '11111111-1111-4111-8111-111111111111', 'PVC', NULL);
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
INSERT INTO orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) SELECT '${VEZA}', 'L', 'S', 'O'||g||'${m}', 'R'||g||'${m}' FROM generate_series(1, ${n[9] ?? 0}) g;
INSERT INTO orcamentista_importacao (motor_id, itens, regras, tipologias, cruzam, nao_cruzam, normalizados, avisos) VALUES ('${m}', 0, ${n[0]}, ${n[1]}, 0, 0, 0, '[]');`
const CASCA = `
INSERT INTO orcamentista_motor_tipologia_detalhe (motor_id, tipologia, linha, descricao, tipo, larg_max_mm, alt_max_mm, n_perfis, n_vidros, n_insumos, ordem)
  VALUES ('${M}', 'BL40-JCI201', 'VEZA | BELÍSSIMA 40', 'JANELA INTEGRADA DUPLA 02 FOLHAS DE CORRER - BELÍSSIMA 40', 'Janela de correr', 2200, 1690, 0, 0, 0, 4);
INSERT INTO orcamentista_motor_variavel (motor_id, tipologia, ordem, variavel, padrao, condicao, opcoes) VALUES
  ('${M}', 'BL40-JCI201', 19, 'B', '1', 'sempre', '1 = RO-014 [1]'), ('${M}', 'BL40-JCI201', 20, 'C', '1', 'sempre', '1 = SU-102 (PARA VIDRO ATÉ 6MM) [1]'),
  ('${M}', 'BL40-JCI201', 21, 'M', '1', 'sempre', '1 = COM 02 RECOLHEDORES [1]; 2 = COM 1 MOTOR [2]'),
  ('${M}', 'BL40-JCI201', 22, 'P', '1', 'sempre', '1 = CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM) [1]; 2 = CAIXA 210 MM [2]'),
  ('${M}', 'BL40-JCI201', 23, 'TI', '1', 'sempre', '1 = TAMPÁ REDONDA [1]'), ('${M}', 'BL40-JCI201', 24, 'FEL', '5', 'sempre', NULL),
  ('${M}', 'BL40-JCI201', 25, 'FEH', '4', 'sempre', NULL), ('${M}', 'BL40-JCI201', 26, 'A', '1', 'CMM=1', NULL),
  ('${M}', 'BL40-JCI201', 27, 'Mh', '1', 'sempre', NULL), ('${M}', 'BL40-JCI201', 28, 'Mv', '1', 'sempre', NULL);`
// a casca já conta nas contagens medidas: os seeds genéricos levam uma linha a menos no detalhe e dez a menos nas variáveis
async function novo() {
    const db = new PGlite()
    await exec(db, BASE + semear(M, [8143, 271, 285, 13653, 7507, 2898, 327, 282, 336, 271]) + semear(OUTRO, [10, 3, 3, 5, 5, 5, 2, 2]) + CASCA)
    return db
}
const TAB = ['regra', 'tipologia', 'tipologia_detalhe', 'perfil', 'insumo', 'variavel', 'vidro', 'tipologia_tempo', 'formula']
const contagens = async (db, m) => Promise.all(TAB.map(async (t) => (await q(db, `select count(*)::int n from orcamentista_motor_${t} where motor_id='${m}'`))[0].n))
const organograma = async (db) => (await q(db, `select count(*)::int n from orcamentista_fornecedor_tipologia where fornecedor_id='${VEZA}'`))[0].n
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }
const DEPOIS = [8162, 272, 286, 13672, 7531, 2909, 328, 282, 336]

let db = await novo()
t(JSON.stringify(await contagens(db, M)) === JSON.stringify([8143, 271, 286, 13653, 7507, 2908, 327, 282, 336]), 'A0 o estado medido: ' + JSON.stringify(await contagens(db, M)))
try { await exec(db, arq(MIG)); t(true, 'A1 aplica') } catch (e) { t(false, 'A1 ' + e.message) }
t(JSON.stringify(await contagens(db, M)) === JSON.stringify(DEPOIS), 'A2 as contagens somadas: ' + JSON.stringify(await contagens(db, M)))
t(JSON.stringify(await contagens(db, OUTRO)) === JSON.stringify([10, 3, 3, 5, 5, 5, 2, 2, 0]), 'A3 o outro motor não muda')
t((await q(db, `select serie from orcamentista_motor_tipologia where motor_id='${M}' and tipologia='BL40-JCI201'`))[0]?.serie === '40', 'A4 na lista, série 40')
t(await organograma(db) === 272 && (await q(db, `select 1 from orcamentista_fornecedor_tipologia where tipologia='BL40-JCI201' and linha='LINHA 25 (BELÍSSIMA)' and serie='40'`)).length === 1, 'A5 o organograma')
const op = (await q(db, `select variavel, opcoes from orcamentista_motor_variavel where motor_id='${M}' and tipologia='BL40-JCI201' and variavel in ('M','P') order by 1`)).map((x) => x.opcoes)
t(JSON.stringify(op) === JSON.stringify(['1 = COM 02 RECOLHEDORES [1]', '1 = CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM) [1]']), 'A6 M e P só com a 1: ' + JSON.stringify(op))
const det = (await q(db, `select n_perfis, n_vidros, n_insumos, larg_max_mm, alt_max_mm from orcamentista_motor_tipologia_detalhe where motor_id='${M}' and tipologia='BL40-JCI201'`))[0]
t(JSON.stringify(det) === JSON.stringify({ n_perfis: 19, n_vidros: 1, n_insumos: 24, larg_max_mm: 2200, alt_max_mm: 1690 }), 'A7 o detalhe: ' + JSON.stringify(det))
const imp = (await q(db, `select regras, tipologias from orcamentista_importacao where motor_id='${M}'`))[0]
t(imp.regras === 8162 && imp.tipologias === 272, 'A8 a importação: ' + JSON.stringify(imp))
try { await exec(db, arq(MIG)); t(false, 'B1') } catch (e) { t(/nao e a casca medida/.test(e.message), 'B1 reaplicar aborta: ' + e.message.slice(0, 80)) }
t((await contagens(db, M))[0] === 8162, 'B2 nada mudou')

db = await novo()
await db.exec(`insert into orcamentista_motor_insumo (motor_id, tipologia, ordem) values ('${M}', 'T2', 2)`)
try { await exec(db, arq(MIG)); t(false, 'C1') } catch (e) { t(/insumos tem 7508 linhas/.test(e.message), 'C1 contagem diferente aborta') }
t((await contagens(db, M))[0] === 8143, 'C2 nada gravado')

db = await novo()
await db.exec(`update orcamentista_motor_tipologia_detalhe set n_perfis = 51 where motor_id='${M}' and tipologia='BL40-JCI201'`)
try { await exec(db, arq(MIG)); t(false, 'D1') } catch (e) { t(/nao e a casca medida/.test(e.message), 'D1 a casca com outro detalhe aborta') }

db = await novo()
await db.exec(`update orcamentista_motor_variavel set opcoes = '1 = COM 02 RECOLHEDORES [1]' where motor_id='${M}' and tipologia='BL40-JCI201' and variavel='M'`)
try { await exec(db, arq(MIG)); t(false, 'E1') } catch (e) { t(/as opcoes de M ou de P/.test(e.message), 'E1 as opções já mudadas abortam') }

db = await novo()
await db.exec(`insert into orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) values ('${VEZA}', 'L', '40', 'BL40-JCI201', 'x')`)
try { await exec(db, arq(MIG)); t(false, 'F1') } catch (e) { t(/ja tem 1 linhas/.test(e.message), 'F1 já no organograma aborta') }
t((await contagens(db, M))[0] === 8143, 'F2 nada gravado')

db = await novo()
await db.exec(`update orcamentista_motor set nome = 'VEZA Alumínio v2' where id = '${M}'`)
try { await exec(db, arq(MIG)); t(false, 'G1') } catch (e) { t(/nao foi achado ativo/.test(e.message), 'G1 o motor com outro nome aborta') }
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
