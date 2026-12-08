import {
  vertentesAtivas,
  rotuloDaVertente,
  minutosMensaisDaVertente,
  temVertenteAlemDaPrincipal,
  rotuloValido,
  ROTULO_PADRAO_DA_PRINCIPAL,
  type MaoDeObraProdutiva,
} from '@/utils/maos-de-obra-produtivas'

const linha = (p: Partial<MaoDeObraProdutiva>): MaoDeObraProdutiva => ({
  id: 'x', tenant_id: 't', nome: 'X', principal: false, ordem: 1,
  funcionarios: 1, horas_mensais_por_funcionario: 100, arquivada_em: null, ...p,
})

describe('a lista das mãos de obra produtivas', () => {
  it('sem linha nenhuma, a principal existe com o rótulo padrão', () => {
    expect(vertentesAtivas([])).toEqual([{ id: null, nome: ROTULO_PADRAO_DA_PRINCIPAL, principal: true }])
  })

  it('a principal renomeada usa o rótulo dela, e tem id nulo (o lançamento dela é sem vertente)', () => {
    const lista = vertentesAtivas([linha({ id: 'p', nome: 'Esquadrias', principal: true, funcionarios: null, horas_mensais_por_funcionario: null })])
    expect(lista).toEqual([{ id: null, nome: 'Esquadrias', principal: true }])
  })

  it('as outras vêm depois, pela ordem, e a arquivada não entra', () => {
    const lista = vertentesAtivas([
      linha({ id: 'v', nome: 'Vidro', ordem: 3 }),
      linha({ id: 'a', nome: 'Alumínio', ordem: 2 }),
      linha({ id: 's', nome: 'Serralheria', ordem: 1, arquivada_em: '2026-12-01' }),
    ])
    expect(lista.map((v) => v.nome)).toEqual([ROTULO_PADRAO_DA_PRINCIPAL, 'Alumínio', 'Vidro'])
  })
})

describe('o rótulo de uma vertente', () => {
  const linhas = [linha({ id: 'a', nome: 'Alumínio' }), linha({ id: 's', nome: 'Serralheria', arquivada_em: '2026-12-01' })]
  it('id nulo é a principal', () => expect(rotuloDaVertente(null, linhas)).toBe(ROTULO_PADRAO_DA_PRINCIPAL))
  it('id da lista é o nome dela', () => expect(rotuloDaVertente('a', linhas)).toBe('Alumínio'))
  it('arquivada se anuncia', () => expect(rotuloDaVertente('s', linhas)).toBe('Serralheria (arquivada)'))
  it('id desconhecido não vira a principal', () => expect(rotuloDaVertente('zz', linhas)).toBe('Mão de obra não encontrada'))
})

describe('os minutos de uma vertente', () => {
  it('funcionários × horas × 60', () => expect(minutosMensaisDaVertente({ funcionarios: 3, horas_mensais_por_funcionario: 176 })).toBe(31680))
  it('sem horas é zero, não um padrão', () => expect(minutosMensaisDaVertente({ funcionarios: 3, horas_mensais_por_funcionario: null })).toBe(0))
  it('sem funcionários é zero', () => expect(minutosMensaisDaVertente({ funcionarios: 0, horas_mensais_por_funcionario: 176 })).toBe(0))
})

describe('perguntar a vertente no lançamento', () => {
  it('só a principal: não pergunta', () => expect(temVertenteAlemDaPrincipal([linha({ principal: true, funcionarios: null, horas_mensais_por_funcionario: null })])).toBe(false))
  it('uma secundária ativa: pergunta', () => expect(temVertenteAlemDaPrincipal([linha({})])).toBe(true))
  it('só secundária arquivada: não pergunta', () => expect(temVertenteAlemDaPrincipal([linha({ arquivada_em: '2026-12-01' })])).toBe(false))
})

describe('a forma do rótulo', () => {
  it('aceita "Alumínio"', () => expect(rotuloValido('Alumínio')).toBe(true))
  it('recusa espaço na ponta', () => expect(rotuloValido(' Alumínio')).toBe(false))
  it('recusa vazio', () => expect(rotuloValido('')).toBe(false))
  it('recusa acima de 60', () => expect(rotuloValido('a'.repeat(61))).toBe(false))
})
