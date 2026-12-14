// HARNESS da migração 20261214000100 (puxador e rolete nas pivotantes VEZA; tabelas Perfix e Diversos; a Perfix na FERRAGENS da De Paula). NÃO TOCA
// PRODUÇÃO: PGlite em memória com as tabelas na estrutura de produção (colunas, índices únicos e CHECKs lidos em 14/12/2026) e o estado medido no mesmo
// dia: as 11 pivotantes, as 8 linhas da FRA-323 (sempre, (RP=1), (RP=2)), a FERRAGENS do Alumínio com VEZA (principal), Diversos (2) e Alumiconte (3).
// Casos: (A) aplica — tabelas, itens, vínculo, 33 variáveis, 121 insumos, FRA-323 só com FPP=2, ordens depois das existentes, logs; reaplicar aborta;
// (B) a Perfix já vinculada aborta; (C) uma FRA-323 a mais (condição não medida) aborta; (D) pivotante já com TPX aborta.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/puxador-e-rolete-das-pivotantes/run.mjs
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const MIG = process.argv[2] ?? R + '/supabase/migrations/20261214000100_puxador_e_rolete_das_pivotantes.sql'
const M = 'f0c69f9a-a650-49d7-a430-0401bb72779f', TEN = '20e08592-f957-4e72-b7eb-251387e34eb9', MPCAT = 'd2bc7948-cb44-42d1-9f67-14b029fe8198'
const PERFIX = '206da2df-9e0a-49ce-bee3-30955ccf852d', DIV = 'a054fa8c-4b45-4012-8837-a495e83bfe51', VEZA = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
const PIV = ['L30-PPILB-020', 'L30-PPILB-075', 'L30-PPILB-075EI', 'L30-PPIVVID', 'L30-PV201ST', 'L30-PPILB-008VIE', 'L42-PPVLB-010', 'L42-PPVLB-020', 'L42-PPVLB-030', 'MINIMALISTAPIVO HV', 'MINIMALISTAPIVO HV08']
const FRA = [['L30-PPILB-008VIE', '(RP=1)'], ['L30-PPILB-020', 'sempre'], ['L30-PPILB-075', 'sempre'], ['L30-PPILB-075EI', '(RP=1)'], ['L30-PPILB-075EI', '(RP=2)'], ['L30-PPIVVID', 'sempre'], ['L42-PPVLB-020', 'sempre'], ['L42-PPVLB-030', 'sempre']]
const exec = async (db, sql) => { try { return await db.exec(sql) } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; throw e } }
const arq = (f) => fs.readFileSync(f, 'utf8').split(String.fromCharCode(13)).join('')
const q = async (db, s) => (await db.query(s)).rows
const BASE = `
CREATE TABLE users (id uuid PRIMARY KEY, is_super_admin boolean, created_at timestamptz DEFAULT now());
INSERT INTO users VALUES ('99999999-9999-4999-8999-999999999999', true, now());
CREATE TABLE superadmin_alteracao_log (id bigserial PRIMARY KEY, tenant_id uuid, tabela text, chave text, antes jsonb, depois jsonb, por uuid, criado_em timestamptz DEFAULT now());
CREATE TABLE orcamentista_fornecedor (id uuid PRIMARY KEY, nome text NOT NULL);
INSERT INTO orcamentista_fornecedor VALUES ('${PERFIX}', 'PERFIX'), ('${DIV}', 'Diversos'), ('${VEZA}', 'VEZA'), ('7b4a777a-239c-4229-b8b3-d9a79f613c6f', 'ALUMICONTE');
CREATE TABLE orcamentista_tabela (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, fornecedor_id uuid NOT NULL REFERENCES orcamentista_fornecedor(id), arquivo_path text NOT NULL, arquivo_nome text NOT NULL,
  motor_path text, motor_nome text, vigencia text, criado_em timestamptz NOT NULL DEFAULT now(), criado_por uuid, familia text, vigente boolean NOT NULL DEFAULT false, categoria_chave text, arquivo_em timestamptz NOT NULL DEFAULT now(), desconto_pct numeric);
CREATE UNIQUE INDEX orcamentista_tabela_uma_vigente ON orcamentista_tabela (fornecedor_id, familia, categoria_chave) NULLS NOT DISTINCT WHERE vigente;
INSERT INTO orcamentista_tabela (fornecedor_id, arquivo_path, arquivo_nome, familia, vigente, categoria_chave) VALUES ('${VEZA}', 'x', 'x', 'ALUMINIO', true, 'FERRAGENS'), ('${DIV}', 'y', 'y', 'PVC', false, 'FERRAGENS');
CREATE TABLE orcamentista_tabela_item (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tabela_id uuid NOT NULL REFERENCES orcamentista_tabela(id) ON DELETE CASCADE, codigo text NOT NULL, descricao text,
  unidade text, segmento text, custo numeric, vendido_por text CHECK (vendido_por IN ('barra', 'unidade')), codigo_wvetro text, cor text);
CREATE TABLE orcamentista_mp_categoria (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, categoria_chave text NOT NULL);
INSERT INTO orcamentista_mp_categoria VALUES ('${MPCAT}', '${TEN}', 'FERRAGENS');
CREATE TABLE orcamentista_mp_categoria_fornecedor (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tenant_id uuid NOT NULL, mp_categoria_id uuid NOT NULL REFERENCES orcamentista_mp_categoria(id),
  fornecedor_id uuid NOT NULL REFERENCES orcamentista_fornecedor(id), principal boolean NOT NULL DEFAULT false, ordem integer NOT NULL);
CREATE UNIQUE INDEX ON orcamentista_mp_categoria_fornecedor (mp_categoria_id, fornecedor_id);
CREATE UNIQUE INDEX ON orcamentista_mp_categoria_fornecedor (mp_categoria_id) WHERE principal;
INSERT INTO orcamentista_mp_categoria_fornecedor (tenant_id, mp_categoria_id, fornecedor_id, principal, ordem) VALUES ('${TEN}', '${MPCAT}', '${VEZA}', true, 1), ('${TEN}', '${MPCAT}', '${DIV}', false, 2), ('${TEN}', '${MPCAT}', '7b4a777a-239c-4229-b8b3-d9a79f613c6f', false, 3);
CREATE TABLE orcamentista_motor_tipologia_detalhe (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, motor_id uuid, tipologia text NOT NULL, linha text, descricao text NOT NULL, ordem integer);
CREATE TABLE orcamentista_motor_tipologia (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, motor_id uuid, tipologia text NOT NULL, variaveis text[] NOT NULL);
CREATE TABLE orcamentista_motor_variavel (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, motor_id uuid, ordem integer NOT NULL CHECK (ordem >= 2), linha text, tipologia text NOT NULL, variavel text NOT NULL,
  descricao text, padrao text, min_max text, condicao text, opcoes text, condicao_opcoes text);
CREATE UNIQUE INDEX ON orcamentista_motor_variavel (motor_id, tipologia, ordem); CREATE UNIQUE INDEX ON orcamentista_motor_variavel (motor_id, tipologia, variavel);
CREATE TABLE orcamentista_motor_insumo (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, motor_id uuid, ordem integer NOT NULL CHECK (ordem >= 2), linha text, tipologia text NOT NULL, insumo text,
  descricao text, qtd text, condicao text, obs text, esp_vidro text);
CREATE UNIQUE INDEX ON orcamentista_motor_insumo (motor_id, tipologia, ordem);
`
const semear = () => PIV.map((t, i) => `INSERT INTO orcamentista_motor_tipologia_detalhe (motor_id, tipologia, linha, descricao, ordem) VALUES ('${M}', '${t}', 'VEZA | L', 'x', ${i + 2});
INSERT INTO orcamentista_motor_tipologia (motor_id, tipologia, variaveis) VALUES ('${M}', '${t}', ARRAY['M', 'X']);
INSERT INTO orcamentista_motor_variavel (motor_id, ordem, tipologia, variavel) VALUES ('${M}', 2, '${t}', 'M'), ('${M}', 5, '${t}', 'X');
INSERT INTO orcamentista_motor_insumo (motor_id, ordem, tipologia, insumo, qtd, condicao) VALUES ('${M}', 2, '${t}', 'PIV500/VEZA', '1', 'sempre'), ('${M}', 7, '${t}', 'NYL-042/VEZA', '8', 'sempre');`).join('\n')
  + FRA.map(([t, c], k) => `INSERT INTO orcamentista_motor_insumo (motor_id, ordem, tipologia, insumo, qtd, condicao) VALUES ('${M}', ${20 + k}, '${t}', 'FRA-323/VEZA', '1', '${c}');`).join('\n')
async function novo() { const db = new PGlite(); await exec(db, BASE + semear()); return db }
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }

let db = await novo()
try { await exec(db, arq(MIG)); t(true, 'A1 aplica') } catch (e) { t(false, 'A1 aplica: ' + e.message) }
const tabs = await q(db, `select t.fornecedor_id, t.familia, t.categoria_chave, t.vigente, count(i.*)::int n, sum(i.custo)::numeric s, string_agg(distinct i.unidade, ',') u from orcamentista_tabela t join orcamentista_tabela_item i on i.tabela_id = t.id group by 1,2,3,4 order by n desc`)
t(tabs.length === 2 && tabs[0].fornecedor_id === PERFIX && tabs[0].n === 9 && tabs[0].u === 'PAR' && tabs[0].vigente && tabs[0].familia === 'ALUMINIO' && tabs[0].categoria_chave === 'FERRAGENS', 'A2 a tabela da Perfix: 9 puxadores, unidade PAR, FERRAGENS ALUMINIO, vigente')
t(tabs[1].fornecedor_id === DIV && tabs[1].n === 2 && Number(tabs[1].s) === 505.71 && tabs[1].vigente, 'A3 a tabela de Diversos: os 2 roletes (111,45 + 394,26), vigente')
const v = await q(db, `select fornecedor_id, principal, ordem from orcamentista_mp_categoria_fornecedor where fornecedor_id = '${PERFIX}'`)
t(v.length === 1 && !v[0].principal && v[0].ordem === 4, 'A4 a Perfix é a 4ª da FERRAGENS, não principal')
const vars = await q(db, `select tipologia, variavel, ordem, padrao from orcamentista_motor_variavel where variavel in ('FPP','TPX','RLT') order by tipologia, ordem`)
t(vars.length === 33 && vars.filter((x) => x.tipologia === 'L30-PPILB-020').map((x) => [x.variavel, x.ordem, x.padrao]).join('|') === 'FPP,6,1|TPX,7,|RLT,8,1', 'A5 33 variáveis, depois da última ordem (FPP 6, TPX 7 sem padrão, RLT 8)')
const ins = await q(db, `select tipologia, insumo, qtd, ordem from orcamentista_motor_insumo where condicao like '(FPP=1)%' order by tipologia, ordem`)
const pv2 = ins.filter((x) => x.tipologia === 'L30-PV201ST' && /^2\d{4}$/.test(x.insumo))
t(ins.length === 121 && pv2.length === 9 && pv2.every((x) => x.qtd === '2') && ins.filter((x) => x.tipologia === 'L30-PPILB-020')[0].ordem === 22, 'A6 121 insumos; 2 pares na de 2 folhas; a ordem depois da última da semente (21)')
const fra = await q(db, `select condicao from orcamentista_motor_insumo where insumo = 'FRA-323/VEZA' order by condicao`)
t(fra.map((x) => x.condicao).join('|') === '(FPP=2)|(FPP=2)|(FPP=2)|(FPP=2)|(FPP=2)|(RP=1) and (FPP=2)|(RP=1) and (FPP=2)|(RP=2) and (FPP=2)', 'A7 a FRA-323 só com FPP=2')
t((await q(db, `select count(*)::int n from superadmin_alteracao_log where depois->>'origem' = '20261214000100'`))[0].n === 11, 'A8 11 logs (2 tabelas, o vínculo, 8 FRA-323)')
t((await q(db, `select count(*)::int n from orcamentista_motor_tipologia where 'TPX' = any(variaveis)`))[0].n === 11, 'A9 as 11 tipologias listam TPX')
const cond = await q(db, `select insumo, string_agg(distinct condicao, '|') c, count(*)::int n from orcamentista_motor_insumo where insumo like 'ROLETE-%' or insumo ~ '^2[0-9]{4}$' group by 1 order by 1`)
const pc = Object.fromEntries(cond.map((x) => [x.insumo, x.c + '#' + x.n]))
t(pc['ROLETE-1710'] === '(FPP=1) and (RLT=1)#11' && pc['ROLETE-4910'] === '(FPP=1) and (RLT=2)#11' && pc['22039'] === '(FPP=1) and (TPX=1000)#11' && pc['22466'] === '(FPP=1) and (TPX=2000)#11' && cond.length === 11, 'A11 cada insumo com a sua condição, nas 11 tipologias')
const vv = await q(db, `select variavel, string_agg(distinct coalesce(padrao,'∅') || '/' || opcoes, '|') o from orcamentista_motor_variavel where variavel in ('FPP','TPX','RLT') group by 1 order by 1`)
t(vv.length === 3 && vv[0].o.startsWith('1/1 = ROLETE') && vv[1].o.startsWith('1/1 = FECHADURA ROLETE 1710') && vv[2].o.startsWith('∅/300 = 300 MM'), 'A12 as opções e os padrões iguais nas 11 (FPP 1, RLT 1, TPX sem padrão)')
try { await exec(db, arq(MIG)); t(false, 'A10') } catch (e) { t(/ja esta na categoria/.test(e.message), 'A10 reaplicar aborta') }

db = await novo()
await db.exec(`insert into orcamentista_motor_insumo (motor_id, ordem, tipologia, insumo, qtd, condicao) values ('${M}', 40, 'L30-PPIVVID', 'FRA-323/VEZA', '1', '(RP=3)'), ('${M}', 41, 'L30-PPIVVID', 'FRA-323/VEZA', '1', 'sempre')`)
try { await exec(db, arq(MIG)); t(false, 'C1') } catch (e) { t(/esperava 8 linhas da FRA-323/.test(e.message), 'C1 FRA-323 fora do medido aborta') }

db = await novo()
await db.exec(`insert into orcamentista_motor_variavel (motor_id, ordem, tipologia, variavel) values ('${M}', 9, 'L42-PPVLB-010', 'TPX')`)
try { await exec(db, arq(MIG)); t(false, 'D1') } catch (e) { t(/ja tem FPP, TPX ou RLT/.test(e.message), 'D1 pivotante já com TPX aborta') }
t((await q(db, `select count(*)::int n from orcamentista_tabela_item`))[0].n === 0, 'D2 nada gravado')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
