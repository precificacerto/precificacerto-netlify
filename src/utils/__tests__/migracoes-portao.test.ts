/**
 * 0091 — o portão da migração e a conta das pendentes (scripts/migracoes/portao.js). Cada caso falha sem a regra correspondente.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
const P = require('../../../scripts/migracoes/portao.js') as {
  LINHA_DE_BASE: string
  avaliarMigracao: (arquivo: string, sql: string) => string[]
  migracoesPendentes: (a: string[], r: { version: string; name: string }[], b?: string) => { arquivo: string; versao: string; nome: string }[]
  versoesRepetidas: (a: string[], b?: string) => string[]
}
/* eslint-enable @typescript-eslint/no-require-imports */
import fs from 'node:fs'
import path from 'node:path'

const BOA = `-- comentario com DROP e DELETE FROM que nao contam
BEGIN;
DO $guarda$ BEGIN IF to_regclass('public.t') IS NULL THEN RAISE EXCEPTION 'x'; END IF; END $guarda$;
ALTER TABLE public.t ADD COLUMN IF NOT EXISTS c text;
DO $verifica$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE column_name='c') THEN RAISE EXCEPTION 'y'; END IF; END $verifica$;
COMMIT;
`
const ARQ = '20261201000001_coluna_nova.sql'
const com = (trecho: string) => BOA.replace('COMMIT;', `${trecho}\nCOMMIT;`)

describe('0091 — portão da migração', () => {
  it('uma migração aditiva, com BEGIN/COMMIT, guarda e verificação, passa (DROP em comentário não conta)', () => {
    expect(P.avaliarMigracao(ARQ, BOA)).toEqual([])
  })
  it.each([
    ['DROP TABLE public.t;', /DROP/],
    ['ALTER TABLE public.t DROP COLUMN c;', /DROP/],
    ['TRUNCATE public.t;', /TRUNCATE/],
    ['DELETE FROM public.t WHERE true;', /DELETE FROM/],
    ['delete   from public.t;', /DELETE FROM/],
  ])('recusa %s sem a linha do PO', (trecho, re) => {
    const r = P.avaliarMigracao(ARQ, com(trecho))
    expect(r.length).toBe(1)
    expect(r[0]).toMatch(re)
    expect(r[0]).toContain('AUTORIZADO-PO')
  })
  it('a linha "-- AUTORIZADO-PO: AAAA-MM-DD motivo" libera; sem data ou sem motivo, não', () => {
    const t = 'DROP POLICY IF EXISTS p ON public.t;'
    expect(P.avaliarMigracao(ARQ, '-- AUTORIZADO-PO: 2026-12-01 troca de politica\n' + com(t))).toEqual([])
    expect(P.avaliarMigracao(ARQ, '-- AUTORIZADO-PO: troca\n' + com(t)).length).toBe(1)
    expect(P.avaliarMigracao(ARQ, '-- AUTORIZADO-PO: 2026-12-01\n' + com(t)).length).toBe(1)
  })
  it('ON DELETE CASCADE e REVOKE DELETE não são DELETE FROM', () => {
    expect(P.avaliarMigracao(ARQ, com('ALTER TABLE a ADD CONSTRAINT f FOREIGN KEY (b) REFERENCES c(id) ON DELETE RESTRICT;'))).toEqual([])
    expect(P.avaliarMigracao(ARQ, com('REVOKE DELETE ON public.t FROM authenticated;'))).toEqual([])
  })
  it('exige BEGIN, COMMIT, guarda e verificação', () => {
    expect(P.avaliarMigracao(ARQ, BOA.replace('BEGIN;', '')).join('|')).toContain('falta BEGIN')
    expect(P.avaliarMigracao(ARQ, BOA.replace('COMMIT;', '')).join('|')).toContain('falta COMMIT')
    expect(P.avaliarMigracao(ARQ, BOA.replace(/\$guarda\$/g, '$g$')).join('|')).toContain('falta a guarda')
    expect(P.avaliarMigracao(ARQ, BOA.replace(/\$verifica\$/g, '$v$')).join('|')).toContain('falta a verificação')
    expect(P.avaliarMigracao(ARQ, 'BEGIN; -- COMMIT; $guarda$ $verifica$').join('|')).toContain('falta COMMIT')
  })
  it('a versão tem de passar da linha de base, senão o pipeline nunca a aplicaria', () => {
    expect(P.avaliarMigracao('20261130000001_velha.sql', BOA).join('|')).toContain('linha de base')
    expect(P.avaliarMigracao('sem_versao.sql', BOA).join('|')).toContain('AAAAMMDDNNNNNN_')
    expect(P.avaliarMigracao('20261130000002_nova.sql', BOA)).toEqual([])
  })
  it('uma migração real revisada (20261128000001) só tropeça no DROP POLICY/TRIGGER IF EXISTS do idiom idempotente: pela regra do PO, isso pede a linha AUTORIZADO-PO', () => {
    const dir = path.join(__dirname, '../../../supabase/migrations')
    const f = '20261128000001_dicionario_do_agente.sql'
    const r = P.avaliarMigracao(f, fs.readFileSync(path.join(dir, f), 'utf8')).filter((x) => !x.includes('linha de base'))
    expect(r.length).toBe(1)
    expect(r[0]).toContain('DROP')
  })
})

describe('0091 — migrações pendentes', () => {
  const reg = [
    { version: '20261025142857', name: '20261025000003_levantamento_por_nome' },
    { version: '20261130000001', name: '20261130000001_snapshot_por_item_por_dentro_e_por_fora' },
  ]
  const arquivos = [
    '20261025000003_levantamento_por_nome.sql',
    '20261130000001_snapshot_por_item_por_dentro_e_por_fora.sql',
    '20261201000002_b.sql',
    '20261201000001_a.sql',
    'rollback_mrm.sql',
    'LEIAME.md',
  ]
  it('só o que passa da linha de base e não está no registro, em ordem de versão', () => {
    expect(P.migracoesPendentes(arquivos, reg).map((m) => m.arquivo)).toEqual(['20261201000001_a.sql', '20261201000002_b.sql'])
  })
  it('o que já está no registro (pela versão ou pelo nome) não volta', () => {
    const r = [...reg, { version: '20261201000001', name: 'qualquer' }, { version: '20261201999999', name: '20261201000002_b' }]
    expect(P.migracoesPendentes(arquivos, r)).toEqual([])
  })
  it('nada acima da linha de base é tocado, mesmo fora do registro (histórico aplicado à mão)', () => {
    expect(P.migracoesPendentes(['20260212000000_initial_schema.sql'], [])).toEqual([])
  })
  it('a linha de base é a última aplicada e conferida', () => {
    expect(P.LINHA_DE_BASE).toBe('20261130000001')
  })
})

describe('08/12/2026 — versão repetida', () => {
  it('duas migrações com a mesma versão acima da linha de base: barra, nomeando a versão e os dois arquivos', () => {
    const r = P.versoesRepetidas(['20261208000100_croqui.sql', '20261208000100_fiscal.sql', '20261208000200_outra.sql'])
    expect(r).toHaveLength(1)
    expect(r[0]).toContain('20261208000100')
    expect(r[0]).toContain('20261208000100_croqui.sql')
    expect(r[0]).toContain('20261208000100_fiscal.sql')
  })
  it('versões distintas, rollback e o histórico abaixo da linha de base (LEIA-ME dos prefixos) passam', () => {
    expect(P.versoesRepetidas(['20261208000100_a.sql', '20261208000200_b.sql', 'rollback_x.sql', 'rollback_y.sql',
      '20260310000003_soft_delete_is_active.sql', '20260310000003_split_labor_expense_group.sql'])).toEqual([])
  })
  it('a pasta do repositório não tem versão repetida acima da linha de base', () => {
    expect(P.versoesRepetidas(fs.readdirSync(path.join(process.cwd(), 'supabase/migrations')))).toEqual([])
  })
})

describe('0093 — Management API do Supabase no lugar da senha do banco', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const A = require('../../../scripts/migracoes/api.js') as {
    PROJETO: string
    criarCliente: (o: { token?: string; fetchImpl?: unknown }) => { consulta: (sql: string) => Promise<unknown>; url: string }
  }
  /* eslint-enable @typescript-eslint/no-require-imports */
  const resposta = (status: number, corpo: string) => ({ ok: status >= 200 && status < 300, status, text: async () => corpo })

  it('sem o token não nasce cliente (falha dizendo o nome do segredo)', () => {
    expect(() => A.criarCliente({ token: '' })).toThrow(/SUPABASE_ACCESS_TOKEN/)
  })
  it('POST em /v1/projects/<projeto>/database/query com Bearer e {"query": sql}', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(resposta(201, '[{"version":"1","name":"a"}]'))
    const db = A.criarCliente({ token: 'tok-secreto', fetchImpl })
    const linhas = await db.consulta('select 1')
    expect(linhas).toEqual([{ version: '1', name: 'a' }])
    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toBe('https://api.supabase.com/v1/projects/jvthwpkwzpangnwhuyvj/database/query')
    expect(A.PROJETO).toBe('jvthwpkwzpangnwhuyvj')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer tok-secreto')
    expect(JSON.parse(init.body)).toEqual({ query: 'select 1' })
  })
  it('erro da API falha em voz alta com o status e a mensagem, sem vazar o token', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(resposta(400, '{"message":"verificacao: esperava 3 colunas, tok-secreto"}'))
    const db = A.criarCliente({ token: 'tok-secreto', fetchImpl })
    let erro: Error | null = null
    try {
      await db.consulta('x')
    } catch (e) {
      erro = e as Error
    }
    expect(erro).toBeInstanceOf(Error)
    expect(erro!.message).toContain('400')
    expect(erro!.message).toContain('verificacao: esperava 3 colunas')
    expect(erro!.message).not.toContain('tok-secreto')
  })
  it('resposta que não é JSON também falha', async () => {
    const db = A.criarCliente({ token: 't', fetchImpl: jest.fn().mockResolvedValue(resposta(200, '<html>')) })
    await expect(db.consulta('x')).rejects.toThrow(/não é JSON/)
  })
  it('o pipeline não usa mais a senha do banco nem o psql', () => {
    const raiz = path.join(__dirname, '../../..')
    const aplicar = fs.readFileSync(path.join(raiz, 'scripts/migracoes/aplicar.js'), 'utf8')
    const wf = fs.readFileSync(path.join(raiz, '.github/workflows/migrar.yml'), 'utf8')
    expect(aplicar).not.toMatch(/SUPABASE_DB_URL|spawnSync|psql/)
    expect(wf).not.toMatch(/SUPABASE_DB_URL|psql/)
    expect(wf).toContain('secrets.SUPABASE_ACCESS_TOKEN')
  })
})
