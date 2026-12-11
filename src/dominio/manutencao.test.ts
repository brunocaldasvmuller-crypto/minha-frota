import { describe, expect, it } from 'vitest'
import {
  alertasPlanos,
  despesaDaManutencao,
  historicoManutencao,
  kmAtual,
  pontosKm,
  situacaoPlano,
  tipoDaDescricao,
  type Manutencao,
  type Plano,
} from './manutencao'
import type { Relatorio } from './relatorios'

const base = { criado_em: '', atualizado_em: '', registrado_por: 'Bruno' as const, situacao: 'ok' as const }
const os = (extra: Partial<Manutencao>): Manutencao => ({ ...base, id: 'os1', veiculoId: 'v', tipo: 'Troca de óleo', entrada: '2026-06-01', quemPaga: 'nos', ...extra })

describe('manutenção própria', () => {
  it('fechada com valor e paga por nós vira despesa', () => {
    expect(despesaDaManutencao(os({ valor: 25_000 }))).toBeNull() // sem saída
    expect(despesaDaManutencao(os({ valor: 25_000, saida: '2026-06-02', quemPaga: 'gestora' }))).toBeNull()
    expect(despesaDaManutencao(os({ valor: 25_000, saida: '2026-06-02', descricao: 'óleo 5W30', oficina: 'Auto Center' }))).toEqual({
      veiculoId: 'v', data: '2026-06-02', dataPagamento: '2026-06-02', valor: 25_000, categoria: 'Manutenção fora do relatório',
      descricao: 'Troca de óleo: óleo 5W30 (Auto Center)', origem: 'manutencao', origemId: 'os1',
    })
  })

  it('reconhece o tipo pela descrição da gestora', () => {
    expect(tipoDaDescricao('TROCA DA BATERIA')).toBe('Bateria')
    expect(tipoDaDescricao('50% PASTILHA E DISCO E M.O')).toBe('Freios')
    expect(tipoDaDescricao('TROCA DE ÓLEO E FILTRO')).toBe('Troca de óleo')
    expect(tipoDaDescricao('LAVAGEM')).toBeNull()
  })

  it('histórico junta próprias e da gestora, mais recentes primeiro', () => {
    const rel = {
      ...base, id: 'r1', dataPagamento: '2026-10-02', totalManutencoes: 0, totalLiquido: 0,
      itens: [{ veiculoId: 'v', idGestora: '1', diarias: 7, valorSemanal: 0, statusVeiculo: '', statusLocacao: '', subtotalManutencoes: 0, liquido: 0,
        manutencoes: [{ idGestora: '1', numero: '1', vencimento: '2026-09-28', pagamento: '2026-10-02', descricao: 'TROCA DA BATERIA', valor: 24_000 }] }],
    } as Relatorio
    const h = historicoManutencao('v', [os({ saida: '2026-06-02' }), os({ id: 'x', veiculoId: 'outro' })], [rel])
    expect(h.map((i) => [i.origem, i.data, i.tipo])).toEqual([
      ['gestora', '2026-10-02', 'Bateria'],
      ['propria', '2026-06-02', 'Troca de óleo'],
    ])
  })
})

describe('km', () => {
  it('estima o km atual pela média diária', () => {
    const pontos = pontosKm({ id: 'v', dataAquisicao: '2026-01-01', kmInicial: 10_000 }, [
      { veiculoId: 'v', data: '2026-01-11', km: 12_000 },
      { veiculoId: 'outro', data: '2026-01-05', km: 1 },
      { veiculoId: 'v', data: '2026-01-21', km: 14_000, situacao: 'cancelado' },
    ])
    expect(pontos).toEqual([{ data: '2026-01-01', km: 10_000 }, { data: '2026-01-11', km: 12_000 }])
    expect(kmAtual(pontos, '2026-01-16')).toMatchObject({ km: 13_000, mediaDiaria: 200, estimado: true })
    expect(kmAtual([{ data: '2026-01-01', km: 5 }], '2026-02-01')).toMatchObject({ km: 5, mediaDiaria: null })
    expect(kmAtual([], '2026-02-01')).toBeNull()
  })
})

describe('planos preventivos', () => {
  const plano: Plano = { ...base, id: 'p', veiculoId: 'v', tipo: 'Troca de óleo', intervaloKm: 10_000, intervaloDias: 180 }
  const km = { km: 19_500, mediaDiaria: 100, ultimaLeitura: { data: '2026-03-01', km: 19_500 }, estimado: false }

  it('usa a última execução do mesmo tipo e alerta aos 90%', () => {
    const historico = [{ origem: 'propria' as const, data: '2026-01-01', tipo: 'Troca de óleo' as const, descricao: '', km: 10_000, rota: '' }]
    const s = situacaoPlano(plano, historico, km, '2026-03-01')
    expect(s).toMatchObject({ ultima: { data: '2026-01-01', km: 10_000 }, proximoKm: 20_000, proximaData: '2026-06-30', nivel: 'atencao' })
    expect(s.uso).toBeCloseTo(0.95)
    const [a] = alertasPlanos([{ plano, situacao: s, nome: 'Onix' }])
    expect(a?.texto).toBe('Troca de óleo · Onix: 95% do intervalo (próxima: 20.000 km ou 30/06/2026)')
  })

  it('pelo prazo em dias e sem km na execução usa a estimativa', () => {
    const historico = [{ origem: 'gestora' as const, data: '2026-01-01', tipo: 'Troca de óleo' as const, descricao: '', rota: '' }]
    const s = situacaoPlano(plano, historico, km, '2026-07-05')
    // km na data estimado: 19.500 − 100 × 59 = 13.600
    expect(s.proximoKm).toBe(23_600)
    expect(s.nivel).toBe('vencido')
  })

  it('sem última execução não alerta', () => {
    expect(situacaoPlano(plano, [], km, '2026-03-01').nivel).toBe('sem-base')
    expect(situacaoPlano({ ...plano, ultimaData: '2026-02-20', ultimoKm: 19_000 }, [], km, '2026-03-01').nivel).toBe('ok')
  })
})
