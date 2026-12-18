/** Relatórios ampliados (Entrega 10): despesas por categoria, fluxo de caixa mensal e inadimplência. */
import { saldoCobranca, situacaoCobranca, type Cobranca, type MovimentoCaucao, type Pagamento } from './contratos'
import { parcelasContadas, type Consorcio } from './consorcios'
import { adicionarMeses, diasAte } from './datas'
import type { Despesa } from './despesas'
import type { Relatorio } from './relatorios'
import type { Vencimento } from './vencimentos'
import { parcelasVencidas, vencimentoParcela, type Veiculo } from './veiculos'

export const MANUTENCOES_GESTORA = 'Manutenções da gestora'

/** Data de caixa de uma despesa. */
function dataCaixa(d: Despesa): string {
  return d.dataPagamento ?? d.data
}

/**
 * Despesas por categoria no período, pela data de pagamento (valor cheio).
 * Inclui as manutenções descontadas nos relatórios da gestora como uma categoria à parte.
 */
export function despesasPorCategoria(
  despesas: Despesa[],
  relatorios: Relatorio[],
  inicio: string,
  fim: string,
  veiculoId?: string,
): { categoria: string; valor: number; quantidade: number }[] {
  const mapa = new Map<string, { valor: number; quantidade: number }>()
  const somar = (cat: string, valor: number) => {
    const a = mapa.get(cat) ?? { valor: 0, quantidade: 0 }
    a.valor += valor
    a.quantidade++
    mapa.set(cat, a)
  }
  for (const d of despesas) {
    if (d.situacao === 'cancelada') continue
    if (veiculoId && d.veiculoId !== veiculoId) continue
    const data = dataCaixa(d)
    if (data < inicio || data > fim) continue
    somar(d.categoria, d.valor)
  }
  for (const r of relatorios) {
    if (r.situacao === 'cancelado' || r.dataPagamento < inicio || r.dataPagamento > fim) continue
    for (const i of r.itens) {
      if (veiculoId && i.veiculoId !== veiculoId) continue
      for (const m of i.manutencoes) somar(MANUTENCOES_GESTORA, m.valor)
    }
  }
  return [...mapa].map(([categoria, a]) => ({ categoria, ...a })).sort((a, b) => b.valor - a.valor)
}

export interface MesCaixa {
  /** AAAA-MM */
  mes: string
  previsto: boolean
  gestora: number
  direto: number
  vendas: number
  caucao: number
  despesas: number
  parcelas: number
  /** consórcios não contemplados */
  consorcios: number
  compras: number
  entradas: number
  saidas: number
  saldo: number
  acumulado: number
}

export interface DadosCaixa {
  veiculos: Veiculo[]
  relatorios: Relatorio[]
  despesas: Despesa[]
  pagamentos?: Pagamento[]
  caucoes?: MovimentoCaucao[]
  cobrancas?: Cobranca[]
  vencimentos?: Vencimento[]
  consorcios?: Consorcio[]
  hoje: string
}

const mesDe = (data: string) => data.slice(0, 7)

/**
 * Fluxo de caixa mês a mês: `realizados` meses até o mês de hoje e `previstos` meses seguintes.
 * Previsto só com o que já se sabe: parcelas do financiamento e de consórcios, vencimentos com valor ainda não resolvidos e
 * cobranças de contratos diretos em aberto. Os relatórios da gestora não são estimados.
 */
export function fluxoDeCaixa(d: DadosCaixa, realizados = 12, previstos = 3): MesCaixa[] {
  const mesHoje = mesDe(d.hoje)
  const meses: string[] = []
  for (let i = -(realizados - 1); i <= previstos; i++) meses.push(mesDe(adicionarMeses(`${mesHoje}-01`, i)))
  const linhas = new Map<string, MesCaixa>(
    meses.map((mes) => [
      mes,
      { mes, previsto: mes > mesHoje, gestora: 0, direto: 0, vendas: 0, caucao: 0, despesas: 0, parcelas: 0, consorcios: 0, compras: 0, entradas: 0, saidas: 0, saldo: 0, acumulado: 0 },
    ]),
  )
  const em = (data: string) => linhas.get(mesDe(data))
  const realizado = (data: string) => data <= d.hoje
  const futuro = (data: string) => data > d.hoje

  for (const r of d.relatorios) {
    if (r.situacao === 'cancelado' || !realizado(r.dataPagamento)) continue
    const l = em(r.dataPagamento)
    if (l) l.gestora += r.totalLiquido
  }
  for (const p of d.pagamentos ?? []) {
    if (p.situacao === 'cancelado' || p.origem !== 'dinheiro' || !realizado(p.data)) continue
    const l = em(p.data)
    if (l) l.direto += p.valor
  }
  for (const c of d.caucoes ?? []) {
    if (c.situacao === 'cancelado' || !realizado(c.data) || c.tipo === 'usada') continue
    const l = em(c.data)
    if (l) l.caucao += c.tipo === 'recebida' ? c.valor : -c.valor
  }
  for (const x of d.despesas) {
    if (x.situacao === 'cancelada' || !realizado(dataCaixa(x))) continue
    const l = em(dataCaixa(x))
    if (l) l.despesas += x.valor
  }
  for (const v of d.veiculos) {
    const compra = em(v.dataAquisicao)
    if (compra && realizado(v.dataAquisicao)) compra.compras += (v.financiamento ? v.financiamento.entrada : v.valorAquisicao) + v.custosIniciais
    if (v.situacao === 'vendido' && v.dataVenda && v.valorVenda !== undefined && realizado(v.dataVenda)) {
      const l = em(v.dataVenda)
      if (l) l.vendas += v.valorVenda
    }
    const f = v.financiamento
    if (f) {
      const pagas = parcelasVencidas(f, d.hoje)
      for (let n = 1; n <= f.parcelas; n++) {
        const data = vencimentoParcela(f, n)
        const l = em(data)
        if (l && (n <= pagas || futuro(data))) l.parcelas += f.valorParcela
      }
    }
  }
  for (const c of d.consorcios ?? []) {
    for (const p of parcelasContadas(c)) {
      const l = em(p.data)
      if (l) l.consorcios += p.valor
    }
  }
  // Previsto: vencimentos com valor ainda não resolvidos e cobranças em aberto.
  for (const v of d.vencimentos ?? []) {
    if (v.situacao === 'cancelado' || v.resolvido || !v.valor || !futuro(v.vencimento)) continue
    const l = em(v.vencimento)
    if (l) l.despesas += v.valor
  }
  for (const c of d.cobrancas ?? []) {
    if (!futuro(c.vencimento)) continue
    const saldo = saldoCobranca(c, d.pagamentos ?? [])
    const l = em(c.vencimento)
    if (l && saldo > 0) l.direto += saldo
  }

  let acumulado = 0
  return meses.map((mes) => {
    const l = linhas.get(mes)!
    l.entradas = l.gestora + l.direto + l.vendas + Math.max(0, l.caucao)
    l.saidas = l.despesas + l.parcelas + l.consorcios + l.compras + Math.max(0, -l.caucao)
    l.saldo = l.entradas - l.saidas
    acumulado += l.saldo
    l.acumulado = acumulado
    return l
  })
}

export interface Inadimplente {
  motoristaId: string
  vencido: number
  /** dias de atraso da cobrança mais antiga */
  diasAtraso: number
  cobrancasVencidas: number
  perdido: number
}

/** Inadimplência por motorista (contratos diretos). */
export function inadimplencia(cobrancas: Cobranca[], pagamentos: Pagamento[], hoje: string, toleranciaDias: number): Inadimplente[] {
  const mapa = new Map<string, Inadimplente>()
  for (const c of cobrancas) {
    const sit = situacaoCobranca(c, pagamentos, hoje, toleranciaDias)
    if (sit !== 'vencida' && sit !== 'perdida') continue
    const a = mapa.get(c.motoristaId) ?? { motoristaId: c.motoristaId, vencido: 0, diasAtraso: 0, cobrancasVencidas: 0, perdido: 0 }
    if (sit === 'vencida') {
      a.vencido += saldoCobranca(c, pagamentos)
      a.cobrancasVencidas++
      a.diasAtraso = Math.max(a.diasAtraso, -diasAte(hoje, c.vencimento))
    } else {
      const pago = c.valor - saldoCobranca({ ...c, perdida: false }, pagamentos)
      a.perdido += c.valor - pago
    }
    mapa.set(c.motoristaId, a)
  }
  return [...mapa.values()].sort((a, b) => b.vencido - a.vencido || b.perdido - a.perdido)
}
