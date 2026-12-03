-- 0118 (renumerada de 20261203000500, já usada pela 0116): desenho de correr com tela (PO 03/12/2026): só os vidros ocupam a largura; vidro do lado da tela entreaberto; tela (malha quadriculada) atrás, aparecendo em parte.
-- Só UPDATE de caminho_no_storage (nada apagado). Guarda: confere o caminho antigo.
begin;

DO $guarda$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tipologia_desenho d
    JOIN (VALUES
    ('59804d86-5089-4bd3-be82-8dfa5c739c1c','tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png'),
    ('3707a8cc-5f83-4874-9194-e845ccd5ecf8','tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png'),
    ('3da0d771-bf7f-4b13-9054-c56f5e5338fa','tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png'),
    ('7593bbc3-efd9-4923-b357-00a2086eafb8','tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png'),
    ('ec15c258-4acb-4800-8260-9dc6aeec3c66','tipologias/proprio-aluminio/BL65-PCTS304__padrao__fed1903a8f.png'),
    ('4eaf3ebc-4ab6-47af-b08d-0196f8808276','tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png'),
    ('653a9bd4-9daa-423a-8558-2d9923ddb07a','tipologias/proprio-aluminio/BL65-PCTS304__padrao__fed1903a8f.png'),
    ('ad1e53d4-a465-4d67-9cbe-97effbfb1dac','tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png'),
    ('217aaecb-9820-483a-9351-b1af0e9701ab','tipologias/proprio-pvc/DP-12__LT2__c7a7312577.png'),
    ('6821ecb4-9d8e-495d-9871-41b1c60a573a','tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png'),
    ('93b2a5be-d7bd-42aa-b8ed-ed54e15d252a','tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png'),
    ('eefb96e1-9cc0-4069-8655-db68aba5e4c5','tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png'),
    ('df6fb994-ce01-4832-8d82-3661337e7284','tipologias/proprio-pvc/DP-017__LT1andN2__8463d60f75.png'),
    ('ccf3406b-9065-42ce-bfb1-dd319a849afb','tipologias/proprio-pvc/DP-017__LT2andN1__8d69dea7ad.png'),
    ('2e8efbb6-a1ca-4ffd-ad50-4d15986885ef','tipologias/proprio-pvc/DP-017__LT2andN2__2fe9b7de73.png'),
    ('5a298406-98b4-4658-bf6f-11457849bb43','tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png'),
    ('7b261234-29bb-458e-a141-647e89df6a3b','tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png'),
    ('65441874-65f4-4870-bc39-77df12e29665','tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png'),
    ('c8d1ddd2-83d0-4555-9573-e1d71085675a','tipologias/proprio-pvc/DP-17__LT1__eaf1cdbd47.png'),
    ('ffce5e02-b5b8-4819-8bb6-2f61285fc4ef','tipologias/proprio-pvc/DP-17__LT2__57e69a87f3.png'),
    ('20fa4aeb-9be1-4cef-b222-a597bb99a5c9','tipologias/proprio-pvc/DP-17__LT1__eaf1cdbd47.png'),
    ('c699558e-1034-4612-9b0b-4b7d5f2cfbed','tipologias/proprio-pvc/DP-17__LT1__eaf1cdbd47.png'),
    ('8e1b7cab-9416-4683-bb14-f9f203879e78','tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png'),
    ('02d24de3-e787-4b4d-a37c-3d36328a61ad','tipologias/proprio-pvc/DP-017__LT1andN2__8463d60f75.png'),
    ('6fd93327-9427-4592-b17d-c84ba49cbf73','tipologias/proprio-pvc/DP-017__LT2andN1__8d69dea7ad.png'),
    ('5d433344-fa33-4cef-8673-b9712edc458a','tipologias/proprio-pvc/DP-017__LT2andN2__2fe9b7de73.png'),
    ('9cf3cda2-fd6b-4e52-b982-2787905589d9','tipologias/proprio-pvc/DP-19__LT1andN1__89df79daf2.png'),
    ('6eb97f73-af06-4618-b3b5-6848ac2ea243','tipologias/proprio-pvc/DP-19__LT1andN2__ad3f3ce673.png'),
    ('82bbc235-3049-48e7-9a91-84fafbfd714d','tipologias/proprio-pvc/DP-19__LT2andN1__eac8ad26c6.png'),
    ('8fc1c693-156c-4334-a012-3b8c18f73a0e','tipologias/proprio-pvc/DP-19__LT2andN2__9af5f17e17.png'),
    ('73a71e51-72e4-4e1c-995d-1dd850915d55','tipologias/proprio-pvc/DP-19__LT1andN1__89df79daf2.png'),
    ('b15aaaec-684f-4633-bcea-381c97ddc2f9','tipologias/proprio-pvc/DP-19__LT1andN1__89df79daf2.png'),
    ('c0892110-eef6-469e-9383-8259a7cd2bb8','tipologias/proprio-pvc/DP-28__padrao__462d0bc69a.png'),
    ('07f3d0b4-7bb4-4664-be41-4bb6464d09b3','tipologias/proprio-pvc/DP-28__padrao__462d0bc69a.png'),
    ('334c453f-b27e-4dd6-8330-3a1ec4a60e93','tipologias/proprio-pvc/DP-32__padrao__1b7a020a2f.png'),
    ('228e9fe6-ff64-45bc-931c-647911f19414','tipologias/proprio-pvc/DP-32__padrao__1b7a020a2f.png'),
    ('aed88c97-ea4f-4600-a84e-4c174652d28c','tipologias/proprio-pvc/DP-36__padrao__60a9b1137c.png'),
    ('8774f4f7-f790-4bd4-87c6-7962c2e9c017','tipologias/proprio-pvc/DP-36__padrao__60a9b1137c.png'),
    ('a1662d6f-6eda-4e89-9ca3-eb5f5745ff1e','tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png'),
    ('d24531d7-1c2a-445d-afc4-ae264c92cb3c','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png'),
    ('b10fa336-c70f-4863-84cb-ca8f86b40137','tipologias/proprio-pvc/DP-60__HI1andUT1andLT2__651e4ad2fe.png'),
    ('14c68d27-3fe6-49e5-bd55-638bf0b6ed76','tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png'),
    ('ed38c0f2-af7f-45f4-86a7-107bbf779b8b','tipologias/proprio-pvc/DP-60__HI1andUT2andLT2__ee07174a92.png'),
    ('94313486-38f5-46ed-b4d0-a4ff0eaf0e11','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png'),
    ('765bb44d-66cc-4af2-9f90-e3a5aabe5872','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png'),
    ('6618add0-2eb0-45ce-99af-34c292cfb41b','tipologias/proprio-pvc/DP-61__HI1__8e047db84b.png'),
    ('fdb65faf-b50a-4fe0-9554-09f6df578f48','tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__9b0b546e47.png'),
    ('da2c68e1-d3dd-494f-b073-234dc3a1ee46','tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__9b0b546e47.png'),
    ('3e7ea642-f4f3-46c8-9adb-1bde65c80fa7','tipologias/proprio-pvc/DP-61__HI1andUT1andLT2__c64b98c705.png'),
    ('8228d0cd-a821-425e-aba3-5c5c6aaf49c3','tipologias/proprio-pvc/DP-61__HI1__8e047db84b.png'),
    ('973391d9-24d0-42e7-bfb6-69435f1eacb7','tipologias/proprio-pvc/DP-61__HI1andUT2andLT2__c60b3ecd75.png'),
    ('1732b484-1ea0-481d-8611-ba5d2f94d274','tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__9b0b546e47.png'),
    ('029a0a0d-a05f-4430-b7a7-2c0b7bed0a74','tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__9b0b546e47.png'),
    ('49fa4737-b51d-4308-baa8-54c90f1beb51','tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png'),
    ('46b07770-0d3c-4174-bf51-72fd77c34ec0','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png'),
    ('0a54890f-e1b5-420f-8e58-9046ab773f79','tipologias/proprio-pvc/DP-60__HI1andUT1andLT2__651e4ad2fe.png'),
    ('ca473977-9a5a-468f-8a1a-01a412e69ac4','tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png'),
    ('ffb6a4bb-3586-444f-bae6-1352b8a01206','tipologias/proprio-pvc/DP-60__HI1andUT2andLT2__ee07174a92.png'),
    ('055ac771-704c-4710-b9f3-d07ee1cbe404','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png'),
    ('5507388b-6624-4dd4-871c-7e2ad00b98f6','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png'),
    ('32eca035-d491-41ec-a7c6-5f80b38251de','tipologias/proprio-pvc/DP-69__HI1__1f4e90c94b.png'),
    ('121e581e-b61a-4f3b-9a07-37ee4d40280e','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png'),
    ('1f8d2a61-6e45-48df-a1d1-3c27b25aef90','tipologias/proprio-pvc/DP-69__HI1andUT1andLT2__a5285d9ce6.png'),
    ('5ec36d91-378b-4c31-a41c-508906eaedd2','tipologias/proprio-pvc/DP-69__HI1__1f4e90c94b.png'),
    ('73729d24-610a-4991-bdef-2f8435522f54','tipologias/proprio-pvc/DP-69__HI1andUT2andLT2__62252bb715.png'),
    ('4de0526d-bf5f-485b-81fe-416433062ad8','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png'),
    ('23bb5a48-0b03-4ef7-ba8e-da3c7675e1fd','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png'),
    ('b19cf47b-e68c-44c2-8cee-e1fe38ba165d','tipologias/proprio-pvc/DP-70__HI1__6e6f5d15b8.png'),
    ('b62089a3-19c6-4137-be45-3da0edf6a0ad','tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__c5ef6ea7af.png'),
    ('5cc48a61-7b1b-4414-8430-acd6f91e9d1f','tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__c5ef6ea7af.png'),
    ('2f908fd2-d0d7-481a-9cc2-63724e0ff3b6','tipologias/proprio-pvc/DP-70__HI1andUT1andLT2__1d0b329a7d.png'),
    ('0e0744ac-2e4b-4c89-bb54-8e2448896aaf','tipologias/proprio-pvc/DP-70__HI1__6e6f5d15b8.png'),
    ('d29a1615-f220-4b93-bded-22993f6a8085','tipologias/proprio-pvc/DP-70__HI1andUT2andLT2__bb54a40c97.png'),
    ('76a4dbf9-1715-4144-a21b-c8c94cef8853','tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__c5ef6ea7af.png'),
    ('0d48bb8b-01e4-46f7-bddb-95d146c82cf4','tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__c5ef6ea7af.png'),
    ('5a18a342-c91d-4b16-81fd-a31794e8b7e2','tipologias/proprio-pvc/DP-69__HI1__1f4e90c94b.png'),
    ('84a528ae-30cb-49d3-a185-aa73bf771c70','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png'),
    ('07f06e8f-9b4c-467e-ae2b-f78c1b142a90','tipologias/proprio-pvc/DP-69__HI1andUT1andLT2__a5285d9ce6.png'),
    ('0db14620-0199-4bfd-8ae8-13f0d24aa325','tipologias/proprio-pvc/DP-69__HI1__1f4e90c94b.png'),
    ('8a1f344f-efd3-4475-a428-e75e7450f777','tipologias/proprio-pvc/DP-69__HI1andUT2andLT2__62252bb715.png'),
    ('f8eaf084-4603-4437-bee0-ef1a849d5417','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png'),
    ('e2452642-636e-46d2-b97c-e1f4c1d73583','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png'),
    ('49e4dd9a-9817-45a3-976b-f0858878c1d2','tipologias/proprio-aluminio/BL65-PCTS304__padrao__fed1903a8f.png'),
    ('fed26508-b420-4e11-a6f4-5a5e3dbc353e','tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__12ea9bbd84.png'),
    ('900ffa4d-1f20-4374-96a4-cfb61f432123','tipologias/proprio-pvc/DP-88__HI1andUT1andLT2__4bb724ff88.png'),
    ('10469df6-ff6c-41c0-92b8-918cf3383aba','tipologias/proprio-aluminio/BL65-PCTS304__padrao__fed1903a8f.png'),
    ('49b1463f-1698-4761-8666-f498deba7505','tipologias/proprio-pvc/DP-88__HI1andUT2andLT2__2711d04dba.png'),
    ('d4342ee4-96c7-4d09-8346-a7ee07a19708','tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__12ea9bbd84.png'),
    ('44ddf186-b72f-4b02-b06e-8ba678536665','tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__12ea9bbd84.png'),
    ('c5d26498-db33-4153-ae51-65ed938e522d','tipologias/proprio-pvc/DP-89__HI1__0b7c0f703f.png'),
    ('3deaadf1-3222-4ce3-91f2-749359269e6d','tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__1e131e2abe.png'),
    ('44d6c1df-2bdf-4f79-b969-34a30ded6e4e','tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__1e131e2abe.png'),
    ('b94a4ab3-415a-42a7-9f96-f9fc63897992','tipologias/proprio-pvc/DP-89__HI1andUT1andLT2__deae5928e8.png'),
    ('adfe47d8-76b6-4c44-9dbf-f39e335f18d2','tipologias/proprio-pvc/DP-89__HI1__0b7c0f703f.png'),
    ('2dd98a93-9ce3-48e8-8f18-5cc3fb5f11b0','tipologias/proprio-pvc/DP-89__HI1andUT2andLT2__fbdecfaff2.png'),
    ('9eb0813c-287f-4685-8eda-1ae2244e420f','tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__1e131e2abe.png'),
    ('2477b5a2-35e9-4c15-8e48-44d2b6acb092','tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__1e131e2abe.png'),
    ('31960a28-a751-4692-86bb-8c8afe955e3a','tipologias/proprio-pvc/DP-99__HI1__9a78d5a664.png'),
    ('0891367a-8b33-44fd-88fc-580359c23063','tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png'),
    ('d9b0e74c-8357-4e2c-9668-02975bfdb79e','tipologias/proprio-pvc/DP-99__HI1__9a78d5a664.png'),
    ('21019469-1bac-4ffb-adf7-5634bd89924c','tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png'),
    ('c7ec43a7-c6fe-4a7a-9e12-1e6fe64e6c16','tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png'),
    ('b39f44a2-9df0-4807-8014-55b093378322','tipologias/proprio-pvc/DP-100__HI1__276984fb4e.png'),
    ('27f659ee-f544-44d7-9762-fc473866b9d0','tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png'),
    ('a2de310b-db4e-4fba-be3e-3dfbdee7200f','tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png'),
    ('ab09216e-e468-4d76-b64a-6447a0609131','tipologias/proprio-pvc/DP-100__HI1__276984fb4e.png'),
    ('efb0cbbe-18f1-4fbb-9d3f-c51c24a21ae8','tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png'),
    ('cdcfef10-7d76-4434-8a5a-75cf8fb76d59','tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png'),
    ('fd32c22f-f1c6-428d-849c-38a51af0b7fc','tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png'),
    ('05ef1079-4e21-47ea-b6b7-c990da80b2c1','tipologias/proprio-pvc/DP-99__HI1__9a78d5a664.png'),
    ('9f3dd5db-679d-4ac5-bc14-d84f0bdeb6da','tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png'),
    ('d5af7779-2a57-4152-a375-87307c326328','tipologias/proprio-pvc/DP-99__HI1__9a78d5a664.png'),
    ('7daf78af-4241-4b35-a022-7ddd41d66751','tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png'),
    ('6674562d-b55c-4b68-91dd-aac1d0969419','tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png'),
    ('f0cb3e59-0fb9-4402-bce4-b151d5b34245','tipologias/proprio-pvc/DP-106__HI1__763ac029df.png'),
    ('03a3c704-5d1c-4ecc-adec-81b7c7b3ff0b','tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png'),
    ('8ce7b96e-efaf-4cf8-b7d6-66e5cf17a541','tipologias/proprio-pvc/DP-106__HI1__763ac029df.png'),
    ('0193acac-e3a8-4c8d-9246-5cc86399a1eb','tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png'),
    ('04eb3d44-c6ba-4c64-8686-82e9636d9833','tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png'),
    ('a3fdafcd-ee6f-4993-9879-9d10c10a1f28','tipologias/proprio-pvc/DP-107__HI1__bb6171b4c6.png'),
    ('9962116b-eff9-4ddb-9703-81f706ba9524','tipologias/proprio-pvc/DP-107__HI1andUT1__dc6949d201.png'),
    ('725f6c3e-3e3e-450b-a302-c49e9674a29b','tipologias/proprio-pvc/DP-107__HI1andUT1__dc6949d201.png'),
    ('be06403f-bfe6-4187-8c05-b256ebee9486','tipologias/proprio-pvc/DP-107__HI1__bb6171b4c6.png'),
    ('ae6f6599-4d62-4c40-9227-d6d620581ff3','tipologias/proprio-pvc/DP-107__HI1andUT1__dc6949d201.png'),
    ('56c7e22c-a020-4937-8c0b-222222f44eaf','tipologias/proprio-pvc/DP-107__HI1andUT1__dc6949d201.png'),
    ('6685fc59-6c17-4849-898e-bf00056a6a27','tipologias/proprio-pvc/DP-106__HI1__763ac029df.png'),
    ('9c42687c-77d8-4e46-ad52-b3acb74b06d8','tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png'),
    ('10d042ae-dbc0-4c82-b35e-2e907be8ed8f','tipologias/proprio-pvc/DP-106__HI1__763ac029df.png'),
    ('1819c31a-995a-45fd-bed1-469f8ab31a65','tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png'),
    ('b2dd20d7-ae81-44fd-8c6c-a67250f56d98','tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png')
  ) v(id, ant) ON d.id = v.id::uuid AND d.caminho_no_storage = v.ant;
  IF v_n <> 130 THEN
    RAISE EXCEPTION 'guarda: esperava 130 desenhos com o caminho antigo, achei %. Nada foi alterado.', v_n;
  END IF;
END
$guarda$;

update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png' where id='59804d86-5089-4bd3-be82-8dfa5c739c1c' and caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png' where id='3707a8cc-5f83-4874-9194-e845ccd5ecf8' and caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png' where id='3da0d771-bf7f-4b13-9054-c56f5e5338fa' and caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png' where id='7593bbc3-efd9-4923-b357-00a2086eafb8' and caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/BL65-PCTS304__padrao__5d665a4c84.png' where id='ec15c258-4acb-4800-8260-9dc6aeec3c66' and caminho_no_storage='tipologias/proprio-aluminio/BL65-PCTS304__padrao__fed1903a8f.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png' where id='4eaf3ebc-4ab6-47af-b08d-0196f8808276' and caminho_no_storage='tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/BL65-PCTS304__padrao__5d665a4c84.png' where id='653a9bd4-9daa-423a-8558-2d9923ddb07a' and caminho_no_storage='tipologias/proprio-aluminio/BL65-PCTS304__padrao__fed1903a8f.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png' where id='ad1e53d4-a465-4d67-9cbe-97effbfb1dac' and caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-12__LT2__da492ce6e6.png' where id='217aaecb-9820-483a-9351-b1af0e9701ab' and caminho_no_storage='tipologias/proprio-pvc/DP-12__LT2__c7a7312577.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png' where id='6821ecb4-9d8e-495d-9871-41b1c60a573a' and caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png' where id='93b2a5be-d7bd-42aa-b8ed-ed54e15d252a' and caminho_no_storage='tipologias/proprio-aluminio/RO80-JCT202__padrao__4c58768547.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png' where id='eefb96e1-9cc0-4069-8655-db68aba5e4c5' and caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN2__f5a0757da2.png' where id='df6fb994-ce01-4832-8d82-3661337e7284' and caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN2__8463d60f75.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-017__LT2andN1__c992916da4.png' where id='ccf3406b-9065-42ce-bfb1-dd319a849afb' and caminho_no_storage='tipologias/proprio-pvc/DP-017__LT2andN1__8d69dea7ad.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-017__LT2andN2__6e27bd696b.png' where id='2e8efbb6-a1ca-4ffd-ad50-4d15986885ef' and caminho_no_storage='tipologias/proprio-pvc/DP-017__LT2andN2__2fe9b7de73.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png' where id='5a298406-98b4-4658-bf6f-11457849bb43' and caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png' where id='7b261234-29bb-458e-a141-647e89df6a3b' and caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png' where id='65441874-65f4-4870-bc39-77df12e29665' and caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-17__LT1__6e9f6249e4.png' where id='c8d1ddd2-83d0-4555-9573-e1d71085675a' and caminho_no_storage='tipologias/proprio-pvc/DP-17__LT1__eaf1cdbd47.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-17__LT2__2ad402eb9d.png' where id='ffce5e02-b5b8-4819-8bb6-2f61285fc4ef' and caminho_no_storage='tipologias/proprio-pvc/DP-17__LT2__57e69a87f3.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-17__LT1__6e9f6249e4.png' where id='20fa4aeb-9be1-4cef-b222-a597bb99a5c9' and caminho_no_storage='tipologias/proprio-pvc/DP-17__LT1__eaf1cdbd47.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-17__LT1__6e9f6249e4.png' where id='c699558e-1034-4612-9b0b-4b7d5f2cfbed' and caminho_no_storage='tipologias/proprio-pvc/DP-17__LT1__eaf1cdbd47.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png' where id='8e1b7cab-9416-4683-bb14-f9f203879e78' and caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN1__aebf2cf6e0.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN2__f5a0757da2.png' where id='02d24de3-e787-4b4d-a37c-3d36328a61ad' and caminho_no_storage='tipologias/proprio-pvc/DP-017__LT1andN2__8463d60f75.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-017__LT2andN1__c992916da4.png' where id='6fd93327-9427-4592-b17d-c84ba49cbf73' and caminho_no_storage='tipologias/proprio-pvc/DP-017__LT2andN1__8d69dea7ad.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-017__LT2andN2__6e27bd696b.png' where id='5d433344-fa33-4cef-8673-b9712edc458a' and caminho_no_storage='tipologias/proprio-pvc/DP-017__LT2andN2__2fe9b7de73.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-19__LT1andN1__cfe6169941.png' where id='9cf3cda2-fd6b-4e52-b982-2787905589d9' and caminho_no_storage='tipologias/proprio-pvc/DP-19__LT1andN1__89df79daf2.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-19__LT1andN2__55aa69a3bd.png' where id='6eb97f73-af06-4618-b3b5-6848ac2ea243' and caminho_no_storage='tipologias/proprio-pvc/DP-19__LT1andN2__ad3f3ce673.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-19__LT2andN1__f795595d04.png' where id='82bbc235-3049-48e7-9a91-84fafbfd714d' and caminho_no_storage='tipologias/proprio-pvc/DP-19__LT2andN1__eac8ad26c6.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-19__LT2andN2__a987c3faf5.png' where id='8fc1c693-156c-4334-a012-3b8c18f73a0e' and caminho_no_storage='tipologias/proprio-pvc/DP-19__LT2andN2__9af5f17e17.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-19__LT1andN1__cfe6169941.png' where id='73a71e51-72e4-4e1c-995d-1dd850915d55' and caminho_no_storage='tipologias/proprio-pvc/DP-19__LT1andN1__89df79daf2.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-19__LT1andN1__cfe6169941.png' where id='b15aaaec-684f-4633-bcea-381c97ddc2f9' and caminho_no_storage='tipologias/proprio-pvc/DP-19__LT1andN1__89df79daf2.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-28__padrao__6185674549.png' where id='c0892110-eef6-469e-9383-8259a7cd2bb8' and caminho_no_storage='tipologias/proprio-pvc/DP-28__padrao__462d0bc69a.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-28__padrao__6185674549.png' where id='07f3d0b4-7bb4-4664-be41-4bb6464d09b3' and caminho_no_storage='tipologias/proprio-pvc/DP-28__padrao__462d0bc69a.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-32__padrao__5786107c60.png' where id='334c453f-b27e-4dd6-8330-3a1ec4a60e93' and caminho_no_storage='tipologias/proprio-pvc/DP-32__padrao__1b7a020a2f.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-32__padrao__5786107c60.png' where id='228e9fe6-ff64-45bc-931c-647911f19414' and caminho_no_storage='tipologias/proprio-pvc/DP-32__padrao__1b7a020a2f.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-36__padrao__7e8fec4dbe.png' where id='aed88c97-ea4f-4600-a84e-4c174652d28c' and caminho_no_storage='tipologias/proprio-pvc/DP-36__padrao__60a9b1137c.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-36__padrao__7e8fec4dbe.png' where id='8774f4f7-f790-4bd4-87c6-7962c2e9c017' and caminho_no_storage='tipologias/proprio-pvc/DP-36__padrao__60a9b1137c.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png' where id='a1662d6f-6eda-4e89-9ca3-eb5f5745ff1e' and caminho_no_storage='tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png' where id='d24531d7-1c2a-445d-afc4-ae264c92cb3c' and caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT2__007bfa848a.png' where id='b10fa336-c70f-4863-84cb-ca8f86b40137' and caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT2__651e4ad2fe.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png' where id='14c68d27-3fe6-49e5-bd55-638bf0b6ed76' and caminho_no_storage='tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT2andLT2__ac54f665fc.png' where id='ed38c0f2-af7f-45f4-86a7-107bbf779b8b' and caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT2andLT2__ee07174a92.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png' where id='94313486-38f5-46ed-b4d0-a4ff0eaf0e11' and caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png' where id='765bb44d-66cc-4af2-9f90-e3a5aabe5872' and caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1__3bfccaae9d.png' where id='6618add0-2eb0-45ce-99af-34c292cfb41b' and caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1__8e047db84b.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__5b49ba3648.png' where id='fdb65faf-b50a-4fe0-9554-09f6df578f48' and caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__9b0b546e47.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__5b49ba3648.png' where id='da2c68e1-d3dd-494f-b073-234dc3a1ee46' and caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__9b0b546e47.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1andUT1andLT2__30c48da738.png' where id='3e7ea642-f4f3-46c8-9adb-1bde65c80fa7' and caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1andUT1andLT2__c64b98c705.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1__3bfccaae9d.png' where id='8228d0cd-a821-425e-aba3-5c5c6aaf49c3' and caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1__8e047db84b.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1andUT2andLT2__cae6ed831e.png' where id='973391d9-24d0-42e7-bfb6-69435f1eacb7' and caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1andUT2andLT2__c60b3ecd75.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__5b49ba3648.png' where id='1732b484-1ea0-481d-8611-ba5d2f94d274' and caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__9b0b546e47.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__5b49ba3648.png' where id='029a0a0d-a05f-4430-b7a7-2c0b7bed0a74' and caminho_no_storage='tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__9b0b546e47.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png' where id='49fa4737-b51d-4308-baa8-54c90f1beb51' and caminho_no_storage='tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png' where id='46b07770-0d3c-4174-bf51-72fd77c34ec0' and caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT2__007bfa848a.png' where id='0a54890f-e1b5-420f-8e58-9046ab773f79' and caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT2__651e4ad2fe.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png' where id='ca473977-9a5a-468f-8a1a-01a412e69ac4' and caminho_no_storage='tipologias/proprio-aluminio/RO60-PCT203__padrao__e323a85cfa.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT2andLT2__ac54f665fc.png' where id='ffb6a4bb-3586-444f-bae6-1352b8a01206' and caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT2andLT2__ee07174a92.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png' where id='055ac771-704c-4710-b9f3-d07ee1cbe404' and caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png' where id='5507388b-6624-4dd4-871c-7e2ad00b98f6' and caminho_no_storage='tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__c2cc858b91.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1__86992d4f87.png' where id='32eca035-d491-41ec-a7c6-5f80b38251de' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1__1f4e90c94b.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png' where id='121e581e-b61a-4f3b-9a07-37ee4d40280e' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT2__3e1d679c60.png' where id='1f8d2a61-6e45-48df-a1d1-3c27b25aef90' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT2__a5285d9ce6.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1__86992d4f87.png' where id='5ec36d91-378b-4c31-a41c-508906eaedd2' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1__1f4e90c94b.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT2andLT2__3757b41c5a.png' where id='73729d24-610a-4991-bdef-2f8435522f54' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT2andLT2__62252bb715.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png' where id='4de0526d-bf5f-485b-81fe-416433062ad8' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png' where id='23bb5a48-0b03-4ef7-ba8e-da3c7675e1fd' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1__9f125b22fe.png' where id='b19cf47b-e68c-44c2-8cee-e1fe38ba165d' and caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1__6e6f5d15b8.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__896ba35a81.png' where id='b62089a3-19c6-4137-be45-3da0edf6a0ad' and caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__c5ef6ea7af.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__896ba35a81.png' where id='5cc48a61-7b1b-4414-8430-acd6f91e9d1f' and caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__c5ef6ea7af.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1andUT1andLT2__148ace9fa8.png' where id='2f908fd2-d0d7-481a-9cc2-63724e0ff3b6' and caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1andUT1andLT2__1d0b329a7d.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1__9f125b22fe.png' where id='0e0744ac-2e4b-4c89-bb54-8e2448896aaf' and caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1__6e6f5d15b8.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1andUT2andLT2__db8a4dad40.png' where id='d29a1615-f220-4b93-bded-22993f6a8085' and caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1andUT2andLT2__bb54a40c97.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__896ba35a81.png' where id='76a4dbf9-1715-4144-a21b-c8c94cef8853' and caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__c5ef6ea7af.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__896ba35a81.png' where id='0d48bb8b-01e4-46f7-bddb-95d146c82cf4' and caminho_no_storage='tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__c5ef6ea7af.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1__86992d4f87.png' where id='5a18a342-c91d-4b16-81fd-a31794e8b7e2' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1__1f4e90c94b.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png' where id='84a528ae-30cb-49d3-a185-aa73bf771c70' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT2__3e1d679c60.png' where id='07f06e8f-9b4c-467e-ae2b-f78c1b142a90' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT2__a5285d9ce6.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1__86992d4f87.png' where id='0db14620-0199-4bfd-8ae8-13f0d24aa325' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1__1f4e90c94b.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT2andLT2__3757b41c5a.png' where id='8a1f344f-efd3-4475-a428-e75e7450f777' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT2andLT2__62252bb715.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png' where id='f8eaf084-4603-4437-bee0-ef1a849d5417' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png' where id='e2452642-636e-46d2-b97c-e1f4c1d73583' and caminho_no_storage='tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__eaf0a748ec.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/BL65-PCTS304__padrao__5d665a4c84.png' where id='49e4dd9a-9817-45a3-976b-f0858878c1d2' and caminho_no_storage='tipologias/proprio-aluminio/BL65-PCTS304__padrao__fed1903a8f.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__d77fa07816.png' where id='fed26508-b420-4e11-a6f4-5a5e3dbc353e' and caminho_no_storage='tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__12ea9bbd84.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-88__HI1andUT1andLT2__485a4bd36a.png' where id='900ffa4d-1f20-4374-96a4-cfb61f432123' and caminho_no_storage='tipologias/proprio-pvc/DP-88__HI1andUT1andLT2__4bb724ff88.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-aluminio/BL65-PCTS304__padrao__5d665a4c84.png' where id='10469df6-ff6c-41c0-92b8-918cf3383aba' and caminho_no_storage='tipologias/proprio-aluminio/BL65-PCTS304__padrao__fed1903a8f.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-88__HI1andUT2andLT2__011e516584.png' where id='49b1463f-1698-4761-8666-f498deba7505' and caminho_no_storage='tipologias/proprio-pvc/DP-88__HI1andUT2andLT2__2711d04dba.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__d77fa07816.png' where id='d4342ee4-96c7-4d09-8346-a7ee07a19708' and caminho_no_storage='tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__12ea9bbd84.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__d77fa07816.png' where id='44ddf186-b72f-4b02-b06e-8ba678536665' and caminho_no_storage='tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__12ea9bbd84.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1__ce72a71ef9.png' where id='c5d26498-db33-4153-ae51-65ed938e522d' and caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1__0b7c0f703f.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__3688089790.png' where id='3deaadf1-3222-4ce3-91f2-749359269e6d' and caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__1e131e2abe.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__3688089790.png' where id='44d6c1df-2bdf-4f79-b969-34a30ded6e4e' and caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__1e131e2abe.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1andUT1andLT2__0ed71f4982.png' where id='b94a4ab3-415a-42a7-9f96-f9fc63897992' and caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1andUT1andLT2__deae5928e8.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1__ce72a71ef9.png' where id='adfe47d8-76b6-4c44-9dbf-f39e335f18d2' and caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1__0b7c0f703f.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1andUT2andLT2__bb18b005bc.png' where id='2dd98a93-9ce3-48e8-8f18-5cc3fb5f11b0' and caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1andUT2andLT2__fbdecfaff2.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__3688089790.png' where id='9eb0813c-287f-4685-8eda-1ae2244e420f' and caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__1e131e2abe.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__3688089790.png' where id='2477b5a2-35e9-4c15-8e48-44d2b6acb092' and caminho_no_storage='tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__1e131e2abe.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1__efe2a19f42.png' where id='31960a28-a751-4692-86bb-8c8afe955e3a' and caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1__9a78d5a664.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png' where id='0891367a-8b33-44fd-88fc-580359c23063' and caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1__efe2a19f42.png' where id='d9b0e74c-8357-4e2c-9668-02975bfdb79e' and caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1__9a78d5a664.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png' where id='21019469-1bac-4ffb-adf7-5634bd89924c' and caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png' where id='c7ec43a7-c6fe-4a7a-9e12-1e6fe64e6c16' and caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1__47192f7467.png' where id='b39f44a2-9df0-4807-8014-55b093378322' and caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1__276984fb4e.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png' where id='27f659ee-f544-44d7-9762-fc473866b9d0' and caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png' where id='a2de310b-db4e-4fba-be3e-3dfbdee7200f' and caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1__47192f7467.png' where id='ab09216e-e468-4d76-b64a-6447a0609131' and caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1__276984fb4e.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png' where id='efb0cbbe-18f1-4fbb-9d3f-c51c24a21ae8' and caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png' where id='cdcfef10-7d76-4434-8a5a-75cf8fb76d59' and caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png' where id='fd32c22f-f1c6-428d-849c-38a51af0b7fc' and caminho_no_storage='tipologias/proprio-pvc/DP-100__HI1andUT1__38b44b79f2.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1__efe2a19f42.png' where id='05ef1079-4e21-47ea-b6b7-c990da80b2c1' and caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1__9a78d5a664.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png' where id='9f3dd5db-679d-4ac5-bc14-d84f0bdeb6da' and caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1__efe2a19f42.png' where id='d5af7779-2a57-4152-a375-87307c326328' and caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1__9a78d5a664.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png' where id='7daf78af-4241-4b35-a022-7ddd41d66751' and caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png' where id='6674562d-b55c-4b68-91dd-aac1d0969419' and caminho_no_storage='tipologias/proprio-pvc/DP-99__HI1andUT1__5b3ad34cdd.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1__ab5c54ed06.png' where id='f0cb3e59-0fb9-4402-bce4-b151d5b34245' and caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1__763ac029df.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png' where id='03a3c704-5d1c-4ecc-adec-81b7c7b3ff0b' and caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1__ab5c54ed06.png' where id='8ce7b96e-efaf-4cf8-b7d6-66e5cf17a541' and caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1__763ac029df.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png' where id='0193acac-e3a8-4c8d-9246-5cc86399a1eb' and caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png' where id='04eb3d44-c6ba-4c64-8686-82e9636d9833' and caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-107__HI1__580f714e0b.png' where id='a3fdafcd-ee6f-4993-9879-9d10c10a1f28' and caminho_no_storage='tipologias/proprio-pvc/DP-107__HI1__bb6171b4c6.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-107__HI1andUT1__ccc51c5218.png' where id='9962116b-eff9-4ddb-9703-81f706ba9524' and caminho_no_storage='tipologias/proprio-pvc/DP-107__HI1andUT1__dc6949d201.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-107__HI1andUT1__ccc51c5218.png' where id='725f6c3e-3e3e-450b-a302-c49e9674a29b' and caminho_no_storage='tipologias/proprio-pvc/DP-107__HI1andUT1__dc6949d201.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-107__HI1__580f714e0b.png' where id='be06403f-bfe6-4187-8c05-b256ebee9486' and caminho_no_storage='tipologias/proprio-pvc/DP-107__HI1__bb6171b4c6.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-107__HI1andUT1__ccc51c5218.png' where id='ae6f6599-4d62-4c40-9227-d6d620581ff3' and caminho_no_storage='tipologias/proprio-pvc/DP-107__HI1andUT1__dc6949d201.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-107__HI1andUT1__ccc51c5218.png' where id='56c7e22c-a020-4937-8c0b-222222f44eaf' and caminho_no_storage='tipologias/proprio-pvc/DP-107__HI1andUT1__dc6949d201.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1__ab5c54ed06.png' where id='6685fc59-6c17-4849-898e-bf00056a6a27' and caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1__763ac029df.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png' where id='9c42687c-77d8-4e46-ad52-b3acb74b06d8' and caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1__ab5c54ed06.png' where id='10d042ae-dbc0-4c82-b35e-2e907be8ed8f' and caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1__763ac029df.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png' where id='1819c31a-995a-45fd-bed1-469f8ab31a65' and caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png';
update public.orcamentista_tipologia_desenho set caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png' where id='b2dd20d7-ae81-44fd-8c6c-a67250f56d98' and caminho_no_storage='tipologias/proprio-pvc/DP-106__HI1andUT1__88c0ab4a44.png';
DO $verifica$
DECLARE
  v_n integer;
BEGIN
  SELECT count(*) INTO v_n FROM public.orcamentista_tipologia_desenho d
    JOIN (VALUES
    ('59804d86-5089-4bd3-be82-8dfa5c739c1c','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
    ('3707a8cc-5f83-4874-9194-e845ccd5ecf8','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
    ('3da0d771-bf7f-4b13-9054-c56f5e5338fa','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
    ('7593bbc3-efd9-4923-b357-00a2086eafb8','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
    ('ec15c258-4acb-4800-8260-9dc6aeec3c66','tipologias/proprio-aluminio/BL65-PCTS304__padrao__5d665a4c84.png'),
    ('4eaf3ebc-4ab6-47af-b08d-0196f8808276','tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png'),
    ('653a9bd4-9daa-423a-8558-2d9923ddb07a','tipologias/proprio-aluminio/BL65-PCTS304__padrao__5d665a4c84.png'),
    ('ad1e53d4-a465-4d67-9cbe-97effbfb1dac','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
    ('217aaecb-9820-483a-9351-b1af0e9701ab','tipologias/proprio-pvc/DP-12__LT2__da492ce6e6.png'),
    ('6821ecb4-9d8e-495d-9871-41b1c60a573a','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
    ('93b2a5be-d7bd-42aa-b8ed-ed54e15d252a','tipologias/proprio-aluminio/RO80-JCT202__padrao__48a9a23314.png'),
    ('eefb96e1-9cc0-4069-8655-db68aba5e4c5','tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png'),
    ('df6fb994-ce01-4832-8d82-3661337e7284','tipologias/proprio-pvc/DP-017__LT1andN2__f5a0757da2.png'),
    ('ccf3406b-9065-42ce-bfb1-dd319a849afb','tipologias/proprio-pvc/DP-017__LT2andN1__c992916da4.png'),
    ('2e8efbb6-a1ca-4ffd-ad50-4d15986885ef','tipologias/proprio-pvc/DP-017__LT2andN2__6e27bd696b.png'),
    ('5a298406-98b4-4658-bf6f-11457849bb43','tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png'),
    ('7b261234-29bb-458e-a141-647e89df6a3b','tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png'),
    ('65441874-65f4-4870-bc39-77df12e29665','tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png'),
    ('c8d1ddd2-83d0-4555-9573-e1d71085675a','tipologias/proprio-pvc/DP-17__LT1__6e9f6249e4.png'),
    ('ffce5e02-b5b8-4819-8bb6-2f61285fc4ef','tipologias/proprio-pvc/DP-17__LT2__2ad402eb9d.png'),
    ('20fa4aeb-9be1-4cef-b222-a597bb99a5c9','tipologias/proprio-pvc/DP-17__LT1__6e9f6249e4.png'),
    ('c699558e-1034-4612-9b0b-4b7d5f2cfbed','tipologias/proprio-pvc/DP-17__LT1__6e9f6249e4.png'),
    ('8e1b7cab-9416-4683-bb14-f9f203879e78','tipologias/proprio-pvc/DP-017__LT1andN1__4cf0523d47.png'),
    ('02d24de3-e787-4b4d-a37c-3d36328a61ad','tipologias/proprio-pvc/DP-017__LT1andN2__f5a0757da2.png'),
    ('6fd93327-9427-4592-b17d-c84ba49cbf73','tipologias/proprio-pvc/DP-017__LT2andN1__c992916da4.png'),
    ('5d433344-fa33-4cef-8673-b9712edc458a','tipologias/proprio-pvc/DP-017__LT2andN2__6e27bd696b.png'),
    ('9cf3cda2-fd6b-4e52-b982-2787905589d9','tipologias/proprio-pvc/DP-19__LT1andN1__cfe6169941.png'),
    ('6eb97f73-af06-4618-b3b5-6848ac2ea243','tipologias/proprio-pvc/DP-19__LT1andN2__55aa69a3bd.png'),
    ('82bbc235-3049-48e7-9a91-84fafbfd714d','tipologias/proprio-pvc/DP-19__LT2andN1__f795595d04.png'),
    ('8fc1c693-156c-4334-a012-3b8c18f73a0e','tipologias/proprio-pvc/DP-19__LT2andN2__a987c3faf5.png'),
    ('73a71e51-72e4-4e1c-995d-1dd850915d55','tipologias/proprio-pvc/DP-19__LT1andN1__cfe6169941.png'),
    ('b15aaaec-684f-4633-bcea-381c97ddc2f9','tipologias/proprio-pvc/DP-19__LT1andN1__cfe6169941.png'),
    ('c0892110-eef6-469e-9383-8259a7cd2bb8','tipologias/proprio-pvc/DP-28__padrao__6185674549.png'),
    ('07f3d0b4-7bb4-4664-be41-4bb6464d09b3','tipologias/proprio-pvc/DP-28__padrao__6185674549.png'),
    ('334c453f-b27e-4dd6-8330-3a1ec4a60e93','tipologias/proprio-pvc/DP-32__padrao__5786107c60.png'),
    ('228e9fe6-ff64-45bc-931c-647911f19414','tipologias/proprio-pvc/DP-32__padrao__5786107c60.png'),
    ('aed88c97-ea4f-4600-a84e-4c174652d28c','tipologias/proprio-pvc/DP-36__padrao__7e8fec4dbe.png'),
    ('8774f4f7-f790-4bd4-87c6-7962c2e9c017','tipologias/proprio-pvc/DP-36__padrao__7e8fec4dbe.png'),
    ('a1662d6f-6eda-4e89-9ca3-eb5f5745ff1e','tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png'),
    ('d24531d7-1c2a-445d-afc4-ae264c92cb3c','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png'),
    ('b10fa336-c70f-4863-84cb-ca8f86b40137','tipologias/proprio-pvc/DP-60__HI1andUT1andLT2__007bfa848a.png'),
    ('14c68d27-3fe6-49e5-bd55-638bf0b6ed76','tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png'),
    ('ed38c0f2-af7f-45f4-86a7-107bbf779b8b','tipologias/proprio-pvc/DP-60__HI1andUT2andLT2__ac54f665fc.png'),
    ('94313486-38f5-46ed-b4d0-a4ff0eaf0e11','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png'),
    ('765bb44d-66cc-4af2-9f90-e3a5aabe5872','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png'),
    ('6618add0-2eb0-45ce-99af-34c292cfb41b','tipologias/proprio-pvc/DP-61__HI1__3bfccaae9d.png'),
    ('fdb65faf-b50a-4fe0-9554-09f6df578f48','tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__5b49ba3648.png'),
    ('da2c68e1-d3dd-494f-b073-234dc3a1ee46','tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__5b49ba3648.png'),
    ('3e7ea642-f4f3-46c8-9adb-1bde65c80fa7','tipologias/proprio-pvc/DP-61__HI1andUT1andLT2__30c48da738.png'),
    ('8228d0cd-a821-425e-aba3-5c5c6aaf49c3','tipologias/proprio-pvc/DP-61__HI1__3bfccaae9d.png'),
    ('973391d9-24d0-42e7-bfb6-69435f1eacb7','tipologias/proprio-pvc/DP-61__HI1andUT2andLT2__cae6ed831e.png'),
    ('1732b484-1ea0-481d-8611-ba5d2f94d274','tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__5b49ba3648.png'),
    ('029a0a0d-a05f-4430-b7a7-2c0b7bed0a74','tipologias/proprio-pvc/DP-61__HI1andUT1andHT1__5b49ba3648.png'),
    ('49fa4737-b51d-4308-baa8-54c90f1beb51','tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png'),
    ('46b07770-0d3c-4174-bf51-72fd77c34ec0','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png'),
    ('0a54890f-e1b5-420f-8e58-9046ab773f79','tipologias/proprio-pvc/DP-60__HI1andUT1andLT2__007bfa848a.png'),
    ('ca473977-9a5a-468f-8a1a-01a412e69ac4','tipologias/proprio-aluminio/RO60-PCT203__padrao__8dc4cc761c.png'),
    ('ffb6a4bb-3586-444f-bae6-1352b8a01206','tipologias/proprio-pvc/DP-60__HI1andUT2andLT2__ac54f665fc.png'),
    ('055ac771-704c-4710-b9f3-d07ee1cbe404','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png'),
    ('5507388b-6624-4dd4-871c-7e2ad00b98f6','tipologias/proprio-pvc/DP-60__HI1andUT1andLT1__e8dc4b2c46.png'),
    ('32eca035-d491-41ec-a7c6-5f80b38251de','tipologias/proprio-pvc/DP-69__HI1__86992d4f87.png'),
    ('121e581e-b61a-4f3b-9a07-37ee4d40280e','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png'),
    ('1f8d2a61-6e45-48df-a1d1-3c27b25aef90','tipologias/proprio-pvc/DP-69__HI1andUT1andLT2__3e1d679c60.png'),
    ('5ec36d91-378b-4c31-a41c-508906eaedd2','tipologias/proprio-pvc/DP-69__HI1__86992d4f87.png'),
    ('73729d24-610a-4991-bdef-2f8435522f54','tipologias/proprio-pvc/DP-69__HI1andUT2andLT2__3757b41c5a.png'),
    ('4de0526d-bf5f-485b-81fe-416433062ad8','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png'),
    ('23bb5a48-0b03-4ef7-ba8e-da3c7675e1fd','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png'),
    ('b19cf47b-e68c-44c2-8cee-e1fe38ba165d','tipologias/proprio-pvc/DP-70__HI1__9f125b22fe.png'),
    ('b62089a3-19c6-4137-be45-3da0edf6a0ad','tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__896ba35a81.png'),
    ('5cc48a61-7b1b-4414-8430-acd6f91e9d1f','tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__896ba35a81.png'),
    ('2f908fd2-d0d7-481a-9cc2-63724e0ff3b6','tipologias/proprio-pvc/DP-70__HI1andUT1andLT2__148ace9fa8.png'),
    ('0e0744ac-2e4b-4c89-bb54-8e2448896aaf','tipologias/proprio-pvc/DP-70__HI1__9f125b22fe.png'),
    ('d29a1615-f220-4b93-bded-22993f6a8085','tipologias/proprio-pvc/DP-70__HI1andUT2andLT2__db8a4dad40.png'),
    ('76a4dbf9-1715-4144-a21b-c8c94cef8853','tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__896ba35a81.png'),
    ('0d48bb8b-01e4-46f7-bddb-95d146c82cf4','tipologias/proprio-pvc/DP-70__HI1andUT1andHT1__896ba35a81.png'),
    ('5a18a342-c91d-4b16-81fd-a31794e8b7e2','tipologias/proprio-pvc/DP-69__HI1__86992d4f87.png'),
    ('84a528ae-30cb-49d3-a185-aa73bf771c70','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png'),
    ('07f06e8f-9b4c-467e-ae2b-f78c1b142a90','tipologias/proprio-pvc/DP-69__HI1andUT1andLT2__3e1d679c60.png'),
    ('0db14620-0199-4bfd-8ae8-13f0d24aa325','tipologias/proprio-pvc/DP-69__HI1__86992d4f87.png'),
    ('8a1f344f-efd3-4475-a428-e75e7450f777','tipologias/proprio-pvc/DP-69__HI1andUT2andLT2__3757b41c5a.png'),
    ('f8eaf084-4603-4437-bee0-ef1a849d5417','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png'),
    ('e2452642-636e-46d2-b97c-e1f4c1d73583','tipologias/proprio-pvc/DP-69__HI1andUT1andLT1__ea94be1251.png'),
    ('49e4dd9a-9817-45a3-976b-f0858878c1d2','tipologias/proprio-aluminio/BL65-PCTS304__padrao__5d665a4c84.png'),
    ('fed26508-b420-4e11-a6f4-5a5e3dbc353e','tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__d77fa07816.png'),
    ('900ffa4d-1f20-4374-96a4-cfb61f432123','tipologias/proprio-pvc/DP-88__HI1andUT1andLT2__485a4bd36a.png'),
    ('10469df6-ff6c-41c0-92b8-918cf3383aba','tipologias/proprio-aluminio/BL65-PCTS304__padrao__5d665a4c84.png'),
    ('49b1463f-1698-4761-8666-f498deba7505','tipologias/proprio-pvc/DP-88__HI1andUT2andLT2__011e516584.png'),
    ('d4342ee4-96c7-4d09-8346-a7ee07a19708','tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__d77fa07816.png'),
    ('44ddf186-b72f-4b02-b06e-8ba678536665','tipologias/proprio-pvc/DP-88__HI1andUT1andLT1__d77fa07816.png'),
    ('c5d26498-db33-4153-ae51-65ed938e522d','tipologias/proprio-pvc/DP-89__HI1__ce72a71ef9.png'),
    ('3deaadf1-3222-4ce3-91f2-749359269e6d','tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__3688089790.png'),
    ('44d6c1df-2bdf-4f79-b969-34a30ded6e4e','tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__3688089790.png'),
    ('b94a4ab3-415a-42a7-9f96-f9fc63897992','tipologias/proprio-pvc/DP-89__HI1andUT1andLT2__0ed71f4982.png'),
    ('adfe47d8-76b6-4c44-9dbf-f39e335f18d2','tipologias/proprio-pvc/DP-89__HI1__ce72a71ef9.png'),
    ('2dd98a93-9ce3-48e8-8f18-5cc3fb5f11b0','tipologias/proprio-pvc/DP-89__HI1andUT2andLT2__bb18b005bc.png'),
    ('9eb0813c-287f-4685-8eda-1ae2244e420f','tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__3688089790.png'),
    ('2477b5a2-35e9-4c15-8e48-44d2b6acb092','tipologias/proprio-pvc/DP-89__HI1andUT1andHT1__3688089790.png'),
    ('31960a28-a751-4692-86bb-8c8afe955e3a','tipologias/proprio-pvc/DP-99__HI1__efe2a19f42.png'),
    ('0891367a-8b33-44fd-88fc-580359c23063','tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png'),
    ('d9b0e74c-8357-4e2c-9668-02975bfdb79e','tipologias/proprio-pvc/DP-99__HI1__efe2a19f42.png'),
    ('21019469-1bac-4ffb-adf7-5634bd89924c','tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png'),
    ('c7ec43a7-c6fe-4a7a-9e12-1e6fe64e6c16','tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png'),
    ('b39f44a2-9df0-4807-8014-55b093378322','tipologias/proprio-pvc/DP-100__HI1__47192f7467.png'),
    ('27f659ee-f544-44d7-9762-fc473866b9d0','tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png'),
    ('a2de310b-db4e-4fba-be3e-3dfbdee7200f','tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png'),
    ('ab09216e-e468-4d76-b64a-6447a0609131','tipologias/proprio-pvc/DP-100__HI1__47192f7467.png'),
    ('efb0cbbe-18f1-4fbb-9d3f-c51c24a21ae8','tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png'),
    ('cdcfef10-7d76-4434-8a5a-75cf8fb76d59','tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png'),
    ('fd32c22f-f1c6-428d-849c-38a51af0b7fc','tipologias/proprio-pvc/DP-100__HI1andUT1__7f761bc912.png'),
    ('05ef1079-4e21-47ea-b6b7-c990da80b2c1','tipologias/proprio-pvc/DP-99__HI1__efe2a19f42.png'),
    ('9f3dd5db-679d-4ac5-bc14-d84f0bdeb6da','tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png'),
    ('d5af7779-2a57-4152-a375-87307c326328','tipologias/proprio-pvc/DP-99__HI1__efe2a19f42.png'),
    ('7daf78af-4241-4b35-a022-7ddd41d66751','tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png'),
    ('6674562d-b55c-4b68-91dd-aac1d0969419','tipologias/proprio-pvc/DP-99__HI1andUT1__b78a4c5342.png'),
    ('f0cb3e59-0fb9-4402-bce4-b151d5b34245','tipologias/proprio-pvc/DP-106__HI1__ab5c54ed06.png'),
    ('03a3c704-5d1c-4ecc-adec-81b7c7b3ff0b','tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png'),
    ('8ce7b96e-efaf-4cf8-b7d6-66e5cf17a541','tipologias/proprio-pvc/DP-106__HI1__ab5c54ed06.png'),
    ('0193acac-e3a8-4c8d-9246-5cc86399a1eb','tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png'),
    ('04eb3d44-c6ba-4c64-8686-82e9636d9833','tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png'),
    ('a3fdafcd-ee6f-4993-9879-9d10c10a1f28','tipologias/proprio-pvc/DP-107__HI1__580f714e0b.png'),
    ('9962116b-eff9-4ddb-9703-81f706ba9524','tipologias/proprio-pvc/DP-107__HI1andUT1__ccc51c5218.png'),
    ('725f6c3e-3e3e-450b-a302-c49e9674a29b','tipologias/proprio-pvc/DP-107__HI1andUT1__ccc51c5218.png'),
    ('be06403f-bfe6-4187-8c05-b256ebee9486','tipologias/proprio-pvc/DP-107__HI1__580f714e0b.png'),
    ('ae6f6599-4d62-4c40-9227-d6d620581ff3','tipologias/proprio-pvc/DP-107__HI1andUT1__ccc51c5218.png'),
    ('56c7e22c-a020-4937-8c0b-222222f44eaf','tipologias/proprio-pvc/DP-107__HI1andUT1__ccc51c5218.png'),
    ('6685fc59-6c17-4849-898e-bf00056a6a27','tipologias/proprio-pvc/DP-106__HI1__ab5c54ed06.png'),
    ('9c42687c-77d8-4e46-ad52-b3acb74b06d8','tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png'),
    ('10d042ae-dbc0-4c82-b35e-2e907be8ed8f','tipologias/proprio-pvc/DP-106__HI1__ab5c54ed06.png'),
    ('1819c31a-995a-45fd-bed1-469f8ab31a65','tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png'),
    ('b2dd20d7-ae81-44fd-8c6c-a67250f56d98','tipologias/proprio-pvc/DP-106__HI1andUT1__ba898d51e8.png')
  ) v(id, novo) ON d.id = v.id::uuid AND d.caminho_no_storage = v.novo;
  IF v_n <> 130 THEN
    RAISE EXCEPTION 'verifica: esperava 130 desenhos com o caminho novo, achei %', v_n;
  END IF;
END
$verifica$;


commit;
