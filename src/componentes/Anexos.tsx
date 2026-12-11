import { useRef, useState, type ChangeEvent } from 'react'
import { useApp } from '../contexto'
import { explicarErro, type Explicacao } from '../dados/erros'
import { lembrarArquivo } from '../dados/hooks'
import { prepararArquivo } from '../dados/preparo'
import { caminhoArquivo, ehPdf } from '../dominio/arquivos'
import { formatarData, hojeSaoPaulo } from '../dominio/datas'
import type { Anexo } from '../dominio/veiculos'
import { Aviso, AvisoErro } from './Aviso'

interface Props {
  colecao: string
  registroId: string
  anexos: Anexo[]
  /** "da multa AB123", "do carro ABC1D23": usado nas mensagens de commit */
  doQue: string
  aoMudar: (anexos: Anexo[], mensagem: string) => Promise<void>
  titulo?: string
  vazio?: string
  /** pergunta o nome do documento; sem isso usa o nome do arquivo */
  perguntarNome?: string
  /** abre a câmera direto */
  camera?: boolean
}

/** Lista de fotos e PDFs anexados a um registro, com envio (foto reduzida no celular) e remoção da ficha. */
export function Anexos({ colecao, registroId, anexos, doQue, aoMudar, titulo = 'Anexos', vazio = 'Nenhum anexo.', perguntarNome, camera }: Props) {
  const { config, repositorio, online } = useApp()
  const entrada = useRef<HTMLInputElement>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<Explicacao | null>(null)

  async function enviar(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0]
    evento.target.value = ''
    if (!arquivo || !repositorio || !config.usuario) return
    const sugestao = arquivo.name.replace(/\.[^.]+$/, '')
    const nome = perguntarNome ? (window.prompt(perguntarNome, sugestao)?.trim() ?? '') : sugestao || 'foto'
    if (!nome) return
    setErro(null)
    setEnviando(true)
    try {
      const preparado = await prepararArquivo(arquivo)
      const caminho = caminhoArquivo(colecao, registroId, preparado.nome)
      await repositorio.enviarArquivo(caminho, preparado.bytes, `Anexo "${nome}" ${doQue} enviado por ${config.usuario}`)
      lembrarArquivo(caminho, preparado.blob)
      await aoMudar([...anexos, { nome, caminho, data: hojeSaoPaulo() }], `Anexo "${nome}" incluído ${doQue} por ${config.usuario}`)
    } catch (e) {
      setErro(explicarErro(e))
    } finally {
      setEnviando(false)
    }
  }

  async function remover(anexo: Anexo) {
    if (!config.usuario) return
    if (!window.confirm(`Tirar "${anexo.nome}" da ficha? O arquivo continua guardado no histórico do repositório.`)) return
    setErro(null)
    try {
      await aoMudar(
        anexos.filter((a) => a.caminho !== anexo.caminho),
        `Anexo "${anexo.nome}" removido ${doQue} por ${config.usuario}`,
      )
    } catch (e) {
      setErro(explicarErro(e))
    }
  }

  return (
    <section className="cartao space-y-3">
      <h2 className="font-semibold">{titulo}</h2>
      {anexos.length === 0 ? (
        <p className="text-slate-500 dark:text-slate-400">{vazio}</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {anexos.map((a) => (
            <LinhaAnexo key={a.caminho} anexo={a} aoRemover={() => void remover(a)} podeRemover={online} />
          ))}
        </ul>
      )}
      {enviando && <Aviso tipo="info">Enviando…</Aviso>}
      {erro && <AvisoErro explicacao={erro} />}
      <button type="button" className="botao-secundario w-full" disabled={!online || enviando} onClick={() => entrada.current?.click()}>
        {camera ? 'Tirar ou escolher foto' : 'Anexar foto ou PDF'}
      </button>
      <input
        ref={entrada}
        type="file"
        accept={camera ? 'image/*' : 'image/*,application/pdf'}
        capture={camera ? 'environment' : undefined}
        className="hidden"
        onChange={(e) => void enviar(e)}
      />
    </section>
  )
}

export function LinhaAnexo({ anexo, aoRemover, podeRemover }: { anexo: Anexo; aoRemover?: () => void; podeRemover?: boolean }) {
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
          {aoRemover && (
            <button type="button" className="botao-perigo px-3" onClick={aoRemover} disabled={!podeRemover} aria-label={`Remover ${anexo.nome}`}>
              ✕
            </button>
          )}
        </div>
      </div>
      {url && !pdf && <img src={url} alt={anexo.nome} className="w-full rounded-xl" />}
      {falhou && <p className="text-sm text-red-600">Não foi possível baixar. Confira a internet.</p>}
    </li>
  )
}
