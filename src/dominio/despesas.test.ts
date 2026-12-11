import { describe, expect, it } from 'vitest'
import { agruparPorMes, cancelarDespesa, despesaParaForm, formDespesaVazio, formParaDespesa, type Despesa } from './despesas'

function despesa(parcial: Partial<Despesa>): Despesa {
  return {
    id: crypto.randomUUID(),
    criado_em: '2026-12-11T12:00:00.000Z',
    atualizado_em: '2026-12-11T12:00:00.000Z',
    registrado_por: 'Bruno',
    data: '2026-12-01',
    valor: 10_000,
    categoria: 'Outros',
    mesesRateio: 1,
    situacao: 'ok',
    ...parcial,
  }
}

describe('formParaDespesa', () => {
  it('rateio padrão é 1 mês (tudo no mês)', () => {
    const form = { ...formDespesaVazio('2026-12-11', 'carro-1'), valor: '1.234,56', categoria: 'IPVA' as const }
    expect(formParaDespesa(form)).toEqual({
      ok: true,
      dados: {
        veiculoId: 'carro-1',
        data: '2026-12-11',
        valor: 123_456,
        categoria: 'IPVA',
        mesesRateio: 1,
        origem: 'manual',
        situacao: 'ok',
      },
    })
  })

  it('despesa geral fica sem veiculoId', () => {
    const form = { ...formDespesaVazio('2026-12-11'), valor: '50', categoria: 'Taxa da gestora' as const }
    const r = formParaDespesa(form)
    expect(r.ok && r.dados.veiculoId).toBeUndefined()
  })

  it('exige valor positivo e categoria', () => {
    const r = formParaDespesa({ ...formDespesaVazio('2026-12-11'), valor: '0' })
    expect(r.ok === false && Object.keys(r.erros).sort()).toEqual(['categoria', 'valor'])
  })

  it('ida e volta pelo formulário', () => {
    const d = despesa({ veiculoId: 'v', dataPagamento: '2026-12-05', descricao: 'IPVA 2027', mesesRateio: 12, categoria: 'IPVA', origem: 'manual' })
    const r = formParaDespesa(despesaParaForm(d), d)
    expect(r.ok && r.dados).toEqual({
      veiculoId: 'v', data: d.data, dataPagamento: '2026-12-05', valor: d.valor, categoria: 'IPVA',
      mesesRateio: 12, descricao: 'IPVA 2027', origem: 'manual', situacao: 'ok',
    })
  })
})

describe('cancelarDespesa', () => {
  it('cancela com motivo e não apaga', () => {
    const d = despesa({})
    const c = cancelarDespesa(d, 'lançada em duplicidade', 'Marcio', new Date('2026-12-12T10:00:00Z'))
    expect(c.situacao).toBe('cancelada')
    expect(c.motivoCancelamento).toBe('lançada em duplicidade')
    expect(c.canceladaEm).toBe('2026-12-12T10:00:00.000Z')
    expect(c.registrado_por).toBe('Marcio')
    expect(c.valor).toBe(d.valor)
  })

  it('exige motivo', () => {
    expect(() => cancelarDespesa(despesa({}), '  ', 'Bruno')).toThrow()
  })
})

describe('agruparPorMes', () => {
  it('agrupa e soma sem as canceladas', () => {
    const grupos = agruparPorMes([
      despesa({ data: '2026-11-20', valor: 1000 }),
      despesa({ data: '2026-12-01', valor: 2000 }),
      despesa({ data: '2026-12-05', valor: 3000 }),
      despesa({ data: '2026-12-06', valor: 9999, situacao: 'cancelada' }),
    ])
    expect(grupos.map((g) => [g.mes, g.total, g.despesas.length])).toEqual([
      ['2026-12', 5000, 3],
      ['2026-11', 1000, 1],
    ])
  })
})
