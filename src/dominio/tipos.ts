/** Quem usa o aparelho. Cada celular guarda o seu. */
export const USUARIOS = ['Bruno', 'Marcio'] as const
export type Usuario = (typeof USUARIOS)[number]

/** Campos que todo registro gravado tem. */
export interface RegistroBase {
  id: string
  /** Data e hora ISO 8601 (UTC) da criação. */
  criado_em: string
  /** Data e hora ISO 8601 (UTC) da última alteração. Decide quem vence num conflito. */
  atualizado_em: string
  registrado_por: Usuario
}

