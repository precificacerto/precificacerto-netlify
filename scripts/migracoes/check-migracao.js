#!/usr/bin/env node
/**
 * 0091 — PORTÃO OBRIGATÓRIO da PR: toda migração NOVA (arquivo adicionado em supabase/migrations/ contra a base) passa por
 * `avaliarMigracao`. Base: $MIGRACAO_BASE, ou origin/main. Sai com 1 e diz o arquivo e a regra.
 */
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { avaliarMigracao, versoesRepetidas } = require('./portao')

const base = process.env.MIGRACAO_BASE || 'origin/main'
let saida
try {
  saida = execFileSync('git', ['diff', '--name-only', '--no-renames', '--diff-filter=A', `${base}...HEAD`, '--', 'supabase/migrations/'], { encoding: 'utf8' })
} catch (e) {
  console.error(`check-migracao: não consegui comparar com ${base}: ${e.message}`)
  process.exit(1)
}
// a versão repetida barra mesmo sem migração nova: a pasta inteira é conferida
const repetidas = versoesRepetidas(fs.readdirSync('supabase/migrations'))
for (const r of repetidas) console.error('✗ ' + r)
if (repetidas.length) process.exit(1)
const novos = saida.split('\n').map((s) => s.trim()).filter((s) => s.endsWith('.sql') && !path.basename(s).startsWith('rollback'))
if (novos.length === 0) {
  console.log('check-migracao: nenhuma migração nova nesta mudança.')
  process.exit(0)
}
let falhas = 0
for (const f of novos) {
  const problemas = avaliarMigracao(path.basename(f), fs.readFileSync(f, 'utf8'))
  if (problemas.length) {
    falhas += problemas.length
    for (const p of problemas) console.error('✗ ' + p)
  } else console.log('✓ ' + f)
}
process.exit(falhas ? 1 : 0)
