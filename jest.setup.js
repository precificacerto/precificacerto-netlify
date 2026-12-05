/* global beforeEach, afterEach, expect, jest */
// Optional: configure or set up a testing framework before each test.
// If you delete this file, remove `setupFilesAfterEnv` from `jest.config.js`

// Used for __tests__/testing-library.js
// Learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom'

// O leitor do catálogo importa o cliente de serviço na carga (import estático, como o resto do lib; o require dinâmico quebrou a produção em 05/12/2026):
// chaves de teste, sem rede (o portão de rede bloqueia tudo fora do loopback); o teste que precisa do banco o troca por mock.
process.env.NEXT_PUBLIC_SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:54321'
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'chave-de-teste'

// Os textos dos agentes moram no CATÁLOGO (0135, 04/12/2026): o leitor do banco é trocado, em todo teste, pelos textos que a migração semeou. O leitor
// de verdade (`lerAgentesESecoes`, `montarTextosDosAgentes`, `instrucaoEfetiva`) fica o real e tem o teste próprio.
jest.mock('@/lib/atendimentos-ia/catalogo-de-agentes', () => ({
    ...jest.requireActual('@/lib/atendimentos-ia/catalogo-de-agentes'),
    lerTextosDosAgentes: async () => jest.requireActual('@/utils/__tests__/fixtures/agentes-do-catalogo').TEXTOS_DOS_AGENTES,
}))

// Portão de rede: nenhum teste abre conexão fora do loopback. A tentativa é bloqueada e o teste FALHA
// (dono do produto, 04/11/2026; o porquê está no módulo).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const portaoDeRede = require('./scripts/jest/portao-de-rede')
portaoDeRede.instalar()
beforeEach(() => portaoDeRede.zerar())
afterEach(() => {
    const violacoes = portaoDeRede.colher()
    if (violacoes.length) throw new Error(portaoDeRede.mensagem(violacoes, expect.getState().currentTestName))
})
