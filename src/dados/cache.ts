/** Cópia local da última leitura de cada coleção, para funcionar sem internet. */

export interface CopiaColecao<T> {
  itens: T[]
  /** sha do arquivo no GitHub; null se o arquivo ainda não existe. */
  sha: string | null
  /** Data e hora ISO da leitura. */
  lidoEm: string
}

export interface Cache {
  obter<T>(colecao: string): CopiaColecao<T> | null
  guardar<T>(colecao: string, copia: CopiaColecao<T>): void
  limpar(): void
}

export function criarCacheMemoria(): Cache {
  const mapa = new Map<string, unknown>()
  return {
    obter: <T>(colecao: string) => (mapa.get(colecao) as CopiaColecao<T> | undefined) ?? null,
    guardar: (colecao, copia) => void mapa.set(colecao, copia),
    limpar: () => mapa.clear(),
  }
}

/** Cache no localStorage do aparelho, separado por repositório. */
export function criarCacheLocal(repositorio: string): Cache {
  const prefixo = `frota:cache:${repositorio}:`
  return {
    obter<T>(colecao: string) {
      const texto = localStorage.getItem(prefixo + colecao)
      return texto ? (JSON.parse(texto) as CopiaColecao<T>) : null
    },
    guardar(colecao, copia) {
      localStorage.setItem(prefixo + colecao, JSON.stringify(copia))
    },
    limpar() {
      for (const chave of Object.keys(localStorage)) {
        if (chave.startsWith(prefixo)) localStorage.removeItem(chave)
      }
    },
  }
}
