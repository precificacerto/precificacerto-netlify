-- 20261214000800 -- dono do produto, 14/12/2026: "a roldana 20089 é de 200 quilos. Vamos seguir a tua orientação" (a capacidade de cada roldana e a do
-- WVetro: ROL-20089 ate 200 kg, ROL-19808 ate 350 kg; na Romana, ROL-413 ate 80 kg e ROL-129 ate 150 kg, ja assim no motor).
--
-- GRAVA DADO DO CATALOGO (motor VEZA Aluminio v2). Corrige a 20261214000700: nas 16 variaveis R que ela criou, a opcao 1 dizia 150 kg; passa a
-- 200 kg. As opcoes ficam
--   '1 = ROLDANA ATÉ 200 KG POR FOLHA (ROL-20089) [1]; 2 = ROLDANA ATÉ 350 KG POR FOLHA (ROL-19808) [2]'
-- O calculo (`roldana-pelo-peso.ts`) le os kg das opcoes: ate 200 kg por folha a ROL-20089, ate 350 a ROL-19808, acima falta nomeada. Com log.
BEGIN;

DO $guarda$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_variavel WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND variavel = 'R' AND opcoes = '1 = ROLDANA NORMAL ATÉ 150 KG POR FOLHA (ROL-20089) [1]; 2 = ROLDANA FORTE ATÉ 350 KG POR FOLHA (ROL-19808) [2]';
  IF v_n <> 16 THEN RAISE EXCEPTION 'guarda: esperava as 16 variaveis R da 20261214000700 com 150 kg, achei %. Nada foi gravado.', v_n; END IF;
END
$guarda$;

DO $carga$
DECLARE v_por uuid; r record; v_antes jsonb;
BEGIN
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
  FOR r IN SELECT v.* FROM public.orcamentista_motor_variavel v WHERE v.motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND v.variavel = 'R' AND v.opcoes = '1 = ROLDANA NORMAL ATÉ 150 KG POR FOLHA (ROL-20089) [1]; 2 = ROLDANA FORTE ATÉ 350 KG POR FOLHA (ROL-19808) [2]' FOR UPDATE LOOP
    v_antes := to_jsonb(r);
    UPDATE public.orcamentista_motor_variavel SET opcoes = '1 = ROLDANA ATÉ 200 KG POR FOLHA (ROL-20089) [1]; 2 = ROLDANA ATÉ 350 KG POR FOLHA (ROL-19808) [2]' WHERE id = r.id;
    INSERT INTO public.superadmin_alteracao_log (tenant_id, tabela, chave, antes, depois, por)
    SELECT NULL, 'orcamentista_motor_variavel', r.id::text, jsonb_build_object('orcamentista_motor_variavel', v_antes),
           jsonb_build_object('orcamentista_motor_variavel', to_jsonb(v), 'origem', '20261214000800'), v_por FROM public.orcamentista_motor_variavel v WHERE v.id = r.id;
  END LOOP;
END
$carga$;

DO $verifica$
DECLARE v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_variavel WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND variavel = 'R' AND opcoes = '1 = ROLDANA ATÉ 200 KG POR FOLHA (ROL-20089) [1]; 2 = ROLDANA ATÉ 350 KG POR FOLHA (ROL-19808) [2]';
  IF v_n <> 16 THEN RAISE EXCEPTION 'verifica: % variaveis R com 200 kg', v_n; END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_motor_variavel WHERE motor_id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND opcoes LIKE '%ATÉ 150 KG POR FOLHA (ROL-20089)%') THEN RAISE EXCEPTION 'verifica: sobrou 150 kg'; END IF;
END
$verifica$;

COMMIT;
