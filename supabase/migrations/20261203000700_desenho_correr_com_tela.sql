-- 0118: desenho de correr com tela (PO 03/12/2026). Regra: claude/REGRA_Desenho_Correr_com_Tela.md
-- Só os vidros ocupam a largura; o vidro do lado da tela fica entreaberto; a tela (malha quadriculada) aparece atrás, em parte.
-- Só UPDATE de caminho_no_storage em 130 linhas de orcamentista_tipologia_desenho. Nada apagado.
BEGIN;

CREATE TEMP TABLE _0118_mapa(id uuid PRIMARY KEY, antigo text NOT NULL, novo text NOT NULL);
INSERT INTO _0118_mapa(id, antigo, novo) VALUES
  ('59804d86-5089-4bd3-be82-8dfa5c739c1c'::uuid,'tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
  ('3707a8cc-5f83-4874-9194-e845ccd5ecf8'::uuid,'tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
  ('3da0d771-bf7f-4b13-9054-c56f5e5338fa'::uuid,'tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
  ('7593bbc3-efd9-4923-b357-00a2086eafb8'::uuid,'tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
  ('ec15c258-4acb-4800-8260-9dc6aeec3c66'::uuid,'tipologias/proprio-aluminio/BL65-PCTS304__padrao__fed1903a8f.png','tipologias/proprio-aluminio/BL65-PCTS304__padrao__5d665a4c84.png'),
  ('4eaf3ebc-4ab6-47af-b08d-0196f8808276'::uuid,'tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png','tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png'),
  ('653a9bd4-9daa-423a-8558-2d9923ddb07a'::uuid,'tipologias/proprio-aluminio/BL65-PCTS304__padrao__fed1903a8f.png','tipologias/proprio-aluminio/BL65-PCTS304__padrao__5d665a4c84.png'),
  ('ad1e53d4-a465-4d67-9cbe-97effbfb1dac'::uuid,'tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
  ('217aaecb-9820-483a-9351-b1af0e9701ab'::uuid,'tipologias/proprio-pvc/DP-12__LT2__c7a7312577.png','tipologias/proprio-pvc/DP-12__LT2__da492ce6e6.png'),
  ('6821ecb4-9d8e-495d-9871-41b1c60a573a'::uuid,'tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
  ('93b2a5be-d7bd-42aa-b8ed-ed54e15d252a'::uuid,'tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
  ('eefb96e1-9cc0-4069-8655-db68aba5e4c5'::uuid,'tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png','tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png'),
  ('df6fb994-ce01-4832-8d82-3661337e7284'::uuid,'tipologias/proprio-pvc/DP-017__LT1andN2__8463d60f75.png','tipologias/proprio-pvc/DP-017__LT1andN2__f5a0757da2.png'),
  ('ccf3406b-9065-42ce-bfb1-dd319a849afb'::uuid,'tipologias/proprio-pvc/DP-017__LT2andN1__8d69dea7ad.png','tipologias/proprio-pvc/DP-017__LT2andN1__c992916da4.png'),
  ('2e8efbb6-a1ca-4ffd-ad50-4d15986885ef'::uuid,'tipologias/proprio-pvc/DP-017__LT2andN2__2fe9b7de73.png','tipologias/proprio-pvc/DP-017__LT2andN2__6e27bd696b.png'),
  ('5a298406-98b4-4658-bf6f-11457849bb43'::uuid,'tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png','tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png'),
  ('7b261234-29bb-458e-a141-647e89df6a3b'::uuid,'tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png','tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png'),
  ('65441874-65f4-4870-bc39-77df12e29665'::uuid,'tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png','tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png'),
  ('c8d1ddd2-83d0-4555-9573-e1d71085675a'::uuid,'tipologias/proprio-pvc/DP-17__LT1__eaf1cdbd47.png','tipologias/proprio-pvc/DP-17__LT1__6e9f6249e4.png'),
  ('ffce5e02-b5b8-4819-8bb6-2f61285fc4ef'::uuid,'tipologias/proprio-pvc/DP-17__LT2__57e69a87f3.png','tipologias/proprio-pvc/DP-17__LT2__2ad402eb9d.png'),
  ('20fa4aeb-9be1-4cef-b222-a597bb99a5c9'::uuid,'tipologias/proprio-pvc/DP-17__LT1__eaf1cdbd47.png','tipologias/proprio-pvc/DP-17__LT1__6e9f6249e4.png'),
  ('c699558e-1034-4612-9b0b-4b7d5f2cfbed'::uuid,'tipologias/proprio-pvc/DP-17__LT1__eaf1cdbd47.png','tipologias/proprio-pvc/DP-17__LT1__6e9f6249e4.png'),
  ('8e1b7cab-9416-4683-bb14-f9f203879e78'::uuid,'tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png','tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png'),
  ('02d24de3-e787-4b4d-a37c-3d36328a61ad'::uuid,'tipologias/proprio-pvc/DP-017__LT1andN2__8463d60f75.png','tipologias/proprio-pvc/DP-017__LT1andN2__f5a0757da2.png'),
  ('6fd93327-9427-4592-b17d-c84ba49cbf73'::uuid,'tipologias/proprio-pvc/DP-017__LT2andN1__8d69dea7ad.png','tipologias/proprio-pvc/DP-017__LT2andN1__c992916da4.png'),
  ('5d433344-fa33-4cef-8673-b9712edc458a'::uuid,'tipologias/proprio-pvc/DP-017__LT2andN2__2fe9b7de73.png','tipologias/proprio-pvc/DP-017__LT2andN2__6e27bd696b.png'),
  ('9cf3cda2-fd6b-4e52-b982-2787905589d9'::uuid,'tipologias/proprio-pvc/DP-19__LT1andN1__89df79daf2.png','tipologias/proprio-pvc/DP-19__LT1andN1__cfe6169941.png'),
  ('6eb97f73-af06-4618-b3b5-6848ac2ea243'::uuid,'tipologias/proprio-pvc/DP-19__LT1andN2__ad3f3ce673.png','tipologias/proprio-pvc/DP-19__LT1andN2__55aa69a3bd.png'),
  ('82bbc235-3049-48e7-9a91-84fafbfd714d'::uuid,'tipologias/proprio-pvc/DP-19__LT2andN1__eac8ad26c6.png','tipologias/proprio-pvc/DP-19__LT2andN1__f795595d04.png'),
  ('8fc1c693-156c-4334-a012-3b8c18f73a0e'::uuid,'tipologias/proprio-pvc/DP-19__LT2andN2__9af5f17e17.png','tipologias/proprio-pvc/DP-19__LT2andN2__a987c3faf5.png'),
  ('73a71e51-72e4-4e1c-995d-1dd850915d55'::uuid,'tipologias/proprio-pvc/DP-19__LT1andN1__89df79daf2.png','tipologias/proprio-pvc/DP-19__LT1andN1__cfe6169941.png'),
  ('b15aaaec-684f-4633-bcea-381c97ddc2f9'::uuid,'tipologias/proprio-pvc/DP-19__LT1andN1__89df79daf2.png','tipologias/proprio-pvc/DP-19__LT1andN1__cfe6169941.png'),
  ('c0892110-eef6-469e-9383-8259a7cd2bb8'::uuid,'tipologias/proprio-pvc/DP-28__padrao__462d0bc69a.png','tipologias/proprio-pvc/DP-28__padrao__6185674549.png'),
  ('07f3d0b4-7bb4-4664-be41-4bb6464d09b3'::uuid,'tipologias/proprio-pvc/DP-28__padrao__462d0bc69a.png','tipologias/proprio-pvc/DP-28__padrao__6185674549.png'),
  ('334c453f-b27e-4dd6-8330-3a1ec4a60e93'::uuid,'tipologias/proprio-pvc/DP-32__padrao__1b7a020a2f.png','tipologias/proprio-pvc/DP-32__padrao__5786107c60.png'),
  ('228e9fe6-ff64-45bc-931c-647911f19414'::uuid,'tipologias/proprio-pvc/DP-32__padrao__1b7a020a2f.png','tipologias/proprio-pvc/DP-32__padrao__5786107c60.png'),
  ('aed88c97-ea4f-4600-a84e-4c174652d28c'::uuid,'tipologias/proprio-pvc/DP-36__padrao__60a9b1137c.png','tipologias/proprio-pvc/DP-36__padrao__7e8fec4dbe.png'),
  ('8774f4f7-f790-4bd4-87c6-7962c2e9c017'::uuid,'tipologias/proprio-pvc/DP-36__padrao__60a9b1137c.png','tipologias/proprio-pvc/DP-36__padrao__7e8fec4dbe.png'),
  ('a1662d6f-6eda-4e89-9ca3-eb5f5745ff1e'::uuid,'tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png','tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png'),
  ('d24531d7-1c2a-445d-afc4-ae264c92cb3c'::uuid,'tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png'),
  ('b10fa336-c70f-4863-84cb-ca8f86b40137'::uuid,'tipologias/proprio-pvc/DP-60__HI1andUT1andLT2__651e4ad2fe.png','tipologias/proprio-pvc/DP-60__HI1andUT1andLT2__007bfa848a.png'),
  ('14c68d27-3fe6-49e5-bd55-638bf0b6ed76'::uuid,'tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png','tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png'),
  ('ed38c0f2-af7f-45f4-86a7-107bbf779b8b'::uuid,'tipologias/proprio-pvc/DP-60__HI1andUT2andLT2__ee07174a92.png','tipologias/proprio-pvc/DP-60__HI1andUT2andLT2__ac54f665fc.png'),
  ('94313486-38f5-46ed-b4d0-a4ff0eaf0e11'::uuid,'tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png'),
  ('765bb44d-66cc-4af2-9f90-e3a5aabe5872'::uuid,'tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png'),
  ('6618add0-2eb0-45ce-99af-34c292cfb41b'::uuid,'tipologias/proprio-pvc/DP-61__HI1__8e047db84b.png','tipologias/proprio-pvc/DP-61__HI1__3bfccaae9d.png'),
  ('fdb65faf-b50a-4fe0-9554-09f6df578f48'::uuid,'tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__9b0b546e47.png','tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__5b49ba3648.png'),
  ('da2c68e1-d3dd-494f-b073-234dc3a1ee46'::uuid,'tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__9b0b546e47.png','tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__5b49ba3648.png'),
  ('3e7ea642-f4f3-46c8-9adb-1bde65c80fa7'::uuid,'tipologias/proprio-pvc/DP-61__HI1andUT1andLT2__c64b98c705.png','tipologias/proprio-pvc/DP-61__HI1andUT1andLT2__30c48da738.png'),
  ('8228d0cd-a821-425e-aba3-5c5c6aaf49c3'::uuid,'tipologias/proprio-pvc/DP-61__HI1__8e047db84b.png','tipologias/proprio-pvc/DP-61__HI1__3bfccaae9d.png'),
  ('973391d9-24d0-42e7-bfb6-69435f1eacb7'::uuid,'tipologias/proprio-pvc/DP-61__HI1andUT2andLT2__c60b3ecd75.png','tipologias/proprio-pvc/DP-61__HI1andUT2andLT2__cae6ed831e.png'),
  ('1732b484-1ea0-481d-8611-ba5d2f94d274'::uuid,'tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__9b0b546e47.png','tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__5b49ba3648.png'),
  ('029a0a0d-a05f-4430-b7a7-2c0b7bed0a74'::uuid,'tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__9b0b546e47.png','tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__5b49ba3648.png'),
  ('49fa4737-b51d-4308-baa8-54c90f1beb51'::uuid,'tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png','tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png'),
  ('46b07770-0d3c-4174-bf51-72fd77c34ec0'::uuid,'tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png'),
  ('0a54890f-e1b5-420f-8e58-9046ab773f79'::uuid,'tipologias/proprio-pvc/DP-60__HI1andUT1andLT2__651e4ad2fe.png','tipologias/proprio-pvc/DP-60__HI1andUT1andLT2__007bfa848a.png'),
  ('ca473977-9a5a-468f-8a1a-01a412e69ac4'::uuid,'tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png','tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png'),
  ('ffb6a4bb-3586-444f-bae6-1352b8a01206'::uuid,'tipologias/proprio-pvc/DP-60__HI1andUT2andLT2__ee07174a92.png','tipologias/proprio-pvc/DP-60__HI1andUT2andLT2__ac54f665fc.png'),
  ('055ac771-704c-4710-b9f3-d07ee1cbe404'::uuid,'tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png'),
  ('5507388b-6624-4dd4-871c-7e2ad00b98f6'::uuid,'tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png'),
  ('32eca035-d491-41ec-a7c6-5f80b38251de'::uuid,'tipologias/proprio-pvc/DP-69__HI1__1f4e90c94b.png','tipologias/proprio-pvc/DP-69__HI1__86992d4f87.png'),
  ('121e581e-b61a-4f3b-9a07-37ee4d40280e'::uuid,'tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png'),
  ('1f8d2a61-6e45-48df-a1d1-3c27b25aef90'::uuid,'tipologias/proprio-pvc/DP-69__HI1andUT1andLT2__a5285d9ce6.png','tipologias/proprio-pvc/DP-69__HI1andUT1andLT2__3e1d679c60.png'),
  ('5ec36d91-378b-4c31-a41c-508906eaedd2'::uuid,'tipologias/proprio-pvc/DP-69__HI1__1f4e90c94b.png','tipologias/proprio-pvc/DP-69__HI1__86992d4f87.png'),
  ('73729d24-610a-4991-bdef-2f8435522f54'::uuid,'tipologias/proprio-pvc/DP-69__HI1andUT2andLT2__62252bb715.png','tipologias/proprio-pvc/DP-69__HI1andUT2andLT2__3757b41c5a.png'),
  ('4de0526d-bf5f-485b-81fe-416433062ad8'::uuid,'tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png'),
  ('23bb5a48-0b03-4ef7-ba8e-da3c7675e1fd'::uuid,'tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png'),
  ('b19cf47b-e68c-44c2-8cee-e1fe38ba165d'::uuid,'tipologias/proprio-pvc/DP-70__HI1__6e6f5d15b8.png','tipologias/proprio-pvc/DP-70__HI1__9f125b22fe.png'),
  ('b62089a3-19c6-4137-be45-3da0edf6a0ad'::uuid,'tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__c5ef6ea7af.png','tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__896ba35a81.png'),
  ('5cc48a61-7b1b-4414-8430-acd6f91e9d1f'::uuid,'tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__c5ef6ea7af.png','tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__896ba35a81.png'),
  ('2f908fd2-d0d7-481a-9cc2-63724e0ff3b6'::uuid,'tipologias/proprio-pvc/DP-70__HI1andUT1andLT2__1d0b329a7d.png','tipologias/proprio-pvc/DP-70__HI1andUT1andLT2__148ace9fa8.png'),
  ('0e0744ac-2e4b-4c89-bb54-8e2448896aaf'::uuid,'tipologias/proprio-pvc/DP-70__HI1__6e6f5d15b8.png','tipologias/proprio-pvc/DP-70__HI1__9f125b22fe.png'),
  ('d29a1615-f220-4b93-bded-22993f6a8085'::uuid,'tipologias/proprio-pvc/DP-70__HI1andUT2andLT2__bb54a40c97.png','tipologias/proprio-pvc/DP-70__HI1andUT2andLT2__db8a4dad40.png'),
  ('76a4dbf9-1715-4144-a21b-c8c94cef8853'::uuid,'tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__c5ef6ea7af.png','tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__896ba35a81.png'),
  ('0d48bb8b-01e4-46f7-bddb-95d146c82cf4'::uuid,'tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__c5ef6ea7af.png','tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__896ba35a81.png'),
  ('5a18a342-c91d-4b16-81fd-a31794e8b7e2'::uuid,'tipologias/proprio-pvc/DP-69__HI1__1f4e90c94b.png','tipologias/proprio-pvc/DP-69__HI1__86992d4f87.png'),
  ('84a528ae-30cb-49d3-a185-aa73bf771c70'::uuid,'tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png'),
  ('07f06e8f-9b4c-467e-ae2b-f78c1b142a90'::uuid,'tipologias/proprio-pvc/DP-69__HI1andUT1andLT2__a5285d9ce6.png','tipologias/proprio-pvc/DP-69__HI1andUT1andLT2__3e1d679c60.png'),
  ('0db14620-0199-4bfd-8ae8-13f0d24aa325'::uuid,'tipologias/proprio-pvc/DP-69__HI1__1f4e90c94b.png','tipologias/proprio-pvc/DP-69__HI1__86992d4f87.png'),
  ('8a1f344f-efd3-4475-a428-e75e7450f777'::uuid,'tipologias/proprio-pvc/DP-69__HI1andUT2andLT2__62252bb715.png','tipologias/proprio-pvc/DP-69__HI1andUT2andLT2__3757b41c5a.png'),
  ('f8eaf084-4603-4437-bee0-ef1a849d5417'::uuid,'tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png'),
  ('e2452642-636e-46d2-b97c-e1f4c1d73583'::uuid,'tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png'),
  ('49e4dd9a-9817-45a3-976b-f0858878c1d2'::uuid,'tipologias/proprio-aluminio/BL65-PCTS304__padrao__fed1903a8f.png','tipologias/proprio-aluminio/BL65-PCTS304__padrao__5d665a4c84.png'),
  ('fed26508-b420-4e11-a6f4-5a5e3dbc353e'::uuid,'tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__12ea9bbd84.png','tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__d77fa07816.png'),
  ('900ffa4d-1f20-4374-96a4-cfb61f432123'::uuid,'tipologias/proprio-pvc/DP-88__HI1andUT1andLT2__4bb724ff88.png','tipologias/proprio-pvc/DP-88__HI1andUT1andLT2__485a4bd36a.png'),
  ('10469df6-ff6c-41c0-92b8-918cf3383aba'::uuid,'tipologias/proprio-aluminio/BL65-PCTS304__padrao__fed1903a8f.png','tipologias/proprio-aluminio/BL65-PCTS304__padrao__5d665a4c84.png'),
  ('49b1463f-1698-4761-8666-f498deba7505'::uuid,'tipologias/proprio-pvc/DP-88__HI1andUT2andLT2__2711d04dba.png','tipologias/proprio-pvc/DP-88__HI1andUT2andLT2__011e516584.png'),
  ('d4342ee4-96c7-4d09-8346-a7ee07a19708'::uuid,'tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__12ea9bbd84.png','tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__d77fa07816.png'),
  ('44ddf186-b72f-4b02-b06e-8ba678536665'::uuid,'tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__12ea9bbd84.png','tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__d77fa07816.png'),
  ('c5d26498-db33-4153-ae51-65ed938e522d'::uuid,'tipologias/proprio-pvc/DP-89__HI1__0b7c0f703f.png','tipologias/proprio-pvc/DP-89__HI1__ce72a71ef9.png'),
  ('3deaadf1-3222-4ce3-91f2-749359269e6d'::uuid,'tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__1e131e2abe.png','tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__3688089790.png'),
  ('44d6c1df-2bdf-4f79-b969-34a30ded6e4e'::uuid,'tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__1e131e2abe.png','tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__3688089790.png'),
  ('b94a4ab3-415a-42a7-9f96-f9fc63897992'::uuid,'tipologias/proprio-pvc/DP-89__HI1andUT1andLT2__deae5928e8.png','tipologias/proprio-pvc/DP-89__HI1andUT1andLT2__0ed71f4982.png'),
  ('adfe47d8-76b6-4c44-9dbf-f39e335f18d2'::uuid,'tipologias/proprio-pvc/DP-89__HI1__0b7c0f703f.png','tipologias/proprio-pvc/DP-89__HI1__ce72a71ef9.png'),
  ('2dd98a93-9ce3-48e8-8f18-5cc3fb5f11b0'::uuid,'tipologias/proprio-pvc/DP-89__HI1andUT2andLT2__fbdecfaff2.png','tipologias/proprio-pvc/DP-89__HI1andUT2andLT2__bb18b005bc.png'),
  ('9eb0813c-287f-4685-8eda-1ae2244e420f'::uuid,'tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__1e131e2abe.png','tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__3688089790.png'),
  ('2477b5a2-35e9-4c15-8e48-44d2b6acb092'::uuid,'tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__1e131e2abe.png','tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__3688089790.png'),
  ('31960a28-a751-4692-86bb-8c8afe955e3a'::uuid,'tipologias/proprio-pvc/DP-99__HI1__9a78d5a664.png','tipologias/proprio-pvc/DP-99__HI1__efe2a19f42.png'),
  ('0891367a-8b33-44fd-88fc-580359c23063'::uuid,'tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png','tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png'),
  ('d9b0e74c-8357-4e2c-9668-02975bfdb79e'::uuid,'tipologias/proprio-pvc/DP-99__HI1__9a78d5a664.png','tipologias/proprio-pvc/DP-99__HI1__efe2a19f42.png'),
  ('21019469-1bac-4ffb-adf7-5634bd89924c'::uuid,'tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png','tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png'),
  ('c7ec43a7-c6fe-4a7a-9e12-1e6fe64e6c16'::uuid,'tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png','tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png'),
  ('b39f44a2-9df0-4807-8014-55b093378322'::uuid,'tipologias/proprio-pvc/DP-100__HI1__276984fb4e.png','tipologias/proprio-pvc/DP-100__HI1__47192f7467.png'),
  ('27f659ee-f544-44d7-9762-fc473866b9d0'::uuid,'tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png','tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png'),
  ('a2de310b-db4e-4fba-be3e-3dfbdee7200f'::uuid,'tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png','tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png'),
  ('ab09216e-e468-4d76-b64a-6447a0609131'::uuid,'tipologias/proprio-pvc/DP-100__HI1__276984fb4e.png','tipologias/proprio-pvc/DP-100__HI1__47192f7467.png'),
  ('efb0cbbe-18f1-4fbb-9d3f-c51c24a21ae8'::uuid,'tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png','tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png'),
  ('cdcfef10-7d76-4434-8a5a-75cf8fb76d59'::uuid,'tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png','tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png'),
  ('fd32c22f-f1c6-428d-849c-38a51af0b7fc'::uuid,'tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png','tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png'),
  ('05ef1079-4e21-47ea-b6b7-c990da80b2c1'::uuid,'tipologias/proprio-pvc/DP-99__HI1__9a78d5a664.png','tipologias/proprio-pvc/DP-99__HI1__efe2a19f42.png'),
  ('9f3dd5db-679d-4ac5-bc14-d84f0bdeb6da'::uuid,'tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png','tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png'),
  ('d5af7779-2a57-4152-a375-87307c326328'::uuid,'tipologias/proprio-pvc/DP-99__HI1__9a78d5a664.png','tipologias/proprio-pvc/DP-99__HI1__efe2a19f42.png'),
  ('7daf78af-4241-4b35-a022-7ddd41d66751'::uuid,'tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png','tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png'),
  ('6674562d-b55c-4b68-91dd-aac1d0969419'::uuid,'tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png','tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png'),
  ('f0cb3e59-0fb9-4402-bce4-b151d5b34245'::uuid,'tipologias/proprio-pvc/DP-106__HI1__763ac029df.png','tipologias/proprio-pvc/DP-106__HI1__ab5c54ed06.png'),
  ('03a3c704-5d1c-4ecc-adec-81b7c7b3ff0b'::uuid,'tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png','tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png'),
  ('8ce7b96e-efaf-4cf8-b7d6-66e5cf17a541'::uuid,'tipologias/proprio-pvc/DP-106__HI1__763ac029df.png','tipologias/proprio-pvc/DP-106__HI1__ab5c54ed06.png'),
  ('0193acac-e3a8-4c8d-9246-5cc86399a1eb'::uuid,'tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png','tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png'),
  ('04eb3d44-c6ba-4c64-8686-82e9636d9833'::uuid,'tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png','tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png'),
  ('a3fdafcd-ee6f-4993-9879-9d10c10a1f28'::uuid,'tipologias/proprio-pvc/DP-107__HI1__bb6171b4c6.png','tipologias/proprio-pvc/DP-107__HI1__580f714e0b.png'),
  ('9962116b-eff9-4ddb-9703-81f706ba9524'::uuid,'tipologias/proprio-pvc/DP-107__HI1andUT1__dc6949d201.png','tipologias/proprio-pvc/DP-107__HI1andUT1__ccc51c5218.png'),
  ('725f6c3e-3e3e-450b-a302-c49e9674a29b'::uuid,'tipologias/proprio-pvc/DP-107__HI1andUT1__dc6949d201.png','tipologias/proprio-pvc/DP-107__HI1andUT1__ccc51c5218.png'),
  ('be06403f-bfe6-4187-8c05-b256ebee9486'::uuid,'tipologias/proprio-pvc/DP-107__HI1__bb6171b4c6.png','tipologias/proprio-pvc/DP-107__HI1__580f714e0b.png'),
  ('ae6f6599-4d62-4c40-9227-d6d620581ff3'::uuid,'tipologias/proprio-pvc/DP-107__HI1andUT1__dc6949d201.png','tipologias/proprio-pvc/DP-107__HI1andUT1__ccc51c5218.png'),
  ('56c7e22c-a020-4937-8c0b-222222f44eaf'::uuid,'tipologias/proprio-pvc/DP-107__HI1andUT1__dc6949d201.png','tipologias/proprio-pvc/DP-107__HI1andUT1__ccc51c5218.png'),
  ('6685fc59-6c17-4849-898e-bf00056a6a27'::uuid,'tipologias/proprio-pvc/DP-106__HI1__763ac029df.png','tipologias/proprio-pvc/DP-106__HI1__ab5c54ed06.png'),
  ('9c42687c-77d8-4e46-ad52-b3acb74b06d8'::uuid,'tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png','tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png'),
  ('10d042ae-dbc0-4c82-b35e-2e907be8ed8f'::uuid,'tipologias/proprio-pvc/DP-106__HI1__763ac029df.png','tipologias/proprio-pvc/DP-106__HI1__ab5c54ed06.png'),
  ('1819c31a-995a-45fd-bed1-469f8ab31a65'::uuid,'tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png','tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png'),
  ('b2dd20d7-ae81-44fd-8c6c-a67250f56d98'::uuid,'tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png','tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png');

DO $guarda$
DECLARE n_ok int; n_novo int;
BEGIN
  SELECT count(*) INTO n_novo FROM public.orcamentista_tipologia_desenho d JOIN _0118_mapa m ON m.id = d.id AND d.caminho_no_storage = m.novo;
  IF n_novo = 130 THEN
    RAISE NOTICE '0118: já aplicada (130 linhas no caminho novo).';
    RETURN;
  END IF;
  SELECT count(*) INTO n_ok FROM public.orcamentista_tipologia_desenho d JOIN _0118_mapa m ON m.id = d.id AND d.caminho_no_storage = m.antigo;
  IF n_ok + n_novo <> 130 THEN
    RAISE EXCEPTION '0118: esperava 130 linhas no caminho antigo ou novo, achei % antigas + % novas.', n_ok, n_novo;
  END IF;
END
$guarda$;

UPDATE public.orcamentista_tipologia_desenho d
   SET caminho_no_storage = m.novo
  FROM _0118_mapa m
 WHERE d.id = m.id AND d.caminho_no_storage = m.antigo;

DO $verifica$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.orcamentista_tipologia_desenho d JOIN _0118_mapa m ON m.id = d.id AND d.caminho_no_storage = m.novo;
  IF n <> 130 THEN
    RAISE EXCEPTION '0118: verificação falhou, % de 130 linhas no caminho novo.', n;
  END IF;
  IF EXISTS (SELECT 1 FROM public.orcamentista_tipologia_desenho WHERE caminho_no_storage ~ '^tipologias/[^/]+/[^/]+/') THEN
    RAISE EXCEPTION '0118: caminho com mais de uma pasta depois de tipologias/.';
  END IF;
END
$verifica$;

COMMIT;
