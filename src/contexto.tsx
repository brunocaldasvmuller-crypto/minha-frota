import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { criarCacheLocal } from './dados/cache'
import {
  carregarConfig,
  configCompleta,
  guardarConfig,
  normalizarRepositorio,
  type ConfigAparelho,
} from './dados/configuracao'
import { RepositorioDados } from './dados/repositorio'

interface ValorApp {
  config: ConfigAparelho
  configurado: boolean
  salvarConfig: (config: ConfigAparelho) => void
  removerToken: () => void
  /** null enquanto o aparelho não estiver configurado. */
  repositorio: RepositorioDados | null
  online: boolean
}

const ContextoApp = createContext<ValorApp | null>(null)

export function ProvedorApp({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<ConfigAparelho>(carregarConfig)
  const online = useOnline()

  const repositorio = useMemo(() => {
    const nome = normalizarRepositorio(config.repositorio)
    if (!configCompleta(config) || !nome) return null
    return new RepositorioDados({ repositorio: nome, token: config.token }, criarCacheLocal(nome))
  }, [config])

  const valor: ValorApp = {
    config,
    configurado: repositorio !== null,
    salvarConfig: (nova) => {
      guardarConfig(nova)
      setConfig(nova)
    },
    removerToken: () => {
      const nome = normalizarRepositorio(config.repositorio)
      if (nome) criarCacheLocal(nome).limpar()
      const nova = { ...config, token: '' }
      guardarConfig(nova)
      setConfig(nova)
    },
    repositorio,
    online,
  }

  return <ContextoApp.Provider value={valor}>{children}</ContextoApp.Provider>
}

export function useApp(): ValorApp {
  const valor = useContext(ContextoApp)
  if (!valor) throw new Error('useApp fora do ProvedorApp')
  return valor
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const ligar = () => setOnline(true)
    const desligar = () => setOnline(false)
    window.addEventListener('online', ligar)
    window.addEventListener('offline', desligar)
    return () => {
      window.removeEventListener('online', ligar)
      window.removeEventListener('offline', desligar)
    }
  }, [])
  return online
}
