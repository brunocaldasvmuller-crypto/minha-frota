import { adicionarDias, adicionarMeses, diaDaSemana, diasEntre, maiorData, menorData, ultimaSexta } from './datas'
import type { Despesa } from './despesas'
import { liquidoCalculado, semanalProporcional, type ItemRelatorio, type Relatorio } from './relatorios'
import { investimento, resumoFinanciamento, vencimentoParcela, type Veiculo } from './veiculos'

// ---------- Períodos ----------

export type TipoPeriodo = 'semana' | 'mes' | 'ano' | 'tudo'

export interface Periodo {
  tipo: TipoPeriodo
  /** AAAA-MM-DD, inclusive */
  inicio: string
  /** AAAA-MM-DD, inclusive */
  fim: string
}

/** Semana de segunda a domingo que contém a data. */
export function periodoSemana(data: string): Periodo {
  const inicio = adicionarDias(data, -((diaDaSemana(data) + 6) % 7))
  return { tipo: 'semana', inicio, fim: adicionarDias(inicio, 6) }
}

export function periodoMes(data: string): Periodo {
  const inicio = `${data.slice(0, 7)}-01`
  return { tipo: 'mes', inicio, fim: adicionarDias(adicionarMeses(inicio, 1), -1) }
}

export function periodoAno(data: string): Periodo {
  return { tipo: 'ano', inicio: `${data.slice(0, 4)}-01-01`, fim: `${data.slice(0, 4)}-12-31` }
}

export function periodoTudo(inicio: string, hoje: string): Periodo {
  return { tipo: 'tudo', inicio, fim: hoje }
}

/** Período anterior (-1) ou seguinte (+1) do mesmo tipo. */
export function moverPeriodo(p: Periodo, passo: -1 | 1): Periodo {
  if (p.tipo === 'semana') return periodoSemana(adicionarDias(p.inicio, 7 * passo))
  if (p.tipo === 'mes') return periodoMes(adicionarMeses(p.inicio, passo))
  if (p.tipo === 'ano') return periodoAno(adicionarMeses(p.inicio, 12 * passo))
  return p
}

/** Dias de sobreposição entre dois intervalos inclusivos. */
function sobreposicao(i1: string, f1: string, i2: string, f2: string): number {
  return diasEntre(maiorData(i1, i2), menorData(f1, f2))
}

// ---------- Frota ----------

type VeiculoFrota = Pick<Veiculo, 'id' | 'dataAquisicao' | 'dataVenda' | 'situacao'>

/** Último dia do carro na frota (venda) ou null se continua. */
function saida(v: VeiculoFrota): string | null {
  return v.situacao === 'vendido' && v.dataVenda ? v.dataVenda : null
}

export function naFrota(v: VeiculoFrota, dia: string): boolean {
  const s = saida(v)
  return v.dataAquisicao <= dia && (s === null || dia <= s)
}

/** Dias do carro na frota dentro do período (até hoje). */
export function diasNaFrota(v: VeiculoFrota, p: Periodo, hoje: string): number {
  const fim = menorData(menorData(p.fim, hoje), saida(v) ?? '9999-12-31')
  return sobreposicao(v.dataAquisicao, fim, p.inicio, fim)
}

// ---------- Despesas espalhadas ----------

const NAO_E_CUSTO = new Set<string>(['Parcela do financiamento'])

/** Último dia em que a despesa é espalhada (data + meses de rateio − 1 dia). */
export function fimDoRateio(d: Pick<Despesa, 'data' | 'mesesRateio'>): string {
  return adicionarDias(adicionarMeses(d.data, Math.max(1, d.mesesRateio)), -1)
}

/**
 * Despesas próprias de um carro no período (centavos, sem arredondar): as do carro, espalhadas por dia ao longo
 * de `mesesRateio`, mais a parte das despesas gerais, dividida por dia entre os carros na frota naquele dia.
 * Parcela do financiamento não entra (é caixa, não custo). Só até hoje.
 */
export function despesasNoPeriodo(v: VeiculoFrota, p: Periodo, despesas: Despesa[], frota: VeiculoFrota[], hoje: string): number {
  const fimP = menorData(p.fim, hoje)
  let total = 0
  for (const d of despesas) {
    if (d.situacao === 'cancelada' || NAO_E_CUSTO.has(d.categoria)) continue
    if (d.veiculoId && d.veiculoId !== v.id) continue
    const fimR = fimDoRateio(d)
    const porDia = d.valor / diasEntre(d.data, fimR)
    if (d.veiculoId) {
      total += porDia * sobreposicao(d.data, fimR, p.inicio, fimP)
      continue
    }
    // geral: dia a dia, dividida entre os carros na frota naquele dia
    let dia = maiorData(d.data, p.inicio)
    const ultimo = menorData(fimR, fimP)
    while (dia <= ultimo) {
      if (naFrota(v, dia)) total += porDia / frota.filter((c) => naFrota(c, dia)).length
      dia = adicionarDias(dia, 1)
    }
  }
  return total
}

// ---------- Indicadores ----------

/** Bruto da semana: o valor considerado pela gestora; sem ele, valor semanal × diárias ÷ 7. */
export function brutoDoItem(item: ItemRelatorio): number {
  return item.valorConsiderado ?? semanalProporcional(item.valorSemanal, item.diarias)
}

export interface Contexto {
  veiculos: Veiculo[]
  relatorios: Relatorio[]
  despesas: Despesa[]
  hoje: string
  /** Aluguel direto (contratos): receita por competência, dias alugados e recebimentos para o caixa. */
  direto?: {
    receita: (veiculoId: string, p: Periodo) => number
    dias: (veiculoId: string, p: Periodo) => number
    recebimentos: (veiculoId: string) => { data: string; valor: number }[]
  }
}

export interface Indicadores {
  receita: number
  /** receita só da gestora (líquido dos relatórios) */
  receitaGestora: number
  bruto: number
  manutencoesGestora: number
  despesasProprias: number
  resultado: number
  /** parcelas do financiamento vencidas no período, até hoje (é caixa, não custo: fica fora do resultado) */
  parcelas: number
  resultadoMenosParcelas: number
  diasNaFrota: number
  diasAlugados: number
  /** 0 a 1; null sem relatórios no período */
  ocupacao: number | null
  /** null sem vida útil cadastrada */
  depreciacao: number | null
  lucro: number | null
  semanasComRelatorio: number
}

function relatoriosNoPeriodo(relatorios: Relatorio[], p: Periodo, hoje: string): Relatorio[] {
  const fim = menorData(p.fim, hoje)
  return relatorios.filter((r) => r.situacao !== 'cancelado' && r.dataPagamento >= p.inicio && r.dataPagamento <= fim)
}

/** Parcelas do financiamento que venceram no período, até hoje (o app as considera pagas). */
export function parcelasNoPeriodo(v: Veiculo, p: Periodo, hoje: string): number {
  const f = v.financiamento
  if (!f) return 0
  const fim = menorData(p.fim, hoje)
  let total = 0
  for (let n = 1; n <= f.parcelas; n++) {
    const data = vencimentoParcela(f, n)
    if (data > fim) break
    if (data >= p.inicio) total += f.valorParcela
  }
  return total
}

export function depreciacaoNoPeriodo(v: Veiculo, p: Periodo, hoje: string): number | null {
  if (!v.vidaUtilMeses) return null
  const fimVida = adicionarDias(adicionarMeses(v.dataAquisicao, v.vidaUtilMeses), -1)
  const porDia = (v.valorAquisicao - (v.residualEstimado ?? 0)) / diasEntre(v.dataAquisicao, fimVida)
  const fim = menorData(menorData(p.fim, hoje), saida(v) ?? '9999-12-31')
  return porDia * sobreposicao(v.dataAquisicao, fimVida, p.inicio, fim)
}

/** Gestora: diárias ÷ 7 por semana com relatório. Direto: dias cobrados ÷ dias na frota. */
function ocupacaoDoCarro(v: Veiculo, p: Periodo, hoje: string, diasGestora: number, semanas: number, diasDiretos: number): number | null {
  if (v.administracao === 'direto' || (diasDiretos > 0 && semanas === 0)) {
    const dias = diasNaFrota(v, p, hoje)
    return dias ? Math.min(1, (diasGestora + diasDiretos) / dias) : null
  }
  return semanas ? Math.min(1, (diasGestora + diasDiretos) / (7 * semanas + diasDiretos)) : null
}

export function indicadoresCarro(v: Veiculo, p: Periodo, ctx: Contexto): Indicadores {
  const rels = relatoriosNoPeriodo(ctx.relatorios, p, ctx.hoje)
  let receitaGestora = 0
  let bruto = 0
  let manutencoesGestora = 0
  let diasAlugados = 0
  let semanasComRelatorio = 0
  for (const r of rels) {
    if (naFrota(v, r.dataPagamento) && v.administracao === 'gestora') semanasComRelatorio++
    for (const item of r.itens) {
      if (item.veiculoId !== v.id) continue
      receitaGestora += item.liquido
      bruto += brutoDoItem(item)
      manutencoesGestora += item.subtotalManutencoes
      diasAlugados += item.diarias
    }
  }
  // Carro presente num relatório mesmo marcado como direto: a semana conta.
  const semanasDoCarro = Math.max(semanasComRelatorio, rels.filter((r) => r.itens.some((i) => i.veiculoId === v.id)).length)
  // Aluguel direto conta só até hoje, como os relatórios.
  const ateHoje = { ...p, fim: menorData(p.fim, ctx.hoje) }
  const temDireto = ctx.direto && ateHoje.fim >= p.inicio
  const receita = receitaGestora + (temDireto ? ctx.direto!.receita(v.id, ateHoje) : 0)
  const diasDiretos = temDireto ? ctx.direto!.dias(v.id, ateHoje) : 0
  const despesasProprias = despesasNoPeriodo(v, p, ctx.despesas, ctx.veiculos, ctx.hoje)
  const resultado = receita - despesasProprias
  const parcelas = parcelasNoPeriodo(v, p, ctx.hoje)
  const depreciacao = depreciacaoNoPeriodo(v, p, ctx.hoje)
  return {
    receita,
    receitaGestora,
    bruto,
    manutencoesGestora,
    despesasProprias,
    resultado,
    parcelas,
    resultadoMenosParcelas: resultado - parcelas,
    diasNaFrota: diasNaFrota(v, p, ctx.hoje),
    diasAlugados: diasAlugados + diasDiretos,
    ocupacao: ocupacaoDoCarro(v, p, ctx.hoje, diasAlugados, semanasDoCarro, diasDiretos),
    depreciacao,
    lucro: depreciacao === null ? null : resultado - depreciacao,
    semanasComRelatorio: semanasDoCarro,
  }
}

/** Soma os indicadores de vários carros (linha de total da frota). */
export function somarIndicadores(lista: Indicadores[]): Indicadores {
  const soma = (f: (i: Indicadores) => number) => lista.reduce((s, i) => s + f(i), 0)
  const semanas = soma((i) => i.semanasComRelatorio)
  const comDep = lista.filter((i) => i.depreciacao !== null)
  const depreciacao = comDep.length ? comDep.reduce((s, i) => s + (i.depreciacao ?? 0), 0) : null
  const resultado = soma((i) => i.resultado)
  return {
    receita: soma((i) => i.receita),
    receitaGestora: soma((i) => i.receitaGestora),
    bruto: soma((i) => i.bruto),
    manutencoesGestora: soma((i) => i.manutencoesGestora),
    despesasProprias: soma((i) => i.despesasProprias),
    resultado,
    parcelas: soma((i) => i.parcelas),
    resultadoMenosParcelas: soma((i) => i.resultadoMenosParcelas),
    diasNaFrota: soma((i) => i.diasNaFrota),
    diasAlugados: soma((i) => i.diasAlugados),
    ocupacao: semanas ? Math.min(1, soma((i) => i.diasAlugados) / (7 * semanas)) : null,
    depreciacao,
    // lucro da frota só quando todos os carros têm vida útil (senão misturaria carros com e sem depreciação)
    lucro: depreciacao === null || comDep.length < lista.length ? null : resultado - depreciacao,
    semanasComRelatorio: semanas,
  }
}

// ---------- Retorno e payback ----------

/**
 * Retorno desde a compra = (resultado acumulado − juros pagos + valor de mercado − investimento) ÷ investimento.
 * Vendido: usa o valor da venda no lugar do valor de mercado. Sem nenhum dos dois: null.
 */
export function retornoDesdeCompra(v: Veiculo, ctx: Contexto): { retorno: number; jurosPagos: number; valorAtual: number } | null {
  const valorAtual = v.situacao === 'vendido' ? v.valorVenda : v.valorMercado
  if (valorAtual === undefined) return null
  const { resultado } = indicadoresCarro(v, periodoTudo(v.dataAquisicao, ctx.hoje), ctx)
  const jurosPagos = resumoFinanciamento(v, ctx.hoje)?.jurosPagos ?? 0
  const inv = investimento(v)
  return { retorno: (resultado - jurosPagos + valorAtual - inv) / inv, jurosPagos, valorAtual }
}

export interface Payback {
  /** caixa acumulado do carro até hoje (negativo = ainda não se pagou) */
  caixaAtual: number
  /** semanas desde a compra até se pagar (real ou estimado); null se não dá para estimar */
  semanas: number | null
  estimado: boolean
  /** data em que se pagou (quando já se pagou) */
  pagoEm?: string
  /** resultado médio semanal usado na estimativa */
  mediaSemanal?: number
}

interface Movimento {
  data: string
  valor: number
}

/** Movimentos de caixa do carro até hoje: compra, parcelas vencidas, despesas pagas, repasses recebidos e venda. */
export function movimentosDeCaixa(v: Veiculo, ctx: Contexto): Movimento[] {
  const movs: Movimento[] = []
  const f = v.financiamento
  movs.push({ data: v.dataAquisicao, valor: -((f ? f.entrada : v.valorAquisicao) + v.custosIniciais) })
  if (f) {
    const pagas = resumoFinanciamento(v, ctx.hoje)?.parcelasPagas ?? 0
    for (let n = 1; n <= pagas; n++) movs.push({ data: vencimentoParcela(f, n), valor: -f.valorParcela })
  }
  for (const d of ctx.despesas) {
    if (d.situacao === 'cancelada') continue
    const data = d.dataPagamento ?? d.data
    if (data > ctx.hoje) continue
    if (d.veiculoId === v.id) movs.push({ data, valor: -d.valor })
    else if (!d.veiculoId && naFrota(v, data)) {
      movs.push({ data, valor: -d.valor / ctx.veiculos.filter((c) => naFrota(c, data)).length })
    }
  }
  for (const r of ctx.relatorios) {
    if (r.situacao === 'cancelado' || r.dataPagamento > ctx.hoje) continue
    for (const item of r.itens) if (item.veiculoId === v.id) movs.push({ data: r.dataPagamento, valor: item.liquido })
  }
  for (const m of ctx.direto?.recebimentos(v.id) ?? []) if (m.data <= ctx.hoje) movs.push(m)
  if (v.situacao === 'vendido' && v.dataVenda && v.valorVenda !== undefined && v.dataVenda <= ctx.hoje) {
    movs.push({ data: v.dataVenda, valor: v.valorVenda })
  }
  return movs.sort((a, b) => a.data.localeCompare(b.data) || a.valor - b.valor)
}

/**
 * Payback: semanas até o caixa acumulado do carro ficar ≥ 0. Se ainda não ficou, estima pelo resultado médio
 * das últimas 8 semanas (receita − despesas próprias), como pede o CLAUDE.md.
 */
export function payback(v: Veiculo, ctx: Contexto): Payback {
  let caixa = 0
  let pagoEm: string | undefined
  for (const m of movimentosDeCaixa(v, ctx)) {
    caixa += m.valor
    if (pagoEm === undefined && caixa >= 0 && m.data > v.dataAquisicao) pagoEm = m.data
    if (caixa < 0) pagoEm = undefined
  }
  const semanasAte = (data: string) => Math.ceil((diasEntre(v.dataAquisicao, data) - 1) / 7)
  if (caixa >= 0 && pagoEm) return { caixaAtual: caixa, semanas: semanasAte(pagoEm), estimado: false, pagoEm }

  const oito = { tipo: 'tudo' as const, inicio: adicionarDias(ctx.hoje, -55), fim: ctx.hoje }
  const mediaSemanal = indicadoresCarro(v, oito, ctx).resultado / 8
  if (mediaSemanal <= 0 || v.situacao === 'vendido') return { caixaAtual: caixa, semanas: null, estimado: true, mediaSemanal }
  return {
    caixaAtual: caixa,
    semanas: semanasAte(ctx.hoje) + Math.ceil(-caixa / mediaSemanal),
    estimado: true,
    mediaSemanal,
  }
}

// ---------- Início ----------

/** Relatório da semana: a partir de sexta, avisa se ainda não foi lançado. */
export function faltaRelatorioDaSemana(hoje: string, relatorios: Pick<Relatorio, 'dataPagamento' | 'situacao'>[]): string | null {
  const dia = diaDaSemana(hoje)
  if (dia !== 5 && dia !== 6 && dia !== 0) return null
  const sexta = ultimaSexta(hoje)
  const lancado = relatorios.some((r) => r.situacao !== 'cancelado' && r.dataPagamento >= adicionarDias(sexta, -2) && r.dataPagamento <= hoje)
  return lancado ? null : sexta
}

export interface ResumoCartao {
  liquido4Semanas: number
  manutencoesMes: number
  /** selo da última semana lançada: 'sem repasse', 'N diárias' ou null */
  selo: string | null
}

export function resumoCartaoCarro(v: Veiculo, ctx: Contexto): ResumoCartao {
  const validos = ctx.relatorios.filter((r) => r.situacao !== 'cancelado' && r.dataPagamento <= ctx.hoje)
  const inicio4 = adicionarDias(ctx.hoje, -27)
  const mes = ctx.hoje.slice(0, 7)
  let liquido4Semanas = 0
  let manutencoesMes = 0
  for (const r of validos) {
    for (const item of r.itens) {
      if (item.veiculoId !== v.id) continue
      if (r.dataPagamento >= inicio4) liquido4Semanas += item.liquido
      if (r.dataPagamento.startsWith(mes)) manutencoesMes += item.subtotalManutencoes
    }
  }
  for (const d of ctx.despesas) {
    if (d.situacao !== 'cancelada' && d.veiculoId === v.id && d.categoria === 'Manutenção fora do relatório' && d.data.startsWith(mes)) {
      manutencoesMes += d.valor
    }
  }
  let selo: string | null = null
  const ultimo = [...validos].sort((a, b) => b.dataPagamento.localeCompare(a.dataPagamento))[0]
  if (ultimo && v.administracao === 'gestora' && v.situacao === 'ativo' && naFrota(v, ultimo.dataPagamento)) {
    const item = ultimo.itens.find((i) => i.veiculoId === v.id)
    if (!item || item.liquido <= 0) selo = 'sem repasse'
    else if (item.diarias < 7) selo = `${item.diarias} diárias`
  }
  return { liquido4Semanas, manutencoesMes, selo }
}

/** Líquido da gestora (todos os carros) no período. */
export function liquidoDaFrota(relatorios: Relatorio[], p: Periodo, hoje: string): number {
  return relatoriosNoPeriodo(relatorios, p, hoje).reduce((s, r) => s + r.totalLiquido, 0)
}

export { liquidoCalculado }
