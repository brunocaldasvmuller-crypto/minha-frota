import { adicionarMeses } from './datas'
import { centavosParaTexto } from './dinheiro'
import { coletor, ErroCampo, leitores, type ResultadoForm } from './formulario'
import type { RegistroBase } from './tipos'

export interface Financiamento {
  /** centavos */
  entrada: number
  parcelas: number
  /** centavos */
  valorParcela: number
  /** AAAA-MM-DD */
  primeiraParcela: string
}

export interface Anexo {
  nome: string
  /** Caminho no repositório de dados, ex.: arquivos/veiculos/<id>/<arquivo> */
  caminho: string
  /** AAAA-MM-DD */
  data: string
}

export type Administracao = 'gestora' | 'direto'
export type SituacaoVeiculo = 'ativo' | 'inativo' | 'vendido'

export interface DadosVeiculo {
  idGestora?: string
  placa: string
  marca: string
  modelo: string
  apelido?: string
  anoFab?: number
  anoMod?: number
  cor?: string
  renavam?: string
  chassi?: string
  dataAquisicao: string
  valorAquisicao: number
  custosIniciais: number
  kmInicial?: number
  financiamento?: Financiamento
  valorMercado?: number
  valorMercadoData?: string
  residualEstimado?: number
  vidaUtilMeses?: number
  administracao: Administracao
  situacao: SituacaoVeiculo
  dataVenda?: string
  valorVenda?: number
  foto?: string
  anexos?: Anexo[]
  obs?: string
}

export type Veiculo = DadosVeiculo & RegistroBase

/** "abc-1d23" → "ABC1D23" */
export function normalizarPlaca(placa: string): string {
  return placa.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** Placa antiga (ABC1234) ou Mercosul (ABC1D23). */
export function placaValida(placa: string): boolean {
  return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(normalizarPlaca(placa))
}

/** Nome curto para mostrar: apelido ou marca + modelo. */
export function nomeVeiculo(v: Pick<DadosVeiculo, 'apelido' | 'marca' | 'modelo'>): string {
  return v.apelido?.trim() || `${v.marca} ${v.modelo}`
}

/** Investimento = valor de aquisição + custos iniciais. */
export function investimento(v: Pick<DadosVeiculo, 'valorAquisicao' | 'custosIniciais'>): number {
  return v.valorAquisicao + v.custosIniciais
}

/** Valor financiado = valor de aquisição − entrada. */
export function valorFinanciado(v: Pick<DadosVeiculo, 'valorAquisicao' | 'financiamento'>): number {
  return v.financiamento ? v.valorAquisicao - v.financiamento.entrada : 0
}

/** Vencimento da parcela de número `n` (1 = primeira). */
export function vencimentoParcela(f: Financiamento, n: number): string {
  return adicionarMeses(f.primeiraParcela, n - 1)
}

/** Quantas parcelas já venceram até `hoje` (o app as considera pagas). */
export function parcelasVencidas(f: Financiamento, hoje: string): number {
  let n = 0
  while (n < f.parcelas && vencimentoParcela(f, n + 1) <= hoje) n++
  return n
}

export interface ResumoFinanciamento {
  valorFinanciado: number
  totalParcelas: number
  /** total das parcelas − valor financiado */
  jurosTotais: number
  parcelasPagas: number
  parcelasRestantes: number
  /** juros proporcionais às parcelas já vencidas */
  jurosPagos: number
  /** soma das parcelas que faltam (valor nominal) */
  saldoParcelas: number
  proximaParcela: string | null
  ultimaParcela: string
}

export function resumoFinanciamento(v: DadosVeiculo, hoje: string): ResumoFinanciamento | null {
  const f = v.financiamento
  if (!f) return null
  const financiado = valorFinanciado(v)
  const totalParcelas = f.parcelas * f.valorParcela
  const jurosTotais = totalParcelas - financiado
  const pagas = parcelasVencidas(f, hoje)
  return {
    valorFinanciado: financiado,
    totalParcelas,
    jurosTotais,
    parcelasPagas: pagas,
    parcelasRestantes: f.parcelas - pagas,
    jurosPagos: Math.round((jurosTotais * pagas) / f.parcelas),
    saldoParcelas: (f.parcelas - pagas) * f.valorParcela,
    proximaParcela: pagas < f.parcelas ? vencimentoParcela(f, pagas + 1) : null,
    ultimaParcela: vencimentoParcela(f, f.parcelas),
  }
}

// ---------- Formulário ----------

/** O formulário trabalha com texto; a conversão e a validação ficam aqui. */
export interface FormVeiculo {
  placa: string
  marca: string
  modelo: string
  apelido: string
  anoFab: string
  anoMod: string
  cor: string
  renavam: string
  chassi: string
  idGestora: string
  dataAquisicao: string
  valorAquisicao: string
  custosIniciais: string
  kmInicial: string
  financiado: boolean
  entrada: string
  parcelas: string
  valorParcela: string
  primeiraParcela: string
  valorMercado: string
  valorMercadoData: string
  residualEstimado: string
  vidaUtilMeses: string
  administracao: Administracao
  situacao: SituacaoVeiculo
  dataVenda: string
  valorVenda: string
  obs: string
}

export const FORM_VEICULO_VAZIO: FormVeiculo = {
  placa: '', marca: '', modelo: '', apelido: '', anoFab: '', anoMod: '', cor: '', renavam: '', chassi: '',
  idGestora: '', dataAquisicao: '', valorAquisicao: '', custosIniciais: '', kmInicial: '', financiado: false,
  entrada: '', parcelas: '', valorParcela: '', primeiraParcela: '', valorMercado: '', valorMercadoData: '',
  residualEstimado: '', vidaUtilMeses: '', administracao: 'gestora', situacao: 'ativo', dataVenda: '',
  valorVenda: '', obs: '',
}

const reais = (c: number | undefined) => (c === undefined ? '' : centavosParaTexto(c))
const num = (n: number | undefined) => (n === undefined ? '' : String(n))

export function veiculoParaForm(v: DadosVeiculo): FormVeiculo {
  return {
    placa: v.placa, marca: v.marca, modelo: v.modelo, apelido: v.apelido ?? '',
    anoFab: num(v.anoFab), anoMod: num(v.anoMod), cor: v.cor ?? '', renavam: v.renavam ?? '', chassi: v.chassi ?? '',
    idGestora: v.idGestora ?? '', dataAquisicao: v.dataAquisicao, valorAquisicao: reais(v.valorAquisicao),
    custosIniciais: v.custosIniciais ? reais(v.custosIniciais) : '', kmInicial: num(v.kmInicial),
    financiado: Boolean(v.financiamento), entrada: reais(v.financiamento?.entrada), parcelas: num(v.financiamento?.parcelas),
    valorParcela: reais(v.financiamento?.valorParcela), primeiraParcela: v.financiamento?.primeiraParcela ?? '',
    valorMercado: reais(v.valorMercado), valorMercadoData: v.valorMercadoData ?? '', residualEstimado: reais(v.residualEstimado),
    vidaUtilMeses: num(v.vidaUtilMeses), administracao: v.administracao, situacao: v.situacao,
    dataVenda: v.dataVenda ?? '', valorVenda: reais(v.valorVenda), obs: v.obs ?? '',
  }
}


/**
 * Converte e valida o formulário. `outros` são os demais carros cadastrados (para não repetir placa).
 * Foto e anexos não estão no formulário: são mantidos de `atual`.
 */
export function formParaVeiculo(
  form: FormVeiculo,
  outros: Pick<DadosVeiculo, 'placa'>[],
  atual?: Pick<DadosVeiculo, 'foto' | 'anexos'>,
): ResultadoForm<DadosVeiculo, FormVeiculo> {
  const { campo, erro, erros, temErros } = coletor<FormVeiculo>()
  const { opcional, obrigatorio, dinheiroOpcional, dinheiroObrigatorio, inteiroOpcional, dataOpcional, dataObrigatoria } = leitores

  const placa = campo('placa', () => {
    const p = normalizarPlaca(obrigatorio(form.placa))
    if (!placaValida(p)) throw new ErroCampo('Placa inválida. Ex.: ABC1D23 ou ABC1234')
    if (outros.some((o) => normalizarPlaca(o.placa) === p)) throw new ErroCampo('Já existe um carro com esta placa.')
    return p
  })
  const marca = campo('marca', () => obrigatorio(form.marca).toUpperCase())
  const modelo = campo('modelo', () => obrigatorio(form.modelo).toUpperCase())
  const anoFab = campo('anoFab', () => inteiroOpcional(form.anoFab, 1950, 2100))
  const anoMod = campo('anoMod', () => inteiroOpcional(form.anoMod, 1950, 2100))
  const dataAquisicao = campo('dataAquisicao', () => dataObrigatoria(form.dataAquisicao))
  const valorAquisicao = campo('valorAquisicao', () => dinheiroObrigatorio(form.valorAquisicao, { positivo: true }))
  const custosIniciais = campo('custosIniciais', () => dinheiroOpcional(form.custosIniciais) ?? 0)
  const kmInicial = campo('kmInicial', () => inteiroOpcional(form.kmInicial, 0, 2_000_000))

  let financiamento: Financiamento | undefined
  if (form.financiado) {
    const entrada = campo('entrada', () => dinheiroOpcional(form.entrada) ?? 0)
    const parcelas = campo('parcelas', () => {
      const n = inteiroOpcional(form.parcelas, 1, 120)
      if (n === undefined) throw new ErroCampo('Obrigatório.')
      return n
    })
    const valorParcela = campo('valorParcela', () => dinheiroObrigatorio(form.valorParcela, { positivo: true }))
    const primeiraParcela = campo('primeiraParcela', () => dataObrigatoria(form.primeiraParcela))
    if (entrada !== undefined && valorAquisicao !== undefined && entrada >= valorAquisicao) {
      erro('entrada', 'A entrada deve ser menor que o valor de aquisição.')
    }
    financiamento = { entrada, parcelas, valorParcela, primeiraParcela }
  }

  const valorMercado = campo('valorMercado', () => dinheiroOpcional(form.valorMercado, { positivo: true }))
  const valorMercadoData = campo('valorMercadoData', () => dataOpcional(form.valorMercadoData))
  if (valorMercado !== undefined && !valorMercadoData) erro('valorMercadoData', 'Informe a data da cotação.')
  const residualEstimado = campo('residualEstimado', () => dinheiroOpcional(form.residualEstimado))
  const vidaUtilMeses = campo('vidaUtilMeses', () => inteiroOpcional(form.vidaUtilMeses, 1, 600))

  let dataVenda: string | undefined
  let valorVenda: number | undefined
  if (form.situacao === 'vendido') {
    dataVenda = campo('dataVenda', () => dataObrigatoria(form.dataVenda))
    valorVenda = campo('valorVenda', () => dinheiroObrigatorio(form.valorVenda, { positivo: true }))
  }

  if (temErros()) return { ok: false, erros }

  const dados: DadosVeiculo = {
    placa, marca, modelo, dataAquisicao, valorAquisicao, custosIniciais,
    administracao: form.administracao, situacao: form.situacao,
  }
  const extras: Partial<DadosVeiculo> = {
    idGestora: opcional(form.idGestora), apelido: opcional(form.apelido), anoFab, anoMod, cor: opcional(form.cor),
    renavam: opcional(form.renavam), chassi: opcional(form.chassi)?.toUpperCase(), kmInicial, financiamento,
    valorMercado, valorMercadoData: valorMercado !== undefined ? valorMercadoData : undefined, residualEstimado,
    vidaUtilMeses, dataVenda, valorVenda, foto: atual?.foto, anexos: atual?.anexos?.length ? atual.anexos : undefined,
    obs: opcional(form.obs),
  }
  for (const [chave, valor] of Object.entries(extras)) {
    if (valor !== undefined) (dados as unknown as Record<string, unknown>)[chave] = valor
  }
  return { ok: true, dados }
}
