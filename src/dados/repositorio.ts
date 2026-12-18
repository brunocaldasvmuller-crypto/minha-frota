import { mesclarPorId, type Conflito } from '../dominio/mesclagem'
import { aplicarAlteracoes } from '../dominio/registros'
import type { RegistroBase } from '../dominio/tipos'
import type { Cache, CopiaColecao } from './cache'
import { ErroGithub, gravarArquivo, lerArquivo, lerBinario, type Conexao } from './github'

/** Formato de cada arquivo dados/<colecao>.json */
interface ArquivoColecao<T> {
  versao: 1
  itens: T[]
}

export interface Leitura<T> extends CopiaColecao<T> {
  /** 'github' = acabou de ler; 'cache' = sem internet, mostrando a última leitura. */
  origem: 'github' | 'cache'
}

export interface ResultadoGravacao<T> {
  itens: T[]
  /** Registros que os dois aparelhos alteraram ao mesmo tempo (o app avisa). */
  conflitos: Conflito[]
  /** Quantas vezes precisou baixar a versão nova e mesclar. */
  mesclagens: number
}

export interface OpcoesRepositorio {
  fetchFn?: typeof fetch
  estaOnline?: () => boolean
  agora?: () => Date
  tentativas?: number
}

const TENTATIVAS_PADRAO = 5
/** Por quanto tempo depois de salvar uma versão anterior vinda do GitHub é tratada como resposta atrasada. */
const JANELA_ATRASO_MS = 2 * 60 * 1000

export function caminhoColecao(colecao: string): string {
  return `dados/${colecao}.json`
}

function interpretar<T>(conteudo: string): T[] {
  const dados = JSON.parse(conteudo) as ArquivoColecao<T> | T[]
  return Array.isArray(dados) ? dados : dados.itens
}

function serializar<T>(itens: T[]): string {
  const arquivo: ArquivoColecao<T> = { versao: 1, itens }
  return JSON.stringify(arquivo, null, 2) + '\n'
}

export class RepositorioDados {
  private readonly fetchFn: typeof fetch
  private readonly estaOnline: () => boolean
  private readonly agora: () => Date
  private readonly tentativas: number
  private readonly ouvintes = new Map<string, Set<() => void>>()
  /** Quantas gravações deste aparelho terminaram, por coleção. */
  private readonly gravacoes = new Map<string, number>()
  /** Versões (sha) que este aparelho já substituiu e quando. */
  private readonly substituidas = new Map<string, number>()

  constructor(
    private readonly conexao: Conexao,
    private readonly cache: Cache,
    opcoes: OpcoesRepositorio = {},
  ) {
    this.fetchFn = opcoes.fetchFn ?? ((...args) => fetch(...args))
    this.estaOnline = opcoes.estaOnline ?? (() => navigator.onLine)
    this.agora = opcoes.agora ?? (() => new Date())
    this.tentativas = opcoes.tentativas ?? TENTATIVAS_PADRAO
  }

  /** Última cópia guardada no aparelho (sem ir à internet). */
  guardado<T>(colecao: string): CopiaColecao<T> | null {
    return this.cache.obter<T>(colecao)
  }

  /** Avisa quando a coleção mudar (leitura nova ou gravação). Devolve a função para parar de ouvir. */
  ouvir(colecao: string, aoMudar: () => void): () => void {
    let lista = this.ouvintes.get(colecao)
    if (!lista) this.ouvintes.set(colecao, (lista = new Set()))
    lista.add(aoMudar)
    return () => lista.delete(aoMudar)
  }

  private avisar(colecao: string) {
    for (const ouvinte of this.ouvintes.get(colecao) ?? []) ouvinte()
  }

  /** Envia um arquivo novo (foto, PDF) para o repositório de dados. */
  async enviarArquivo(caminho: string, bytes: Uint8Array, mensagem: string): Promise<void> {
    if (!this.estaOnline()) throw new ErroGithub('offline', 'Sem internet: não é possível enviar arquivos agora.')
    await gravarArquivo(this.conexao, caminho, bytes, null, mensagem, this.fetchFn)
  }

  /** Baixa um arquivo do repositório de dados. */
  async baixarArquivo(caminho: string): Promise<Blob> {
    return lerBinario(this.conexao, caminho, this.fetchFn)
  }

  /** Lê do GitHub; sem internet, devolve a última leitura guardada no aparelho. */
  async ler<T>(colecao: string): Promise<Leitura<T>> {
    try {
      const copia = await this.lerDoGithub<T>(colecao)
      return { ...copia, origem: 'github' }
    } catch (erro) {
      const guardada = this.cache.obter<T>(colecao)
      if (erro instanceof ErroGithub && erro.tipo === 'offline' && guardada) {
        return { ...guardada, origem: 'cache' }
      }
      throw erro
    }
  }

  /**
   * Grava registros novos ou alterados de uma coleção.
   * Se o outro aparelho salvou antes, baixa a versão nova, mescla por id e tenta de novo.
   */
  async salvar<T extends RegistroBase>(colecao: string, alterados: T[], mensagem: string): Promise<ResultadoGravacao<T>> {
    if (!this.estaOnline()) {
      throw new ErroGithub('offline', 'Sem internet: não é possível salvar agora.')
    }

    let atual = this.cache.obter<T>(colecao) ?? (await this.lerDoGithub<T>(colecao))
    let base = atual.itens
    let local = aplicarAlteracoes(base, alterados)
    let sha = atual.sha
    const conflitos = new Map<string, Conflito>()
    let mesclagens = 0

    for (let tentativa = 1; ; tentativa++) {
      try {
        const novoSha = await gravarArquivo(
          this.conexao,
          caminhoColecao(colecao),
          serializar(local),
          sha,
          mensagem,
          this.fetchFn,
        )
        this.gravacoes.set(colecao, (this.gravacoes.get(colecao) ?? 0) + 1)
        if (sha) this.substituidas.set(`${colecao}:${sha}`, this.agora().getTime())
        this.substituidas.delete(`${colecao}:${novoSha}`)
        this.cache.guardar(colecao, { itens: local, sha: novoSha, lidoEm: this.agora().toISOString() })
        this.avisar(colecao)
        return { itens: local, conflitos: [...conflitos.values()], mesclagens }
      } catch (erro) {
        // 'nao-encontrado' com sha: o arquivo foi apagado no GitHub depois da última leitura.
        const desatualizado =
          erro instanceof ErroGithub && (erro.tipo === 'conflito' || (erro.tipo === 'nao-encontrado' && sha !== null))
        if (!desatualizado || tentativa >= this.tentativas) throw erro
      }

      atual = await this.lerDoGithub<T>(colecao)
      if (atual.sha === null && sha !== null) {
        // O arquivo foi apagado de propósito no GitHub (limpeza): começa do zero, só com o que está sendo salvo agora.
        base = []
        local = aplicarAlteracoes([], alterados)
        sha = null
        mesclagens++
        continue
      }
      const mescla = mesclarPorId(base, local, atual.itens)
      for (const c of mescla.conflitos) conflitos.set(c.id, c)
      base = atual.itens
      local = mescla.itens
      sha = atual.sha
      mesclagens++
    }
  }

  private async lerDoGithub<T>(colecao: string): Promise<CopiaColecao<T>> {
    const gravacoesAntes = this.gravacoes.get(colecao)
    const arquivo = await lerArquivo(this.conexao, caminhoColecao(colecao), this.fetchFn)
    // Leitura mais velha que a última gravação deste aparelho: não pode apagar da tela o que acabou de ser salvo.
    const substituidaEm = arquivo ? this.substituidas.get(`${colecao}:${arquivo.sha}`) : undefined
    const atrasada =
      this.gravacoes.get(colecao) !== gravacoesAntes ||
      (substituidaEm !== undefined && this.agora().getTime() - substituidaEm < JANELA_ATRASO_MS)
    const guardada = atrasada ? this.cache.obter<T>(colecao) : null
    if (guardada) return guardada
    const copia: CopiaColecao<T> = {
      itens: arquivo ? interpretar<T>(arquivo.conteudo) : [],
      sha: arquivo?.sha ?? null,
      lidoEm: this.agora().toISOString(),
    }
    this.cache.guardar(colecao, copia)
    this.avisar(colecao)
    return copia
  }
}
