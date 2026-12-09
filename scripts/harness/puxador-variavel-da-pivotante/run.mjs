// HARNESS da migração 20261209000900 (o puxador é variável do item da pivotante). NÃO TOCA PRODUÇÃO: PGlite em memória, a base do catálogo de
// agentes + a cadeia das migrações de texto até a 20261209000200 (o estado de produção medido em 09/12/2026: LEVANTAMENTO 16 md5 06786d81…, versão 2;
// CROQUI md5 66fcac58…, versão 3). Casos:
//   (A) aplica: os dois textos do arquivo (md5), versões +1, 2 logs, nenhuma outra seção mexida; a 2a aplicação aborta e não muda nada;
//   (B) o Passo 6 editado pelo super admin: aborta, nada gravado (nem o CROQUI);
//   (C) o CROQUI editado: aborta, nada gravado (nem o Passo 6).
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/puxador-variavel-da-pivotante/run.mjs [<migração>]
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const MIG = process.argv[2] ?? R + '/supabase/migrations/20261209000900_puxador_variavel_da_pivotante.sql'
const T = '20e08592-f957-4e72-b7eb-251387e34eb9'
const exec = async (db, sql) => { try { return await db.exec(sql) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
const arq = (f) => fs.readFileSync(f, 'utf8').split(String.fromCharCode(13)).join('')
const q = async (db, s) => (await db.query(s)).rows
const md5 = (t) => crypto.createHash('md5').update(t, 'utf8').digest('hex')
const [, PASSO6, , CROQUI] = arq(MIG).split('$t$')
const P16 = "agente='LEVANTAMENTO' and slot='ANTES' and ordem=16"
const CRQ = "agente='CROQUI' and slot='UNICO'"
async function novo() {
    const db = new PGlite()
    await exec(db, arq(R + '/scripts/harness/catalogo-de-agentes/00_base.sql'))
    for (const f of ['20261204001300_catalogo_de_agentes.sql', '20261205000300_textos_do_agente_por_passo.sql', '20261208000300_agente_leitura_de_croqui.sql', '20261208000750_leitura_de_planta_baixa.sql'])
        await exec(db, arq(R + '/supabase/migrations/' + f))
    await exec(db, `CREATE TABLE IF NOT EXISTS public.tenants (id uuid PRIMARY KEY);
        INSERT INTO public.tenants (id) VALUES ('${T}') ON CONFLICT DO NOTHING;
        CREATE TABLE public.orcamentista_padrao_ambiente (tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE, ambiente text NOT NULL,
          vidro_padrao text NULL, tipologia_usual text NULL, atualizado_por uuid NULL, atualizado_em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, ambiente));`)
    await exec(db, arq(R + '/supabase/migrations/20261209000200_questionamento_da_planta_e_do_relatorio.sql'))
    return db
}
const um = async (db, w) => (await q(db, `select md5(texto) m, versao v, texto from orcamentista_agente_secao where ${w}`))[0]
const todas = async (db) => (await q(db, `select agente, slot, ordem, md5(texto) m, versao from orcamentista_agente_secao where not (${P16}) and not (${CRQ}) order by 1,2,3`))
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }

let db = await novo()
const a16 = await um(db, P16), aCr = await um(db, CRQ)
t(a16.m === '06786d81cb6fa1a2e5825b04d51d3853' && a16.v === 2 && aCr.m === '66fcac58a5eeee067dfaa8048c4f0aa2' && aCr.v === 3, 'A0 a base tem os dois textos de produção (md5 e versão)')
const outrasAntes = JSON.stringify(await todas(db))
try { await exec(db, arq(MIG)); t(true, 'A1 aplica') } catch (e) { t(false, 'A1 aplica: ' + e.message) }
const d16 = await um(db, P16), dCr = await um(db, CRQ)
t(d16.texto === PASSO6 && d16.m === md5(PASSO6) && d16.v === 3, `A2 o Passo 6 do arquivo (md5 ${md5(PASSO6)}), versão 3`)
t(dCr.texto === CROQUI && dCr.m === md5(CROQUI) && dCr.v === 4, `A3 o CROQUI do arquivo (md5 ${md5(CROQUI)}), versão 4`)
t(!d16.texto.includes('ADICIONAL no fim da proposta') && d16.texto.includes('NUNCA ADICIONAL'), 'A4 a regra do adicional saiu; a do puxador variável entrou')
t((await q(db, "select count(*)::int n from superadmin_alteracao_log where depois->>'origem'='20261209000900'"))[0].n === 2, 'A5 2 logs')
t(JSON.stringify(await todas(db)) === outrasAntes, 'A6 nenhuma outra seção mudou')
try { await exec(db, arq(MIG)); t(false, 'A7 deveria abortar') } catch (e) { t(/foi editado .*Nada foi gravado/.test(e.message), 'A7 2a aplicação aborta na guarda') }
t((await um(db, P16)).v === 3 && (await um(db, CRQ)).v === 4, 'A8 nada mudou')

db = await novo()
await db.exec(`update orcamentista_agente_secao set texto = texto || ' (editado)' where ${P16}`)
try { await exec(db, arq(MIG)); t(false, 'B1') } catch (e) { t(/LEVANTAMENTO 16 foi editado/.test(e.message), 'B1 Passo 6 editado: aborta') }
t((await um(db, CRQ)).v === 3 && (await q(db, "select count(*)::int n from superadmin_alteracao_log where depois->>'origem'='20261209000900'"))[0].n === 0, 'B2 nada gravado, nem o CROQUI')

db = await novo()
await db.exec(`update orcamentista_agente_secao set texto = texto || ' (editado)' where ${CRQ}`)
try { await exec(db, arq(MIG)); t(false, 'C1') } catch (e) { t(/CROQUI foi editado/.test(e.message), 'C1 CROQUI editado: aborta') }
t((await um(db, P16)).v === 2, 'C2 nada gravado, nem o Passo 6')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
