import { agoraIso } from './datas'
import { centavosParaTexto } from './dinheiro'
import { coletor, leitores, type ResultadoForm } from './formulario'
import type { RegistroBase, Usuario } from './tipos'

export const CATEGORIAS = [
  'IPVA',
  'Licenciamento',
  'Seguro',
  'Parcela do financiamento',
  'Rastreador',
  'Documentação',
  'Taxa da gestora',
  'Manutenção fora do relatório',
  'Multa',
  'Outros',
] as const
export type CategoriaDespesa = (typeof CATEGORIAS)[number]

/** Despesas que NÃO vêm no relatório da gestora. */
export interface DadosDespesa {
  /** vazio = despesa geral, rateada entre os carros */
  veiculoId?: string
  /** AAAA-MM-DD: data da despesa (competência) */
  data: string
  dataPagamento?: string
  /** centavos */
  valor: number
  categoria: CategoriaDespesa
  /** Quantos meses a despesa é espalhada a partir da data. 1 = tudo no mês. */
  mesesRateio: number
  descricao?: string
  origem?: 'manual' | 'manutencao' | 'multa' | 'vencimento'
  origemId?: string
  situacao: 'ok' | 'cancelada'
  motivoCancelamento?: string
  canceladaEm?: string
}

export type Despesa = DadosDespesa & RegistroBase

/** Rateio padrão: tudo no mês (decisão de 11/12/2026). Pode ser mudado em cada despesa. */
export const MESES_RATEIO_PADRAO = 1

export interface FormDespesa {
  veiculoId: string
  data: string
  dataPagamento: string
  valor: string
  categoria: CategoriaDespesa | ''
  mesesRateio: string
  descricao: string
}

export function formDespesaVazio(hoje: string, veiculoId = ''): FormDespesa {
  return {
    veiculoId,
    data: hoje,
    dataPagamento: '',
    valor: '',
    categoria: '',
    mesesRateio: String(MESES_RATEIO_PADRAO),
    descricao: '',
  }
}

export function despesaParaForm(d: DadosDespesa): FormDespesa {
  return {
    veiculoId: d.veiculoId ?? '',
    data: d.data,
    dataPagamento: d.dataPagamento ?? '',
    valor: centavosParaTexto(d.valor),
    categoria: d.categoria,
    mesesRateio: String(d.mesesRateio),
    descricao: d.descricao ?? '',
  }
}

/** Converte e valida. `atual` preserva origem e situação numa edição. */
export function formParaDespesa(form: FormDespesa, atual?: DadosDespesa): ResultadoForm<DadosDespesa, FormDespesa> {
  const { campo, erro, erros, temErros } = coletor<FormDespesa>()
  const { opcional, dataObrigatoria, dataOpcional, dinheiroObrigatorio, inteiroOpcional } = leitores

  const data = campo('data', () => dataObrigatoria(form.data))
  const dataPagamento = campo('dataPagamento', () => dataOpcional(form.dataPagamento))
  const valor = campo('valor', () => dinheiroObrigatorio(form.valor, { positivo: true }))
  const mesesRateio = campo('mesesRateio', () => inteiroOpcional(form.mesesRateio, 1, 120) ?? MESES_RATEIO_PADRAO)
  if (!form.categoria) erro('categoria', 'Escolha a categoria.')

  if (temErros() || !form.categoria) return { ok: false, erros }

  const dados: DadosDespesa = {
    data,
    valor,
    categoria: form.categoria,
    mesesRateio,
    origem: atual?.origem ?? 'manual',
    situacao: atual?.situacao ?? 'ok',
  }
  const veiculoId = opcional(form.veiculoId)
  const descricao = opcional(form.descricao)
  if (veiculoId) dados.veiculoId = veiculoId
  if (dataPagamento) dados.dataPagamento = dataPagamento
  if (descricao) dados.descricao = descricao
  if (atual?.origemId) dados.origemId = atual.origemId
  if (atual?.motivoCancelamento) dados.motivoCancelamento = atual.motivoCancelamento
  if (atual?.canceladaEm) dados.canceladaEm = atual.canceladaEm
  return { ok: true, dados }
}

/** Registros de dinheiro não são apagados: são cancelados com motivo. */
export function cancelarDespesa(d: Despesa, motivo: string, usuario: Usuario, agora: Date = new Date()): Despesa {
  const m = motivo.trim()
  if (!m) throw new Error('Informe o motivo do cancelamento.')
  const momento = agoraIso(agora)
  return { ...d, situacao: 'cancelada', motivoCancelamento: m, canceladaEm: momento, atualizado_em: momento, registrado_por: usuario }
}

/** Mais recentes primeiro (data, depois criação). */
export function ordenarDespesas<T extends Pick<Despesa, 'data' | 'criado_em'>>(despesas: T[]): T[] {
  return [...despesas].sort((a, b) => b.data.localeCompare(a.data) || b.criado_em.localeCompare(a.criado_em))
}

export interface GrupoMes<T> {
  /** AAAA-MM */
  mes: string
  despesas: T[]
  /** soma das não canceladas, em centavos */
  total: number
}

/** Agrupa por mês da data (mais recente primeiro). */
export function agruparPorMes<T extends Despesa>(despesas: T[]): GrupoMes<T>[] {
  const grupos = new Map<string, GrupoMes<T>>()
  for (const d of ordenarDespesas(despesas)) {
    const mes = d.data.slice(0, 7)
    let g = grupos.get(mes)
    if (!g) grupos.set(mes, (g = { mes, despesas: [], total: 0 }))
    g.despesas.push(d)
    if (d.situacao !== 'cancelada') g.total += d.valor
  }
  return [...grupos.values()]
}
