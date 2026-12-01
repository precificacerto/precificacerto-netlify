#!/usr/bin/env node
/**
 * 0091 — O PIPELINE: aplica no banco as migrações PENDENTES (versão > linha de base, fora de supabase_migrations.schema_migrations),
 * uma a uma, em ordem, pela Management API do Supabase (POST /v1/projects/<ref>/database/query). Cada migração traz BEGIN/COMMIT, guarda e os blocos DO $verifica$: se a
 * verificação divergir, a API devolve erro (a transação desfaz) e este script falha em voz alta. Depois de cada uma registra a versão.
 *
 *   node scripts/migracoes/aplicar.js --listar   só diz o que aplicaria (precisa do banco, só leitura)
 *   node scripts/migracoes/aplicar.js            aplica
 *
 * Segredo: SUPABASE_ACCESS_TOKEN (GitHub Actions; token de acesso pessoal do Supabase). O valor nunca é impresso. Projeto: jvthwpkwzpangnwhuyvj.
 */
const fs = require('node:fs')
const path = require('node:path')
const { migracoesPendentes, LINHA_DE_BASE } = require('./portao')

const PROJETO = 'jvthwpkwzpangnwhuyvj'
const ENDPOINT = `https://api.supabase.com/v1/projects/${PROJETO}/database/query`
const token = process.env.SUPABASE_ACCESS_TOKEN
if (!token) {
  console.error('aplicar: falta o segredo SUPABASE_ACCESS_TOKEN (GitHub: Settings → Secrets and variables → Actions).')
  process.exit(1)
}
const soListar = process.argv.includes('--listar')

// Executa SQL na Management API. Devolve as linhas (array). Erro HTTP ou do SQL derruba o script em voz alta, sem imprimir o token.
async function sql(query) {
  const r = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  const texto = (await r.text()).split(token).join('<SUPABASE_ACCESS_TOKEN>')
  if (!r.ok) {
    console.error(`aplicar: a API respondeu ${r.status}: ${texto.slice(0, 2000)}`)
    throw new Error(`consulta falhou (${r.status}): ${query.slice(0, 80).replace(/\s+/g, ' ')}`)
  }
  try {
    return JSON.parse(texto)
  } catch {
    return []
  }
}

async function main() {
  const dir = path.join(process.cwd(), 'supabase', 'migrations')
  const registro = (await sql('select version, name from supabase_migrations.schema_migrations')).map((l) => ({
    version: String(l.version),
    name: l.name == null ? '' : String(l.name),
  }))
  const pendentes = migracoesPendentes(fs.readdirSync(dir), registro)
  console.log(`aplicar: linha de base ${LINHA_DE_BASE}; ${registro.length} no registro; ${pendentes.length} pendente(s).`)
  for (const m of pendentes) console.log('  ' + m.arquivo)
  if (soListar || pendentes.length === 0) return

  for (const m of pendentes) {
    console.log(`\n>>> aplicando ${m.arquivo}`)
    // O arquivo inteiro, com seu BEGIN/COMMIT, guarda e DO $verifica$: se algo divergir, a API devolve erro e a transação desfaz.
    await sql(fs.readFileSync(path.join(dir, m.arquivo), 'utf8'))
    // A migração pode já ter se registrado (as de 28/11 fazem INSERT no fim); o NOT EXISTS mantém uma linha só.
    await sql(`insert into supabase_migrations.schema_migrations (version, name) select '${m.versao}', '${m.nome}' where not exists (select 1 from supabase_migrations.schema_migrations where version = '${m.versao}')`)
  }
  const depois = (await sql('select version from supabase_migrations.schema_migrations')).map((l) => String(l.version))
  const faltam = pendentes.filter((m) => !depois.includes(m.versao))
  if (faltam.length) {
    console.error('aplicar: registro divergente, faltam: ' + faltam.map((m) => m.versao).join(', '))
    process.exit(1)
  }
  console.log(`\naplicar: ${pendentes.length} migração(ões) aplicada(s) e registrada(s).`)
}

main().catch((e) => {
  console.error('aplicar: ' + e.message)
  process.exit(1)
})
