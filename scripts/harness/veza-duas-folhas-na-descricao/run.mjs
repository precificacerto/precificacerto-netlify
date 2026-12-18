// HARNESS da migração 20261218000200 ("02 FOLHAS" na descrição da L30-PG203CL e da L42-PG201ST). NÃO TOCA PRODUÇÃO: PGlite em memória com o motor,
// o detalhe (286 linhas no f0c69f9a, como medido em 18/12/2026) e o organograma da VEZA (272), as duas tipologias com o texto medido. Casos:
//   (A) aplica: as quatro linhas com o texto novo, as contagens iguais, o motor v1 intocado; (B) reaplicar passa sem gravar;
//   (C) uma descrição diferente da medida aborta; (D) o motor arquivado aborta; (E) metade aplicada aborta.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/veza-duas-folhas-na-descricao/run.mjs
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const MIG = fs.readFileSync(process.env.MIGRACAO || R + '/supabase/migrations/20261218000200_veza_duas_folhas_na_descricao.sql', 'utf8')
const M = 'f0c69f9a-a650-49d7-a430-0401bb72779f', V1 = '822cd509-532a-4a6d-b250-1f34b05102c2', VEZA = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
const BASE = `
CREATE TABLE orcamentista_fornecedor (id uuid PRIMARY KEY, nome text NOT NULL);
CREATE TABLE orcamentista_motor (id uuid PRIMARY KEY, fornecedor_id uuid NOT NULL REFERENCES orcamentista_fornecedor(id), nome text NOT NULL, arquivado_em timestamptz);
CREATE TABLE orcamentista_motor_tipologia_detalhe (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tipologia text NOT NULL, descricao text NOT NULL, atualizado_em timestamptz NOT NULL DEFAULT now(), motor_id uuid REFERENCES orcamentista_motor(id));
CREATE UNIQUE INDEX ON orcamentista_motor_tipologia_detalhe (motor_id, tipologia);
CREATE TABLE orcamentista_fornecedor_tipologia (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, fornecedor_id uuid NOT NULL REFERENCES orcamentista_fornecedor(id), linha text NOT NULL, serie text NOT NULL, tipologia text NOT NULL, rotulo text NOT NULL,
  CHECK (rotulo = btrim(rotulo) AND char_length(rotulo) BETWEEN 1 AND 400), UNIQUE (fornecedor_id, tipologia), UNIQUE (fornecedor_id, rotulo));
INSERT INTO orcamentista_fornecedor VALUES ('${VEZA}', 'VEZA COMÉRCIO DE ALUMINIO LTDA');
INSERT INTO orcamentista_motor VALUES ('${M}', '${VEZA}', 'VEZA Alumínio', NULL), ('${V1}', '${VEZA}', 'VEZA Alumínio v1', NULL);
INSERT INTO orcamentista_motor_tipologia_detalhe (motor_id, tipologia, descricao) SELECT '${M}', 'D'||g, 'x' FROM generate_series(1, 284) g;
INSERT INTO orcamentista_motor_tipologia_detalhe (motor_id, tipologia, descricao) VALUES
  ('${M}', 'L30-PG203CL', 'PORTA DE GIRO COM LAMBRI LB-020 - LINHA 30'), ('${M}', 'L42-PG201ST', 'PORTA DE GIRO PARA VIDRO SEM TRAVESSA - LINHA 42'),
  ('${V1}', 'L30-PG203CL', 'PORTA DE GIRO COM LAMBRI LB-020 - LINHA 30');
INSERT INTO orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) SELECT '${VEZA}', 'L', 'S', 'O'||g, 'r'||g FROM generate_series(1, 270) g;
INSERT INTO orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo) VALUES
  ('${VEZA}', 'LINHA 30', '100', 'L30-PG203CL', 'PORTA DE GIRO COM LAMBRI LB-020 - LINHA 30 — L30-PG203CL'),
  ('${VEZA}', 'LINHA 42', '100', 'L42-PG201ST', 'PORTA DE GIRO PARA VIDRO SEM TRAVESSA - LINHA 42 — L42-PG201ST');
`
let ok = 0, falhas = 0
const caso = async (nome, fn) => { try { await fn(); ok += 1; console.log('ok  ', nome) } catch (e) { falhas += 1; console.log('FALHA', nome, '—', e.message) } }
const novo = async (extra = '') => { const db = new PGlite(); await db.exec(BASE + extra); return db }
const aborta = async (db, trecho) => {
  try { await db.exec(MIG) } catch (e) { await db.exec('ROLLBACK').catch(() => {}); if (!e.message.includes(trecho)) throw new Error(`abortou com outra frase: ${e.message}`); return }
  throw new Error('não abortou')
}
const q = async (db, s) => (await db.query(s)).rows
await caso('(A) aplica: as quatro com o texto novo, as contagens iguais, o v1 intocado', async () => {
  const db = await novo(); await db.exec(MIG)
  const d = await q(db, `SELECT tipologia, descricao FROM orcamentista_motor_tipologia_detalhe WHERE motor_id = '${M}' AND tipologia LIKE 'L%' ORDER BY 1`)
  if (JSON.stringify(d) !== JSON.stringify([{ tipologia: 'L30-PG203CL', descricao: 'PORTA DE GIRO 02 FOLHAS COM LAMBRI LB-020 - LINHA 30' }, { tipologia: 'L42-PG201ST', descricao: 'PORTA DE GIRO 02 FOLHAS PARA VIDRO SEM TRAVESSA - LINHA 42' }])) throw new Error(JSON.stringify(d))
  const o = await q(db, `SELECT rotulo FROM orcamentista_fornecedor_tipologia WHERE tipologia LIKE 'L%' ORDER BY 1`)
  if (o.map((x) => x.rotulo).join('|') !== 'PORTA DE GIRO 02 FOLHAS COM LAMBRI LB-020 - LINHA 30 — L30-PG203CL|PORTA DE GIRO 02 FOLHAS PARA VIDRO SEM TRAVESSA - LINHA 42 — L42-PG201ST') throw new Error(JSON.stringify(o))
  const v1 = await q(db, `SELECT descricao FROM orcamentista_motor_tipologia_detalhe WHERE motor_id = '${V1}'`)
  if (v1[0].descricao !== 'PORTA DE GIRO COM LAMBRI LB-020 - LINHA 30') throw new Error('o v1 mudou')
})
await caso('(B) reaplicar passa sem gravar', async () => { const db = await novo(); await db.exec(MIG); await db.exec(MIG) })
await caso('(C) descrição diferente da medida aborta', async () => {
  const db = await novo(`UPDATE orcamentista_motor_tipologia_detalhe SET descricao = 'OUTRA' WHERE motor_id = '${M}' AND tipologia = 'L42-PG201ST';`)
  await aborta(db, 'duas folhas guarda')
  const d = await q(db, `SELECT descricao FROM orcamentista_motor_tipologia_detalhe WHERE motor_id = '${M}' AND tipologia = 'L30-PG203CL'`)
  if (d[0].descricao !== 'PORTA DE GIRO COM LAMBRI LB-020 - LINHA 30') throw new Error('gravou parte')
})
await caso('(D) o motor arquivado aborta', async () => { const db = await novo(`UPDATE orcamentista_motor SET arquivado_em = now() WHERE id = '${M}';`); await aborta(db, 'nao foi achado ativo') })
await caso('(E) metade aplicada aborta', async () => {
  const db = await novo(`UPDATE orcamentista_motor_tipologia_detalhe SET descricao = 'PORTA DE GIRO 02 FOLHAS COM LAMBRI LB-020 - LINHA 30' WHERE motor_id = '${M}' AND tipologia = 'L30-PG203CL';`)
  await aborta(db, 'duas folhas guarda')
})
await caso('(F) o detalhe com outra contagem: a verificação aborta e nada fica', async () => {
  const db = await novo(`INSERT INTO orcamentista_motor_tipologia_detalhe (motor_id, tipologia, descricao) VALUES ('${M}', 'EXTRA', 'x');`)
  await aborta(db, 'duas folhas verifica')
  const d = await q(db, `SELECT descricao FROM orcamentista_motor_tipologia_detalhe WHERE motor_id = '${M}' AND tipologia = 'L30-PG203CL'`)
  if (d[0].descricao !== 'PORTA DE GIRO COM LAMBRI LB-020 - LINHA 30') throw new Error('ficou gravado')
})
console.log(`${ok}/${ok + falhas}`)
process.exit(falhas ? 1 : 0)
