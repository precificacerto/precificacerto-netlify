-- A BASE do harness da 20261231000300 (o rascunho da NF-e de saida e a numeracao). NAO TOCA PRODUCAO.
-- Reusa a base do harness da 20261230000100 (../sped-apuracao/00_base.sql: os papeis do Supabase, as funcoes de RLS com o corpo de producao,
-- o privilegio padrao de producao, as duas empresas A e B e um usuario de cada). O run.sh aplica a pilha da main ate a 20261231000200 (o
-- estoque inteiro, para o caso "nenhuma escrita no estoque") e esta migracao por cima, DUAS vezes.
-- Acrescenta a fiscal_notas_saida na forma que esta migracao le (a 20261208000100 inteira pede tabelas que esta base nao tem): id,
-- tenant_id e o UNIQUE (id, tenant_id) medido no arquivo daquela migracao (fns_id_tenant_key).
\ir ../sped-apuracao/00_base.sql
CREATE TABLE public.fiscal_notas_saida (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  situacao text NOT NULL DEFAULT 'RASCUNHO',
  CONSTRAINT fns_id_tenant_key UNIQUE (id, tenant_id));
-- duas vendas ficticias, uma de cada empresa
INSERT INTO public.sales (id, tenant_id, status, is_active, sale_type) VALUES
  ('f0000000-0000-0000-0000-00000000000a', '20e08592-f957-4e72-b7eb-251387e34eb9', 'COMPLETED', true, 'FROM_BUDGET'),
  ('f0000000-0000-0000-0000-00000000000b', '14363adf-857e-48fe-9b18-1bceb7856ee9', 'COMPLETED', true, 'FROM_BUDGET');
