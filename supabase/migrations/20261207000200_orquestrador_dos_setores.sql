-- ORQUESTRADOR DOS AGENTES POR SETOR (dono do produto, 06/12/2026; especificação em docs/prd/ORQUESTRADOR-AGENTES-POR-SETOR.md, seção 10).
-- Só CRIA tabelas novas e semeia o catálogo da plataforma. Nenhuma tabela existente é alterada; nenhum dado de conta é gravado; nada é apagado.
--
-- O QUE FAZ
--   1. orquestrador_setor           — catálogo da plataforma: COMERCIAL, PRODUCAO, FISCAL, FINANCEIRO. Só o COMERCIAL nasce implantado
--                                     (é o orçamentista que já roda); os outros ficam implantado = false até ter agente.
--   2. orquestrador_setor_padrao    — o padrão do super admin por setor: atribuições, gatilhos, pode, não pode, prompt. Semeado com o que
--                                     estava escrito na tela de demonstração (SETORES_DOS_AGENTES) mais os gatilhos medidos nas conversas reais.
--   3. orquestrador_setor_empresa   — a cópia da empresa ("o DNA da empresa"). Sem linha = usa o padrão e o setor está desligado.
--                                     Campo NULL = usa o do padrão (ausente, não vazio). Traz o RESPONSÁVEL do setor e o substituto.
--   4. orquestrador_atribuicao      — pessoa × setor × nível (CONSULTAR, PREPARAR, EXECUTAR). O COMERCIAL não entra aqui: continua lendo
--                                     orcamentista_remetente_autorizado, sem mudança.
--   5. orquestrador_roteamento      — a decisão de cada mensagem, SEM o texto: setor, regra que decidiu, confiança, modo (SOMBRA | ATIVO).
--   6. orquestrador_passagem        — cada vez que o agente chamou uma pessoa: setor, assunto, motivo, para quem foi, quando, quando resolveu.
--
-- ACESSO: RLS ligada e nenhuma política; REVOKE ALL de anon e authenticated. Só as rotas, com service_role, leem e gravam — o mesmo
-- desenho das tabelas orcamentista_*.
-- AUTORES (atualizado_por, criado_por) SEM FK de propósito: o autor é fato histórico e precisa sobreviver à exclusão do usuário.
--
-- ORDEM: aplicar e VERIFICAR antes do merge de qualquer código que leia estas tabelas. O código do orquestrador vem em PR separado.
-- Pressupõe: employees UNIQUE (id, tenant_id) e orcamentista_remetente_autorizado UNIQUE (id, tenant_id) — conferidos em produção em 06/12/2026.
BEGIN;

DO $guarda$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.employees'::regclass AND contype = 'u'
                   AND pg_get_constraintdef(oid) = 'UNIQUE (id, tenant_id)') THEN
    RAISE EXCEPTION 'dependencia ausente: employees sem UNIQUE (id, tenant_id). Nada foi criado.';
  END IF;
  IF to_regclass('public.orcamentista_remetente_autorizado') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.orcamentista_remetente_autorizado'::regclass AND contype = 'u'
                      AND pg_get_constraintdef(oid) = 'UNIQUE (id, tenant_id)') THEN
    RAISE EXCEPTION 'dependencia ausente: orcamentista_remetente_autorizado sem UNIQUE (id, tenant_id). Nada foi criado.';
  END IF;
  IF to_regclass('public.orcamentista_mensagem') IS NULL THEN
    RAISE EXCEPTION 'dependencia ausente: orcamentista_mensagem. Nada foi criado.';
  END IF;
  -- Rodar de novo é permitido (IF NOT EXISTS); uma tabela de mesmo nome com OUTRO desenho, não.
  IF to_regclass('public.orquestrador_setor') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orquestrador_setor' AND column_name = 'implantado') THEN
    RAISE EXCEPTION 'orquestrador_setor ja existe e nao e desta migracao. Nada foi criado.';
  END IF;
END
$guarda$;

-- 1. catálogo da plataforma ------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orquestrador_setor (
  chave       text PRIMARY KEY,
  nome        text NOT NULL,
  ordem       integer NOT NULL UNIQUE,
  implantado  boolean NOT NULL DEFAULT false,
  CONSTRAINT orquestrador_setor_chave_valida CHECK (chave IN ('COMERCIAL', 'PRODUCAO', 'FISCAL', 'FINANCEIRO'))
);
COMMENT ON TABLE public.orquestrador_setor IS
  'Setores do orquestrador (catalogo da plataforma, sem tenant). implantado = o setor tem agente que responde; false = o orquestrador recusa com o motivo e chama o responsavel. So pela rota, com service_role.';

INSERT INTO public.orquestrador_setor (chave, nome, ordem, implantado) VALUES
  ('COMERCIAL',  'Comercial — Levantamento e Precificação', 1, true),
  ('PRODUCAO',   'Suprimentos e Produção',                  2, false),
  ('FISCAL',     'Fiscal — Notas e obrigações',             3, false),
  ('FINANCEIRO', 'Financeiro',                              4, false)
ON CONFLICT (chave) DO NOTHING;

-- 2. padrão do super admin -------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orquestrador_setor_padrao (
  setor          text PRIMARY KEY REFERENCES public.orquestrador_setor(chave) ON DELETE RESTRICT,
  atribuicoes    text[] NOT NULL,
  gatilhos       text[] NOT NULL,
  pode           text[] NOT NULL,
  nao_pode       text[] NOT NULL,
  prompt         text NOT NULL,
  versao         integer NOT NULL DEFAULT 1,
  atualizado_por uuid NULL,
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orquestrador_setor_padrao_versao_positiva CHECK (versao > 0)
);
COMMENT ON TABLE public.orquestrador_setor_padrao IS
  'O padrao do super admin por setor: a fonte de "Copiar do super admin". A empresa trabalha em orquestrador_setor_empresa. So pela rota, com service_role.';

INSERT INTO public.orquestrador_setor_padrao (setor, atribuicoes, gatilhos, pode, nao_pode, prompt) VALUES
('COMERCIAL',
 ARRAY['Recebe o pedido do vendedor e monta o levantamento', 'Precifica e envia o orçamento para Orçamentos',
       'Acréscimo depois da venda efetivada: precifica com o congelado da efetivação'],
 ARRAY['levantamento', 'orçamento', 'acréscimo', 'atualizar', 'recalcular', 'cópia', 'mesmos dados', 'quero orçamento', 'complemento'],
 ARRAY['Conversar com o vendedor, identificar o cliente e o levantamento', 'Classificar cada item: família, linha, formato, folhas e variações',
       'Perguntar o que falta, tudo de uma vez, curto e objetivo', 'Gerar o levantamento e, depois do "sim", o orçamento'],
 ARRAY['Calcular peça ou consultar preço na conversa', 'Listar os itens do levantamento no WhatsApp', 'Gerar levantamento com dúvida aberta',
       'Inventar tipologia, vidro, opção, preço ou quantidade', 'Abrir levantamento novo quando a mensagem cita um que já existe'],
 'Você é o agente comercial da empresa. Atende o vendedor pelo WhatsApp, identifica o cliente e o levantamento e classifica cada item pelo catálogo da empresa. Pergunte o que falta, tudo de uma vez, em perguntas curtas (sim/não ou escolha). Nunca liste os itens na conversa: o levantamento vai no arquivo. Nunca invente nem suponha: o que falta é falta nomeada. Toda resposta começa dizendo de qual levantamento se trata.'),
('PRODUCAO',
 ARRAY['Recebe a medição final e altera as medidas de fabricação (o valor de venda não muda)', 'Pergunta se o material fora da proposta é acréscimo',
       'Diz o que precisa comprar e o que já tem em estoque'],
 ARRAY['medição final', 'medição de produção', 'medição de fabricação', 'o que comprar', 'tem em estoque', 'relatório de corte', 'prazo de fabricação'],
 ARRAY['Receber a medição final e alterar as medidas de fabricação', 'Dizer o que precisa comprar e o que já tem em estoque',
       'Perguntar se o material fora da proposta é acréscimo'],
 ARRAY['Mudar o valor de venda', 'Baixar estoque sem a conclusão da produção', 'Trocar peça, cor ou quantidade do orçamento aprovado'],
 'Você é o agente de suprimentos e produção. Recebe a medição final, ajusta as medidas de fabricação sem mexer no valor de venda e responde o que comprar e o que já há em estoque. Material fora da proposta: pergunte se é acréscimo antes de qualquer coisa.'),
('FISCAL',
 ARRAY['Monta a NF-e completa a partir do pedido', 'Falta dado: pergunta, nunca inventa nem supõe',
       'Mostra o resumo final com as alterações manuais em destaque', 'Só transmite depois do "confirmo" de quem pode emitir',
       'Recebe as notas de compra (XML) e prepara a curadoria; lembra o SPED do mês'],
 ARRAY['emitir nota', 'nota do pedido', 'carta de correção', 'cancelar nota', 'nota de compra', 'SPED', 'DANFE', 'XML da compra'],
 ARRAY['Montar a NF-e completa a partir do pedido', 'Mostrar o resumo final com as alterações manuais em destaque',
       'Preparar a curadoria das notas de compra (XML)', 'Lembrar o SPED do mês'],
 ARRAY['Emitir sem a confirmação manual de quem pode emitir', 'Decidir tributação: aplica as regras e os cadastros',
       'Gerar duas notas de um pedido', 'Usar o certificado ou os dados de outra empresa'],
 'Você é o agente fiscal. Monta a nota a partir do pedido com os cadastros e as regras tributárias da empresa. Falta dado: pergunte, nunca invente. Mostre o resumo final e só transmita depois do "confirmo" de quem pode emitir.'),
('FINANCEIRO',
 ARRAY['Consulta fluxo de caixa, a receber, impostos e comissões para quem tem permissão'],
 ARRAY['fluxo de caixa', 'impostos do mês', 'comissão', 'a receber', 'parcela', 'vencido'],
 ARRAY['Consultar fluxo de caixa, impostos e comissões para quem tem permissão'],
 ARRAY['Lançar, pagar ou mover dinheiro', 'Mostrar dado financeiro a quem não tem permissão em Financeiro'],
 'Você é o agente financeiro. Responde consultas de fluxo de caixa, impostos e comissões, só para quem tem permissão, sem lançar nem mover nada.')
ON CONFLICT (setor) DO NOTHING;

-- 3. a cópia da empresa ----------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orquestrador_setor_empresa (
  tenant_id               uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  setor                   text NOT NULL REFERENCES public.orquestrador_setor(chave) ON DELETE RESTRICT,
  habilitado              boolean NOT NULL DEFAULT false,
  atribuicoes             text[] NULL,
  gatilhos                text[] NULL,
  pode                    text[] NULL,
  nao_pode                text[] NULL,
  prompt                  text NULL,
  responsavel_employee_id uuid NULL,
  substituto_employee_id  uuid NULL,
  versao                  integer NOT NULL DEFAULT 1,
  atualizado_por          uuid NULL,
  atualizado_em           timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, setor),
  CONSTRAINT orquestrador_setor_empresa_responsavel_fkey FOREIGN KEY (responsavel_employee_id, tenant_id)
    REFERENCES public.employees(id, tenant_id) ON DELETE SET NULL (responsavel_employee_id),
  CONSTRAINT orquestrador_setor_empresa_substituto_fkey FOREIGN KEY (substituto_employee_id, tenant_id)
    REFERENCES public.employees(id, tenant_id) ON DELETE SET NULL (substituto_employee_id),
  CONSTRAINT orquestrador_setor_empresa_substituto_outro CHECK (substituto_employee_id IS NULL OR substituto_employee_id IS DISTINCT FROM responsavel_employee_id),
  CONSTRAINT orquestrador_setor_empresa_versao_positiva CHECK (versao > 0)
);
COMMENT ON TABLE public.orquestrador_setor_empresa IS
  'A copia da empresa de cada setor. Sem linha = setor desligado e textos do padrao. Campo NULL = usa o do padrao (ausente, nao vazio). responsavel/substituto: quem o agente chama pelo WhatsApp quando trava; FK composta com employees: o funcionario e da mesma empresa. So pela rota, com service_role.';

-- 4. pessoa × setor × nível ------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orquestrador_atribuicao (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  setor        text NOT NULL REFERENCES public.orquestrador_setor(chave) ON DELETE RESTRICT,
  remetente_id uuid NOT NULL,
  nivel        text NOT NULL,
  ativo        boolean NOT NULL DEFAULT true,
  criado_por   uuid NULL,
  criado_em    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orquestrador_atribuicao_remetente_fkey FOREIGN KEY (remetente_id, tenant_id)
    REFERENCES public.orcamentista_remetente_autorizado(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT orquestrador_atribuicao_unica UNIQUE (tenant_id, setor, remetente_id),
  CONSTRAINT orquestrador_atribuicao_nivel_valido CHECK (nivel IN ('CONSULTAR', 'PREPARAR', 'EXECUTAR')),
  CONSTRAINT orquestrador_atribuicao_comercial_fora CHECK (setor <> 'COMERCIAL')
);
COMMENT ON TABLE public.orquestrador_atribuicao IS
  'Quem pode acionar cada setor, e com que nivel. O COMERCIAL nao entra aqui: le orcamentista_remetente_autorizado (a autorizacao de sempre). Tirar o acesso = ativo false; a linha continua. So pela rota, com service_role.';
CREATE INDEX IF NOT EXISTS orquestrador_atribuicao_remetente_idx ON public.orquestrador_atribuicao (tenant_id, remetente_id) WHERE ativo;

-- 5. a decisão de cada mensagem, sem o texto ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orquestrador_roteamento (
  mensagem_id      uuid PRIMARY KEY REFERENCES public.orcamentista_mensagem(id) ON DELETE CASCADE,
  tenant_id        uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  setor            text NULL REFERENCES public.orquestrador_setor(chave) ON DELETE RESTRICT,
  regra            text NOT NULL,
  confianca        numeric(3,2) NULL,
  setor_pretendido text NULL REFERENCES public.orquestrador_setor(chave) ON DELETE RESTRICT,
  meta             boolean NOT NULL DEFAULT false,
  modo             text NOT NULL,
  criado_em        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orquestrador_roteamento_regra_valida CHECK (regra IN ('UNICO', 'PERGUNTA_ABERTA', 'REFERENCIA', 'GATILHO', 'SETOR_ATIVO',
                                                                   'CLASSIFICADOR', 'DESAMBIGUACAO', 'SEM_PERMISSAO', 'META', 'NENHUM', 'PASSAGEM')),
  CONSTRAINT orquestrador_roteamento_modo_valido CHECK (modo IN ('SOMBRA', 'ATIVO')),
  CONSTRAINT orquestrador_roteamento_confianca_faixa CHECK (confianca IS NULL OR (confianca >= 0 AND confianca <= 1)),
  CONSTRAINT orquestrador_roteamento_pretendido_so_sem_permissao CHECK (setor_pretendido IS NULL OR regra = 'SEM_PERMISSAO')
);
COMMENT ON TABLE public.orquestrador_roteamento IS
  'A decisao do orquestrador para cada mensagem de entrada, SEM o texto: setor, regra que decidiu, confianca do classificador (NULL quando foi regra), modo. SOMBRA = so registrou; quem respondeu foi o orcamentista. So pela rota, com service_role.';
CREATE INDEX IF NOT EXISTS orquestrador_roteamento_tenant_idx ON public.orquestrador_roteamento (tenant_id, criado_em DESC);

-- 6. passagem para uma pessoa ---------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orquestrador_passagem (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  setor                   text NULL REFERENCES public.orquestrador_setor(chave) ON DELETE RESTRICT,
  remetente_id            uuid NOT NULL,
  assunto                 text NOT NULL,
  motivo                  text NOT NULL,
  enviado_para_employee_id uuid NULL,
  enviado_em              timestamptz NULL,
  resolvido_em            timestamptz NULL,
  criado_em               timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orquestrador_passagem_remetente_fkey FOREIGN KEY (remetente_id, tenant_id)
    REFERENCES public.orcamentista_remetente_autorizado(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT orquestrador_passagem_motivo_valido CHECK (motivo IN ('PEDIU_PESSOA', 'IRRITACAO', 'LACO', 'FALHA_REPETIDA', 'FORA_DE_SETOR',
                                                                   'SETOR_SEM_AGENTE', 'NAO_ENTENDEU')),
  CONSTRAINT orquestrador_passagem_assunto_curto CHECK (length(assunto) BETWEEN 1 AND 200),
  CONSTRAINT orquestrador_passagem_envio_coerente CHECK (enviado_em IS NULL OR enviado_para_employee_id IS NOT NULL)
);
COMMENT ON TABLE public.orquestrador_passagem IS
  'Cada vez que o agente chamou uma pessoa. assunto = o rotulo do assunto (ex.: levantamento 39), nunca o texto da mensagem. enviado_em NULL = nao havia responsavel com telefone. Uma por assunto a cada 2 h e regra do codigo. So pela rota, com service_role.';
CREATE INDEX IF NOT EXISTS orquestrador_passagem_assunto_idx ON public.orquestrador_passagem (tenant_id, remetente_id, assunto, criado_em DESC);

-- acesso: só service_role ---------------------------------------------------------------------------------------------------
ALTER TABLE public.orquestrador_setor         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orquestrador_setor_padrao  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orquestrador_setor_empresa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orquestrador_atribuicao    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orquestrador_roteamento    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orquestrador_passagem      ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.orquestrador_setor, public.orquestrador_setor_padrao, public.orquestrador_setor_empresa,
              public.orquestrador_atribuicao, public.orquestrador_roteamento, public.orquestrador_passagem
  FROM anon, authenticated;

DO $verifica$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['orquestrador_setor', 'orquestrador_setor_padrao', 'orquestrador_setor_empresa',
                           'orquestrador_atribuicao', 'orquestrador_roteamento', 'orquestrador_passagem'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                    WHERE n.nspname = 'public' AND c.relname = t AND c.relkind = 'r' AND c.relrowsecurity) THEN
      RAISE EXCEPTION 'verifica: % nao existe ou esta sem RLS', t;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.role_table_grants
                WHERE table_schema = 'public' AND table_name = t AND grantee IN ('anon', 'authenticated')) THEN
      RAISE EXCEPTION 'verifica: % tem grant para anon ou authenticated', t;
    END IF;
  END LOOP;
  IF (SELECT count(*) FROM public.orquestrador_setor) <> 4 THEN
    RAISE EXCEPTION 'verifica: o catalogo nao tem os 4 setores';
  END IF;
  IF (SELECT string_agg(chave, ',' ORDER BY ordem) FROM public.orquestrador_setor WHERE implantado) IS DISTINCT FROM 'COMERCIAL' THEN
    RAISE EXCEPTION 'verifica: so o COMERCIAL deveria nascer implantado';
  END IF;
  IF (SELECT count(*) FROM public.orquestrador_setor_padrao) <> 4 THEN
    RAISE EXCEPTION 'verifica: o padrao nao tem os 4 setores';
  END IF;
END
$verifica$;

COMMIT;
