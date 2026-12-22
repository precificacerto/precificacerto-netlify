-- 20261222000100 — As figuras refeitas dos códigos dos motores que ainda usavam a do WVetro (dono do produto, 22/12/2026: "Todas figuras
-- levantamento e orçamentos, foram refeitas, portanto não podem ter marcas do Wvetro"; "as que têm wvetro, que sejam informadas, refeitas e não
-- utilizadas"). Desde o #622 o PDF só usa a figura em tipologias/proprio-…; esta migração aponta as 73 linhas do catálogo cujos códigos estão nos
-- motores em uso (74 códigos; o BL40-100 o gerador não desenhou e fica sem figura) para as 73 figuras desenhadas pelo gerador do sistema
-- (scripts/desenhos-correr-com-tela/desenho.py: a forma sai da descrição da tipologia, vista interna, na proporção).
-- STORAGE, medido em 22/12/2026 depois do envio pelo dono do produto: os 73 PNG em atendimentos-ia/tipologias/proprio-aluminio/, image/png, com o
--   tamanho idêntico ao gerado.
-- O caminho WVetro de cada linha fica guardado em orcamentista_tipologia_desenho_wvetro (da 20261202000190; a volta = um UPDATE a partir dela).
--   Nada é apagado: as imagens WVetro ficam no Storage, intactas.
-- GUARDA (aborta sem gravar): as 73 linhas existem e cada uma está no caminho WVetro do mapa ou já no novo (reaplicar); os 73 PNG existem no
--   bucket; a tabela da guarda existe e, se já tem a linha, ela confere com o mapa.
-- VERIFICA: as 73 no caminho novo; os 73 caminhos WVetro guardados; o total do catálogo não mudou.

BEGIN;

-- a tabela temporária vive só nesta sessão (sem ON COMMIT DROP: o portão lê DROP como remoção)
CREATE TEMP TABLE IF NOT EXISTS mapa_20261222 (id uuid PRIMARY KEY, antigo text NOT NULL, novo text NOT NULL);
INSERT INTO mapa_20261222 (id, antigo, novo) VALUES
  ('65b785db-9c1e-43af-9af8-5ee64655bdd3'::uuid, 'tipologias/aluminio/01642__RP2F2PC.jpg', 'tipologias/proprio-aluminio/ACOPLE._PVN02_LBA__padrao__341593d53f.png'),
  ('5c2ca314-52f8-42f8-985c-60a5b4c8b85e'::uuid, 'tipologias/aluminio/01642__RPR8F.jpg', 'tipologias/proprio-aluminio/ACOPLE._PVNRIPADO__padrao__b819c829ba.png'),
  ('aeefb1ed-739f-42df-b23f-b65df9971f5a'::uuid, 'tipologias/aluminio/00001__EV_039.jpg', 'tipologias/proprio-aluminio/BELMAX-200__padrao__a8c40eb9d4.png'),
  ('5aaa9db9-39ad-4a01-bfa4-f1ff65d3b54b'::uuid, 'tipologias/aluminio/00001__EV_049.jpg', 'tipologias/proprio-aluminio/BELMAX-204__padrao__a8c40eb9d4.png'),
  ('906a2730-74b8-43ed-8537-edbdd2e72a9d'::uuid, 'tipologias/aluminio/00001__ESQ_150.jpg', 'tipologias/proprio-aluminio/BL40-JC230__padrao__48355d1191.png'),
  ('fb910bd8-fa47-453a-9447-aa0752d898af'::uuid, 'tipologias/aluminio/01642__ESQ_03F.jpg', 'tipologias/proprio-aluminio/BL40-JC300__padrao__dfc2afa9a3.png'),
  ('6ad21205-17d8-4c09-ad43-aa2b7cd08334'::uuid, 'tipologias/aluminio/00001__ESQ_012.jpg', 'tipologias/proprio-aluminio/BL40-JC400__padrao__ee8b205c5e.png'),
  ('1c67947a-25cc-4e52-89b6-50a1dab6d8dd'::uuid, 'tipologias/aluminio/00001__ESQ_446.jpg', 'tipologias/proprio-aluminio/BL40-JCI202__padrao__8087551b24.png'),
  ('eb98e444-3646-44c9-a1d1-71e7ede86c9d'::uuid, 'tipologias/aluminio/01642__2FCTD.jpg', 'tipologias/proprio-aluminio/BL40-JCI203__padrao__8087551b24.png'),
  ('72934048-b585-41ba-ab86-729b9adf0610'::uuid, 'tipologias/aluminio/01642__JANELA_2F.jpeg', 'tipologias/proprio-aluminio/BL40-JCS200__padrao__d62c3dd2d0.png'),
  ('57492e7b-36c4-4750-a3d4-0b590971930d'::uuid, 'tipologias/aluminio/01642__ESQ_764___Copia.jpg', 'tipologias/proprio-aluminio/BL40-PC200VZ__padrao__919f0a8cf9.png'),
  ('7b2a4642-8b88-4be4-bb27-b98fbabe8916'::uuid, 'tipologias/aluminio/00001__ESQ_058.jpg', 'tipologias/proprio-aluminio/BL40-PC201__padrao__a3f9f03685.png'),
  ('73b8d528-871c-4540-a181-4685ef6ea4d6'::uuid, 'tipologias/aluminio/00001__ESQ_076.jpg', 'tipologias/proprio-aluminio/BL40-PC300__padrao__fd5d40fc84.png'),
  ('02e38204-31b4-42fa-8c78-9ab3d035ce49'::uuid, 'tipologias/aluminio/01642__3FVZ.jpg', 'tipologias/proprio-aluminio/BL40-PC300VZ__padrao__25ac03f231.png'),
  ('4df75777-9c3d-4aca-969d-da4cba348d8e'::uuid, 'tipologias/aluminio/01642__ESQ_P3ST.jpg', 'tipologias/proprio-aluminio/BL40-PC301__padrao__fd5d40fc84.png'),
  ('ce5bae1a-1623-41f6-a832-52cff9fe4f9c'::uuid, 'tipologias/aluminio/00001__ESQ_076.jpg', 'tipologias/proprio-aluminio/BL40-PC401__padrao__08784228fb.png'),
  ('70f030c7-ef91-4b2a-b24e-3e2528fb7ddd'::uuid, 'tipologias/aluminio/01642__ESQ_P3ST___Copia__4F.jpg', 'tipologias/proprio-aluminio/BL40-PC409__padrao__00b998d398.png'),
  ('cebec3e1-a5c6-4a91-98d3-c5f49de2b71c'::uuid, 'tipologias/aluminio/01642__COM_TR2F.jpg', 'tipologias/proprio-aluminio/BL40-PCI200__padrao__1dfa2f84b9.png'),
  ('7a42557e-642b-4a9b-b5cd-c9779224f8a1'::uuid, 'tipologias/aluminio/01642__BL_002.jpg', 'tipologias/proprio-aluminio/BL40-PCI201__padrao__1dfa2f84b9.png'),
  ('c09bbc80-d0db-4c24-808d-b4eb52a535a4'::uuid, 'tipologias/aluminio/01642__JPG_034.jpg', 'tipologias/proprio-aluminio/BL40-PCI202__padrao__4023bb60f4.png'),
  ('92e2bb96-9582-4ee7-b335-810157081893'::uuid, 'tipologias/aluminio/01642__ricarvezz.jpg', 'tipologias/proprio-aluminio/BL40-PCI203__padrao__4023bb60f4.png'),
  ('2d72b77e-7335-47f5-bc60-717647b6cd96'::uuid, 'tipologias/aluminio/01642__ESQ_319_1.jpg', 'tipologias/proprio-aluminio/BL40-PCI400__padrao__b9932616a3.png'),
  ('819160ee-2cf0-43b8-ae7f-cbd99aa28f97'::uuid, 'tipologias/aluminio/01642__ESQ_319_2.jpg', 'tipologias/proprio-aluminio/BL40-PCI401__padrao__9a78e74bae.png'),
  ('ee804b3a-04b5-4900-8aad-d8dd0d79f02a'::uuid, 'tipologias/aluminio/01642__ESQ_271___Copia..jpg', 'tipologias/proprio-aluminio/BL40-PCI402__padrao__dd49ca6148.png'),
  ('21232cf5-42b3-4528-8024-821f131eec45'::uuid, 'tipologias/aluminio/01642__ESQ_271..jpg', 'tipologias/proprio-aluminio/BL40-PCI403__padrao__2e89591c0c.png'),
  ('c3df1f4f-b53f-406b-b147-312d9a1d2a9b'::uuid, 'tipologias/aluminio/00001__ESQ_146.jpg', 'tipologias/proprio-aluminio/BL65-JC240__padrao__d9ea0a47f7.png'),
  ('cda8994a-c98a-47f9-a422-1dffbb5e7647'::uuid, 'tipologias/aluminio/01642__ESQ_03F.jpg', 'tipologias/proprio-aluminio/BL65-JC300__padrao__dfc2afa9a3.png'),
  ('8b50278c-4f3e-4bbb-9693-359382a2b7a9'::uuid, 'tipologias/aluminio/00001__ESQ_012.jpg', 'tipologias/proprio-aluminio/BL65-JC400__padrao__ee8b205c5e.png'),
  ('b0a27bab-c2b3-4abb-a2e9-2e2243ccf992'::uuid, 'tipologias/aluminio/01642__ESQ_255..jpg', 'tipologias/proprio-aluminio/BL65-JC432__padrao__61853b92f4.png'),
  ('c473ca24-7bfe-4502-a9be-a139d8de503f'::uuid, 'tipologias/aluminio/00001__ESQ_674.jpg', 'tipologias/proprio-aluminio/BL65-JC602__padrao__9419e357ab.png'),
  ('9e670be3-9d11-4016-be4a-6b8a9ff81a64'::uuid, 'tipologias/aluminio/00001__ESQ_446.jpg', 'tipologias/proprio-aluminio/BL65-JCI202__padrao__8087551b24.png'),
  ('9cc1149d-859f-484a-bcb5-96b4654abda9'::uuid, 'tipologias/aluminio/01642__3F3F..jpg', 'tipologias/proprio-aluminio/BL65-JCP310__padrao__e4e564795e.png'),
  ('fd305af1-f5f0-4f7c-9cf0-c9b3b7fc49ab'::uuid, 'tipologias/aluminio/01642__JANELA_2F.jpeg', 'tipologias/proprio-aluminio/BL65-JCS200__padrao__d62c3dd2d0.png'),
  ('86c8a30b-4464-46ae-8bc2-555bc29c970a'::uuid, 'tipologias/aluminio/01642__ESQ_489.jpg', 'tipologias/proprio-aluminio/BL65-JCST201__padrao__bf00f8fd7e.png'),
  ('337968c9-b39c-4e68-a627-a16cc27e3aa5'::uuid, 'tipologias/aluminio/00001__ESQ_060.jpg', 'tipologias/proprio-aluminio/BL65-PC200__padrao__a3f9f03685.png'),
  ('9bcc63d6-49bf-4425-babd-394e415d3783'::uuid, 'tipologias/aluminio/01642__ESQ_764___Copia.jpg', 'tipologias/proprio-aluminio/BL65-PC200VZ__padrao__919f0a8cf9.png'),
  ('899462e1-7793-49ac-89a8-03dd16519a1c'::uuid, 'tipologias/aluminio/00001__ESQ_080.jpg', 'tipologias/proprio-aluminio/BL65-PC403__padrao__08784228fb.png'),
  ('01f423a9-6a82-4807-a6cf-6462c4fcdabd'::uuid, 'tipologias/aluminio/01642__6FCVZ_.jpg', 'tipologias/proprio-aluminio/BL65-PC600VZ__padrao__b4d3e155e2.png'),
  ('c52b4041-d000-4b04-b128-594963312dad'::uuid, 'tipologias/aluminio/01642__ESQ_219...jpg', 'tipologias/proprio-aluminio/BL65-PCBF200__padrao__783fbff811.png'),
  ('563fd937-de76-4f89-b68d-df5abd00f8bf'::uuid, 'tipologias/aluminio/01642__BL_002.jpg', 'tipologias/proprio-aluminio/BL65-PCI201__padrao__1dfa2f84b9.png'),
  ('f2e18693-137c-413d-a351-c3a906b019e8'::uuid, 'tipologias/aluminio/01642__JPG_034.jpg', 'tipologias/proprio-aluminio/BL65-PCI202__padrao__4023bb60f4.png'),
  ('c12911fd-1fa8-4cf4-9dfa-ee8e831d878b'::uuid, 'tipologias/aluminio/01642__ESQ_489.jpg', 'tipologias/proprio-aluminio/BL65-PCST203__padrao__35bf0dbca8.png'),
  ('126a8d31-4c1e-4cd2-a93d-a30dc578719d'::uuid, 'tipologias/aluminio/00001__ESQ_048.jpg', 'tipologias/proprio-aluminio/BL65-PCT203__padrao__d522b7038b.png'),
  ('359c8d7d-e844-485b-aa5f-4af6468f6a33'::uuid, 'tipologias/aluminio/00001__ESQ_058.jpg', 'tipologias/proprio-aluminio/BL80-PC201__padrao__a3f9f03685.png'),
  ('7eb1d8ca-0e7b-4b0c-a70d-e8812fac0117'::uuid, 'tipologias/aluminio/01642__3FVZ.jpg', 'tipologias/proprio-aluminio/BL80-PC300VZ__padrao__25ac03f231.png'),
  ('0b6061ee-5abd-443e-a741-bdf6eea1522c'::uuid, 'tipologias/aluminio/01642__veneziana_91.jpg', 'tipologias/proprio-aluminio/FIXO_L-30(30-026_VZ)__padrao__8146ec4d27.png'),
  ('94e2a040-17e6-4371-8a97-05a251d5b000'::uuid, 'tipologias/aluminio/00001__fixo9.jpg', 'tipologias/proprio-aluminio/FIXO_L-42_(42-032)_A__padrao__c652f13c43.png'),
  ('c2fabf41-005e-4478-97b6-3069dee7ca8f'::uuid, 'tipologias/aluminio/01642__PCLB_2F.png', 'tipologias/proprio-aluminio/L-30-PCLB2F__padrao__6903182f33.png'),
  ('86cae169-1f27-4c64-a28c-6d59a9149634'::uuid, 'tipologias/aluminio/01642__PCTVZ.png', 'tipologias/proprio-aluminio/L-30-PCVZ__padrao__64c2dd2fbf.png'),
  ('3cae2bf5-aaaf-44e5-b749-92792c34636b'::uuid, 'tipologias/aluminio/01642__port_lba.jpg', 'tipologias/proprio-aluminio/L25-PORTINHOLA_01_LB__padrao__0a5cca4269.png'),
  ('37595813-581a-4131-800e-75da87c4da7f'::uuid, 'tipologias/aluminio/01642__port_lbf.jpg', 'tipologias/proprio-aluminio/L25-PORTINHOLA_01LBF__padrao__0a5cca4269.png'),
  ('768600f2-ae93-4b5a-a521-45bba01304e4'::uuid, 'tipologias/aluminio/01642__2BAB.jpg', 'tipologias/proprio-aluminio/L25-PORTINHOLA_02_LB__padrao__de7f1d229a.png'),
  ('e015dfa1-1006-459b-b156-adf484038fae'::uuid, 'tipologias/aluminio/01642__2BAF.jpg', 'tipologias/proprio-aluminio/L25-PORTINHOLA_02LBF__padrao__de7f1d229a.png'),
  ('5b3ce216-6ec6-4ad8-bc81-27728b3469f4'::uuid, 'tipologias/aluminio/01642__ESQ_5941.jpg', 'tipologias/proprio-aluminio/L30-PORTINHOLA_01_F__padrao__849b6cd451.png'),
  ('4a93179b-43c7-4b92-b1fe-6110e0466ad1'::uuid, 'tipologias/aluminio/01642__2BAF.jpg', 'tipologias/proprio-aluminio/L30-PORTINHOLA_02LBF__padrao__de7f1d229a.png'),
  ('04be168e-c4f8-442f-a7fb-5010d65ebd0c'::uuid, 'tipologias/aluminio/01642__PIB___2FOLHAS.png', 'tipologias/proprio-aluminio/L42-215VCB__padrao__8ede50280c.png'),
  ('8f8b5a15-9e6f-4cfe-b9a9-5157d3d2ade7'::uuid, 'tipologias/aluminio/01642__ESQ_578.jpg', 'tipologias/proprio-aluminio/L42-PG100CT__padrao__4ea3874f4e.png'),
  ('d2dff447-fe92-478c-85d7-87f38d617056'::uuid, 'tipologias/aluminio/01642__ESQ_575.jpg', 'tipologias/proprio-aluminio/L42-PG101ST__padrao__62c591a344.png'),
  ('a205adda-4e3d-423e-ae32-0e1edcbf74d4'::uuid, 'tipologias/aluminio/01642__ESQ_606.jpg', 'tipologias/proprio-aluminio/L42-PG201ST__padrao__85c5c1addc.png'),
  ('47d49746-3ba1-4316-b83b-e5bd5a36cd8e'::uuid, 'tipologias/aluminio/01642__PGFB.png', 'tipologias/proprio-aluminio/L42-PGCBLB-020__padrao__b72738f247.png'),
  ('d3d42eea-79c6-4160-8b31-c51c8b736d89'::uuid, 'tipologias/aluminio/01642__EV_009sb.jpg', 'tipologias/proprio-aluminio/MAXL-30-002__padrao__be7b60c861.png'),
  ('ef9d5aac-53c3-4606-9f7a-1b6eb253a745'::uuid, 'tipologias/aluminio/01642__Capturar11.PNG', 'tipologias/proprio-aluminio/MINIMALISTA-JC200__padrao__5caa1b19d5.png'),
  ('544235ea-550c-4bb8-a48a-d91efc4db871'::uuid, 'tipologias/portoes-gradis/01642__CLAMBRI.jpg', 'tipologias/proprio-aluminio/PCP_JUMBO_VEZA__padrao__6d6c492b7d.png'),
  ('1d342a49-7777-43d8-b654-182db20b2036'::uuid, 'tipologias/portoes-gradis/01642__CLAMBRIEVIDRO___Copia.jpeg', 'tipologias/proprio-aluminio/PCP_JUMBO_VEZA_CF__padrao__6d6c492b7d.png'),
  ('653417e7-a290-42a7-b7fa-199c89b33703'::uuid, 'tipologias/portoes-gradis/01642__COMPORTAELAMBRI13.jpeg', 'tipologias/proprio-aluminio/PCP_JUMBO_VEZA_CP__padrao__6d6c492b7d.png'),
  ('cda89a98-aa36-44ca-946e-3d789478cbd9'::uuid, 'tipologias/aluminio/00001__ESQ_060.jpg', 'tipologias/proprio-aluminio/RO125-PC200__padrao__a3f9f03685.png'),
  ('22507f99-ec15-4f09-adc2-e035fe1a2d46'::uuid, 'tipologias/aluminio/01642__3F3F..jpg', 'tipologias/proprio-aluminio/RO60-JCP310__padrao__e4e564795e.png'),
  ('3e38a5da-9434-4d78-9325-63b252989809'::uuid, 'tipologias/aluminio/01642__ESQ_764___Copia.jpg', 'tipologias/proprio-aluminio/RO60-PC200VZ__padrao__919f0a8cf9.png'),
  ('e18f1ad5-4ff4-4046-8c33-2c863e39e8bb'::uuid, 'tipologias/aluminio/00001__ESQ_060.jpg', 'tipologias/proprio-aluminio/RO80-PC200R__padrao__a3f9f03685.png'),
  ('f549a079-9a9b-4d6a-9588-cf9ef8ab41e6'::uuid, 'tipologias/aluminio/00001__ESQ_078.jpg', 'tipologias/proprio-aluminio/RO80-PC401__padrao__978504da9f.png'),
  ('b461dcd1-0c32-4c21-99c5-abecbec66c60'::uuid, 'tipologias/aluminio/01642__COM_TR2F.jpg', 'tipologias/proprio-aluminio/RO80-PCI200__padrao__1dfa2f84b9.png'),
  ('19c1eb05-1096-4f7a-88cb-5eb0f51a9fe6'::uuid, 'tipologias/aluminio/00001__ESQ_048.jpg', 'tipologias/proprio-aluminio/RO80-PCT203__padrao__fd5d40fc84.png'),
  ('c0deeecc-77cf-431e-8399-1d1578182cb7'::uuid, 'tipologias/aluminio/00001__EV_039.jpg', 'tipologias/proprio-aluminio/ROMAX-200__padrao__a8c40eb9d4.png')
ON CONFLICT (id) DO NOTHING;
CREATE TEMP TABLE IF NOT EXISTS total_20261222 (n integer NOT NULL);
INSERT INTO total_20261222 (n) SELECT count(*) FROM public.orcamentista_tipologia_desenho;

DO $guarda$
DECLARE v_n integer; v_fora integer; v_sem integer;
BEGIN
  SELECT count(*) INTO v_n FROM mapa_20261222;
  IF v_n <> 73 THEN RAISE EXCEPTION 'guarda: o mapa tem % linhas (esperado 73). Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM mapa_20261222 m JOIN public.orcamentista_tipologia_desenho d ON d.id = m.id;
  IF v_n <> 73 THEN RAISE EXCEPTION 'guarda: % das 73 linhas do mapa existem em orcamentista_tipologia_desenho. Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_fora FROM mapa_20261222 m JOIN public.orcamentista_tipologia_desenho d ON d.id = m.id
   WHERE d.caminho_no_storage IS DISTINCT FROM m.antigo AND d.caminho_no_storage IS DISTINCT FROM m.novo;
  IF v_fora > 0 THEN RAISE EXCEPTION 'guarda: % linha(s) nao estao no caminho WVetro do mapa nem no novo (o catalogo mudou desde o mapa). Nada foi gravado.', v_fora; END IF;
  SELECT count(*) INTO v_sem FROM (SELECT DISTINCT novo FROM mapa_20261222) m
   WHERE NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'atendimentos-ia' AND o.name = m.novo);
  IF v_sem > 0 THEN RAISE EXCEPTION 'guarda: % figura(s) refeita(s) do mapa nao estao no bucket atendimentos-ia (grave os PNG antes). Nada foi gravado.', v_sem; END IF;
  IF to_regclass('public.orcamentista_tipologia_desenho_wvetro') IS NULL THEN
    RAISE EXCEPTION 'guarda: a tabela orcamentista_tipologia_desenho_wvetro (da 20261202000190) nao existe. Nada foi gravado.';
  END IF;
  SELECT count(*) INTO v_fora FROM public.orcamentista_tipologia_desenho_wvetro w JOIN mapa_20261222 m ON m.id = w.id
   WHERE w.caminho_no_storage IS DISTINCT FROM m.antigo;
  IF v_fora > 0 THEN RAISE EXCEPTION 'guarda: % linha(s) da guarda WVetro diferem do mapa. Nada foi gravado.', v_fora; END IF;
END
$guarda$;

INSERT INTO public.orcamentista_tipologia_desenho_wvetro (id, caminho_no_storage, guardado_em)
SELECT m.id, m.antigo, now() FROM mapa_20261222 m
 WHERE NOT EXISTS (SELECT 1 FROM public.orcamentista_tipologia_desenho_wvetro w WHERE w.id = m.id);

UPDATE public.orcamentista_tipologia_desenho d SET caminho_no_storage = m.novo
  FROM mapa_20261222 m WHERE m.id = d.id AND d.caminho_no_storage IS DISTINCT FROM m.novo;

DO $verifica$
DECLARE v_n integer; v_antes integer;
BEGIN
  SELECT count(*) INTO v_n FROM mapa_20261222 m JOIN public.orcamentista_tipologia_desenho d ON d.id = m.id AND d.caminho_no_storage = m.novo;
  IF v_n <> 73 THEN RAISE EXCEPTION 'verifica: % de 73 linhas na figura refeita', v_n; END IF;
  SELECT count(*) INTO v_n FROM mapa_20261222 m JOIN public.orcamentista_tipologia_desenho_wvetro w ON w.id = m.id AND w.caminho_no_storage = m.antigo;
  IF v_n <> 73 THEN RAISE EXCEPTION 'verifica: % de 73 caminhos WVetro guardados', v_n; END IF;
  SELECT n INTO v_antes FROM total_20261222 LIMIT 1;
  SELECT count(*) INTO v_n FROM public.orcamentista_tipologia_desenho;
  IF v_n <> v_antes THEN RAISE EXCEPTION 'verifica: o catalogo tinha % linhas e tem % (nada entra nem sai)', v_antes, v_n; END IF;
END
$verifica$;

COMMIT;
