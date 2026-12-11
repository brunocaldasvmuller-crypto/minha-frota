import { describe, expect, it } from 'vitest'
import {
  conferirRelatorio,
  formItemVazio,
  formManutencaoVazia,
  formParaRelatorio,
  mensagemRelatorio,
  novoFormRelatorio,
  relatorioParaForm,
  semanasDoCarro,
  type DadosRelatorio,
  type FormRelatorio,
  type Relatorio,
} from './relatorios'
import type { Veiculo } from './veiculos'

function carro(id: string, placa: string, idGestora: string, extra: Partial<Veiculo> = {}): Veiculo {
  return {
    id, placa, idGestora, marca: 'X', modelo: 'Y', dataAquisicao: '2026-01-01', valorAquisicao: 1, custosIniciais: 0,
    administracao: 'gestora', situacao: 'ativo', criado_em: '2026-01-01T00:00:00Z', atualizado_em: '2026-01-01T00:00:00Z',
    registrado_por: 'Bruno', ...extra,
  }
}

const argo = carro('argo', 'AAA1A11', '314')
const argoDrive = carro('drive', 'BBB2B22', '239')
const onix = carro('onix', 'CCC3C33', '237')
const frota = [argo, argoDrive, onix]

/** O relatório de exemplo do CLAUDE.md (02/10/2026), lançado à mão sem digitar subtotais e totais. */
function formExemplo(): FormRelatorio {
  const itemOnix = formItemVazio('onix', '237', '650,00')
  itemOnix.manutencoes = [
    { ...formManutencaoVazia('237', '2026-10-02'), numero: '1', vencimento: '2026-09-28', descricao: 'Troca da bateria', valor: '240,00' },
  ]
  return {
    dataPagamento: '2026-10-02',
    valorRecebidoConta: '',
    totalManutencoes: '',
    totalLiquido: '',
    obs: '',
    itens: [formItemVazio('argo', '314', '650,00'), formItemVazio('drive', '239', '600,00'), itemOnix],
  }
}

function converter(form: FormRelatorio): DadosRelatorio {
  const r = formParaRelatorio(form)
  if (!r.ok) throw new Error(JSON.stringify(r.erros))
  return r.dados
}

describe('relatório de 02/10/2026 lançado à mão', () => {
  it('3 itens; Onix com 1 manutenção de R$ 240,00 e líquido de R$ 410,00; total líquido de R$ 1.660,00', () => {
    const rel = converter(formExemplo())
    expect(rel.itens).toHaveLength(3)
    const itemOnix = rel.itens[2]!
    expect(itemOnix.manutencoes).toEqual([
      { idGestora: '237', numero: '1', vencimento: '2026-09-28', pagamento: '2026-10-02', descricao: 'TROCA DA BATERIA', valor: 24_000 },
    ])
    expect(itemOnix.subtotalManutencoes).toBe(24_000)
    expect(itemOnix.liquido).toBe(41_000)
    expect(rel.totalManutencoes).toBe(24_000)
    expect(rel.totalLiquido).toBe(166_000)
    expect(conferirRelatorio(rel, frota, [])).toEqual([])
  })

  it('totais digitados do PDF que batem não geram alerta', () => {
    const form = formExemplo()
    form.totalManutencoes = '240,00'
    form.totalLiquido = '1.660,00'
    form.valorRecebidoConta = '1.660,00'
    form.itens[2]!.subtotal = '240,00'
    form.itens[2]!.liquido = '410,00'
    expect(conferirRelatorio(converter(form), frota, [])).toEqual([])
  })

  it('ida e volta pelo formulário', () => {
    const rel = converter(formExemplo())
    expect(converter(relatorioParaForm(rel))).toEqual(rel)
  })

  it('mensagem de commit legível', () => {
    expect(mensagemRelatorio('2026-10-02', 'lançado', 'Bruno')).toBe('Relatório 02/10/2026 lançado por Bruno')
  })
})

describe('conferências', () => {
  it('líquido diferente do calculado', () => {
    const form = formExemplo()
    form.itens[2]!.liquido = '400,00'
    const alertas = conferirRelatorio(converter(form), frota, []).map((a) => a.texto)
    expect(alertas).toContain('CCC3C33: líquido informado R$ 400,00, mas semanal − manutenções dá R$ 410,00.')
    expect(alertas.some((a) => a.startsWith('Total Geral Semanal Líquido informado'))).toBe(false)
  })

  it('subtotal diferente da soma das manutenções e totais gerais diferentes', () => {
    const form = formExemplo()
    form.itens[2]!.subtotal = '250,00'
    form.totalManutencoes = '240,00'
    form.totalLiquido = '1.700,00'
    const alertas = conferirRelatorio(converter(form), frota, []).map((a) => a.texto)
    expect(alertas).toContain('CCC3C33: subtotal informado R$ 250,00, mas as manutenções somam R$ 240,00.')
    expect(alertas).toContain('Total Geral Manutenções informado R$ 240,00, mas os subtotais somam R$ 250,00.')
    expect(alertas).toContain('Total Geral Semanal Líquido informado R$ 1.700,00, mas os líquidos somam R$ 1.650,00.')
  })

  it('menos de 7 diárias: mostra os dois números e não presume proporcional', () => {
    const form = formExemplo()
    form.itens[0]!.diarias = '5'
    const rel = converter(form)
    expect(rel.itens[0]!.liquido).toBe(65_000) // o app não muda o valor
    const alertas = conferirRelatorio(rel, frota, [])
    expect(alertas).toEqual([
      { item: 0, texto: 'AAA1A11: 5 diária(s). Líquido pelo valor cheio: R$ 650,00; proporcional (5 de 7 dias): R$ 464,29. Informado: R$ 650,00.' },
    ])
  })

  it('duplicidade, carro da gestora fora do relatório e valor que caiu na conta', () => {
    const form = formExemplo()
    form.itens.splice(1, 1)
    form.valorRecebidoConta = '1.000,00'
    const rel = converter(form)
    const outros = [{ id: 'outro', dataPagamento: '2026-10-02', situacao: 'ok' as const }]
    const alertas = conferirRelatorio(rel, [...frota, carro('direto', 'DDD4D44', '', { administracao: 'direto' })], outros).map((a) => a.texto)
    expect(alertas).toEqual([
      'Já existe um relatório lançado com pagamento em 02/10/2026.',
      'BBB2B22 está ativo na gestora, mas não aparece neste relatório.',
      'Caiu na conta R$ 1.000,00, mas o total líquido é R$ 1.060,00 (diferença de -R$ 60,00).',
    ])
    // o próprio relatório (edição) e relatórios cancelados não contam como duplicidade
    expect(conferirRelatorio(rel, frota, [{ ...outros[0]!, id: 'eu' }], 'eu').some((a) => a.texto.startsWith('Já existe'))).toBe(false)
    expect(conferirRelatorio(rel, frota, [{ ...outros[0]!, situacao: 'cancelado' }]).some((a) => a.texto.startsWith('Já existe'))).toBe(false)
  })

  it('mesmo carro duas vezes', () => {
    const form = formExemplo()
    form.itens.push(formItemVazio('argo', '314', '650,00'))
    form.totalLiquido = ''
    const alertas = conferirRelatorio(converter(form), frota, []).map((a) => a.texto)
    expect(alertas).toContain('AAA1A11 aparece mais de uma vez no relatório.')
  })
})

describe('validação', () => {
  it('aponta os campos com problema pelo caminho', () => {
    const form = formExemplo()
    form.dataPagamento = ''
    form.itens[0]!.diarias = '8'
    form.itens[1]!.valorSemanal = ''
    form.itens[2]!.manutencoes[0]!.descricao = ''
    form.itens[2]!.manutencoes[0]!.valor = 'abc'
    const r = formParaRelatorio(form)
    expect(r.ok === false && Object.keys(r.erros).sort()).toEqual([
      'dataPagamento',
      'itens.0.diarias',
      'itens.1.valorSemanal',
      'itens.2.manutencoes.0.descricao',
      'itens.2.manutencoes.0.valor',
    ])
  })

  it('líquido pode ser negativo (manutenção maior que a semana)', () => {
    const form = formExemplo()
    form.itens[2]!.manutencoes[0]!.valor = '900,00'
    expect(converter(form).itens[2]!.liquido).toBe(-25_000)
  })
})

describe('novoFormRelatorio', () => {
  it('última sexta, carros ativos da gestora e valor semanal da última semana', () => {
    const anterior: Relatorio = {
      ...converter(formExemplo()),
      id: 'r1', criado_em: '2026-10-02T12:00:00Z', atualizado_em: '2026-10-02T12:00:00Z', registrado_por: 'Bruno',
    }
    const vendido = carro('vendido', 'EEE5E55', '100', { situacao: 'vendido' })
    const form = novoFormRelatorio('2026-10-10', [onix, vendido, argo, argoDrive], [anterior])
    expect(form.dataPagamento).toBe('2026-10-09')
    expect(form.itens.map((i) => [i.veiculoId, i.idGestora, i.valorSemanal, i.diarias])).toEqual([
      ['onix', '237', '650,00', '7'],
      ['drive', '239', '600,00', '7'],
      ['argo', '314', '650,00', '7'],
    ])
  })
})

describe('semanasDoCarro', () => {
  it('lista as semanas de um carro, sem relatórios cancelados', () => {
    const base = converter(formExemplo())
    const meta = { criado_em: '2026-10-02T12:00:00Z', atualizado_em: '2026-10-02T12:00:00Z', registrado_por: 'Bruno' as const }
    const r1: Relatorio = { ...base, ...meta, id: 'r1' }
    const r2: Relatorio = { ...base, ...meta, id: 'r2', dataPagamento: '2026-10-09' }
    const r3: Relatorio = { ...base, ...meta, id: 'r3', dataPagamento: '2026-10-16', situacao: 'cancelado' }
    expect(semanasDoCarro([r1, r3, r2], 'onix').map((s) => [s.dataPagamento, s.item.liquido])).toEqual([
      ['2026-10-09', 41_000],
      ['2026-10-02', 41_000],
    ])
  })
})
