// HARNESS da migração 20261214000500 (as 6 cores do Alumínio a R$ 75,00/kg nas tabelas de perfil e de instalação da VEZA). PGlite em memória com as
// duas tabelas e referências como medidas em 14/12/2026 (RO-322 em 5 cores; RO-014 na instalação; CM-100 só em NATURAL e GRAFITE; CL-006 em NATURAL).
// Casos: aplica (preço = 75 x peso x barra, crédito recalculado, o resto copiado da NATURAL, CL-006 fora); reaplicar aborta; referência sem peso aborta.
// Uso: PGLITE=<caminho do index.js do @electric-sql/pglite> node scripts/harness/aluminio-seis-cores-75-kg/run.mjs [migração]
import { pathToFileURL, fileURLToPath } from 'url'
import path from 'path'
import fs from 'fs'
const { PGlite } = await import(pathToFileURL(process.env.PGLITE).href)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const sql = fs.readFileSync(process.argv[2] ?? R + '/supabase/migrations/20261214000500_aluminio_seis_cores_75_por_kg.sql', 'utf8')
const P = '769f4aaf-ab73-5f7c-9f3e-60ada1b6e89f', I = '2ea401c4-bc9b-5611-bbfe-43766fff7cfc'
const linha = (t, ref, cor, peso, kg, sec) => `('${t}', '${ref} ${cor}', 'DESC ${ref}', 'MT', 'Perfil Alumínio', '${sec} - ${cor}', 'barra', '${cor}', '76042920', ${peso}, 6, '${ref}', ${(kg * peso).toFixed(4)}, ${(kg * peso * 6).toFixed(4)}, ${(kg * peso * 6).toFixed(4)}, 12, 9.25, 0, 20.14, ${(kg * peso * 6 * 0.2014).toFixed(4)}, ${(kg * peso * 6 * 0.7986).toFixed(4)})`
const base = (extra = '') => `
CREATE TABLE orcamentista_tabela (id uuid PRIMARY KEY, familia text, categoria_chave text, vigente boolean);
INSERT INTO orcamentista_tabela VALUES ('${P}', 'ALUMINIO', 'PERFIL', true), ('${I}', 'ALUMINIO', 'INSTALACAO', true);
CREATE TABLE orcamentista_tabela_item (id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, tabela_id uuid, codigo text NOT NULL, descricao text, unidade text, segmento text, secao text,
  vendido_por text, cor text, ncm text, peso numeric, medida_barra_m numeric, referencia_perfil text, codigo_wvetro text, valor_metro_interno numeric, valor_barra_interno numeric, custo numeric,
  cred_icms_pct numeric, cred_pis_cofins_pct numeric, cred_ipi_pct numeric, cred_ibs_pct numeric, cred_cbs_pct numeric, nc_ipi_pct numeric, nc_icms_st_pct numeric, nc_difal_pct numeric, nc_is_pct numeric,
  credito_pct numeric, credito_valor numeric, custo_liquido numeric);
INSERT INTO orcamentista_tabela_item (tabela_id, codigo, descricao, unidade, segmento, secao, vendido_por, cor, ncm, peso, medida_barra_m, referencia_perfil, valor_metro_interno, valor_barra_interno, custo,
  cred_icms_pct, cred_pis_cofins_pct, cred_ipi_pct, credito_pct, credito_valor, custo_liquido) VALUES
 ${linha(P, 'RO-322', 'BRANCO', 1.584, 52.5, 'PERFIL VEZA')}, ${linha(P, 'RO-322', 'NATURAL', 1.584, 43.9, 'PERFIL VEZA')}, ${linha(P, 'RO-322', 'PINTURA MADEIRA CEREJEIRA REAL', 1.584, 75.9, 'PERFIL VEZA')},
 ${linha(P, 'CM-100', 'NATURAL', 0.6, 43.9, 'PERFIL VEZA')}, ${linha(P, 'CM-100', 'GRAFITE PEROLIZADO CINZA', 0.6, 51.9, 'PERFIL VEZA')}, ${linha(P, 'CL-006', 'NATURAL', 0.2, 43.9, 'PERFIL VEZA')},
 ${linha(I, 'RO-014', 'BRANCO', 0.284, 52.5, 'INSTALAÇÃO VEZA')}, ${linha(I, 'RO-014', 'NATURAL', 0.284, 43.9, 'INSTALAÇÃO VEZA')};
${extra}`
const base2 = (extra) => base(`UPDATE orcamentista_tabela_item SET descricao = 'DESC BRANCO' WHERE codigo = 'RO-322 BRANCO';` + extra)
const aplica = async (db) => { try { await db.exec(sql); return null } catch (e) { try { await db.exec('ROLLBACK') } catch {} ; return e.message } }
let ok = 0, falha = 0
const t = (c, n) => { c ? ok++ : falha++; console.log((c ? 'ok | ' : 'FALHOU | ') + n) }
let db = new PGlite(); await db.exec(base2(''))
const e = await aplica(db); t(e === null, 'A1 aplica' + (e ? ': ' + e : ''))
const r = Object.fromEntries((await db.query(`select codigo, secao, descricao, ncm, peso::float p, valor_metro_interno::float vm, custo::float c, credito_valor::float cv, custo_liquido::float cl, credito_pct::float pct from orcamentista_tabela_item`)).rows.map((x) => [x.codigo, x]))
const a = r['RO-322 ANODIZADO FOSCO']
t(a && Math.abs(a.vm - 118.8) < 1e-9 && Math.abs(a.c - 712.8) < 1e-9 && Math.abs(a.cv - 143.55792) < 1e-9 && Math.abs(a.cl - 569.24208) < 1e-9, 'A2 RO-322: 75 x 1,584 = 118,80/m; barra 712,80; crédito 20,14%')
t(a.secao === 'PERFIL VEZA - ANODIZADO FOSCO (R$ 75,00/kg, dono do produto 14/12/2026)' && a.descricao === 'DESC RO-322' && a.ncm === '76042920' && a.pct === 20.14, 'A3 o resto copiado da linha modelo; a seção diz a origem')
t(r['RO-014 MARROM RAL8014'] && Math.abs(r['RO-014 MARROM RAL8014'].c - 127.8) < 1e-9 && /^INSTALAÇÃO VEZA - MARROM/.test(r['RO-014 MARROM RAL8014'].secao), 'A4 a instalação também (RO-014: 75 x 0,284 x 6 = 127,80)')
t(r['CM-100 PINTURA BRONZE'] && !r['CM-100 BRANCO'], 'A5 o CM-100 ganha as 6 cores, e o branco continua sem preço (não é desta decisão)')
t(!Object.keys(r).some((k) => k.startsWith('CL-006 ') && k !== 'CL-006 NATURAL'), 'A6 o CL-006 (sempre natural) fica de fora')
t(Object.keys(r).length === 8 + (2 + 1) * 6, 'A7 (2 refs do perfil fora o CL-006 + 1 da instalação) x 6 cores')
t(/ja tem preco/.test((await aplica(db)) ?? ''), 'A8 reaplicar aborta')
db = new PGlite(); await db.exec(base(`UPDATE orcamentista_tabela_item SET peso = NULL WHERE codigo = 'CM-100 NATURAL';`))
t(/sem peso/.test((await aplica(db)) ?? '') && (await db.query('select count(*)::int n from orcamentista_tabela_item')).rows[0].n === 8, 'B1 referência sem peso aborta e nada grava')
db = new PGlite(); await db.exec(base(`UPDATE orcamentista_tabela_item SET medida_barra_m = NULL WHERE codigo = 'RO-014 NATURAL';`))
t(/sem barra/.test((await aplica(db)) ?? ''), 'B2 referência sem barra aborta')
console.log(`ok=${ok} falhou=${falha}`); process.exit(falha ? 1 : 0)
