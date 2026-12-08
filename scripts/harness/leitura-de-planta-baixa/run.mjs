// HARNESS da migração 20261208000750 (o texto novo do agente CROQUI: a leitura de planta baixa por critérios). NÃO TOCA PRODUÇÃO: PGlite em memória,
// a base do harness do catálogo de agentes + a semente 20261204001300 + a 20261205000300 + a 20261208000300 (o estado de produção medido em 08/12/2026:
// 5 agentes, 22 seções, o CROQUI com o md5 1bab3d0c… e versão 1). Casos:
//   (A) aplica: o md5 do texto novo é o do arquivo do texto, a versão sobe para 2, 1 log com o antes e o depois, as outras 21 seções intactas;
//       a 2a aplicação aborta na guarda (o texto já não é o da 20261208000300) e não muda nada;
//   (B) o super admin editou o texto antes: aborta na guarda, nada gravado (o texto dele fica);
//   (C) sem o agente CROQUI (a 20261208000300 não aplicada): aborta na guarda, nada gravado.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/leitura-de-planta-baixa/run.mjs [<migração>]
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const MIG = process.argv[2] ?? R + '/supabase/migrations/20261208000750_leitura_de_planta_baixa.sql'
const exec = async (db, f) => { try { return await db.exec(fs.readFileSync(f, 'utf8').split(String.fromCharCode(13)).join('')) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
const q = async (db, s) => (await db.query(s)).rows
// o texto esperado: o que está entre $t$ e $t$ no próprio arquivo da migração (o md5 da verificação tem de ser o dele)
const TEXTO = fs.readFileSync(MIG, 'utf8').split('$t$')[1]
const MD5 = crypto.createHash('md5').update(TEXTO, 'utf8').digest('hex')
async function novo(comCroqui = true) {
    const db = new PGlite()
    await exec(db, R + '/scripts/harness/catalogo-de-agentes/00_base.sql')
    await exec(db, R + '/supabase/migrations/20261204001300_catalogo_de_agentes.sql')
    await exec(db, R + '/supabase/migrations/20261205000300_textos_do_agente_por_passo.sql')
    if (comCroqui) await exec(db, R + '/supabase/migrations/20261208000300_agente_leitura_de_croqui.sql')
    return db
}
const outras = (db) => q(db, "select md5(string_agg(agente || slot || ordem || md5(texto) || versao, ',' order by ordem)) m from orcamentista_agente_secao where agente <> 'CROQUI'")
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }

let db = await novo()
const antesOutras = (await outras(db))[0].m
try { await exec(db, MIG); t(true, 'A1 aplica') } catch (e) { t(false, 'A1 aplica: ' + e.message) }
const r = (await q(db, "select md5(texto) m, versao v, texto from orcamentista_agente_secao where agente = 'CROQUI'"))[0]
t(r.m === MD5 && r.texto === TEXTO, `A2 o texto gravado é o do arquivo (md5 ${MD5})`)
t(r.v === 2, 'A3 a versão subiu para 2')
const log = await q(db, "select antes -> 'orcamentista_agente_secao' ->> 'texto' a, depois -> 'orcamentista_agente_secao' ->> 'texto' d from superadmin_alteracao_log where depois ->> 'origem' = '20261208000750'")
t(log.length === 1 && crypto.createHash('md5').update(log[0].a).digest('hex') === '1bab3d0ce6711b2f96c9cf4cbd893954' && log[0].d === TEXTO, 'A4 1 log com o antes (o texto da 300) e o depois')
t((await outras(db))[0].m === antesOutras && (await q(db, 'select count(*)::int n from orcamentista_agente_secao'))[0].n === 22, 'A5 as outras 21 seções intactas, 22 no total')
try { await exec(db, MIG); t(false, 'A6 2a aplicação deveria abortar') } catch (e) { t(/croqui v2 guarda: o texto da secao CROQUI nao e o da 20261208000300/.test(e.message), 'A6 2a aplicação aborta na guarda') }
t((await q(db, "select versao v from orcamentista_agente_secao where agente = 'CROQUI'"))[0].v === 2 && (await q(db, "select count(*)::int n from superadmin_alteracao_log where depois ->> 'origem' = '20261208000750'"))[0].n === 1, 'A7 nada mudou')

db = await novo()
await db.exec("update orcamentista_agente_secao set texto = texto || ' (editado)', versao = 2 where agente = 'CROQUI'")
try { await exec(db, MIG); t(false, 'B1 texto editado deveria abortar') } catch (e) { t(/foi editado\. Nada foi gravado/.test(e.message), 'B1 texto editado pelo super admin: aborta na guarda') }
t((await q(db, "select texto like '%(editado)' e from orcamentista_agente_secao where agente = 'CROQUI'"))[0].e === true, 'B2 o texto do super admin fica')

db = await novo(false)
try { await exec(db, MIG); t(false, 'C1 sem CROQUI deveria abortar') } catch (e) { t(/esperava 1 secao CROQUI\/UNICO; ha 0/.test(e.message), 'C1 sem o agente CROQUI: aborta na guarda') }
t((await q(db, "select count(*)::int n from superadmin_alteracao_log where depois ->> 'origem' = '20261208000750'"))[0].n === 0, 'C2 nada gravado')

console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
