-- O catálogo de famílias e o log como em produção (medido em 04/12/2026, só leitura).
CREATE TABLE public.orcamentista_familia_catalogo (
  chave text PRIMARY KEY CHECK (chave ~ '^[A-Z][A-Z0-9_]{0,39}$'),
  rotulo text NOT NULL CHECK (rotulo = btrim(rotulo) AND length(rotulo) BETWEEN 1 AND 60),
  ordem int NOT NULL CHECK (ordem >= 1),
  sigla text CHECK (sigla ~ '^[A-Z]{3}$')
);
CREATE TABLE public.superadmin_alteracao_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid, tabela text NOT NULL, chave text NOT NULL,
  antes jsonb, depois jsonb, por uuid, em timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.orcamentista_familia_catalogo VALUES
 ('PVC','De Paula - PVC Wolf',1,'PVC'), ('ALUMINIO','De Paula - Alumínio VEZA',2,'ALU'),
 ('PORTA_INTERNA_MJ','De Paula - Porta Interna MJ',3,'PMJ'), ('PORTA_INTERNA_NV','De Paula - Porta Interna NV',4,'PNV');
