import { describe, expect, it } from 'vitest'
import { alterarRegistro, criarRegistro } from '../dominio/registros'
import type { RegistroBase, Usuario } from '../dominio/tipos'

interface RegistroTeste extends RegistroBase {
  texto: string
}
import { criarCacheMemoria } from './cache'
import { criarGithubFalso, type GithubFalso } from './github-falso'
import { RepositorioDados } from './repositorio'

const conexao = { repositorio: 'dono/frota-dados', token: 'teste' }

function aparelho(github: GithubFalso, online = () => true) {
  return new RepositorioDados(conexao, criarCacheMemoria(), { fetchFn: github.fetch, estaOnline: online })
}

function teste(texto: string, usuario: Usuario, quando = '2026-12-11T12:00:00Z'): RegistroTeste {
  return criarRegistro({ texto }, usuario, new Date(quando))
}

async function textosGravados(github: GithubFalso) {
  const r = await aparelho(github).ler<RegistroTeste>('testes')
  return r.itens.map((i) => i.texto).sort()
}

describe('RepositorioDados', () => {
  it('cria o arquivo na primeira gravação e grava a mensagem de commit', async () => {
    const github = criarGithubFalso()
    const marcio = aparelho(github)
    await marcio.salvar('testes', [teste('primeiro', 'Marcio')], 'Teste lançado por Marcio')
    expect(await textosGravados(github)).toEqual(['primeiro'])
    expect(github.commits).toEqual(['Teste lançado por Marcio'])
    expect(github.arquivos.get('dados/testes.json')?.conteudo).toContain('"versao": 1')
  })

  it('dois aparelhos salvando ao mesmo tempo: nada se perde', async () => {
    const github = criarGithubFalso()
    const marcio = aparelho(github)
    const bruno = aparelho(github)
    await marcio.salvar('testes', [teste('inicial', 'Marcio')], 'm0')

    // Os dois abrem o app e leem a mesma versão.
    await marcio.ler('testes')
    await bruno.ler('testes')

    // Marcio salva primeiro; o Bruno salva com o sha antigo.
    await marcio.salvar('testes', [teste('do Marcio', 'Marcio')], 'm1')
    const resultado = await bruno.salvar('testes', [teste('do Bruno', 'Bruno')], 'p1')

    expect(resultado.mesclagens).toBe(1)
    expect(resultado.conflitos).toEqual([])
    expect(await textosGravados(github)).toEqual(['do Bruno', 'do Marcio', 'inicial'])
  })

  it('os dois criando o arquivo pela primeira vez ao mesmo tempo', async () => {
    const github = criarGithubFalso()
    const marcio = aparelho(github)
    const bruno = aparelho(github)
    await marcio.ler('testes')
    await bruno.ler('testes')
    await marcio.salvar('testes', [teste('do Marcio', 'Marcio')], 'm1')
    await bruno.salvar('testes', [teste('do Bruno', 'Bruno')], 'p1') // GitHub responde 422 (sem sha)
    expect(await textosGravados(github)).toEqual(['do Bruno', 'do Marcio'])
  })

  it('outro aparelho grava de novo durante a nova tentativa: tenta mais uma vez', async () => {
    const github = criarGithubFalso()
    const marcio = aparelho(github)
    const bruno = aparelho(github)
    await marcio.salvar('testes', [teste('inicial', 'Marcio')], 'm0')
    await bruno.ler('testes')

    let interferencias = 2
    github.antesDoPut = () => {
      if (interferencias-- > 0) {
        const atual = JSON.parse(github.arquivos.get('dados/testes.json')!.conteudo) as { itens: RegistroTeste[] }
        const extra = teste(`intruso ${interferencias}`, 'Marcio')
        github.gravarDireto('dados/testes.json', JSON.stringify({ versao: 1, itens: [...atual.itens, extra] }))
      }
    }
    const resultado = await bruno.salvar('testes', [teste('do Bruno', 'Bruno')], 'p1')
    expect(resultado.mesclagens).toBe(2)
    expect(await textosGravados(github)).toEqual(['do Bruno', 'inicial', 'intruso 0', 'intruso 1'])
  })

  it('mesmo registro editado nos dois: fica o mais recente e avisa', async () => {
    const github = criarGithubFalso()
    const marcio = aparelho(github)
    const bruno = aparelho(github)
    const original = teste('original', 'Marcio')
    await marcio.salvar('testes', [original], 'm0')
    await bruno.ler('testes')

    await marcio.salvar('testes', [alterarRegistro(original, { texto: 'Marcio 13h' }, 'Marcio', new Date('2026-12-11T13:00:00Z'))], 'm1')
    const resultado = await bruno.salvar(
      'testes',
      [alterarRegistro(original, { texto: 'Bruno 13h05' }, 'Bruno', new Date('2026-12-11T13:05:00Z'))],
      'p1',
    )
    expect(resultado.conflitos).toEqual([{ id: original.id, vencedor: 'local' }])
    expect(await textosGravados(github)).toEqual(['Bruno 13h05'])
  })

  it('sem internet: não salva e a leitura mostra a última cópia', async () => {
    const github = criarGithubFalso()
    let online = true
    const marcio = aparelho(github, () => online)
    await marcio.salvar('testes', [teste('guardado', 'Marcio')], 'm0')

    online = false
    github.offline = true
    await expect(marcio.salvar('testes', [teste('novo', 'Marcio')], 'm1')).rejects.toMatchObject({ tipo: 'offline' })
    const leitura = await marcio.ler<RegistroTeste>('testes')
    expect(leitura.origem).toBe('cache')
    expect(leitura.itens.map((i) => i.texto)).toEqual(['guardado'])
  })

  it('token recusado não vira nova tentativa', async () => {
    const github = criarGithubFalso()
    const marcio = aparelho(github)
    await marcio.ler('testes')
    github.statusForcado = 401
    await expect(marcio.salvar('testes', [teste('x', 'Marcio')], 'm')).rejects.toMatchObject({ tipo: 'token' })
  })
})

describe('ouvintes e arquivos', () => {
  it('avisa quem está ouvindo quando a coleção muda', async () => {
    const github = criarGithubFalso()
    const bruno = aparelho(github)
    let avisos = 0
    const parar = bruno.ouvir('testes', () => avisos++)
    await bruno.salvar('testes', [teste('x', 'Bruno')], 'm')
    expect(avisos).toBeGreaterThan(0)
    const antes = avisos
    parar()
    await bruno.ler('testes')
    expect(avisos).toBe(antes)
  })

  it('envia arquivo binário em base64', async () => {
    const github = criarGithubFalso()
    const bruno = aparelho(github)
    await bruno.enviarArquivo('arquivos/veiculos/a/foto.jpg', new Uint8Array([0xff, 0xd8, 0xff]), 'Foto')
    expect(github.commits).toEqual(['Foto'])
    expect(github.arquivos.has('arquivos/veiculos/a/foto.jpg')).toBe(true)
  })
})

describe('limpeza feita pelo site do GitHub', () => {
  it('arquivo apagado no GitHub: a cópia velha do celular não ressuscita os registros', async () => {
    const github = criarGithubFalso()
    const bruno = aparelho(github)
    await bruno.salvar('testes', [teste('teste antigo', 'Bruno')], 'm0')

    // Apagado pelo site do GitHub; o celular ainda tem a cópia antiga com o sha velho.
    github.arquivos.delete('dados/testes.json')

    await bruno.salvar('testes', [teste('primeiro de verdade', 'Bruno')], 'm1')
    expect(await textosGravados(github)).toEqual(['primeiro de verdade'])
  })
})

describe('leitura atrasada não apaga da tela o que acabou de ser salvo', () => {
  const copiar = (g: GithubFalso) => ({ ...g.arquivos.get('dados/testes.json')! })

  it('leitura que começou antes de salvar e terminou depois', async () => {
    const github = criarGithubFalso()
    let segurar: Promise<void> | null = null
    const ap = new RepositorioDados(conexao, criarCacheMemoria(), {
      estaOnline: () => true,
      fetchFn: async (url, init) => {
        const r = await github.fetch(url, init)
        if ((init?.method ?? 'GET') === 'GET' && segurar) await segurar
        return r
      },
    })
    await ap.salvar('testes', [teste('antigo', 'Bruno')], 'm0')
    let soltar = () => {}
    segurar = new Promise((ok) => (soltar = ok))
    const lenta = ap.ler<RegistroTeste>('testes')
    await ap.salvar('testes', [teste('novo', 'Bruno')], 'm1')
    soltar()
    expect((await lenta).itens.map((i) => i.texto).sort()).toEqual(['antigo', 'novo'])
    expect(ap.guardado<RegistroTeste>('testes')?.itens.length).toBe(2)
  })

  it('GitHub ainda devolvendo a versão anterior logo depois de salvar; depois volta a aceitar', async () => {
    const github = criarGithubFalso()
    let agora = new Date('2026-12-18T12:00:00Z')
    const ap = new RepositorioDados(conexao, criarCacheMemoria(), { fetchFn: github.fetch, estaOnline: () => true, agora: () => agora })
    await ap.salvar('testes', [teste('antigo', 'Bruno')], 'm0')
    const velha = copiar(github)
    await ap.salvar('testes', [teste('novo', 'Bruno')], 'm1')
    const nova = copiar(github)
    github.arquivos.set('dados/testes.json', velha)
    expect((await ap.ler('testes')).itens.length).toBe(2)
    github.arquivos.set('dados/testes.json', nova)
    expect((await ap.ler('testes')).itens.length).toBe(2)
    // passado um tempo, uma volta de versão feita no site do GitHub é respeitada
    agora = new Date('2026-12-18T12:10:00Z')
    github.arquivos.set('dados/testes.json', velha)
    expect((await ap.ler('testes')).itens.length).toBe(1)
  })
})
