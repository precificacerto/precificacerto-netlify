#!/usr/bin/env node
/**
 * 0091/0093 — O PIPELINE: aplica no banco as migrações PENDENTES (versão > linha de base, fora de supabase_migrations.schema_migrations),
 * uma a uma, em ordem, pela Management API do Supabase. Cada arquivo vai INTEIRO num só lote, com BEGIN/COMMIT, guarda e os blocos
 * DO $verifica$: se a verificação divergir, o SQL falha, a transação desfaz e este script falha em voz alta. Depois de cada uma registra a versão.
 *
 *   node scripts/migracoes/aplicar.js --listar   só diz o que aplicaria (leitura)
 *   node scripts/migracoes/aplicar.js            aplica
 *
 * Segredo: SUPABASE_ACCESS_TOKEN (GitHub Actions). O valor nunca é impresso. Projeto: jvthwpkwzpangnwhuyvj.
 */
const fs = require('node:fs')
const path = require('node:path')
const { migracoesPendentes, versoesRepetidas, LINHA_DE_BASE } = require('./portao')
const { criarCliente } = require('./api')

async function principal() {
  let db
  try {
    db = criarCliente({ token: process.env.SUPABASE_ACCESS_TOKEN })
  } catch (e) {
    console.error('aplicar: ' + e.message)
    process.exit(1)
  }
  const soListar = process.argv.includes('--listar')
  const dir = path.join(process.cwd(), 'supabase', 'migrations')

  const repetidas = versoesRepetidas(fs.readdirSync(dir))
  if (repetidas.length) throw new Error(repetidas.join(' '))
  const registro = await db.consulta('select version, name from supabase_migrations.schema_migrations')
  if (!Array.isArray(registro)) throw new Error('registro de migrações em formato inesperado')
  const pendentes = migracoesPendentes(fs.readdirSync(dir), registro)
  console.log(`aplicar: linha de base ${LINHA_DE_BASE}; ${registro.length} no registro; ${pendentes.length} pendente(s).`)
  for (const m of pendentes) console.log('  ' + m.arquivo)
  if (soListar || pendentes.length === 0) return

  for (const m of pendentes) {
    console.log(`\n>>> aplicando ${m.arquivo}`)
    await db.consulta(fs.readFileSync(path.join(dir, m.arquivo), 'utf8'))
    // A migração pode já ter se registrado (as de 28/11 fazem INSERT no fim): só entra se ainda não houver a versão.
    await db.consulta(
      `insert into supabase_migrations.schema_migrations (version, name) select '${m.versao}', '${m.nome}' where not exists (select 1 from supabase_migrations.schema_migrations where version = '${m.versao}')`,
    )
  }
  const depois = (await db.consulta('select version from supabase_migrations.schema_migrations')).map((r) => String(r.version))
  const faltam = pendentes.filter((m) => !depois.includes(m.versao))
  if (faltam.length) throw new Error('registro divergente, faltam: ' + faltam.map((m) => m.versao).join(', '))
  console.log(`\naplicar: ${pendentes.length} migração(ões) aplicada(s) e registrada(s).`)
}

principal().catch((e) => {
  console.error('aplicar: ' + e.message)
  process.exit(1)
})
