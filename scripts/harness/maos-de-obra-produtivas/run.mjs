// HARNESS da migração 20261208000400 (mãos de obra produtivas). NÃO TOCA PRODUÇÃO.
// Roda num Postgres em WebAssembly (PGlite), porque a máquina em que foi escrito não tinha psql nem Docker.
// Uso: PGLITE=<pasta com node_modules/@electric-sql/pglite> node scripts/harness/maos-de-obra-produtivas/run.mjs [migracao.sql]
//   D  = base + a migração DUAS vezes (idempotente) -> os casos de 10_casos.sql, cada um na sua transação, desfeita no fim;
//   contraste 1: sem get_auth_tenant_id -> a guarda aborta com a frase da dependência, e nada fica;
//   contraste 2: uma mao_de_obra_produtiva de outro desenho já existe -> a guarda aborta, e ela fica como estava.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const RAIZ = resolve(AQUI, '../../..')
const MIG = process.argv[2] || join(RAIZ, 'supabase/migrations/20261208000400_maos_de_obra_produtivas.sql')
const PASTA = process.env.PGLITE
if (!PASTA) { console.error('defina PGLITE com a pasta onde @electric-sql/pglite está instalado'); process.exit(2) }
const { PGlite } = await import(pathToFileURL(join(PASTA, 'node_modules/@electric-sql/pglite/dist/index.js')).href)

const base = readFileSync(join(AQUI, '00_base.sql'), 'utf8')
const migracao = readFileSync(MIG, 'utf8')
const casos = readFileSync(join(AQUI, '10_casos.sql'), 'utf8')
  .split(/^-- CASO /m).slice(1).map((b) => ({ nome: 'caso ' + b.split('\n')[0], sql: '-- CASO ' + b }))

const resultados = []
const ok = (m) => resultados.push('ok: ' + m)
const falhou = (m) => resultados.push('FALHOU ' + m)
const banco = async () => { const db = new PGlite(); await db.exec(base); return db }
const contar = async (db, sql) => Number((await db.query(sql)).rows[0].n)

const D = await banco()
try {
  await D.exec(migracao); await D.exec(migracao)
  ok('a migracao roda duas vezes e deixa o mesmo estado')
} catch (e) { falhou('a migracao nao rodou duas vezes: ' + e.message) }
for (const c of casos) {
  try { await D.exec('BEGIN;\n' + c.sql + '\nROLLBACK;'); ok(c.nome) }
  catch (e) { await D.exec('ROLLBACK;').catch(() => {}); falhou(c.nome + ' -> ' + e.message) }
}

// CONTRASTE 1
{
  const db = await banco()
  await db.exec('drop function public.get_auth_tenant_id()')
  let erro = ''
  try { await db.exec(migracao) } catch (e) { erro = e.message }
  await db.exec('ROLLBACK;').catch(() => {})
  const resto = await contar(db, "select count(*) as n from pg_class where relname = 'mao_de_obra_produtiva'")
  const coluna = await contar(db, "select count(*) as n from information_schema.columns where column_name = 'mao_de_obra_id'")
  if (erro.includes('dependencia ausente: public.get_auth_tenant_id()') && resto === 0 && coluna === 0) ok('contraste 1: sem get_auth_tenant_id, a guarda aborta e nada fica')
  else falhou(`contraste 1: erro="${erro}" resto=${resto} coluna=${coluna}`)
}
// CONTRASTE 2
{
  const db = await banco()
  await db.exec('create table public.mao_de_obra_produtiva (x int)')
  let erro = ''
  try { await db.exec(migracao) } catch (e) { erro = e.message }
  await db.exec('ROLLBACK;').catch(() => {})
  const colunas = await contar(db, "select count(*) as n from information_schema.columns where table_name = 'mao_de_obra_produtiva'")
  if (erro.includes('mao_de_obra_produtiva ja existe e nao e desta migracao') && colunas === 1) ok('contraste 2: a tabela de outro desenho aborta na guarda, e fica como estava')
  else falhou(`contraste 2: erro="${erro}" colunas=${colunas}`)
}

console.log(resultados.join('\n'))
const esperado = 1 + casos.length + 2
const oks = resultados.filter((r) => r.startsWith('ok: ')).length
console.log(`${oks} de ${esperado} casos ok`)
process.exit(oks === esperado ? 0 : 1)
