// HARNESS da migração 20261214000600 (FEC-320, GUI-400, GUI-450, NYL-336, NYL-401, PAR4232 na VEZA FERRAGENS). PGlite em memória.
// Casos: aplica (pacote dividido pelas unidades, sem cor no PAR4232, bloco 20,14%); reaplicar aborta; código já com preço aborta sem gravar.
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const sql = fs.readFileSync(process.argv[2] ?? R + '/supabase/migrations/20261214000600_precos_seis_insumos_wvetro.sql', 'utf8')
const T = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb'
const base = (extra = '') => `CREATE TABLE orcamentista_tabela (id uuid PRIMARY KEY, categoria_chave text, familia text, vigente boolean);
INSERT INTO orcamentista_tabela VALUES ('${T}', 'FERRAGENS', 'ALUMINIO', true);
CREATE TABLE orcamentista_tabela_item (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tabela_id uuid, codigo text NOT NULL, descricao text, unidade text, segmento text, secao text, vendido_por text,
  cor text, custo numeric, pacote text, cred_icms_pct numeric, cred_pis_cofins_pct numeric, cred_ipi_pct numeric, credito_pct numeric, credito_valor numeric, custo_liquido numeric, referencia_perfil text);
${extra}`
const aplica = async (db) => { try { await db.exec(sql); return null } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; return e.message } }
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }
let db = new PGlite(); await db.exec(base())
t((await aplica(db)) === null, 'A1 aplica')
const r = Object.fromEntries((await db.query(`select codigo, cor, custo::float c, pacote from orcamentista_tabela_item`)).rows.map((x) => [x.codigo, x]))
t(r.GUI400B.c === 3.0575 && r.GUI450P.c === 3.0325 && r.NYL336P.c === 0.875 && r.NYL401B.c === 0.2375 && r.FEC320P.c === 64.75 && r.PAR4232.c === 0.01, 'A2 pacote / unidades (4, 4, 4, 20; FEC e PAR unitários)')
t(r.PAR4232.cor === null && r.FEC320B.pacote === null && r.GUI400P.pacote === '4 por embalagem (WVetro 12,23 o pacote)' && !r.NYL336B, 'A3 PAR4232 sem cor; nota do pacote; NYL-336 só preto')
t(/ja tem preco/.test((await aplica(db)) ?? ''), 'A4 reaplicar aborta')
db = new PGlite(); await db.exec(base(`INSERT INTO orcamentista_tabela_item (tabela_id, codigo, referencia_perfil) VALUES ('${T}', 'X', 'NYL-401');`))
t(/ja tem preco/.test((await aplica(db)) ?? '') && (await db.query('select count(*)::int n from orcamentista_tabela_item')).rows[0].n === 1, 'B1 código já com preço aborta e nada grava')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
