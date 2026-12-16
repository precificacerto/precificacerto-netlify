// HARNESS da migração 20261216000500 (a seção "Leitura da mensagem e condução" no agente BASE). NÃO TOCA PRODUÇÃO: PGlite em memória com
// orcamentista_agente_catalogo, orcamentista_agente_secao (as CHECKs e o UNIQUE (agente, ordem) de produção, lidos em 16/12/2026), users e
// superadmin_alteracao_log. O BASE é semeado com 10 seções de texto sintético; como a guarda e a verificação conferem md5 de PRODUÇÃO, o harness
// troca, numa cópia do arquivo, os dois md5 do texto montado pelos do texto sintético — o md5 da SEÇÃO nova fica o do arquivo (o texto é o mesmo).
// Os md5 de produção foram conferidos por consulta de leitura em 16/12/2026: o montado de hoje (f40c4d54…) e o montado com a seção (a11e854c…).
//   (A) aplica: 11 seções no BASE, a nova na ordem 11 com tipo, título, linha em branco e o texto do md5 da verificação; 1 log; os outros agentes intactos;
//   (B) a guarda aborta SEM gravar: reaplicar; o BASE editado; o título já existente em outro agente.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/secao-leitura-e-conducao/run.mjs [caminho do .sql]
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const ORIGINAL = fs.readFileSync(process.argv[2] ?? R + '/supabase/migrations/20261216000500_secao_leitura_e_conducao.sql', 'utf8')
const PROD_ANTES = 'f40c4d54c6504c2861095ad3c2c442d2'
const PROD_DEPOIS = 'a11e854c416f335c0f3556b954304e04'
const q = async (db, s, p = []) => (await db.query(s, p)).rows
const exec = async (db, sql) => { try { return await db.exec(sql) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
const JUNTA = "string_agg(CASE WHEN rn = 1 THEN '' WHEN em_branco_antes THEN E'\\n\\n' ELSE E'\\n' END || texto, '' ORDER BY ordem)"
const MONTADO = (agente) => `SELECT md5(${JUNTA}) m FROM (SELECT s.*, row_number() OVER (ORDER BY ordem) rn FROM orcamentista_agente_secao s WHERE agente = '${agente}' AND slot = 'UNICO') x`
async function novo(ajuste = '') {
    const db = new PGlite()
    await db.exec(`
        CREATE TABLE users (id uuid PRIMARY KEY, is_super_admin boolean);
        CREATE TABLE orcamentista_agente_catalogo (chave text PRIMARY KEY, nome text, descricao text, ordem int);
        CREATE TABLE orcamentista_agente_secao (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), agente text NOT NULL REFERENCES orcamentista_agente_catalogo(chave) ON DELETE RESTRICT,
            slot text NOT NULL CHECK (slot ~ '^[A-Z][A-Z0-9_]{0,19}$'), ordem int NOT NULL CHECK (ordem >= 1),
            tipo text NOT NULL CHECK (tipo = ANY (ARRAY['CABECALHO','PAPEL','REGRAS','PERGUNTAR','NAO_PERGUNTAR','TAREFA'])),
            titulo text NOT NULL CHECK (titulo = btrim(titulo) AND char_length(titulo) BETWEEN 1 AND 80), em_branco_antes boolean NOT NULL,
            texto text NOT NULL CHECK (texto = btrim(texto) AND char_length(texto) BETWEEN 1 AND 12000), versao int NOT NULL DEFAULT 1 CHECK (versao >= 1),
            atualizado_por uuid, atualizado_em timestamptz NOT NULL DEFAULT now(), UNIQUE (agente, ordem));
        CREATE TABLE superadmin_alteracao_log (id bigserial PRIMARY KEY, tenant_id uuid, tabela text, chave text, antes jsonb, depois jsonb, por uuid, em timestamptz DEFAULT now());
        INSERT INTO users VALUES ('aaaaaaaa-0000-0000-0000-000000000001', false), ('aaaaaaaa-0000-0000-0000-000000000002', true);
        INSERT INTO orcamentista_agente_catalogo VALUES ('BASE','Base','',1), ('LEVANTAMENTO','Levantamento','',2), ('CROQUI','Croqui','',5);
        INSERT INTO orcamentista_agente_secao (agente, slot, ordem, tipo, titulo, em_branco_antes, texto)
            SELECT 'BASE', 'UNICO', g, 'REGRAS', 'Seção ' || g, g > 1, 'Texto da seção ' || g FROM generate_series(1, 10) g;
        INSERT INTO orcamentista_agente_secao (agente, slot, ordem, tipo, titulo, em_branco_antes, texto) VALUES ('LEVANTAMENTO', 'ANTES', 11, 'PAPEL', 'Papel', false, 'Papel do levantamento');
        ${ajuste}`)
    return db
}
// os md5 do texto montado sintético: o de antes, e o de depois (com a seção do arquivo, passada como parâmetro)
const SECAO = ORIGINAL.split('$t$')[1]
const base0 = await novo()
const ANTES = (await q(base0, MONTADO('BASE')))[0].m
const DEPOIS = (await q(base0, `WITH y AS (SELECT ordem, em_branco_antes, texto FROM orcamentista_agente_secao WHERE agente = 'BASE' UNION ALL SELECT 11, true, $1::text)
    SELECT md5(${JUNTA}) m FROM (SELECT y.*, row_number() OVER (ORDER BY ordem) rn FROM y) x`, [SECAO]))[0].m
const SQL = ORIGINAL.replaceAll(PROD_ANTES, ANTES).replaceAll(PROD_DEPOIS, DEPOIS)
let ok = 0, falhou = 0
const caso = (nome, cond) => { if (cond) ok++; else { falhou++; console.log('FALHOU:', nome) } }
// o md5 de antes aparece no cabeçalho e na guarda; o de depois, na verificação
caso('o arquivo traz os dois md5 de produção', ORIGINAL.split(PROD_ANTES).length === 3 && ORIGINAL.split(PROD_DEPOIS).length === 2)
const aborta = async (nome, ajuste, trecho) => {
    const db = await novo(ajuste)
    const antes = (await q(db, 'SELECT count(*)::int n FROM orcamentista_agente_secao'))[0].n
    let msg = ''
    try { await exec(db, SQL) } catch (e) { msg = String(e.message) }
    caso(`${nome}: aborta com a frase`, msg.includes(trecho))
    caso(`${nome}: nada gravado`, (await q(db, 'SELECT count(*)::int n FROM orcamentista_agente_secao'))[0].n === antes && (await q(db, 'SELECT count(*)::int n FROM superadmin_alteracao_log'))[0].n === 0)
}
// (A)
{
    const db = await novo()
    await exec(db, SQL)
    const s = await q(db, `SELECT slot, tipo, titulo, em_branco_antes, md5(texto) m, atualizado_por FROM orcamentista_agente_secao WHERE agente = 'BASE' AND ordem = 11`)
    caso('A: a seção nova', s.length === 1 && s[0].slot === 'UNICO' && s[0].tipo === 'REGRAS' && s[0].titulo === 'Leitura da mensagem e condução' && s[0].em_branco_antes === true)
    caso('A: o texto é o do md5 da verificação', s[0].m === '5a246e23a84c674366c898ee4741b7ba')
    caso('A: gravada pelo super admin', s[0].atualizado_por === 'aaaaaaaa-0000-0000-0000-000000000002')
    caso('A: BASE com 11 seções e o montado novo', (await q(db, `SELECT count(*)::int n FROM orcamentista_agente_secao WHERE agente = 'BASE'`))[0].n === 11 && (await q(db, MONTADO('BASE')))[0].m === DEPOIS)
    caso('A: LEVANTAMENTO intacto', (await q(db, `SELECT texto FROM orcamentista_agente_secao WHERE agente = 'LEVANTAMENTO'`))[0].texto === 'Papel do levantamento')
    const logs = await q(db, `SELECT chave, antes, depois ->> 'origem' o FROM superadmin_alteracao_log`)
    caso('A: 1 log com a origem', logs.length === 1 && logs[0].o === '20261216000500' && logs[0].antes === null && logs[0].chave === 'BASE/UNICO/11')
    let msg = ''
    try { await exec(db, SQL) } catch (e) { msg = String(e.message) }
    caso('B: reaplicar aborta', msg.includes('guarda'))
    caso('B: reaplicar não grava', (await q(db, 'SELECT count(*)::int n FROM superadmin_alteracao_log'))[0].n === 1)
}
await aborta('B: BASE editado', `UPDATE orcamentista_agente_secao SET texto = 'editado' WHERE agente = 'BASE' AND ordem = 3;`, 'foi editado')
await aborta('B: título já existe', `INSERT INTO orcamentista_agente_secao (agente, slot, ordem, tipo, titulo, em_branco_antes, texto) VALUES ('CROQUI','UNICO',22,'REGRAS','Leitura da mensagem e condução',false,'x');`, 'ja existe a secao')
console.log(`${ok}/${ok + falhou}`)
process.exit(falhou ? 1 : 0)
