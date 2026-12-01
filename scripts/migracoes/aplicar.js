#!/usr/bin/env node
/**
 * 0091 — O PIPELINE: aplica no banco as migrações PENDENTES (versão > linha de base, fora de supabase_migrations.schema_migrations),
 * uma a uma, em ordem, com `psql -v ON_ERROR_STOP=1`. Cada migração traz BEGIN/COMMIT, guarda e os blocos DO $verifica$: se a
 * verificação divergir, o psql aborta (a transação desfaz) e este script falha em voz alta. Depois de cada uma registra a versão.
 *
 *   node scripts/migracoes/aplicar.js --listar   só diz o que aplicaria (precisa do banco, só leitura)
 *   node scripts/migracoes/aplicar.js            aplica
 *
 * Segredo: SUPABASE_DB_URL (GitHub Actions). O valor nunca é impresso. Projeto: jvthwpkwzpangnwhuyvj.
 */
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { migracoesPendentes, LINHA_DE_BASE } = require('./portao')

const PROJETO = 'jvthwpkwzpangnwhuyvj'
const url = process.env.SUPABASE_DB_URL
if (!url) {
  console.error('aplicar: falta o segredo SUPABASE_DB_URL (GitHub: Settings → Secrets and variables → Actions).')
  process.exit(1)
}
if (!url.includes(PROJETO)) {
  console.error(`aplicar: a SUPABASE_DB_URL não é do projeto ${PROJETO}; nada foi feito.`)
  process.exit(1)
}
const soListar = process.argv.includes('--listar')

function psql(args, input) {
  const r = spawnSync('psql', [url, '-v', 'ON_ERROR_STOP=1', '-X', ...args], { encoding: 'utf8', input })
  if (r.status !== 0) {
    console.error((r.stderr || '').replace(url, '<SUPABASE_DB_URL>'))
    throw new Error(`psql falhou (${args.filter((a) => a !== url).join(' ').slice(0, 80)})`)
  }
  return r.stdout
}

const dir = path.join(process.cwd(), 'supabase', 'migrations')
const registro = psql(['-At', '-F', '|', '-c', 'select version, name from supabase_migrations.schema_migrations'])
  .split('\n')
  .filter(Boolean)
  .map((l) => {
    const i = l.indexOf('|')
    return { version: l.slice(0, i), name: l.slice(i + 1) }
  })
const pendentes = migracoesPendentes(fs.readdirSync(dir), registro)
console.log(`aplicar: linha de base ${LINHA_DE_BASE}; ${registro.length} no registro; ${pendentes.length} pendente(s).`)
for (const m of pendentes) console.log('  ' + m.arquivo)
if (soListar || pendentes.length === 0) process.exit(0)

for (const m of pendentes) {
  console.log(`\n>>> aplicando ${m.arquivo}`)
  psql(['-f', path.join(dir, m.arquivo)])
  // A migração pode já ter se registrado (as de 28/11 fazem INSERT no fim); ON CONFLICT mantém uma linha só.
  psql(['-c', `insert into supabase_migrations.schema_migrations (version, name) select '${m.versao}', '${m.nome}' where not exists (select 1 from supabase_migrations.schema_migrations where version = '${m.versao}')`])
}
const depois = psql(['-At', '-c', 'select version from supabase_migrations.schema_migrations']).split('\n')
const faltam = pendentes.filter((m) => !depois.includes(m.versao))
if (faltam.length) {
  console.error('aplicar: registro divergente, faltam: ' + faltam.map((m) => m.versao).join(', '))
  process.exit(1)
}
console.log(`\naplicar: ${pendentes.length} migração(ões) aplicada(s) e registrada(s).`)
