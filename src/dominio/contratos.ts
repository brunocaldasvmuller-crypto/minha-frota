/**
 * Contratos de aluguel direto (sem a gestora): ciclos, cobranças, pagamentos, caução e acerto.
 * Percentuais de multa e juros são configuráveis e só exibidos. [CONFIRMAR COM ADVOGADO]
 */
import type { AlertaApp } from './alertas'
import { adicionarDias, agoraIso, diaDaSemana, diasAte, diasEntre, diasNoMes, formatarData, maiorData, menorData } from './datas'
import { formatarReais } from './dinheiro'
import type { CampoEsquema } from './esquema'
import { criarRegistro } from './registros'
import type { RegistroModulo } from './registroModulo'
import type { Usuario } from './tipos'

export type Periodicidade = 'semanal' | 'quinzenal' | 'mensal'

export interface VeiculoContrato {
  veiculoId: string
  inicio: string
  fim?: string
}

export interface Reajuste {
  /** vale para ciclos que começam a partir desta data */
  data: string
  valor: number
}

export interface Contrato extends RegistroModulo {
  motoristaId: string
  /** períodos com cada carro (troca de carro no meio do contrato) */
  veiculos: VeiculoContrato[]
  /** centavos por ciclo */
  valor: number
  periodicidade: Periodicidade
  /** semanal/quinzenal: 0 = domingo … 6 = sábado; mensal: 1–31 */
  diaVencimento: number
  cobranca: 'inicio' | 'fim'
  inicio: string
  fimPrevisto?: string
  /** data em que o contrato foi encerrado (último dia) */
  fimReal?: string
  estado: 'rascunho' | 'ativo' | 'encerrado'
  caucao?: number
  franquiaKmSemana?: number
  valorKmExcedente?: number
  formaPagamento?: string
  condicoes?: string
  reajustes?: Reajuste[]
  /** ativado sem vistoria de entrega */
  jaEmAndamento?: boolean
  /** campos do formulário: carro atual e dia do vencimento */
  veiculoId?: string
  diaSemana?: string
  diaMes?: number
}

export const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] as const

export const ESQUEMA_CONTRATO: CampoEsquema[] = [
  { chave: 'motoristaId', rotulo: 'Motorista *', tipo: 'motorista', obrigatorio: true },
  { chave: 'veiculoId', rotulo: 'Carro *', tipo: 'carro', obrigatorio: true },
  { chave: 'valor', rotulo: 'Valor por ciclo (R$) *', tipo: 'dinheiro', obrigatorio: true, metade: true },
  {
    chave: 'periodicidade',
    rotulo: 'Periodicidade *',
    tipo: 'selecao',
    opcoes: [
      { valor: 'semanal', rotulo: 'Semanal' },
      { valor: 'quinzenal', rotulo: 'Quinzenal' },
      { valor: 'mensal', rotulo: 'Mensal' },
    ],
    obrigatorio: true,
    padrao: 'semanal',
    metade: true,
  },
  {
    chave: 'diaSemana',
    rotulo: 'Dia do vencimento *',
    tipo: 'selecao',
    opcoes: DIAS_SEMANA.map((d, i) => ({ valor: String(i), rotulo: d })),
    obrigatorio: true,
    padrao: '1',
    metade: true,
    quando: (f) => f.periodicidade !== 'mensal',
  },
  { chave: 'diaMes', rotulo: 'Dia do vencimento *', tipo: 'inteiro', min: 1, max: 31, obrigatorio: true, metade: true, quando: (f) => f.periodicidade === 'mensal' },
  {
    chave: 'cobranca',
    rotulo: 'Cobrança *',
    tipo: 'selecao',
    opcoes: [
      { valor: 'inicio', rotulo: 'No início do ciclo' },
      { valor: 'fim', rotulo: 'No fim do ciclo' },
    ],
    obrigatorio: true,
    padrao: 'inicio',
    metade: true,
  },
  { chave: 'inicio', rotulo: 'Início *', tipo: 'data', obrigatorio: true, metade: true },
  { chave: 'fimPrevisto', rotulo: 'Fim previsto', tipo: 'data', metade: true },
  { chave: 'caucao', rotulo: 'Caução (R$)', tipo: 'dinheiro', metade: true },
  { chave: 'franquiaKmSemana', rotulo: 'Franquia de km por semana', tipo: 'inteiro', min: 0, metade: true },
  { chave: 'valorKmExcedente', rotulo: 'Valor do km excedente (R$)', tipo: 'dinheiro', metade: true },
  { chave: 'formaPagamento', rotulo: 'Forma de pagamento', tipo: 'texto', placeholder: 'Ex.: Pix' },
  { chave: 'condicoes', rotulo: 'Condições', tipo: 'area' },
]

// ---------- Ciclos ----------

export interface Ciclo {
  inicio: string
  fim: string
  /** dias cobrados */
  dias: number
  /** dias do ciclo cheio */
  diasCiclo: number
  valor: number
  vencimento: string
}

function diaDoMes(ano: number, mes: number, dia: number): string {
  return `${ano}-${String(mes).padStart(2, '0')}-${String(Math.min(dia, diasNoMes(ano, mes))).padStart(2, '0')}`
}

function mesSeguinte(data: string, passo = 1): [number, number] {
  const [a, m] = data.split('-').map(Number) as [number, number]
  const total = a * 12 + (m - 1) + passo
  return [Math.floor(total / 12), (total % 12) + 1]
}

/** Primeira âncora (dia de vencimento) ≥ data. */
export function primeiraAncora(c: Pick<Contrato, 'periodicidade' | 'diaVencimento'>, data: string): string {
  if (c.periodicidade === 'mensal') {
    const [a, m] = data.split('-').map(Number) as [number, number]
    const nesteMes = diaDoMes(a, m, c.diaVencimento)
    if (nesteMes >= data) return nesteMes
    const [a2, m2] = mesSeguinte(data)
    return diaDoMes(a2, m2, c.diaVencimento)
  }
  return adicionarDias(data, (c.diaVencimento - diaDaSemana(data) + 7) % 7)
}

function passoAncora(c: Pick<Contrato, 'periodicidade' | 'diaVencimento'>, ancora: string, passo: 1 | -1): string {
  if (c.periodicidade === 'semanal') return adicionarDias(ancora, 7 * passo)
  if (c.periodicidade === 'quinzenal') return adicionarDias(ancora, 14 * passo)
  const [a, m] = mesSeguinte(ancora, passo)
  return diaDoMes(a, m, c.diaVencimento)
}

/** Valor por ciclo vigente numa data (reajustes valem para ciclos que começam a partir da data deles). */
export function valorVigente(c: Pick<Contrato, 'valor' | 'reajustes'>, data: string): number {
  const r = [...(c.reajustes ?? [])].filter((x) => x.data <= data).sort((a, b) => a.data.localeCompare(b.data)).at(-1)
  return r ? r.valor : c.valor
}

function montarCiclo(c: Contrato, inicio: string, fimCheio: string, inicioCheio: string, fimContrato?: string): Ciclo {
  const fim = fimContrato && fimContrato < fimCheio ? fimContrato : fimCheio
  const dias = diasEntre(inicio, fim)
  const diasCiclo = diasEntre(inicioCheio, fimCheio)
  return {
    inicio,
    fim,
    dias,
    diasCiclo,
    valor: Math.round((valorVigente(c, inicio) * dias) / diasCiclo),
    vencimento: c.cobranca === 'inicio' ? inicio : adicionarDias(fim, 1),
  }
}

/** Último dia do contrato: encerramento, ou o fim previsto. */
export function fimDoContrato(c: Pick<Contrato, 'fimReal' | 'fimPrevisto'>): string | undefined {
  return c.fimReal ?? c.fimPrevisto
}

/**
 * Ciclos do contrato desde o início: os que já começaram até `hoje` e mais `aFrente` ciclos futuros,
 * sem passar do fim. Ciclo parcial no começo (até a véspera da primeira âncora) e no fim (cortado no fim).
 */
export function gerarCiclos(c: Contrato, hoje: string, aFrente = 8): Ciclo[] {
  const fim = fimDoContrato(c)
  const ciclos: Ciclo[] = []
  const a0 = primeiraAncora(c, c.inicio)
  if (a0 > c.inicio) ciclos.push(montarCiclo(c, c.inicio, adicionarDias(a0, -1), passoAncora(c, a0, -1), fim))
  let atual = a0
  let futuros = ciclos.filter((x) => x.inicio > hoje).length
  while ((!fim || atual <= fim) && (atual <= hoje || futuros < aFrente)) {
    const proxima = passoAncora(c, atual, 1)
    const ciclo = montarCiclo(c, atual, adicionarDias(proxima, -1), atual, fim)
    ciclos.push(ciclo)
    if (ciclo.inicio > hoje) futuros++
    atual = proxima
    if (ciclos.length > 2000) break
  }
  return ciclos.filter((x) => !fim || x.inicio <= fim)
}

// ---------- Cobranças ----------

export interface Cobranca extends RegistroModulo {
  contratoId: string
  motoristaId: string
  veiculoId: string
  inicio: string
  fim: string
  dias: number
  diasCiclo: number
  valor: number
  vencimento: string
  /** cobrança avulsa (km excedente, avaria…) */
  descricao?: string
  avulsa?: boolean
  perdida?: boolean
  perdidaEm?: string
  motivoPerda?: string
}

export function idCobranca(contratoId: string, inicio: string): string {
  return `${contratoId}:${inicio}`
}

/** Carro do contrato numa data. */
export function carroNaData(c: Pick<Contrato, 'veiculos'>, data: string): string | undefined {
  return c.veiculos.find((v) => v.inicio <= data && (!v.fim || data <= v.fim))?.veiculoId ?? c.veiculos[0]?.veiculoId
}

/**
 * Acerta as cobranças com os ciclos do contrato: cria as que faltam, atualiza as sem pagamento que mudaram
 * (reajuste, renovação) e, no encerramento, recalcula a última e cancela as seguintes.
 * Devolve só as cobranças a gravar.
 */
export function sincronizarCobrancas(c: Contrato, existentes: Cobranca[], pagamentos: Pagamento[], hoje: string, usuario: Usuario, agora: Date = new Date()): Cobranca[] {
  if (c.estado === 'rascunho' || c.situacao === 'cancelado') return []
  const momento = agoraIso(agora)
  const doContrato = new Map(existentes.filter((x) => x.contratoId === c.id && !x.avulsa).map((x) => [x.id, x]))
  const desejados = gerarCiclos(c, hoje)
  const gravar: Cobranca[] = []
  for (const ciclo of desejados) {
    const id = idCobranca(c.id, ciclo.inicio)
    const atual = doContrato.get(id)
    doContrato.delete(id)
    const veiculoId = carroNaData(c, ciclo.inicio) ?? ''
    if (!atual) {
      gravar.push({ id, criado_em: momento, atualizado_em: momento, registrado_por: usuario, situacao: 'ok', contratoId: c.id, motoristaId: c.motoristaId, veiculoId, ...ciclo })
      continue
    }
    if (atual.situacao === 'cancelado') continue
    const mudou = atual.valor !== ciclo.valor || atual.fim !== ciclo.fim || atual.vencimento !== ciclo.vencimento
    const cortadoNoFim = atual.fim !== ciclo.fim
    if (mudou && (pagoDaCobranca(id, pagamentos) === 0 || cortadoNoFim)) {
      gravar.push({ ...atual, ...ciclo, atualizado_em: momento, registrado_por: usuario })
    }
  }
  // Ciclos que não existem mais (contrato encerrado ou fim antecipado): cancelar.
  const fim = fimDoContrato(c)
  for (const sobra of doContrato.values()) {
    if (sobra.situacao === 'cancelado' || !fim || sobra.inicio <= fim) continue
    gravar.push({ ...sobra, situacao: 'cancelado', motivoCancelamento: 'Contrato encerrado antes deste ciclo', canceladoEm: momento, atualizado_em: momento, registrado_por: usuario })
  }
  return gravar
}

// ---------- Pagamentos ----------

export interface Aplicacao {
  cobrancaId: string
  valor: number
}

export interface Pagamento extends RegistroModulo {
  motoristaId: string
  data: string
  /** centavos recebidos (0 quando só aplica crédito) */
  valor: number
  origem: 'dinheiro' | 'credito' | 'caucao'
  forma?: string
  aplicacoes: Aplicacao[]
  obs?: string
}

export function pagoDaCobranca(cobrancaId: string, pagamentos: Pagamento[]): number {
  let total = 0
  for (const p of pagamentos) {
    if (p.situacao === 'cancelado') continue
    for (const a of p.aplicacoes) if (a.cobrancaId === cobrancaId) total += a.valor
  }
  return total
}

export function saldoCobranca(cob: Cobranca, pagamentos: Pagamento[]): number {
  if (cob.situacao === 'cancelado' || cob.perdida) return 0
  return Math.max(0, cob.valor - pagoDaCobranca(cob.id, pagamentos))
}

export type SituacaoCobranca = 'paga' | 'a-vencer' | 'parcial' | 'vencida' | 'cancelada' | 'perdida'

export const ROTULO_SITUACAO: Record<SituacaoCobranca, string> = {
  paga: 'paga',
  'a-vencer': 'a vencer',
  parcial: 'parcial',
  vencida: 'vencida',
  cancelada: 'cancelada',
  perdida: 'perdida',
}

export function situacaoCobranca(cob: Cobranca, pagamentos: Pagamento[], hoje: string, toleranciaDias: number): SituacaoCobranca {
  if (cob.situacao === 'cancelado') return 'cancelada'
  if (cob.perdida) return 'perdida'
  const pago = pagoDaCobranca(cob.id, pagamentos)
  if (pago >= cob.valor) return 'paga'
  if (diasAte(hoje, cob.vencimento) < -toleranciaDias) return 'vencida'
  return pago > 0 ? 'parcial' : 'a-vencer'
}

/**
 * Aplica um valor nas cobranças em aberto, da mais antiga para a mais nova, com prioridade para `prioridade`.
 * A sobra vira crédito do motorista.
 */
export function planejarAplicacao(valor: number, abertas: { id: string; vencimento: string; inicio: string; saldo: number }[], prioridade?: string): { aplicacoes: Aplicacao[]; sobra: number } {
  const ordem = [...abertas]
    .filter((c) => c.saldo > 0)
    .sort((a, b) => Number(b.id === prioridade) - Number(a.id === prioridade) || a.vencimento.localeCompare(b.vencimento) || a.inicio.localeCompare(b.inicio))
  let resta = valor
  const aplicacoes: Aplicacao[] = []
  for (const c of ordem) {
    if (resta <= 0) break
    const v = Math.min(resta, c.saldo)
    aplicacoes.push({ cobrancaId: c.id, valor: v })
    resta -= v
  }
  return { aplicacoes, sobra: resta }
}

/** Crédito do motorista: tudo que recebemos menos tudo que já foi aplicado em cobranças. */
export function creditoMotorista(motoristaId: string, pagamentos: Pagamento[]): number {
  let total = 0
  for (const p of pagamentos) {
    if (p.motoristaId !== motoristaId || p.situacao === 'cancelado') continue
    total += p.valor - p.aplicacoes.reduce((s, a) => s + a.valor, 0)
  }
  return total
}

/** Encargos estimados (só exibidos). Sem percentuais configurados: null. [CONFIRMAR COM ADVOGADO] */
export function encargosEstimados(saldo: number, diasAtraso: number, multaPct?: number, jurosDiaPct?: number): number | null {
  if (multaPct === undefined && jurosDiaPct === undefined) return null
  if (saldo <= 0 || diasAtraso <= 0) return 0
  return Math.round(saldo * ((multaPct ?? 0) / 100) + saldo * ((jurosDiaPct ?? 0) / 100) * diasAtraso)
}

// ---------- Caução ----------

export interface MovimentoCaucao extends RegistroModulo {
  contratoId: string
  motoristaId: string
  tipo: 'recebida' | 'usada' | 'devolvida'
  valor: number
  data: string
  obs?: string
}

export function saldoCaucao(contratoId: string, movimentos: MovimentoCaucao[]): number {
  return movimentos
    .filter((m) => m.contratoId === contratoId && m.situacao !== 'cancelado')
    .reduce((s, m) => s + (m.tipo === 'recebida' ? m.valor : -m.valor), 0)
}

// ---------- Veículo livre ----------

function sobrepoe(i1: string, f1: string | undefined, i2: string, f2: string | undefined): boolean {
  return i1 <= (f2 ?? '9999-12-31') && i2 <= (f1 ?? '9999-12-31')
}

/** Outro contrato com o mesmo carro no mesmo período (impede salvar). */
export function conflitoDeCarro(contratos: Contrato[], contratoId: string, veiculoId: string, inicio: string, fim?: string): Contrato | undefined {
  return contratos.find(
    (o) =>
      o.id !== contratoId &&
      o.situacao !== 'cancelado' &&
      o.veiculos.some((v) => v.veiculoId === veiculoId && sobrepoe(v.inicio, v.fim ?? fimDoContrato(o), inicio, fim)),
  )
}

/** Troca o carro a partir de uma data: fecha o período atual na véspera e abre o novo. */
export function trocarCarro(c: Contrato, novoVeiculoId: string, data: string): VeiculoContrato[] {
  const vespera = adicionarDias(data, -1)
  const veiculos = c.veiculos.map((v) => (!v.fim || v.fim >= data ? { ...v, fim: vespera } : v)).filter((v) => !v.fim || v.fim >= v.inicio)
  return [...veiculos, { veiculoId: novoVeiculoId, inicio: data }]
}

// ---------- Receita por competência ----------

/** Receita de aluguel direto de um carro no período: cobranças espalhadas por dia, no carro em uso em cada dia. */
export function receitaDiretaCarro(veiculoId: string, inicio: string, fim: string, contratos: Contrato[], cobrancas: Cobranca[]): number {
  const porId = new Map(contratos.map((c) => [c.id, c]))
  let total = 0
  for (const cob of cobrancas) {
    if (cob.situacao === 'cancelado' || cob.perdida || cob.fim < inicio || cob.inicio > fim) continue
    const c = porId.get(cob.contratoId)
    if (!c) continue // contrato cancelado: não conta
    const porDia = cob.valor / cob.dias
    let dia = maiorData(cob.inicio, inicio)
    const ultimo = menorData(cob.fim, fim)
    while (dia <= ultimo) {
      const carro = cob.avulsa ? cob.veiculoId : carroNaData(c, dia)
      if (carro === veiculoId) total += porDia
      dia = adicionarDias(dia, 1)
    }
  }
  return total
}

/** Dias do carro cobrados em contratos diretos no período. */
export function diasDiretosCarro(veiculoId: string, inicio: string, fim: string, contratos: Contrato[], cobrancas: Cobranca[]): number {
  const porId = new Map(contratos.map((c) => [c.id, c]))
  const dias = new Set<string>()
  for (const cob of cobrancas) {
    if (cob.avulsa || cob.situacao === 'cancelado' || cob.fim < inicio || cob.inicio > fim) continue
    const c = porId.get(cob.contratoId)
    if (!c) continue
    let dia = maiorData(cob.inicio, inicio)
    const ultimo = menorData(cob.fim, fim)
    while (dia <= ultimo) {
      if (carroNaData(c, dia) === veiculoId) dias.add(dia)
      dia = adicionarDias(dia, 1)
    }
  }
  return dias.size
}

/**
 * Recebimentos (pagamentos aplicados) de um carro, pela data do pagamento: para o caixa e o payback.
 * Se o carro foi trocado no meio do ciclo, o valor recebido é dividido pelos dias de cada carro.
 */
export function recebimentosDoCarro(veiculoId: string, cobrancas: Cobranca[], pagamentos: Pagamento[], contratos: Contrato[] = []): { data: string; valor: number }[] {
  const porId = new Map(cobrancas.map((c) => [c.id, c]))
  const contratoPorId = new Map(contratos.map((c) => [c.id, c]))
  const fracao = (cob: Cobranca): number => {
    const c = contratoPorId.get(cob.contratoId)
    if (cob.avulsa || !c) return cob.veiculoId === veiculoId ? 1 : 0
    let meus = 0
    for (let dia = cob.inicio; dia <= cob.fim; dia = adicionarDias(dia, 1)) if (carroNaData(c, dia) === veiculoId) meus++
    return meus / cob.dias
  }
  const movs: { data: string; valor: number }[] = []
  for (const p of pagamentos) {
    if (p.situacao === 'cancelado' || p.origem === 'credito') continue
    for (const a of p.aplicacoes) {
      const cob = porId.get(a.cobrancaId)
      const f = cob ? fracao(cob) : 0
      if (f > 0) movs.push({ data: p.data, valor: a.valor * f })
    }
  }
  return movs
}

// ---------- Acerto final ----------

export interface Acerto {
  saldoAberto: number
  credito: number
  caucao: number
  kmRodados?: number
  kmFranquia?: number
  kmExcedente?: number
  valorKmSugerido?: number
}

export function calcularAcerto(args: {
  contrato: Contrato
  saldoAberto: number
  credito: number
  caucao: number
  kmEntrega?: number
  kmDevolucao?: number
}): Acerto {
  const { contrato: c } = args
  const r: Acerto = { saldoAberto: args.saldoAberto, credito: args.credito, caucao: args.caucao }
  if (args.kmEntrega !== undefined && args.kmDevolucao !== undefined) {
    r.kmRodados = args.kmDevolucao - args.kmEntrega
    if (c.franquiaKmSemana) {
      const fim = fimDoContrato(c) ?? c.inicio
      const semanas = diasEntre(c.inicio, fim) / 7
      r.kmFranquia = Math.round(c.franquiaKmSemana * semanas)
      r.kmExcedente = Math.max(0, r.kmRodados - r.kmFranquia)
      if (c.valorKmExcedente) r.valorKmSugerido = r.kmExcedente * c.valorKmExcedente
    }
  }
  return r
}

export function novaCobrancaAvulsa(c: Contrato, valor: number, descricao: string, data: string, usuario: Usuario): Cobranca {
  const r = criarRegistro(
    {
      situacao: 'ok' as const,
      contratoId: c.id,
      motoristaId: c.motoristaId,
      veiculoId: carroNaData(c, data) ?? '',
      inicio: data,
      fim: data,
      dias: 1,
      diasCiclo: 1,
      valor,
      vencimento: data,
      descricao,
      avulsa: true,
    },
    usuario,
  )
  return { ...r, id: `${c.id}:avulsa:${r.id.slice(0, 8)}` }
}

// ---------- Textos ----------

export function descreverCiclo(cob: Pick<Cobranca, 'inicio' | 'fim' | 'dias' | 'diasCiclo' | 'descricao'>): string {
  if (cob.descricao) return cob.descricao
  const periodo = `${formatarData(cob.inicio).slice(0, 5)} a ${formatarData(cob.fim).slice(0, 5)}`
  return cob.dias < cob.diasCiclo ? `${periodo} (${cob.dias} de ${cob.diasCiclo} dias)` : periodo
}

export function mensagemLembrete(nome: string, cob: Cobranca, saldo: number, forma?: string): string {
  const primeiro = nome.split(' ')[0]
  return `Olá, ${primeiro}! Lembrete do aluguel do carro: ${descreverCiclo(cob)}, ${formatarReais(saldo)} com vencimento em ${formatarData(cob.vencimento)}.${forma ? ` Pagamento: ${forma}.` : ''} Obrigado!`
}

export function descreverVencimento(c: Pick<Contrato, 'periodicidade' | 'diaVencimento'>): string {
  if (c.periodicidade === 'mensal') return `todo dia ${c.diaVencimento}`
  return `${c.periodicidade === 'quinzenal' ? 'a cada 2 semanas, ' : 'toda '}${DIAS_SEMANA[c.diaVencimento]}`
}

// ---------- Modelo do contrato (PDF) ----------

/** Modelo de EXEMPLO. Não é orientação jurídica. [CONFIRMAR COM ADVOGADO] */
export const MODELO_CONTRATO_PADRAO = `CONTRATO DE LOCAÇÃO DE VEÍCULO
[MODELO DE EXEMPLO — CONFIRMAR COM ADVOGADO ANTES DE USAR]

LOCADOR: {{locador}}
LOCATÁRIO: {{motorista}}, CPF {{cpf}}, CNH {{cnh}}, telefone {{telefone}}.

1. OBJETO
O LOCADOR aluga ao LOCATÁRIO o veículo {{carro}}, placa {{placa}}, Renavam {{renavam}}, cor {{cor}}, ano {{ano}}.

2. PRAZO
Início em {{inicio}}. Término previsto em {{fim}}.

3. VALOR E PAGAMENTO
Valor de {{valor}} por ciclo {{periodicidade}}, com vencimento {{vencimento}}, cobrado {{momento_cobranca}}.
Forma de pagamento: {{forma_pagamento}}.

4. CAUÇÃO
Caução de {{caucao}}, devolvida ao fim do contrato, descontados valores em aberto e avarias apuradas na vistoria de devolução.

5. QUILOMETRAGEM
Franquia de {{franquia_km}} km por semana. Km excedente: {{valor_km}} por km.

6. CONDIÇÕES
{{condicoes}}

7. VISTORIAS
O veículo é entregue e devolvido com vistoria registrada por fotos.

{{cidade_data}}

_______________________________          _______________________________
LOCADOR                                  LOCATÁRIO
`

const PERIODICIDADE_TEXTO: Record<Periodicidade, string> = { semanal: 'semanal', quinzenal: 'quinzenal', mensal: 'mensal' }

/** Troca as variáveis {{nome}} do modelo. Variável sem valor vira uma linha para preencher à mão. */
export function preencherModelo(modelo: string, vars: Record<string, string | undefined>): string {
  return modelo.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, chave: string) => vars[chave]?.trim() || '____________')
}

export function variaveisContrato(args: {
  contrato: Contrato
  motorista?: { nome: string; cpf?: string; cnhNumero?: string; telefone?: string }
  veiculo?: { marca: string; modelo: string; placa: string; renavam?: string; cor?: string; anoFab?: number; anoMod?: number }
  locador?: string
  cidade?: string
  hoje: string
}): Record<string, string | undefined> {
  const { contrato: c, motorista: m, veiculo: v } = args
  const cpf = m?.cpf?.replace(/\D/g, '')
  return {
    locador: args.locador,
    motorista: m?.nome,
    cpf: cpf && cpf.length === 11 ? `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}` : undefined,
    cnh: m?.cnhNumero,
    telefone: m?.telefone,
    carro: v ? `${v.marca} ${v.modelo}` : undefined,
    placa: v?.placa,
    renavam: v?.renavam,
    cor: v?.cor,
    ano: v?.anoFab ? `${v.anoFab}${v.anoMod ? `/${v.anoMod}` : ''}` : undefined,
    valor: formatarReais(valorVigente(c, args.hoje)),
    periodicidade: PERIODICIDADE_TEXTO[c.periodicidade],
    vencimento: descreverVencimento(c),
    momento_cobranca: c.cobranca === 'inicio' ? 'no início de cada ciclo' : 'ao fim de cada ciclo',
    inicio: formatarData(c.inicio),
    fim: c.fimPrevisto ? formatarData(c.fimPrevisto) : undefined,
    caucao: c.caucao ? formatarReais(c.caucao) : 'sem caução',
    franquia_km: c.franquiaKmSemana?.toLocaleString('pt-BR'),
    valor_km: c.valorKmExcedente ? formatarReais(c.valorKmExcedente) : undefined,
    forma_pagamento: c.formaPagamento,
    condicoes: c.condicoes,
    cidade_data: `${args.cidade ? `${args.cidade}, ` : ''}${formatarData(args.hoje)}`,
  }
}

/** Cobranças vencidas, para os alertas do Início. */
export function alertasCobrancas(
  cobrancas: Cobranca[],
  pagamentos: Pagamento[],
  hoje: string,
  toleranciaDias: number,
  nome: (motoristaId: string) => string,
): AlertaApp[] {
  const porMotorista = new Map<string, { saldo: number; desde: string; contratoId: string }>()
  for (const cob of cobrancas) {
    if (situacaoCobranca(cob, pagamentos, hoje, toleranciaDias) !== 'vencida') continue
    const atual = porMotorista.get(cob.motoristaId) ?? { saldo: 0, desde: cob.vencimento, contratoId: cob.contratoId }
    atual.saldo += saldoCobranca(cob, pagamentos)
    if (cob.vencimento < atual.desde) atual.desde = cob.vencimento
    porMotorista.set(cob.motoristaId, atual)
  }
  return [...porMotorista].map(([id, a]) => ({
    nivel: 'vencido' as const,
    texto: `${nome(id)}: ${formatarReais(a.saldo)} vencido desde ${formatarData(a.desde)}`,
    rota: `contratos/${a.contratoId}`,
    data: a.desde,
  }))
}
