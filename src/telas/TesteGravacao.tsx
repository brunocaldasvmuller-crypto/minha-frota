import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Aviso, AvisoErro } from '../componentes/Aviso'
import { useApp } from '../contexto'
import { explicarErro, type Explicacao } from '../dados/erros'
import { formatarDataHora } from '../dominio/datas'
import { criarRegistro } from '../dominio/registros'
import type { RegistroTeste } from '../dominio/tipos'
import { link } from '../rotas'

const COLECAO = 'testes'

export function TesteGravacao() {
  const { repositorio, config, online } = useApp()
  const [itens, setItens] = useState<RegistroTeste[]>([])
  const [origem, setOrigem] = useState<{ tipo: 'github' | 'cache'; lidoEm: string } | null>(null)
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<Explicacao | null>(null)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'info' | 'alerta'; texto: string } | null>(null)

  const carregar = useCallback(async () => {
    if (!repositorio) return
    setOcupado(true)
    setErro(null)
    try {
      const leitura = await repositorio.ler<RegistroTeste>(COLECAO)
      setItens(leitura.itens)
      setOrigem({ tipo: leitura.origem, lidoEm: leitura.lidoEm })
    } catch (e) {
      setErro(explicarErro(e))
    } finally {
      setOcupado(false)
    }
  }, [repositorio])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    if (!repositorio || !config.usuario || !texto.trim()) return
    setOcupado(true)
    setErro(null)
    setAviso(null)
    try {
      const registro = criarRegistro({ texto: texto.trim() }, config.usuario)
      const resultado = await repositorio.salvar(COLECAO, [registro], `Teste lançado por ${config.usuario}`)
      setItens(resultado.itens)
      setOrigem({ tipo: 'github', lidoEm: new Date().toISOString() })
      setTexto('')
      if (resultado.conflitos.length > 0) {
        setAviso({ tipo: 'alerta', texto: `${resultado.conflitos.length} registro(s) foram alterados nos dois aparelhos; ficou a versão mais recente.` })
      } else if (resultado.mesclagens > 0) {
        setAviso({ tipo: 'info', texto: 'O outro aparelho tinha salvado antes. As duas gravações foram mantidas.' })
      } else {
        setAviso({ tipo: 'ok', texto: 'Salvo.' })
      }
    } catch (e) {
      setErro(explicarErro(e))
    } finally {
      setOcupado(false)
    }
  }

  if (!repositorio) {
    return (
      <div className="cartao space-y-3">
        <p>Configure este aparelho antes de testar.</p>
        <a href={link('mais/configuracoes')} className="botao-primario w-full">Abrir Configurações</a>
      </div>
    )
  }

  const ordenados = [...itens].sort((a, b) => b.criado_em.localeCompare(a.criado_em))

  return (
    <>
      <form onSubmit={salvar} className="cartao space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Combine com o outro celular: os dois escrevem um texto e tocam em Salvar ao mesmo tempo. Os dois textos devem aparecer na lista.
        </p>
        <input
          className="campo"
          placeholder="Escreva qualquer coisa"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={200}
        />
        <button type="submit" className="botao-primario w-full" disabled={ocupado || !online || !texto.trim()}>
          {ocupado ? 'Aguarde…' : 'Salvar'}
        </button>
        {!online && <Aviso tipo="alerta">Sem internet: não é possível salvar agora.</Aviso>}
        {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
        {erro && <AvisoErro explicacao={erro} />}
      </form>

      <div className="cartao space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Gravados ({itens.length})</h2>
          <button type="button" onClick={() => void carregar()} disabled={ocupado} className="botao-secundario">
            Atualizar
          </button>
        </div>
        {origem && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {origem.tipo === 'cache' ? 'Última leitura guardada' : 'Lido do GitHub'} em {formatarDataHora(origem.lidoEm)}
          </p>
        )}
        {ordenados.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">Nada gravado ainda.</p>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {ordenados.map((item) => (
              <li key={item.id} className="py-2">
                <p>{item.texto}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {item.registrado_por} · {formatarDataHora(item.criado_em)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
