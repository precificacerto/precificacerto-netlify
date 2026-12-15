// HARNESS da migração 20261215000700 (a condição do PAR4265N da PCT406: "(PVV-0)" → "(PVV=0)"). NÃO TOCA PRODUÇÃO: PGlite em memória com a
// tabela de insumos do motor e as duas linhas como estão em produção em 15/12/2026 (PCT406 e PCT406CT), e a mesma linha num outro motor. Casos:
//   (A) aplica: a PCT406 fica com "(PVV=0)", a PCT406CT e o outro motor não mudam; (B) reaplicar aborta e não muda nada;
//   (C) uma segunda "(PVV-0)" no motor aborta sem gravar.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/pct406-condicao-pvv/run.mjs
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const SQL = fs.readFileSync(R + '/supabase/migrations/20261215000700_pct406_condicao_pvv.sql', 'utf8')
const M = 'f0c69f9a-a650-49d7-a430-0401bb72779f', OUTRO = '259035a9-0000-4000-8000-000000000000'
const exec = async (db, sql) => { try { return await db.exec(sql) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
const q = async (db, s) => (await db.query(s)).rows
async function novo() {
    const db = new PGlite()
    await db.exec(`
CREATE TABLE orcamentista_fornecedor (id uuid PRIMARY KEY, nome text NOT NULL);
CREATE TABLE orcamentista_motor (id uuid PRIMARY KEY, fornecedor_id uuid NOT NULL REFERENCES orcamentista_fornecedor(id), nome text NOT NULL, arquivado_em timestamptz);
CREATE TABLE orcamentista_motor_insumo (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, ordem integer NOT NULL, linha text, tipologia text NOT NULL, insumo text, descricao text, qtd text, condicao text, obs text, esp_vidro text, motor_id uuid);
INSERT INTO orcamentista_fornecedor VALUES ('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'VEZA COMÉRCIO DE ALUMINIO LTDA'), ('11111111-1111-4111-8111-111111111111', 'Wolf');
INSERT INTO orcamentista_motor VALUES ('${M}', 'f78703a6-cb62-4bfe-b85f-401b3255ef20', 'VEZA Alumínio v2', NULL), ('${OUTRO}', '11111111-1111-4111-8111-111111111111', 'PVC', NULL);
INSERT INTO orcamentista_motor_insumo (motor_id, tipologia, insumo, qtd, condicao, ordem) VALUES
 ('${M}', 'PCT406', 'PAR4265N', '20', '(PVV-0)', 26), ('${M}', 'PCT406CT', 'PAR4265N', '20', '(PVV=0)', 26), ('${OUTRO}', 'PCT406', 'PAR4265N', '20', '(PVV-0)', 26);`)
    return db
}
const estado = async (db) => JSON.stringify(await q(db, `select motor_id, tipologia, condicao from orcamentista_motor_insumo order by motor_id, tipologia`))
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }

let db = await novo()
try { await exec(db, SQL); t(true, 'A1 aplica') } catch (e) { t(false, 'A1 ' + e.message) }
const c = Object.fromEntries((await q(db, `select tipologia, condicao from orcamentista_motor_insumo where motor_id='${M}'`)).map((x) => [x.tipologia, x.condicao]))
t(c.PCT406 === '(PVV=0)', 'A2 a PCT406 com (PVV=0)')
t(c.PCT406CT === '(PVV=0)', 'A3 a PCT406CT não muda')
t((await q(db, `select condicao from orcamentista_motor_insumo where motor_id='${OUTRO}'`))[0].condicao === '(PVV-0)', 'A4 o outro motor não muda')
const antes = await estado(db)
try { await exec(db, SQL); t(false, 'B1') } catch (e) { t(/0 linhas com "\(PVV-0\)"/.test(e.message), 'B1 reaplicar aborta') }
t((await estado(db)) === antes, 'B2 nada mudou')

db = await novo()
await db.exec(`insert into orcamentista_motor_insumo (motor_id, tipologia, insumo, qtd, condicao, ordem) values ('${M}', 'PCT999', 'X', '1', '(PVV-0)', 2)`)
const antesC = await estado(db)
try { await exec(db, SQL); t(false, 'C1') } catch (e) { t(/2 linhas com "\(PVV-0\)"/.test(e.message), 'C1 uma segunda (PVV-0) aborta') }
t((await estado(db)) === antesC, 'C2 nada gravado')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
