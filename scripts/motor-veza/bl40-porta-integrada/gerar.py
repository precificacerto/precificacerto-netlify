"""Gera a migracao das 8 tipologias BL40 porta integrada (VEZA | BELISSIMA 40) e o gabarito do teste, a partir da planilha de decupagem
do WVetro (BL40_Porta_Integrada_Decupagem_WVetro_1.xlsx, dono do produto, 17/12/2026).

Uso (a planilha e dado de terceiro: rode com -I, de fora da pasta dela):
  python3 -I scripts/motor-veza/bl40-porta-integrada/gerar.py <planilha.xlsx> <raiz do repositorio>

So le a planilha e escreve dois arquivos no repositorio: a migracao em supabase/migrations/ e o gabarito em
src/utils/__tests__/fixtures/motor-veza/. Nada vai ao banco: a migracao e aplicada pelo pipeline depois do merge.

O que a planilha traz e como entra no motor (as convencoes sao as das tipologias Belissima que o motor ja tem):
  - perfis: o codigo cru do WVetro (IV-001/VEZA), a formula da medida em mm, a formula da quantidade e a condicao, como lidas;
    a cor NATURAL da planilha vira cor_fixa NATURAL (20261215000800); a regra de-para e uma por linha de perfil
    (codigo sem o /VEZA, codigo_wvetro com ele, cor nula), como as da BL65-PCI200;
  - insumos: a formula da quantidade; FIT-*, GUA-006 e TELA tem a formula em mm e a quantidade em metros: entram divididas por 1000
    (a aba "Validacoes insumos" diz isso de cada linha);
  - vidros: as formulas lidas na tela "Alterar" do vidro, como estao (o WVetro corta o decimal, 451,5 -> 451, e o avaliador tambem);
  - so a sintaxe e normalizada: iif -> IIF, AND/OR -> and/or (o avaliador le assim); nenhum codigo e tocado.
"""
import json
import re
import sys
from pathlib import Path

import openpyxl

PLANILHA, RAIZ = Path(sys.argv[1]), Path(sys.argv[2])
VERSAO = '20261217000100'
NOME = 'veza_bl40_porta_integrada'
LINHA = 'VEZA | BELÍSSIMA 40'
MOTOR = 'f0c69f9a-a650-49d7-a430-0401bb72779f'
FORNECEDOR = 'f78703a6-cb62-4bfe-b85f-401b3255ef20'
ORDEM_DO_DETALHE = 3205  # o maior em 17/12/2026 e 3204
OBS = 'WVetro (fórmulas lidas em 16-17/12/2026)'
TEMPO = (104, 'estimado: o tempo da BL65-PCI200 (porta integrada irmã); WVetro sem tempo - ajustar depois')
# medido em producao em 17/12/2026 (so leitura)
ANTES = dict(regras=7646, tipologias=263, detalhes=278, perfis=13156, insumos=7261, vidros=317, variaveis_da_tipologia=2820, tempos=274,
             formulas_da_tipologia=336, organograma=263)
EM_METROS = {'FIT-401/VEZA', 'FIT-410/VEZA', 'FIT-414/VEZA', 'FIT-446/VEZA', 'GUA-006/VEZA', 'TELA/VEZA'}
FUNCOES = {'IIF', 'ARREDMAIOR', 'ROUND', 'TRUNC', 'and', 'or', 'L', 'H', 'sempre'}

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
    if f is None or f == '':
        return None
    f = re.sub(r'\biif\(', 'IIF(', f)
    f = re.sub(r'\s+AND\s+', ' and ', f)
    return re.sub(r'\s+OR\s+', ' or ', f)


condicao = lambda c: sintaxe(c) or 'sempre'
nomes = lambda *fs: {n for f in fs if f for n in re.findall(r'[A-Za-z_][A-Za-z0-9_]*', f)} - FUNCOES

TIPOS = []
for r in linhas('Tipologias'):
    TIPOS.append(dict(codigo=texto(r[0]), descricao=texto(r[1]), rotulo_m=texto(r[8])))
LIMITES = {}
for t, larg, alt in linhas('Limites'):
    a = lambda s: int(str(s).split(' a ')[1].replace('.', ''))
    LIMITES[t] = (a(larg), a(alt))
assert [t['codigo'] for t in TIPOS] == [f'BL40-PCI{n}' for n in (200, 201, 202, 203, 400, 401, 402, 403)], TIPOS

p = {k: [] for k in ('regras', 'tipologias', 'detalhes', 'perfis', 'insumos', 'vidros', 'variaveis_da_tipologia', 'tempos', 'organograma')}
PERFIS, INSUMOS = linhas('Perfis (corte)'), linhas('Insumos')
VIDROS = linhas('Fórmulas do vidro')

OPCOES = {
    'C': ('TIPO DE BAGUETE', '1 = SU-102 (PARA VIDRO ATÉ 6MM) [1]; 2 = SU-102+SU-202 [2]; 3 = SU-108 (PARA VIDRO DUPLO ATÉ 16 MM) [3]'),
    'D': ('USO DE TRAVESSA', '1 = SEM TRAVESSA [1]; 2 = COM TRAVESSA [2]'),
    'TI': ('TAMPA INTERNA REDONDA OU QUADRADA', '1 = TAMPA REDONDA [1]; 2 = TAMPA QUADRADA [2]'),
}
SEM_PERGUNTA = {
    'A': 'CONTRAMARCO (WVetro: 1 = CM-200, 2 = CM-060, 3 = CM-174; 0 = sem). Não perguntado: com contramarco o WVetro desconta 24 mm das medidas, o que este motor não reproduz',
    'B': 'ARREMATE (WVetro: 1 = MP-347, 2 = MN-014, 3 = RO-014, 4 = RO-065, 5 = RO-070; 0 = sem). Não perguntado: lido no WVetro só com contramarco',
    'CMM': 'CONTRAMARCO SIM (1 = com cantoneira, cunha e chumbador). Não perguntado',
    'ARR': 'ARREMATE SIM (1 = com parafusos e botões do arremate). Não perguntado',
    'PVV': 'PARAFUSOS (0 = com os parafusos de montagem). O gatilho do 1 não foi achado no WVetro: fica 0',
}

for i, t in enumerate(TIPOS):
    cod = t['codigo']
    ps = [r for r in PERFIS if r[0] == cod]
    ins = [r for r in INSUMOS if r[0] == cod]
    vs = [r for r in VIDROS if r[0] == cod]
    usados = set()
    for o, r in enumerate(ps, start=2):
        perfil, med, qtd, cond = texto(r[2]), sintaxe(r[9]), sintaxe(r[8]), condicao(r[7])
        assert med and qtd, r
        usados |= nomes(med, qtd, cond)
        pos = 'Largura' if re.search(r'\bL\b', med) else 'Altura' if re.search(r'\bH\b', med) else None
        x = dict(linha=LINHA, tipologia=cod, perfil=perfil, descricao=texto(r[3]), corte=texto(r[4]), qtd=qtd, medida=med, condicao=cond,
                 obs=OBS, ordem=o)
        if pos:
            x['posicao'] = pos
        if texto(r[10]) == 'NATURAL':
            x['cor_fixa'] = 'NATURAL'
        p['perfis'].append(x)
        g = dict(codigo=perfil.removesuffix('/VEZA'), descricao=texto(r[3]), segmento='Perfil Alumínio', codigo_wvetro=perfil, linha=LINHA,
                 tipo='Perfil', corte=texto(r[4]), formula_medida=med, formula_em_lh=med, formula_qtde=qtd, condicao=cond, obs=OBS, tipologias=[cod])
        if pos:
            g['eixo'] = pos
        p['regras'].append(g)
    for o, r in enumerate(ins, start=2):
        insumo, qtd, cond = texto(r[2]), sintaxe(r[7]), condicao(r[6])
        assert qtd, r
        usados |= nomes(qtd, cond)
        if insumo in EM_METROS:
            qtd = f'({qtd})/1000'
        obs = OBS + (' - em metros (a fórmula do WVetro dá mm)' if insumo in EM_METROS else '') + (f' - {texto(r[8])}' if texto(r[8]) else '')
        p['insumos'].append(dict(linha=LINHA, tipologia=cod, insumo=insumo, descricao=texto(r[3]), qtd=qtd, condicao=cond, obs=obs, ordem=o))
    for o, r in enumerate(vs, start=2):
        lf, af = sintaxe(r[2]), sintaxe(r[3])
        usados |= nomes(lf, af)
        p['vidros'].append(dict(linha=LINHA, tipologia=cod, vidro='VIDRO', largura=lf, altura=af, qtd=texto(r[4]),
                                fixacao=texto(r[1]), condicao='sempre', ordem=o))
    assert usados <= {'C', 'D', 'M', 'TI', 'FEL', 'FEH', 'A', 'B', 'CMM', 'ARR', 'PVV'}, (cod, usados)
    variaveis = []
    m = f"1 = {t['rotulo_m']} [1]; 2 = COM 01 MOTOR [2]; 3 = COM 02 MOTORES [3]"
    for nome in ('C', 'D', 'M', 'TI', 'FEL', 'FEH', 'A', 'B', 'CMM', 'ARR', 'PVV'):
        if nome == 'M':
            d, op, pad = 'KITS', m, '1'
        elif nome in OPCOES:
            (d, op), pad = OPCOES[nome], '1'
        elif nome == 'FEL':
            d, op, pad = 'FOLGA NA LARGURA PARA ENCAIXE DA ESQUADRIA', None, '5'
        elif nome == 'FEH':
            d, op, pad = 'FOLGA NA ALTURA PARA ENCAIXE DA ESQUADRIA', None, '4'
        else:
            d, op, pad = SEM_PERGUNTA[nome], None, '0'
        variaveis.append(nome)
        x = dict(linha=LINHA, tipologia=cod, variavel=nome, descricao=d, padrao=pad, min_max='—', condicao='sempre', ordem=len(variaveis) + 1)
        if op:
            x['opcoes'] = op
        p['variaveis_da_tipologia'].append(x)
    regras = [g for g in p['regras'] if g['tipologias'] == [cod]]
    p['tipologias'].append(dict(tipologia=cod, linha=LINHA, n_regras=len(regras), n_condicionais=sum(g['condicao'] != 'sempre' for g in regras),
                                variaveis=sorted(variaveis)))
    larg, alt = LIMITES[cod]
    descricao = f"{t['descricao']} - BELÍSSIMA 40"
    p['detalhes'].append(dict(linha=LINHA, tipologia=cod, descricao=descricao, tipo='Porta', larg_max_mm=larg, alt_max_mm=alt,
                              fonte_limite='limite WVetro lido na tela Altera Medida (só aviso, não bloqueia); mínimo 0 = sem mínimo',
                              n_perfis=len(ps), n_vidros=len(vs), n_insumos=len(ins), ordem=ORDEM_DO_DETALHE + i))
    p['tempos'].append(dict(tipologia=cod, tempo_fabricacao_min=TEMPO[0], tempo_origem=TEMPO[1]))
    p['organograma'].append(dict(linha='LINHA 25 (BELÍSSIMA)', serie='40', tipologia=cod, rotulo=f'{descricao} — {cod}'))

assert len(p['perfis']) == 497 and len(p['insumos']) == 246, (len(p['perfis']), len(p['insumos']))
N = {k: len(v) for k, v in p.items()}
DEPOIS = {k: ANTES[k] + N.get(k, 0) for k in ANTES}
CODIGOS = ', '.join(f"'{t['codigo']}'" for t in TIPOS)

# o gabarito do teste: o que o WVetro calculou (1100 x 2100, FEL 5, FEH 4, C=1 D=1 M=1 TI=1) e os vidros nas duas medidas
gab = []
for t in TIPOS:
    cod = t['codigo']
    perf = [[texto(r[2]), int(texto(r[5])), round(float(r[7]) * 1000, 1)] for r in linhas('Validações') if r[0] == cod and float(r[5] or 0) > 0]
    ins = [[texto(r[2]), float(r[5])] for r in linhas('Validações insumos') if r[0] == cod and float(r[5] or 0) > 0]
    vid = {}
    for r in linhas('Vidro 2 medidas'):
        if r[0] != cod:
            continue
        for chave, col in (('1100x2100', 2), ('1000x1900', 4)):
            lw, hw = [int(x) for x in str(r[col]).split(' x ')]
            vid.setdefault(chave, []).append([lw, hw, texto(r[1])])
    q = {texto(x[0]) + texto(x[1]): int(texto(x[4])) for x in VIDROS if x[0] == cod}
    for chave in vid:
        vid[chave] = [[lw, hw, q[cod + fx]] for lw, hw, fx in vid[chave]]
    gab.append(dict(t=cod, perfis=perf, insumos=ins, vidros=vid))

lista = lambda chave, insert, select: f"""  -- @@LISTA {chave} {N[chave]}
  INSERT INTO public.{insert}
  SELECT {select}
  FROM jsonb_to_recordset($veza${json.dumps(p[chave], ensure_ascii=False)}$veza$::jsonb) AS x({TIPOS_SQL[chave]});"""

TIPOS_SQL = {
    'regras': 'codigo text, descricao text, segmento text, cor text, codigo_wvetro text, linha text, tipo text, eixo text, corte text, formula_medida text, formula_em_lh text, formula_qtde text, condicao text, obs text, tipologias text[]',
    'tipologias': 'tipologia text, linha text, n_regras integer, n_condicionais integer, variaveis text[]',
    'detalhes': 'ordem integer, linha text, tipologia text, descricao text, tipo text, larg_min_mm integer, larg_max_mm integer, alt_min_mm integer, alt_max_mm integer, fonte_limite text, n_perfis integer, n_vidros integer, n_insumos integer',
    'perfis': 'ordem integer, linha text, tipologia text, perfil text, descricao text, corte text, qtd text, medida text, posicao text, esp_vidro text, condicao text, obs text, cor_fixa text',
    'insumos': 'ordem integer, linha text, tipologia text, insumo text, descricao text, qtd text, condicao text, obs text, esp_vidro text',
    'vidros': 'ordem integer, linha text, tipologia text, vidro text, largura text, altura text, qtd text, fixacao text, condicao text, esp_vidro text',
    'variaveis_da_tipologia': 'ordem integer, linha text, tipologia text, variavel text, descricao text, padrao text, min_max text, condicao text, opcoes text, condicao_opcoes text',
    'tempos': 'tipologia text, tempo_fabricacao_min integer, tempo_origem text',
    'organograma': 'linha text, serie text, tipologia text, rotulo text',
}
CONTAGENS = [('regras', 'orcamentista_motor_regra'), ('tipologias', 'orcamentista_motor_tipologia'), ('detalhes', 'orcamentista_motor_tipologia_detalhe'),
             ('perfis', 'orcamentista_motor_perfil'), ('insumos', 'orcamentista_motor_insumo'), ('vidros', 'orcamentista_motor_vidro'),
             ('variaveis_da_tipologia', 'orcamentista_motor_variavel'), ('tempos', 'orcamentista_motor_tipologia_tempo'),
             ('formulas_da_tipologia', 'orcamentista_motor_formula')]
achar = """  SELECT m.id INTO v_motor FROM public.orcamentista_motor m
   WHERE m.id = 'f0c69f9a-a650-49d7-a430-0401bb72779f' AND m.fornecedor_id = 'f78703a6-cb62-4bfe-b85f-401b3255ef20' AND m.nome = 'VEZA Alumínio' AND m.arquivado_em IS NULL;
  IF v_motor IS NULL THEN RAISE EXCEPTION 'bl40 porta integrada: o motor "VEZA Alumínio" (f0c69f9a) nao foi achado ativo no banco %%. Nada foi gravado.', current_database(); END IF;"""


def conferir(qual, valores, frase):
    out = []
    for k, tabela in CONTAGENS:
        out.append(f"  SELECT count(*) INTO v_n FROM public.{tabela} WHERE motor_id = v_motor;\n"
                   f"  IF v_n <> {valores[k]} THEN RAISE EXCEPTION 'bl40 porta integrada {qual}: {k} tem %% linhas (esperado {valores[k]}).{frase}', v_n; END IF;")
    out.append(f"  SELECT count(*) INTO v_n FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = '{FORNECEDOR}';\n"
               f"  IF v_n <> {valores['organograma']} THEN RAISE EXCEPTION 'bl40 porta integrada {qual}: o organograma da VEZA tem %% linhas (esperado {valores['organograma']}).{frase}', v_n; END IF;")
    return '\n'.join(out)


sql = f"""-- {VERSAO} — motor VEZA Aluminio: as 8 tipologias BL40 PORTA INTEGRADA (Belissima 40), que o motor nao tinha (dono do produto, 17/12/2026).
-- Tipologias: {', '.join(t['codigo'] for t in TIPOS)}. Linha do motor "VEZA | BELISSIMA 40"; organograma LINHA 25 (BELISSIMA), serie 40.
-- FONTE: a planilha de decupagem do WVetro do dono do produto (BL40_Porta_Integrada_Decupagem_WVetro_1.xlsx, 17/12/2026), lida da janela de itens do
-- orcamento de teste n. 1 (linha WVetro 516): perfis, acessorios, vidros e variaveis, com as formulas. Gerada por scripts/motor-veza/bl40-porta-integrada/gerar.py.
-- O que a planilha conferiu: 497 perfis e 246 insumos recalculados = lidos (1100 x 2100, FEL 5, FEH 4, C=1 D=1 M=1 TI=1); o vidro nas duas medidas
-- (1100 x 2100 e 1000 x 1900 com FEL 0 FEH 0), com o decimal cortado (como o avaliador faz); os limites da tela "Altera Medida": largura ate 1200
-- (PCI200 a PCI203) e ate 3600 (PCI400 a PCI403), altura ate 2320 nas 8 (minimo 0 = sem minimo: fica nulo).
-- NAO TESTADO NO WVETRO (as formulas sao as do WVetro, os numeros nao foram conferidos): A=2/3 e B=1/3/4/5, M=2/3 (motor), C=2/3, D=2. A, B, CMM,
-- ARR e PVV ficam 0 e sem opcoes (o agente nao pergunta): com contramarco o WVetro desconta 24 mm das medidas e este motor nao reproduz isso; o gatilho
-- do PVV=1 nao foi achado. FIT-*, GUA-006 e TELA: a formula do WVetro da mm e a quantidade e em metros (entram /1000). Cor NATURAL -> cor_fixa.
-- Tempo de fabricacao: estimado (o da BL65-PCI200), a ajustar.
-- CATALOGO GLOBAL, so INSERT por motor_id e no organograma da VEZA, e o UPDATE da contagem da importacao. Sem DELETE, sem DROP, sem dado de conta.
-- GUARDA: o motor f0c69f9a ativo com o nome "VEZA Alumínio"; nenhuma das 8 no motor nem no organograma; as contagens medidas em 17/12/2026.
-- VERIFICA: as contagens depois, a importacao, e as 8 com detalhe, tipologia, tempo, regra de-para e organograma.

BEGIN;

DO $guarda$
DECLARE
  v_motor uuid;
  v_n integer;
BEGIN
{achar}
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia_detalhe WHERE motor_id = v_motor AND tipologia IN ({CODIGOS});
  IF v_n <> 0 THEN RAISE EXCEPTION 'bl40 porta integrada guarda: % das 8 tipologias ja estao no motor. Nada foi gravado.', v_n; END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_fornecedor_tipologia WHERE fornecedor_id = '{FORNECEDOR}' AND tipologia IN ({CODIGOS});
  IF v_n <> 0 THEN RAISE EXCEPTION 'bl40 porta integrada guarda: % das 8 tipologias ja estao no organograma. Nada foi gravado.', v_n; END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orcamentista_motor_perfil' AND column_name = 'cor_fixa') THEN
    RAISE EXCEPTION 'bl40 porta integrada guarda: a coluna cor_fixa nao existe. Nada foi gravado.';
  END IF;
{conferir('guarda', ANTES, ' Nada foi gravado.')}
END
$guarda$;

DO $carga$
DECLARE
  v_motor uuid;
  v_por uuid;
BEGIN
{achar}
  SELECT u.id INTO v_por FROM public.users u WHERE u.is_super_admin IS TRUE ORDER BY u.created_at, u.id LIMIT 1;
{lista('regras', 'orcamentista_motor_regra (motor_id, codigo, descricao, segmento, cor, codigo_wvetro, linha, tipo, eixo, corte, formula_medida, formula_em_lh, formula_qtde, condicao, obs, tipologias)', 'v_motor, x.codigo, x.descricao, x.segmento, x.cor, x.codigo_wvetro, x.linha, x.tipo, x.eixo, x.corte, x.formula_medida, x.formula_em_lh, x.formula_qtde, x.condicao, x.obs, x.tipologias')}
{lista('tipologias', 'orcamentista_motor_tipologia (motor_id, tipologia, linha, n_regras, n_condicionais, variaveis)', 'v_motor, x.tipologia, x.linha, x.n_regras, x.n_condicionais, x.variaveis')}
{lista('detalhes', 'orcamentista_motor_tipologia_detalhe (motor_id, ordem, linha, tipologia, descricao, tipo, larg_min_mm, larg_max_mm, alt_min_mm, alt_max_mm, fonte_limite, n_perfis, n_vidros, n_insumos)', 'v_motor, x.ordem, x.linha, x.tipologia, x.descricao, x.tipo, x.larg_min_mm, x.larg_max_mm, x.alt_min_mm, x.alt_max_mm, x.fonte_limite, x.n_perfis, x.n_vidros, x.n_insumos')}
{lista('perfis', 'orcamentista_motor_perfil (motor_id, ordem, linha, tipologia, perfil, descricao, corte, qtd, medida, posicao, esp_vidro, condicao, obs, cor_fixa)', 'v_motor, x.ordem, x.linha, x.tipologia, x.perfil, x.descricao, x.corte, x.qtd, x.medida, x.posicao, x.esp_vidro, x.condicao, x.obs, x.cor_fixa')}
{lista('insumos', 'orcamentista_motor_insumo (motor_id, ordem, linha, tipologia, insumo, descricao, qtd, condicao, obs, esp_vidro)', 'v_motor, x.ordem, x.linha, x.tipologia, x.insumo, x.descricao, x.qtd, x.condicao, x.obs, x.esp_vidro')}
{lista('vidros', 'orcamentista_motor_vidro (motor_id, ordem, linha, tipologia, vidro, largura, altura, qtd, fixacao, condicao, esp_vidro)', 'v_motor, x.ordem, x.linha, x.tipologia, x.vidro, x.largura, x.altura, x.qtd, x.fixacao, x.condicao, x.esp_vidro')}
{lista('variaveis_da_tipologia', 'orcamentista_motor_variavel (motor_id, ordem, linha, tipologia, variavel, descricao, padrao, min_max, condicao, opcoes, condicao_opcoes)', 'v_motor, x.ordem, x.linha, x.tipologia, x.variavel, x.descricao, x.padrao, x.min_max, x.condicao, x.opcoes, x.condicao_opcoes')}
{lista('tempos', 'orcamentista_motor_tipologia_tempo (motor_id, tipologia, tempo_fabricacao_min, tempo_origem, atualizado_por)', 'v_motor, x.tipologia, x.tempo_fabricacao_min, x.tempo_origem, v_por')}
{lista('organograma', 'orcamentista_fornecedor_tipologia (fornecedor_id, linha, serie, tipologia, rotulo)', f"'{FORNECEDOR}'::uuid, x.linha, x.serie, x.tipologia, x.rotulo")}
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
    RAISE EXCEPTION 'bl40 porta integrada verifica: a importacao';
  END IF;
  SELECT count(*) INTO v_n FROM public.orcamentista_motor_tipologia t
   WHERE t.motor_id = v_motor AND t.tipologia IN ({CODIGOS}) AND t.serie = '40'
     AND EXISTS (SELECT 1 FROM public.orcamentista_motor_tipologia_detalhe d WHERE d.motor_id = v_motor AND d.tipologia = t.tipologia)
     AND EXISTS (SELECT 1 FROM public.orcamentista_motor_tipologia_tempo m WHERE m.motor_id = v_motor AND m.tipologia = t.tipologia)
     AND EXISTS (SELECT 1 FROM public.orcamentista_motor_regra r WHERE r.motor_id = v_motor AND r.tipologias @> ARRAY[t.tipologia])
     AND EXISTS (SELECT 1 FROM public.orcamentista_fornecedor_tipologia o WHERE o.fornecedor_id = '{FORNECEDOR}' AND o.tipologia = t.tipologia AND o.serie = '40');
  IF v_n <> 8 THEN RAISE EXCEPTION 'bl40 porta integrada verifica: % das 8 completas (detalhe, tempo, regra, organograma, serie 40)', v_n; END IF;
  RAISE NOTICE 'bl40 porta integrada: 8 tipologias';
END
$verifica$;

COMMIT;
"""
assert '$veza$' not in json.dumps(p, ensure_ascii=False)
(RAIZ / 'supabase/migrations' / f'{VERSAO}_{NOME}.sql').write_text(sql.replace('%%', '%'), encoding='utf-8', newline='\n')
(RAIZ / 'src/utils/__tests__/fixtures/motor-veza/gabarito-wvetro-bl40-porta-integrada.json').write_text(
    '[\n' + ',\n'.join(json.dumps(g, ensure_ascii=False) for g in gab) + '\n]\n', encoding='utf-8', newline='\n')
print(json.dumps(N), json.dumps(DEPOIS))
