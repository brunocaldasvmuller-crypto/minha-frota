import type { RegistroModulo } from './registroModulo'

export interface Motorista extends RegistroModulo {
  nome: string
  telefone?: string
  ativo?: boolean
}

export function nomeMotorista(m: Pick<Motorista, 'nome'> | undefined): string {
  return m?.nome ?? 'motorista não encontrado'
}
