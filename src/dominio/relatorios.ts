import { agoraIso, dataComDia, dataValida, formatarData, ultimaSexta } from './datas'
import { centavosParaTexto, formatarReais, lerReais } from './dinheiro'
import type { RegistroBase, Usuario } from './tipos'
import type { RelatorioLido } from './leituraPdf'
import type { Veiculo } from './veiculos'

/** Manutenção descontada pela gestora no relatório semanal. */
export interface ManutencaoRelatorio {
  idGestora: string
  numero: string
  /** AAAA-MM-DD ou vazio */
  vencimento: string
  /** AAAA-MM-DD ou vazio */
  pagamento: string
  descricao: string
  /** centavos */
  valor: number
  obs?: string
}

export interface ItemRelatorio {
  veiculoId: string
  idGestora: string
  diarias: number
  /** centavos: valor semanal cheio (tabela de veículos) */
  valorSemanal: number
  /**
   * centavos: "VL Semanal" da seção do carro, quando a gestora considerou outro valor na semana
   * (ex.: 5 dias → R$ 435,71). Ausente = igual ao valor semanal.
   */
  valorConsiderado?: number
  statusVeiculo: string
  statusLocacao: string
  manutencoes: ManutencaoRelatorio[]
  /** centavos, como está no relatório */
  subtotalManutencoes: number
  /** centavos, como está no relatório (pode ser negativo) */
  liquido: number
}

/** Um relatório por semana. Valores guardados como vieram no relatório da gestora. */
export interface DadosRelatorio {
  /** AAAA-MM-DD */
  dataPagamento: string
  arquivoPdf?: string
  /** O que caiu no banco, para conferir com o total. */
  valorRecebidoConta?: number
  itens: ItemRelatorio[]
  totalManutencoes: number
  totalLiquido: number
  obs?: string
  situacao: 'ok' | 'cancelado'
  motivoCancelamento?: string
  canceladoEm?: string
}

export type Relatorio = DadosRelatorio & RegistroBase

export const DIAS_SEMANA = 7

export function somaManutencoes(item: Pick<ItemRelatorio, 'manutencoes'>): number {
  return item.manutencoes.reduce((s, m) => s + m.valor, 0)
}

/** Valor da semana considerado pela gestora (o da seção do carro, se houver; senão o semanal). */
export function valorDaSemana(item: Pick<ItemRelatorio, 'valorSemanal' | 'valorConsiderado'>): number {
  return item.valorConsiderado ?? item.valorSemanal
}

/** líquido = valor da semana − subtotal de manutenções */
export function liquidoCalculado(item: Pick<ItemRelatorio, 'valorSemanal' | 'valorConsiderado' | 'subtotalManutencoes'>): number {
  return valorDaSemana(item) - item.subtotalManutencoes
}

/** Valor semanal proporcional às diárias (só para mostrar; não presumimos que a gestora faz assim). */
export function semanalProporcional(valorSemanal: number, diarias: number): number {
  return Math.round((valorSemanal * diarias) / DIAS_SEMANA)
}

// ---------- Conferências ----------

export interface Alerta {
  texto: string
  /** índice do item a que o alerta se refere */
  item?: number
}

type VeiculoConferencia = Pick<Veiculo, 'id' | 'placa' | 'situacao' | 'administracao'> & Partial<Pick<Veiculo, 'dataAquisicao'>>

/**
 * Conferências automáticas. Só avisam; não impedem de salvar.
 * `outros` são os demais relatórios gravados (para achar duplicidade).
 */
export function conferirRelatorio(
  rel: DadosRelatorio,
  veiculos: VeiculoConferencia[],
  outros: Pick<Relatorio, 'id' | 'dataPagamento' | 'situacao'>[],
  idAtual?: string,
): Alerta[] {
  const alertas: Alerta[] = []
  const placa = (id: string) => veiculos.find((v) => v.id === id)?.placa ?? 'Carro'
  const r = formatarReais

  rel.itens.forEach((item, i) => {
    const p = placa(item.veiculoId)
    const soma = somaManutencoes(item)
    if (soma !== item.subtotalManutencoes) {
      alertas.push({ item: i, texto: `${p}: subtotal informado ${r(item.subtotalManutencoes)}, mas as manutenções somam ${r(soma)}.` })
    }
    const calculado = liquidoCalculado(item)
    if (item.diarias < DIAS_SEMANA && item.valorConsiderado !== undefined) {
      const proporcional = semanalProporcional(item.valorSemanal, item.diarias)
      alertas.push({
        item: i,
        texto:
          `${p}: ${item.diarias} diária(s). A gestora considerou ${r(item.valorConsiderado)} (semanal cheio ${r(item.valorSemanal)}; proporcional seria ${r(proporcional)}).`,
      })
      if (calculado !== item.liquido) {
        alertas.push({ item: i, texto: `${p}: líquido informado ${r(item.liquido)}, mas considerado − manutenções dá ${r(calculado)}.` })
      }
    } else if (item.diarias < DIAS_SEMANA) {
      const proporcional = semanalProporcional(item.valorSemanal, item.diarias) - item.subtotalManutencoes
      alertas.push({
        item: i,
        texto:
          `${p}: ${item.diarias} diária(s). Líquido pelo valor cheio: ${r(calculado)}; ` +
          `proporcional (${item.diarias} de 7 dias): ${r(proporcional)}. Informado: ${r(item.liquido)}.`,
      })
    } else if (calculado !== item.liquido) {
      alertas.push({
        item: i,
        texto: `${p}: líquido informado ${r(item.liquido)}, mas ${item.valorConsiderado !== undefined ? 'considerado' : 'semanal'} − manutenções dá ${r(calculado)}.`,
      })
    }
    if (item.diarias === DIAS_SEMANA && item.valorConsiderado !== undefined && item.valorConsiderado !== item.valorSemanal) {
      alertas.push({ item: i, texto: `${p}: 7 diárias, mas a gestora considerou ${r(item.valorConsiderado)} em vez de ${r(item.valorSemanal)}.` })
    }
    if (rel.itens.findIndex((outro) => outro.veiculoId === item.veiculoId) !== i) {
      alertas.push({ item: i, texto: `${p} aparece mais de uma vez no relatório.` })
    }
  })

  const somaSubtotais = rel.itens.reduce((s, i) => s + i.subtotalManutencoes, 0)
  if (somaSubtotais !== rel.totalManutencoes) {
    alertas.push({ texto: `Total Geral Manutenções informado ${r(rel.totalManutencoes)}, mas os subtotais somam ${r(somaSubtotais)}.` })
  }
  const somaLiquidos = rel.itens.reduce((s, i) => s + i.liquido, 0)
  if (somaLiquidos !== rel.totalLiquido) {
    alertas.push({ texto: `Total Geral Semanal Líquido informado ${r(rel.totalLiquido)}, mas os líquidos somam ${r(somaLiquidos)}.` })
  }

  if (outros.some((o) => o.id !== idAtual && o.situacao !== 'cancelado' && o.dataPagamento === rel.dataPagamento)) {
    alertas.push({ texto: `Já existe um relatório lançado com pagamento em ${formatarData(rel.dataPagamento)}.` })
  }

  const noRelatorio = new Set(rel.itens.map((i) => i.veiculoId))
  for (const v of veiculos) {
    // só carros que já tinham sido comprados na data do pagamento (importação de relatórios antigos)
    const jaComprado = !v.dataAquisicao || v.dataAquisicao <= rel.dataPagamento
    if (v.situacao === 'ativo' && v.administracao === 'gestora' && jaComprado && !noRelatorio.has(v.id)) {
      alertas.push({ texto: `${v.placa} está ativo na gestora, mas não aparece neste relatório.` })
    }
  }

  if (rel.valorRecebidoConta !== undefined && rel.valorRecebidoConta !== rel.totalLiquido) {
    const dif = rel.valorRecebidoConta - rel.totalLiquido
    alertas.push({
      texto: `Caiu na conta ${r(rel.valorRecebidoConta)}, mas o total líquido é ${r(rel.totalLiquido)} (diferença de ${r(dif)}).`,
    })
  }

  return alertas
}

// ---------- Formulário ----------

export interface FormManutencao {
  idGestora: string
  numero: string
  vencimento: string
  pagamento: string
  descricao: string
  valor: string
  obs: string
}

export interface FormItem {
  veiculoId: string
  idGestora: string
  diarias: string
  valorSemanal: string
  /** vazio = igual ao semanal */
  valorConsiderado: string
  statusVeiculo: string
  statusLocacao: string
  /** Placa e descrição como vieram no PDF (para ligar ao carro depois de cadastrá-lo). */
  placaPdf?: string
  descricaoPdf?: string
  /** vazio = soma das manutenções */
  subtotal: string
  /** vazio = semanal − subtotal */
  liquido: string
  manutencoes: FormManutencao[]
}

export interface FormRelatorio {
  dataPagamento: string
  valorRecebidoConta: string
  /** vazio = soma dos subtotais */
  totalManutencoes: string
  /** vazio = soma dos líquidos */
  totalLiquido: string
  obs: string
  itens: FormItem[]
}

/** Erros por caminho do campo, ex.: "itens.0.valorSemanal", "itens.2.manutencoes.0.valor". */
export type ErrosRelatorio = Record<string, string>

export function formManutencaoVazia(idGestora: string, dataPagamento: string): FormManutencao {
  return { idGestora, numero: '', vencimento: '', pagamento: dataPagamento, descricao: '', valor: '', obs: '' }
}

export function formItemVazio(veiculoId = '', idGestora = '', valorSemanal = ''): FormItem {
  return {
    veiculoId, idGestora, diarias: String(DIAS_SEMANA), valorSemanal, valorConsiderado: '', statusVeiculo: 'Disponível', statusLocacao: 'Locado',
    subtotal: '', liquido: '', manutencoes: [],
  }
}

/** Último item lançado de cada carro (relatórios não cancelados, mais recente primeiro). */
function ultimosItens(relatorios: Relatorio[]): Map<string, ItemRelatorio> {
  const mapa = new Map<string, ItemRelatorio>()
  const ordenados = [...relatorios].filter((r) => r.situacao !== 'cancelado').sort((a, b) => b.dataPagamento.localeCompare(a.dataPagamento))
  for (const r of ordenados) for (const item of r.itens) if (!mapa.has(item.veiculoId)) mapa.set(item.veiculoId, item)
  return mapa
}

/** Novo relatório: pagamento na última sexta, uma linha por carro ativo na gestora, com o valor semanal da última semana. */
export function novoFormRelatorio(hoje: string, veiculos: Veiculo[], relatorios: Relatorio[]): FormRelatorio {
  const ultimos = ultimosItens(relatorios)
  const naGestora = veiculos
    .filter((v) => v.situacao === 'ativo' && v.administracao === 'gestora')
    .sort((a, b) => Number(a.idGestora ?? Infinity) - Number(b.idGestora ?? Infinity) || a.placa.localeCompare(b.placa))
  return {
    dataPagamento: ultimaSexta(hoje),
    valorRecebidoConta: '',
    totalManutencoes: '',
    totalLiquido: '',
    obs: '',
    itens: naGestora.map((v) => {
      const ultimo = ultimos.get(v.id)
      return formItemVazio(v.id, v.idGestora ?? ultimo?.idGestora ?? '', ultimo ? centavosParaTexto(ultimo.valorSemanal) : '')
    }),
  }
}

export function relatorioParaForm(r: DadosRelatorio): FormRelatorio {
  const t = centavosParaTexto
  return {
    dataPagamento: r.dataPagamento,
    valorRecebidoConta: r.valorRecebidoConta === undefined ? '' : t(r.valorRecebidoConta),
    totalManutencoes: t(r.totalManutencoes),
    totalLiquido: t(r.totalLiquido),
    obs: r.obs ?? '',
    itens: r.itens.map((i) => ({
      veiculoId: i.veiculoId, idGestora: i.idGestora, diarias: String(i.diarias), valorSemanal: t(i.valorSemanal),
      valorConsiderado: i.valorConsiderado === undefined ? '' : t(i.valorConsiderado),
      statusVeiculo: i.statusVeiculo, statusLocacao: i.statusLocacao, subtotal: t(i.subtotalManutencoes), liquido: t(i.liquido),
      manutencoes: i.manutencoes.map((m) => ({
        idGestora: m.idGestora, numero: m.numero, vencimento: m.vencimento, pagamento: m.pagamento, descricao: m.descricao,
        valor: t(m.valor), obs: m.obs ?? '',
      })),
    })),
  }
}

function dinheiro(
  texto: string,
  caminho: string,
  erros: ErrosRelatorio,
  { obrigatorio = false, negativo = false } = {},
): number | undefined {
  if (!texto.trim()) {
    if (obrigatorio) erros[caminho] = 'Obrigatório.'
    return undefined
  }
  const c = lerReais(texto)
  if (c === null) erros[caminho] = 'Valor inválido. Ex.: 1.234,56'
  else if (c < 0 && !negativo) erros[caminho] = 'Não pode ser negativo.'
  else return c
  return undefined
}

function dataOuVazio(texto: string, caminho: string, erros: ErrosRelatorio): string {
  const t = texto.trim()
  if (t && !dataValida(t)) erros[caminho] = 'Data inválida.'
  return t
}

/** Converte e valida. Campos de total vazios são calculados. `atual` preserva PDF e situação numa edição. */
export function formParaRelatorio(
  form: FormRelatorio,
  atual?: Pick<DadosRelatorio, 'situacao' | 'arquivoPdf'>,
): { ok: true; dados: DadosRelatorio } | { ok: false; erros: ErrosRelatorio } {
  const erros: ErrosRelatorio = {}

  if (!dataValida(form.dataPagamento)) erros.dataPagamento = form.dataPagamento ? 'Data inválida.' : 'Obrigatório.'
  if (form.itens.length === 0) erros.itens = 'Inclua pelo menos um carro.'

  const itens: ItemRelatorio[] = form.itens.map((fi, i) => {
    const c = `itens.${i}`
    if (!fi.veiculoId) erros[`${c}.veiculoId`] = 'Escolha o carro.'
    const diariasTexto = fi.diarias.trim()
    let diarias = 0
    if (!/^\d+$/.test(diariasTexto) || Number(diariasTexto) > DIAS_SEMANA) erros[`${c}.diarias`] = 'De 0 a 7.'
    else diarias = Number(diariasTexto)
    const valorSemanal = dinheiro(fi.valorSemanal, `${c}.valorSemanal`, erros, { obrigatorio: true }) ?? 0
    const valorConsiderado = dinheiro(fi.valorConsiderado ?? '', `${c}.valorConsiderado`, erros)

    const manutencoes: ManutencaoRelatorio[] = fi.manutencoes.map((fm, j) => {
      const cm = `${c}.manutencoes.${j}`
      if (!fm.descricao.trim()) erros[`${cm}.descricao`] = 'Obrigatório.'
      const m: ManutencaoRelatorio = {
        idGestora: fm.idGestora.trim(),
        numero: fm.numero.trim(),
        vencimento: dataOuVazio(fm.vencimento, `${cm}.vencimento`, erros),
        pagamento: dataOuVazio(fm.pagamento, `${cm}.pagamento`, erros),
        descricao: fm.descricao.trim().toUpperCase(),
        valor: dinheiro(fm.valor, `${cm}.valor`, erros, { obrigatorio: true, negativo: true }) ?? 0,
      }
      if (fm.obs.trim()) m.obs = fm.obs.trim()
      return m
    })

    const subtotalManutencoes =
      dinheiro(fi.subtotal, `${c}.subtotal`, erros, { negativo: true }) ?? manutencoes.reduce((s, m) => s + m.valor, 0)
    const liquido =
      dinheiro(fi.liquido, `${c}.liquido`, erros, { negativo: true }) ?? (valorConsiderado ?? valorSemanal) - subtotalManutencoes

    const item: ItemRelatorio = {
      veiculoId: fi.veiculoId,
      idGestora: fi.idGestora.trim(),
      diarias,
      valorSemanal,
      statusVeiculo: fi.statusVeiculo.trim(),
      statusLocacao: fi.statusLocacao.trim(),
      manutencoes,
      subtotalManutencoes,
      liquido,
    }
    if (valorConsiderado !== undefined && valorConsiderado !== valorSemanal) item.valorConsiderado = valorConsiderado
    return item
  })

  const totalManutencoes =
    dinheiro(form.totalManutencoes, 'totalManutencoes', erros, { negativo: true }) ?? itens.reduce((s, i) => s + i.subtotalManutencoes, 0)
  const totalLiquido =
    dinheiro(form.totalLiquido, 'totalLiquido', erros, { negativo: true }) ?? itens.reduce((s, i) => s + i.liquido, 0)
  const valorRecebidoConta = dinheiro(form.valorRecebidoConta, 'valorRecebidoConta', erros)

  if (Object.keys(erros).length) return { ok: false, erros }

  const dados: DadosRelatorio = {
    dataPagamento: form.dataPagamento,
    itens,
    totalManutencoes,
    totalLiquido,
    situacao: atual?.situacao ?? 'ok',
  }
  if (valorRecebidoConta !== undefined) dados.valorRecebidoConta = valorRecebidoConta
  if (form.obs.trim()) dados.obs = form.obs.trim()
  if (atual?.arquivoPdf) dados.arquivoPdf = atual.arquivoPdf
  return { ok: true, dados }
}

/** Registros de dinheiro não são apagados: são cancelados com motivo. */
export function cancelarRelatorio(r: Relatorio, motivo: string, usuario: Usuario, agora: Date = new Date()): Relatorio {
  const m = motivo.trim()
  if (!m) throw new Error('Informe o motivo do cancelamento.')
  const momento = agoraIso(agora)
  return { ...r, situacao: 'cancelado', motivoCancelamento: m, canceladoEm: momento, atualizado_em: momento, registrado_por: usuario }
}

/** Mensagem de commit: "Relatório 02/10/2026 lançado por Bruno" */
export function mensagemRelatorio(dataPagamento: string, acao: 'lançado' | 'alterado' | 'cancelado', usuario: Usuario): string {
  return `Relatório ${formatarData(dataPagamento)} ${acao} por ${usuario}`
}

export function tituloRelatorio(dataPagamento: string): string {
  return `Pagamento: ${dataComDia(dataPagamento)}`
}

/** Mais recente primeiro. */
export function ordenarRelatorios<T extends Pick<Relatorio, 'dataPagamento' | 'criado_em'>>(rels: T[]): T[] {
  return [...rels].sort((a, b) => b.dataPagamento.localeCompare(a.dataPagamento) || b.criado_em.localeCompare(a.criado_em))
}

export interface SemanaDoCarro {
  relatorioId: string
  dataPagamento: string
  item: ItemRelatorio
}

/** Semanas de um carro nos relatórios não cancelados, mais recente primeiro. */
export function semanasDoCarro(relatorios: Relatorio[], veiculoId: string): SemanaDoCarro[] {
  return ordenarRelatorios(relatorios.filter((r) => r.situacao !== 'cancelado')).flatMap((r) =>
    r.itens.filter((i) => i.veiculoId === veiculoId).map((item) => ({ relatorioId: r.id, dataPagamento: r.dataPagamento, item })),
  )
}

// ---------- Do PDF lido para o formulário ----------


/**
 * Monta o formulário de conferência a partir do PDF lido. A placa liga o item ao carro cadastrado;
 * placa desconhecida fica sem carro (o app oferece cadastrar).
 * Usa os dias e o valor da seção de cada carro (o que a gestora considerou na semana).
 */
export function lidoParaForm(lido: RelatorioLido, veiculos: Pick<Veiculo, 'id' | 'placa'>[]): FormRelatorio {
  const t = centavosParaTexto
  return {
    dataPagamento: lido.dataPagamento ?? '',
    valorRecebidoConta: '',
    totalManutencoes: lido.totalManutencoes === undefined ? '' : t(lido.totalManutencoes),
    totalLiquido: lido.totalLiquido === undefined ? '' : t(lido.totalLiquido),
    obs: '',
    itens: lido.itens.map((li) => {
      const veiculo = veiculos.find((v) => v.placa === li.placa)
      const s = li.secao
      return {
        veiculoId: veiculo?.id ?? '',
        idGestora: li.idGestora,
        diarias: String(s?.dias ?? li.diariasTabela),
        valorSemanal: t(li.valorSemanal),
        valorConsiderado: s && s.valorConsiderado !== li.valorSemanal ? t(s.valorConsiderado) : '',
        statusVeiculo: li.statusVeiculo,
        statusLocacao: li.statusLocacao,
        placaPdf: li.placa,
        descricaoPdf: li.descricaoVeiculo,
        subtotal: s?.subtotal === undefined ? '' : t(s.subtotal),
        liquido: s?.liquido === undefined ? '' : t(s.liquido),
        manutencoes: (s?.manutencoes ?? []).map((m) => ({
          idGestora: m.idGestora, numero: m.numero, vencimento: m.vencimento, pagamento: m.pagamento,
          descricao: m.descricao, valor: t(m.valor), obs: m.obs ?? '',
        })),
      }
    }),
  }
}
