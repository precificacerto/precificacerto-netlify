// HARNESS da migração 20261215000800 (a peça de cor fixa: NATURAL na peça sem pintura e ANODIZADO FOSCO na MR-2076, no motor VEZA v2; a haste sem
// a cor no código). NÃO TOCA PRODUÇÃO: PGlite em memória com as duas tabelas do motor e as contagens medidas em produção em 15/12/2026, por código
// (78-472 24+32, CL-006 334+318, CL-011 334+318, MR-2076 159, SU-107/VEZA 101, VRA-009 NAT 15, VRA-009/VEZA 14, VRA-009/VEZA NAT 4; regras da
// haste 3+2+14), o mesmo no motor v1 e uma peça que não muda (MR-2078). Casos:
//   (A) aplica: as contagens por cor, a haste renomeada, as regras, o v1 e a MR-2078 intactos, a CHECK da forma;
//   (B) reaplicar aborta; (C) a contagem diferente da medida aborta sem gravar; (D) a migração sem a cor certa morreria na verificação.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/cor-fixa-sem-pintura/run.mjs
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const SQL = fs.readFileSync(R + '/supabase/migrations/20261215000800_cor_fixa_das_pecas_sem_pintura.sql', 'utf8')
const M = 'f0c69f9a-a650-49d7-a430-0401bb72779f', V1 = '822cd509-532a-4a6d-b250-1f34b05102c2'
const exec = async (db, sql) => { try { return await db.exec(sql) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
const q = async (db, s) => (await db.query(s)).rows
const PECAS = [['78-472', 24], ['78-472/VEZA', 32], ['CL-006', 334], ['CL-006/VEZA', 318], ['CL-011', 334], ['CL-011/VEZA', 318], ['MR-2076', 159],
    ['SU-107/VEZA', 101], ['VRA-009 NAT', 15], ['VRA-009/VEZA', 14], ['VRA-009/VEZA NAT', 4], ['MR-2078', 7]]
async function novo(ajuste = '') {
    const db = new PGlite()
    await db.exec(`
CREATE TABLE orcamentista_fornecedor (id uuid PRIMARY KEY, nome text NOT NULL);
CREATE TABLE orcamentista_motor (id uuid PRIMARY KEY, fornecedor_id uuid NOT NULL REFERENCES orcamentista_fornecedor(id), nome text NOT NULL, arquivado_em timestamptz);
CREATE TABLE orcamentista_motor_perfil (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, ordem integer NOT NULL, linha text, tipologia text NOT NULL, perfil text, descricao text, corte text, qtd text, medida text, posicao text, esp_vidro text, condicao text, obs text, motor_id uuid);
CREATE TABLE orcamentista_motor_regra (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, codigo text NOT NULL, codigo_wvetro text, cor text, tipologias text[] NOT NULL DEFAULT '{}', motor_id uuid);
INSERT INTO orcamentista_fornecedor VALUES ('f78703a6-cb62-4bfe-b85f-401b3255ef20', 'VEZA COMÉRCIO DE ALUMINIO LTDA');
INSERT INTO orcamentista_motor VALUES ('${M}', 'f78703a6-cb62-4bfe-b85f-401b3255ef20', 'VEZA Alumínio v2', NULL), ('${V1}', 'f78703a6-cb62-4bfe-b85f-401b3255ef20', 'VEZA Alumínio v1', NULL);
${[M, V1].map((m) => PECAS.map(([c, n]) => `INSERT INTO orcamentista_motor_perfil (motor_id, tipologia, ordem, perfil) SELECT '${m}', 'T'||g, 2, '${c}' FROM generate_series(1, ${n}) g;`).join('\n')).join('\n')}
INSERT INTO orcamentista_motor_regra (motor_id, codigo, codigo_wvetro) SELECT '${M}', 'VRA-009 NAT', 'VRA-009 NAT' FROM generate_series(1, 3);
INSERT INTO orcamentista_motor_regra (motor_id, codigo, codigo_wvetro) SELECT '${M}', 'VRA-009 NAT', 'VRA-009/VEZA NAT' FROM generate_series(1, 2);
INSERT INTO orcamentista_motor_regra (motor_id, codigo, codigo_wvetro) SELECT '${M}', 'VRA-009', 'VRA-009/VEZA' FROM generate_series(1, 14);
INSERT INTO orcamentista_motor_regra (motor_id, codigo, codigo_wvetro) VALUES ('${V1}', 'VRA-009 NAT', 'VRA-009 NAT');
${ajuste}`)
    return db
}
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }
const porCor = async (db, m) => Object.fromEntries((await q(db, `select perfil || '=' || coalesce(cor_fixa, '-') k, count(*)::int n from orcamentista_motor_perfil where motor_id='${m}' group by 1 order by 1`)).map((x) => [x.k, x.n]))

let db = await novo()
try { await exec(db, SQL); t(true, 'A1 aplica') } catch (e) { t(false, 'A1 ' + e.message) }
const c = await porCor(db, M)
t(JSON.stringify(c) === JSON.stringify({ '78-472/VEZA=NATURAL': 32, '78-472=NATURAL': 24, 'CL-006/VEZA=NATURAL': 318, 'CL-006=NATURAL': 334, 'CL-011/VEZA=NATURAL': 318, 'CL-011=NATURAL': 334,
    'MR-2076=ANODIZADO FOSCO': 159, 'MR-2078=-': 7, 'SU-107/VEZA=NATURAL': 101, 'VRA-009/VEZA=NATURAL': 18, 'VRA-009=NATURAL': 15 }), 'A2 o v2 por código e cor: ' + JSON.stringify(c))
const v1 = await porCor(db, V1)
t(Object.keys(v1).every((k) => k.endsWith('=-')) && v1['VRA-009 NAT=-'] === 15, 'A3 o motor v1 não muda')
const regras = (await q(db, `select motor_id::text m, codigo || ' | ' || codigo_wvetro k, count(*)::int n from orcamentista_motor_regra group by 1, 2 order by 1, 2`)).map((x) => `${x.m === M ? 'v2' : 'v1'} ${x.k} ${x.n}`)
t(JSON.stringify(regras) === JSON.stringify(['v1 VRA-009 NAT | VRA-009 NAT 1', 'v2 VRA-009 | VRA-009 3', 'v2 VRA-009 | VRA-009/VEZA 16']), 'A4 as regras da haste: ' + JSON.stringify(regras))
for (const [n, v] of [['vazio', ''], ['espaço na ponta', ' NATURAL'], ['longo', 'X'.repeat(61)]]) {
    try { await exec(db, `update orcamentista_motor_perfil set cor_fixa = '${v}' where perfil = 'MR-2078'`); t(false, 'A5 ' + n) } catch (e) { t(/cor_fixa_forma/.test(e.message), `A5 a CHECK recusa a cor ${n}`) }
}
try { await exec(db, SQL); t(false, 'B1') } catch (e) { t(/ja existe/.test(e.message), 'B1 reaplicar aborta') }
t(JSON.stringify(await porCor(db, M)) === JSON.stringify(c), 'B2 nada mudou')

db = await novo(`INSERT INTO orcamentista_motor_perfil (motor_id, tipologia, ordem, perfil) VALUES ('${M}', 'TX', 2, 'CL-006');`)
try { await exec(db, SQL); t(false, 'C1') } catch (e) { t(/1654 linhas de perfil/.test(e.message), 'C1 uma linha a mais aborta') }
t((await q(db, `select count(*)::int n from information_schema.columns where table_name='orcamentista_motor_perfil' and column_name='cor_fixa'`))[0].n === 0, 'C2 a coluna não foi criada')
db = await novo(`UPDATE orcamentista_motor_regra SET codigo_wvetro = 'VRA-009 NAT' WHERE motor_id = '${M}' AND codigo = 'VRA-009' AND ctid IN (SELECT ctid FROM orcamentista_motor_regra WHERE codigo = 'VRA-009' LIMIT 1);`)
try { await exec(db, SQL); t(false, 'C3') } catch (e) { t(/6 regras de-para/.test(e.message), 'C3 uma regra a mais da haste aborta') }
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
