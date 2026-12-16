// HARNESS da migração 20261216000600 (a coluna `pedido` do item). NÃO TOCA PRODUÇÃO: PGlite em memória com
// orcamentista_levantamento_item nas colunas que importam, e duas linhas de antes.
//   (A) aplica: a coluna nula, a CHECK com a definição esperada, as linhas de antes intactas e sem pedido;
//   (B) a CHECK: vazio, espaço nas pontas e mais de 500 recusados; o texto certo aceito;
//   (C) reaplicar segue sem erro;
//   (D) a guarda aborta sem alterar: a tabela ausente; a coluna com outro tipo.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/pedido-do-item/run.mjs [caminho do .sql]
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const SQL = fs.readFileSync(process.argv[2] ?? R + '/supabase/migrations/20261216000600_pedido_do_item.sql', 'utf8')
const q = async (db, s) => (await db.query(s)).rows
const exec = async (db, sql) => { try { return await db.exec(sql) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
const TABELA = `CREATE TABLE orcamentista_levantamento_item (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, levantamento_id uuid NOT NULL,
    ordem int NOT NULL, tipologia text, largura_mm int, altura_mm int, obs text);
    INSERT INTO orcamentista_levantamento_item (tenant_id, levantamento_id, ordem, tipologia, largura_mm) VALUES
      ('20e08592-f957-4e72-b7eb-251387e34eb9', '5eccc000-3b4e-4445-b6b9-9dd65786324e', 1, 'BL65-JC200', 1500),
      ('20e08592-f957-4e72-b7eb-251387e34eb9', '5eccc000-3b4e-4445-b6b9-9dd65786324e', 2, null, 750);`
async function novo(sql = TABELA) { const db = new PGlite(); await db.exec(sql); return db }
let ok = 0, falhou = 0
const caso = (nome, cond) => { if (cond) ok++; else { falhou++; console.log('FALHOU:', nome) } }
const recusa = async (db, valor) => { try { await db.query(`UPDATE orcamentista_levantamento_item SET pedido = $1 WHERE ordem = 1`, [valor]); return false } catch (e) { return String(e.message).includes('pedido_forma') } }
{
    const db = await novo()
    await exec(db, SQL)
    const col = await q(db, `SELECT data_type, is_nullable, column_default FROM information_schema.columns WHERE table_name = 'orcamentista_levantamento_item' AND column_name = 'pedido'`)
    caso('A: a coluna text nula sem default', col.length === 1 && col[0].data_type === 'text' && col[0].is_nullable === 'YES' && col[0].column_default === null)
    caso('A: as linhas de antes intactas e sem pedido', (await q(db, `SELECT count(*)::int n FROM orcamentista_levantamento_item WHERE pedido IS NULL AND (tipologia = 'BL65-JC200' OR tipologia IS NULL)`))[0].n === 2)
    caso('B: vazio recusado', await recusa(db, ''))
    caso('B: espaço nas pontas recusado', await recusa(db, ' Persiana '))
    caso('B: mais de 500 recusado', await recusa(db, 'x'.repeat(501)))
    await db.query(`UPDATE orcamentista_levantamento_item SET pedido = $1 WHERE ordem = 1`, ['Persiana + vidros de correr | Linha 25 | 6T'])
    caso('B: o texto certo aceito', (await q(db, `SELECT pedido FROM orcamentista_levantamento_item WHERE ordem = 1`))[0].pedido === 'Persiana + vidros de correr | Linha 25 | 6T')
    await db.query(`UPDATE orcamentista_levantamento_item SET pedido = $1 WHERE ordem = 2`, ['x'.repeat(500)])
    caso('B: 500 aceito', (await q(db, `SELECT char_length(pedido)::int n FROM orcamentista_levantamento_item WHERE ordem = 2`))[0].n === 500)
    let msg = ''
    try { await exec(db, SQL) } catch (e) { msg = String(e.message) }
    caso('C: reaplicar segue', msg === '')
    caso('C: reaplicar não mexe no pedido', (await q(db, `SELECT count(*)::int n FROM orcamentista_levantamento_item WHERE pedido IS NOT NULL`))[0].n === 2)
}
{
    const db = new PGlite()
    let msg = ''
    try { await exec(db, SQL) } catch (e) { msg = String(e.message) }
    caso('D: a tabela ausente aborta', msg.includes('dependencia ausente'))
}
{
    const db = await novo(TABELA + ' ALTER TABLE orcamentista_levantamento_item ADD COLUMN pedido jsonb;')
    let msg = ''
    try { await exec(db, SQL) } catch (e) { msg = String(e.message) }
    caso('D: a coluna com outro tipo aborta', msg.includes('ja existe com o tipo jsonb'))
    caso('D: nada foi alterado (sem a CHECK)', (await q(db, `SELECT count(*)::int n FROM pg_constraint WHERE conname = 'orcamentista_levantamento_item_pedido_forma'`))[0].n === 0)
}
console.log(`${ok}/${ok + falhou}`)
process.exit(falhou ? 1 : 0)
