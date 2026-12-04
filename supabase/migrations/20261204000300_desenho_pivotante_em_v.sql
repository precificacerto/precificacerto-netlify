-- 0123: V de abertura da PIVOTANTE (PO 04/12/2026): V aberto no eixo do pivô (= dobradiça), junção no lado da fechadura/puxador.
-- Só UPDATE de caminho_no_storage em 29 linhas de orcamentista_tipologia_desenho. Nada apagado.
BEGIN;

CREATE TEMP TABLE _0123_mapa(id uuid PRIMARY KEY, antigo text NOT NULL, novo text NOT NULL);
INSERT INTO _0123_mapa(id, antigo, novo) VALUES
  ('6fc52e0c-4903-4aba-834a-325589e497c2'::uuid,'tipologias/proprio-aluminio/MINIMALISTAPIVO-HV__padrao__6b4d7e5611.png','tipologias/proprio-aluminio/MINIMALISTAPIVO-HV__padrao__b6906ff91e.png'),
  ('fc129f1a-c01e-4041-a647-0f5ec11cafaa'::uuid,'tipologias/proprio-aluminio/MINIMALISTAPIVO-HV__padrao__6b4d7e5611.png','tipologias/proprio-aluminio/MINIMALISTAPIVO-HV__padrao__b6906ff91e.png'),
  ('e13d342a-4adc-446c-a91a-11e369026879'::uuid,'tipologias/proprio-aluminio/L42-PPVLB-010__padrao__6fcb62c91b.png','tipologias/proprio-aluminio/L42-PPVLB-010__padrao__210f3d304d.png'),
  ('348d2014-28cc-4d09-a8d4-9089b2ef987a'::uuid,'tipologias/proprio-aluminio/L42-PPVLB-010__padrao__6fcb62c91b.png','tipologias/proprio-aluminio/L42-PPVLB-010__padrao__210f3d304d.png'),
  ('376b7c77-0a91-4898-ab6b-8d6501ad874a'::uuid,'tipologias/proprio-aluminio/L42-PPVLB-010__padrao__6fcb62c91b.png','tipologias/proprio-aluminio/L42-PPVLB-010__padrao__210f3d304d.png'),
  ('8a3f26ed-2fd2-4bf3-8b75-863aad64e464'::uuid,'tipologias/proprio-aluminio/L42-PPVLB-010__padrao__6fcb62c91b.png','tipologias/proprio-aluminio/L42-PPVLB-010__padrao__210f3d304d.png'),
  ('fafb2671-17cd-4d92-aa59-0b76bb504a2a'::uuid,'tipologias/proprio-aluminio/L30-PPILB-075__padrao__76d8d51625.png','tipologias/proprio-aluminio/L30-PPILB-075__padrao__6e4999ad3e.png'),
  ('fb789d66-d579-4d39-866d-2bd9f8dcd86d'::uuid,'tipologias/proprio-aluminio/L30-PPILB-075__padrao__76d8d51625.png','tipologias/proprio-aluminio/L30-PPILB-075__padrao__6e4999ad3e.png'),
  ('545a18ae-98b2-49b2-88ea-dbd0edf51aa4'::uuid,'tipologias/proprio-aluminio/L30-PPIVVID__padrao__46fbbfb6ce.png','tipologias/proprio-aluminio/L30-PPIVVID__padrao__1717636d14.png'),
  ('3341b752-5364-411a-98bc-ec779145431d'::uuid,'tipologias/proprio-aluminio/L30-PV201ST__padrao__9d95742489.png','tipologias/proprio-aluminio/L30-PV201ST__padrao__205e5f6519.png'),
  ('cb0556da-347c-4039-a7b7-7ac68bb2202e'::uuid,'tipologias/proprio-aluminio/L30-PPILB-075__padrao__76d8d51625.png','tipologias/proprio-aluminio/L30-PPILB-075__padrao__6e4999ad3e.png'),
  ('026f8c96-279d-44cf-b627-6d0cf95fcf3d'::uuid,'tipologias/proprio-pvc/DP-168__UT1andLF1__5b6ad50c5f.png','tipologias/proprio-pvc/DP-168__UT1andLF1__02bc5566ba.png'),
  ('7fd6e878-4ba6-401d-8f16-243bf9ccfb02'::uuid,'tipologias/proprio-pvc/DP-168__UT1andLF1__5b6ad50c5f.png','tipologias/proprio-pvc/DP-168__UT1andLF1__02bc5566ba.png'),
  ('e9f9a035-abe1-45d6-a287-5aed853657d8'::uuid,'tipologias/proprio-aluminio/L30-PPIVVID__padrao__46fbbfb6ce.png','tipologias/proprio-aluminio/L30-PPIVVID__padrao__1717636d14.png'),
  ('b2e0365b-3728-4d62-8419-ef4236bb98e5'::uuid,'tipologias/proprio-aluminio/L30-PPIVVID__padrao__46fbbfb6ce.png','tipologias/proprio-aluminio/L30-PPIVVID__padrao__1717636d14.png'),
  ('94a9d8ae-0c99-4755-9b37-9e7890c71396'::uuid,'tipologias/proprio-pvc/DP-168__UT1andLF1__5b6ad50c5f.png','tipologias/proprio-pvc/DP-168__UT1andLF1__02bc5566ba.png'),
  ('77923414-2328-44dc-b155-11eb7c159959'::uuid,'tipologias/proprio-pvc/DP-168__UT1andLF1__5b6ad50c5f.png','tipologias/proprio-pvc/DP-168__UT1andLF1__02bc5566ba.png'),
  ('ef2d8aaa-a894-4780-9c2f-fe3a71cc4dca'::uuid,'tipologias/proprio-pvc/DP-169__UT1andLF1__253fe72ef5.png','tipologias/proprio-pvc/DP-169__UT1andLF1__f7cf633ef8.png'),
  ('edec1419-3b48-448d-a823-ac86df8b96c2'::uuid,'tipologias/proprio-pvc/DP-169__UT1andLF1__253fe72ef5.png','tipologias/proprio-pvc/DP-169__UT1andLF1__f7cf633ef8.png'),
  ('4e515c17-c21a-4d70-b64f-fc522fe1a724'::uuid,'tipologias/proprio-aluminio/L42-PPVLB-010__padrao__6fcb62c91b.png','tipologias/proprio-aluminio/L42-PPVLB-010__padrao__210f3d304d.png'),
  ('5ca3d8e8-3000-4f70-aa42-f68ad82fc5c3'::uuid,'tipologias/proprio-aluminio/L42-PPVLB-010__padrao__6fcb62c91b.png','tipologias/proprio-aluminio/L42-PPVLB-010__padrao__210f3d304d.png'),
  ('85ca607d-08fe-4bf3-8680-892c43282b6a'::uuid,'tipologias/proprio-pvc/DP-169__UT1andLF1__253fe72ef5.png','tipologias/proprio-pvc/DP-169__UT1andLF1__f7cf633ef8.png'),
  ('23f1d07c-f573-4406-9f2e-20a2775cbbcd'::uuid,'tipologias/proprio-pvc/DP-169__UT1andLF1__253fe72ef5.png','tipologias/proprio-pvc/DP-169__UT1andLF1__f7cf633ef8.png'),
  ('1d21ba93-e9da-4ecd-a3d5-f57d43cebfac'::uuid,'tipologias/proprio-pvc/DP-170__UT1andLF1__f11944ce64.png','tipologias/proprio-pvc/DP-170__UT1andLF1__3cbe77338e.png'),
  ('0d96a7e0-54c4-4408-a618-d1cc3cb8f501'::uuid,'tipologias/proprio-pvc/DP-170__UT1andLF1__f11944ce64.png','tipologias/proprio-pvc/DP-170__UT1andLF1__3cbe77338e.png'),
  ('22e36f03-74c4-45b0-b164-f9e0da0577f0'::uuid,'tipologias/proprio-pvc/DP-170__UT2andLF1__ca59ef841e.png','tipologias/proprio-pvc/DP-170__UT2andLF1__6cf1a801cd.png'),
  ('18e0f5ca-e323-4f5e-8d00-cbaea06a9d48'::uuid,'tipologias/proprio-pvc/DP-170__UT2andLF1__ca59ef841e.png','tipologias/proprio-pvc/DP-170__UT2andLF1__6cf1a801cd.png'),
  ('fcc449e6-a3be-4d08-b3b4-c056469a30a7'::uuid,'tipologias/proprio-pvc/DP-170__UT1andLF1__f11944ce64.png','tipologias/proprio-pvc/DP-170__UT1andLF1__3cbe77338e.png'),
  ('e8786181-89d4-4244-927a-a92243bdbda6'::uuid,'tipologias/proprio-pvc/DP-170__UT1andLF1__f11944ce64.png','tipologias/proprio-pvc/DP-170__UT1andLF1__3cbe77338e.png');

DO $guarda$
DECLARE n_ant int; n_novo int;
BEGIN
  SELECT count(*) INTO n_novo FROM public.orcamentista_tipologia_desenho d JOIN _0123_mapa m ON m.id = d.id AND d.caminho_no_storage = m.novo;
  IF n_novo = 29 THEN RAISE NOTICE '0123: já aplicada.'; RETURN; END IF;
  SELECT count(*) INTO n_ant FROM public.orcamentista_tipologia_desenho d JOIN _0123_mapa m ON m.id = d.id AND d.caminho_no_storage = m.antigo;
  IF n_ant + n_novo <> 29 THEN RAISE EXCEPTION '0123: esperava 29 linhas no caminho antigo ou novo, achei % + %.', n_ant, n_novo; END IF;
END
$guarda$;

UPDATE public.orcamentista_tipologia_desenho d SET caminho_no_storage = m.novo
  FROM _0123_mapa m WHERE d.id = m.id AND d.caminho_no_storage = m.antigo;

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_tipologia_desenho d JOIN _0123_mapa m ON m.id = d.id AND d.caminho_no_storage = m.novo;
  IF n <> 29 THEN RAISE EXCEPTION '0123: verificação falhou, % de 29.', n; END IF;
END
$verifica$;

COMMIT;
