const nextJest = require('next/jest')

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: './',
})

// Add any custom config to be passed to Jest
const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  // Fora do app Next: a cópia legada (web-app/), quando existir numa máquina, traz suítes que não são desta aplicação.
  testPathIgnorePatterns: [
    '<rootDir>/node_modules/',
    '<rootDir>/web-app/',
    // módulos de dados que os testes importam — não são suítes
    '/__tests__/fixtures/',
  ],
  testEnvironment: 'jest-environment-jsdom',
  moduleNameMapper: {
    // Alinha `@/*` (tsconfig path) à resolução de `jest.mock(...)`,
    // que não passa pelo babel/swc do next/jest.
    '^@/(.*)$': '<rootDir>/src/$1',
  },
}

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
module.exports = createJestConfig(customJestConfig)
