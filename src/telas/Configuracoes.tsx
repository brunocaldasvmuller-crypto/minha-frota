import { useState, type FormEvent } from 'react'
import { Aviso, AvisoErro } from '../componentes/Aviso'
import { ModulosConfig } from '../componentes/ModulosConfig'
import { ContratosConfig } from '../componentes/ContratosConfig'
import { useConfigFrota } from '../dados/configFrota'
import { useApp } from '../contexto'
import { normalizarRepositorio } from '../dados/configuracao'
import { explicarErro, type Explicacao } from '../dados/erros'
import { testarRepositorio } from '../dados/github'
import { USUARIOS, type Usuario } from '../dominio/tipos'

type Resultado = { tipo: 'ok' | 'alerta'; texto: string } | { tipo: 'erro'; explicacao: Explicacao } | null

export function Configuracoes() {
  const { config, salvarConfig, removerToken, online, configurado } = useApp()
  const [usuario, setUsuario] = useState<Usuario | null>(config.usuario)
  const [repositorio, setRepositorio] = useState(config.repositorio)
  const [tokenNovo, setTokenNovo] = useState('')
  const [resultado, setResultado] = useState<Resultado>(null)
  const [testando, setTestando] = useState(false)

  function salvar(evento: FormEvent) {
    evento.preventDefault()
    const nome = normalizarRepositorio(repositorio)
    if (!usuario) return setResultado({ tipo: 'erro', explicacao: { titulo: 'Escolha quem usa este aparelho.' } })
    if (!nome) {
      return setResultado({
        tipo: 'erro',
        explicacao: { titulo: 'Repositório inválido.', ajuda: 'Use o formato usuario/frota-dados.' },
      })
    }
    const token = tokenNovo.trim() || config.token
    if (!token) return setResultado({ tipo: 'erro', explicacao: { titulo: 'Cole o token de acesso.' } })
    salvarConfig({ usuario, repositorio: nome, token })
    setRepositorio(nome)
    setTokenNovo('')
    setResultado({ tipo: 'ok', texto: 'Configuração salva neste aparelho.' })
  }

  async function testar() {
    const nome = normalizarRepositorio(config.repositorio)
    if (!nome || !config.token) {
      return setResultado({ tipo: 'erro', explicacao: { titulo: 'Salve o repositório e o token antes de testar.' } })
    }
    setTestando(true)
    setResultado(null)
    try {
      const info = await testarRepositorio({ repositorio: nome, token: config.token })
      setResultado(
        info.privado
          ? { tipo: 'ok', texto: `Conexão com ${info.nomeCompleto} funcionando.` }
          : {
              tipo: 'alerta',
              texto: `Conectou, mas ${info.nomeCompleto} está PÚBLICO. Torne o repositório de dados privado (Settings → General → Danger Zone → Change visibility).`,
            },
      )
    } catch (erro) {
      setResultado({ tipo: 'erro', explicacao: explicarErro(erro) })
    } finally {
      setTestando(false)
    }
  }

  function remover() {
    if (!window.confirm('Remover o token deste aparelho? Será preciso colar um token de novo para usar o app.')) return
    removerToken()
    setResultado({ tipo: 'ok', texto: 'Token removido deste aparelho. Se o celular foi perdido, revogue o token também no GitHub.' })
  }

  const finalToken = config.token ? config.token.slice(-4) : null

  return (
    <>
      <form onSubmit={salvar} className="cartao space-y-4">
        <fieldset>
          <legend className="rotulo">Quem usa este aparelho</legend>
          <div className="grid grid-cols-2 gap-2">
            {USUARIOS.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUsuario(u)}
                aria-pressed={usuario === u}
                className={usuario === u ? 'botao-primario' : 'botao-secundario'}
              >
                {u}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="repositorio" className="rotulo">Repositório de dados</label>
          <input
            id="repositorio"
            className="campo"
            placeholder="usuario/frota-dados"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={repositorio}
            onChange={(e) => setRepositorio(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="token" className="rotulo">
            {finalToken ? 'Trocar token (deixe vazio para manter o atual)' : 'Token de acesso'}
          </label>
          <input
            id="token"
            type="password"
            className="campo font-mono"
            placeholder="github_pat_..."
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={tokenNovo}
            onChange={(e) => setTokenNovo(e.target.value)}
          />
          {finalToken && (
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Token salvo neste aparelho, terminado em …{finalToken}.</p>
          )}
        </div>

        <button type="submit" className="botao-primario w-full">Salvar</button>
      </form>

      <div className="cartao space-y-3">
        <button type="button" onClick={testar} disabled={testando || !online} className="botao-secundario w-full">
          {testando ? 'Testando…' : 'Testar conexão'}
        </button>
        {resultado?.tipo === 'erro' && <AvisoErro explicacao={resultado.explicacao} />}
        {resultado && resultado.tipo !== 'erro' && <Aviso tipo={resultado.tipo}>{resultado.texto}</Aviso>}
      </div>

      {configurado && <ModulosConfig />}
      {configurado && <ContratosNaConfig />}

      {config.token && (
        <div className="cartao space-y-2">
          <button type="button" onClick={remover} className="botao-perigo w-full">Remover token deste aparelho</button>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            O token fica guardado só neste celular. Os dados continuam no repositório.
          </p>
        </div>
      )}
    </>
  )
}

function ContratosNaConfig() {
  const { ligado } = useConfigFrota()
  return ligado('contratos') ? <ContratosConfig /> : null
}
