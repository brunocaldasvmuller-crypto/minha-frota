import { nivelPorDias, textoDias, type AlertaApp } from './alertas'
import { diasAte } from './datas'
import type { CampoEsquema } from './esquema'
import type { RegistroModulo } from './registroModulo'

/** Período em que o motorista ficou com um carro (informado pela gestora ou pelo contrato direto). */
export interface PeriodoCarro {
  veiculoId: string
  inicio: string
  /** vazio = continua com o carro */
  fim?: string
}

export interface Motorista extends RegistroModulo {
  nome: string
  telefone?: string
  vinculo?: 'gestora' | 'direto'
  /** só no aluguel direto, validado */
  cpf?: string
  cnhNumero?: string
  cnhCategoria?: string
  cnhValidade?: string
  cnhEar?: boolean
  inicio?: string
  ativo?: 'ativo' | 'inativo'
  obs?: string
  periodos?: PeriodoCarro[]
}

/** Confere os dígitos verificadores do CPF. */
export function cpfValido(cpf: string): boolean {
  const d = cpf.replace(/\D/g, '')
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const digito = (n: number) => {
    let soma = 0
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i)
    const r = (soma * 10) % 11
    return r === 10 ? 0 : r
  }
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10])
}

export function formatarCpf(cpf: string): string {
  const d = cpf.replace(/\D/g, '')
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : cpf
}

export const ESQUEMA_MOTORISTA: CampoEsquema[] = [
  { chave: 'nome', rotulo: 'Nome *', tipo: 'texto', obrigatorio: true },
  { chave: 'telefone', rotulo: 'Telefone (WhatsApp)', tipo: 'telefone' },
  {
    chave: 'vinculo',
    rotulo: 'Como dirige nossos carros',
    tipo: 'selecao',
    opcoes: [
      { valor: 'gestora', rotulo: 'Pela gestora' },
      { valor: 'direto', rotulo: 'Aluguel direto' },
    ],
    obrigatorio: true,
    padrao: 'gestora',
  },
  { chave: 'cpf', rotulo: 'CPF', tipo: 'cpf', quando: (f) => f.vinculo === 'direto', dica: 'Só no aluguel direto. Na gestora, não guardamos CPF.' },
  { chave: 'cnhNumero', rotulo: 'CNH (número)', tipo: 'texto', metade: true },
  { chave: 'cnhCategoria', rotulo: 'Categoria', tipo: 'texto', maiusculas: true, metade: true, placeholder: 'B' },
  { chave: 'cnhValidade', rotulo: 'Validade da CNH', tipo: 'data', metade: true },
  { chave: 'cnhEar', rotulo: 'CNH com EAR', tipo: 'sim-nao', metade: true },
  { chave: 'inicio', rotulo: 'Início', tipo: 'data', metade: true },
  {
    chave: 'ativo',
    rotulo: 'Situação',
    tipo: 'selecao',
    opcoes: [
      { valor: 'ativo', rotulo: 'Ativo' },
      { valor: 'inativo', rotulo: 'Inativo' },
    ],
    obrigatorio: true,
    padrao: 'ativo',
    metade: true,
  },
  { chave: 'obs', rotulo: 'Observações', tipo: 'area' },
]

/** Valida o que o esquema não valida sozinho (CPF). Devolve erros por campo. */
export function validarMotorista(m: Pick<Motorista, 'cpf' | 'vinculo'>): Record<string, string> {
  if (m.vinculo === 'direto' && m.cpf && !cpfValido(m.cpf)) return { cpf: 'CPF inválido.' }
  return {}
}

/** Limpa o CPF: só dígitos e só no aluguel direto. */
export function normalizarMotorista<T extends Pick<Motorista, 'cpf' | 'vinculo'>>(m: T): T {
  const copia = { ...m }
  if (copia.vinculo !== 'direto' || !copia.cpf) delete copia.cpf
  else copia.cpf = copia.cpf.replace(/\D/g, '')
  return copia
}

export function nomeMotorista(m: Pick<Motorista, 'nome'> | undefined): string {
  return m?.nome ?? 'motorista não encontrado'
}

function dentro(p: PeriodoCarro, data: string): boolean {
  return p.inicio <= data && (!p.fim || data <= p.fim)
}

/** Quem estava com o carro numa data (pelos períodos informados). Mais de um = ambíguo, devolve todos. */
export function quemEstavaComOCarro(motoristas: Motorista[], veiculoId: string, data: string): Motorista[] {
  return motoristas.filter((m) => m.situacao !== 'cancelado' && (m.periodos ?? []).some((p) => p.veiculoId === veiculoId && dentro(p, data)))
}

/** Período aberto (sem fim) de um carro, se houver. */
export function motoristaAtual(motoristas: Motorista[], veiculoId: string, hoje: string): Motorista | undefined {
  return quemEstavaComOCarro(motoristas, veiculoId, hoje)[0]
}

/** Alertas da CNH dos motoristas ativos (30, 15 e 7 dias). */
export function alertasCnh(motoristas: Motorista[], hoje: string): AlertaApp[] {
  const alertas: AlertaApp[] = []
  for (const m of motoristas) {
    if (m.situacao === 'cancelado' || m.ativo === 'inativo' || !m.cnhValidade) continue
    const dias = diasAte(hoje, m.cnhValidade)
    const nivel = nivelPorDias(dias)
    if (nivel) alertas.push({ nivel, texto: `CNH de ${m.nome}: ${textoDias(dias)}`, rota: `motoristas/${m.id}`, data: m.cnhValidade })
  }
  return alertas
}

// ---------- Ocorrências ----------

export const TIPOS_OCORRENCIA = ['Acidente', 'Avaria', 'Reclamação', 'Carro parado', 'Outro'] as const

export interface Ocorrencia extends RegistroModulo {
  veiculoId: string
  motoristaId?: string
  data: string
  tipo: (typeof TIPOS_OCORRENCIA)[number]
  descricao?: string
  resolvida?: boolean
}

export const ESQUEMA_OCORRENCIA: CampoEsquema[] = [
  { chave: 'veiculoId', rotulo: 'Carro *', tipo: 'carro', obrigatorio: true },
  { chave: 'data', rotulo: 'Data *', tipo: 'data', obrigatorio: true, metade: true },
  { chave: 'tipo', rotulo: 'Tipo *', tipo: 'selecao', opcoes: TIPOS_OCORRENCIA, obrigatorio: true, padrao: 'Avaria', metade: true },
  { chave: 'motoristaId', rotulo: 'Motorista', tipo: 'motorista' },
  { chave: 'descricao', rotulo: 'O que aconteceu', tipo: 'area' },
  { chave: 'resolvida', rotulo: 'Resolvida', tipo: 'sim-nao' },
]
