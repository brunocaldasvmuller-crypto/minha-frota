import { nivelPorDias, type AlertaApp } from './alertas'
import { adicionarDias, diasEntre, formatarData } from './datas'
import type { CampoEsquema } from './esquema'
import type { DespesaDesejada, RegistroModulo } from './registroModulo'
import type { Relatorio } from './relatorios'
import type { Veiculo } from './veiculos'

export const TIPOS_MANUTENCAO = ['Troca de óleo', 'Pneus', 'Freios', 'Suspensão', 'Bateria', 'Revisão', 'Corretiva', 'Sinistro', 'Outro'] as const
export type TipoManutencao = (typeof TIPOS_MANUTENCAO)[number]

export const QUEM_PAGA = [
  { valor: 'nos', rotulo: 'Nós' },
  { valor: 'gestora', rotulo: 'Gestora' },
  { valor: 'motorista', rotulo: 'Motorista' },
  { valor: 'seguro', rotulo: 'Seguro' },
] as const

/** Ordem de serviço feita por nós (fora da gestora). */
export interface Manutencao extends RegistroModulo {
  veiculoId: string
  tipo: TipoManutencao
  entrada: string
  saida?: string
  km?: number
  oficina?: string
  descricao?: string
  /** centavos */
  valor?: number
  quemPaga: (typeof QUEM_PAGA)[number]['valor']
  obs?: string
}

export const ESQUEMA_MANUTENCAO: CampoEsquema[] = [
  { chave: 'veiculoId', rotulo: 'Carro *', tipo: 'carro', obrigatorio: true },
  { chave: 'tipo', rotulo: 'Tipo *', tipo: 'selecao', opcoes: TIPOS_MANUTENCAO, obrigatorio: true, padrao: 'Troca de óleo' },
  { chave: 'descricao', rotulo: 'O que foi feito', tipo: 'texto', placeholder: 'Ex.: óleo 5W30 + filtro' },
  { chave: 'entrada', rotulo: 'Entrada *', tipo: 'data', obrigatorio: true, metade: true },
  { chave: 'saida', rotulo: 'Saída', tipo: 'data', metade: true, dica: 'Vazio = ainda na oficina.' },
  { chave: 'km', rotulo: 'Km', tipo: 'inteiro', min: 0, metade: true },
  { chave: 'valor', rotulo: 'Valor (R$)', tipo: 'dinheiro', metade: true },
  { chave: 'oficina', rotulo: 'Oficina', tipo: 'texto' },
  { chave: 'quemPaga', rotulo: 'Quem paga', tipo: 'selecao', opcoes: QUEM_PAGA, obrigatorio: true, padrao: 'nos', dica: 'Paga por nós e com saída e valor: vira despesa "Manutenção fora do relatório".' },
  { chave: 'obs', rotulo: 'Observações', tipo: 'area' },
]

export function despesaDaManutencao(m: Manutencao): DespesaDesejada | null {
  if (m.situacao === 'cancelado' || m.quemPaga !== 'nos' || !m.saida || !m.valor) return null
  return {
    veiculoId: m.veiculoId,
    data: m.saida,
    dataPagamento: m.saida,
    valor: m.valor,
    categoria: 'Manutenção fora do relatório',
    descricao: `${m.tipo}${m.descricao ? `: ${m.descricao}` : ''}${m.oficina ? ` (${m.oficina})` : ''}`,
    origem: 'manutencao',
    origemId: m.id,
  }
}

/** Tipo provável de uma manutenção descontada pela gestora, pela descrição do relatório. */
export function tipoDaDescricao(descricao: string): TipoManutencao | null {
  const d = descricao.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
  if (/OLEO/.test(d)) return 'Troca de óleo'
  if (/PNEU/.test(d)) return 'Pneus'
  if (/FREIO|PASTILHA|DISCO|LONA/.test(d)) return 'Freios'
  if (/SUSPENS|AMORTEC|BANDEJA|PIVO|BIELETA/.test(d)) return 'Suspensão'
  if (/BATERIA/.test(d)) return 'Bateria'
  if (/REVIS/.test(d)) return 'Revisão'
  return null
}

/** Item do histórico de manutenção do carro: as próprias e as descontadas no relatório da gestora. */
export interface ItemHistorico {
  origem: 'propria' | 'gestora'
  data: string
  tipo: TipoManutencao | null
  descricao: string
  valor?: number
  km?: number
  /** rota no app */
  rota: string
}

export function historicoManutencao(veiculoId: string, proprias: Manutencao[], relatorios: Relatorio[]): ItemHistorico[] {
  const itens: ItemHistorico[] = []
  for (const m of proprias) {
    if (m.veiculoId !== veiculoId || m.situacao === 'cancelado') continue
    itens.push({ origem: 'propria', data: m.saida ?? m.entrada, tipo: m.tipo, descricao: m.descricao ?? m.tipo, valor: m.valor, km: m.km, rota: `manutencoes/${m.id}` })
  }
  for (const r of relatorios) {
    if (r.situacao === 'cancelado') continue
    for (const item of r.itens) {
      if (item.veiculoId !== veiculoId) continue
      for (const mg of item.manutencoes) {
        itens.push({ origem: 'gestora', data: mg.pagamento || mg.vencimento || r.dataPagamento, tipo: tipoDaDescricao(mg.descricao), descricao: mg.descricao, valor: mg.valor, rota: `relatorios/${r.id}` })
      }
    }
  }
  return itens.sort((a, b) => b.data.localeCompare(a.data))
}

// ---------- Km ----------

export interface LeituraKm extends RegistroModulo {
  veiculoId: string
  data: string
  km: number
  obs?: string
}

export const ESQUEMA_LEITURA_KM: CampoEsquema[] = [
  { chave: 'veiculoId', rotulo: 'Carro *', tipo: 'carro', obrigatorio: true },
  { chave: 'data', rotulo: 'Data *', tipo: 'data', obrigatorio: true, metade: true },
  { chave: 'km', rotulo: 'Km *', tipo: 'inteiro', obrigatorio: true, min: 0, metade: true },
  { chave: 'obs', rotulo: 'Observações', tipo: 'texto' },
]

export interface PontoKm {
  data: string
  km: number
}

/** Todas as leituras conhecidas do carro: compra, leituras manuais, OS e vistorias. Uma por data (a maior). */
export function pontosKm(v: Pick<Veiculo, 'id' | 'dataAquisicao' | 'kmInicial'>, fontes: { veiculoId: string; data: string; km?: number; situacao?: string }[]): PontoKm[] {
  const mapa = new Map<string, number>()
  if (v.kmInicial !== undefined) mapa.set(v.dataAquisicao, v.kmInicial)
  for (const f of fontes) {
    if (f.veiculoId !== v.id || f.km === undefined || f.situacao === 'cancelado') continue
    mapa.set(f.data, Math.max(mapa.get(f.data) ?? 0, f.km))
  }
  return [...mapa.entries()].map(([data, km]) => ({ data, km })).sort((a, b) => a.data.localeCompare(b.data))
}

export interface KmEstimado {
  km: number
  /** km por dia (null com menos de duas leituras) */
  mediaDiaria: number | null
  ultimaLeitura: PontoKm
  estimado: boolean
}

/** Km atual estimado pela média diária entre a primeira e a última leitura. */
export function kmAtual(pontos: PontoKm[], hoje: string): KmEstimado | null {
  const ultima = pontos.at(-1)
  if (!ultima) return null
  const primeira = pontos[0]!
  const dias = diasEntre(primeira.data, ultima.data) - 1
  if (pontos.length < 2 || dias <= 0) return { km: ultima.km, mediaDiaria: null, ultimaLeitura: ultima, estimado: false }
  const mediaDiaria = (ultima.km - primeira.km) / dias
  const desde = Math.max(0, diasEntre(ultima.data, hoje) - 1)
  return { km: Math.round(ultima.km + mediaDiaria * desde), mediaDiaria, ultimaLeitura: ultima, estimado: desde > 0 }
}

// ---------- Planos preventivos ----------

export interface Plano extends RegistroModulo {
  veiculoId: string
  tipo: TipoManutencao
  descricao?: string
  intervaloKm?: number
  intervaloDias?: number
  /** última execução informada à mão (antes de existir histórico no app) */
  ultimaData?: string
  ultimoKm?: number
}

export const ESQUEMA_PLANO: CampoEsquema[] = [
  { chave: 'veiculoId', rotulo: 'Carro *', tipo: 'carro', obrigatorio: true },
  { chave: 'tipo', rotulo: 'Tipo *', tipo: 'selecao', opcoes: TIPOS_MANUTENCAO, obrigatorio: true, padrao: 'Troca de óleo' },
  { chave: 'descricao', rotulo: 'Descrição', tipo: 'texto', placeholder: 'Ex.: óleo e filtro' },
  { chave: 'intervaloKm', rotulo: 'A cada (km)', tipo: 'inteiro', min: 1, metade: true, placeholder: '10000' },
  { chave: 'intervaloDias', rotulo: 'Ou a cada (dias)', tipo: 'inteiro', min: 1, metade: true, placeholder: '180' },
  { chave: 'ultimaData', rotulo: 'Última vez (data)', tipo: 'data', metade: true, dica: 'Se ainda não há registro no app.' },
  { chave: 'ultimoKm', rotulo: 'Última vez (km)', tipo: 'inteiro', min: 0, metade: true },
]

export interface SituacaoPlano {
  ultima: { data: string; km?: number } | null
  proximaData?: string
  proximoKm?: number
  /** fração do intervalo já usada (o maior entre km e dias); null sem base */
  uso: number | null
  nivel: 'ok' | 'atencao' | 'vencido' | 'sem-base'
}

/** Última execução (própria, da gestora pelo tipo da descrição, ou informada) e quanto do intervalo já passou. */
export function situacaoPlano(p: Plano, historico: ItemHistorico[], km: KmEstimado | null, hoje: string): SituacaoPlano {
  const execucoes = historico.filter((h) => h.tipo === p.tipo).map((h) => ({ data: h.data, km: h.km }))
  if (p.ultimaData) execucoes.push({ data: p.ultimaData, km: p.ultimoKm })
  const ultima = execucoes.sort((a, b) => b.data.localeCompare(a.data))[0] ?? null
  if (!ultima) return { ultima: null, uso: null, nivel: 'sem-base' }
  const usos: number[] = []
  const r: SituacaoPlano = { ultima, uso: null, nivel: 'ok' }
  if (p.intervaloDias) {
    r.proximaData = adicionarDias(ultima.data, p.intervaloDias)
    usos.push((diasEntre(ultima.data, hoje) - 1) / p.intervaloDias)
  }
  const kmBase = ultima.km ?? (km ? kmNaData(km, ultima.data) : undefined)
  if (p.intervaloKm && kmBase !== undefined) {
    r.proximoKm = kmBase + p.intervaloKm
    if (km) usos.push((km.km - kmBase) / p.intervaloKm)
  }
  if (!usos.length) return { ...r, nivel: 'sem-base' }
  r.uso = Math.max(...usos)
  r.nivel = r.uso >= 1 ? 'vencido' : r.uso >= 0.9 ? 'atencao' : 'ok'
  return r
}

/** Km estimado numa data passada pela média diária (para planos sem km na última execução). */
function kmNaData(km: KmEstimado, data: string): number | undefined {
  if (km.mediaDiaria === null) return undefined
  const dias = diasEntre(data, km.ultimaLeitura.data) - 1
  return Math.round(km.ultimaLeitura.km - km.mediaDiaria * dias)
}

export function textoPlano(s: SituacaoPlano): string {
  if (s.nivel === 'sem-base') return 'sem última execução'
  const partes: string[] = []
  if (s.proximoKm !== undefined) partes.push(`${s.proximoKm.toLocaleString('pt-BR')} km`)
  if (s.proximaData) partes.push(formatarData(s.proximaData))
  return `próxima: ${partes.join(' ou ')}`
}

/** Alerta aos 90% do intervalo. */
export function alertasPlanos(itens: { plano: Plano; situacao: SituacaoPlano; nome: string }[]): AlertaApp[] {
  return itens
    .filter((i) => i.plano.situacao !== 'cancelado' && (i.situacao.nivel === 'atencao' || i.situacao.nivel === 'vencido'))
    .map((i) => ({
      nivel: i.situacao.nivel === 'vencido' ? 'vencido' : (nivelPorDias(7) ?? 'urgente'),
      texto: `${i.plano.descricao || i.plano.tipo} · ${i.nome}: ${i.situacao.nivel === 'vencido' ? 'passou do prazo' : `${Math.round((i.situacao.uso ?? 0) * 100)}% do intervalo`} (${textoPlano(i.situacao)})`,
      rota: `planos/${i.plano.id}`,
      data: i.situacao.proximaData ?? '9999-12-31',
    }))
}
