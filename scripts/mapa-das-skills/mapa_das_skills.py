import html, sys
sys.path.insert(0, sys.argv[2]); from dados import FAMILIAS, HOJE
out=sys.argv[1]
LH=30; GAP=18
X0,X1,X2,X3,X4 = 30,215,415,655,850
svg=[]
def box(x,y,w,h,fill,stroke=None,r=12):
    svg.append(f'<rect x="{x:.1f}" y="{y-h/2:.1f}" width="{w:.1f}" height="{h}" rx="{r}" fill="{fill}"'+(f' stroke="{stroke}" stroke-width="1.3"' if stroke else '')+'/>')
def txt(x,y,s,size,w,fill,anchor='start'):
    svg.append(f'<text x="{x:.1f}" y="{y+1:.1f}" font-size="{size}" font-weight="{w}" fill="{fill}" text-anchor="{anchor}" dominant-baseline="middle">{html.escape(s)}</text>')
def link(x1,y1,x2,y2,c,sw,op=.55):
    m=(x1+x2)/2
    svg.append(f'<path d="M{x1:.1f},{y1:.1f} C{m:.1f},{y1:.1f} {m:.1f},{y2:.1f} {x2:.1f},{y2:.1f}" stroke="{c}" stroke-width="{sw}" fill="none" opacity="{op}"/>')
def folha(x,y,s,c):
    w=7.2*len(s)+26; box(x,y,w,26,'#fff',c,13); txt(x+13,y,s,13.5,'500','#334155')
def clareia(c):  # tom claro para o nível dos aspectos
    r,g,b=int(c[1:3],16),int(c[3:5],16),int(c[5:7],16)
    return '#%02x%02x%02x'%tuple(int(v+(255-v)*.82) for v in (r,g,b))
y=130; fams=[]; maxx=0
for fam,c,skills in FAMILIAS:
    sk=[]
    for slug,nome,papel,regras,ordem,instr in skills:
        aspectos=[('Papel da skill',[papel]),('Regras',regras),('Ordem de construção',[f'{i}. {o}' for i,o in enumerate(ordem,1)]),('Instruções',instr)]
        ays=[]
        for rot,itens in aspectos:
            ys=[y+k*LH for k in range(len(itens))]; ay=sum(ys)/len(ys)
            for fy,f in zip(ys,itens):
                link(X3+170,ay,X4,fy,c,1.3,.45); folha(X4,fy,f,c); maxx=max(maxx,X4+7.2*len(f)+26)
            box(X3,ay,170,32,clareia(c),c,10); txt(X3+85,ay,rot,14,'700',c,'middle')
            ays.append(ay); y=ys[-1]+LH+4
        sy=sum(ays)/len(ays)
        for a in ays: link(X2+215,sy,X3,a,c,2)
        box(X2,sy,215,44,c); txt(X2+107,sy,nome,15.5,'700','#fff','middle')
        sk.append(sy); y+=GAP
    fy=sum(sk)/len(sk)
    for s_ in sk: link(X1+170,fy,X2,s_,c,3)
    box(X1,fy,170,52,c); txt(X1+85,fy,fam,17,'700','#fff','middle')
    fams.append((fy,c)); y+=GAP+10
ys=[y+k*LH for k in range(len(HOJE))]; hy=sum(ys)/len(ys)
for fy,f in zip(ys,HOJE): link(X1+170,hy,X2,fy,'#0f172a',1.5); folha(X2,fy,f,'#0f172a')
box(X1,hy,170,52,'#0f172a'); txt(X1+85,hy-9,'5. Onde estamos',15.5,'700','#fff','middle'); txt(X1+85,hy+11,'hoje',15.5,'700','#fff','middle')
fams.append((hy,'#0f172a'))
ry=(fams[0][0]+fams[-1][0])/2
for fy,c in fams: link(X0+150,ry,X1,fy,c,4)
box(X0,ry,150,84,'#0f172a',r=16); txt(X0+75,ry-12,'Skills de',16.5,'700','#fff','middle'); txt(X0+75,ry+11,'construção',16.5,'700','#fff','middle')
W=int(maxx+40); H=int(ys[-1]+50)
doc=f'''<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Mapa das skills — ordem de construção</title>
<style>body{{margin:0;background:#f8fafc;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a}}
h1{{margin:22px 30px 4px;font-size:22px}}p{{margin:0 30px;color:#475569;font-size:14px}}svg{{display:block}}</style></head><body>
<h1>Mapa das skills de construção — em ordem de construção</h1>
<p>Da fundação para baixo. Em cada skill: o papel dela, as regras, a ordem de construção e as instruções. No fim, onde estamos hoje.</p>
<svg viewBox="0 95 {W} {H-95}" width="{W}" xmlns="http://www.w3.org/2000/svg">{''.join(svg)}</svg></body></html>'''
open(out,'w').write(doc); print(W,H)
