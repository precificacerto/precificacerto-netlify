/**
 * 0109 (02/12/2026) — as figuras em todas as famílias: o código casa ignorando espaços repetidos e caixa; fora do PVC o código exato vem antes da
 * descrição; e a RESERVA pelo desenho do catálogo PVC de descrição mais parecida (no rastro, "desenho aproximado do PVC (código X)").
 */
import {
    desenhoAproximadoDoPvc, escolherDesenho, formaDaDescricao, fraseDoDesenhoAproximado, chaveDoCodigo, type DesenhoDoCatalogo,
} from '@/lib/atendimentos-ia/desenho-do-catalogo'

const L = (codigo: string, descricao: string, caminho: string | null, grupo = 'Alumínio'): DesenhoDoCatalogo =>
    ({ fonte: 'principal', grupo, codigo, descricao, condicao: null, caminho_no_storage: caminho })
const item = (tipologia: string, descricao: string, familia: string | null = 'ALUMINIO') => ({ tipologia, descricao, familia, valores: {} })

// as linhas do catálogo como estão em produção (lidas em 02/12/2026)
const ALU = [
    L('RO60-JC200', 'JANELA 02 FOLHAS DE CORRER - ROMANA 60', 'tipologias/aluminio/00001__ESQ_018.jpg'),
    L('L30-PG100ST', 'PORTA DE GIRO SEM TRAVESSA - LINHA 30', 'tipologias/aluminio/01642__ESQ_575.jpg'),
    L('MAXL-30-001', 'MAXIM-AR 01 MÓDULO - LINHA 30', 'tipologias/aluminio/01642__SEM_GRADE.jpg'),
    L('ACOPLE. PVNRIP04 AM', 'PORTA ACOPLE SANFONADA ITALIANA 04 FOLHAS RIPADO', 'tipologias/aluminio/01642__RPR4F2AM.jpg'),
    L('L30-PORTINHOLA PV', 'PORTINHOLA DE ABRIR PARA VIDRO - L-30', 'tipologias/aluminio/01642__PTVD.jpg'),
    L('L30-PG104CL', 'PORTA DE GIRO COM LAMBRI LB-030 MARCO 25-514, LG-003 OU MARCO REGULÁVEL - L-30', 'tipologias/aluminio/01642__ESQ_590.jpg'),
    L('L30-PG204CL', 'PORTA DE GIRO COM LAMBRI LB-030 - LINHA 30', 'tipologias/aluminio/01642__ESQ_604.jpg'),
    L('L42-PG104CL', 'PORTA DE GIRO COM LAMBRI LB-030- LINHA 42', 'tipologias/aluminio/01642__ESQ_590.jpg'),
    L('L42-PG204CL', 'PORTA DE GIRO COM LAMBRI LB-030 - LINHA 42', 'tipologias/aluminio/01642__ESQ_604.jpg'),
]
const PVC = [
    L('DP-02', 'JANELA DE CORRER 02 FOLHAS MÓVEIS | EUROPA 42', 'tipologias/pvc/dp-02.jpg', 'PVC'),
    L('DP-03', 'JANELA DE CORRER 03 FOLHAS | EUROPA 42', 'tipologias/pvc/dp-03.jpg', 'PVC'),
    L('DP-21', 'JANELA DE CORRER 02 FOLHAS COM PERSIANA | EUROPA 60', 'tipologias/pvc/dp-21.jpg', 'PVC'),
    L('DP-40', 'PORTA DE GIRO 01 FOLHA | EUROPA 60', 'tipologias/pvc/dp-40.jpg', 'PVC'),
    L('DP-70', 'MAXIM-AR 01 MÓDULO | EUROPA 42', 'tipologias/pvc/dp-70.jpg', 'PVC'),
    L('BX-02', 'JANELA DE CORRER 02 FOLHAS', 'tipologias/blindex/bx-02.jpg', 'Blindex / vidro temperado'),
]

describe('1. o código casa ignorando espaços repetidos e caixa', () => {
    it('"ACOPLE. PVNRIP04  AM" e "L30-PORTINHOLA  PV" (dois espaços, como o motor) acham o desenho de um espaço', () => {
        expect(escolherDesenho(item('ACOPLE. PVNRIP04  AM', 'PORTA ACOPLE SANFONADA ITALIANA 04 FOLHAS RIPADO'), ALU)).toEqual({ caminho: 'tipologias/aluminio/01642__RPR4F2AM.jpg', degrau: 'principal', condicao: null })
        expect(escolherDesenho(item('l30-portinhola  pv', 'PORTINHOLA DE ABRIR PARA VIDRO - L-30'), ALU)).toEqual({ caminho: 'tipologias/aluminio/01642__PTVD.jpg', degrau: 'principal', condicao: null })
    })
    it('só o espaço e a caixa: hífen, ponto e barra continuam distinguindo', () => {
        expect([chaveDoCodigo(' a  b '), chaveDoCodigo('L30-PG'), chaveDoCodigo('L30PG')]).toEqual(['A B', 'L30-PG', 'L30PG'])
    })
})

describe('fora do PVC, o código exato antes da descrição', () => {
    it('L30-PG104CL leva a SUA figura (antes levava a da L30-PG204CL, de mesma descrição); L42-PG104CL deixa de ficar sem figura', () => {
        expect(escolherDesenho(item('L30-PG104CL', 'PORTA DE GIRO COM LAMBRI LB-030 - LINHA 30'), ALU)).toMatchObject({ caminho: 'tipologias/aluminio/01642__ESQ_590.jpg' })
        expect(escolherDesenho(item('L42-PG104CL', 'PORTA DE GIRO COM LAMBRI LB-030- LINHA 42'), ALU)).toMatchObject({ caminho: 'tipologias/aluminio/01642__ESQ_590.jpg' })
    })
    it('no PVC, a descrição continua antes do código (o PVC não muda de figura)', () => {
        const cat = [L('X-1', 'JANELA DE CORRER | EUROPA 60', 'pela-descricao.jpg', 'PVC'), L('DP-02', 'OUTRA | EUROPA 60', 'pelo-codigo.jpg', 'PVC')]
        expect(escolherDesenho(item('DP-02', 'JANELA DE CORRER | EUROPA 60', 'PVC'), cat)).toMatchObject({ caminho: 'pela-descricao.jpg' })
    })
})

describe('3. o 36-ALU: os três itens com figura', () => {
    it('RO60-JC200 = 00001__ESQ_018.jpg, L30-PG100ST = 01642__ESQ_575.jpg, MAXL-30-001 = 01642__SEM_GRADE.jpg', () => {
        const cat = [...ALU, ...PVC]
        expect([
            escolherDesenho(item('RO60-JC200', 'JANELA 02 FOLHAS DE CORRER - ROMANA 60'), cat),
            escolherDesenho(item('L30-PG100ST', 'PORTA DE GIRO SEM TRAVESSA - LINHA 30'), cat),
            escolherDesenho(item('MAXL-30-001', 'MAXIM-AR 01 MÓDULO - LINHA 30'), cat),
        ].map((e) => ('caminho' in e ? e.caminho : e.frase))).toEqual(['tipologias/aluminio/00001__ESQ_018.jpg', 'tipologias/aluminio/01642__ESQ_575.jpg', 'tipologias/aluminio/01642__SEM_GRADE.jpg'])
    })
})

describe('2. a reserva pelo PVC', () => {
    it('a forma da descrição: abertura, janela/porta, folhas e acessórios', () => {
        expect(formaDaDescricao('JANELA 02 FOLHAS DE CORRER COM PERSIANA - ROMANA 60')).toEqual({ abertura: 'CORRER', tipo: 'JANELA', folhas: 2, extras: ['PERSIANA'] })
        expect(formaDaDescricao('PORTA PIVOTANTE COM LAMBRI RIPADO - LINHA 30')).toEqual({ abertura: 'PIVOTANTE', tipo: 'PORTA', folhas: null, extras: ['LAMBRI'] })
        expect(formaDaDescricao('PORTINHOLA DE ABRIR PARA VIDRO')).toMatchObject({ abertura: 'PORTINHOLA', tipo: null })
        expect(formaDaDescricao('MAXIM-AR 01 MÓDULO COM 03 BANDEIRAS MAXIM-AR - LINHA 30')).toMatchObject({ abertura: 'MAXIM-AR', folhas: 1, extras: ['BANDEIRA'] })
    })
    it('sem desenho próprio: o mais parecido de qualquer grupo — mesma abertura, tipo e folhas; o acessório desempata, depois o grupo da família', () => {
        // 0120: a reserva procura em TODOS os grupos; no empate vale o grupo da família do item (aqui PVC: DP-02; no alumínio seria a RO60-JC200)
        const r = escolherDesenho(item('ZZ-JC200', 'JANELA 02 FOLHAS DE CORRER - LINHA X', 'PVC'), [...ALU, ...PVC])
        expect(r).toEqual({ caminho: 'tipologias/pvc/dp-02.jpg', degrau: 'aproximado_pvc', condicao: null, codigo: 'DP-02' })
        expect(escolherDesenho(item('ZZ-JC200', 'JANELA 02 FOLHAS DE CORRER - LINHA X', 'ALUMINIO'), [...ALU, ...PVC])).toMatchObject({ codigo: 'RO60-JC200' })
        expect(escolherDesenho(item('ZZ-JCP', 'JANELA 02 FOLHAS DE CORRER COM PERSIANA'), PVC)).toMatchObject({ codigo: 'DP-21' })
        expect(escolherDesenho(item('ZZ-JC3', 'JANELA 03 FOLHAS DE CORRER'), PVC)).toMatchObject({ codigo: 'DP-03' })
    })
    it('nenhum parecido razoável: fica sem figura (outra abertura, outro número de folhas, ou a descrição não diz janela/porta)', () => {
        expect(escolherDesenho(item('ZZ-1', 'PORTA PIVOTANTE COM LAMBRI'), PVC)).toMatchObject({ motivo: 'SEM_CANDIDATA' })
        expect(escolherDesenho(item('ZZ-2', 'JANELA 04 FOLHAS DE CORRER'), PVC)).toMatchObject({ motivo: 'SEM_CANDIDATA' })
        expect(escolherDesenho(item('ZZ-3', 'REVESTIMENTO COM LAMBRI EXTERNO'), PVC)).toMatchObject({ motivo: 'SEM_CANDIDATA' })
        // 0120: qualquer grupo serve (a figura é da forma, não do material)
        expect(desenhoAproximadoDoPvc('JANELA 02 FOLHAS DE CORRER', [L('BX-02', 'JANELA DE CORRER 02 FOLHAS', 'b.jpg', 'Blindex / vidro temperado')])).toMatchObject({ codigo: 'BX-02' })
    })
    it('a reserva só depois de tudo: quem tem desenho próprio nunca cai nela', () => {
        expect(escolherDesenho(item('RO60-JC200', 'JANELA 02 FOLHAS DE CORRER - ROMANA 60'), [...ALU, ...PVC])).toMatchObject({ degrau: 'principal' })
    })
    it('o rastro', () => {
        expect(fraseDoDesenhoAproximado('DP-02')).toBe('desenho aproximado do PVC (código DP-02)')
    })
})
