import { useEffect, useState } from 'react'

/** Rotas pelo "#" do endereço: funcionam no GitHub Pages e com o botão voltar do celular. */
export type Rota = 'inicio' | 'lancar' | 'carros' | 'mais' | 'mais/configuracoes' | 'mais/teste'

const ROTAS: Rota[] = ['inicio', 'lancar', 'carros', 'mais', 'mais/configuracoes', 'mais/teste']

function lerRota(): Rota {
  const atual = window.location.hash.replace(/^#\/?/, '')
  return ROTAS.find((r) => r === atual) ?? 'inicio'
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

export function link(rota: Rota): string {
  return `#/${rota}`
}
