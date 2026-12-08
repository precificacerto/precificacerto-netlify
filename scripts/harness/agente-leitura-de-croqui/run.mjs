// HARNESS da migração 20261208000300 (o agente CROQUI no catálogo). NÃO TOCA PRODUÇÃO: PGlite em memória, a base mínima do harness do catálogo de
// agentes + a semente 20261204001300 + a 20261205000300 (o estado de produção medido em 08/12/2026: 4 agentes, 21 seções). Casos: (A) aplica, 5
// agentes, 22 seções, o md5 do texto e o log; a 2a aplicação aborta na guarda e não muda nada; (B) sem a 20261205000300 (19 seções) aborta sem gravar.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/agente-leitura-de-croqui/run.mjs [<migração>]
import { pathToFileURL } from 'url'
import path from 'path'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
import fs from 'fs'
import { fileURLToPath } from 'url'
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), MIG = process.argv[2] ?? R + '/supabase/migrations/20261208000300_agente_leitura_de_croqui.sql'
const exec = async (db, f) => { try { return await db.exec(fs.readFileSync(f, 'utf8').split(String.fromCharCode(13)).join('')) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
async function novo() { const db = new PGlite(); await exec(db, R + '/scripts/harness/catalogo-de-agentes/00_base.sql'); try { await exec(db, R + '/supabase/migrations/20261204001300_catalogo_de_agentes.sql') } catch (e) { console.log('SEMENTE:', e.message) } return db }
const q = async (db, s) => (await db.query(s)).rows
let ok = 0, falha = 0; const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }
let db = await novo()
const antes = await q(db, "select count(*)::int n from orcamentista_agente_secao")
console.log('secoes na semente:', antes[0].n)
// a semente tem 19; produção 21 (a 20261205000300 trouxe +2)
for (const f of ['20261205000300_textos_do_agente_por_passo.sql']) { try { await exec(db, R + '/supabase/migrations/' + f) } catch (e) { console.log('base', f, e.message) } }
console.log('secoes antes:', (await q(db, "select count(*)::int n from orcamentista_agente_secao"))[0].n)
try { await exec(db, MIG); t(true, 'A1 aplica') } catch (e) { t(false, 'A1 aplica: ' + e.message) }
const r = await q(db, "select (select count(*)::int from orcamentista_agente_catalogo) a, (select count(*)::int from orcamentista_agente_secao) s, (select md5(texto) from orcamentista_agente_secao where agente='CROQUI') m, (select ordem from orcamentista_agente_catalogo where chave='CROQUI') o, (select count(*)::int from superadmin_alteracao_log where chave='CROQUI') l")
console.log(JSON.stringify(r[0]))
t(r[0].a === 5 && r[0].s === 22 && r[0].o === 5 && r[0].l === 1, 'A2 5 agentes, 22 secoes, ordem 5, 1 log')
try { await exec(db, MIG); t(false, 'A3 2a aplicacao deveria abortar') } catch (e) { t(/croqui guarda: o agente CROQUI ja existe/.test(e.message), 'A3 2a aplicacao aborta na guarda') }
t((await q(db, "select count(*)::int n from orcamentista_agente_secao"))[0].n === 22, 'A4 nada mudou')
// B: 20 secoes -> guarda
db = await novo(); try { await exec(db, MIG); t(false, 'B1') } catch (e) { t(/esperava 21 secoes/.test(e.message), 'B1 sem a 20261205000300 aborta na guarda') }
t((await q(db, "select count(*)::int n from orcamentista_agente_catalogo where chave='CROQUI'"))[0].n === 0, 'B2 nada gravado')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
