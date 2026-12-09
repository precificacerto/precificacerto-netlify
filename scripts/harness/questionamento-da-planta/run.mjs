// HARNESS da migração 20261209000200 (o questionamento da planta e do relatório). NÃO TOCA PRODUÇÃO: PGlite em memória, a base do catálogo de
// agentes + a semente + 20261205000300 + 20261208000300 + 20261208000750 (o CROQUI em produção hoje: md5 1be6d2c6…, versão 2), e a tabela
// orcamentista_padrao_ambiente como a 20261022000004 a criou, vazia para a De Paula (medido em 09/12/2026). Casos:
//   (A) aplica: o texto novo do CROQUI (o md5 do arquivo), versão 3, as 6 linhas da De Paula, 7 logs; a 2a aplicação aborta e não muda nada;
//   (B) o texto do CROQUI editado pelo super admin: aborta, nada gravado (nem o padrão);
//   (C) a empresa já com padrão de "Banho": aborta, o padrão dela fica.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/questionamento-da-planta/run.mjs [<migração>]
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const MIG = process.argv[2] ?? R + '/supabase/migrations/20261209000200_questionamento_da_planta_e_do_relatorio.sql'
const T = '20e08592-f957-4e72-b7eb-251387e34eb9'
const exec = async (db, sql) => { try { return await db.exec(sql) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
const arq = (f) => fs.readFileSync(f, 'utf8').split(String.fromCharCode(13)).join('')
const q = async (db, s) => (await db.query(s)).rows
const TEXTO = arq(MIG).split('$t$')[1]
const MD5 = crypto.createHash('md5').update(TEXTO, 'utf8').digest('hex')
async function novo() {
    const db = new PGlite()
    await exec(db, arq(R + '/scripts/harness/catalogo-de-agentes/00_base.sql'))
    for (const f of ['20261204001300_catalogo_de_agentes.sql', '20261205000300_textos_do_agente_por_passo.sql', '20261208000300_agente_leitura_de_croqui.sql', '20261208000750_leitura_de_planta_baixa.sql'])
        await exec(db, arq(R + '/supabase/migrations/' + f))
    await exec(db, `CREATE TABLE IF NOT EXISTS public.tenants (id uuid PRIMARY KEY);
        INSERT INTO public.tenants (id) VALUES ('${T}') ON CONFLICT DO NOTHING;
        CREATE TABLE public.orcamentista_padrao_ambiente (tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE, ambiente text NOT NULL,
          vidro_padrao text NULL, tipologia_usual text NULL, atualizado_por uuid NULL, atualizado_em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, ambiente));`)
    return db
}
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }

let db = await novo()
t((await q(db, "select md5(texto) m from orcamentista_agente_secao where agente='CROQUI'"))[0].m === '1be6d2c6b2592217576fcd1d2dd26fee', 'A0 a base tem o CROQUI de produção')
try { await exec(db, arq(MIG)); t(true, 'A1 aplica') } catch (e) { t(false, 'A1 aplica: ' + e.message) }
const c = (await q(db, "select md5(texto) m, versao v, texto from orcamentista_agente_secao where agente='CROQUI'"))[0]
t(c.m === MD5 && c.texto === TEXTO && c.v === 3, `A2 o texto do arquivo (md5 ${MD5}), versão 3`)
const p = await q(db, `select ambiente, vidro_padrao, tipologia_usual from orcamentista_padrao_ambiente where tenant_id='${T}' order by ambiente`)
t(p.length === 6 && p.every((x) => x.vidro_padrao === 'mini boreal 4 mm' && x.tipologia_usual === 'maxim-ar') && p.map((x) => x.ambiente).join(',') === 'Banheiro,Banho,Banho Social,Banho Suíte,Lavabo,WC', 'A3 os 6 padrões da De Paula, com acento')
t((await q(db, "select count(*)::int n from superadmin_alteracao_log where depois->>'origem'='20261209000200'"))[0].n === 7, 'A4 7 logs')
try { await exec(db, arq(MIG)); t(false, 'A5 deveria abortar') } catch (e) { t(/foi editado\. Nada foi gravado/.test(e.message), 'A5 2a aplicação aborta na guarda') }
t((await q(db, "select versao v from orcamentista_agente_secao where agente='CROQUI'"))[0].v === 3, 'A6 nada mudou')

db = await novo()
await db.exec("update orcamentista_agente_secao set texto = texto || ' (editado)' where agente='CROQUI'")
try { await exec(db, arq(MIG)); t(false, 'B1') } catch (e) { t(/foi editado/.test(e.message), 'B1 texto editado: aborta') }
t((await q(db, 'select count(*)::int n from orcamentista_padrao_ambiente'))[0].n === 0, 'B2 nenhum padrão gravado')

db = await novo()
await db.exec(`insert into orcamentista_padrao_ambiente (tenant_id, ambiente, vidro_padrao) values ('${T}', 'Banho', 'incolor 4 mm')`)
try { await exec(db, arq(MIG)); t(false, 'C1') } catch (e) { t(/ja tem padrao/.test(e.message), 'C1 padrão existente: aborta') }
t((await q(db, "select vidro_padrao v from orcamentista_padrao_ambiente where ambiente='Banho'"))[0].v === 'incolor 4 mm' && (await q(db, "select md5(texto) m from orcamentista_agente_secao where agente='CROQUI'"))[0].m === '1be6d2c6b2592217576fcd1d2dd26fee', 'C2 o padrão dela e o CROQUI ficam')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
