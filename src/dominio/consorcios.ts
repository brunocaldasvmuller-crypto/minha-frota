/**
 * Consórcios ainda não contemplados: despesa separada, que não entra no resultado de nenhum carro.
 * As parcelas vencidas são consideradas pagas. A partir da contemplação, param de ser contadas aqui
 * (o carro é cadastrado com as parcelas restantes como financiamento).
 */
import { adicionarMeses, menorData } from './datas'
import type { CampoEsquema } from './esquema'
import type { RegistroModulo } from './registroModulo'

export interface ReajusteConsorcio {
  /** vale para as parcelas que vencem a partir desta data */
  data: string
  valor: number
}

export interface Consorcio extends RegistroModulo {
  nome: string
  administradora?: string
  grupo?: string
  cota?: string
  valorCarta?: number
  /** valor da primeira parcela; as mudanças ficam em `reajustes` */
  valorParcela: number
  parcelas: number
  primeiraParcela: string
  reajustes?: ReajusteConsorcio[]
  contempladoEm?: string
  obs?: string
}

export const ESQUEMA_CONSORCIO: CampoEsquema[] = [
  { chave: 'nome', rotulo: 'Nome *', tipo: 'texto', obrigatorio: true, placeholder: 'Ex.: Carta de 80 mil' },
  { chave: 'administradora', rotulo: 'Administradora', tipo: 'texto' },
  { chave: 'grupo', rotulo: 'Grupo', tipo: 'texto', metade: true },
  { chave: 'cota', rotulo: 'Cota', tipo: 'texto', metade: true },
  { chave: 'valorCarta', rotulo: 'Valor da carta de crédito (R$)', tipo: 'dinheiro' },
  { chave: 'valorParcela', rotulo: 'Valor da 1ª parcela (R$) *', tipo: 'dinheiro', obrigatorio: true, dica: 'Se o valor já mudou, informe os novos valores em "Reajustar parcela", na ficha.' },
  { chave: 'parcelas', rotulo: 'Nº de parcelas *', tipo: 'inteiro', min: 1, max: 400, obrigatorio: true, metade: true },
  { chave: 'primeiraParcela', rotulo: '1ª parcela em *', tipo: 'data', obrigatorio: true, metade: true },
  { chave: 'obs', rotulo: 'Observações', tipo: 'area' },
]

export interface ParcelaConsorcio {
  n: number
  data: string
  valor: number
}

/** Valor da parcela que vence numa data, já com os reajustes. */
export function valorParcelaEm(c: Pick<Consorcio, 'valorParcela' | 'reajustes'>, data: string): number {
  let atual: ReajusteConsorcio | undefined
  for (const r of c.reajustes ?? []) if (r.data <= data && (!atual || r.data > atual.data)) atual = r
  return atual?.valor ?? c.valorParcela
}

function todasParcelas(c: Consorcio): ParcelaConsorcio[] {
  return Array.from({ length: c.parcelas }, (_, i) => {
    const data = adicionarMeses(c.primeiraParcela, i)
    return { n: i + 1, data, valor: valorParcelaEm(c, data) }
  })
}

/** Parcelas que contam como despesa do consórcio: até a véspera da contemplação. */
export function parcelasContadas(c: Consorcio): ParcelaConsorcio[] {
  if (c.situacao === 'cancelado') return []
  return todasParcelas(c).filter((p) => !c.contempladoEm || p.data < c.contempladoEm)
}

/** Total das parcelas de consórcios vencidas no período, até hoje. */
export function consorciosNoPeriodo(consorcios: Consorcio[], p: { inicio: string; fim: string }, hoje: string): number {
  const fim = menorData(p.fim, hoje)
  let total = 0
  for (const c of consorcios) for (const x of parcelasContadas(c)) if (x.data >= p.inicio && x.data <= fim) total += x.valor
  return total
}

export interface ResumoConsorcio {
  pagas: number
  totalPago: number
  restantes: number
  /** parcelas restantes pelos valores já conhecidos (reajustes futuros não são estimados) */
  totalRestante: number
  proxima?: ParcelaConsorcio
}

export function resumoConsorcio(c: Consorcio, hoje: string): ResumoConsorcio {
  const pagas = parcelasContadas(c).filter((p) => p.data <= hoje)
  const restantes = todasParcelas(c).slice(pagas.length)
  const soma = (l: ParcelaConsorcio[]) => l.reduce((s, p) => s + p.valor, 0)
  return { pagas: pagas.length, totalPago: soma(pagas), restantes: restantes.length, totalRestante: soma(restantes), proxima: restantes[0] }
}
