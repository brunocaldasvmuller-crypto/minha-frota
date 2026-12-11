import type { RegistroModulo } from '../dominio/registroModulo'
import type { DefinicaoRegistro } from './definicao'
import { DEFINICOES } from './registro'

/** Coleções que aparecem na ficha do motorista (adiado para evitar import circular). */
export function DEFINICOES_MOTORISTA(): DefinicaoRegistro<RegistroModulo>[] {
  return DEFINICOES.filter((d) => d.motoristaDe && d.colecao !== 'vencimentos')
}
