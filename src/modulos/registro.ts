import type { RegistroModulo } from '../dominio/registroModulo'
import type { DefinicaoRegistro } from './definicao'
import { MULTAS, VENCIMENTOS } from './documentos'

/** Todas as coleções dos módulos, na ordem dos menus. */
export const DEFINICOES: DefinicaoRegistro<RegistroModulo>[] = [VENCIMENTOS, MULTAS] as unknown as DefinicaoRegistro<RegistroModulo>[]
