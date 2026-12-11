import type { RegistroModulo } from '../dominio/registroModulo'
import type { DefinicaoRegistro } from './definicao'
import { MULTAS, VENCIMENTOS } from './documentos'
import { LEITURAS_KM, MANUTENCOES, PLANOS, VISTORIAS } from './manutencao'

/** Todas as coleções dos módulos, na ordem dos menus. */
export const DEFINICOES: DefinicaoRegistro<RegistroModulo>[] = [VENCIMENTOS, MULTAS, MANUTENCOES, PLANOS, VISTORIAS, LEITURAS_KM] as unknown as DefinicaoRegistro<RegistroModulo>[]
