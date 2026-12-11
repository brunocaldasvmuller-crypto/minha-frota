import type { RegistroModulo } from '../dominio/registroModulo'
import type { DefinicaoRegistro } from './definicao'
import { MULTAS, VENCIMENTOS } from './documentos'
import { LEITURAS_KM, MANUTENCOES, PLANOS, VISTORIAS } from './manutencao'
import { MOTORISTAS, OCORRENCIAS } from './motoristas'

/** Todas as coleções dos módulos, na ordem dos menus. */
export const DEFINICOES: DefinicaoRegistro<RegistroModulo>[] = [VENCIMENTOS, MULTAS, MANUTENCOES, PLANOS, VISTORIAS, LEITURAS_KM, MOTORISTAS, OCORRENCIAS] as unknown as DefinicaoRegistro<RegistroModulo>[]
