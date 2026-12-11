import { describe, expect, it } from 'vitest'
import { criarGithubFalso } from './github-falso'
import { deBase64, ErroGithub, lerArquivo, paraBase64, testarRepositorio } from './github'

const conexao = { repositorio: 'dono/frota-dados', token: 'teste' }

describe('base64', () => {
  it('ida e volta com acentos', () => {
    const texto = 'Relatório lançado por Márcio: R$ 1.660,00 ✓'
    expect(deBase64(paraBase64(texto))).toBe(texto)
  })

  it('aceita quebras de linha no base64 do GitHub', () => {
    const b64 = paraBase64('a'.repeat(200))
    const comQuebras = b64.match(/.{1,60}/g)!.join('\n')
    expect(deBase64(comQuebras)).toBe('a'.repeat(200))
  })
})

describe('erros', () => {
  async function erroCom(status: number, headers: Record<string, string> = {}) {
    const fetchFn = (async () => new Response('{}', { status, headers })) as typeof fetch
    try {
      await testarRepositorio(conexao, fetchFn)
    } catch (e) {
      return e as ErroGithub
    }
    throw new Error('não lançou')
  }

  it('traduz os códigos do GitHub', async () => {
    expect((await erroCom(401)).tipo).toBe('token')
    expect((await erroCom(403)).tipo).toBe('permissao')
    expect((await erroCom(403, { 'x-ratelimit-remaining': '0' })).tipo).toBe('limite')
    expect((await erroCom(404)).tipo).toBe('nao-encontrado')
    expect((await erroCom(409)).tipo).toBe('conflito')
    expect((await erroCom(500)).tipo).toBe('outro')
  })

  it('sem rede vira "offline"', async () => {
    const falso = criarGithubFalso()
    falso.offline = true
    await expect(lerArquivo(conexao, 'dados/x.json', falso.fetch)).rejects.toMatchObject({ tipo: 'offline' })
  })

  it('arquivo inexistente devolve null', async () => {
    const falso = criarGithubFalso()
    expect(await lerArquivo(conexao, 'dados/x.json', falso.fetch)).toBeNull()
  })
})
