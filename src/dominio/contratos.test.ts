import { describe, expect, it } from 'vitest'
import {
  calcularAcerto,
  conflitoDeCarro,
  creditoMotorista,
  encargosEstimados,
  gerarCiclos,
  planejarAplicacao,
  receitaDiretaCarro,
  recebimentosDoCarro,
  saldoCobranca,
  sincronizarCobrancas,
  situacaoCobranca,
  trocarCarro,
  preencherModelo,
  variaveisContrato,
  alertasCobrancas,
  MODELO_CONTRATO_PADRAO,
  type Cobranca,
  type Contrato,
  type Pagamento,
} from './contratos'

const base = { criado_em: '', atualizado_em: '', registrado_por: 'Bruno' as const, situacao: 'ok' as const }
const contrato = (extra: Partial<Contrato> = {}): Contrato => ({
  ...base, id: 'c1', motoristaId: 'm', veiculos: [{ veiculoId: 'v', inicio: '2026-12-09' }], valor: 65_000,
  periodicidade: 'semanal', diaVencimento: 1, cobranca: 'inicio', inicio: '2026-12-09', estado: 'ativo', ...extra,
})
const agora = new Date('2026-12-09T12:00:00Z')

describe('ciclos (testes do CLAUDE.md)', () => {
  it('semanal começando numa quarta, vencimento segunda, R$ 650', () => {
    const ciclos = gerarCiclos(contrato(), '2026-12-09', 2)
    expect(ciclos.slice(0, 3)).toEqual([
      { inicio: '2026-12-09', fim: '2026-12-13', dias: 5, diasCiclo: 7, valor: 46_429, vencimento: '2026-12-09' },
      { inicio: '2026-12-14', fim: '2026-12-20', dias: 7, diasCiclo: 7, valor: 65_000, vencimento: '2026-12-14' },
      { inicio: '2026-12-21', fim: '2026-12-27', dias: 7, diasCiclo: 7, valor: 65_000, vencimento: '2026-12-21' },
    ])
  })

  it('mensal, início 25/01, dia 10, fim 20/04', () => {
    const c = contrato({ periodicidade: 'mensal', diaVencimento: 10, inicio: '2026-01-25', fimPrevisto: '2026-04-20', valor: 310_000 })
    const ciclos = gerarCiclos(c, '2026-01-25')
    expect(ciclos.map((x) => [x.inicio, x.fim, x.dias, x.diasCiclo])).toEqual([
      ['2026-01-25', '2026-02-09', 16, 31],
      ['2026-02-10', '2026-03-09', 28, 28],
      ['2026-03-10', '2026-04-09', 31, 31],
      ['2026-04-10', '2026-04-20', 11, 30],
    ])
    expect(ciclos[0]?.valor).toBe(160_000)
  })

  it('cobrança no fim vence no dia seguinte ao último; dia 31 vira o último dia do mês', () => {
    const fim = gerarCiclos(contrato({ cobranca: 'fim' }), '2026-12-09', 1)
    expect(fim[0]?.vencimento).toBe('2026-12-14')
    const c31 = gerarCiclos(contrato({ periodicidade: 'mensal', diaVencimento: 31, inicio: '2026-01-31' }), '2026-01-31', 2)
    expect(c31.map((x) => x.inicio)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31'])
  })

  it('gera até 8 ciclos à frente', () => {
    expect(gerarCiclos(contrato({ inicio: '2026-12-14', veiculos: [{ veiculoId: 'v', inicio: '2026-12-14' }] }), '2026-12-14').length).toBe(9)
  })
})

describe('pagamentos (teste do CLAUDE.md)', () => {
  const cob = (id: string, vencimento: string): Cobranca => ({
    ...base, id, contratoId: 'c1', motoristaId: 'm', veiculoId: 'v', inicio: vencimento, fim: vencimento, dias: 7, diasCiclo: 7, valor: 65_000, vencimento,
  })

  it('R$ 1.000 em duas de R$ 650 vencidas: a primeira quitada e a segunda com R$ 300 em aberto', () => {
    const cobs = [cob('b', '2026-12-08'), cob('a', '2026-12-01')]
    const plano = planejarAplicacao(100_000, cobs.map((c) => ({ ...c, saldo: c.valor })))
    expect(plano).toEqual({ aplicacoes: [{ cobrancaId: 'a', valor: 65_000 }, { cobrancaId: 'b', valor: 35_000 }], sobra: 0 })
    const pg: Pagamento = { ...base, id: 'p', motoristaId: 'm', data: '2026-12-09', valor: 100_000, origem: 'dinheiro', aplicacoes: plano.aplicacoes }
    expect(saldoCobranca(cobs[1]!, [pg])).toBe(0)
    expect(saldoCobranca(cobs[0]!, [pg])).toBe(30_000)
    expect(situacaoCobranca(cobs[1]!, [pg], '2026-12-10', 1)).toBe('paga')
    expect(situacaoCobranca(cobs[0]!, [pg], '2026-12-10', 1)).toBe('vencida')
    expect(situacaoCobranca(cobs[0]!, [pg], '2026-12-09', 1)).toBe('parcial')
  })

  it('prioridade para a cobrança de onde parti; sobra vira crédito', () => {
    const abertas = [
      { id: 'a', vencimento: '2026-12-01', inicio: '2026-12-01', saldo: 65_000 },
      { id: 'b', vencimento: '2026-12-08', inicio: '2026-12-08', saldo: 65_000 },
    ]
    expect(planejarAplicacao(70_000, abertas, 'b')).toEqual({ aplicacoes: [{ cobrancaId: 'b', valor: 65_000 }, { cobrancaId: 'a', valor: 5_000 }], sobra: 0 })
    const sobra = planejarAplicacao(150_000, abertas)
    expect(sobra.sobra).toBe(20_000)
    const pg: Pagamento = { ...base, id: 'p', motoristaId: 'm', data: '2026-12-09', valor: 150_000, origem: 'dinheiro', aplicacoes: sobra.aplicacoes }
    expect(creditoMotorista('m', [pg])).toBe(20_000)
    const usoCredito: Pagamento = { ...pg, id: 'p2', valor: 0, origem: 'credito', aplicacoes: [{ cobrancaId: 'c', valor: 20_000 }] }
    expect(creditoMotorista('m', [pg, usoCredito])).toBe(0)
  })

  it('situação: a vencer, tolerância, cancelada e perdida', () => {
    const c = cob('a', '2026-12-08')
    expect(situacaoCobranca(c, [], '2026-12-08', 1)).toBe('a-vencer')
    expect(situacaoCobranca(c, [], '2026-12-09', 1)).toBe('a-vencer')
    expect(situacaoCobranca(c, [], '2026-12-10', 1)).toBe('vencida')
    expect(situacaoCobranca({ ...c, situacao: 'cancelado' }, [], '2026-12-10', 1)).toBe('cancelada')
    expect(situacaoCobranca({ ...c, perdida: true }, [], '2026-12-10', 1)).toBe('perdida')
  })

  it('encargos só com percentuais configurados', () => {
    expect(encargosEstimados(65_000, 5)).toBeNull()
    expect(encargosEstimados(65_000, 5, 2, 0.1)).toBe(1_300 + 325)
  })
})

describe('sincronizar cobranças', () => {
  it('cria, reajusta as sem pagamento e, no encerramento, recalcula a última e cancela as seguintes', () => {
    const c = contrato()
    const criadas = sincronizarCobrancas(c, [], [], '2026-12-09', 'Bruno', agora)
    expect(criadas.length).toBe(9)
    expect(criadas[0]).toMatchObject({ id: 'c1:2026-12-09', valor: 46_429, veiculoId: 'v', motoristaId: 'm' })

    // pagamento na primeira e reajuste a partir de 21/12
    const pg: Pagamento = { ...base, id: 'p', motoristaId: 'm', data: '2026-12-09', valor: 46_429, origem: 'dinheiro', aplicacoes: [{ cobrancaId: 'c1:2026-12-09', valor: 46_429 }] }
    const reaj = sincronizarCobrancas({ ...c, reajustes: [{ data: '2026-12-21', valor: 70_000 }] }, criadas, [pg], '2026-12-09', 'Bruno', agora)
    expect(reaj.map((x) => [x.inicio, x.valor])).toEqual(
      ["2026-12-21", "2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25", "2027-02-01"].map((d) => [d, 70_000]),
    )

    // encerramento em 16/12
    const enc = sincronizarCobrancas({ ...c, fimReal: '2026-12-16', estado: 'encerrado' }, criadas, [pg], '2026-12-16', 'Bruno', agora)
    const ultima = enc.find((x) => x.inicio === '2026-12-14')!
    expect(ultima).toMatchObject({ fim: '2026-12-16', dias: 3, valor: 27_857 })
    expect(enc.filter((x) => x.situacao === 'cancelado').length).toBe(7)
  })

  it('rascunho não gera cobranças', () => {
    expect(sincronizarCobrancas(contrato({ estado: 'rascunho' }), [], [], '2026-12-09', 'Bruno')).toEqual([])
  })
})

describe('carros do contrato', () => {
  it('impede o mesmo carro em dois contratos no mesmo período', () => {
    const outro = contrato({ id: 'c2', inicio: '2026-11-01', veiculos: [{ veiculoId: 'v', inicio: '2026-11-01', fim: '2026-12-08' }] })
    expect(conflitoDeCarro([outro], 'c1', 'v', '2026-12-09')).toBeUndefined()
    expect(conflitoDeCarro([outro], 'c1', 'v', '2026-12-08')?.id).toBe('c2')
  })

  it('troca de carro no meio da semana divide a receita por dia', () => {
    const c = contrato({ veiculos: trocarCarro(contrato(), 'w', '2026-12-16') })
    expect(c.veiculos).toEqual([{ veiculoId: 'v', inicio: '2026-12-09', fim: '2026-12-15' }, { veiculoId: 'w', inicio: '2026-12-16' }])
    const cob: Cobranca = { ...base, id: 'c1:2026-12-14', contratoId: 'c1', motoristaId: 'm', veiculoId: 'v', inicio: '2026-12-14', fim: '2026-12-20', dias: 7, diasCiclo: 7, valor: 70_000, vencimento: '2026-12-14' }
    expect(receitaDiretaCarro('v', '2026-12-01', '2026-12-31', [c], [cob])).toBeCloseTo(20_000)
    expect(receitaDiretaCarro('w', '2026-12-01', '2026-12-31', [c], [cob])).toBeCloseTo(50_000)
    const pg: Pagamento = { ...base, id: 'p', motoristaId: 'm', data: '2026-12-14', valor: 70_000, origem: 'dinheiro', aplicacoes: [{ cobrancaId: cob.id, valor: 70_000 }] }
    expect(recebimentosDoCarro('v', [cob], [pg], [c])[0]?.valor).toBeCloseTo(20_000)
    expect(recebimentosDoCarro('w', [cob], [pg], [c])[0]?.valor).toBeCloseTo(50_000)
  })

  it('acerto final sugere o km excedente', () => {
    const c = contrato({ fimReal: '2026-12-22', franquiaKmSemana: 1_000, valorKmExcedente: 50 })
    expect(calcularAcerto({ contrato: c, saldoAberto: 10_000, credito: 0, caucao: 100_000, kmEntrega: 10_000, kmDevolucao: 12_500 })).toEqual({
      saldoAberto: 10_000, credito: 0, caucao: 100_000, kmRodados: 2_500, kmFranquia: 2_000, kmExcedente: 500, valorKmSugerido: 25_000,
    })
  })
})

describe('modelo do contrato', () => {
  it('preenche as variáveis e deixa linha nas vazias', () => {
    expect(preencherModelo('Locatário: {{motorista}}, CPF {{ cpf }}. Fim: {{fim}}', { motorista: 'João', cpf: '529.982.247-25' })).toBe(
      'Locatário: João, CPF 529.982.247-25. Fim: ____________',
    )
    const vars = variaveisContrato({ contrato: contrato({ caucao: 100_000 }), motorista: { nome: 'João', cpf: '52998224725' }, hoje: '2026-12-09' })
    expect(vars).toMatchObject({ motorista: 'João', cpf: '529.982.247-25', valor: 'R$ 650,00', vencimento: 'toda segunda', caucao: 'R$ 1.000,00' })
    expect(MODELO_CONTRATO_PADRAO).toContain('CONFIRMAR COM ADVOGADO')
  })

  it('alerta de cobrança vencida por motorista', () => {
    const cob: Cobranca = { ...base, id: 'a', contratoId: 'c1', motoristaId: 'm', veiculoId: 'v', inicio: '2026-12-01', fim: '2026-12-07', dias: 7, diasCiclo: 7, valor: 65_000, vencimento: '2026-12-01' }
    expect(alertasCobrancas([cob], [], '2026-12-09', 1, () => 'João')).toEqual([
      { nivel: 'vencido', texto: 'João: R$ 650,00 vencido desde 01/12/2026', rota: 'contratos/c1', data: '2026-12-01' },
    ])
  })
})
