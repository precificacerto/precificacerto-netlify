// HARNESS da migração 20261214000300 (embalagens divididas, cor BRANCO no Alumínio, tabelas do puxador e dos roletes sem família, Perfix na FERRAGENS
// do PVC, puxador e rolete nas pivotantes de PVC). NÃO TOCA PRODUÇÃO: PGlite em memória, com o estado medido em 14/12/2026 — as insumos das DP-168 e
// DP-169 do retrato de produção (a DP-170 com as mesmas condições), a VEZA FERRAGENS, as duas tabelas da 20261214000100, os vínculos e o PERFIL do Alumínio.
// Casos: (A) aplica, cada parte; reaplicar aborta; (B) a cor predominante já escrita aborta; (C) uma linha a mais com MF aborta; (D) a Perfix já no PVC
// aborta; (E) tabela sem família já vigente de Diversos aborta — e nada é gravado.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/puxador-pvc-embalagens-cor/run.mjs [migração]
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const MIG = process.argv[2] ?? R + '/supabase/migrations/20261214000300_puxador_pvc_embalagens_e_cor_do_aluminio.sql'
const FIX = JSON.parse(fs.readFileSync(R + '/src/utils/__tests__/fixtures/motor-veza/pivotantes-pvc-14-12-2026.json', 'utf8'))
const sql = fs.readFileSync(MIG, 'utf8')
const T = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb', PM = '259035a9-2448-4b2a-81fa-5626e5fa985b', TEN = '20e08592-f957-4e72-b7eb-251387e34eb9'
const PERFIX = '206da2df-9e0a-49ce-bee3-30955ccf852d', DIV = 'a054fa8c-4b45-4012-8837-a495e83bfe51', TP = 'b285e9f0-e1e9-5c1f-8671-86c052bfac0e', TR = '75af7497-e2d9-5149-b774-d92f4d200a71'
const PVC = 'daa73935-89dc-4c6b-849a-6d8a40924eba', ALU = 'e02d74ab-ec65-4ad3-a06b-957dff7b36d2'
const lit = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`)
const ins168 = FIX.insumo.filter((x) => x.tipologia === 'DP-168')
const insumos = [...FIX.insumo, ...ins168.map((x) => ({ ...x, tipologia: 'DP-170' }))]
const vars = [...FIX.variavel, ...FIX.variavel.filter((x) => x.tipologia === 'DP-168').map((x) => ({ ...x, tipologia: 'DP-170' }))]
const BASE = `
CREATE TABLE users (id uuid PRIMARY KEY, is_super_admin boolean, created_at timestamptz DEFAULT now());
INSERT INTO users VALUES ('99999999-9999-4999-8999-999999999999', true, now());
CREATE TABLE superadmin_alteracao_log (id bigserial PRIMARY KEY, tenant_id uuid, tabela text, chave text, antes jsonb, depois jsonb, por uuid);
CREATE TABLE orcamentista_tabela (id uuid PRIMARY KEY, fornecedor_id uuid, familia text, categoria_chave text, vigente boolean NOT NULL DEFAULT false);
CREATE UNIQUE INDEX orcamentista_tabela_uma_vigente ON orcamentista_tabela (fornecedor_id, familia, categoria_chave) NULLS NOT DISTINCT WHERE vigente;
INSERT INTO orcamentista_tabela VALUES ('${T}', 'f78703a6-cb62-4bfe-b85f-401b3255ef20', 'ALUMINIO', 'FERRAGENS', true), ('${TP}', '${PERFIX}', 'ALUMINIO', 'FERRAGENS', true),
  ('${TR}', '${DIV}', 'ALUMINIO', 'FERRAGENS', true), ('67269352-6d74-42cb-8b8e-bef362b76e93', '${DIV}', 'PVC', 'FERRAGENS', false);
CREATE TABLE orcamentista_tabela_item (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tabela_id uuid NOT NULL REFERENCES orcamentista_tabela(id), codigo text NOT NULL,
  descricao text, unidade text, segmento text, secao text, vendido_por text CHECK (vendido_por IN ('barra','unidade')), cor text, custo numeric, pacote text,
  cred_icms_pct numeric, cred_pis_cofins_pct numeric, cred_ipi_pct numeric, credito_pct numeric, credito_valor numeric, custo_liquido numeric, referencia_perfil text);
CREATE TABLE orcamentista_mp_categoria (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, categoria_chave text NOT NULL, config jsonb, atualizado_por uuid);
INSERT INTO orcamentista_mp_categoria VALUES ('${PVC}', '${TEN}', 'FERRAGENS', NULL, NULL),
  ('${ALU}', '${TEN}', 'PERFIL', '{"cores": ["NATURAL", "BRANCO", "PINTURA PRETO FOSCO"], "serra_mm": 5}', NULL);
CREATE TABLE orcamentista_mp_categoria_fornecedor (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tenant_id uuid NOT NULL, mp_categoria_id uuid NOT NULL REFERENCES orcamentista_mp_categoria(id),
  fornecedor_id uuid NOT NULL, principal boolean NOT NULL DEFAULT false, ordem integer NOT NULL);
CREATE UNIQUE INDEX ON orcamentista_mp_categoria_fornecedor (mp_categoria_id, fornecedor_id);
INSERT INTO orcamentista_mp_categoria_fornecedor (tenant_id, mp_categoria_id, fornecedor_id, principal, ordem) VALUES
  ('${TEN}', '${PVC}', '11111111-1111-4111-8111-111111111111', true, 1), ('${TEN}', '${PVC}', '22222222-2222-4222-8222-222222222222', false, 2), ('${TEN}', '${PVC}', '${DIV}', false, 3);
CREATE TABLE orcamentista_motor_tipologia_detalhe (motor_id uuid, tipologia text, linha text);
CREATE TABLE orcamentista_motor_tipologia (motor_id uuid, tipologia text, variaveis text[]);
CREATE TABLE orcamentista_motor_variavel (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, motor_id uuid, ordem integer NOT NULL CHECK (ordem >= 2), linha text, tipologia text NOT NULL, variavel text NOT NULL,
  descricao text, padrao text, min_max text, condicao text, opcoes text, condicao_opcoes text);
CREATE UNIQUE INDEX ON orcamentista_motor_variavel (motor_id, tipologia, ordem); CREATE UNIQUE INDEX ON orcamentista_motor_variavel (motor_id, tipologia, variavel);
CREATE TABLE orcamentista_motor_insumo (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, motor_id uuid, ordem integer NOT NULL CHECK (ordem >= 2), linha text, tipologia text NOT NULL, insumo text,
  descricao text, qtd text, condicao text, obs text, esp_vidro text);
CREATE UNIQUE INDEX ON orcamentista_motor_insumo (motor_id, tipologia, ordem);
` + ['DP-168', 'DP-169', 'DP-170'].map((t) => `INSERT INTO orcamentista_motor_tipologia_detalhe VALUES ('${PM}', '${t}', 'EUROPA 60'); INSERT INTO orcamentista_motor_tipologia VALUES ('${PM}', '${t}', ARRAY['ARE','CA','UT']);`).join('\n')
  + vars.map((x, k) => `INSERT INTO orcamentista_motor_variavel (motor_id, ordem, tipologia, variavel, padrao, condicao, opcoes) VALUES ('${PM}', ${x.tipologia === 'DP-170' ? 4000 + k : x.ordem}, ${lit(x.tipologia)}, ${lit(x.variavel)}, ${lit(x.padrao)}, ${lit(x.condicao)}, ${lit(x.opcoes)});`).join('\n')
  + insumos.map((x, k) => `INSERT INTO orcamentista_motor_insumo (motor_id, ordem, tipologia, insumo, qtd, condicao) VALUES ('${PM}', ${x.tipologia === 'DP-170' ? 40000 + k : x.ordem}, ${lit(x.tipologia)}, ${lit(x.insumo)}, ${lit(x.qtd)}, ${lit(x.condicao)});`).join('\n')
  + `INSERT INTO orcamentista_tabela_item (tabela_id, codigo, cor, custo, credito_pct, referencia_perfil) VALUES ('${T}', 'CRE17021', NULL, 36, 20.14, 'CRE-17021-PT60');`
async function novo(extra = '') { const db = new PGlite(); await db.exec(BASE + extra); return db }
const q = async (db, s) => (await db.query(s)).rows
const aplica = async (db) => { try { await db.exec(sql); return null } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; return e.message } }
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }

let db = await novo()
const e0 = await aplica(db); t(e0 === null, 'A1 aplica' + (e0 ? ': ' + e0 : ''))
const it = Object.fromEntries((await q(db, `select codigo, cor, custo::text c, pacote, credito_valor::text cv, referencia_perfil ref from orcamentista_tabela_item`)).map((x) => [x.codigo, x]))
t(Number(it.TAM017B.c) === 0.419 && Number(it.TAM018P.c) === 0.289 && Number(it.CON321B.c) === 0.746 && Number(it.DRE450P.c) === 3.24 && Number(it.SUP650P.c) === 0.816667, 'A2 o pacote dividido pela embalagem (20, 20, 10, 2, 6)')
t(it.SUP650P.cor === 'PRETO' && !it.SUP650B && it.CON320B.ref === 'CON-320' && /^10 por embalagem \(WVetro 11,40 o pacote\)$/.test(it.CON320P.pacote), 'A3 cores e a nota da embalagem')
t(!Object.values(it).some((x) => x.ref === 'CAL-19528'), 'A4 o CAL-19528 (embalagem não dita) fica de fora')
t(Number(it.ESQ201P.c) === 0.071875 && Number(it.RAL250B.c) === 0.048 && Number(it.GUI900P.c) === 3.0325 && it.CNX200.cor === null && Number(it.CNX200.c) === 0.196 && Number(it.BAT050B.c) === 1.7, 'A4b os 7 da planilha 2 (16, 50, 4, 50 e 10 por embalagem; NATURAL sem cor)')
const cfg = (await q(db, `select config, atualizado_por from orcamentista_mp_categoria where id = '${ALU}'`))[0]
t(cfg.config.cor_predominante === 'BRANCO' && cfg.config.serra_mm === 5 && cfg.config.cores.length === 3 && cfg.atualizado_por, 'A5 cor predominante BRANCO no Alumínio, o resto da config intacto')
t((await q(db, `select count(*)::int n from orcamentista_tabela where id in ('${TP}','${TR}') and familia is null and vigente`))[0].n === 2, 'A6 as tabelas do puxador e dos roletes sem família')
const v = await q(db, `select fornecedor_id, principal, ordem from orcamentista_mp_categoria_fornecedor where mp_categoria_id = '${PVC}' and fornecedor_id = '${PERFIX}'`)
t(v.length === 1 && !v[0].principal && v[0].ordem === 4, 'A7 a Perfix é a 4ª da FERRAGENS do PVC')
t((await q(db, `select count(*)::int n from orcamentista_motor_variavel where variavel in ('FPP','TPX','RLT')`))[0].n === 9, 'A8 9 variáveis')
const novos = await q(db, `select tipologia, insumo, ordem from orcamentista_motor_insumo where condicao like '(FPP=1)%' order by tipologia, ordem`)
const max168 = Math.max(...FIX.insumo.filter((x) => x.tipologia === 'DP-168').map((x) => x.ordem))
t(novos.length === 33 && novos[0].ordem === max168 + 1, 'A9 33 insumos, depois da última ordem')
const cond = Object.fromEntries((await q(db, `select insumo, string_agg(distinct condicao, '|') c, count(*)::int n from orcamentista_motor_insumo where condicao like '(FPP=1)%' group by 1`)).map((x) => [x.insumo, x.c + '#' + x.n]))
t(cond['ROLETE-1710'] === '(FPP=1) and (RLT=1)#3' && cond['ROLETE-4910'] === '(FPP=1) and (RLT=2)#3' && cond['22039'] === '(FPP=1) and (TPX=1000)#3' && Object.keys(cond).length === 11, 'A9b cada insumo com a sua condição, nas 3 tipologias')
const fpp2 = await q(db, `select insumo, condicao from orcamentista_motor_insumo where condicao like '% and (FPP=2)'`)
t(fpp2.length === 39 && fpp2.every((x) => /MF|^\(UP=1\)/.test(x.condicao)) && fpp2.filter((x) => x.insumo === 'PUXPIV').length === 3, 'A10 39 linhas (fechadura MF e PUXPIV) só com FPP=2')
t((await q(db, `select count(*)::int n from orcamentista_motor_insumo where condicao like '%MF%' and condicao not like '% and (FPP=2)'`))[0].n === 0, 'A11 nenhuma linha de MF ficou sem FPP=2')
t((await q(db, `select count(*)::int n from superadmin_alteracao_log`))[0].n === 1 + 2 + 1 + 39, 'A12 log: cor, 2 tabelas, vínculo, 39 insumos')
t((await q(db, `select count(*)::int n from superadmin_alteracao_log where tenant_id = '${TEN}'`))[0].n === 2, 'A13 os dois dados de conta logados com o tenant')
t(/ja esta na VEZA FERRAGENS|ja tem FPP/.test((await aplica(db)) ?? ''), 'A14 reaplicar aborta')

db = await novo(`UPDATE orcamentista_mp_categoria SET config = config || '{"cor_predominante": "NATURAL"}' WHERE id = '${ALU}';`)
t(/PERFIL do Aluminio/.test((await aplica(db)) ?? ''), 'B1 cor predominante já escrita aborta (não sobrescreve)')
db = await novo(`INSERT INTO orcamentista_motor_insumo (motor_id, ordem, tipologia, insumo, qtd, condicao) VALUES ('${PM}', 99999, 'DP-169', 'X', '1', '(MF=3)');`)
t(/esperava 39 linhas/.test((await aplica(db)) ?? ''), 'C1 linha de MF fora do medido aborta')
db = await novo(`INSERT INTO orcamentista_mp_categoria_fornecedor (tenant_id, mp_categoria_id, fornecedor_id, principal, ordem) VALUES ('${TEN}', '${PVC}', '${PERFIX}', false, 5);`)
t(/Perfix ja esta na FERRAGENS do PVC/.test((await aplica(db)) ?? ''), 'D1 a Perfix já no PVC aborta')
db = await novo(`INSERT INTO orcamentista_tabela VALUES ('33333333-3333-4333-8333-333333333333', '${DIV}', NULL, 'FERRAGENS', true);`)
t(/sem familia da Perfix ou de Diversos/.test((await aplica(db)) ?? ''), 'E1 tabela sem família vigente de Diversos aborta')
t((await q(db, 'select count(*)::int n from orcamentista_tabela_item'))[0].n === 1 && (await q(db, 'select count(*)::int n from superadmin_alteracao_log'))[0].n === 0, 'E2 nada gravado')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
