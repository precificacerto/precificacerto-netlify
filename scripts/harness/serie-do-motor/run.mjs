// HARNESS da migração 20261216000100 (a série do motor e o nome dos dois motores). NÃO TOCA PRODUÇÃO: PGlite em memória com as tabelas
// orcamentista_fornecedor, orcamentista_motor, orcamentista_motor_tipologia (a regravação da importação, com lista explícita de colunas) e o
// superadmin_alteracao_log, com as contagens por linha medidas em produção em 15/12/2026 (VEZA v2 263, VEZA v1 98, Wolf 170).
//   (A) aplica: a série de cada linha nos três motores, os dois nomes novos, o v1 intacto, 2 linhas de log, as colunas geradas;
//   (B) a regravação da importação (apaga e insere por lista de colunas) recalcula pasta_linha e serie; o UPDATE de linha também;
//       gravar a coluna gerada à mão é recusado (o UPDATE só aceita DEFAULT; o INSERT com valor também);
//   (C) os casos de borda da expressão: sem fornecedor, só o fornecedor, vazia, nula, número no meio, número colado em letra, mais de um número;
//   (D) a guarda aborta SEM gravar: reaplicar, contagem diferente, nome novo já tomado, motor arquivado, tipologia sem linha.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/serie-do-motor/run.mjs
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const SQL = fs.readFileSync(R + '/supabase/migrations/20261216000100_serie_do_motor_e_nome_dos_motores.sql', 'utf8')
const V2 = 'f0c69f9a-a650-49d7-a430-0401bb72779f', V1 = '822cd509-532a-4a6d-b250-1f34b05102c2', WOLF = '259035a9-2448-4b2a-81fa-5626e5fa985b'
const FV = 'f78703a6-cb62-4bfe-b85f-401b3255ef20', FW = '44c5c0fe-a0d3-4aab-802d-20a6eff3f654'
const exec = async (db, sql) => { try { return await db.exec(sql) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
const q = async (db, s) => (await db.query(s)).rows
const V2_LINHAS = [['VEZA | ACOPLE', 6], ['VEZA | BELÍSSIMA 40', 17], ['VEZA | BELÍSSIMA 65', 30], ['VEZA | BELÍSSIMA 80', 2], ['VEZA | FIXO', 9], ['VEZA | LINHA 25', 10],
    ['VEZA | LINHA 30', 33], ['VEZA | LINHA 42', 8], ['VEZA | LINHA 45 EURO DOOR', 99], ['VEZA | MAXIM-AR', 10], ['VEZA | PIVOTANTE MINIMALISTA', 2],
    ['VEZA | PORTÃO CONTRA PESO', 3], ['VEZA | PORTÃO DE CORRER', 1], ['VEZA | PORTÃO DE GIRO', 1], ['VEZA | REVESTIMENTO', 4], ['VEZA | ROMANA 125', 1],
    ['VEZA | ROMANA 60', 20], ['VEZA | ROMANA 80', 6], ['VEZA | STRONG LINE MINIMALISTA', 1]]
const V1_LINHAS = [['VEZA | ACOPLE', 2], ['VEZA | BELÍSSIMA 40', 3], ['VEZA | BELÍSSIMA 65', 12], ['VEZA | LINHA 25', 7], ['VEZA | LINHA 30', 37], ['VEZA | LINHA 42', 3],
    ['VEZA | MAXIM-AR BELÍSSIMA', 2], ['VEZA | MINIMALISTA', 1], ['VEZA | PORTÕES', 2], ['VEZA | REVESTIMENTO', 8], ['VEZA | ROMANA 60', 19], ['VEZA | ROMANA 80', 2]]
const WOLF_LINHAS = [['DESIGN', 1], ['EUROPA 42', 111], ['EUROPA 60', 58]]
const insere = (motor, linhas) => linhas.map(([l, n]) => `INSERT INTO orcamentista_motor_tipologia (motor_id, tipologia, linha, n_regras) SELECT '${motor}', '${motor.slice(0, 4)}-' || md5('${l}') || '-' || g, '${l}', 1 FROM generate_series(1, ${n}) g;`).join('\n')
async function novo(ajuste = '') {
    const db = new PGlite()
    await db.exec(`
CREATE TABLE orcamentista_fornecedor (id uuid PRIMARY KEY, nome text NOT NULL);
CREATE TABLE orcamentista_motor (id uuid PRIMARY KEY, fornecedor_id uuid NOT NULL REFERENCES orcamentista_fornecedor(id), nome text NOT NULL, arquivado_em timestamptz);
CREATE UNIQUE INDEX orcamentista_motor_nome_ativo ON orcamentista_motor (fornecedor_id, nome) WHERE arquivado_em IS NULL;
CREATE TABLE orcamentista_motor_tipologia (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, motor_id uuid NOT NULL REFERENCES orcamentista_motor(id), tipologia text NOT NULL, linha text, n_regras integer, UNIQUE (motor_id, tipologia));
CREATE TABLE superadmin_alteracao_log (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tenant_id uuid, tabela text NOT NULL, chave text NOT NULL, antes jsonb, depois jsonb, por uuid, em timestamptz NOT NULL DEFAULT now());
INSERT INTO orcamentista_fornecedor VALUES ('${FV}', 'VEZA COMÉRCIO DE ALUMINIO LTDA'), ('${FW}', 'Wolf Perfis PVC');
INSERT INTO orcamentista_motor VALUES ('${V2}', '${FV}', 'VEZA Alumínio v2', NULL), ('${V1}', '${FV}', 'VEZA Alumínio v1', NULL), ('${WOLF}', '${FW}', 'Motor_Wolf_PVC_rev2026-11-17 (7)', NULL);
INSERT INTO orcamentista_motor VALUES ('20f66b59-6ac8-4b59-8fbd-1b394d1bec6f', '${FW}', 'Motor_Wolf_PVC_rev2026-11-05 (1)', now());
${insere(V2, V2_LINHAS)}
${insere(V1, V1_LINHAS)}
${insere(WOLF, WOLF_LINHAS)}
${ajuste}`)
    return db
}
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }
const series = async (db, m) => (await q(db, `select pasta_linha || '/' || coalesce(serie, '-') k, count(*)::int n from orcamentista_motor_tipologia where motor_id='${m}' group by 1 order by 1`)).map((x) => `${x.k}=${x.n}`).join(', ')

let db = await novo()
try { await exec(db, SQL); t(true, 'A1 aplica') } catch (e) { t(false, 'A1 ' + e.message) }
t(await series(db, V2) === 'ACOPLE/-=6, BELÍSSIMA/40=17, BELÍSSIMA/65=30, BELÍSSIMA/80=2, FIXO/-=9, LINHA 45 EURO DOOR/-=99, LINHA/25=10, LINHA/30=33, LINHA/42=8, MAXIM-AR/-=10, PIVOTANTE MINIMALISTA/-=2, PORTÃO CONTRA PESO/-=3, PORTÃO DE CORRER/-=1, PORTÃO DE GIRO/-=1, REVESTIMENTO/-=4, ROMANA/125=1, ROMANA/60=20, ROMANA/80=6, STRONG LINE MINIMALISTA/-=1', 'A2 VEZA v2: ' + await series(db, V2))
t(await series(db, WOLF) === 'DESIGN/-=1, EUROPA/42=111, EUROPA/60=58', 'A3 Wolf, sem fornecedor na linha: ' + await series(db, WOLF))
t((await series(db, V1)).includes('BELÍSSIMA/40=3') && (await series(db, V1)).includes('MAXIM-AR BELÍSSIMA/-=2'), 'A4 VEZA v1 lido igual')
const nomes = Object.fromEntries((await q(db, `select id::text, nome from orcamentista_motor`)).map((x) => [x.id, x.nome]))
t(nomes[V2] === 'VEZA Alumínio' && nomes[WOLF] === 'Wolf PVC' && nomes[V1] === 'VEZA Alumínio v1' && nomes['20f66b59-6ac8-4b59-8fbd-1b394d1bec6f'] === 'Motor_Wolf_PVC_rev2026-11-05 (1)', 'A5 os dois nomes novos; o v1 e o arquivado não mudam')
const log = await q(db, `select chave, antes->'orcamentista_motor'->>'nome' a, depois->'orcamentista_motor'->>'nome' d, antes->>'migracao' m from superadmin_alteracao_log order by chave`)
t(log.length === 2 && log.every((l) => l.m === '20261216000100_serie_do_motor_e_nome_dos_motores') && log.find((l) => l.chave === WOLF)?.a === 'Motor_Wolf_PVC_rev2026-11-17 (7)' && log.find((l) => l.chave === WOLF)?.d === 'Wolf PVC', 'A6 duas linhas de log, antes e depois')
t((await q(db, `select count(*)::int n from orcamentista_motor_tipologia`))[0].n === 531, 'A7 nenhuma tipologia criada ou apagada (531)')

// (B) a importação apaga e regrava com lista explícita de colunas: a gerada se recalcula
await exec(db, `DELETE FROM orcamentista_motor_tipologia WHERE motor_id = '${WOLF}'; INSERT INTO orcamentista_motor_tipologia (motor_id, tipologia, linha, n_regras) VALUES ('${WOLF}', 'DP-02', 'EUROPA 60', 1), ('${WOLF}', 'X-1', 'DESIGN', 1);`)
t(await series(db, WOLF) === 'DESIGN/-=1, EUROPA/60=1', 'B1 a regravação recalcula: ' + await series(db, WOLF))
await exec(db, `UPDATE orcamentista_motor_tipologia SET linha = 'EUROPA 70' WHERE tipologia = 'DP-02'`)
t((await series(db, WOLF)).includes('EUROPA/70=1'), 'B2 o UPDATE de linha recalcula')
for (const col of ['pasta_linha', 'serie']) {
    try { await exec(db, `UPDATE orcamentista_motor_tipologia SET ${col} = 'X' WHERE tipologia = 'DP-02'`); t(false, 'B3 ' + col) } catch (e) { t(/can only be updated to DEFAULT/.test(e.message), `B3 gravar ${col} à mão é recusado`) }
}

try { await exec(db, `INSERT INTO orcamentista_motor_tipologia (motor_id, tipologia, linha, serie) VALUES ('${WOLF}', 'INS', 'EUROPA 60', '99')`); t(false, 'B4') } catch (e) { t(/cannot insert a non-DEFAULT value/.test(e.message), 'B4 o INSERT com a coluna gerada é recusado') }

// (C) a expressão, caso a caso
const casos = [['VEZA | BELÍSSIMA 40', 'BELÍSSIMA', '40'], ['EUROPA 42', 'EUROPA', '42'], ['  EUROPA 42  ', 'EUROPA', '42'], ['DESIGN', 'DESIGN', null], ['VEZA | LINHA 45 EURO DOOR', 'LINHA 45 EURO DOOR', null],
    ['  VEZA | ROMANA 125  ', 'ROMANA', '125'], ['VEZA | BELÍSSIMA 40X', 'BELÍSSIMA 40X', null], ['VEZA | A 1 2', 'A 1', '2'], ['VEZA | 40', '40', null],
    ['VEZA | MAXIM-AR', 'MAXIM-AR', null], ['A | B | C 9', 'B | C', '9'], ['VEZA |', null, null], ['VEZA | ', null, null], ['', null, null], ['   ', null, null]]
for (const [linha, pasta, serie] of casos) {
    await exec(db, `DELETE FROM orcamentista_motor_tipologia WHERE tipologia = 'CASO'; INSERT INTO orcamentista_motor_tipologia (motor_id, tipologia, linha) VALUES ('${V1}', 'CASO', '${linha}')`)
    const r = (await q(db, `select pasta_linha p, serie s from orcamentista_motor_tipologia where tipologia = 'CASO'`))[0]
    t(r.p === pasta && r.s === serie, `C ${JSON.stringify(linha)} → ${JSON.stringify(pasta)} / ${JSON.stringify(serie)} (veio ${JSON.stringify(r.p)} / ${JSON.stringify(r.s)})`)
}
await exec(db, `DELETE FROM orcamentista_motor_tipologia WHERE tipologia = 'CASO'; INSERT INTO orcamentista_motor_tipologia (motor_id, tipologia, linha) VALUES ('${V1}', 'CASO', NULL)`)
const nula = (await q(db, `select pasta_linha p, serie s from orcamentista_motor_tipologia where tipologia = 'CASO'`))[0]
t(nula.p === null && nula.s === null, 'C linha nula → pasta e série nulas (ausente não é "Sem linha")')

// (D) a guarda, sem gravar nada
const intacto = async (d) => (await q(d, `select count(*)::int n from information_schema.columns where table_name='orcamentista_motor_tipologia' and column_name in ('pasta_linha','serie')`))[0].n === 0
        && (await q(d, `select count(*)::int n from superadmin_alteracao_log`))[0].n === 0
        && (await q(d, `select nome from orcamentista_motor where id = '${V2}'`))[0].nome === 'VEZA Alumínio v2'
try { await exec(db, SQL); t(false, 'D1') } catch (e) { t(/ja existe/.test(e.message), 'D1 reaplicar aborta') }
db = await novo(`INSERT INTO orcamentista_motor_tipologia (motor_id, tipologia, linha) VALUES ('${V2}', 'EXTRA', 'VEZA | FIXO');`)
try { await exec(db, SQL); t(false, 'D2') } catch (e) { t(/264 tipologias no VEZA v2/.test(e.message) && await intacto(db), 'D2 uma tipologia a mais aborta sem gravar') }
db = await novo(`INSERT INTO orcamentista_motor VALUES ('aaaaaaaa-0000-4000-8000-000000000001', '${FW}', 'Wolf PVC', NULL);`)
try { await exec(db, SQL); t(false, 'D3') } catch (e) { t(/ja existe motor ativo com o nome/.test(e.message) && await intacto(db), 'D3 nome novo já tomado aborta') }
db = await novo(`INSERT INTO orcamentista_motor VALUES ('aaaaaaaa-0000-4000-8000-000000000002', '${FW}', 'Wolf PVC', now());`)
try { await exec(db, SQL); t(true, 'D4 o nome só em motor ARQUIVADO não impede'); t((await q(db, `select nome from orcamentista_motor where id = '${WOLF}'`))[0].nome === 'Wolf PVC', 'D4b e o Wolf ativo foi renomeado') } catch (e) { t(false, 'D4 ' + e.message) }
db = await novo(`UPDATE orcamentista_motor SET arquivado_em = now() WHERE id = '${V2}';`)
try { await exec(db, SQL); t(false, 'D5') } catch (e) { t(/nao esta ativo/.test(e.message) && await intacto(db).catch(() => true), 'D5 motor arquivado aborta') }
db = await novo(`UPDATE orcamentista_motor_tipologia SET linha = '  ' WHERE motor_id = '${V1}' AND tipologia = (SELECT min(tipologia) FROM orcamentista_motor_tipologia WHERE motor_id = '${V1}');`)
try { await exec(db, SQL); t(false, 'D6') } catch (e) { t(/1 tipologias sem linha/.test(e.message) && await intacto(db), 'D6 tipologia sem linha aborta') }
db = await novo(`UPDATE orcamentista_motor SET nome = 'outro nome' WHERE id = '${WOLF}';`)
try { await exec(db, SQL); t(false, 'D7') } catch (e) { t(/nao esta ativo com o nome/.test(e.message), 'D7 o motor com outro nome aborta') }
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
