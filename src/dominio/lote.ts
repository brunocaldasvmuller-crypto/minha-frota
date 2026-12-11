import type { RelatorioLido } from './leituraPdf'
import { conferirRelatorio, formParaRelatorio, lidoParaForm, type Alerta, type DadosRelatorio, type Relatorio } from './relatorios'
import type { Veiculo } from './veiculos'

export type SituacaoLote = 'pronto' | 'falta-carro' | 'ja-lancado' | 'repetido' | 'ilegivel'

export interface EntradaLote {
  /** nome do arquivo */
  nome: string
  situacao: SituacaoLote
  dataPagamento: string | null
  dados?: DadosRelatorio
  /** placas sem carro cadastrado: placa → descrição do PDF e ID da gestora */
  placasFaltando: { placa: string; descricao: string; idGestora: string }[]
  alertas: Alerta[]
  avisosLeitura: string[]
}

/**
 * Prepara a importação em lote: liga as placas aos carros, confere cada relatório e marca o que não deve entrar
 * (já lançado, repetido no próprio lote, ilegível, placa sem cadastro). Ordem: data de pagamento crescente.
 */
export function prepararLote(
  lidos: { nome: string; lido: RelatorioLido | null }[],
  veiculos: Veiculo[],
  existentes: Relatorio[],
): EntradaLote[] {
  const ordenados = [...lidos].sort((a, b) => (a.lido?.dataPagamento ?? '').localeCompare(b.lido?.dataPagamento ?? ''))
  const vistas = new Set<string>()
  return ordenados.map(({ nome, lido }) => {
    if (!lido || !lido.dataPagamento || lido.itens.length === 0) {
      return { nome, situacao: 'ilegivel', dataPagamento: lido?.dataPagamento ?? null, placasFaltando: [], alertas: [], avisosLeitura: lido?.avisos ?? [] }
    }
    const data = lido.dataPagamento
    const base = { nome, dataPagamento: data, avisosLeitura: lido.avisos }
    const form = lidoParaForm(lido, veiculos)
    const placasFaltando = form.itens
      .filter((i) => !i.veiculoId)
      .map((i) => ({ placa: i.placaPdf ?? '', descricao: i.descricaoPdf ?? '', idGestora: i.idGestora }))
    if (existentes.some((r) => r.situacao !== 'cancelado' && r.dataPagamento === data)) {
      return { ...base, situacao: 'ja-lancado', placasFaltando: [], alertas: [] }
    }
    if (vistas.has(data)) return { ...base, situacao: 'repetido', placasFaltando: [], alertas: [] }
    vistas.add(data)
    if (placasFaltando.length) return { ...base, situacao: 'falta-carro', placasFaltando, alertas: [] }
    const r = formParaRelatorio(form)
    if (!r.ok) return { ...base, situacao: 'ilegivel', placasFaltando: [], alertas: [] }
    return { ...base, situacao: 'pronto', dados: r.dados, placasFaltando: [], alertas: conferirRelatorio(r.dados, veiculos, existentes) }
  })
}

/** Placas que faltam cadastrar no lote todo, sem repetir. */
export function placasFaltandoNoLote(lote: EntradaLote[]): EntradaLote['placasFaltando'] {
  const mapa = new Map<string, EntradaLote['placasFaltando'][number]>()
  for (const e of lote) for (const p of e.placasFaltando) if (!mapa.has(p.placa)) mapa.set(p.placa, p)
  return [...mapa.values()]
}
