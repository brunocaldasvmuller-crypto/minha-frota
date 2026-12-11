import { describe, expect, it } from 'vitest'
import {
  FORM_VEICULO_VAZIO,
  formParaVeiculo,
  investimento,
  normalizarPlaca,
  parcelasVencidas,
  placaValida,
  resumoFinanciamento,
  veiculoParaForm,
  type DadosVeiculo,
  type FormVeiculo,
} from './veiculos'

const onix: DadosVeiculo = {
  placa: 'CCC3C33',
  marca: 'GM',
  modelo: 'ONIX PLUS',
  dataAquisicao: '2026-01-15',
  valorAquisicao: 8_000_000,
  custosIniciais: 150_000,
  administracao: 'gestora',
  situacao: 'ativo',
  financiamento: { entrada: 2_000_000, parcelas: 48, valorParcela: 170_000, primeiraParcela: '2026-02-15' },
}

describe('placa', () => {
  it('normaliza e valida placa antiga e Mercosul', () => {
    expect(normalizarPlaca('ccc-3c33')).toBe('CCC3C33')
    expect(placaValida('CCC3C33')).toBe(true)
    expect(placaValida('ABC-1234')).toBe(true)
    expect(placaValida('AB1234')).toBe(false)
  })
})

describe('financiamento', () => {
  it('conta as parcelas vencidas até hoje', () => {
    const f = onix.financiamento!
    expect(parcelasVencidas(f, '2026-02-14')).toBe(0)
    expect(parcelasVencidas(f, '2026-02-15')).toBe(1)
    expect(parcelasVencidas(f, '2026-12-11')).toBe(10)
    expect(parcelasVencidas(f, '2035-01-01')).toBe(48)
  })

  it('calcula valor financiado, juros e saldo', () => {
    const r = resumoFinanciamento(onix, '2026-12-11')!
    expect(r.valorFinanciado).toBe(6_000_000)
    expect(r.totalParcelas).toBe(8_160_000)
    expect(r.jurosTotais).toBe(2_160_000)
    expect(r.parcelasPagas).toBe(10)
    // juros pagos = juros totais × parcelas vencidas ÷ total de parcelas
    expect(r.jurosPagos).toBe(450_000)
    expect(r.saldoParcelas).toBe(38 * 170_000)
    expect(r.proximaParcela).toBe('2026-12-15')
    expect(r.ultimaParcela).toBe('2030-01-15')
  })

  it('carro à vista não tem resumo', () => {
    expect(resumoFinanciamento({ ...onix, financiamento: undefined }, '2026-12-11')).toBeNull()
  })

  it('investimento = aquisição + custos iniciais', () => {
    expect(investimento(onix)).toBe(8_150_000)
  })
})

describe('formParaVeiculo', () => {
  const base: FormVeiculo = {
    ...FORM_VEICULO_VAZIO,
    placa: 'ccc-3c33',
    marca: 'gm',
    modelo: 'Onix Plus',
    dataAquisicao: '2026-01-15',
    valorAquisicao: '80.000,00',
  }

  it('converte o formulário mínimo', () => {
    const r = formParaVeiculo(base, [])
    expect(r).toEqual({
      ok: true,
      dados: {
        placa: 'CCC3C33',
        marca: 'GM',
        modelo: 'ONIX PLUS',
        dataAquisicao: '2026-01-15',
        valorAquisicao: 8_000_000,
        custosIniciais: 0,
        administracao: 'gestora',
        situacao: 'ativo',
      },
    })
  })

  it('aponta os erros campo a campo', () => {
    const r = formParaVeiculo({ ...base, placa: 'XX', valorAquisicao: 'abc', dataAquisicao: '' }, [])
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(Object.keys(r.erros).sort()).toEqual(['dataAquisicao', 'placa', 'valorAquisicao'])
    }
  })

  it('não deixa repetir placa', () => {
    const r = formParaVeiculo(base, [{ placa: 'CCC3C33' }])
    expect(r.ok === false && r.erros.placa).toBe('Já existe um carro com esta placa.')
  })

  it('financiamento exige parcelas, valor e primeira parcela', () => {
    const r = formParaVeiculo({ ...base, financiado: true }, [])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(Object.keys(r.erros).sort()).toEqual(['parcelas', 'primeiraParcela', 'valorParcela'])
  })

  it('vendido exige data e valor da venda', () => {
    const r = formParaVeiculo({ ...base, situacao: 'vendido' }, [])
    expect(r.ok === false && Object.keys(r.erros).sort()).toEqual(['dataVenda', 'valorVenda'])
  })

  it('ida e volta pelo formulário preserva os dados, a foto e os anexos', () => {
    const completo: DadosVeiculo = {
      ...onix,
      apelido: 'Onix branco',
      anoFab: 2024,
      anoMod: 2025,
      idGestora: '237',
      valorMercado: 7_500_000,
      valorMercadoData: '2026-12-01',
      vidaUtilMeses: 60,
      residualEstimado: 4_000_000,
      foto: 'arquivos/veiculos/x/foto.jpg',
      anexos: [{ nome: 'CRLV', caminho: 'arquivos/veiculos/x/crlv.pdf', data: '2026-12-11' }],
    }
    const r = formParaVeiculo(veiculoParaForm(completo), [], completo)
    expect(r).toEqual({ ok: true, dados: completo })
  })
})
