import { agoraIso } from './datas'
import type { RegistroBase, Usuario } from './tipos'

export function novoId(): string {
  return crypto.randomUUID()
}

/** Cria um registro novo com id, datas e autor preenchidos. */
export function criarRegistro<T extends object>(
  dados: T,
  usuario: Usuario,
  agora: Date = new Date(),
): T & RegistroBase {
  const momento = agoraIso(agora)
  return { ...dados, id: novoId(), criado_em: momento, atualizado_em: momento, registrado_por: usuario }
}

/** Aplica mudanças num registro e atualiza atualizado_em e registrado_por. */
export function alterarRegistro<T extends RegistroBase>(
  registro: T,
  mudancas: Partial<Omit<T, keyof RegistroBase>>,
  usuario: Usuario,
  agora: Date = new Date(),
): T {
  return { ...registro, ...mudancas, atualizado_em: agoraIso(agora), registrado_por: usuario }
}

/** Substitui (pelo id) ou acrescenta registros numa lista, sem alterar a original. */
export function aplicarAlteracoes<T extends RegistroBase>(itens: T[], alterados: T[]): T[] {
  const resultado = [...itens]
  for (const alterado of alterados) {
    const posicao = resultado.findIndex((item) => item.id === alterado.id)
    if (posicao >= 0) resultado[posicao] = alterado
    else resultado.push(alterado)
  }
  return resultado
}
