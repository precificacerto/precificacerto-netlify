"""Gera a migracao que completa a BL40-JCI201 (janela integrada dupla 02 folhas de correr, Belissima 40) no motor VEZA e o gabarito do teste,
a partir da planilha de decupagem do WVetro do dono do produto (BL40_JCI201_Janela_Integrada_Decupagem_WVetro.xlsx, 17/12/2026).

Uso (a planilha e dado de terceiro: rode com -I, de fora da pasta dela):
  python3 -I scripts/motor-veza/bl40-jci201/gerar.py <planilha.xlsx> <raiz do repositorio>

A tipologia ja existia no motor so com a casca (detalhe, 10 variaveis, 3 formulas e o tempo; nenhum perfil, insumo, vidro, regra, nem a linha da
lista de tipologias nem o organograma): a migracao acrescenta o que falta e nao apaga nada. As mesmas convencoes da BL40 porta integrada
(scripts/motor-veza/bl40-porta-integrada/gerar.py): codigo cru, formula como lida (iif -> IIF, AND/OR -> and/or), fitas/guarnicao em metros
(/1000), cor NATURAL -> cor_fixa, uma regra de-para por perfil.

A planilha traz so as linhas que sairam no calculo testado (C=1, M=1, P=1, TI=1): as variantes nao medidas (motor, caixa 210) nao tem as pecas
delas, e por isso as opcoes M=2 e P=2 que o motor oferecia saem (UPDATE das opcoes): o calculo nunca monta uma janela com peca faltando.
"""
import json
import re
import sys
from pathlib import Path

import openpyxl

PLANILHA, RAIZ = Path(sys.argv[1]), Path(sys.argv[2])
VERSAO, NOME = '20261218000100', 'veza_bl40_jci201'
T = 'BL40-JCI201'
LINHA = 'VEZA | BELÍSSIMA 40'
FORNECEDOR = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
OBS = 'WVetro (fórmulas lidas em 17/12/2026)'
ANTES = dict(regras=8143, tipologias=271, detalhes=286, perfis=13653, insumos=7507, vidros=327, variaveis_da_tipologia=2908, tempos=282,
             formulas_da_tipologia=336, organograma=271)
M_ANTES = '1 = COM 02 RECOLHEDORES [1]; 2 = COM 1 MOTOR [2]'
M_DEPOIS = '1 = COM 02 RECOLHEDORES [1]'
P_ANTES = '1 = CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM) [1]; 2 = CAIXA 210 MM [2]'
P_DEPOIS = '1 = CAIXA 170 MM (ALTURA ACIMA DE 1500 CAIXA 210 MM) [1]'
VARIAVEIS = ['A', 'B', 'C', 'FEH', 'FEL', 'M', 'Mh', 'Mv', 'P', 'PVV', 'TI']

wb = openpyxl.load_workbook(PLANILHA, data_only=False)
linhas = lambda aba: [r for r in wb[aba].iter_rows(min_row=2, values_only=True) if any(v is not None for v in r)]


def texto(v):
    if v is None:
        return None
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def sintaxe(f):
    f = texto(f)
    if f is None or f == '' or f == '(sem)':
        return None
    f = re.sub(r'\biif\(', 'IIF(', f)
    f = re.sub(r'\s+AND\s+', ' and ', f)
    return re.sub(r'\s+OR\s+', ' or ', f)


condicao = lambda c: sintaxe(c) or 'sempre'
p = {k: [] for k in ('regras', 'tipologias', 'perfis', 'insumos', 'vidros', 'variaveis_da_tipologia', 'organograma')}
PERFIS, INSUMOS, VIDROS = linhas('Perfis (corte)'), linhas('Acessórios'), linhas('Vidros')
nomes = set()
for o, r in enumerate(PERFIS, start=2):
    perfil, cond, qtd, med = texto(r[1]), condicao(r[4]), sintaxe(r[9]), sintaxe(r[10])
    assert perfil and qtd and med, r
    nomes |= set(re.findall(r'[A-Za-z_][A-Za-z0-9_]*', f'{cond} {qtd} {med}'))
    pos = 'Largura' if re.search(r'\bL\b', med) else 'Altura' if re.search(r'\bH\b', med) else None
    x = dict(linha=LINHA, tipologia=T, perfil=perfil, descricao=texto(r[2]), corte=texto(r[3]), qtd=qtd, medida=med, condicao=cond, obs=OBS, ordem=o)
    if pos:
        x['posicao'] = pos
    if texto(r[11]) == 'NATURAL':
        x['cor_fixa'] = 'NATURAL'
    p['perfis'].append(x)
    g = dict(codigo=perfil.removesuffix('/VEZA'), descricao=texto(r[2]), segmento='Perfil Alumínio', codigo_wvetro=perfil, linha=LINHA, tipo='Perfil',
             corte=texto(r[3]), formula_medida=med, formula_em_lh=med, formula_qtde=qtd, condicao=cond, obs=OBS, tipologias=[T])
    if pos:
        g['eixo'] = pos
    p['regras'].append(g)
for o, r in enumerate(INSUMOS, start=2):
    insumo, cond, qtd = texto(r[1]), condicao(r[7]), sintaxe(r[8])
    assert insumo and qtd, r
    nomes |= set(re.findall(r'[A-Za-z_][A-Za-z0-9_]*', f'{cond} {qtd}'))
    metros = str(r[6] or '').startswith('SIM')
    if metros:
        qtd = f'({qtd})/1000'
    obs = OBS + (' - em metros (a fórmula do WVetro dá mm)' if metros else '') + (f' - {texto(r[9])}' if texto(r[9]) else '')
    p['insumos'].append(dict(linha=LINHA, tipologia=T, insumo=insumo, descricao=texto(r[2]), qtd=qtd, condicao=cond, obs=obs, ordem=o))
v0 = VIDROS[0]
p['vidros'].append(dict(linha=LINHA, tipologia=T, vidro='VIDRO', largura=sintaxe(v0[9]), altura=sintaxe(v0[10]), qtd=texto(v0[11]), fixacao=texto(v0[6]),
                        condicao='sempre', ordem=2))
nomes |= set(re.findall(r'[A-Za-z_][A-Za-z0-9_]*', f'{v0[9]} {v0[10]}'))
usados = nomes - {'IIF', 'iif', 'ARREDMAIOR', 'ROUND', 'TRUNC', 'and', 'or', 'L', 'H', 'sempre'}
assert usados <= {'C', 'M', 'P', 'TI', 'FEL', 'FEH', 'PVV'}, usados
# PVV: so nas condicoes dos acessorios, nunca perguntada; a unica que a casca nao tinha
p['variaveis_da_tipologia'].append(dict(linha=LINHA, tipologia=T, variavel='PVV', padrao='0', min_max='—', condicao='sempre', ordem=29,
                                        descricao='PARAFUSOS (0 = com os parafusos de montagem). O gatilho do 1 não foi achado no WVetro: fica 0'))
p['tipologias'].append(dict(tipologia=T, linha=LINHA, n_regras=len(p['regras']), n_condicionais=sum(g['condicao'] != 'sempre' for g in p['regras']),
                            variaveis=VARIAVEIS))
DESCRICAO = 'JANELA INTEGRADA DUPLA 02 FOLHAS DE CORRER - BELÍSSIMA 40'
p['organograma'].append(dict(linha='LINHA 25 (BELÍSSIMA)', serie='40', tipologia=T, rotulo=f'{DESCRICAO} — {T}'))
assert len(p['perfis']) == 19 and len(p['insumos']) == 24 and len(p['vidros']) == 1, {k: len(v) for k, v in p.items()}
N = {k: len(v) for k, v in p.items()}
DEPOIS = {k: ANTES[k] + N.get(k, 0) for k in ANTES}

# o gabarito: o que o WVetro calculou nas duas medidas
num = lambda v: float(str(v).replace(',', '.'))
gab = []
for chave, ql, ml, L, H, esc in (('1600x1400', 5, 6, 1600, 1400, {}), ('1200x1100', 7, 8, 1200, 1100, {'FEL': 0, 'FEH': 0})):
    perf = [[texto(r[1]), int(num(r[ql])), round(num(r[ml]) * 1000, 1)] for r in PERFIS if num(r[ql]) > 0]
    iq = 4 if chave == '1600x1400' else 5
    ins = [[texto(r[1]), num(r[iq])] for r in INSUMOS if num(r[iq]) > 0]
    vr = next(r for r in VIDROS if str(r[0]).startswith(chave.replace('x', ' x ')))
    gab.append(dict(medida=chave, L=L, H=H, esc=esc, perfis=perf, insumos=ins, vidros=[[int(num(vr[3])), int(num(vr[4])), int(num(vr[5]))]]))

TIPOS_SQL = {
    'regras': 'codigo text, descricao text, segmento text, cor text, codigo_wvetro text, linha text, tipo text, eixo text, corte text, formula_medida text, formula_em_lh text, formula_qtde text, condicao text, obs text, tipologias text[]',
    'tipologias': 'tipologia text, linha text, n_regras integer, n_condicionais integer, variaveis text[]',
    'perfis': 'ordem integer, linha text, tipologia text, perfil text, descricao text, corte text, qtd text, medida text, posicao text, esp_vidro text, condicao text, obs text, cor_fixa text',
    'insumos': 'ordem integer, linha text, tipologia text, insumo text, descricao text, qtd text, condicao text, obs text, esp_vidro text',
    'vidros': 'ordem integer, linha text, tipologia text, vidro text, largura text, altura text, qtd text, fixacao text, condicao text, esp_vidro text',
    'variaveis_da_tipologia': 'ordem integer, linha text, tipologia text, variavel text, descricao text, padrao text, min_max text, condicao text, opcoes text, condicao_opcoes text',
    'organograma': 'linha text, serie text, tipologia text, rotulo text',
}
lista = lambda chave, insert, select: f"""  -- @@LISTA {chave} {N[chave]}
  INSERT INTO public.{insert}
  SELECT {select}
  FROM jsonb_to_recordset($veza${json.dumps(p[chave], ensure_ascii=False)}$veza$::jsonb) AS x({TIPOS_SQL[chave]});"""
CONTAGENS = [('regras', 'orcamentista_motor_regra'), ('tipologias', 'orcamentista_motor_tipologia'), ('detalhes', 'orcamentista_motor_tipologia_detalhe'),
             ('perfis', 'orcamentista_motor_perfil'), ('insumos', 'orcamentista_motor_insumo'), ('vidros', 'orcamentista_motor_vidro'),
             ('variaveis_da_tipologia', 'orcamentista_motor_variavel'), ('tempos', 'orcamentista_motor_tipologia_tempo'),
             ('formulas_da_tipologia', 'orcamentista_motor_formula')]
achar = """  SELECT m.id INTO v_motor FROM public.orcamentista_motor m
   WHERE m.id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND m.fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' AND m.nome = 'VEZA Alumínio' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL THEN RAISE EXCEPTION 'bl40 jci201: o motor "VEZA Alumínio" (f0c69f9a) nao foi achado ativo no banco %. Nada foi gravado.', current_database(); END IF;"""
q = lambda s: "'" + s.replace("'", "''") + "'"


def conferir(qual, valores, frase):
    out = [f"  SELECT count(*) INTO v_n FROM public.{tab} WHERE motor_id = v_motor;\n"
           f"  IF v_n <> {valores[k]} THEN RAISE EXCEPTION 'bl40 jci201 {qual}: {k} tem % linhas (esperado {valores[k]}).{frase}', v_n; END IF;" for k, tab in CONTAGENS]
    out.append(f"  SELECT count(*) INTO v_n FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = '{FORNECEDOR}';\n"
               f"  IF v_n <> {valores['organograma']} THEN RAISE EXCEPTION 'bl40 jci201 {qual}: o organograma da VEZA tem % linhas (esperado {valores['organograma']}).{frase}', v_n; END IF;")
    return '\n'.join(out)


sql = f"""-- {VERSAO} — motor VEZA Aluminio: a BL40-JCI201 (janela integrada dupla 02 folhas de correr, Belissima 40) COMPLETA (dono do produto, 17-18/12/2026).
-- A tipologia ja estava no motor so como CASCA: o detalhe (limites 2200 x 1690), 10 variaveis, 3 formulas e o tempo, sem nenhum perfil, insumo,
-- vidro ou regra, sem a linha da lista de tipologias e fora do organograma. Esta migracao acrescenta o que falta; nada e apagado.
-- FONTE: a planilha de decupagem do WVetro do dono do produto (BL40_JCI201_Janela_Integrada_Decupagem_WVetro.xlsx), lida do item de teste 36 do
-- orcamento n. 1 em duas medidas — 1600 x 1400 (FEL 5, FEH 4) e 1200 x 1100 (FEL 0, FEH 0), C=1 M=1 P=1 TI=1: 19 perfis, 24 acessorios e o vidro
-- recalculados = lidos nas duas. Gerada por scripts/motor-veza/bl40-jci201/gerar.py.
-- AS OPCOES NAO MEDIDAS SAEM (UPDATE, nao DELETE): a planilha traz so as linhas que sairam no calculo testado; o motor (M=2) e a caixa 210 (P=2)
-- nao tem as pecas deles, e a janela sairia com peca faltando sem ninguem ver. M passa a "1 = COM 02 RECOLHEDORES"; P a "1 = CAIXA 170 MM";
-- C e TI ja eram so a opcao 1. PVV entra com 0 (o gatilho do 1 nao foi achado). Fitas e guarnicao em metros (/1000). Cor NATURAL -> cor_fixa.
-- O detalhe ganha a contagem (19 perfis, 1 vidro, 24 insumos) e a fonte do limite (igual ao lido: 2200 x 1690). O tempo (20 min, estimado) fica.
-- CATALOGO GLOBAL: INSERT por motor_id e no organograma da VEZA; UPDATE do detalhe, das opcoes de M e P e da contagem da importacao. Sem DELETE.
-- GUARDA: o motor ativo; a casca como medida em 18/12/2026 (detalhe 0/0/0, fora da lista e do organograma, sem pecas, as opcoes de M e P medidas,
-- sem PVV); as contagens. VERIFICA: as contagens depois, a importacao, as opcoes novas, o detalhe e a tipologia na serie 40 do organograma.

BEGIN;

DO $guarda$
DECLARE
  v_motor uuid;
  v_n integer;
BEGIN
{achar}
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor AND tipologia = '{T}' AND n_perfis = 0 AND n_vidros = 0 AND n_insumos = 0
                 AND larg_max_mm = 2200 AND alt_max_mm = 1690) THEN
    RAISE EXCEPTION 'bl40 jci201 guarda: o detalhe da {T} nao e a casca medida em 18/12/2026 (0 perfis, 2200 x 1690). Nada foi gravado.';
  END IF;
  SELECT (SELECT count(*) FROM public.orcamentista_motor_tipologia WHERE motor_id = v_motor AND tipologia = '{T}')
       + (SELECT count(*) FROM public.orcamentista_motor_perfil WHERE motor_id = v_motor AND tipologia = '{T}')
       + (SELECT count(*) FROM public.orcamentista_motor_insumo WHERE motor_id = v_motor AND tipologia = '{T}')
       + (SELECT count(*) FROM public.orcamentista_motor_vidro WHERE motor_id = v_motor AND tipologia = '{T}')
       + (SELECT count(*) FROM public.orcamentista_motor_regra WHERE motor_id = v_motor AND tipologias @> ARRAY['{T}'])
       + (SELECT count(*) FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = '{FORNECEDOR}' AND tipologia = '{T}')
       + (SELECT count(*) FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor AND tipologia = '{T}' AND variavel = 'PVV') INTO v_n;
  IF v_n <> 0 THEN RAISE EXCEPTION 'bl40 jci201 guarda: a {T} ja tem % linhas do que esta migracao acrescenta (a migracao ja foi aplicada?). Nada foi gravado.', v_n; END IF;
  IF (SELECT opcoes FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor AND tipologia = '{T}' AND variavel = 'M') IS DISTINCT FROM {q(M_ANTES)}
     OR (SELECT opcoes FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor AND tipologia = '{T}' AND variavel = 'P') IS DISTINCT FROM {q(P_ANTES)} THEN
    RAISE EXCEPTION 'bl40 jci201 guarda: as opcoes de M ou de P da {T} nao sao as medidas em 18/12/2026. Nada foi gravado.';
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor AND tipologia = '{T}';
  IF v_n <> 10 THEN RAISE EXCEPTION 'bl40 jci201 guarda: a {T} tem % variaveis (medido 10 em 18/12/2026). Nada foi gravado.', v_n; END IF;
{conferir('guarda', ANTES, ' Nada foi gravado.')}
END
$guarda$;

DO $carga$
DECLARE
  v_motor uuid;
BEGIN
{achar}
{lista('regras', 'orcamentista_motor_regra (motor_id, codigo, descricao, segmento, cor, codigo_wvetro, linha, tipo, eixo, corte, formula_medida, formula_em_lh, formula_qtde, condicao, obs, tipologias)', 'v_motor, x.codigo, x.descricao, x.segmento, x.cor, x.codigo_wvetro, x.linha, x.tipo, x.eixo, x.corte, x.formula_medida, x.formula_em_lh, x.formula_qtde, x.condicao, x.obs, x.tipologias')}
{lista('tipologias', 'orcamentista_motor_tipologia (motor_id, tipologia, linha, n_regras, n_condicionais, variaveis)', 'v_motor, x.tipologia, x.linha, x.n_regras, x.n_condicionais, x.variaveis')}
{lista('perfis', 'orcamentista_motor_perfil (motor_id, ordem, linha, tipologia, perfil, descricao, corte, qtd, medida, posicao, esp_vidro, condicao, obs, cor_fixa)', 'v_motor, x.ordem, x.linha, x.tipologia, x.perfil, x.descricao, x.corte, x.qtd, x.medida, x.posicao, x.esp_vidro, x.condicao, x.obs, x.cor_fixa')}
{lista('insumos', 'orcamentista_motor_insumo (motor_id, ordem, linha, tipologia, insumo, descricao, qtd, condicao, obs, esp_vidro)', 'v_motor, x.ordem, x.linha, x.tipologia, x.insumo, x.descricao, x.qtd, x.condicao, x.obs, x.esp_vidro')}
{lista('vidros', 'orcamentista_motor_vidro (motor_id, ordem, linha, tipologia, vidro, largura, altura, qtd, fixacao, condicao, esp_vidro)', 'v_motor, x.ordem, x.linha, x.tipologia, x.vidro, x.largura, x.altura, x.qtd, x.fixacao, x.condicao, x.esp_vidro')}
{lista('variaveis_da_tipologia', 'orcamentista_motor_variavel (motor_id, ordem, linha, tipologia, variavel, descricao, padrao, min_max, condicao, opcoes, condicao_opcoes)', 'v_motor, x.ordem, x.linha, x.tipologia, x.variavel, x.descricao, x.padrao, x.min_max, x.condicao, x.opcoes, x.condicao_opcoes')}
{lista('organograma', 'orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo)', f"'{FORNECEDOR}'::uuid, x.linha, x.serie, x.tipologia, x.rotulo")}
  UPDATE public.orcamentista_motor_variavel SET opcoes = {q(M_DEPOIS)} WHERE motor_id = v_motor AND tipologia = '{T}' AND variavel = 'M';
  UPDATE public.orcamentista_motor_variavel SET opcoes = {q(P_DEPOIS)} WHERE motor_id = v_motor AND tipologia = '{T}' AND variavel = 'P';
  UPDATE public.orcamentista_motor_tipologia_detalhe SET n_perfis = {N['perfis']}, n_vidros = {N['vidros']}, n_insumos = {N['insumos']}, atualizado_em = now(),
         fonte_limite = 'limite WVetro lido na tela Altera Medida em 17/12/2026 (só aviso, não bloqueia); mínimo 0 = sem mínimo'
   WHERE motor_id = v_motor AND tipologia = '{T}';
  UPDATE public.orcamentista_importacao SET regras = {DEPOIS['regras']}, tipologias = {DEPOIS['tipologias']} WHERE motor_id = v_motor;
END
$carga$;

DO $verifica$
DECLARE
  v_motor uuid;
  v_n integer;
BEGIN
{achar}
{conferir('verifica', DEPOIS, '')}
  IF (SELECT regras FROM public.orcamentista_importacao WHERE motor_id = v_motor) <> {DEPOIS['regras']} OR (SELECT tipologias FROM public.orcamentista_importacao WHERE motor_id = v_motor) <> {DEPOIS['tipologias']} THEN
    RAISE EXCEPTION 'bl40 jci201 verifica: a importacao';
  END IF;
  IF (SELECT opcoes FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor AND tipologia = '{T}' AND variavel = 'M') IS DISTINCT FROM {q(M_DEPOIS)}
     OR (SELECT opcoes FROM public.orcamentista_motor_variavel WHERE motor_id = v_motor AND tipologia = '{T}' AND variavel = 'P') IS DISTINCT FROM {q(P_DEPOIS)} THEN
    RAISE EXCEPTION 'bl40 jci201 verifica: as opcoes de M e P';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor AND tipologia = '{T}' AND n_perfis = {N['perfis']} AND n_vidros = 1 AND n_insumos = {N['insumos']})
     OR NOT EXISTS (SELECT 1 FROM public.orcamentista_motor_tipologia WHERE motor_id = v_motor AND tipologia = '{T}' AND serie = '40')
     OR NOT EXISTS (SELECT 1 FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = '{FORNECEDOR}' AND tipologia = '{T}' AND linha = 'LINHA 25 (BELÍSSIMA)' AND serie = '40') THEN
    RAISE EXCEPTION 'bl40 jci201 verifica: o detalhe, a lista ou o organograma da {T}';
  END IF;
  RAISE NOTICE 'bl40 jci201: completa';
END
$verifica$;

COMMIT;
"""
assert '$veza$' not in json.dumps(p, ensure_ascii=False)
(RAIZ / 'supabase/migrations' / f'{VERSAO}_{NOME}.sql').write_text(sql, encoding='utf-8', newline='\n')
(RAIZ / 'src/utils/__tests__/fixtures/motor-veza/gabarito-wvetro-bl40-jci201.json').write_text(
    '[\n' + ',\n'.join(json.dumps(g, ensure_ascii=False) for g in gab) + '\n]\n', encoding='utf-8', newline='\n')
print(json.dumps(N), json.dumps(DEPOIS))
