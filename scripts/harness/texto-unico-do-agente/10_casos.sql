-- Os casos do harness da 20261221000100, sobre a base com a migracao aplicada DUAS vezes.
-- CASO 1: as 14 linhas trocadas subiram a versao UMA vez (a reaplicacao nao grava de novo)
DO $c$ BEGIN
  IF (SELECT count(*) FROM public.orcamentista_agente_secao WHERE atualizado_em > now() - interval '1 hour') = 12
     AND (SELECT count(*) FROM public.orcamentista_familia_instrucao_catalogo WHERE atualizado_em > now() - interval '1 hour') = 2
     AND NOT EXISTS (SELECT 1 FROM public.superadmin_alteracao_log l
                      WHERE (l.depois -> 'orcamentista_agente_secao' ->> 'versao')::int <> (l.antes ->> 'versao')::int + 1
                        AND l.tabela = 'orcamentista_agente_secao')
     AND NOT EXISTS (SELECT 1 FROM public.superadmin_alteracao_log l
                      WHERE (l.depois -> 'orcamentista_familia_instrucao_catalogo' ->> 'versao')::int <> (l.antes ->> 'versao')::int + 1
                        AND l.tabela = 'orcamentista_familia_instrucao_catalogo')
  THEN RAISE NOTICE 'ok: caso 1 — 12 secoes e 2 familias trocadas, versao + 1 uma vez';
  ELSE RAISE EXCEPTION 'FALHOU caso 1'; END IF;
END $c$;
-- CASO 2: o resto fica intacto — LEVANTAMENTO/ANTES fora da 14, DEPOIS, REDACAO, REFERENCIA, CROQUI, MJ e NV
DO $c$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_agente_secao WHERE atualizado_em > now() - interval '1 hour'
                  AND NOT (agente = 'BASE' OR (agente = 'LEVANTAMENTO' AND slot = 'ANTES' AND ordem = 14)))
     AND NOT EXISTS (SELECT 1 FROM public.orcamentista_familia_instrucao_catalogo WHERE atualizado_em > now() - interval '1 hour'
                      AND familia NOT IN ('ALUMINIO', 'PVC'))
     AND (SELECT count(*) FROM public.orcamentista_agente_secao) = 23
     AND (SELECT count(*) FROM public.orcamentista_familia_instrucao_catalogo) = 4
  THEN RAISE NOTICE 'ok: caso 2 — o resto intacto, nenhuma linha criada nem apagada';
  ELSE RAISE EXCEPTION 'FALHOU caso 2'; END IF;
END $c$;
-- CASO 3: o log — 14 linhas, cada uma com o texto de antes e o de depois, e a chave da linha
DO $c$ BEGIN
  IF (SELECT count(*) FROM public.superadmin_alteracao_log WHERE depois ->> 'origem' = '20261221000100') = 14
     AND NOT EXISTS (SELECT 1 FROM public.superadmin_alteracao_log WHERE depois ->> 'origem' = '20261221000100'
                      AND (antes IS NULL OR coalesce(antes ->> 'texto', antes ->> 'instrucao') IS NULL
                           OR coalesce(antes ->> 'texto', antes ->> 'instrucao') = coalesce(depois -> 'orcamentista_agente_secao' ->> 'texto', depois -> 'orcamentista_familia_instrucao_catalogo' ->> 'instrucao')))
     AND (SELECT count(DISTINCT chave) FROM public.superadmin_alteracao_log WHERE depois ->> 'origem' = '20261221000100') = 14
  THEN RAISE NOTICE 'ok: caso 3 — 14 linhas de log, com o antes e o depois diferentes';
  ELSE RAISE EXCEPTION 'FALHOU caso 3'; END IF;
END $c$;
-- CASO 4: o texto montado do BASE segue o caminho em blocos, e o LEVANTAMENTO/14 tem a regra dos 2.100 mm e nao a "altura nao decide"
DO $c$ BEGIN
  IF (SELECT string_agg(texto, E'\n' ORDER BY ordem) FROM public.orcamentista_agente_secao WHERE agente = 'BASE') ~ 'BLOCO 1 · LEITURA[\s\S]*BLOCO 5 · TIPOLOGIA[\s\S]*BLOCO 8'
     AND (SELECT texto FROM public.orcamentista_agente_secao WHERE agente = 'LEVANTAMENTO' AND ordem = 14) LIKE '%2.100 mm%'
     AND (SELECT texto FROM public.orcamentista_agente_secao WHERE agente = 'LEVANTAMENTO' AND ordem = 14) NOT LIKE '%A ALTURA NÃO DECIDE%'
     AND (SELECT instrucao FROM public.orcamentista_familia_instrucao_catalogo WHERE familia = 'PVC') NOT LIKE '%2,00 m%'
  THEN RAISE NOTICE 'ok: caso 4 — o BASE em blocos, a regra dos 2.100 mm, e o PVC sem a regra dos 2,00 m';
  ELSE RAISE EXCEPTION 'FALHOU caso 4'; END IF;
END $c$;
