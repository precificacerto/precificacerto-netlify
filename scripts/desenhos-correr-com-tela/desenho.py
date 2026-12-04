"""Desenho próprio das esquadrias (sem marca de terceiros): a forma sai da descrição da tipologia + valores das
variáveis do desenho (LM, LF, LT, N, V, UT, MF, AQ, HI). Vista INTERNA. Gera SVG; PNG via rsvg-convert."""
import re, unicodedata

LINHA = '#1f2328'
VIDRO = '#d7e8f4'
CHAPA = '#c9ced4'
TELA = '#eef0f2'


def norm(d):
    d = unicodedata.normalize('NFD', d or '')
    d = re.sub(r'[̀-ͯ]', '', d).upper()
    return re.sub(r'\s+', ' ', d)


# ----------------------------------------------------------------- forma (o que a descrição diz)
def forma(tip, descricao, fam, val):
    """Devolve dict: w,h (mm), linhas = lista de faixas de cima p/ baixo, cada faixa = (fração_altura, [células])
    célula = dict(tipo, larg=fração, enchimento, ...)."""
    d = norm(descricao)
    c = norm(tip)
    porta = bool(re.search(r'\bPORTA\b|PORTAO|PORTINHOLA', d)) and not d.startswith('JANELA')
    portinhola = 'PORTINHOLA' in d
    n = None
    m = re.search(r'\b0*(\d{1,2}) FOLHAS?\b', d)
    if m: n = int(m.group(1))
    tela_extra = 1 if re.search(r'\+ ?0?1 (DE CORRER )?PARA TELA', d) else 0
    persiana = 'PERSIANA' in d or 'INTEGRADA' in d
    bandeira = 'BANDEIRA' in d
    peitoril = 'PEITORIL' in d
    enchim = 'vidro'
    if 'VENEZIANA JAPONESA' in d: enchim = 'japonesa'
    elif re.search(r'VENEZIANA INFERIOR E VIDRO SUPERIOR|VIDRO E VENEZIANA', d): enchim = 'vidro/veneziana'
    elif re.search(r'LAMBRI INFERIOR E VIDRO SUPERIOR|VIDRO E LAMBRI', d): enchim = 'vidro/lambri'
    elif 'RIPADO' in d or 'LB-075' in d or re.search(r'RP-0', d): enchim = 'ripado'
    elif 'REVESTIMENTO EXTERNO E INTERNO' in d: enchim = 'chapa'
    elif re.search(r'LAMBRI|\bLB-0|JB-008', d):
        enchim = 'lambri_v' if 'VERTICAL' in d else 'lambri'
    elif 'VENEZIANA' in d and not re.search(r'VENTILADA|VZ VENT', d): enchim = 'veneziana'
    elif 'PINAZIO' in d: enchim = 'pinazio'
    if c.endswith('PG102CTVZ'): enchim = 'vidro/veneziana'
    travessa = bool(re.search(r'(PG\d{3}B?CT|PG2\d\dCT)$', c)) or (fam == 'PVC' and val.get('UT') == 1 and val.get('HI', 1) == 1 and porta)
    if 'SEM TRAVESSA' in d or c.endswith('ST'): travessa = False

    L = val.get('LM', val.get('LF'))  # 1 = folha esquerda (vista interna), 2 = direita, 3 = a definir
    com_fech = val.get('MF', 1) != 3

    def cel(tipo, **k):
        k['tipo'] = tipo; k.setdefault('larg', 1); k.setdefault('ench', enchim); k.setdefault('trav', travessa); return k

    linhas = []
    W, H = 1200, 1000

    # --- revestimentos / portões
    if 'PORTAO CONTRA PESO' in d:
        W, H = 3000, 2400
        linhas = [(1, [cel('basculante_vert', ench='estrutura' if 'SEM REVESTIMENTO' in d else 'chapa', trav=False)])]
    elif 'PORTAO DE CORRER' in d:
        W, H = 3500, 2000
        linhas = [(1, [cel('portao_correr', ench='chapa', trav=False)])]
    elif 'PORTAO DE GIRO' in d:
        W, H = 1200, 2000
        linhas = [(1, [cel('giro', lado=1, ench='chapa', porta=True, trav=False)])]
    elif d.startswith('REVESTIMENTO') or d.startswith('JB-008') or d.startswith('RIPADO'):
        W, H = 2000, 1200
        linhas = [(1, [cel('painel', ench=enchim if enchim != 'vidro' else 'lambri', trav=False)])]
    elif 'SANFONADA' in d:
        n = n or 2
        W, H = (600 * n, 2200) if porta else (550 * n, 1100)
        linhas = [(1, [cel('sanfona', folhas=n, porta=porta, ench='ripado' if 'RIPADO' in d else 'vidro')])]
    elif 'MAXIM' in d and fam == 'ALU':
        W, H = 800, 600
        nrow = 1
        m3 = re.search(r'0?(\d) BANDEIRAS MAXIM', d)
        if m3: nrow = 1 + int(m3.group(1))
        elif 'BANDEIRA MAXIM' in d: nrow = 2
        linhas = [(1 / nrow, [cel('maxim')]) for _ in range(nrow)]
        H = 600 * nrow
        if bandeira and 'BANDEIRA FIXA' in d:
            linhas = [(0.35, [cel('fixo')]), (0.65, [cel('maxim')])]; H = 900
        if peitoril:
            linhas = [(0.6, [cel('maxim')]), (0.4, [cel('fixo')])]; H = 1000
    elif 'MAXIM' in d or (d.startswith('FIXO') and fam == 'PVC'):
        tipo = 'maxim' if 'MAXIM' in d else 'fixo'
        N = val.get('N', 2 if '"N"' in d or ' N ' in d else 1)
        mais = False
        if isinstance(N, str): N = 8; mais = True
        mv = re.search(r'E 0?(\d) MODULOS? (VERTICA|VT)', d)
        V = int(mv.group(1)) if mv else 1
        if '"V"' in d: V = val.get('V', 2)
        if '01 MODULO HORIZONTAL' in d: N = 1
        if isinstance(V, str): V = 8
        N = max(1, min(int(N), 8)); V = max(1, min(int(V), 8))
        alturas = [1 / V] * V
        if val.get('AQ') == 2 and V > 1:
            alturas = [0.45] + [0.55 / (V - 1)] * (V - 1)
        linhas = [(a, [cel(tipo, larg=1 / N) for _ in range(N)]) for a in alturas]
        if bandeira:
            linhas = [(0.3, [cel('fixo', larg=1 / N) for _ in range(N)])] + [(0.7 * a, r) for a, r in linhas]
        if peitoril:
            linhas = [(a * (0.65 if not bandeira else 1), r) for a, r in linhas]
            if bandeira:
                linhas = [(0.25, linhas[0][1])] + [(0.45, linhas[1][1])]
            linhas.append((0.3 if bandeira else 0.35, [cel('fixo', larg=1 / N) for _ in range(N)]))
        W = 700 * N; H = 600 * V * (1 + 0.5 * bandeira + 0.5 * peitoril)
        if tipo == 'fixo': W = 800 * N; H = 900 * V
    elif d.startswith('FIXO'):
        mh = re.search(r'0?(\d) MODULOS? NA HORIZONTAL', d)
        mv = re.search(r'0?(\d) NA VERTICAL', d)
        N = int(mh.group(1)) if mh else 1
        V = int(mv.group(1)) if mv else 1
        e = 'veneziana' if 'VENEZIANA' in d else 'vidro'
        linhas = [(1 / V, [cel('fixo', larg=1 / N, ench=e) for _ in range(N)]) for _ in range(V)]
        W, H = 900 * N, 900 * V if V > 1 else 900
    elif 'OSCILO' in d:
        n = n or 1
        W, H = ((800 * n, 2200) if porta else (700 * n, 1100))
        giro_mais = '+ GIRO' in d
        lado = L or 1
        if n == 1:
            cells = [cel('oscilo', lado=lado, porta=porta, trav=False)]
        else:
            # folha principal (com maçaneta) = lado da maçaneta; a outra é giro se "+ GIRO", senão oscilo
            prim = cel('oscilo', lado=2, porta=porta, larg=0.5, trav=False)  # esquerda: dobradiça à esq.
            seg = cel('oscilo', lado=1, porta=porta, larg=0.5, trav=False)
            if lado == 1: seg['sem_mac'] = True
            else: prim['sem_mac'] = True
            if giro_mais:
                if lado == 1: seg = cel('giro', lado=1, porta=porta, larg=0.5, sem_mac=True, trav=False)
                else: prim = cel('giro', lado=2, porta=porta, larg=0.5, sem_mac=True, trav=False)
            cells = [prim, seg]
        linhas = [(1, cells)]
        if persiana: pass
        if peitoril: linhas = [(0.68, cells), (0.32, [cel('fixo', trav=False)])]; H = 1500
    elif 'PIVOTANTE' in d:
        n = n or 1
        W, H = (1200 * n, 2400)
        lado = L or 1
        if n == 1: cells = [cel('pivo', lado=lado, porta=True)]
        else: cells = [cel('pivo', lado=2, larg=0.5, porta=True), cel('pivo', lado=1, larg=0.5, porta=True)]
        linhas = [(1, cells)]
    elif 'CORRER' in d:
        n = n or (1 if d.startswith('PORTA DE CORRER') else 2)
        movel = 'MOVEIS' in d or True
        folhas = []
        # enchimento de cada folha
        if re.search(r'VENTILADA|VZ VENT', d):
            k = n // 3
            meia = ['vz_vent'] * (1 if k == 0 else k) + ['veneziana'] * (1 if k == 0 else k) + ['vidro'] * (1 if k == 0 else k)
            if n == 6: folhas = ['vz_vent', 'veneziana', 'vidro', 'vidro', 'veneziana', 'vz_vent']
            else: folhas = meia[:n]
        else:
            base = enchim if enchim in ('veneziana', 'lambri', 'ripado') else 'vidro'
            folhas = [base] * n
            mt = re.search(r'0?(\d) TELAS?', d)
            if mt:
                nt = int(mt.group(1))
                folhas = ['vidro'] * (n - nt) + ['tela'] * nt
                if nt == 2: folhas = ['tela'] + ['vidro'] * (n - 2) + ['tela']
        if tela_extra:
            folhas = folhas + ['tela']
        # LT: 1 = tela à esquerda na vista EXTERNA = à direita na vista interna
        if 'tela' in folhas and folhas.count('tela') == 1:
            folhas = [f for f in folhas if f != 'tela']
            if val.get('LT', 1) == 2: folhas = ['tela'] + folhas
            else: folhas = folhas + ['tela']
        nf = len(folhas)
        fixas = set()
        mfx = re.search(r'0?(\d) FIXAS', d)
        if mfx:
            nfx = int(mfx.group(1)); fixas = {0, nf - 1} if nfx == 2 else {0}
        mesmo = 'MESMO LADO' in d
        central = 'FECHAMENTO CENTRAL' in d or 'FECH CENTRAL' in d or (nf >= 4 and not mesmo and not mfx and nf % 2 == 0 and not tela_extra and 'TELA' not in d)
        cells = [cel('correr', folhas=folhas, fixas=sorted(fixas), mesmo=mesmo, central=central, porta=porta,
                     embutido='EMBUTIDO' in d, trav=travessa)]
        larg_folha = 1100 if porta else 700
        nvis = len([f for f in folhas if f != 'tela']) or nf  # tela fica atrás: não ocupa largura
        W = larg_folha * nvis * (0.8 if nvis > 2 else 1)
        H = 2200 if porta else 1100
        linhas = [(1, cells)]
        if bandeira:
            nb = val.get('N', 1)
            nb = int(nb) if not isinstance(nb, str) else 2
            linhas = [(0.22 if porta else 0.3, [cel('fixo', larg=1 / nb, trav=False) for _ in range(nb)])] + [(0.78 if porta else 0.7, cells)]
            H += 450
        if peitoril:
            nb = val.get('N', 1) if not bandeira else 1
            nb = int(nb) if not isinstance(nb, str) else 2
            fr = 0.3
            linhas = [(a * (1 - fr), r) for a, r in linhas] + [(fr, [cel('fixo', larg=1 / nb, trav=False) for _ in range(nb)])]
            H += 450
    elif re.search(r'\bGIRO\b|\bABRIR\b', d) or portinhola:
        n = n or 1
        if portinhola: W, H = (600 * n, 600)
        elif porta: W, H = (900 * n, 2100)
        else: W, H = (650 * n, 1100)
        lateral = 'FIXO LATERAIS' in d
        lado = L or 1
        if n == 1:
            cells = [cel('giro', lado=lado if L != 3 else 0, porta=porta and not portinhola, sem_mac=not com_fech)]
        else:
            lf = val.get('LF', val.get('LM', 1))
            a = cel('giro', lado=2, porta=porta and not portinhola, larg=0.5, sem_mac=(lf != 1) or not com_fech)
            b = cel('giro', lado=1, porta=porta and not portinhola, larg=0.5, sem_mac=(lf != 2) or not com_fech)
            cells = [a, b]
        if lateral:
            for x in cells: x['larg'] = 0.3
            cells = [cel('fixo', larg=0.2, trav=False)] + cells + [cel('fixo', larg=0.2, trav=False)]
            W = 2600
        linhas = [(1, cells)]
        if peitoril: linhas = [(0.68, cells), (0.32, [cel('fixo', trav=False)])]; H = 1500
        if bandeira:
            nb = val.get('N', 1); nb = int(nb) if not isinstance(nb, str) else 2
            linhas = [(0.2, [cel('fixo', larg=1 / nb, trav=False) for _ in range(nb)]), (0.8, cells)]; H += 500
    else:
        return None
    if persiana:
        linhas = [(0.14, [dict(tipo='caixa', larg=1)])] + [(a * 0.86, r) for a, r in linhas]
        for _, r in linhas:
            for x in r:
                if x['tipo'] in ('giro', 'oscilo', 'correr'): x['persiana'] = True
        H *= 1.12
    return dict(W=W, H=H, linhas=linhas, porta=porta)


# ----------------------------------------------------------------- desenho (SVG)
class SVG:
    def __init__(s, k):
        s.k = k; s.el = []

    def rect(s, x, y, w, h, fill='none', sw=1.0, dash=None):
        dd = f' stroke-dasharray="{dash}"' if dash else ''
        s.el.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{max(w,0):.1f}" height="{max(h,0):.1f}" fill="{fill}" stroke="{LINHA}" stroke-width="{sw}"{dd}/>')

    def line(s, x1, y1, x2, y2, sw=1.0, dash=None, cor=LINHA):
        dd = f' stroke-dasharray="{dash}"' if dash else ''
        s.el.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{cor}" stroke-width="{sw}"{dd}/>')

    def poly(s, pts, fill='none', sw=1.0, dash=None):
        dd = f' stroke-dasharray="{dash}"' if dash else ''
        p = ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)
        s.el.append(f'<polyline points="{p}" fill="{fill}" stroke="{LINHA}" stroke-width="{sw}" stroke-linejoin="round"{dd}/>')

    def polygon(s, pts, fill=LINHA):
        p = ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)
        s.el.append(f'<polygon points="{p}" fill="{fill}"/>')

    def circle(s, x, y, r, fill='white'):
        s.el.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{fill}" stroke="{LINHA}" stroke-width="1"/>')


def preencher(g, x, y, w, h, ench, P):
    """Pinta o vão (x,y,w,h) com o enchimento."""
    if w <= 2 or h <= 2: return
    if ench == 'vidro/veneziana' or ench == 'vidro/lambri':
        hi = h * 0.55
        preencher(g, x, y, w, hi, 'vidro', P)
        g.line(x, y + hi, x + w, y + hi, 1.6)
        preencher(g, x, y + hi, w, h - hi, 'veneziana' if 'veneziana' in ench else 'lambri', P)
        return
    if ench in ('vidro', 'pinazio'):
        g.rect(x, y, w, h, VIDRO, 0.8)
        # reflexo
        g.line(x + w * 0.15, y + h * 0.35, x + w * 0.35, y + h * 0.15, 0.7, cor='#9fb9cc')
        g.line(x + w * 0.2, y + h * 0.42, x + w * 0.42, y + h * 0.2, 0.7, cor='#9fb9cc')
        if ench == 'pinazio':
            for i in (1, 2):
                g.line(x + w * i / 3, y, x + w * i / 3, y + h, 1.4)
            g.line(x, y + h / 2, x + w, y + h / 2, 1.4)
        return
    if ench == 'tela':
        # malha quadriculada (xadrez fino), como tela mosquiteira
        g.rect(x, y, w, h, TELA, 0.8)
        p = 5
        xx = x + p
        while xx < x + w:
            g.line(xx, y, xx, y + h, 0.45, cor='#7d848c'); xx += p
        yy = y + p
        while yy < y + h:
            g.line(x, yy, x + w, yy, 0.45, cor='#7d848c'); yy += p
        return
    g.rect(x, y, w, h, '#f3f4f6' if ench != 'chapa' else CHAPA, 0.8)
    if ench in ('veneziana', 'vz_vent', 'japonesa'):
        p = 9 if ench != 'japonesa' else 16
        yy = y + p
        while yy < y + h - 2:
            g.line(x + 2, yy, x + w - 2, yy, 0.9 if ench != 'japonesa' else 1.6)
            if ench == 'vz_vent':
                g.line(x + 2, yy - p * 0.45, x + w - 2, yy - p * 0.45, 0.4, cor='#8a9199')
            yy += p
    elif ench == 'lambri':
        p = 14; yy = y + p
        while yy < y + h - 2:
            g.line(x, yy, x + w, yy, 0.9); yy += p
    elif ench == 'lambri_v':
        p = 14; xx = x + p
        while xx < x + w - 2:
            g.line(xx, y, xx, y + h, 0.9); xx += p
    elif ench == 'ripado':
        p = 12; xx = x + 4
        while xx < x + w - 6:
            g.rect(xx, y + 2, 6, h - 4, '#b9bec5', 0.6); xx += p
    elif ench == 'estrutura':
        for i in range(1, 4):
            g.line(x + w * i / 4, y, x + w * i / 4, y + h, 1.2)
        g.line(x, y + h / 2, x + w, y + h / 2, 1.2)


def macaneta(g, x, y, lado_dir, porta, h):
    """Puxador no lado de fechamento. lado_dir=True: na borda direita da folha."""
    yy = y + (h * 0.52 if porta else h * 0.5)
    w, hh = 5, 22
    xx = x - 10 if lado_dir else x + 5
    g.rect(xx, yy - hh / 2, w, hh, LINHA, 0.5)


def seta(g, x1, x2, y, dupla=True):
    g.line(x1, y, x2, y, 1.6)
    a = 8
    sgn = 1 if x2 > x1 else -1
    g.polygon([(x2, y), (x2 - sgn * a, y - a * 0.55), (x2 - sgn * a, y + a * 0.55)])
    if dupla:
        g.polygon([(x1, y), (x1 + sgn * a, y - a * 0.55), (x1 + sgn * a, y + a * 0.55)])


PERF = 9   # largura visual do perfil da folha (px)


def folha(g, x, y, w, h, ench, trav=False, persiana=False):
    g.rect(x, y, w, h, 'white', 1.4)
    ix, iy, iw, ih = x + PERF, y + PERF, w - 2 * PERF, h - 2 * PERF
    if trav:
        ht = ih * 0.52
        preencher(g, ix, iy, iw, ht - PERF / 2, ench if ench not in ('vidro/veneziana', 'vidro/lambri') else 'vidro', None)
        g.rect(ix, iy + ht - PERF / 2, iw, PERF, 'white', 1.0)
        baixo = ench if ench not in ('vidro/veneziana', 'vidro/lambri') else ench.split('/')[1]
        preencher(g, ix, iy + ht + PERF / 2, iw, ih - ht - PERF / 2, baixo, None)
    else:
        preencher(g, ix, iy, iw, ih, ench, None)
    g.rect(ix, iy, iw, ih, 'none', 0.9)
    return ix, iy, iw, ih


def celula(g, c, x, y, w, h):
    t = c['tipo']
    ench = c.get('ench', 'vidro')
    if t == 'caixa':
        g.rect(x, y, w, h, '#e6e8eb', 1.2)
        k = 6
        yy = y + k
        while yy < y + h - 2:
            g.line(x + 3, yy, x + w - 3, yy, 0.5, cor='#8a9199'); yy += k
        return
    if t in ('fixo', 'painel'):
        ix, iy = x + 3, y + 3
        preencher(g, ix, iy, w - 6, h - 6, ench, None)
        g.rect(ix, iy, w - 6, h - 6, 'none', 0.9)
        return
    if t == 'correr' and 'tela' in c['folhas'] and any(e != 'tela' for e in c['folhas']):
        # Regra PO 03/12/2026: só as folhas de vidro ocupam a largura (largura / nº de vidros);
        # a folha de vidro do lado da tela aparece entreaberta e a tela aparece atrás, em parte.
        fl = c['folhas']
        vid = [e for e in fl if e != 'tela']; nv = len(vid)
        t_esq, t_dir = fl[0] == 'tela', fl[-1] == 'tela'
        ov = min(18, w / nv * 0.12)
        lw = (w + ov * (nv - 1)) / nv
        pos = [x + i * (lw - ov) for i in range(nv)]
        desl = lw * 0.4
        if t_esq: folha(g, pos[0], y + 2, lw, h - 4, 'tela', False)
        if t_dir: folha(g, pos[-1], y + 2, lw, h - 4, 'tela', False)
        aberta = {}
        if t_dir: aberta[nv - 1] = -desl
        if t_esq: aberta[0] = desl
        # ordem de trás para a frente: tela, vidro entreaberto, vidros fechados
        fechadas = [i for i in range(nv) if i not in aberta]
        for i in list(aberta) + fechadas:
            folha(g, pos[i] + aberta.get(i, 0), y + 2, lw, h - 4, vid[i], c.get('trav', False))
        cy = y + h * (0.5 if not c.get('trav') else 0.75)
        for i in fechadas:
            m = lw * 0.22
            seta(g, pos[i] + m, pos[i] + lw - m, cy, dupla=True)
        for i, dx in aberta.items():
            # parte visível da folha entreaberta (entre a folha fechada vizinha e a tela)
            if dx < 0: a0, a1 = pos[i - 1] + lw if i > 0 else pos[i] + dx, pos[i] + dx + lw
            else: a0, a1 = pos[i] + dx, pos[i + 1] if i + 1 < nv else pos[i] + dx + lw
            m = (a1 - a0) * 0.18
            seta(g, a0 + m, a1 - m, cy, dupla=True)
        if c.get('embutido'):
            g.line(x, y + h, x + w, y + h, 3.0, cor='white')
            g.line(x, y + h, x + w, y + h, 1.0, dash='6,4')
        return
    if t == 'correr':
        fl = c['folhas']; n = len(fl)
        ov = min(18, w / n * 0.12)
        lw = (w + ov * (n - 1)) / n
        for i, e in enumerate(fl):
            fx = x + i * (lw - ov)
            folha(g, fx, y + 2, lw, h - 4, e, c.get('trav', False))
        # setas por cima (desenhadas depois, para não sumirem atrás da folha vizinha)
        for i, e in enumerate(fl):
            fx = x + i * (lw - ov)
            if i in c.get('fixas', []): continue
            cy = y + h * (0.5 if not c.get('trav') else 0.75)
            m = lw * 0.22
            if c.get('mesmo'):
                seta(g, fx + lw - m, fx + m, cy, dupla=False)
            else:
                seta(g, fx + m, fx + lw - m, cy, dupla=True)
        if c.get('central') and n % 2 == 0:
            xm = x + w / 2
            g.line(xm, y + 2, xm, y + h - 2, 2.6)
        if c.get('embutido'):
            g.line(x, y + h, x + w, y + h, 3.0, cor='white')
            g.line(x, y + h, x + w, y + h, 1.0, dash='6,4')
        return
    if t in ('giro', 'oscilo', 'pivo', 'maxim', 'basculante_vert'):
        ix, iy, iw, ih = folha(g, x + 2, y + 2, w - 4, h - 4, ench, c.get('trav', False))
        X0, Y0, X1, Y1 = x + 2, y + 2, x + w - 2, y + h - 2
        dash = '7,5'
        lado = c.get('lado', 1)  # 1: maçaneta à esquerda (dobradiça à direita); 2: maçaneta à direita (dobradiça à esq.)
        if t in ('giro', 'oscilo') and lado in (1, 2):
            dobr_x = X1 if lado == 1 else X0
            out_x = X0 if lado == 1 else X1
            # convenção do PO (04/12/2026): dobradiças na parte ABERTA do "V"; junção das retas no lado da maçaneta/fecho
            g.poly([(dobr_x, Y0), (out_x, (Y0 + Y1) / 2), (dobr_x, Y1)], sw=1.0, dash=dash)
            if not c.get('sem_mac'): macaneta(g, out_x, Y0, out_x == X1, c.get('porta'), Y1 - Y0)
        elif t in ('giro', 'oscilo'):
            # lado a definir: sem triângulo de lado, marca de interrogação discreta
            g.el.append(f'<text x="{(X0+X1)/2:.1f}" y="{(Y0+Y1)/2+8:.1f}" font-family="Arial" font-size="22" text-anchor="middle" fill="{LINHA}">?</text>')
        if t == 'oscilo':
            # convenção do PO (04/12/2026): no oscilante as dobradiças ficam embaixo = parte ABERTA do "V" embaixo, junção em cima
            g.poly([(X0, Y1), ((X0 + X1) / 2, Y0), (X1, Y1)], sw=1.0, dash='3,4')
        if t == 'maxim':
            # convenção do PO (04/12/2026): as dobradiças ficam na parte ABERTA do "V" (em cima) e o fecho na junção das retas (embaixo)
            g.poly([(X0, Y0), ((X0 + X1) / 2, Y1), (X1, Y0)], sw=1.0, dash=dash)
            g.rect((X0 + X1) / 2 - 11, Y1 - PERF - 1, 22, 5, LINHA, 0.5)
        if t == 'basculante_vert':
            xm = (X0 + X1) / 2
            g.line(xm, Y1 - h * 0.25, xm, Y0 + h * 0.25, 1.8)
            g.polygon([(xm, Y0 + h * 0.2), (xm - 7, Y0 + h * 0.2 + 12), (xm + 7, Y0 + h * 0.2 + 12)])
        if t == 'pivo':
            ex = X0 + (X1 - X0) * (0.2 if lado == 1 else 0.8)  # eixo perto do lado oposto ao puxador? eixo deslocado
            ex = X0 + (X1 - X0) * (0.8 if lado == 1 else 0.2)
            g.line(ex, Y0 - 6, ex, Y1 + 6, 1.0, dash='14,4,3,4')
            g.circle(ex, Y0, 4); g.circle(ex, Y1, 4)
            far = X0 if lado == 1 else X1
            # convenção do PO (04/12/2026): V aberto no eixo (pivô = dobradiça), junção no lado da fechadura/puxador
            g.poly([(ex, Y0), (far, (Y0 + Y1) / 2), (ex, Y1)], sw=1.0, dash=dash)
            g.rect(far + (5 if lado == 1 else -10), Y0 + (Y1 - Y0) * 0.35, 5, (Y1 - Y0) * 0.3, LINHA, 0.5)
        return
    if t == 'sanfona':
        n = c['folhas']; lw = w / n
        for i in range(n):
            fx = x + i * lw
            folha(g, fx + 1, y + 2, lw - 2, h - 4, ench)
            X0, X1 = fx + 1, fx + lw - 1
            # dobra alternada: pares articulados
            dobr = X1 if i % 2 == 0 else X0
            out = X0 if i % 2 == 0 else X1
            g.poly([(out, y + 2), (dobr, y + h / 2), (out, y + h - 2)], sw=1.0, dash='7,5')
        # planta (zigue-zague) abaixo
        yb = y + h + 14
        pts = []
        for i in range(n + 1):
            pts.append((x + i * lw, yb + (0 if i % 2 == 0 else 12)))
        g.poly(pts, sw=1.4)
        return
    if t == 'portao_correr':
        folha(g, x + 2, y + 2, w - 4, h - 4, 'chapa')
        seta(g, x + w * 0.35, x + w * 0.65, y + h / 2, dupla=True)
        g.line(x - w * 0.05, y + h + 6, x + w * 1.05, y + h + 6, 2.0)
        return


def desenhar(spec, larg_px=640):
    W, H = spec['W'], spec['H']
    k = min(larg_px / W, 520 / H)
    w, h = W * k, H * k
    mx, my = 26, 26
    extra = 44 if any(c['tipo'] == 'sanfona' for _, r in spec['linhas'] for c in r) else 0
    g = SVG(k)
    # marco
    MOL = 7
    g.rect(mx, my, w, h, 'white', 2.4)
    x0, y0, ww, hh = mx + MOL, my + MOL, w - 2 * MOL, h - 2 * MOL
    g.rect(x0, y0, ww, hh, 'none', 1.0)
    y = y0
    for fr, cells in spec['linhas']:
        ch = hh * fr
        x = x0
        for i, c in enumerate(cells):
            cw = ww * c['larg']
            celula(g, c, x, y, cw, ch)
            if i < len(cells) - 1:
                g.line(x + cw, y, x + cw, y + ch, 2.0)
            x += cw
        y += ch
        if y < y0 + hh - 1:
            g.line(x0, y, x0 + ww, y, 2.0)
    Wt, Ht = w + 2 * mx, h + 2 * my + extra
    body = '\n'.join(g.el)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{Wt:.0f}" height="{Ht:.0f}" viewBox="0 0 {Wt:.1f} {Ht:.1f}">'
            f'<rect width="100%" height="100%" fill="white"/>{body}</svg>')
