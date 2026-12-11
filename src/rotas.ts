import { useEffect, useState } from 'react'

/**
 * Rotas pelo "#" do endereço (funcionam no GitHub Pages e com o botão voltar do celular).
 * Ex.: #/carros/abc/editar → partes ['carros', 'abc', 'editar']; #/despesas/nova?veiculo=abc → parametros.
 */
export interface Rota {
  partes: string[]
  parametros: URLSearchParams
}

function lerRota(): Rota {
  const [caminho = '', busca = ''] = window.location.hash.replace(/^#\/?/, '').split('?')
  return { partes: caminho.split('/').filter(Boolean).map(decodeURIComponent), parametros: new URLSearchParams(busca) }
}

export function useRota(): Rota {
  const [rota, setRota] = useState<Rota>(lerRota)
  useEffect(() => {
    const aoMudar = () => {
      setRota(lerRota())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', aoMudar)
    return () => window.removeEventListener('hashchange', aoMudar)
  }, [])
  return rota
}

export function link(caminho: string): string {
  return `#/${caminho}`
}

/** Vai para outra tela sem deixar a atual no histórico (usado depois de salvar um formulário). */
export function substituirPor(caminho: string) {
  window.location.replace(link(caminho))
}
