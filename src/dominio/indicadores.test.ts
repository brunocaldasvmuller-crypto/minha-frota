import { describe, expect, it } from 'vitest'
import type { Despesa } from './despesas'
import {
  despesasNoPeriodo,
  faltaRelatorioDaSemana,
  indicadoresCarro,
  moverPeriodo,
  payback,
  periodoAno,
  periodoMes,
  periodoSemana,
  periodoTudo,
  resumoCartaoCarro,
  retornoDesdeCompra,
  parcelasNoPeriodo,
  somarIndicadores,
  type Contexto,
} from './indicadores'
import type { ItemRelatorio, Relatorio } from './relatorios'
import type { Veiculo } from './veiculos'

const base = { criado_em: '', atualizado_em: '', registrado_por: 'Bruno' as const }

function carro(id: string, extra: Partial<Veiculo> = {}): Veiculo {
  return {
    ...base, id, placa: id.toUpperCase(), marca: 'GM', modelo: 'ONIX', dataAquisicao: '2026-01-01',
    valorAquisicao: 8_000_000, custosIniciais: 0, administracao: 'gestora', situacao: 'ativo', ...extra,
  }
}

function item(veiculoId: string, extra: Partial<ItemRelatorio> = {}): ItemRelatorio {
  const valorSemanal = extra.valorSemanal ?? 65_000
  const sub = extra.subtotalManutencoes ?? 0
  return {
    veiculoId, idGestora: '1', diarias: 7, valorSemanal, statusVeiculo: '', statusLocacao: '',
    manutencoes: [], subtotalManutencoes: sub, liquido: (extra.valorConsiderado ?? valorSemanal) - sub, ...extra,
  }
}

function relatorio(data: string, itens: ItemRelatorio[]): Relatorio {
  return {
    ...base, id: `r-${data}`, dataPagamento: data, itens, situacao: 'ok',
    totalManutencoes: itens.reduce((s, i) => s + i.subtotalManutencoes, 0),
    totalLiquido: itens.reduce((s, i) => s + i.liquido, 0),
  }
}

function despesa(extra: Partial<Despesa>): Despesa {
  return { ...base, id: Math.random().toString(), data: '2026-10-01', valor: 0, categoria: 'Outros', mesesRateio: 1, situacao: 'ok', ...extra }
}

describe('períodos', () => {
  it('semana de segunda a domingo, mês, ano e navegação', () => {
    expect(periodoSemana('2026-10-02')).toMatchObject({ inicio: '2026-09-28', fim: '2026-10-04' })
    expect(periodoSemana('2026-10-04')).toMatchObject({ inicio: '2026-09-28', fim: '2026-10-04' })
    expect(periodoMes('2026-02-15')).toMatchObject({ inicio: '2026-02-01', fim: '2026-02-28' })
    expect(periodoAno('2026-05-01')).toMatchObject({ inicio: '2026-01-01', fim: '2026-12-31' })
    expect(moverPeriodo(periodoMes('2026-01-10'), -1)).toMatchObject({ inicio: '2025-12-01', fim: '2025-12-31' })
    expect(moverPeriodo(periodoSemana('2026-10-02'), 1)).toMatchObject({ inicio: '2026-10-05' })
  })
})

describe('indicadores da semana (teste do CLAUDE.md)', () => {
  it('Onix 650, manutenção 240, 7 diárias → bruto 650, líquido 410, ocupação 100%', () => {
    const onix = carro('onix')
    const ctx: Contexto = {
      veiculos: [onix], despesas: [], hoje: '2026-10-10',
      relatorios: [relatorio('2026-10-02', [item('onix', { subtotalManutencoes: 24_000 })])],
    }
    const ind = indicadoresCarro(onix, periodoSemana('2026-10-02'), ctx)
    expect(ind.bruto).toBe(65_000)
    expect(ind.receita).toBe(41_000)
    expect(ind.manutencoesGestora).toBe(24_000)
    expect(ind.ocupacao).toBe(1)
    expect(ind.depreciacao).toBeNull()
  })

  it('semana parcial usa o valor considerado pela gestora no bruto', () => {
    const argo = carro('argo')
    const ctx: Contexto = {
      veiculos: [argo], despesas: [], hoje: '2026-10-10',
      relatorios: [relatorio('2026-09-25', [item('argo', { diarias: 5, valorConsiderado: 43_571 })])],
    }
    const ind = indicadoresCarro(argo, periodoSemana('2026-09-25'), ctx)
    expect(ind.bruto).toBe(43_571)
    expect(ind.receita).toBe(43_571)
    expect(ind.ocupacao).toBeCloseTo(5 / 7)
  })

  it('relatório cancelado não conta', () => {
    const onix = carro('onix')
    const r = { ...relatorio('2026-10-02', [item('onix')]), situacao: 'cancelado' as const }
    const ind = indicadoresCarro(onix, periodoSemana('2026-10-02'), { veiculos: [onix], despesas: [], relatorios: [r], hoje: '2026-10-10' })
    expect(ind.receita).toBe(0)
    expect(ind.ocupacao).toBeNull()
  })
})

describe('despesas próprias espalhadas por dia', () => {
  const a = carro('a')
  const b = carro('b')

  it('despesa do carro em 12 meses: um mês de 31 dias recebe 31/365', () => {
    const ipva = despesa({ veiculoId: 'a', data: '2026-01-01', valor: 365_000, mesesRateio: 12, categoria: 'IPVA' })
    expect(despesasNoPeriodo(a, periodoMes('2026-01-15'), [ipva], [a, b], '2026-12-31')).toBeCloseTo(31_000)
  })

  it('só conta até hoje', () => {
    const d = despesa({ veiculoId: 'a', data: '2026-10-01', valor: 31_000 })
    expect(despesasNoPeriodo(a, periodoMes('2026-10-01'), [d], [a], '2026-10-10')).toBeCloseTo(10_000)
  })

  it('despesa geral é dividida entre os carros na frota em cada dia', () => {
    const geral = despesa({ data: '2026-10-01', valor: 62_000 })
    const p = periodoMes('2026-10-01')
    expect(despesasNoPeriodo(a, p, [geral], [a, b], '2026-12-31')).toBeCloseTo(31_000)
    // b entrou no dia 17: até o dia 16 a paga tudo sozinho
    const b2 = carro('b', { dataAquisicao: '2026-10-17' })
    expect(despesasNoPeriodo(a, p, [geral], [a, b2], '2026-12-31')).toBeCloseTo(2_000 * 16 + 1_000 * 15)
    expect(despesasNoPeriodo(b2, p, [geral], [a, b2], '2026-12-31')).toBeCloseTo(1_000 * 15)
  })

  it('parcela do financiamento e despesas canceladas não entram', () => {
    const ds = [
      despesa({ veiculoId: 'a', valor: 100_000, categoria: 'Parcela do financiamento' }),
      despesa({ veiculoId: 'a', valor: 50_000, situacao: 'cancelada' }),
    ]
    expect(despesasNoPeriodo(a, periodoMes('2026-10-01'), ds, [a], '2026-12-31')).toBe(0)
  })
})

describe('resultado, depreciação e soma da frota', () => {
  it('resultado = receita − despesas; lucro = resultado − depreciação', () => {
    const v = carro('v', { valorAquisicao: 7_300_000, residualEstimado: 0, vidaUtilMeses: 12, dataAquisicao: '2026-01-01' })
    const ctx: Contexto = {
      veiculos: [v], hoje: '2026-12-31',
      relatorios: [relatorio('2026-10-02', [item('v')])],
      despesas: [despesa({ veiculoId: 'v', data: '2026-10-01', valor: 31_000 })],
    }
    const ind = indicadoresCarro(v, periodoMes('2026-10-01'), ctx)
    expect(ind.resultado).toBeCloseTo(65_000 - 31_000)
    expect(ind.depreciacao).toBeCloseTo(20_000 * 31)
    expect(ind.lucro).toBeCloseTo(34_000 - 620_000)
    const total = somarIndicadores([ind, ind])
    expect(total.resultado).toBeCloseTo(68_000)
    expect(total.ocupacao).toBe(1)
  })
})

describe('retorno desde a compra', () => {
  it('(resultado − juros pagos + valor de mercado − investimento) ÷ investimento', () => {
    const v = carro('v', {
      dataAquisicao: '2026-01-01', valorAquisicao: 6_000_000, custosIniciais: 0, valorMercado: 5_500_000,
      financiamento: { entrada: 2_000_000, parcelas: 10, valorParcela: 500_000, primeiraParcela: '2026-02-01' },
    })
    // financiado 40.000, parcelas 50.000 → juros totais 10.000; em 15/06 venceram 5 parcelas → juros pagos 5.000
    const ctx: Contexto = { veiculos: [v], despesas: [], hoje: '2026-06-15', relatorios: [relatorio('2026-03-06', [item('v', { valorSemanal: 1_000_000 })])] }
    const r = retornoDesdeCompra(v, ctx)!
    expect(r.jurosPagos).toBe(500_000)
    expect(r.retorno).toBeCloseTo((1_000_000 - 500_000 + 5_500_000 - 6_000_000) / 6_000_000)
  })

  it('sem valor de mercado não calcula', () => {
    expect(retornoDesdeCompra(carro('v'), { veiculos: [], despesas: [], relatorios: [], hoje: '2026-06-15' })).toBeNull()
  })
})

describe('payback', () => {
  it('à vista: semanas até o caixa acumulado ficar ≥ 0', () => {
    const v = carro('v', { dataAquisicao: '2026-01-02', valorAquisicao: 130_000 })
    const relatorios = ['2026-01-09', '2026-01-16', '2026-01-23'].map((d) => relatorio(d, [item('v')]))
    const pb = payback(v, { veiculos: [v], despesas: [], relatorios, hoje: '2026-02-01' })
    expect(pb).toMatchObject({ estimado: false, pagoEm: '2026-01-16', semanas: 2, caixaAtual: 65_000 })
  })

  it('ainda não se pagou: estima pela média das últimas 8 semanas', () => {
    const v = carro('v', { dataAquisicao: '2026-08-01', valorAquisicao: 5_000_000 })
    const relatorios = Array.from({ length: 8 }, (_, i) => relatorio(`2026-09-${String(4 + 7 * (i % 4)).padStart(2, '0')}`, [item('v')]))
      .slice(0, 4)
      .concat(['2026-10-02', '2026-10-09', '2026-10-16', '2026-10-23'].map((d) => relatorio(d, [item('v')])))
    const pb = payback(v, { veiculos: [v], despesas: [], relatorios, hoje: '2026-10-25' })
    expect(pb.estimado).toBe(true)
    expect(pb.caixaAtual).toBe(-5_000_000 + 8 * 65_000)
    expect(pb.mediaSemanal).toBeCloseTo(65_000)
    // 12 semanas até hoje + 4.480.000 / 65.000 → 69 semanas
    expect(pb.semanas).toBe(13 + 69)
  })

  it('parcelas pagas e despesas entram no caixa', () => {
    const v = carro('v', {
      dataAquisicao: '2026-01-01', valorAquisicao: 1_000_000,
      financiamento: { entrada: 100_000, parcelas: 10, valorParcela: 100_000, primeiraParcela: '2026-02-01' },
    })
    const despesas = [despesa({ veiculoId: 'v', data: '2026-01-10', valor: 50_000 })]
    const pb = payback(v, { veiculos: [v], despesas, relatorios: [], hoje: '2026-03-15' })
    expect(pb.caixaAtual).toBe(-100_000 - 2 * 100_000 - 50_000)
    expect(pb.semanas).toBeNull()
  })
})

describe('início', () => {
  it('a partir de sexta avisa se falta o relatório da semana', () => {
    expect(faltaRelatorioDaSemana('2026-10-01', [])).toBeNull() // quinta
    expect(faltaRelatorioDaSemana('2026-10-02', [])).toBe('2026-10-02')
    expect(faltaRelatorioDaSemana('2026-10-03', [{ dataPagamento: '2026-10-02', situacao: 'ok' }])).toBeNull()
    expect(faltaRelatorioDaSemana('2026-10-04', [{ dataPagamento: '2026-10-02', situacao: 'cancelado' }])).toBe('2026-10-02')
  })

  it('cartão do carro: líquido de 4 semanas, manutenções do mês e selo', () => {
    const v = carro('v')
    const relatorios = [
      relatorio('2026-09-04', [item('v')]),
      relatorio('2026-09-25', [item('v')]),
      relatorio('2026-10-02', [item('v', { diarias: 5, valorConsiderado: 43_571, subtotalManutencoes: 10_000 })]),
    ]
    const despesas = [despesa({ veiculoId: 'v', data: '2026-10-01', valor: 5_000, categoria: 'Manutenção fora do relatório' })]
    const r = resumoCartaoCarro(v, { veiculos: [v], despesas, relatorios, hoje: '2026-10-05' })
    expect(r).toEqual({ liquido4Semanas: 65_000 + 33_571, manutencoesMes: 15_000, selo: '5 diárias' })
    const semRepasse = resumoCartaoCarro(v, { veiculos: [v], despesas: [], relatorios: [relatorio('2026-10-09', [])], hoje: '2026-10-10' })
    expect(semRepasse.selo).toBe('sem repasse')
  })
})

it('período "desde a compra"', () => {
  expect(periodoTudo('2026-01-01', '2026-10-10')).toEqual({ tipo: 'tudo', inicio: '2026-01-01', fim: '2026-10-10' })
})

describe('resultado menos parcelas', () => {
  const financiado = carro('a', { financiamento: { entrada: 3_000_000, parcelas: 3, valorParcela: 150_000, primeiraParcela: '2026-09-10' } })
  it('conta só as parcelas vencidas no período, até hoje, sem mexer no resultado', () => {
    expect(parcelasNoPeriodo(financiado, periodoMes('2026-10-15'), '2026-10-09')).toBe(0)
    expect(parcelasNoPeriodo(financiado, periodoMes('2026-10-15'), '2026-10-10')).toBe(150_000)
    expect(parcelasNoPeriodo(financiado, periodoAno('2026-12-18'), '2026-12-18')).toBe(450_000)
    expect(parcelasNoPeriodo(financiado, periodoMes('2026-12-18'), '2026-12-18')).toBe(0)
    expect(parcelasNoPeriodo(carro('b'), periodoAno('2026-12-18'), '2026-12-18')).toBe(0)
  })

  it('no carro e no total da frota', () => {
    const ctx: Contexto = { veiculos: [financiado, carro('b')], relatorios: [relatorio('2026-10-02', [item('a'), item('b')])], despesas: [], hoje: '2026-10-31' }
    const lista = ctx.veiculos.map((v) => indicadoresCarro(v, periodoMes('2026-10-31'), ctx))
    expect(lista.map((i) => [i.resultado, i.parcelas, i.resultadoMenosParcelas])).toEqual([[65_000, 150_000, -85_000], [65_000, 0, 65_000]])
    const total = somarIndicadores(lista)
    expect([total.resultado, total.parcelas, total.resultadoMenosParcelas]).toEqual([130_000, 150_000, -20_000])
  })
})
