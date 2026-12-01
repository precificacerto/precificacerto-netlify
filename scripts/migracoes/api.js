/**
 * 0093 — fala com o banco pela MANAGEMENT API do Supabase (POST /v1/projects/<ref>/database/query), com o token de acesso pessoal
 * (SUPABASE_ACCESS_TOKEN), no lugar da senha do banco. `fetchImpl` é injetável para o jest. O token nunca entra em mensagem de erro.
 */
const PROJETO = 'jvthwpkwzpangnwhuyvj'

function criarCliente({ token, fetchImpl = globalThis.fetch, projeto = PROJETO, base = 'https://api.supabase.com' } = {}) {
  if (!token) throw new Error('falta o segredo SUPABASE_ACCESS_TOKEN (GitHub: Settings → Secrets and variables → Actions).')
  const url = `${base}/v1/projects/${projeto}/database/query`
  /** Executa o SQL inteiro, como um único lote. Devolve as linhas (array) do último comando que devolve linhas. */
  async function consulta(sql) {
    const r = await fetchImpl(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: sql }),
    })
    const texto = await r.text()
    if (!r.ok) {
      const msg = texto.split(token).join('<SUPABASE_ACCESS_TOKEN>').slice(0, 1500)
      throw new Error(`a API do Supabase respondeu ${r.status}: ${msg}`)
    }
    try {
      return JSON.parse(texto)
    } catch {
      throw new Error('a API do Supabase devolveu algo que não é JSON: ' + texto.slice(0, 200))
    }
  }
  return { consulta, url }
}

module.exports = { PROJETO, criarCliente }
