import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../contexto'
import type { RegistroBase } from '../dominio/tipos'
import { explicarErro, type Explicacao } from './erros'
import type { ResultadoGravacao } from './repositorio'

export interface EstadoColecao<T> {
  itens: T[]
  /** true até a primeira leitura terminar (quando não há cópia no aparelho). */
  carregando: boolean
  /** Lendo do GitHub em segundo plano. */
  atualizando: boolean
  erro: Explicacao | null
  lidoEm: string | null
  salvar: (alterados: T[], mensagem: string) => Promise<ResultadoGravacao<T>>
  recarregar: () => void
}

/**
 * Lista de uma coleção. Mostra na hora a última cópia guardada no aparelho e atualiza pelo GitHub em seguida.
 * Telas abertas ao mesmo tempo ficam iguais: toda gravação avisa as outras.
 */
export function useColecao<T extends RegistroBase>(colecao: string): EstadoColecao<T> {
  const { repositorio } = useApp()
  const [itens, setItens] = useState<T[]>(() => repositorio?.guardado<T>(colecao)?.itens ?? [])
  const [lidoEm, setLidoEm] = useState<string | null>(() => repositorio?.guardado<T>(colecao)?.lidoEm ?? null)
  const [atualizando, setAtualizando] = useState(false)
  const [erro, setErro] = useState<Explicacao | null>(null)
  const [jaLeu, setJaLeu] = useState(() => Boolean(repositorio?.guardado(colecao)))

  const recarregar = useCallback(() => {
    if (!repositorio) return
    setAtualizando(true)
    repositorio
      .ler<T>(colecao)
      .then(() => setErro(null))
      .catch((e: unknown) => setErro(explicarErro(e)))
      .finally(() => {
        setAtualizando(false)
        setJaLeu(true)
      })
  }, [repositorio, colecao])

  useEffect(() => {
    if (!repositorio) return
    const atualizar = () => {
      const copia = repositorio.guardado<T>(colecao)
      setItens(copia?.itens ?? [])
      setLidoEm(copia?.lidoEm ?? null)
    }
    atualizar()
    const parar = repositorio.ouvir(colecao, atualizar)
    recarregar()
    return parar
  }, [repositorio, colecao, recarregar])

  const salvar = useCallback(
    async (alterados: T[], mensagem: string) => {
      if (!repositorio) throw new Error('Aparelho não configurado.')
      return repositorio.salvar(colecao, alterados, mensagem)
    },
    [repositorio, colecao],
  )

  return { itens, carregando: !jaLeu, atualizando, erro, lidoEm, salvar, recarregar }
}

const enderecos = new Map<string, Promise<string>>()

/** Endereço local (blob:) de um arquivo do repositório de dados, para <img> ou para abrir. Fica em memória. */
export function useArquivo(caminho: string | undefined): { url: string | null; erro: boolean } {
  const { repositorio } = useApp()
  const [estado, setEstado] = useState<{ caminho?: string; url: string | null; erro: boolean }>({ url: null, erro: false })

  useEffect(() => {
    if (!caminho || !repositorio) return
    let ativo = true
    let promessa = enderecos.get(caminho)
    if (!promessa) {
      promessa = repositorio.baixarArquivo(caminho).then((blob) => URL.createObjectURL(blob))
      enderecos.set(caminho, promessa)
      promessa.catch(() => enderecos.delete(caminho))
    }
    promessa
      .then((url) => ativo && setEstado({ caminho, url, erro: false }))
      .catch(() => ativo && setEstado({ caminho, url: null, erro: true }))
    return () => {
      ativo = false
    }
  }, [caminho, repositorio])

  if (!caminho || estado.caminho !== caminho) return { url: null, erro: false }
  return { url: estado.url, erro: estado.erro }
}

/** Guarda em memória o arquivo que acabou de ser enviado, para não baixar de novo. */
export function lembrarArquivo(caminho: string, blob: Blob) {
  enderecos.set(caminho, Promise.resolve(URL.createObjectURL(blob)))
}
