import { nivelPorDias, textoDias, type AlertaApp } from './alertas'
import { adicionarMeses, diasAte, formatarData } from './datas'
import type { CategoriaDespesa } from './despesas'
import type { CampoEsquema } from './esquema'
import type { DespesaDesejada, RegistroModulo } from './registroModulo'

export const TIPOS_VENCIMENTO = ['IPVA', 'Licenciamento', 'Seguro', 'Vistoria GNV', 'Rastreador', 'CNH do motorista', 'Outro'] as const
export type TipoVencimento = (typeof TIPOS_VENCIMENTO)[number]

export interface Vencimento extends RegistroModulo {
  tipo: TipoVencimento
  veiculoId?: string
  motoristaId?: string
  descricao?: string
  /** AAAA-MM-DD */
  vencimento: string
  valor?: number
  obs?: string
  resolvido?: boolean
  resolvidoEm?: string
}

export const ESQUEMA_VENCIMENTO: CampoEsquema[] = [
  { chave: 'tipo', rotulo: 'Tipo *', tipo: 'selecao', opcoes: TIPOS_VENCIMENTO, obrigatorio: true, padrao: 'IPVA' },
  { chave: 'veiculoId', rotulo: 'Carro *', tipo: 'carro', obrigatorio: true, quando: (f) => f.tipo !== 'CNH do motorista' },
  { chave: 'motoristaId', rotulo: 'Motorista *', tipo: 'motorista', obrigatorio: true, quando: (f) => f.tipo === 'CNH do motorista' },
  { chave: 'descricao', rotulo: 'Descrição', tipo: 'texto', placeholder: 'Ex.: IPVA 2027 cota única', quando: (f) => f.tipo !== 'CNH do motorista' },
  { chave: 'vencimento', rotulo: 'Vencimento *', tipo: 'data', obrigatorio: true, metade: true },
  { chave: 'valor', rotulo: 'Valor (R$)', tipo: 'dinheiro', metade: true },
  { chave: 'obs', rotulo: 'Observações', tipo: 'area' },
]

const CATEGORIA: Partial<Record<TipoVencimento, CategoriaDespesa>> = {
  IPVA: 'IPVA',
  Licenciamento: 'Licenciamento',
  Seguro: 'Seguro',
  Rastreador: 'Rastreador',
  'Vistoria GNV': 'Documentação',
  Outro: 'Documentação',
}

/** Categoria da despesa gerada ao marcar como pago (CNH do motorista não gera despesa). */
export function categoriaDoVencimento(tipo: TipoVencimento): CategoriaDespesa | null {
  return CATEGORIA[tipo] ?? null
}

export function tituloVencimento(v: Pick<Vencimento, 'tipo' | 'descricao'>): string {
  return v.descricao ? `${v.tipo}: ${v.descricao}` : v.tipo
}

export function despesaDoVencimento(v: Vencimento, dataPagamento: string): DespesaDesejada | null {
  const categoria = categoriaDoVencimento(v.tipo)
  if (!categoria || !v.valor) return null
  return {
    veiculoId: v.veiculoId,
    data: dataPagamento,
    dataPagamento,
    valor: v.valor,
    categoria,
    descricao: `${tituloVencimento(v)} (venc. ${formatarData(v.vencimento)})`,
    origem: 'vencimento',
    origemId: v.id,
  }
}

/** Próximo vencimento do mesmo tipo, 12 meses depois (para renovar). */
export function proximoVencimento(v: Vencimento): Pick<Vencimento, 'tipo' | 'veiculoId' | 'motoristaId' | 'vencimento' | 'valor' | 'descricao'> {
  const prox = { tipo: v.tipo, vencimento: adicionarMeses(v.vencimento, 12) } as Pick<Vencimento, 'tipo' | 'veiculoId' | 'motoristaId' | 'vencimento' | 'valor' | 'descricao'>
  if (v.veiculoId) prox.veiculoId = v.veiculoId
  if (v.motoristaId) prox.motoristaId = v.motoristaId
  if (v.valor) prox.valor = v.valor
  return prox
}

/** Alertas em 30, 15 e 7 dias, e vencidos, dos vencimentos em aberto. */
export function alertasVencimentos(itens: Vencimento[], hoje: string, nomeDe: (v: Vencimento) => string): AlertaApp[] {
  const alertas: AlertaApp[] = []
  for (const v of itens) {
    if (v.situacao === 'cancelado' || v.resolvido) continue
    const dias = diasAte(hoje, v.vencimento)
    const nivel = nivelPorDias(dias)
    if (!nivel) continue
    alertas.push({ nivel, texto: `${tituloVencimento(v)} · ${nomeDe(v)}: ${textoDias(dias)}`, rota: `vencimentos/${v.id}`, data: v.vencimento })
  }
  return alertas
}
