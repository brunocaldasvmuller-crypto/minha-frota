import { useRef, useState, type ChangeEvent } from 'react'
import { AvisoErro } from '../componentes/Aviso'
import { useColecao } from '../dados/hooks'
import { extrairPedacos } from '../dados/pdf'
import { guardarPdfPendente } from '../dados/rascunhoPdf'
import { lerRelatorio, montarLinhas } from '../dominio/leituraPdf'
import { lidoParaForm } from '../dominio/relatorios'
import type { Veiculo } from '../dominio/veiculos'
import { substituirPor } from '../rotas'
import { CHAVE_RASCUNHO_RELATORIO } from './RelatorioForm'

export function RelatorioImportar() {
  const veiculos = useColecao<Veiculo>('veiculos')
  const entrada = useRef<HTMLInputElement>(null)
  const [lendo, setLendo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function escolher(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0]
    evento.target.value = ''
    if (!arquivo) return
    setErro(null)
    setLendo(true)
    try {
      const bytes = new Uint8Array(await arquivo.arrayBuffer())
      const lido = lerRelatorio(montarLinhas(await extrairPedacos(bytes)))
      if (lido.itens.length === 0) {
        setErro('Não reconheci este PDF como o relatório de proprietário da gestora.')
        return
      }
      if (localStorage.getItem(CHAVE_RASCUNHO_RELATORIO) && !window.confirm('Existe um relatório em rascunho. Substituir pelo PDF?')) return
      localStorage.setItem(CHAVE_RASCUNHO_RELATORIO, JSON.stringify(lidoParaForm(lido, veiculos.itens)))
      guardarPdfPendente({ nome: arquivo.name, bytes }, lido.avisos)
      substituirPor('relatorios/novo')
    } catch {
      setErro('Não foi possível ler este PDF. Confira se é o relatório original (não uma foto do relatório).')
    } finally {
      setLendo(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="cartao space-y-3">
        <p>Escolha o PDF do relatório de proprietário (pode vir do WhatsApp ou do e-mail).</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          O app lê tudo e mostra para você conferir. Nada é gravado antes de você tocar em Confirmar. CPF e telefone do cabeçalho
          são ignorados.
        </p>
        <button type="button" className="botao-primario w-full" disabled={lendo || veiculos.carregando} onClick={() => entrada.current?.click()}>
          {lendo ? 'Lendo o PDF…' : 'Escolher PDF'}
        </button>
        <input ref={entrada} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => void escolher(e)} />
      </div>
      {erro && <AvisoErro explicacao={{ titulo: erro }} />}
    </div>
  )
}
