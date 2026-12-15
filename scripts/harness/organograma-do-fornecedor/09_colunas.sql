ALTER TABLE public.orcamentista_motor_tipologia
  ADD COLUMN pasta_linha text GENERATED ALWAYS AS (
    NULLIF(CASE WHEN (CASE WHEN position(' |' in btrim(linha)) > 0 THEN btrim(substr(btrim(linha), position(' |' in btrim(linha)) + 2)) ELSE btrim(linha) END) ~ '^.*\S\s+\d+$'
                THEN regexp_replace(CASE WHEN position(' |' in btrim(linha)) > 0 THEN btrim(substr(btrim(linha), position(' |' in btrim(linha)) + 2)) ELSE btrim(linha) END, '\s+\d+$', '')
                ELSE CASE WHEN position(' |' in btrim(linha)) > 0 THEN btrim(substr(btrim(linha), position(' |' in btrim(linha)) + 2)) ELSE btrim(linha) END END, '')
  ) STORED,
  ADD COLUMN serie text GENERATED ALWAYS AS (
    substring(CASE WHEN position(' |' in btrim(linha)) > 0 THEN btrim(substr(btrim(linha), position(' |' in btrim(linha)) + 2)) ELSE btrim(linha) END from '^.*\S\s+(\d+)$')
  ) STORED;
