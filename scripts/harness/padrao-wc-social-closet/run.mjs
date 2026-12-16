// HARNESS da migração 20261216000400 (o padrão por ambiente de WC Social e Closet da De Paula). NÃO TOCA PRODUÇÃO: PGlite em memória com
// tenants, users, orcamentista_padrao_ambiente (PK tenant + ambiente, como em produção em 16/12/2026) e superadmin_alteracao_log, e os 6
// padrões que a De Paula tem hoje (20261209000200).
//   (A) aplica: as 2 linhas novas com os valores, os 6 de antes intactos, 2 logs com a origem, outra empresa intocada;
//   (B) a guarda aborta SEM gravar: reaplicar; "wc social" (outra caixa) já gravado; a empresa ausente.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/padrao-wc-social-closet/run.mjs [caminho do .sql]
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const SQL = fs.readFileSync(process.argv[2] ?? R + '/supabase/migrations/20261216000400_padrao_wc_social_e_closet.sql', 'utf8')
const DP = '20e08592-f957-4e72-b7eb-251387e34eb9', OUTRA = '11111111-1111-1111-1111-111111111111'
const q = async (db, s) => (await db.query(s)).rows
const exec = async (db, sql) => { try { return await db.exec(sql) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
async function novo(ajuste = '') {
    const db = new PGlite()
    await db.exec(`
        CREATE TABLE tenants (id uuid PRIMARY KEY);
        CREATE TABLE users (id uuid PRIMARY KEY, is_super_admin boolean);
        CREATE TABLE orcamentista_padrao_ambiente (tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE, ambiente text NOT NULL,
            vidro_padrao text, tipologia_usual text, atualizado_por uuid REFERENCES users(id) ON DELETE SET NULL, atualizado_em timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (tenant_id, ambiente));
        CREATE TABLE superadmin_alteracao_log (id bigserial PRIMARY KEY, tenant_id uuid, tabela text, chave text, antes jsonb, depois jsonb, por uuid, em timestamptz DEFAULT now());
        INSERT INTO tenants VALUES ('${DP}'), ('${OUTRA}');
        INSERT INTO users VALUES ('aaaaaaaa-0000-0000-0000-000000000001', false), ('aaaaaaaa-0000-0000-0000-000000000002', true);
        INSERT INTO orcamentista_padrao_ambiente (tenant_id, ambiente, vidro_padrao, tipologia_usual)
            SELECT '${DP}', a, 'mini boreal 4 mm', 'maxim-ar' FROM unnest(ARRAY['Banho','Banho Suíte','Banho Social','Banheiro','Lavabo','WC']) a;
        INSERT INTO orcamentista_padrao_ambiente (tenant_id, ambiente, vidro_padrao) VALUES ('${OUTRA}', 'Closet', 'incolor 4 mm');
        ${ajuste}`)
    return db
}
let ok = 0, falhou = 0
const caso = (nome, cond) => { if (cond) ok++; else { falhou++; console.log('FALHOU:', nome) } }
const aborta = async (nome, ajuste, trecho) => {
    const db = await novo(ajuste)
    const antes = await q(db, 'SELECT count(*)::int n FROM orcamentista_padrao_ambiente')
    let msg = ''
    try { await exec(db, SQL) } catch (e) { msg = String(e.message) }
    const depois = await q(db, 'SELECT count(*)::int n FROM orcamentista_padrao_ambiente')
    const logs = await q(db, 'SELECT count(*)::int n FROM superadmin_alteracao_log')
    caso(`${nome}: aborta com a frase`, msg.includes(trecho))
    caso(`${nome}: nada gravado`, antes[0].n === depois[0].n && logs[0].n === 0)
}
// (A)
{
    const db = await novo()
    await exec(db, SQL)
    const novas = await q(db, `SELECT ambiente, vidro_padrao, tipologia_usual, atualizado_por FROM orcamentista_padrao_ambiente WHERE tenant_id = '${DP}' AND ambiente IN ('WC Social','Closet') ORDER BY 1`)
    caso('A: 2 linhas novas', novas.length === 2 && novas.every((r) => r.vidro_padrao === 'mini boreal 4 mm' && r.tipologia_usual === 'maxim-ar'))
    caso('A: quem gravou é o super admin', novas.every((r) => r.atualizado_por === 'aaaaaaaa-0000-0000-0000-000000000002'))
    caso('A: os 6 de antes intactos', (await q(db, `SELECT count(*)::int n FROM orcamentista_padrao_ambiente WHERE tenant_id = '${DP}'`))[0].n === 8)
    const logs = await q(db, `SELECT tenant_id, chave, antes, depois ->> 'origem' o FROM superadmin_alteracao_log ORDER BY chave`)
    caso('A: 2 logs com a origem', logs.length === 2 && logs.every((l) => l.o === '20261216000400' && l.antes === null && l.tenant_id === DP))
    caso('A: outra empresa intocada', (await q(db, `SELECT vidro_padrao FROM orcamentista_padrao_ambiente WHERE tenant_id = '${OUTRA}'`))[0].vidro_padrao === 'incolor 4 mm')
    // (B) reaplicar
    let msg = ''
    try { await exec(db, SQL) } catch (e) { msg = String(e.message) }
    caso('B: reaplicar aborta', msg.includes('ja tem padrao para WC Social ou Closet'))
    caso('B: reaplicar não grava log', (await q(db, 'SELECT count(*)::int n FROM superadmin_alteracao_log'))[0].n === 2)
}
await aborta('B: "wc social" em outra caixa', `INSERT INTO orcamentista_padrao_ambiente (tenant_id, ambiente) VALUES ('${DP}', 'wc social');`, 'ja tem padrao para WC Social ou Closet')
await aborta('B: empresa ausente', `DELETE FROM tenants WHERE id = '${DP}';`, 'nao existe')
console.log(`${ok}/${ok + falhou}`)
process.exit(falhou ? 1 : 0)
