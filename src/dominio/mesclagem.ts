import type { RegistroBase } from './tipos'

/** Mesmo registro alterado nos dois aparelhos ao mesmo tempo. */
export interface Conflito {
  id: string
  /** Qual versão ficou: a deste aparelho ou a que já estava gravada pelo outro. */
  vencedor: 'local' | 'remoto'
}

export interface ResultadoMescla<T> {
  itens: T[]
  conflitos: Conflito[]
}

/** Comparação de conteúdo que não depende da ordem das chaves. */
export function mesmoConteudo(a: unknown, b: unknown): boolean {
  return serializarOrdenado(a) === serializarOrdenado(b)
}

function serializarOrdenado(valor: unknown): string {
  return JSON.stringify(valor, (_chave, v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const obj = v as Record<string, unknown>
      return Object.fromEntries(Object.keys(obj).sort().map((k) => [k, obj[k]]))
    }
    return v
  })
}

/**
 * Mescla por id em três vias.
 *
 * - `base`: a versão que este aparelho leu (e sobre a qual fez as mudanças);
 * - `local`: a versão deste aparelho, com as mudanças;
 * - `remoto`: a versão que está gravada agora (o outro aparelho salvou antes).
 *
 * Registros novos dos dois lados entram. Se só um lado alterou um registro, vale essa alteração.
 * Se os dois alteraram o mesmo registro de forma diferente, vale o de `atualizado_em` mais recente
 * (empate: fica o que já estava gravado) e o caso é devolvido em `conflitos` para o app avisar.
 * Registros não são apagados: um registro que sumiu de um dos lados continua.
 */
export function mesclarPorId<T extends RegistroBase>(base: T[], local: T[], remoto: T[]): ResultadoMescla<T> {
  const porIdBase = new Map(base.map((r) => [r.id, r]))
  const porIdLocal = new Map(local.map((r) => [r.id, r]))
  const idsRemoto = new Set(remoto.map((r) => r.id))
  const conflitos: Conflito[] = []

  const itens: T[] = remoto.map((r) => {
    const l = porIdLocal.get(r.id)
    if (!l) return r
    const b = porIdBase.get(r.id)
    const localMudou = !b || !mesmoConteudo(l, b)
    const remotoMudou = !b || !mesmoConteudo(r, b)
    if (!localMudou) return r
    if (!remotoMudou) return l
    if (mesmoConteudo(l, r)) return r
    const vencedor = l.atualizado_em > r.atualizado_em ? 'local' : 'remoto'
    conflitos.push({ id: r.id, vencedor })
    return vencedor === 'local' ? l : r
  })

  for (const l of local) {
    if (!idsRemoto.has(l.id)) itens.push(l)
  }

  return { itens, conflitos }
}
