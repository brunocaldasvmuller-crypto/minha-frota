/** Servidor falso da Contents API, só para testes. Confere o sha como o GitHub faz. */
import { deBase64, paraBase64 } from './github'

interface ArquivoFalso {
  conteudo: string
  sha: string
}

export interface GithubFalso {
  fetch: typeof fetch
  arquivos: Map<string, ArquivoFalso>
  /** Executado antes de cada PUT (para simular o outro aparelho gravando no meio). */
  antesDoPut?: (caminho: string) => void
  commits: string[]
  /** Grava direto, como se outro aparelho tivesse salvado. */
  gravarDireto(caminho: string, conteudo: string): void
  offline: boolean
  statusForcado?: number
}

export function criarGithubFalso(repositorio = 'dono/frota-dados'): GithubFalso {
  let contador = 0
  const novoSha = () => `sha${++contador}`

  const falso: GithubFalso = {
    arquivos: new Map(),
    commits: [],
    offline: false,
    gravarDireto(caminho, conteudo) {
      falso.arquivos.set(caminho, { conteudo, sha: novoSha() })
    },
    fetch: async (entrada, init) => {
      if (falso.offline) throw new TypeError('Failed to fetch')
      if (falso.statusForcado) return json(falso.statusForcado, { message: 'forçado' })

      const url = new URL(String(entrada))
      const prefixoRepo = `/repos/${repositorio}`
      if (url.pathname === prefixoRepo) return json(200, { full_name: repositorio, private: true })
      const prefixo = `${prefixoRepo}/contents/`
      if (!url.pathname.startsWith(prefixo)) return json(404, { message: 'Not Found' })
      const caminho = decodeURIComponent(url.pathname.slice(prefixo.length))
      const atual = falso.arquivos.get(caminho)

      if ((init?.method ?? 'GET') === 'GET') {
        if (!atual) return json(404, { message: 'Not Found' })
        return json(200, { content: paraBase64(atual.conteudo), encoding: 'base64', sha: atual.sha })
      }

      falso.antesDoPut?.(caminho)
      const depois = falso.arquivos.get(caminho)
      const corpo = JSON.parse(String(init?.body)) as { message: string; content: string; sha?: string }
      if (depois && !corpo.sha) return json(422, { message: '"sha" wasn\'t supplied.' })
      if (depois && corpo.sha !== depois.sha) return json(409, { message: 'is at X but expected Y' })
      if (!depois && corpo.sha) return json(404, { message: 'Not Found' })
      const sha = novoSha()
      falso.arquivos.set(caminho, { conteudo: deBase64(corpo.content), sha })
      falso.commits.push(corpo.message)
      return json(depois ? 200 : 201, { content: { sha } })
    },
  }
  return falso
}

function json(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })
}
