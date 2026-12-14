// HARNESS da migração 20261214000200 (preços Euro Door lidos no WVetro, na VEZA FERRAGENS vigente). NÃO TOCA PRODUÇÃO: PGlite em memória, com a
// tabela e os itens de referência como medidos em 14/12/2026 (CRE17021, MAC700P, MAC900P, bloco 20,14%).
// Casos: (A) aplica — 20 linhas, bloco, cor NULL no NATURAL, duas linhas no PRETO/BRANCO, nada dos códigos de embalagem; reaplicar não duplica;
// (B) item já existente pela referência + cor não é regravado; (C) a tabela não vigente aborta; (D) a referência fora do medido aborta.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/precos-euro-door-wvetro/run.mjs [migração]
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const MIG = process.argv[2] ?? R + '/supabase/migrations/20261214000200_precos_euro_door_wvetro.sql'
const T = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb'
const sql = fs.readFileSync(MIG, 'utf8')
const BASE = `
CREATE TABLE orcamentista_tabela (id uuid PRIMARY KEY, categoria_chave text, familia text, vigente boolean NOT NULL DEFAULT false);
CREATE TABLE orcamentista_tabela_item (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tabela_id uuid NOT NULL REFERENCES orcamentista_tabela(id), codigo text NOT NULL,
  descricao text, unidade text, segmento text, secao text, vendido_por text CHECK (vendido_por IN ('barra','unidade')), cor text, custo numeric, pacote text,
  cred_icms_pct numeric, cred_pis_cofins_pct numeric, cred_ipi_pct numeric, credito_pct numeric, credito_valor numeric, custo_liquido numeric, referencia_perfil text, codigo_wvetro text);
INSERT INTO orcamentista_tabela VALUES ('${T}', 'FERRAGENS', 'ALUMINIO', true);
INSERT INTO orcamentista_tabela_item (tabela_id, codigo, cor, custo, credito_pct, referencia_perfil) VALUES
 ('${T}', 'CRE17021', NULL, 36, 20.14, 'CRE-17021-PT60'), ('${T}', 'MAC700P', 'PRETO', 39, 20.14, 'MAC-700'), ('${T}', 'MAC900P', 'PRETO', 39, 20.14, 'MAC-900');
`
async function novo(extra = '') { const db = new PGlite(); await db.exec(BASE + extra); return db }
const q = async (db, s) => (await db.query(s)).rows
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }
const aplica = async (db) => { try { await db.exec(sql); return null } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; return e.message } }

let db = await novo()
t((await aplica(db)) === null, 'A1 aplica')
const n = await q(db, `select count(*)::int n from orcamentista_tabela_item where secao like 'WVetro tabela 31452%'`)
t(n[0].n === 20, 'A2 20 linhas novas')
const r = Object.fromEntries((await q(db, `select codigo, cor, custo::text c, credito_valor::text cv, custo_liquido::text cl, referencia_perfil ref from orcamentista_tabela_item`)).map((x) => [x.codigo, x]))
t(r.CRE1560.cor === null && r.ROL20089.cor === null && r.CRE1560.ref === 'CRE-1560-600' && Number(r.CRE1560.c) === 33.71, 'A3 NATURAL vai sem cor, com a referência do motor')
t(r.FEC695B.cor === 'BRANCO' && r.FEC695P.cor === 'PRETO' && r.MAC800B.ref === 'MAC-800' && r.MAC800P.ref === 'MAC-800', 'A4 PRETO/BRANCO vira duas linhas pela mesma referência')
t(Math.abs(Number(r.KITCREMONAB.cv) - 136.952) < 1e-9 && Math.abs(Number(r.KITCREMONAB.cl) - 543.048) < 1e-9, 'A5 bloco 20,14%: 680 → crédito 136,952, líquido 543,048')
t(r.MAC700B.cor === 'BRANCO' && r.MAC700P.cor === 'PRETO' && Number(r.MAC700B.c) === 39, 'A6 MAC-700 branco ao lado do preto que já havia')
t(['CAL19528', 'DRE450', 'SUP650P', 'TAM017', 'CON320'].every((c) => !r[c]) && !Object.values(r).some((x) => ['CAL-19528', 'DRE-450', 'SUP-650P', 'TAM-017', 'TAM-018', 'CON-320', 'CON-321'].includes(x.ref)), 'A7 nenhum código de embalagem em aberto')
t((await aplica(db)) === null && (await q(db, 'select count(*)::int n from orcamentista_tabela_item'))[0].n === 23, 'A8 reaplicar não duplica')

db = await novo(`INSERT INTO orcamentista_tabela_item (tabela_id, codigo, cor, custo, credito_pct, referencia_perfil) VALUES ('${T}', 'MAC800BX', 'BRANCO', 99, 20.14, 'MAC-800');`)
const e = await aplica(db)
t(e && /esperava as 20/.test(e), 'B1 a referência + cor já existente não é regravada (e a verificação acusa a contagem)')

db = await novo(`UPDATE orcamentista_tabela SET vigente = false;`)
t(/nao existe como esperado/.test((await aplica(db)) ?? ''), 'C1 tabela não vigente aborta')
t((await q(db, 'select count(*)::int n from orcamentista_tabela_item'))[0].n === 3, 'C2 nada gravado')

db = await novo(`UPDATE orcamentista_tabela_item SET credito_pct = 21.25 WHERE codigo = 'MAC900P';`)
t(/formato e o bloco de referencia/.test((await aplica(db)) ?? ''), 'D1 referência fora do medido aborta')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
