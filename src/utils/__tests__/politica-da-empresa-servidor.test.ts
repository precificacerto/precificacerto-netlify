/**
 * @jest-environment node
 *
 * PORTÃO — A LEITURA DA POLÍTICA (20261121000001): existindo a natureza da variável, ela manda (por família, sem o VIDRO, que é do vidro padrão);
 * sem a tabela, o caminho de antes (esquadrias_base sobre esquadrias_padrao); outro erro estoura, nunca vira "sem política".
 */
const respostas: Record<string, { data: unknown; error: { code: string; message: string } | null }> = {}
const filtros: Array<[string, string, unknown]> = []
jest.mock('@/supabase/admin', () => ({
    supabaseAdmin: {
        from: (tabela: string) => {
            const q: Record<string, unknown> = {}
            q.select = () => q
            q.eq = (col: string, v: unknown) => { filtros.push([tabela, col, v]); return q }
            q.maybeSingle = () => q
            q.then = (ok: (r: unknown) => unknown, erro?: (e: unknown) => unknown) => Promise.resolve(respostas[tabela] ?? { data: null, error: null }).then(ok, erro)
            return q
        },
    },
}))
import { lerPoliticaDaEmpresa } from '@/lib/atendimentos-ia/politica-da-empresa-servidor'

const L = (familia: string, variavel: string, natureza: string, opcao: string | null) => ({ familia, linha: null as string | null, formato: null as string | null, variavel, natureza, opcao_padrao: opcao })
beforeEach(() => { for (const k of Object.keys(respostas)) delete respostas[k]; filtros.length = 0 })

it('com a família: as linhas dela, por variável, sem o VIDRO; filtrado pela conta', async () => {
    respostas.orcamentista_natureza_da_variavel = { data: [L('PVC', 'ARI', 'POLITICA', 'BZ1770'), L('PVC', 'INT', 'CALCULO', null), L('PVC', 'VIDRO', 'POLITICA', 'VIN05'), L('ALUMINIO', 'ARI', 'POLITICA', 'X')], error: null }
    const p = await lerPoliticaDaEmpresa('t1', 'PVC')
    expect(p.porVariavel).toEqual({ ARI: { natureza: 'POLITICA', opcao: 'BZ1770' }, INT: { natureza: 'CALCULO', opcao: null } })
    expect(filtros).toContainEqual(['orcamentista_natureza_da_variavel', 'tenant_id', 't1'])
})
it('sem a família: a única família da empresa; com duas, nenhuma política (a descrição não escolhe uma pela outra)', async () => {
    respostas.orcamentista_natureza_da_variavel = { data: [L('PVC', 'ARI', 'POLITICA', 'BZ1770')], error: null }
    expect((await lerPoliticaDaEmpresa('t1')).porVariavel).toEqual({ ARI: { natureza: 'POLITICA', opcao: 'BZ1770' } })
    respostas.orcamentista_natureza_da_variavel = { data: [L('PVC', 'ARI', 'POLITICA', 'BZ1770'), L('ALUMINIO', 'ARI', 'POLITICA', 'X')], error: null }
    expect((await lerPoliticaDaEmpresa('t1')).porVariavel).toEqual({})
})
it('a tabela vazia para a empresa é "nada definido" — os campos de antes não são lidos', async () => {
    respostas.orcamentista_natureza_da_variavel = { data: [], error: null }
    respostas.orcamentista_esquadrias_base = { data: { tenant_id: 't1', usa_arremate_interno: true, guarnicao_interna: 'BZ1770' }, error: null }
    expect(await lerPoliticaDaEmpresa('t1', 'PVC')).toEqual({ porVariavel: {} })
})
it('SEM a tabela (42P01/PGRST205): o caminho de antes, pelos campos', async () => {
    for (const code of ['42P01', 'PGRST205']) {
        respostas.orcamentista_natureza_da_variavel = { data: null, error: { code, message: 'x' } }
        respostas.orcamentista_esquadrias_base = { data: { tenant_id: 't1', usa_arremate_interno: true, guarnicao_interna: 'BZ1770' }, error: null }
        const p = await lerPoliticaDaEmpresa('t1', 'PVC')
        expect(p.porVariavel).toBeUndefined()
        expect(p).toEqual({ usa_arremate_interno: true, guarnicao_interna: 'BZ1770' })
    }
})
it('outro erro na natureza estoura — nunca vira política vazia nem o caminho de antes', async () => {
    respostas.orcamentista_natureza_da_variavel = { data: null, error: { code: '42501', message: 'x' } }
    await expect(lerPoliticaDaEmpresa('t1', 'PVC')).rejects.toThrow('orcamentista_natureza_da_variavel: 42501')
})

it('0064: a linha com formato (RD/RT) vai em porFormato, e a da família inteira continua em porVariavel', async () => {
    const F = (v: string, formato: string, op: string) => ({ ...L('PVC', v, 'POLITICA', op), formato })
    respostas.orcamentista_natureza_da_variavel = { data: [L('PVC', 'RD', 'CALCULO', null), F('RD', 'janela correr', '14545'), L('PVC', 'ARI', 'POLITICA', 'BZ1770')], error: null }
    const p = await lerPoliticaDaEmpresa('t1', 'PVC')
    expect(p.porVariavel?.RD).toEqual({ natureza: 'CALCULO', opcao: null })
    expect(p.porFormato).toEqual({ 'janela correr': { RD: { natureza: 'POLITICA', opcao: '14545' } } })
})

it('0064: as descrições reais das DP-12/DP-17 são "janela correr" e as das DP-69/DP-73 "porta correr" (o formato que a política da roldana usa)', async () => {
    const { formatoDoGrupo } = await import('@/lib/atendimentos-ia/natureza-da-variavel')
    const { grupoDaTipologia } = await import('@/lib/atendimentos-ia/vidro-padrao')
    const f = (descricao: string) => formatoDoGrupo(grupoDaTipologia({ descricao, tipo: 'Correr', linha: 'PVC WOLFF EUROPA 42' }))
    expect(f('JANELA DE CORRER 03 FOLHAS MÓVEIS COM PERSIANA | 02 VIDROS - 01 TELA | EUROPA 42')).toBe('janela correr')
    expect(f('JANELA DE CORRER 03 FOLHAS MÓVEIS | 02 VIDROS - 01 TELA | EUROPA 42')).toBe('janela correr')
    expect(f('PORTA DE CORRER 04 FOLHAS MÓVEIS | TRILHO PVC EMBUTIDO | EUROPA 42')).toBe('porta correr')
    expect(f('PORTA DE CORRER 03 FOLHAS MÓVEIS COM PERSIANA | 02 VIDROS - 01 TELA | EUROPA 42')).toBe('porta correr')
})
