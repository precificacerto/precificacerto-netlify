create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table public.tenants (id uuid primary key default gen_random_uuid(), name text);
create table public.users (id uuid primary key, tenant_id uuid references public.tenants(id), role text);
create function public.is_super_admin() returns boolean language sql stable security definer set search_path to 'public' as $$ select exists (select 1 from public.users where id = auth.uid() and role = 'super_admin') $$;
create function public.is_tenant_admin() returns boolean language sql stable security definer set search_path to 'public' as $$ select exists (select 1 from public.users where id = auth.uid() and role = 'admin') $$;
create function public.get_auth_tenant_id() returns uuid language sql stable security definer set search_path to 'public' as $$ select tenant_id from public.users where id = auth.uid() $$;
create schema supabase_migrations; create table supabase_migrations.schema_migrations (version text primary key, statements text[], name text, created_by text, idempotency_key text, rollback text[]);
grant usage on schema public, auth to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant execute on functions to authenticated, service_role;
insert into public.tenants (id, name) values ('11111111-1111-1111-1111-111111111111','A'), ('22222222-2222-2222-2222-222222222222','B');
insert into public.users values ('aaaaaaaa-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','admin'),
 ('aaaaaaaa-0000-0000-0000-000000000002','11111111-1111-1111-1111-111111111111','user'),
 ('bbbbbbbb-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222','admin'),
 ('cccccccc-0000-0000-0000-000000000001', null, 'super_admin');
