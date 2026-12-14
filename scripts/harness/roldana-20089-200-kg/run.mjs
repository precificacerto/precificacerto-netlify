// HARNESS da migração 20261214000800 (a opção 1 das 16 variáveis R da 20261214000700: 150 kg → 200 kg). PGlite em memória: aplica a 000700 sobre
// as 16 tipologias como medidas em 14/12/2026 e depois a 000800. Casos: as 16 com 200/350, a R de outra tipologia intacta, 16 logs; reaplicar aborta;
// sem a 000700 aborta sem gravar.
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const m700 = fs.readFileSync(R + '/supabase/migrations/20261214000700_roldana_150_e_350_kg.sql', 'utf8')
const m800 = fs.readFileSync(process.argv[2] ?? R + '/supabase/migrations/20261214000800_roldana_20089_200_kg.sql', 'utf8')
const M = 'f0c69f9a-a650-49d7-a430-0401bb72779f', T = 'df6ca6da-fce3-5b27-b57f-6639d030ceeb'
const TIPS = ['JC200', 'JC202', 'JC301', 'JC401', 'JC402', 'JC403', 'JC501', 'JC600', 'JC601', 'JC604', 'JC800', 'JC803', 'JCT303', 'JCT405', 'MINIMALISTA-JC200', 'PC200VZ']
const base = `
CREATE TABLE users (id uuid PRIMARY KEY, is_super_admin boolean, created_at timestamptz DEFAULT now());
INSERT INTO users VALUES ('99999999-9999-4999-8999-999999999999', true, now());
CREATE TABLE superadmin_alteracao_log (id bigserial PRIMARY KEY, tenant_id uuid, tabela text, chave text, antes jsonb, depois jsonb, por uuid);
CREATE TABLE orcamentista_motor_tipologia_detalhe (motor_id uuid, tipologia text, linha text);
CREATE TABLE orcamentista_motor_tipologia (motor_id uuid, tipologia text, variaveis text[]);
CREATE TABLE orcamentista_motor_variavel (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, motor_id uuid, ordem integer NOT NULL, linha text, tipologia text NOT NULL, variavel text NOT NULL,
  descricao text, padrao text, min_max text, condicao text, opcoes text);
CREATE TABLE orcamentista_motor_insumo (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, motor_id uuid, ordem integer NOT NULL, linha text, tipologia text NOT NULL, insumo text,
  descricao text, qtd text, condicao text, obs text, esp_vidro text);
CREATE TABLE orcamentista_tabela_item (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tabela_id uuid, codigo text, descricao text, cor text, custo numeric);
INSERT INTO orcamentista_tabela_item (tabela_id, codigo, cor, custo) VALUES ('${T}', 'ROL19808', 'PRETO', 172);
INSERT INTO orcamentista_motor_variavel (motor_id, ordem, tipologia, variavel, opcoes) VALUES ('${M}', 3, 'RO60-PC409', 'R', '1 = ROLDANA DUPLA (80 KG POR FOLHA) [1]; 2 = ROLDANA(150 KG POR FOLHA) [2]');
` + TIPS.map((t) => `INSERT INTO orcamentista_motor_tipologia_detalhe VALUES ('${M}', '${t}', 'L45'); INSERT INTO orcamentista_motor_tipologia VALUES ('${M}', '${t}', ARRAY['C']);
INSERT INTO orcamentista_motor_insumo (motor_id, ordem, tipologia, insumo, descricao, qtd, condicao) VALUES ('${M}', 9, '${t}', '${t.startsWith('MINIMALISTA') ? 'ROL-20089/VEZA' : 'ROL-20089'}', 'ROLDANA DUPLA ATÉ 200 KG POR FOLHA', '4', 'sempre');`).join('\n')
const aplica = async (db, s) => { try { await db.exec(s); return null } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; return e.message } }
const q = async (db, s) => (await db.query(s)).rows
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }
let db = new PGlite(); await db.exec(base)
t((await aplica(db, m700)) === null, 'A0 a 000700 aplica')
const e = await aplica(db, m800); t(e === null, 'A1 a 000800 aplica' + (e ? ': ' + e : ''))
const v = await q(db, `select tipologia, opcoes from orcamentista_motor_variavel where variavel = 'R'`)
t(v.filter((x) => x.opcoes === '1 = ROLDANA ATÉ 200 KG POR FOLHA (ROL-20089) [1]; 2 = ROLDANA ATÉ 350 KG POR FOLHA (ROL-19808) [2]').length === 16, 'A2 as 16 com 200 / 350 kg')
t(v.find((x) => x.tipologia === 'RO60-PC409').opcoes.startsWith('1 = ROLDANA DUPLA (80 KG'), 'A3 a R da Romana intacta')
t((await q(db, `select count(*)::int n from superadmin_alteracao_log where depois->>'origem' = '20261214000800'`))[0].n === 16, 'A4 16 logs')
t(/esperava as 16/.test((await aplica(db, m800)) ?? ''), 'A5 reaplicar aborta')
db = new PGlite(); await db.exec(base)
t(/esperava as 16/.test((await aplica(db, m800)) ?? '') && (await q(db, `select count(*)::int n from superadmin_alteracao_log`))[0].n === 0, 'B1 sem a 000700 aborta e nada grava')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
