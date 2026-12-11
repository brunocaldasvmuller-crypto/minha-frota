import { describe, expect, it } from 'vitest'
import { diasAte } from './datas'
import { alertasMultas, despesaDaMulta, type Multa } from './multas'
import { alertasVencimentos, despesaDoVencimento, proximoVencimento, type Vencimento } from './vencimentos'

const base = { criado_em: '', atualizado_em: '', registrado_por: 'Bruno' as const, situacao: 'ok' as const }

describe('diasAte', () => {
  it('conta para frente e para trás', () => {
    expect(diasAte('2026-10-01', '2026-10-01')).toBe(0)
    expect(diasAte('2026-10-01', '2026-10-31')).toBe(30)
    expect(diasAte('2026-10-05', '2026-10-01')).toBe(-4)
  })
})

describe('vencimentos', () => {
  const venc = (id: string, vencimento: string, extra: Partial<Vencimento> = {}): Vencimento => ({ ...base, id, tipo: 'IPVA', veiculoId: 'v', vencimento, ...extra })

  it('alertas em 30, 15 e 7 dias e vencidos; resolvidos e cancelados não', () => {
    const hoje = '2026-10-01'
    const alertas = alertasVencimentos(
      [
        venc('a', '2026-11-15'), // 45 dias: nada
        venc('b', '2026-10-31'), // 30
        venc('c', '2026-10-16'), // 15
        venc('d', '2026-10-08'), // 7
        venc('e', '2026-09-30'), // ontem
        venc('f', '2026-10-02', { resolvido: true }),
        venc('g', '2026-10-02', { situacao: 'cancelado' }),
      ],
      hoje,
      () => 'Onix',
    )
    expect(alertas.map((a) => [a.rota, a.nivel])).toEqual([
      ['vencimentos/b', 'aviso'],
      ['vencimentos/c', 'atencao'],
      ['vencimentos/d', 'urgente'],
      ['vencimentos/e', 'vencido'],
    ])
    expect(alertas[3]?.texto).toBe('IPVA · Onix: venceu ontem')
  })

  it('pago vira despesa da categoria certa; CNH não', () => {
    expect(despesaDoVencimento(venc('a', '2027-01-20', { tipo: 'Seguro', valor: 250_000 }), '2027-01-10')).toMatchObject({
      categoria: 'Seguro', valor: 250_000, data: '2027-01-10', veiculoId: 'v', origem: 'vencimento', origemId: 'a',
    })
    expect(despesaDoVencimento(venc('a', '2027-01-20', { tipo: 'CNH do motorista', valor: 1 }), '2027-01-10')).toBeNull()
    expect(proximoVencimento(venc('a', '2026-02-28', { valor: 10 }))).toEqual({ tipo: 'IPVA', veiculoId: 'v', vencimento: '2027-02-28', valor: 10 })
  })
})

describe('multas', () => {
  const multa = (extra: Partial<Multa> = {}): Multa => ({
    ...base, id: 'm', veiculoId: 'v', dataHora: '2026-09-20T14:30', valor: 19_523, indicacao: 'pendente', destino: 'a-definir', ...extra,
  })

  it('alerta quando o prazo de indicação está a 7 dias', () => {
    expect(alertasMultas([multa({ prazoIndicacao: '2026-10-09' })], '2026-10-01', () => 'Onix')).toEqual([])
    const [a] = alertasMultas([multa({ prazoIndicacao: '2026-10-08' })], '2026-10-01', () => 'Onix')
    expect(a).toMatchObject({ nivel: 'urgente', rota: 'multas/m', texto: 'Indicar condutor da multa Onix: prazo termina em 7 dias' })
    expect(alertasMultas([multa({ prazoIndicacao: '2026-10-08', indicacao: 'feita' })], '2026-10-01', () => '')).toEqual([])
  })

  it('paga por nós vira despesa "Multa"', () => {
    expect(despesaDaMulta(multa())).toBeNull()
    expect(despesaDaMulta(multa({ destino: 'nos', dataPagamento: '2026-10-05', infracao: 'Velocidade' }))).toEqual({
      veiculoId: 'v', data: '2026-09-20', dataPagamento: '2026-10-05', valor: 19_523, categoria: 'Multa',
      descricao: 'Velocidade (20/09/2026 14:30)', origem: 'multa', origemId: 'm',
    })
    expect(despesaDaMulta(multa({ destino: 'nos', dataPagamento: '2026-10-05', situacao: 'cancelado' }))).toBeNull()
  })
})
