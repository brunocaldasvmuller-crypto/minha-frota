import { useState } from 'react'
import { Aviso, AvisoErro } from '../componentes/Aviso'
import { CampoTexto, Linha } from '../componentes/Campos'
import { useApp } from '../contexto'
import { explicarErro, type Explicacao } from '../dados/erros'
import { useColecao } from '../dados/hooks'
import { dataComDia, formatarData, formatarDataHora } from '../dominio/datas'
import { formatarReais } from '../dominio/dinheiro'
import { cancelarRelatorio, conferirRelatorio, mensagemRelatorio, type Relatorio } from '../dominio/relatorios'
import { nomeVeiculo, type Veiculo } from '../dominio/veiculos'
import { link } from '../rotas'

export function RelatorioDetalhe({ id }: { id: string }) {
  const { config, online } = useApp()
  const relatorios = useColecao<Relatorio>('relatorios')
  const veiculos = useColecao<Veiculo>('veiculos')
  const [cancelando, setCancelando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<Explicacao | null>(null)

  const r = relatorios.itens.find((x) => x.id === id)
  if (!r) return <p className="text-slate-500">{relatorios.carregando ? 'Carregando…' : 'Relatório não encontrado.'}</p>

  const cancelado = r.situacao === 'cancelado'
  const alertas = cancelado ? [] : conferirRelatorio(r, veiculos.itens, relatorios.itens, r.id)
  const carro = (veiculoId: string) => veiculos.itens.find((v) => v.id === veiculoId)

  async function confirmarCancelamento() {
    if (!r || !config.usuario) return
    if (!motivo.trim()) return setErro({ titulo: 'Escreva o motivo do cancelamento.' })
    setSalvando(true)
    setErro(null)
    try {
      await relatorios.salvar([cancelarRelatorio(r, motivo, config.usuario)], mensagemRelatorio(r.dataPagamento, 'cancelado', config.usuario))
      setCancelando(false)
    } catch (e) {
      setErro(explicarErro(e))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <>
      <div className="cartao space-y-1">
        <p className="text-sm text-slate-500 dark:text-slate-400">Pagamento</p>
        <p className="text-xl font-semibold first-letter:uppercase">{dataComDia(r.dataPagamento)}</p>
        <p className="text-3xl font-semibold">{formatarReais(r.totalLiquido)}</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Lançado por {r.registrado_por} · {formatarDataHora(r.atualizado_em)}
        </p>
      </div>

      {r.arquivoPdf && <BotaoPdf caminho={r.arquivoPdf} />}

      {cancelado && (
        <Aviso tipo="erro">
          Relatório cancelado{r.canceladoEm ? ` em ${formatarDataHora(r.canceladoEm)}` : ''}. Motivo: {r.motivoCancelamento}
        </Aviso>
      )}
      {alertas.length > 0 && (
        <Aviso tipo="alerta">
          <ul className="list-disc space-y-1 pl-5">
            {alertas.map((a) => (
              <li key={a.texto}>{a.texto}</li>
            ))}
          </ul>
        </Aviso>
      )}

      {r.itens.map((item, i) => {
        const v = carro(item.veiculoId)
        return (
          <section key={i} className="cartao">
            <div className="flex items-baseline justify-between gap-2">
              <a href={v ? link(`carros/${v.id}`) : undefined} className="min-w-0 truncate font-semibold">
                {v ? `${v.placa} · ${nomeVeiculo(v)}` : 'Carro não encontrado'}
              </a>
              <span className="shrink-0 text-lg font-semibold">{formatarReais(item.liquido)}</span>
            </div>
            <dl className="mt-1 divide-y divide-slate-100 text-sm dark:divide-slate-800">
              <Linha rotulo="ID gestora">{item.idGestora || '—'}</Linha>
              <Linha rotulo="Diárias">{item.diarias}</Linha>
              <Linha rotulo="Valor semanal">{formatarReais(item.valorSemanal)}</Linha>
              {item.valorConsiderado !== undefined && <Linha rotulo="Considerado pela gestora">{formatarReais(item.valorConsiderado)}</Linha>}
              <Linha rotulo="Status">{[item.statusVeiculo, item.statusLocacao].filter(Boolean).join(' · ') || '—'}</Linha>
              <Linha rotulo="Manutenções">{formatarReais(item.subtotalManutencoes)}</Linha>
            </dl>
            {item.manutencoes.length > 0 && (
              <ul className="mt-2 space-y-1 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-950">
                {item.manutencoes.map((m, j) => (
                  <li key={j} className="flex justify-between gap-2">
                    <span>
                      {m.descricao}
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {[m.numero && `nº ${m.numero}`, m.vencimento && `venc. ${formatarData(m.vencimento)}`, m.pagamento && `pag. ${formatarData(m.pagamento)}`, m.obs]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium">{formatarReais(m.valor)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}

      <section className="cartao">
        <dl className="divide-y divide-slate-100 dark:divide-slate-800">
          <Linha rotulo="Total Geral Manutenções">{formatarReais(r.totalManutencoes)}</Linha>
          <Linha rotulo="Total Geral Semanal Líquido">{formatarReais(r.totalLiquido)}</Linha>
          {r.valorRecebidoConta !== undefined && <Linha rotulo="Caiu na conta">{formatarReais(r.valorRecebidoConta)}</Linha>}
        </dl>
        {r.obs && <p className="mt-2 whitespace-pre-wrap text-slate-600 dark:text-slate-300">{r.obs}</p>}
      </section>

      {erro && <AvisoErro explicacao={erro} />}
      {!cancelado && (
        <div className="cartao space-y-3">
          <a href={link(`relatorios/${r.id}/editar`)} className="botao-secundario w-full">Editar relatório</a>
          {!cancelando ? (
            <button type="button" className="botao-perigo w-full" onClick={() => setCancelando(true)} disabled={!online}>
              Cancelar este relatório
            </button>
          ) : (
            <>
              <CampoTexto id="motivo" rotulo="Motivo do cancelamento *" valor={motivo} aoMudar={setMotivo} placeholder="Ex.: lançado em duplicidade" />
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="botao-secundario" onClick={() => setCancelando(false)}>Voltar</button>
                <button type="button" className="botao-perigo" onClick={() => void confirmarCancelamento()} disabled={salvando || !online}>
                  Confirmar
                </button>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">O relatório não é apagado: fica na lista como cancelado.</p>
            </>
          )}
        </div>
      )}
    </>
  )
}

function BotaoPdf({ caminho }: { caminho: string }) {
  const { repositorio } = useApp()
  const [url, setUrl] = useState<string | null>(null)
  const [baixando, setBaixando] = useState(false)
  const [falhou, setFalhou] = useState(false)

  async function baixar() {
    if (!repositorio) return
    setBaixando(true)
    setFalhou(false)
    try {
      setUrl(URL.createObjectURL(await repositorio.baixarArquivo(caminho)))
    } catch {
      setFalhou(true)
    } finally {
      setBaixando(false)
    }
  }

  return (
    <div className="cartao space-y-2">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" download={caminho.split('/').pop()} className="botao-primario w-full">
          Abrir PDF original
        </a>
      ) : (
        <button type="button" className="botao-secundario w-full" onClick={() => void baixar()} disabled={baixando}>
          {baixando ? 'Baixando o PDF…' : 'Ver PDF original'}
        </button>
      )}
      {falhou && <p className="text-sm text-red-600">Não foi possível baixar. Confira a internet.</p>}
    </div>
  )
}
