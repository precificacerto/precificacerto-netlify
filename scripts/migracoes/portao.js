/**
 * 0091 — O PORTÃO DA MIGRAÇÃO e a conta das PENDENTES. Módulo PURO (sem rede, sem banco, sem arquivo): quem lê o disco e o git é
 * `check-migracao.js`; quem fala com o banco é `aplicar.js`. Assim o jest prova as regras sem tocar em nada.
 *
 * REGRA (dono do produto, 01/12/2026): a migração entra pelo repositório e é aplicada pelo pipeline depois do merge com os portões
 * verdes. SQL de dado também é migração. `DROP`, `TRUNCATE`, `DELETE` e `ALTER ... DROP` continuam proibidos, a menos que a migração
 * traga a linha `-- AUTORIZADO-PO: AAAA-MM-DD <motivo>`, escrita pelo PO (o executor nunca a escreve). Toda migração nova exige
 * BEGIN/COMMIT, uma guarda (`$guarda$`) e uma verificação (`$verifica$`).
 */

// A última migração já aplicada à mão e conferida (20261130000001, 0071). O pipeline só toca no que for MAIOR que isto.
const LINHA_DE_BASE = '20261130000001'

const AUTORIZACAO = /^[ \t]*--[ \t]*AUTORIZADO-PO:[ \t]*\d{4}-\d{2}-\d{2}[ \t]+\S+/m

/** Tira os comentários (-- e / * * /) para que "DROP" numa explicação não conte. As strings ficam: DROP dentro de $fn$ conta. */
function semComentarios(sql) {
  return String(sql)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
}

/** Versão = os dígitos antes do primeiro "_" do nome do arquivo. */
function versaoDoArquivo(arquivo) {
  const m = /^(\d{8,14})_/.exec(arquivo)
  return m ? m[1] : null
}

/**
 * Lista de problemas (vazia = passa) de UMA migração nova. `arquivo` é o nome base (ex.: 20261201000001_algo.sql).
 */
function avaliarMigracao(arquivo, sql) {
  const problemas = []
  const versao = versaoDoArquivo(arquivo)
  if (!versao) problemas.push(`${arquivo}: o nome precisa começar por AAAAMMDDNNNNNN_ (a versão).`)
  else if (versao <= LINHA_DE_BASE) {
    problemas.push(`${arquivo}: a versão ${versao} não é maior que a linha de base ${LINHA_DE_BASE}; o pipeline nunca a aplicaria.`)
  }
  const codigo = semComentarios(sql)
  const autorizada = AUTORIZACAO.test(String(sql))
  if (!autorizada) {
    const proibidos = [
      [/\bDROP\b/i, 'DROP (inclui ALTER ... DROP)'],
      [/\bTRUNCATE\b/i, 'TRUNCATE'],
      [/\bDELETE\s+FROM\b/i, 'DELETE FROM'],
    ]
    for (const [re, nome] of proibidos) {
      if (re.test(codigo)) {
        problemas.push(`${arquivo}: tem ${nome} sem a linha "-- AUTORIZADO-PO: AAAA-MM-DD <motivo>" escrita pelo PO.`)
      }
    }
  }
  if (!/^[ \t]*BEGIN[ \t]*;/im.test(codigo)) problemas.push(`${arquivo}: falta BEGIN;.`)
  if (!/^[ \t]*COMMIT[ \t]*;/im.test(codigo)) problemas.push(`${arquivo}: falta COMMIT;.`)
  if (!/\$guarda\$/i.test(codigo)) problemas.push(`${arquivo}: falta a guarda (bloco DO $guarda$ ... $guarda$).`)
  if (!/\$verifica\$/i.test(codigo)) problemas.push(`${arquivo}: falta a verificação (bloco DO $verifica$ ... $verifica$).`)
  return problemas
}

/**
 * As migrações que o pipeline aplica: arquivos do repositório com versão MAIOR que a linha de base e ainda fora do registro.
 * `registro` = linhas de supabase_migrations.schema_migrations ({version, name}). Casa pela versão OU pelo nome (a migração
 * aplicada à mão ganha versão com a hora da aplicação, e o nome guarda o do arquivo). Ordem: pela versão.
 */
function migracoesPendentes(arquivos, registro, linhaDeBase = LINHA_DE_BASE) {
  const versoes = new Set(registro.map((r) => String(r.version)))
  const nomes = new Set(registro.map((r) => String(r.name)))
  return arquivos
    .filter((a) => a.endsWith('.sql') && !a.startsWith('rollback'))
    .map((a) => ({ arquivo: a, versao: versaoDoArquivo(a), nome: a.replace(/\.sql$/, '') }))
    .filter((m) => m.versao && m.versao > linhaDeBase)
    .filter((m) => !versoes.has(m.versao) && !nomes.has(m.nome) && !nomes.has(m.nome.replace(/^\d+_/, '')))
    .sort((a, b) => (a.versao < b.versao ? -1 : a.versao > b.versao ? 1 : a.arquivo < b.arquivo ? -1 : 1))
}

/**
 * As VERSÕES REPETIDAS acima da linha de base (08/12/2026): duas migrações com a mesma versão e só uma entra no banco. O registro casa
 * pela versão, e a segunda passa por aplicada sem ter rodado (a 20261204000500 do texto da proposta e a 20261208000100 do croqui, achadas
 * em 08/12/2026). Lista de mensagens; vazia = passa. O que está abaixo da linha de base é histórico aplicado à mão (LEIA-ME dos prefixos).
 */
function versoesRepetidas(arquivos, linhaDeBase = LINHA_DE_BASE) {
  const porVersao = new Map()
  for (const a of arquivos) {
    if (!a.endsWith('.sql')) continue // rollback_* não tem versão: versaoDoArquivo o deixa de fora
    const v = versaoDoArquivo(a)
    if (!v || v <= linhaDeBase) continue
    porVersao.set(v, [...(porVersao.get(v) ?? []), a])
  }
  return [...porVersao.entries()]
    .filter(([, lista]) => lista.length > 1)
    .map(([v, lista]) => `a versão ${v} está em ${lista.length} migrações (${lista.sort().join(', ')}); só uma entraria no banco. Use o número seguinte ao último da pasta.`)
}

module.exports = { LINHA_DE_BASE, semComentarios, versaoDoArquivo, avaliarMigracao, migracoesPendentes, versoesRepetidas }
