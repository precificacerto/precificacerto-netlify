create schema if not exists storage;
create table storage.objects (id uuid default gen_random_uuid() primary key, bucket_id text, name text);
create table public.users (id uuid default gen_random_uuid() primary key, is_super_admin boolean, created_at timestamptz default now());
insert into public.users (is_super_admin) values (true);
create table public.superadmin_alteracao_log (id uuid default gen_random_uuid() primary key, tenant_id uuid, tabela text not null, chave text not null, antes jsonb, depois jsonb, por uuid, em timestamptz not null default now());
create table public.orcamentista_tipologia_desenho (id uuid default gen_random_uuid() primary key, fonte text, grupo text, codigo text, codigo_dp text, descricao text, liberado_para_venda boolean, condicao text, caminho_no_storage text);
insert into public.orcamentista_tipologia_desenho (fonte,grupo,codigo,descricao,liberado_para_venda,caminho_no_storage) values
 ('principal','Porta interna','PI-GIRO','g',true,'tipologias/proprio-porta-interna/3d3af412c8.png'),
 ('principal','Porta interna','PI-CORRER','c',true,'tipologias/proprio-porta-interna/b72374788a.png'),
 ('principal','Porta interna','PI-ALCAPAO-70','a',true,'tipologias/proprio-porta-interna/e4421ce167.png'),
 ('principal','Porta interna','PI-PORTINHOLA-1F','p1',true,'tipologias/proprio-porta-interna/17127a0168.png'),
 ('principal','Porta interna','PI-PORTINHOLA-2F','p2',true,'tipologias/proprio-porta-interna/fecc8aead9.png');
insert into storage.objects (bucket_id,name) select 'atendimentos-ia','tipologias/proprio-porta-interna/'||n||'.png' from unnest(array['PI-GIRO-BRANCO','PI-GIRO-PRETO','PI-CORRER-BRANCO','PI-CORRER-PRETO']) n;
