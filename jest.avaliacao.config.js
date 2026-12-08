// A AVALIAÇÃO DO AGENTE (etapa 0, 08/12/2026): roda o agente DE VERDADE (modelo real, configuração lida de produção, conversa em
// memória) contra os casos de `scripts/avaliacao-do-agente/casos/`. Fora da suíte: sem `jest.setup.js` (que troca os textos dos agentes por
// fixtures e corta a rede). Rode com `npm run avaliacao:agente`.
const nextJest = require('next/jest')

module.exports = nextJest({ dir: './' })({
  testEnvironment: 'node',
  testMatch: ['<rootDir>/scripts/avaliacao-do-agente/**/*.avaliacao.ts'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testTimeout: 1_800_000,
})
