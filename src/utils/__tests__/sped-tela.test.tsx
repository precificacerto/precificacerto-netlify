/**
 * A TELA Fiscal › SPED (dono do produto, 29/12/2026): as pendências do mês aparecem com o lugar de preencher e travam o "Gerar arquivo"; o mês
 * fechado mostra quem fechou e o "Reabrir" só se habilita para o administrador; o aviso diz que as saídas e a apuração são da contabilidade.
 * Dados fictícios.
 */
import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { SaidasNoEstoque, TelaDoSped, type EstadoDoSped } from '@/page-parts/fiscal/sped.component'
import type { ItemDaSaidaNaTela } from '@/lib/estoque/saidas-no-estoque'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(window, 'matchMedia', { writable: true, value: (q: string) => ({ matches: false, media: q, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) })

const configuracao: EstadoDoSped['configuracao'] = {
    perfil: 'A', leiauteBlocoK: '1', indAtiv: '0', clasEstabInd: '00', codMun: '3550308', fantasia: 'Ficticia', inscricaoMunicipal: null, inscricaoEstadual: '110042490114',
    inventarioMes: 2, inventarioMotivo: '01', contaContabilEstoque: '1.1.3.01',
    contador: { nome: 'Contadora Ficticia', cpf: '52998224725', crc: 'SP1', cnpj: null, cep: null, endereco: null, numero: null, complemento: null, bairro: null, fone: null, email: 'c@exemplo.com.br', codMun: '3550308' },
}
const estado = (o: Partial<EstadoDoSped>): EstadoDoSped => ({
    competencia: '2026-11', configuracao, fechamentos: [], historico: [], podeReabrir: false,
    pendencias: { faltas: [], avisos: [], itens: [{ id: 'i1', descricao: 'PERFIL FICTICIO', unidade: 'BR', tipo: null, ncm: null }] }, ...o,
})
async function montar(el: React.ReactElement) {
    const host = document.createElement('div'); document.body.appendChild(host)
    const root = createRoot(host)
    // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
    await act(async () => { root.render(el) })
    return { host, root }
}
const nada = (): void => undefined
const props = { erro: null as string | null, podeEditar: true, ocupado: false, competencia: '2026-11', onCompetencia: nada, onGerar: jest.fn(), onFechar: jest.fn(), onReabrir: nada, onSalvarConfiguracao: nada, onItem: nada }
const botao = (host: HTMLElement, texto: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === texto) as HTMLButtonElement

describe('a tela do SPED', () => {
    it('as pendências aparecem com o lugar de preencher e o "Gerar arquivo" fica desabilitado', async () => {
        const falta = { registro: 'K200', campo: 'QTD', oQue: 'o mês 11/2026 não está fechado: o K200 é o saldo congelado no fechamento', onde: 'Fiscal › SPED › Fechar o mês' }
        const { host } = await montar(<TelaDoSped {...props} estado={estado({ pendencias: { faltas: [falta], avisos: [], itens: [] } })} />)
        expect(host.textContent).toContain(falta.oQue)
        expect(host.textContent).toContain(falta.onde)
        expect(host.textContent).toContain('1 pendência(s): o arquivo não sai até resolver')
        expect(botao(host, 'Gerar arquivo').disabled).toBe(true)
    })

    it('sem pendência, gera com a finalidade escolhida (0 original)', async () => {
        const onGerar = jest.fn()
        const { host } = await montar(<TelaDoSped {...props} onGerar={onGerar} estado={estado({})} />)
        expect(host.textContent).toContain('Nada falta: o arquivo pode ser gerado.')
        // eslint-disable-next-line testing-library/no-unnecessary-act -- clique fora da Testing Library
        await act(async () => { botao(host, 'Gerar arquivo').click() })
        expect(onGerar).toHaveBeenCalledWith('0')
    })

    it('o mês fechado mostra quem fechou; o "Reabrir" só se habilita para o administrador', async () => {
        const fechado: EstadoDoSped['fechamentos'][number] = { id: 'f1', competencia: '2026-11', fechadoEm: '2026-12-02T13:00:00Z', fechadoPor: 'Admin Ficticio', reabertoEm: null, reabertoPor: null, motivo: null, itens: 2 }
        const comum = await montar(<TelaDoSped {...props} estado={estado({ fechamentos: [fechado], podeReabrir: false })} />)
        expect(comum.host.textContent).toContain('por Admin Ficticio · 2 item(ns) congelado(s)')
        expect(botao(comum.host, 'Reabrir o mês').disabled).toBe(true)
        expect(comum.host.textContent).toContain('Só o administrador da empresa reabre.')
        const admin = await montar(<TelaDoSped {...props} estado={estado({ fechamentos: [fechado], podeReabrir: true })} />)
        expect(botao(admin.host, 'Reabrir o mês').disabled).toBe(false)
    })

    it('o mês aberto oferece "Fechar o mês"', async () => {
        const onFechar = jest.fn()
        const { host } = await montar(<TelaDoSped {...props} onFechar={onFechar} estado={estado({})} />)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- clique fora da Testing Library
        await act(async () => { botao(host, 'Fechar o mês').click() })
        expect(onFechar).toHaveBeenCalledTimes(1)
    })

    it('o aviso diz que o sistema não emite NF-e e que as saídas entram por "Importar XML de saída"', async () => {
        const { host } = await montar(<TelaDoSped {...props} estado={estado({})} />)
        expect(host.textContent).toContain('O sistema não emite NF-e')
        expect(host.textContent).toContain('Importar XML de saída')
    })

    it('as saídas do mês: a lista, "Não houve saídas neste mês" (só sem nota) e o resultado da importação com o motivo', async () => {
        const onDeclarar = jest.fn()
        const vazio = await montar(<TelaDoSped {...props} onDeclararSemSaidas={onDeclarar} estado={estado({ saidas: { saidas: [], semSaidas: null } })} />)
        // eslint-disable-next-line testing-library/no-unnecessary-act -- clique fora da Testing Library
        await act(async () => { botao(vazio.host, 'Não houve saídas neste mês').click() })
        expect(onDeclarar).toHaveBeenCalledWith(true)
        const saida = { id: 's1', chave: '3'.repeat(44), numero: '501', serie: '1', emitidaEm: '2026-11-21', valorTotal: 3150, importadaEm: '2026-12-02T13:00:00Z', importadaPor: 'Admin Ficticio', destinatario: 'CLIENTE FICTICIO LTDA' }
        const com = await montar(<TelaDoSped {...props} estado={estado({ saidas: { saidas: [saida], semSaidas: null } })}
            importacao={[{ nome: 'outra.xml', status: 'RECUSADA', motivo: 'a NF-e 9-1 é de outro emitente' }]} />)
        expect(com.host.textContent).toContain('CLIENTE FICTICIO LTDA')
        expect(com.host.textContent).toContain('Recusadaoutra.xml: a NF-e 9-1 é de outro emitente')
        expect(botao(com.host, 'Não houve saídas neste mês')).toBeUndefined()
        const declarado = await montar(<TelaDoSped {...props} onDeclararSemSaidas={onDeclarar} estado={estado({ saidas: { saidas: [], semSaidas: { por: 'Admin Ficticio', em: '2026-12-02T13:00:00Z' } } })} />)
        expect(declarado.host.textContent).toContain('Declarado: não houve saídas em 11/2026')
        // eslint-disable-next-line testing-library/no-unnecessary-act -- clique fora da Testing Library
        await act(async () => { botao(declarado.host, 'Desfazer a declaração').click() })
        expect(onDeclarar).toHaveBeenLastCalledWith(false)
    })

    it('a configuração pergunta cada campo do 1010 com a explicação e marca o que está sem resposta (nenhum padrão)', async () => {
        const { host } = await montar(<TelaDoSped {...props} estado={estado({ configuracao: { ...configuracao, bloco1: { indExp: 'N' } } })} />)
        const aba = [...host.querySelectorAll('[role="tab"]')].find((t) => t.textContent === 'Configuração do arquivo') as HTMLElement
        // eslint-disable-next-line testing-library/no-unnecessary-act -- clique fora da Testing Library
        await act(async () => { aba.click() })
        const bloco = host.querySelector('[data-perguntas-1010]') as HTMLElement
        expect(bloco.textContent).toContain('Houve averbação (conclusão) de exportação no período?')
        expect(bloco.textContent).toContain('Só estabelecimentos de Pernambuco')
        expect(bloco.textContent?.match(/sem resposta/g)).toHaveLength(12)
        expect(host.querySelector('[data-apuracao-config]')?.textContent).toContain('Saldo credor de ICMS transportado')
    })

    describe('os itens das saídas no estoque (31/12/2026)', () => {
        const nota = { numero: '502', serie: '1', chave: '3'.repeat(44), data: '2026-11-21' }
        const item = (o: Partial<ItemDaSaidaNaTela>): ItemDaSaidaNaTela => ({ notaId: 'n1', nota, nItem: 1, codigo: 'J-1', descricao: 'JANELA FICTICIA', quantidade: 2, unidade: 'UN',
            situacao: 'PENDENTE', classe: null, item: null, quantidadeNoEstoque: null, motivo: null, ...o })
        const estoque = [{ id: 'i-merc', descricao: 'MERCADORIA FICTICIA', unidadeEstoque: 'UN' }]
        it('cada item com a situação: baixado (o item e a quantidade), não baixa (a classe), pendente com o motivo; o "Salvar" só com a classe', async () => {
            const onClassificar = jest.fn()
            const itens = [
                item({ situacao: 'NAO_BAIXA', classe: 'OBRA' }),
                item({ nItem: 2, codigo: 'MERC-9', descricao: 'MERCADORIA FICTICIA', quantidade: 12, situacao: 'BAIXADO', classe: 'ESTOQUE', item: { id: 'i-merc', descricao: 'MERCADORIA FICTICIA', unidade: 'UN' }, quantidadeNoEstoque: 12 }),
                item({ nItem: 3, codigo: 'FRETE', descricao: 'FRETE FICTICIO', motivo: 'o código FRETE ("FRETE FICTICIO") não está classificado: diga se é mercadoria do estoque, produto da obra ou se não controla estoque' }),
            ]
            const { host } = await montar(<SaidasNoEstoque competencia="2026-11" dados={{ itens, estoque }} podeEditar ocupado={false} resultado={null} onClassificar={onClassificar} onAplicar={nada} />)
            const t = host.textContent!.replace(/\u00a0/g, ' ')
            expect(t).toContain('Itens das saídas de 11/2026 no estoque')
            expect(t).toContain('1 pendente(s): o SPED e o fechamento esperam')
            expect(t).toContain('Não baixaProduto da obra')
            expect(t).toContain('Baixado do estoqueMercadoria do estoque · MERCADORIA FICTICIA: 12 UN')
            expect(t).toContain('o código FRETE ("FRETE FICTICIO") não está classificado')
            expect(t).toContain('já baixam na finalização da produção')
            expect(botao(host, 'Salvar').disabled).toBe(true)
            expect(onClassificar).not.toHaveBeenCalled()
        })
        it('o pendente já classificado (sem saldo, por exemplo) salva de novo com a classe e o item; o resultado de cada item aparece', async () => {
            const onClassificar = jest.fn()
            const itens = [item({ codigo: 'MERC-9', descricao: 'MERCADORIA FICTICIA', classe: 'ESTOQUE', item: { id: 'i-merc', descricao: 'MERCADORIA FICTICIA', unidade: 'UN' }, motivo: 'Saldo insuficiente: faltam 2 UN.' })]
            const resultado = [{ nota: '502-1', nItem: 1, codigo: 'MERC-9', status: 'PENDENTE' as const, motivo: 'Saldo insuficiente: faltam 2 UN.' }]
            const { host } = await montar(<SaidasNoEstoque competencia="2026-11" dados={{ itens, estoque }} podeEditar ocupado={false} resultado={resultado} onClassificar={onClassificar} onAplicar={nada} />)
            expect(host.querySelector('[data-resultado-do-estoque]')!.textContent).toContain('PendenteNF-e 502-1, item 1 (código MERC-9): Saldo insuficiente: faltam 2 UN.')
            // eslint-disable-next-line testing-library/no-unnecessary-act -- é createRoot do React, não util da Testing Library
            await act(async () => { botao(host, 'Salvar').click() })
            expect(onClassificar).toHaveBeenCalledWith({ codigo: 'MERC-9', classe: 'ESTOQUE', itemId: 'i-merc', descricao: 'MERCADORIA FICTICIA' })
        })
        it('sem a migração, o aviso da rota no lugar da tabela', async () => {
            const { host } = await montar(<SaidasNoEstoque competencia="2026-11" dados={{ erro: 'As saídas no estoque ainda não estão no banco (migração 20261231000100…' }} podeEditar ocupado={false} resultado={null} />)
            expect(host.textContent).toContain('migração 20261231000100')
        })
    })
})
