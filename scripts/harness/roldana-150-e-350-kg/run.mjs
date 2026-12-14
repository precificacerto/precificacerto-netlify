// HARNESS da migração 20261214000700 (a variável R 150 / 350 kg e a ROL-19808 nas 16 tipologias da ROL-20089 fixa; a ROL19808 sem cor). PGlite em
// memória com as 16 linhas medidas em 14/12/2026 (quantidades reais) e uma tipologia de fora que NÃO pode mudar.
// Casos: aplica (16 R, 16 pares R=1/R=2 com a mesma quantidade, a de fora intacta, o item sem cor, logs); reaplicar aborta; uma 17ª ROL-20089
// sempre aborta; o item ROL19808 fora do medido aborta — e nada é gravado.
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const sql = fs.readFileSync(process.argv[2] ?? R + '/supabase/migrations/20261214000700_roldana_150_e_350_kg.sql', 'utf8')
const M = 'f0c69f9a-a650-49d7-a430-0401bb72779f', T = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb'
const Q = { JC200: 4, JC202: 6, JC301: 6, JC401: 8, JC402: 4, JC403: 8, JC501: 10, JC600: 12, JC601: 8, JC604: 12, JC800: 16, JC803: 12, JCT303: 8, JCT405: 12, 'MINIMALISTA-JC200': 4, PC200VZ: 4 }
const base = (extra = '') => `
CREATE TABLE users (id uuid PRIMARY KEY, is_super_admin boolean, created_at timestamptz DEFAULT now());
INSERT INTO users VALUES ('99999999-9999-4999-8999-999999999999', true, now());
CREATE TABLE superadmin_alteracao_log (id bigserial PRIMARY KEY, tenant_id uuid, tabela text, chave text, antes jsonb, depois jsonb, por uuid);
CREATE TABLE orcamentista_motor_tipologia_detalhe (motor_id uuid, tipologia text, linha text);
CREATE TABLE orcamentista_motor_tipologia (motor_id uuid, tipologia text, variaveis text[]);
CREATE TABLE orcamentista_motor_variavel (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, motor_id uuid, ordem integer NOT NULL CHECK (ordem >= 2), linha text, tipologia text NOT NULL, variavel text NOT NULL,
  descricao text, padrao text, min_max text, condicao text, opcoes text);
CREATE UNIQUE INDEX ON orcamentista_motor_variavel (motor_id, tipologia, ordem); CREATE UNIQUE INDEX ON orcamentista_motor_variavel (motor_id, tipologia, variavel);
CREATE TABLE orcamentista_motor_insumo (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, motor_id uuid, ordem integer NOT NULL CHECK (ordem >= 2), linha text, tipologia text NOT NULL, insumo text,
  descricao text, qtd text, condicao text, obs text, esp_vidro text);
CREATE UNIQUE INDEX ON orcamentista_motor_insumo (motor_id, tipologia, ordem);
CREATE TABLE orcamentista_tabela_item (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tabela_id uuid, codigo text, descricao text, cor text, custo numeric);
INSERT INTO orcamentista_tabela_item (tabela_id, codigo, descricao, cor, custo) VALUES ('${T}', 'ROL19808', 'ROLDANA DUPLA ATÉ 350 KG POR FOLHA PRETO', 'PRETO', 172);
` + Object.entries(Q).map(([t, q]) => `INSERT INTO orcamentista_motor_tipologia_detalhe VALUES ('${M}', '${t}', 'VEZA | L45'); INSERT INTO orcamentista_motor_tipologia VALUES ('${M}', '${t}', ARRAY['C']);
INSERT INTO orcamentista_motor_variavel (motor_id, ordem, tipologia, variavel, padrao) VALUES ('${M}', 5, '${t}', 'C', '1');
INSERT INTO orcamentista_motor_insumo (motor_id, ordem, tipologia, insumo, descricao, qtd, condicao) VALUES ('${M}', 9, '${t}', '${t.startsWith('MINIMALISTA') ? 'ROL-20089/VEZA' : 'ROL-20089'}', 'ROLDANA DUPLA ATÉ 200 KG POR FOLHA', '${q}', 'sempre'), ('${M}', 12, '${t}', 'FEC-1', 'FECHO', '1', 'sempre');`).join('\n')
  + `INSERT INTO orcamentista_motor_insumo (motor_id, ordem, tipologia, insumo, qtd, condicao) VALUES ('${M}', 9, 'RO60-PC201', 'ROL-413/VEZA', '4', '(C=1)');\n` + extra
const aplica = async (db) => { try { await db.exec(sql); return null } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; return e.message } }
const q = async (db, s) => (await db.query(s)).rows
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }
let db = new PGlite(); await db.exec(base())
const e0 = await aplica(db); t(e0 === null, 'A1 aplica' + (e0 ? ': ' + e0 : ''))
const v = await q(db, `select tipologia, ordem, padrao, opcoes from orcamentista_motor_variavel where variavel = 'R'`)
t(v.length === 16 && v.every((x) => x.ordem === 6 && x.padrao === '1' && /150 KG.*350 KG/.test(x.opcoes)), 'A2 16 variáveis R, depois da última ordem, padrão 1')
const pares = await q(db, `select a.tipologia, a.insumo a, b.insumo b, a.qtd qa, b.qtd qb, b.ordem bo from orcamentista_motor_insumo a join orcamentista_motor_insumo b on b.tipologia = a.tipologia and b.condicao = '(R=2)' where a.condicao = '(R=1)'`)
t(pares.length === 16 && pares.every((p) => p.qa === p.qb && p.b === p.a.replace('ROL-20089', 'ROL-19808') && p.bo === 13), 'A3 16 pares R=1 / R=2, mesma quantidade, a ROL-19808 depois da última ordem (13)')
t(pares.find((p) => p.tipologia === 'MINIMALISTA-JC200').b === 'ROL-19808/VEZA' && pares.find((p) => p.tipologia === 'JC800').qb === '16', 'A4 o sufixo /VEZA e a quantidade (16 na JC800) seguem a linha de origem')
t((await q(db, `select condicao from orcamentista_motor_insumo where tipologia = 'RO60-PC201'`))[0].condicao === '(C=1)', 'A5 a tipologia de fora fica intacta')
const it = (await q(db, `select cor, descricao, custo::float c from orcamentista_tabela_item`))[0]
t(it.cor === null && it.descricao === 'ROLDANA DUPLA ATÉ 350 KG POR FOLHA' && it.c === 172, 'A6 a ROL19808 sem cor, preço igual')
t((await q(db, `select count(*)::int n from superadmin_alteracao_log`))[0].n === 17, 'A7 17 logs (16 condições + o item)')
t((await q(db, `select count(*)::int n from orcamentista_motor_tipologia where 'R' = any(variaveis)`))[0].n === 16, 'A8 as 16 listam R')
t(/esperava 16 linhas/.test((await aplica(db)) ?? ''), 'A9 reaplicar aborta')
db = new PGlite(); await db.exec(base(`INSERT INTO orcamentista_motor_insumo (motor_id, ordem, tipologia, insumo, qtd, condicao) VALUES ('${M}', 20, 'JC200', 'ROL-20089', '2', 'sempre');`))
t(/esperava 16 linhas/.test((await aplica(db)) ?? ''), 'B1 uma ROL-20089 fixa a mais aborta')
db = new PGlite(); await db.exec(base(`UPDATE orcamentista_tabela_item SET cor = NULL;`))
t(/ROL19808 PRETO/.test((await aplica(db)) ?? '') && (await q(db, `select count(*)::int n from orcamentista_motor_variavel where variavel = 'R'`))[0].n === 0, 'C1 o item fora do medido aborta e nada grava')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
