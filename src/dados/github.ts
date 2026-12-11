/**
 * Acesso ao repositório de dados pela API REST do GitHub (Contents API).
 * Documentação: https://docs.github.com/rest/repos/contents
 */

export interface Conexao {
  /** "usuario/frota-dados" */
  repositorio: string
  token: string
}

export type TipoErro =
  | 'offline' // sem internet
  | 'token' // token inválido ou vencido (401)
  | 'permissao' // token sem permissão de escrita (403)
  | 'limite' // limite de uso da API atingido
  | 'nao-encontrado' // repositório não existe ou o token não tem acesso a ele (404)
  | 'conflito' // o arquivo mudou desde a última leitura (409/422)
  | 'outro'

export class ErroGithub extends Error {
  readonly tipo: TipoErro
  readonly status?: number

  constructor(tipo: TipoErro, mensagem: string, status?: number) {
    super(mensagem)
    this.name = 'ErroGithub'
    this.tipo = tipo
    this.status = status
  }
}

export interface ArquivoLido {
  conteudo: string
  sha: string
}

type Fetch = typeof fetch

const API = 'https://api.github.com'

function cabecalhos(conexao: Conexao): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${conexao.token}`,
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

function urlConteudo(conexao: Conexao, caminho: string): string {
  const partes = caminho.split('/').map(encodeURIComponent).join('/')
  return `${API}/repos/${conexao.repositorio}/contents/${partes}`
}

/** Texto (UTF-8) ou bytes → base64, aceitando acentos. */
export function paraBase64(conteudo: string | Uint8Array): string {
  const bytes = typeof conteudo === 'string' ? new TextEncoder().encode(conteudo) : conteudo
  let binario = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binario)
}

/** base64 (pode vir com quebras de linha) → texto UTF-8. */
export function deBase64(base64: string): string {
  const binario = atob(base64.replace(/\s/g, ''))
  const bytes = Uint8Array.from(binario, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

async function chamar(fetchFn: Fetch, url: string, init: RequestInit): Promise<Response> {
  try {
    // no-store: nunca usar resposta guardada pelo navegador, senão o sha pode vir velho.
    return await fetchFn(url, { ...init, cache: 'no-store' })
  } catch {
    throw new ErroGithub('offline', 'Sem conexão com o GitHub. Confira a internet.')
  }
}

async function erroDaResposta(resposta: Response): Promise<ErroGithub> {
  let mensagemGithub = ''
  try {
    const corpo = (await resposta.json()) as { message?: string }
    mensagemGithub = corpo.message ?? ''
  } catch {
    // corpo vazio ou não-JSON
  }
  const s = resposta.status
  if (s === 401) {
    return new ErroGithub('token', 'O GitHub recusou o token (inválido, vencido ou revogado).', s)
  }
  if (s === 403 || s === 429) {
    if (resposta.headers.get('x-ratelimit-remaining') === '0' || s === 429) {
      return new ErroGithub('limite', 'Limite de uso da API do GitHub atingido. Tente de novo em alguns minutos.', s)
    }
    return new ErroGithub('permissao', 'O token não tem permissão para gravar neste repositório.', s)
  }
  if (s === 404) {
    return new ErroGithub('nao-encontrado', 'Repositório não encontrado, ou o token não tem acesso a ele.', s)
  }
  if (s === 409 || s === 422) {
    return new ErroGithub('conflito', 'O arquivo foi alterado por outro aparelho.', s)
  }
  return new ErroGithub('outro', `Erro do GitHub (${s}). ${mensagemGithub}`.trim(), s)
}

/** Lê um arquivo de texto. Devolve null se o arquivo ainda não existe. */
export async function lerArquivo(conexao: Conexao, caminho: string, fetchFn: Fetch = fetch): Promise<ArquivoLido | null> {
  const resposta = await chamar(fetchFn, urlConteudo(conexao, caminho), { headers: cabecalhos(conexao) })
  if (resposta.status === 404) {
    // 404 pode ser "arquivo não existe" ou "repositório inacessível". Confere o repositório.
    await testarRepositorio(conexao, fetchFn)
    return null
  }
  if (!resposta.ok) throw await erroDaResposta(resposta)

  const corpo = (await resposta.json()) as { content?: string; encoding?: string; sha: string }
  if (corpo.encoding === 'base64' && corpo.content !== undefined) {
    return { conteudo: deBase64(corpo.content), sha: corpo.sha }
  }
  // Arquivos acima de 1 MB vêm sem conteúdo: buscar pelo blob (até 100 MB).
  const blob = await chamar(fetchFn, `${API}/repos/${conexao.repositorio}/git/blobs/${corpo.sha}`, {
    headers: cabecalhos(conexao),
  })
  if (!blob.ok) throw await erroDaResposta(blob)
  const corpoBlob = (await blob.json()) as { content: string }
  return { conteudo: deBase64(corpoBlob.content), sha: corpo.sha }
}

/** Cria ou substitui um arquivo (texto ou binário). `sha` é o da última leitura (ausente se o arquivo não existia). Devolve o novo sha. */
export async function gravarArquivo(
  conexao: Conexao,
  caminho: string,
  conteudo: string | Uint8Array,
  sha: string | null,
  mensagem: string,
  fetchFn: Fetch = fetch,
): Promise<string> {
  const corpo: Record<string, string> = { message: mensagem, content: paraBase64(conteudo) }
  if (sha) corpo.sha = sha
  const resposta = await chamar(fetchFn, urlConteudo(conexao, caminho), {
    method: 'PUT',
    headers: { ...cabecalhos(conexao), 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  if (!resposta.ok) throw await erroDaResposta(resposta)
  const resultado = (await resposta.json()) as { content: { sha: string } }
  return resultado.content.sha
}

export interface InfoRepositorio {
  nomeCompleto: string
  privado: boolean
}

/** Confere se o token abre o repositório. Lança ErroGithub se não. */
export async function testarRepositorio(conexao: Conexao, fetchFn: Fetch = fetch): Promise<InfoRepositorio> {
  const resposta = await chamar(fetchFn, `${API}/repos/${conexao.repositorio}`, { headers: cabecalhos(conexao) })
  if (!resposta.ok) throw await erroDaResposta(resposta)
  const corpo = (await resposta.json()) as { full_name: string; private: boolean }
  return { nomeCompleto: corpo.full_name, privado: corpo.private }
}

/** Baixa um arquivo binário (foto, PDF) como Blob, até 100 MB. */
export async function lerBinario(conexao: Conexao, caminho: string, fetchFn: Fetch = fetch): Promise<Blob> {
  const resposta = await chamar(fetchFn, urlConteudo(conexao, caminho), {
    headers: { ...cabecalhos(conexao), Accept: 'application/vnd.github.raw+json' },
  })
  if (!resposta.ok) throw await erroDaResposta(resposta)
  return await resposta.blob()
}
