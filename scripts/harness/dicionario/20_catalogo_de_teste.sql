create table public.orcamentista_tabela (id uuid primary key, categoria_chave text, vigente boolean);
create table public.orcamentista_tabela_item (id uuid primary key default gen_random_uuid(), tabela_id uuid, codigo_wvetro text, segmento text, cor text, descricao text);
create table public.orcamentista_motor (id uuid primary key, arquivado_em timestamptz);
create table public.orcamentista_motor_tipologia_detalhe (id uuid primary key default gen_random_uuid(), motor_id uuid, tipologia text, descricao text);
create table public.orcamentista_fornecedor_cor (id uuid primary key default gen_random_uuid(), grupo text, codigo text, nome text);
insert into public.orcamentista_tabela values ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VIDRO',true), ('4cf12fb8-24dc-4277-87e6-f6f9739b8cfe','VIDRO',true);
insert into public.orcamentista_tabela_item (tabela_id, codigo_wvetro, segmento, cor, descricao) values
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VFIN06','Float','INCOLOR','VIDRO FLOAT (COMUM) INCOLOR 06MM'),
 ('4cf12fb8-24dc-4277-87e6-f6f9739b8cfe','VFIN06','Float','INCOLOR','VIDRO COMUM INCOLOR 06MM'),
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VFIN04','Float','INCOLOR','VIDRO FLOAT (COMUM) INCOLOR 04MM'),
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VTIN06','Temperado','INCOLOR','VIDRO TEMPERADO INCOLOR 06MM'),
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VTIN08','Temperado','INCOLOR','VIDRO TEMPERADO INCOLOR 08MM'),
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VTIN10','Temperado','INCOLOR','VIDRO TEMPERADO INCOLOR 10MM'),
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VFVD06','Float','VERDE','VIDRO FLOAT (COMUM) VERDE 06MM'),
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VTVD06','Temperado','VERDE','VIDRO TEMPERADO VERDE 06MM'),
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VBO04','Mini boreal','INCOLOR','VIDRO MINI BOREAL 04MM'),
 ('4cf12fb8-24dc-4277-87e6-f6f9739b8cfe','VBO3,4','Mini boreal','INCOLOR','VIDRO MINI BOREAL 3,4MM'),
 ('4cf12fb8-24dc-4277-87e6-f6f9739b8cfe','VBO7,5','Mini boreal','INCOLOR','VIDRO COMUM MINI BOREAL 7,5MM'),
 ('4cf12fb8-24dc-4277-87e6-f6f9739b8cfe','VTBO7,5','Temperado','INCOLOR','VIDRO TEMPERADO MINI BOREAL 7,5MM'),
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VLIN4+4','Laminado','INCOLOR','VIDRO LAMINADO INCOLOR 4+4MM (8MM)'),
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VLFM4+4','Laminado','FUME','VIDRO LAMINADO FUME 4+4MM (8MM)'),
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VAR06','Aramado','INCOLOR','VIDRO ARAMADO 06MM'),
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','DUP-ARG','Duplagem (adicional por m2)',null,'DUPLAGEM - ADICIONAL GAS ARGONIO'),
 ('fa30c36d-30f3-4235-91d3-28f33f85eb53','VTSGN1406','Temperado','NEUTRO SG 14','VIDRO TEMPERADO SG NEUTRAL 14 06MM');
insert into public.orcamentista_motor values ('259035a9-2448-4b2a-81fa-5626e5fa985b', null), ('28692226-76d1-4034-8190-0ba3b1b8fa2d', now());
insert into public.orcamentista_motor_tipologia_detalhe (motor_id, tipologia, descricao) values
 ('259035a9-2448-4b2a-81fa-5626e5fa985b','DP-02','JANELA DE CORRER 02 FOLHAS MOVEIS | EUROPA 42'),
 ('259035a9-2448-4b2a-81fa-5626e5fa985b','DP-100','PORTA DE CORRER 06 FOLHAS MOVEIS | EUROPA 42'),
 ('28692226-76d1-4034-8190-0ba3b1b8fa2d','DP-999','ARQUIVADO');
insert into public.orcamentista_fornecedor_cor (grupo, codigo, nome) values ('PERFIS DE PVC','1','BRANCO'),('PERFIS DE PVC','36','PRETO LISO'),('ACESSORIOS','1','BRANCO'),('ACESSORIOS','9','PRETO');
