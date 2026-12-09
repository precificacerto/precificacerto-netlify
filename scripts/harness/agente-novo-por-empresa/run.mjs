// HARNESS da migração 20261209000100 (o agente novo por empresa). NÃO TOCA PRODUÇÃO: PGlite em memória, com `orcamentista_config` nas colunas
// medidas em produção em 09/12/2026 (uma empresa, ativo = true). Casos: (A) aplica, a coluna é boolean NOT NULL DEFAULT false, a linha de antes
// fica false, uma linha nova nasce false; a 2a aplicação aborta na guarda; (B) sem a tabela, aborta sem gravar.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/agente-novo-por-empresa/run.mjs [<migração>]
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const MIG = process.argv[2] ?? R + '/supabase/migrations/20261209000100_agente_novo_por_empresa.sql'
const exec = async (db, sql) => { try { return await db.exec(sql) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
const migracao = () => fs.readFileSync(MIG, 'utf8').split(String.fromCharCode(13)).join('')
const q = async (db, s) => (await db.query(s)).rows
const ESTADO = `CREATE TABLE public.orcamentista_config (tenant_id uuid PRIMARY KEY, ativo boolean NOT NULL DEFAULT false, modelo text, nicho_id uuid,
  ativado_em timestamptz, ativado_por uuid, atualizado_em timestamptz DEFAULT now(), atualizado_por uuid, teto_de_consumo_brl numeric,
  acao_ao_atingir_teto text, valor_adicional_brl numeric, ancora_do_custo_ligada boolean);
INSERT INTO public.orcamentista_config (tenant_id, ativo) VALUES ('20e08592-f957-4e72-b7eb-251387e34eb9', true);`
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }

let db = new PGlite()
await exec(db, ESTADO)
try { await exec(db, migracao()); t(true, 'A1 aplica') } catch (e) { t(false, 'A1 aplica: ' + e.message) }
const col = (await q(db, "select data_type, is_nullable, column_default from information_schema.columns where table_name = 'orcamentista_config' and column_name = 'agente_novo'"))[0]
t(col && col.data_type === 'boolean' && col.is_nullable === 'NO' && col.column_default === 'false', 'A2 boolean, NOT NULL, default false')
t((await q(db, 'select agente_novo from orcamentista_config'))[0].agente_novo === false, 'A3 a empresa de antes fica com o modo novo desligado')
await db.exec("insert into orcamentista_config (tenant_id) values ('00000000-0000-0000-0000-000000000001')")
t((await q(db, "select agente_novo from orcamentista_config where tenant_id = '00000000-0000-0000-0000-000000000001'"))[0].agente_novo === false, 'A4 a empresa nova nasce desligada')
try { await exec(db, migracao()); t(false, 'A5 deveria abortar') } catch (e) { t(/a coluna orcamentista_config.agente_novo ja existe/.test(e.message), 'A5 2a aplicação aborta na guarda') }

db = new PGlite()
try { await exec(db, migracao()); t(false, 'B1 deveria abortar') } catch (e) { t(/a tabela orcamentista_config nao existe/.test(e.message), 'B1 sem a tabela aborta na guarda') }
t((await q(db, "select to_regclass('public.orcamentista_config') r"))[0].r === null, 'B2 nada criado')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
