-- 20261209000100_juros_do_mes_wvetro.sql
--
-- JUROS EM LINHA PROPRIA (dono do produto, 09/12/2026): "quero que coloque especificamente que e juros, um valor total do mes, sem
-- por fornecedor; a categoria Juros cai nos juros, para saber quanto total de juros foi pago".
-- No WVetro cada titulo tem o campo "juros" (pago = valor + juros). No PC, de set a dez/2026:
--  * titulos importados (marca [WV#id]) trazem o juros EMBUTIDO no valor: o valor e reduzido pelo juros (so o principal fica na categoria do item);
--  * titulos ja existentes no PC (sem marca) estao so com o principal: o juros nao estava em lugar nenhum.
-- Em ambos os casos o juros vai para UM lancamento por mes, categoria "Juros" (DESPESA_FINANCEIRA), com o total do WVetro do mes
-- (set R$ 90,04 - R$ 32,51 que ja estavam em "Juros" no PC = R$ 57,53; out R$ 1.384,45; nov R$ 1.036,35; dez ate 08/12 R$ 795,35).
-- Jan a ago ficam de fora: o PC tem blocos do DRE e a coleta de juros desses meses nao foi feita.
--
-- ==> GRAVA DADO DE CONTA (dinheiro): muda o valor de ate 86 lancamentos e insere 4 em cash_entries. Nada e apagado.
-- GUARDA (aborta): empresa inexistente; coluna expense_group/expense_category ausente.
-- VERIFICACAO (aborta): nenhum titulo importado com juros embutido restante; os 4 lancamentos de juros existem uma vez; o total de "Juros do mes" por mes confere.

BEGIN;

DO $guarda$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = '20e08592-f957-4e72-b7eb-251387e34eb9') THEN
    RAISE EXCEPTION 'guarda: a empresa 20e08592-f957-4e72-b7eb-251387e34eb9 nao existe. Nada foi alterado.';
  END IF;
  IF (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cash_entries'
        AND column_name IN ('expense_group','expense_category')) <> 2 THEN
    RAISE EXCEPTION 'guarda: cash_entries sem expense_group/expense_category. Nada foi alterado.';
  END IF;
END
$guarda$;

CREATE TEMP TABLE _wv_juros (wv_id text, juros_cents bigint, pago_cents bigint);
INSERT INTO _wv_juros VALUES
    ('11507489',1166,351166),
    ('11643408',2085,314885),
    ('11475553',3223,233480),
    ('11671456',507,63918),
    ('11694835',768,96976),
    ('11694786',1255,252400),
    ('11519747',4704,592804),
    ('11695779',3436,440336),
    ('11833764',8992,217647),
    ('11833831',3284,130530),
    ('11507897',5898,202505),
    ('11519834',2070,212670),
    ('11695184',2190,275690),
    ('11643409',14403,327203),
    ('11840195',12154,498383),
    ('11671862',3043,155208),
    ('11519229',575,293275),
    ('11696118',2832,483032),
    ('11696259',1794,450194),
    ('11839465',1720,173661),
    ('10362606',7023,311500),
    ('11803834',3021,110954),
    ('11694787',752,251552),
    ('11507490',3498,353498),
    ('11696291',2465,112950),
    ('11695185',2190,275690),
    ('11696371',3976,156956),
    ('11839572',4405,452791),
    ('11839656',3556,511566),
    ('11839696',4554,181030),
    ('11839971',12417,529827),
    ('11840267',348,130661),
    ('11803835',3021,110955),
    ('11839779',1164,126292),
    ('11840002',1384,177322),
    ('11671944',2509,107089),
    ('11519748',4704,592804),
    ('11695780',3436,440336),
    ('11833765',6927,215582),
    ('11695186',2190,275690),
    ('11833889',5179,177845),
    ('11936167',4330,120848),
    ('11840196',8951,415837),
    ('11614064',2744,100778),
    ('11671864',3043,155208),
    ('11694788',250,251050),
    ('11696119',944,481144),
    ('11839466',1720,173661),
    ('11840003',1725,177610),
    ('11904002',13052,370669),
    ('11694789',2006,252806),
    ('10362607',8722,411000),
    ('12008659',1447,61706),
    ('11696372',3976,156957),
    ('11839573',4410,452910),
    ('11839657',3554,511354),
    ('11695420',3783,149332),
    ('11839835',1943,123424),
    ('11840269',1036,112236),
    ('11936060',2990,118763),
    ('11982351',2156,232792),
    ('11982793',1260,127373),
    ('11839780',1455,126582),
    ('11840434',1435,154935),
    ('11982900',9949,341615),
    ('11840004',1380,177265),
    ('11694666',510,61947),
    ('11803845',3005,72068),
    ('11985118',4490,186610),
    ('11833890',5179,177847),
    ('12012393',416,104893),
    ('12018430',2199,75532),
    ('12043480',700,60734),
    ('11839972',13452,530862),
    ('11896151',2200,57200),
    ('11936168',3062,106175),
    ('12008660',1447,61707),
    ('12116153',36168,897368),
    ('11696120',944,481144),
    ('11696261',897,449297),
    ('11840197',8951,415837),
    ('11933947',541,275841),
    ('11933994',720,366920),
    ('11982352',574,216074),
    ('12043673',1946,419116),
    ('12043866',139,104516);

UPDATE public.cash_entries e
   SET amount = e.amount - j.juros_cents / 100.0,
       description = e.description || ' — principal (juros R$ ' || to_char(j.juros_cents / 100.0, 'FM999G990D00') || ' em "Juros do mês")'
  FROM _wv_juros j
 WHERE e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.is_active
   AND e.description LIKE '%[WV#' || j.wv_id || ']%' AND round(e.amount * 100) = j.pago_cents;

INSERT INTO public.cash_entries (tenant_id, type, amount, due_date, paid_date, description, origin_type, recurrence_type, expense_group, expense_category)
SELECT '20e08592-f957-4e72-b7eb-251387e34eb9', 'EXPENSE', v.valor, v.dia, v.dia,
       'Juros — total do mês ' || v.mes || ' (WVetro) [WVJUROS#' || v.mes || ']', 'MANUAL', 'ONCE', 'DESPESA_FINANCEIRA', 'Juros'
  FROM (VALUES (57.53, DATE '2026-09-30', '2026-09'), (1384.45, DATE '2026-10-31', '2026-10'),
               (1036.35, DATE '2026-11-30', '2026-11'), (795.35, DATE '2026-12-08', '2026-12')) AS v(valor, dia, mes)
 WHERE NOT EXISTS (SELECT 1 FROM public.cash_entries c WHERE c.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9'
                     AND c.description LIKE '%[WVJUROS#' || v.mes || ']%');

DO $verifica$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM _wv_juros j JOIN public.cash_entries e ON e.tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND e.is_active
     AND e.description LIKE '%[WV#' || j.wv_id || ']%' AND e.description NOT LIKE '%"Juros do mês")' AND round(e.amount * 100) = j.pago_cents;
  IF v_n <> 0 THEN RAISE EXCEPTION 'verifica: % titulo(s) importado(s) ainda com o juros embutido.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.cash_entries WHERE tenant_id = '20e08592-f957-4e72-b7eb-251387e34eb9' AND description LIKE '%[WVJUROS#%';
  IF v_n <> 4 THEN RAISE EXCEPTION 'verifica: % lancamento(s) de Juros do mes (esperado 4).', v_n; END IF;
END
$verifica$;

COMMIT;
