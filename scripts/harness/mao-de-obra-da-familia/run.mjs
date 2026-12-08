// HARNESS da migração 20261208000500 (mão de obra da família). NÃO TOCA PRODUÇÃO.
// Postgres em WebAssembly (PGlite), como o harness da 20261208000400 (a máquina não tem psql nem Docker).
// Uso: PGLITE=<pasta com node_modules/@electric-sql/pglite> node scripts/harness/mao-de-obra-da-familia/run.mjs [migracao.sql]
//   base da 000400 + 00_base + a 000400 + 05_vertentes + a 000500 DUAS vezes -> os casos de 10_casos.sql, cada um desfeito no fim;
//   contraste: sem a 000400 aplicada, a guarda aborta e a função não fica.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const RAIZ = resolve(AQUI, '../../..')
const MIG = process.argv[2] || join(RAIZ, 'supabase/migrations/20261208000500_mao_de_obra_da_familia.sql')
const PASTA = process.env.PGLITE
if (!PASTA) { console.error('defina PGLITE com a pasta onde @electric-sql/pglite está instalado'); process.exit(2) }
const { PGlite } = await import(pathToFileURL(join(PASTA, 'node_modules/@electric-sql/pglite/dist/index.js')).href)

const ler = (p) => readFileSync(p, 'utf8')
const baseDa000400 = ler(join(RAIZ, 'scripts/harness/maos-de-obra-produtivas/00_base.sql'))
const a000400 = ler(join(RAIZ, 'supabase/migrations/20261208000400_maos_de_obra_produtivas.sql'))
const base = ler(join(AQUI, '00_base.sql'))
const vertentes = ler(join(AQUI, '05_vertentes.sql'))
const migracao = ler(MIG)
const casos = ler(join(AQUI, '10_casos.sql')).split(/^-- CASO /m).slice(1).map((b) => ({ nome: 'caso ' + b.split('\n')[0], sql: '-- CASO ' + b }))

const resultados = []
const ok = (m) => resultados.push('ok: ' + m)
const falhou = (m) => resultados.push('FALHOU ' + m)

const D = new PGlite()
await D.exec(baseDa000400); await D.exec(base); await D.exec(a000400); await D.exec(vertentes)
try {
  await D.exec(migracao); await D.exec(migracao)
  ok('a migracao roda duas vezes e deixa o mesmo estado')
} catch (e) { falhou('a migracao nao rodou duas vezes: ' + e.message) }
for (const c of casos) {
  try { await D.exec('BEGIN;\n' + c.sql + '\nROLLBACK;'); ok(c.nome) }
  catch (e) { await D.exec('ROLLBACK;').catch(() => {}); falhou(c.nome + ' -> ' + e.message) }
}

// CONTRASTE: sem a 000400, a guarda aborta e a função não fica
{
  const db = new PGlite()
  await db.exec(baseDa000400); await db.exec(base)
  let erro = ''
  try { await db.exec(migracao) } catch (e) { erro = e.message }
  await db.exec('ROLLBACK;').catch(() => {})
  const fn = Number((await db.query("select count(*) as n from pg_proc where proname = 'superadmin_definir_mao_de_obra_da_materia_prima'")).rows[0].n)
  if (erro.includes('guarda: falta a 20261208000400') && fn === 0) ok('contraste: sem a 000400, a guarda aborta e a funcao nao fica')
  else falhou(`contraste: erro="${erro}" fn=${fn}`)
}

console.log(resultados.join('\n'))
const esperado = 1 + casos.length + 1
const oks = resultados.filter((r) => r.startsWith('ok: ')).length
console.log(`${oks} de ${esperado} casos ok`)
process.exit(oks === esperado ? 0 : 1)
