// HARNESS da migração 20261214000400 (o rótulo GRAFITE PEROLIZADO CINZA na lista de cores do Alumínio da De Paula). PGlite em memória, com a config e a
// tabela de perfis como medidas em 14/12/2026. Casos: aplica (só o grafite muda, a ordem e o resto ficam, log com tenant); reaplicar aborta; sem a aba
// CINZA na tabela aborta sem gravar.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/cor-grafite-do-aluminio/run.mjs [migração]
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const sql = fs.readFileSync(process.argv[2] ?? R + '/supabase/migrations/20261214000400_cor_grafite_do_aluminio.sql', 'utf8')
const CORES = ['NATURAL', 'BRANCO', 'PINTURA PRETO FOSCO', 'PINTURA MADEIRA CEREJEIRA REAL', 'PINTURA BRONZE', 'GRAFITE PEROLIZADO', 'ANODIZADO BRILHANTE', 'ANODIZADO FOSCO', 'ANODIZADO BRONZE', 'CARVALHO FIAMMATO', 'MARROM RAL8014']
const base = (aba) => `
CREATE TABLE users (id uuid PRIMARY KEY, is_super_admin boolean, created_at timestamptz DEFAULT now());
INSERT INTO users VALUES ('99999999-9999-4999-8999-999999999999', true, now());
CREATE TABLE superadmin_alteracao_log (id bigserial PRIMARY KEY, tenant_id uuid, tabela text, chave text, antes jsonb, depois jsonb, por uuid);
CREATE TABLE orcamentista_mp_categoria (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, categoria_chave text NOT NULL, config jsonb, atualizado_por uuid);
INSERT INTO orcamentista_mp_categoria VALUES ('e02d74ab-ec65-4ad3-a06b-957dff7b36d2', '20e08592-f957-4e72-b7eb-251387e34eb9', 'PERFIL',
  '${JSON.stringify({ cores: CORES, serra_mm: 5, cor_predominante: 'BRANCO' })}', NULL);
CREATE TABLE orcamentista_tabela (id uuid PRIMARY KEY, categoria_chave text, familia text, vigente boolean);
INSERT INTO orcamentista_tabela VALUES ('11111111-1111-4111-8111-111111111111', 'PERFIL', 'ALUMINIO', true);
CREATE TABLE orcamentista_tabela_item (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tabela_id uuid, cor text);
INSERT INTO orcamentista_tabela_item (tabela_id, cor) VALUES ('11111111-1111-4111-8111-111111111111', '${aba}'), ('11111111-1111-4111-8111-111111111111', 'BRANCO');`
const aplica = async (db) => { try { await db.exec(sql); return null } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; return e.message } }
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }
let db = new PGlite(); await db.exec(base('GRAFITE PEROLIZADO CINZA'))
t((await aplica(db)) === null, 'A1 aplica')
const c = (await db.query(`select config, atualizado_por from orcamentista_mp_categoria`)).rows[0]
t(JSON.stringify(c.config.cores) === JSON.stringify(CORES.map((x) => (x === 'GRAFITE PEROLIZADO' ? 'GRAFITE PEROLIZADO CINZA' : x))), 'A2 só o grafite muda, na mesma posição')
t(c.config.serra_mm === 5 && c.config.cor_predominante === 'BRANCO' && c.atualizado_por, 'A3 o resto da config fica')
const log = (await db.query(`select tenant_id, antes, depois from superadmin_alteracao_log`)).rows
t(log.length === 1 && log[0].tenant_id === '20e08592-f957-4e72-b7eb-251387e34eb9' && log[0].antes.orcamentista_mp_categoria.config.cores[5] === 'GRAFITE PEROLIZADO', 'A4 log com o antes e o tenant')
t(/nao e a medida/.test((await aplica(db)) ?? ''), 'A5 reaplicar aborta')
db = new PGlite(); await db.exec(base('GRAFITE'))
t(/nao tem a aba GRAFITE PEROLIZADO CINZA/.test((await aplica(db)) ?? '') && (await db.query(`select config->'cores'->>5 g from orcamentista_mp_categoria`)).rows[0].g === 'GRAFITE PEROLIZADO', 'B1 sem a aba CINZA aborta e nada muda')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
