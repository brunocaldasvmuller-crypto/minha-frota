import { describe, expect, it } from 'vitest'
import type { Cobranca, Pagamento } from './contratos'
import type { Despesa } from './despesas'
import type { Relatorio } from './relatorios'
import { despesasPorCategoria, fluxoDeCaixa, inadimplencia, MANUTENCOES_GESTORA } from './relatoriosAmpliados'
import type { Veiculo } from './veiculos'

const base = { criado_em: '', atualizado_em: '', registrado_por: 'Bruno' as const }
const relatorio: Relatorio = {
  ...base, id: 'r', dataPagamento: '2026-10-02', situacao: 'ok', totalManutencoes: 24_000, totalLiquido: 166_000,
  itens: [
    { veiculoId: 'onix', idGestora: '237', diarias: 7, valorSemanal: 65_000, statusVeiculo: '', statusLocacao: '', subtotalManutencoes: 24_000, liquido: 41_000,
      manutencoes: [{ idGestora: '237', numero: '1', vencimento: '2026-09-28', pagamento: '2026-10-02', descricao: 'TROCA DA BATERIA', valor: 24_000 }] },
    { veiculoId: 'argo', idGestora: '314', diarias: 7, valorSemanal: 125_000, statusVeiculo: '', statusLocacao: '', subtotalManutencoes: 0, liquido: 125_000, manutencoes: [] },
  ],
} as Relatorio
const despesa = (extra: Partial<Despesa>): Despesa => ({ ...base, id: 'd', data: '2026-10-05', valor: 10_000, categoria: 'Outros', mesesRateio: 1, situacao: 'ok', ...extra }) as Despesa
const onix: Veiculo = {
  ...base, id: 'onix', placa: 'CCC3C33', marca: 'GM', modelo: 'ONIX PLUS', dataAquisicao: '2026-09-10', valorAquisicao: 8_000_000, custosIniciais: 50_000,
  financiamento: { entrada: 3_000_000, parcelas: 48, valorParcela: 150_000, primeiraParcela: '2026-10-10' }, administracao: 'gestora', situacao: 'ativo',
} as Veiculo

describe('despesas por categoria', () => {
  it('soma pela data de pagamento e inclui as manutenções da gestora', () => {
    const r = despesasPorCategoria(
      [despesa({ categoria: 'IPVA', valor: 300_000, veiculoId: 'onix' }), despesa({ id: 'x', valor: 5_000, situacao: 'cancelada' }), despesa({ id: 'y', categoria: 'Seguro', valor: 200_000, data: '2026-09-01', dataPagamento: '2026-10-01' })],
      [relatorio],
      '2026-10-01',
      '2026-10-31',
    )
    expect(r).toEqual([
      { categoria: 'IPVA', valor: 300_000, quantidade: 1 },
      { categoria: 'Seguro', valor: 200_000, quantidade: 1 },
      { categoria: MANUTENCOES_GESTORA, valor: 24_000, quantidade: 1 },
    ])
    expect(despesasPorCategoria([despesa({ categoria: 'IPVA', veiculoId: 'argo' })], [relatorio], '2026-10-01', '2026-10-31', 'onix')).toEqual([
      { categoria: MANUTENCOES_GESTORA, valor: 24_000, quantidade: 1 },
    ])
  })
})

describe('fluxo de caixa', () => {
  it('12 meses realizados + 3 previstos, batendo com os lançamentos', () => {
    const f = fluxoDeCaixa({ veiculos: [onix], relatorios: [relatorio], despesas: [despesa({ valor: 10_000 })], hoje: '2026-12-11' })
    expect(f.length).toBe(15)
    expect(f[0]?.mes).toBe('2026-01')
    expect(f.at(-1)?.mes).toBe('2027-03')
    const set = f.find((l) => l.mes === '2026-09')!
    expect(set.compras).toBe(3_050_000)
    const out = f.find((l) => l.mes === '2026-10')!
    expect([out.gestora, out.despesas, out.parcelas, out.saldo]).toEqual([166_000, 10_000, 150_000, 6_000])
    const dez = f.find((l) => l.mes === '2026-12')!
    expect(dez.parcelas).toBe(150_000) // 10/12 já venceu
    const jan = f.find((l) => l.mes === '2027-01')!
    expect([jan.previsto, jan.parcelas, jan.gestora]).toEqual([true, 150_000, 0])
    expect(f.at(-1)!.acumulado).toBe(f.reduce((s, l) => s + l.saldo, 0))
  })

  it('previstos: vencimento com valor e cobrança em aberto', () => {
    const cob = { ...base, id: 'c', contratoId: 'k', motoristaId: 'm', veiculoId: 'v', inicio: '2027-01-04', fim: '2027-01-10', dias: 7, diasCiclo: 7, valor: 65_000, vencimento: '2027-01-04', situacao: 'ok' } as Cobranca
    const f = fluxoDeCaixa({
      veiculos: [], relatorios: [], despesas: [], hoje: '2026-12-11', cobrancas: [cob],
      vencimentos: [{ ...base, id: 'v', tipo: 'IPVA', vencimento: '2027-01-20', valor: 300_000, situacao: 'ok' } as never],
    })
    const jan = f.find((l) => l.mes === '2027-01')!
    expect([jan.direto, jan.despesas, jan.saldo]).toEqual([65_000, 300_000, -235_000])
  })
})

describe('inadimplência', () => {
  it('saldo vencido, dias de atraso e perdidas', () => {
    const cob = (id: string, vencimento: string, extra: Partial<Cobranca> = {}) =>
      ({ ...base, id, contratoId: 'k', motoristaId: 'm', veiculoId: 'v', inicio: vencimento, fim: vencimento, dias: 7, diasCiclo: 7, valor: 65_000, vencimento, situacao: 'ok', ...extra }) as Cobranca
    const pg = { ...base, id: 'p', motoristaId: 'm', data: '2026-12-02', valor: 35_000, origem: 'dinheiro', aplicacoes: [{ cobrancaId: 'a', valor: 35_000 }], situacao: 'ok' } as Pagamento
    expect(inadimplencia([cob('a', '2026-12-01'), cob('b', '2026-12-08'), cob('c', '2026-11-01', { perdida: true })], [pg], '2026-12-11', 1)).toEqual([
      { motoristaId: 'm', vencido: 30_000 + 65_000, diasAtraso: 10, cobrancasVencidas: 2, perdido: 65_000 },
    ])
  })
})
