import { useEffect, useState, type FormEvent } from 'react'
import { Aviso, AvisoErro } from '../componentes/Aviso'
import { CampoData, CampoDinheiro, CampoNumero, CampoSelecao, CampoTexto, Secao } from '../componentes/Campos'
import { useApp } from '../contexto'
import { explicarErro, type Explicacao } from '../dados/erros'
import { useColecao } from '../dados/hooks'
import { agoraIso, formatarData, formatarDataHora, hojeSaoPaulo } from '../dominio/datas'
import {
  CATEGORIAS,
  cancelarDespesa,
  despesaParaForm,
  formDespesaVazio,
  formParaDespesa,
  type Despesa,
  type FormDespesa,
} from '../dominio/despesas'
import { formatarReais } from '../dominio/dinheiro'
import type { ErrosForm } from '../dominio/formulario'
import { criarRegistro } from '../dominio/registros'
import { nomeVeiculo, type Veiculo } from '../dominio/veiculos'

const DICAS: Partial<Record<FormDespesa['categoria'], string>> = {
  'Parcela do financiamento':
    'As parcelas informadas no cadastro do carro já são consideradas automaticamente. Use esta categoria só para o que fugir do previsto (juros de atraso, quitação antecipada).',
  'Manutenção fora do relatório': 'Só o que NÃO veio descontado no relatório da gestora.',
}

export function DespesaForm({ id, veiculoInicial, voltarPara }: { id?: string; veiculoInicial?: string; voltarPara: () => void }) {
  const { config, online } = useApp()
  const despesas = useColecao<Despesa>('despesas')
  const veiculos = useColecao<Veiculo>('veiculos')
  const atual = id ? despesas.itens.find((d) => d.id === id) : undefined
  const [form, setForm] = useState<FormDespesa | null>(id ? null : formDespesaVazio(hojeSaoPaulo(), veiculoInicial))
  const [erros, setErros] = useState<ErrosForm<FormDespesa>>({})
  const [erroGeral, setErroGeral] = useState<Explicacao | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [cancelando, setCancelando] = useState(false)
  const [motivo, setMotivo] = useState('')

  useEffect(() => {
    if (atual && !form) setForm(despesaParaForm(atual))
  }, [atual, form])

  if (!form) return <p className="text-slate-500">{despesas.carregando ? 'Carregando…' : 'Despesa não encontrada.'}</p>

  const f = form
  const mudar = (campo: keyof FormDespesa) => (valor: string) =>
    setForm((anterior) => (anterior ? { ...anterior, [campo]: valor } : anterior))
  const texto = (campo: keyof FormDespesa) => ({ id: campo, valor: f[campo], aoMudar: mudar(campo), erro: erros[campo] })

  const placaDe = (veiculoId?: string) => veiculos.itens.find((v) => v.id === veiculoId)?.placa
  const descreverAlvo = (d: Pick<Despesa, 'veiculoId'>) => (d.veiculoId ? ` do carro ${placaDe(d.veiculoId) ?? ''}` : ' geral')

  async function gravar(registro: Despesa, mensagem: string) {
    setSalvando(true)
    setErroGeral(null)
    try {
      const r = await despesas.salvar([registro], mensagem)
      if (r.conflitos.length) window.alert('Esta despesa também foi alterada no outro celular. Ficou a versão mais recente.')
      voltarPara()
    } catch (e) {
      setErroGeral(explicarErro(e))
      setSalvando(false)
    }
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!config.usuario) return
    const resultado = formParaDespesa(f, atual)
    if (!resultado.ok) {
      setErros(resultado.erros)
      setErroGeral({ titulo: 'Confira os campos destacados.' })
      return
    }
    setErros({})
    const registro: Despesa = atual
      ? { ...resultado.dados, id: atual.id, criado_em: atual.criado_em, atualizado_em: agoraIso(), registrado_por: config.usuario }
      : criarRegistro(resultado.dados, config.usuario)
    const acao = atual ? 'alterada' : 'lançada'
    await gravar(
      registro,
      `Despesa ${registro.categoria}${descreverAlvo(registro)} de ${formatarReais(registro.valor)} ${acao} por ${config.usuario}`,
    )
  }

  async function confirmarCancelamento() {
    if (!atual || !config.usuario) return
    if (!motivo.trim()) return setErroGeral({ titulo: 'Escreva o motivo do cancelamento.' })
    const cancelada = cancelarDespesa(atual, motivo, config.usuario)
    await gravar(
      cancelada,
      `Despesa ${atual.categoria}${descreverAlvo(atual)} de ${formatarReais(atual.valor)} cancelada por ${config.usuario}`,
    )
  }

  if (atual?.situacao === 'cancelada') {
    return (
      <div className="cartao space-y-2">
        <Aviso tipo="alerta">
          Despesa cancelada{atual.canceladaEm ? ` em ${formatarDataHora(atual.canceladaEm)}` : ''} por {atual.registrado_por}.
          <br />
          Motivo: {atual.motivoCancelamento}
        </Aviso>
        <p className="text-lg font-semibold">{atual.categoria} · {formatarReais(atual.valor)}</p>
        <p className="text-slate-500 dark:text-slate-400">
          {formatarData(atual.data)}
          {descreverAlvo(atual)}
          {atual.descricao ? ` · ${atual.descricao}` : ''}
        </p>
      </div>
    )
  }

  const carrosParaEscolher = veiculos.itens
    .filter((v) => v.situacao === 'ativo' || v.id === f.veiculoId)
    .sort((a, b) => nomeVeiculo(a).localeCompare(nomeVeiculo(b)))

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <Secao titulo={atual ? 'Editar despesa' : 'Nova despesa'}>
        <CampoSelecao
          {...texto('veiculoId')}
          rotulo="Carro"
          opcoes={[
            { valor: '', rotulo: 'Geral (rateada entre os carros)' },
            ...carrosParaEscolher.map((v) => ({ valor: v.id, rotulo: `${nomeVeiculo(v)} (${v.placa})` })),
          ]}
        />
        <CampoSelecao
          {...texto('categoria')}
          rotulo="Categoria *"
          opcoes={[{ valor: '', rotulo: 'Escolha…' }, ...CATEGORIAS.map((c) => ({ valor: c, rotulo: c }))]}
          dica={f.categoria ? DICAS[f.categoria] : undefined}
        />
        <CampoDinheiro {...texto('valor')} rotulo="Valor (R$) *" />
        <div className="grid grid-cols-2 gap-3">
          <CampoData {...texto('data')} rotulo="Data *" dica="Mês a que a despesa pertence" />
          <CampoData {...texto('dataPagamento')} rotulo="Pago em" dica="Se for diferente" />
        </div>
        <CampoNumero
          {...texto('mesesRateio')}
          rotulo="Espalhar por quantos meses"
          dica="1 = conta inteira no mês. Ex.: 12 para um seguro anual."
        />
        <CampoTexto {...texto('descricao')} rotulo="Descrição" placeholder="Ex.: IPVA 2027, 1ª cota" />
      </Secao>

      {erroGeral && <AvisoErro explicacao={erroGeral} />}
      <button type="submit" className="botao-primario w-full" disabled={salvando || !online}>
        {salvando ? 'Salvando…' : atual ? 'Salvar alterações' : 'Lançar despesa'}
      </button>

      {atual && (
        <div className="cartao space-y-3">
          {atual.registrado_por && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Última alteração por {atual.registrado_por} em {formatarDataHora(atual.atualizado_em)}.
            </p>
          )}
          {!cancelando ? (
            <button type="button" className="botao-perigo w-full" onClick={() => setCancelando(true)} disabled={!online}>
              Cancelar esta despesa
            </button>
          ) : (
            <>
              <CampoTexto id="motivo" rotulo="Motivo do cancelamento *" valor={motivo} aoMudar={setMotivo} placeholder="Ex.: lançada em duplicidade" />
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="botao-secundario" onClick={() => setCancelando(false)}>Voltar</button>
                <button type="button" className="botao-perigo" onClick={() => void confirmarCancelamento()} disabled={salvando || !online}>
                  Confirmar
                </button>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">A despesa não é apagada: fica na lista como cancelada.</p>
            </>
          )}
        </div>
      )}
    </form>
  )
}
