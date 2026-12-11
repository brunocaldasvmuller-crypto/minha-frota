import { describe, expect, it } from 'vitest'
import { lerRelatorio } from './leituraPdf'
import { TEXTO_EXEMPLO } from './exemplo.teste'
import { placasFaltandoNoLote, prepararLote } from './lote'
import type { Relatorio } from './relatorios'
import type { Veiculo } from './veiculos'

const base = { criado_em: '', atualizado_em: '', registrado_por: 'Bruno' as const }
const carro = (id: string, placa: string, dataAquisicao = '2026-01-01'): Veiculo => ({
  ...base, id, placa, marca: 'X', modelo: 'Y', dataAquisicao, valorAquisicao: 1, custosIniciais: 0, administracao: 'gestora', situacao: 'ativo',
})
const frota = [carro('argo', 'AAA1A11'), carro('drive', 'BBB2B22'), carro('onix', 'CCC3C33')]
const semana = (data: string) => lerRelatorio(TEXTO_EXEMPLO.replace('02/10/2026', data).split('\n'))

describe('prepararLote', () => {
  it('ordena por data, marca repetidos, já lançados e ilegíveis', () => {
    const existente = { ...base, id: 'x', dataPagamento: '2026-09-25', situacao: 'ok' } as Relatorio
    const lote = prepararLote(
      [
        { nome: 'c.pdf', lido: semana('09/10/2026') },
        { nome: 'a.pdf', lido: semana('25/09/2026') },
        { nome: 'b.pdf', lido: semana('02/10/2026') },
        { nome: 'b-copia.pdf', lido: semana('02/10/2026') },
        { nome: 'foto.pdf', lido: null },
      ],
      frota,
      [existente],
    )
    expect(lote.map((e) => [e.nome, e.situacao])).toEqual([
      ['foto.pdf', 'ilegivel'],
      ['a.pdf', 'ja-lancado'],
      ['b.pdf', 'pronto'],
      ['b-copia.pdf', 'repetido'],
      ['c.pdf', 'pronto'],
    ])
    expect(lote[2]?.dados?.totalLiquido).toBe(166_000)
    expect(lote[2]?.alertas).toEqual([])
  })

  it('placa sem cadastro segura o relatório e aparece uma vez na lista', () => {
    const lote = prepararLote([{ nome: 'a', lido: semana('02/10/2026') }, { nome: 'b', lido: semana('09/10/2026') }], frota.slice(0, 2), [])
    expect(lote.map((e) => e.situacao)).toEqual(['falta-carro', 'falta-carro'])
    expect(placasFaltandoNoLote(lote)).toEqual([{ placa: 'CCC3C33', descricao: 'GM ONIX PLUS', idGestora: '237' }])
  })

  it('carro comprado depois da data não gera alerta de "não aparece"', () => {
    const lote = prepararLote([{ nome: 'a', lido: semana('02/10/2026') }], [...frota, carro('novo', 'DDD4D44', '2026-11-01')], [])
    expect(lote[0]?.alertas).toEqual([])
  })
})
