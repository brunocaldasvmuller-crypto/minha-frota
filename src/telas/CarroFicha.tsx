import { useRef, useState, type ChangeEvent } from 'react'
import { Aviso, AvisoErro } from '../componentes/Aviso'
import { Linha } from '../componentes/Campos'
import { DesempenhoCarro } from '../componentes/DesempenhoCarro'
import { FotoCarro } from '../componentes/FotoCarro'
import { useApp } from '../contexto'
import { useContextoIndicadores } from '../dados/contextoIndicadores'
import { explicarErro, type Explicacao } from '../dados/erros'
import { lembrarArquivo, useColecao } from '../dados/hooks'
import { prepararArquivo } from '../dados/preparo'
import { caminhoArquivo, ehPdf } from '../dominio/arquivos'
import { agoraIso, formatarData, hojeSaoPaulo } from '../dominio/datas'
import { ordenarDespesas, type Despesa } from '../dominio/despesas'
import { semanasDoCarro, type Relatorio } from '../dominio/relatorios'
import { formatarReais } from '../dominio/dinheiro'
import { investimento, nomeVeiculo, resumoFinanciamento, type Anexo, type Veiculo } from '../dominio/veiculos'
import { link } from '../rotas'

const SITUACAO = { ativo: 'Ativo', inativo: 'Inativo', vendido: 'Vendido' } as const

export function CarroFicha({ id }: { id: string }) {
  const { config, repositorio, online } = useApp()
  const veiculos = useColecao<Veiculo>('veiculos')
  const despesas = useColecao<Despesa>('despesas')
  const relatorios = useColecao<Relatorio>('relatorios')
  const { ctx } = useContextoIndicadores()
  const [todasSemanas, setTodasSemanas] = useState(false)
  const [enviando, setEnviando] = useState<string | null>(null)
  const [erro, setErro] = useState<Explicacao | null>(null)
  const entradaFoto = useRef<HTMLInputElement>(null)
  const entradaAnexo = useRef<HTMLInputElement>(null)

  const v = veiculos.itens.find((item) => item.id === id)
  if (!v) return <p className="text-slate-500">{veiculos.carregando ? 'Carregando…' : 'Carro não encontrado.'}</p>

  const hoje = hojeSaoPaulo()
  const fin = resumoFinanciamento(v, hoje)
  const despesasCarro = ordenarDespesas(despesas.itens.filter((d) => d.veiculoId === v.id))
  const mesAtual = hoje.slice(0, 7)
  const totalMes = despesasCarro
    .filter((d) => d.situacao !== 'cancelada' && d.data.startsWith(mesAtual))
    .reduce((soma, d) => soma + d.valor, 0)

  const semanas = semanasDoCarro(relatorios.itens, v.id)

  async function gravarVeiculo(alterado: Veiculo, mensagem: string) {
    if (!config.usuario) return
    await veiculos.salvar([{ ...alterado, atualizado_em: agoraIso(), registrado_por: config.usuario }], mensagem)
  }

  async function enviar(evento: ChangeEvent<HTMLInputElement>, tipo: 'foto' | 'anexo') {
    const arquivo = evento.target.files?.[0]
    evento.target.value = ''
    if (!arquivo || !repositorio || !config.usuario || !v) return
    let nomeAnexo = ''
    if (tipo === 'anexo') {
      const sugestao = arquivo.name.replace(/\.[^.]+$/, '')
      nomeAnexo = window.prompt('Nome do documento (ex.: CRLV 2026, Nota fiscal)', sugestao)?.trim() ?? ''
      if (!nomeAnexo) return
    }
    setErro(null)
    setEnviando(tipo === 'foto' ? 'Enviando a foto…' : 'Enviando o anexo…')
    try {
      const preparado = await prepararArquivo(arquivo)
      const caminho = caminhoArquivo('veiculos', v.id, tipo === 'foto' ? 'foto.jpg' : preparado.nome)
      const quem = config.usuario
      if (tipo === 'foto') {
        await repositorio.enviarArquivo(caminho, preparado.bytes, `Foto do carro ${v.placa} enviada por ${quem}`)
        lembrarArquivo(caminho, preparado.blob)
        await gravarVeiculo({ ...v, foto: caminho }, `Carro ${v.placa}: foto trocada por ${quem}`)
      } else {
        await repositorio.enviarArquivo(caminho, preparado.bytes, `Anexo "${nomeAnexo}" do carro ${v.placa} enviado por ${quem}`)
        lembrarArquivo(caminho, preparado.blob)
        const anexo: Anexo = { nome: nomeAnexo, caminho, data: hojeSaoPaulo() }
        await gravarVeiculo({ ...v, anexos: [...(v.anexos ?? []), anexo] }, `Carro ${v.placa}: anexo "${nomeAnexo}" incluído por ${quem}`)
      }
    } catch (e) {
      setErro(explicarErro(e))
    } finally {
      setEnviando(null)
    }
  }

  async function removerAnexo(anexo: Anexo) {
    if (!v || !config.usuario) return
    if (!window.confirm(`Tirar "${anexo.nome}" da ficha? O arquivo continua guardado no histórico do repositório.`)) return
    setErro(null)
    try {
      await gravarVeiculo(
        { ...v, anexos: (v.anexos ?? []).filter((a) => a.caminho !== anexo.caminho) },
        `Carro ${v.placa}: anexo "${anexo.nome}" removido por ${config.usuario}`,
      )
    } catch (e) {
      setErro(explicarErro(e))
    }
  }

  return (
    <>
      <div className="cartao overflow-hidden p-0">
        <FotoCarro caminho={v.foto} className="aspect-video w-full" />
        <div className="space-y-1 p-4">
          <p className="text-2xl font-semibold">{nomeVeiculo(v)}</p>
          <p className="text-slate-500 dark:text-slate-400">
            {v.placa} · {v.marca} {v.modelo}
            {v.anoFab ? ` · ${v.anoFab}/${v.anoMod ?? v.anoFab}` : ''}
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {v.administracao === 'gestora' ? 'Na gestora' : 'Aluguel direto'} · {SITUACAO[v.situacao]}
          </p>
          <button
            type="button"
            className="botao-secundario mt-2 w-full"
            disabled={!online || Boolean(enviando)}
            onClick={() => entradaFoto.current?.click()}
          >
            {v.foto ? 'Trocar foto' : 'Adicionar foto'}
          </button>
          <input ref={entradaFoto} type="file" accept="image/*" className="hidden" onChange={(e) => void enviar(e, 'foto')} />
        </div>
      </div>

      {enviando && <Aviso tipo="info">{enviando}</Aviso>}
      {erro && <AvisoErro explicacao={erro} />}

      <section className="cartao">
        <h2 className="mb-1 font-semibold">Compra</h2>
        <dl className="divide-y divide-slate-100 dark:divide-slate-800">
          <Linha rotulo="Data">{formatarData(v.dataAquisicao)}</Linha>
          <Linha rotulo="Valor pago">{formatarReais(v.valorAquisicao)}</Linha>
          {v.custosIniciais > 0 && <Linha rotulo="Custos iniciais">{formatarReais(v.custosIniciais)}</Linha>}
          <Linha rotulo="Investimento">{formatarReais(investimento(v))}</Linha>
          {v.kmInicial !== undefined && <Linha rotulo="Km na compra">{v.kmInicial.toLocaleString('pt-BR')}</Linha>}
        </dl>
      </section>

      {fin && v.financiamento && (
        <section className="cartao">
          <h2 className="mb-1 font-semibold">Financiamento</h2>
          <dl className="divide-y divide-slate-100 dark:divide-slate-800">
            <Linha rotulo="Entrada">{formatarReais(v.financiamento.entrada)}</Linha>
            <Linha rotulo="Financiado">{formatarReais(fin.valorFinanciado)}</Linha>
            <Linha rotulo="Parcelas">
              {v.financiamento.parcelas} × {formatarReais(v.financiamento.valorParcela)}
            </Linha>
            <Linha rotulo="Pagas até hoje">
              {fin.parcelasPagas} de {v.financiamento.parcelas}
            </Linha>
            <Linha rotulo="Próxima parcela">{fin.proximaParcela ? formatarData(fin.proximaParcela) : 'Quitado'}</Linha>
            <Linha rotulo="Faltam pagar">{formatarReais(fin.saldoParcelas)}</Linha>
            <Linha rotulo="Juros totais">{formatarReais(fin.jurosTotais)}</Linha>
            <Linha rotulo="Juros já pagos">{formatarReais(fin.jurosPagos)}</Linha>
          </dl>
        </section>
      )}

      {(v.valorMercado !== undefined || v.vidaUtilMeses !== undefined || v.situacao === 'vendido') && (
        <section className="cartao">
          <h2 className="mb-1 font-semibold">Valor</h2>
          <dl className="divide-y divide-slate-100 dark:divide-slate-800">
            {v.valorMercado !== undefined && (
              <Linha rotulo={`Mercado${v.valorMercadoData ? ` (${formatarData(v.valorMercadoData)})` : ''}`}>
                {formatarReais(v.valorMercado)}
              </Linha>
            )}
            {v.residualEstimado !== undefined && <Linha rotulo="Residual estimado">{formatarReais(v.residualEstimado)}</Linha>}
            {v.vidaUtilMeses !== undefined && <Linha rotulo="Vida útil">{v.vidaUtilMeses} meses</Linha>}
            {v.situacao === 'vendido' && v.dataVenda && <Linha rotulo="Vendido em">{formatarData(v.dataVenda)}</Linha>}
            {v.valorVenda !== undefined && <Linha rotulo="Valor da venda">{formatarReais(v.valorVenda)}</Linha>}
          </dl>
        </section>
      )}

      <DesempenhoCarro v={v} ctx={ctx} />

      <section className="cartao space-y-2">
        <h2 className="font-semibold">Semanas na gestora</h2>
        {semanas.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">Nenhum relatório com este carro ainda.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {(todasSemanas ? semanas : semanas.slice(0, 8)).map((s) => (
              <li key={s.relatorioId}>
                <a href={link(`relatorios/${s.relatorioId}`)} className="flex min-h-11 items-center justify-between gap-3 py-2">
                  <span>
                    {formatarData(s.dataPagamento)}
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {s.item.diarias} diária(s) · semanal {formatarReais(s.item.valorConsiderado ?? s.item.valorSemanal)}
                      {s.item.subtotalManutencoes ? ` · manut. ${formatarReais(s.item.subtotalManutencoes)}` : ''}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    {(s.item.diarias < 7 || s.item.liquido <= 0) && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                        {s.item.liquido <= 0 ? 'sem repasse' : `${s.item.diarias}d`}
                      </span>
                    )}
                    <span className="font-medium">{formatarReais(s.item.liquido)}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
        {semanas.length > 8 && !todasSemanas && (
          <button type="button" className="botao-secundario w-full" onClick={() => setTodasSemanas(true)}>
            Ver todas as {semanas.length} semanas
          </button>
        )}
      </section>

      <section className="cartao space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-semibold">Despesas próprias</h2>
          <span className="text-sm text-slate-500 dark:text-slate-400">neste mês: {formatarReais(totalMes)}</span>
        </div>
        {despesasCarro.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">Nenhuma despesa lançada.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {despesasCarro.slice(0, 5).map((d) => (
              <li key={d.id}>
                <a href={link(`despesas/${d.id}`)} className="flex min-h-11 items-center justify-between gap-3 py-2">
                  <span className={d.situacao === 'cancelada' ? 'text-slate-400 line-through' : ''}>
                    {d.categoria}
                    <span className="block text-xs text-slate-500 dark:text-slate-400">{formatarData(d.data)}</span>
                  </span>
                  <span className={`font-medium ${d.situacao === 'cancelada' ? 'text-slate-400 line-through' : ''}`}>
                    {formatarReais(d.valor)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-2">
          <a href={link(`despesas/nova?veiculo=${v.id}`)} className="botao-primario">Nova despesa</a>
          <a href={link(`despesas?veiculo=${v.id}`)} className="botao-secundario">Ver todas</a>
        </div>
      </section>

      <section className="cartao space-y-3">
        <h2 className="font-semibold">Documentos e anexos</h2>
        {(v.anexos ?? []).length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">Nenhum anexo. Ex.: CRLV, nota fiscal, contrato de financiamento.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {(v.anexos ?? []).map((a) => (
              <LinhaAnexo key={a.caminho} anexo={a} aoRemover={() => void removerAnexo(a)} podeRemover={online} />
            ))}
          </ul>
        )}
        <button
          type="button"
          className="botao-secundario w-full"
          disabled={!online || Boolean(enviando)}
          onClick={() => entradaAnexo.current?.click()}
        >
          Anexar foto ou PDF
        </button>
        <input ref={entradaAnexo} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => void enviar(e, 'anexo')} />
      </section>

      {(v.idGestora || v.renavam || v.chassi || v.cor || v.obs) && (
        <section className="cartao">
          <h2 className="mb-1 font-semibold">Outros dados</h2>
          <dl className="divide-y divide-slate-100 dark:divide-slate-800">
            {v.idGestora && <Linha rotulo="ID na gestora">{v.idGestora}</Linha>}
            {v.cor && <Linha rotulo="Cor">{v.cor}</Linha>}
            {v.renavam && <Linha rotulo="Renavam">{v.renavam}</Linha>}
            {v.chassi && <Linha rotulo="Chassi">{v.chassi}</Linha>}
          </dl>
          {v.obs && <p className="mt-2 whitespace-pre-wrap text-slate-600 dark:text-slate-300">{v.obs}</p>}
        </section>
      )}

      <p className="text-center text-xs text-slate-500 dark:text-slate-400">
        Indicadores (resultado, retorno e payback) chegam na Entrega 4.
      </p>
    </>
  )
}

function LinhaAnexo({ anexo, aoRemover, podeRemover }: { anexo: Anexo; aoRemover: () => void; podeRemover: boolean }) {
  const { repositorio } = useApp()
  const [url, setUrl] = useState<string | null>(null)
  const [baixando, setBaixando] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const pdf = ehPdf(anexo.caminho)

  async function baixar() {
    if (!repositorio) return
    setBaixando(true)
    setFalhou(false)
    try {
      setUrl(URL.createObjectURL(await repositorio.baixarArquivo(anexo.caminho)))
    } catch {
      setFalhou(true)
    } finally {
      setBaixando(false)
    }
  }

  return (
    <li className="space-y-2 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium">{anexo.nome}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {pdf ? 'PDF' : 'Foto'} · {formatarData(anexo.data)}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {url ? (
            <a href={url} target="_blank" rel="noreferrer" download={pdf ? `${anexo.nome}.pdf` : undefined} className="botao-primario">
              Abrir
            </a>
          ) : (
            <button type="button" className="botao-secundario" onClick={() => void baixar()} disabled={baixando}>
              {baixando ? '…' : 'Ver'}
            </button>
          )}
          <button type="button" className="botao-perigo px-3" onClick={aoRemover} disabled={!podeRemover} aria-label={`Remover ${anexo.nome}`}>
            ✕
          </button>
        </div>
      </div>
      {url && !pdf && <img src={url} alt={anexo.nome} className="w-full rounded-xl" />}
      {falhou && <p className="text-sm text-red-600">Não foi possível baixar. Confira a internet.</p>}
    </li>
  )
}
