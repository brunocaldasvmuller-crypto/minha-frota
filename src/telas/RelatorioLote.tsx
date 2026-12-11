import { useRef, useState, type ChangeEvent } from 'react'
import { Aviso, AvisoErro } from '../componentes/Aviso'
import { useApp } from '../contexto'
import { explicarErro, type Explicacao } from '../dados/erros'
import { useColecao } from '../dados/hooks'
import { enviarPdfRelatorio, extrairPedacos } from '../dados/pdf'
import { formatarData } from '../dominio/datas'
import { formatarReais } from '../dominio/dinheiro'
import { lerRelatorio, montarLinhas, separarMarcaModelo, type RelatorioLido } from '../dominio/leituraPdf'
import { placasFaltandoNoLote, prepararLote, type EntradaLote } from '../dominio/lote'
import { criarRegistro } from '../dominio/registros'
import type { Relatorio } from '../dominio/relatorios'
import type { Veiculo } from '../dominio/veiculos'
import { link } from '../rotas'

interface PdfLido {
  nome: string
  bytes: Uint8Array
  lido: RelatorioLido | null
}

/** Fica na memória enquanto o app está aberto, para sobreviver à ida ao cadastro de um carro. */
let loteNaMemoria: PdfLido[] = []

const SITUACAO: Record<EntradaLote['situacao'], { texto: string; cor: string }> = {
  pronto: { texto: 'pronto', cor: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' },
  'falta-carro': { texto: 'falta cadastrar carro', cor: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' },
  'ja-lancado': { texto: 'já lançado', cor: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  repetido: { texto: 'repetido no lote', cor: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  ilegivel: { texto: 'não reconhecido', cor: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200' },
}

export function RelatorioLote() {
  const { config, repositorio, online } = useApp()
  const veiculos = useColecao<Veiculo>('veiculos')
  const relatorios = useColecao<Relatorio>('relatorios')
  const entrada = useRef<HTMLInputElement>(null)
  const [pdfs, setPdfs] = useState<PdfLido[]>(loteNaMemoria)
  const [lendo, setLendo] = useState<string | null>(null)
  const [progresso, setProgresso] = useState<string | null>(null)
  const [erro, setErro] = useState<Explicacao | null>(null)
  const [concluido, setConcluido] = useState<number | null>(null)

  function guardar(lista: PdfLido[]) {
    loteNaMemoria = lista
    setPdfs(lista)
  }

  async function escolher(evento: ChangeEvent<HTMLInputElement>) {
    const arquivos = [...(evento.target.files ?? [])]
    evento.target.value = ''
    if (!arquivos.length) return
    setConcluido(null)
    const novos: PdfLido[] = []
    for (const [i, arquivo] of arquivos.entries()) {
      setLendo(`Lendo ${i + 1} de ${arquivos.length}…`)
      const bytes = new Uint8Array(await arquivo.arrayBuffer())
      let lido: RelatorioLido | null = null
      try {
        lido = lerRelatorio(montarLinhas(await extrairPedacos(bytes)))
      } catch {
        lido = null
      }
      novos.push({ nome: arquivo.name, bytes, lido })
    }
    setLendo(null)
    guardar([...pdfs, ...novos])
  }

  const lote = prepararLote(pdfs, veiculos.itens, relatorios.itens)
  const prontos = lote.filter((e) => e.situacao === 'pronto')
  const faltando = placasFaltandoNoLote(lote)

  async function importar() {
    if (!repositorio || !config.usuario) return
    setErro(null)
    const usuario = config.usuario
    const gravados: Relatorio[] = []
    try {
      for (const [i, e] of prontos.entries()) {
        setProgresso(`Enviando PDF ${i + 1} de ${prontos.length}…`)
        const pdf = pdfs.find((p) => p.nome === e.nome)!
        const arquivoPdf = await enviarPdfRelatorio(repositorio, e.dataPagamento!, pdf.bytes, usuario)
        gravados.push(criarRegistro({ ...e.dados!, arquivoPdf }, usuario))
      }
    } catch (e) {
      setErro(explicarErro(e))
    }
    if (gravados.length) {
      try {
        setProgresso('Gravando os relatórios…')
        const datas = gravados.map((r) => r.dataPagamento).sort()
        const msg =
          gravados.length === 1
            ? `Relatório ${formatarData(datas[0]!)} lançado por ${usuario}`
            : `${gravados.length} relatórios (${formatarData(datas[0]!)} a ${formatarData(datas.at(-1)!)}) lançados em lote por ${usuario}`
        await relatorios.salvar(gravados, msg)
        const nomes = new Set(prontos.slice(0, gravados.length).map((e) => e.nome))
        guardar(pdfs.filter((p) => !nomes.has(p.nome)))
        setConcluido(gravados.length)
      } catch (e) {
        setErro(explicarErro(e))
      }
    }
    setProgresso(null)
  }

  return (
    <div className="space-y-4">
      <div className="cartao space-y-3">
        <p>Escolha de uma vez todos os PDFs antigos da gestora. O app lê cada um, liga as placas aos carros e mostra o que vai entrar.</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Relatórios já lançados e PDFs repetidos ficam de fora. Os alertas de conferência não impedem a importação; confira depois em
          Relatórios lançados.
        </p>
        <button
          type="button"
          className="botao-primario w-full"
          disabled={Boolean(lendo || progresso) || veiculos.carregando || relatorios.carregando}
          onClick={() => entrada.current?.click()}
        >
          {lendo ?? (pdfs.length ? 'Adicionar mais PDFs' : 'Escolher PDFs')}
        </button>
        <input ref={entrada} type="file" multiple accept="application/pdf,.pdf" className="hidden" onChange={(e) => void escolher(e)} />
      </div>

      {concluido !== null && (
        <Aviso tipo="ok">
          {concluido} relatório(s) importado(s). <a className="underline" href={link('relatorios')}>Ver relatórios lançados</a>
        </Aviso>
      )}
      {erro && <AvisoErro explicacao={erro} />}

      {faltando.length > 0 && (
        <Aviso tipo="alerta">
          <p className="font-semibold">Cadastre estes carros para liberar os relatórios deles:</p>
          <ul className="mt-2 space-y-2">
            {faltando.map((p) => (
              <li key={p.placa} className="flex items-center justify-between gap-3">
                <span>
                  <strong>{p.placa}</strong> {p.descricao}
                </span>
                <a
                  className="botao-secundario shrink-0"
                  href={link(
                    `carros/novo?${new URLSearchParams({ placa: p.placa, ...separarMarcaModelo(p.descricao), idGestora: p.idGestora, voltar: 'relatorios/lote' }).toString()}`,
                  )}
                >
                  Cadastrar
                </a>
              </li>
            ))}
          </ul>
        </Aviso>
      )}

      {lote.length > 0 && (
        <ul className="cartao divide-y divide-slate-100 p-0 dark:divide-slate-800">
          {lote.map((e) => (
            <li key={e.nome} className="space-y-1 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">{e.dataPagamento ? formatarData(e.dataPagamento) : e.nome}</span>
                <span className="flex items-center gap-2">
                  {e.dados && <span className="font-semibold">{formatarReais(e.dados.totalLiquido)}</span>}
                  <span className={`rounded-full px-2 py-0.5 text-xs ${SITUACAO[e.situacao].cor}`}>{SITUACAO[e.situacao].texto}</span>
                </span>
              </div>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{e.nome}</p>
              {[...e.avisosLeitura, ...e.alertas.map((a) => a.texto)].map((t) => (
                <p key={t} className="text-xs text-amber-800 dark:text-amber-300">• {t}</p>
              ))}
            </li>
          ))}
        </ul>
      )}

      {progresso && <Aviso tipo="info">{progresso}</Aviso>}

      {lote.length > 0 && (
        <div className="space-y-2">
          <button type="button" className="botao-primario w-full" disabled={!online || !prontos.length || Boolean(progresso || lendo)} onClick={() => void importar()}>
            {prontos.length ? `Importar ${prontos.length} relatório(s)` : 'Nada pronto para importar'}
          </button>
          <button type="button" className="botao-secundario w-full" disabled={Boolean(progresso)} onClick={() => guardar([])}>
            Limpar a lista
          </button>
        </div>
      )}
    </div>
  )
}
