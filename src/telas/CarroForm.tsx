import { useEffect, useState, type FormEvent } from 'react'
import { AvisoErro } from '../componentes/Aviso'
import { Alternativas, CampoData, CampoDinheiro, CampoNumero, CampoTexto, Secao } from '../componentes/Campos'
import { useApp } from '../contexto'
import { explicarErro, type Explicacao } from '../dados/erros'
import { useColecao } from '../dados/hooks'
import { agoraIso } from '../dominio/datas'
import { formatarReais, lerReais } from '../dominio/dinheiro'
import type { ErrosForm } from '../dominio/formulario'
import { criarRegistro } from '../dominio/registros'
import {
  FORM_VEICULO_VAZIO,
  formParaVeiculo,
  veiculoParaForm,
  type FormVeiculo,
  type Veiculo,
} from '../dominio/veiculos'
import { substituirPor } from '../rotas'

/** `inicial`: campos já preenchidos (ex.: placa vinda do PDF). `voltarPara`: tela depois de salvar um carro novo. */
export function CarroForm({ id, inicial, voltarPara }: { id?: string; inicial?: Partial<FormVeiculo>; voltarPara?: string }) {
  const { config, online } = useApp()
  const { itens, carregando, salvar } = useColecao<Veiculo>('veiculos')
  const atual = id ? itens.find((v) => v.id === id) : undefined
  const [form, setForm] = useState<FormVeiculo | null>(id ? null : { ...FORM_VEICULO_VAZIO, ...inicial })
  const [erros, setErros] = useState<ErrosForm<FormVeiculo>>({})
  const [erroGeral, setErroGeral] = useState<Explicacao | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (atual && !form) setForm(veiculoParaForm(atual))
  }, [atual, form])

  if (!form) {
    return <p className="text-slate-500">{carregando ? 'Carregando…' : 'Carro não encontrado.'}</p>
  }

  const f = form
  const mudar = <K extends keyof FormVeiculo>(campo: K) => (valor: FormVeiculo[K]) =>
    setForm((anterior) => (anterior ? { ...anterior, [campo]: valor } : anterior))
  const texto = (campo: keyof FormVeiculo) => ({
    id: campo,
    valor: String(f[campo]),
    aoMudar: mudar(campo) as (v: string) => void,
    erro: erros[campo],
  })

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!config.usuario) return
    const outros = itens.filter((v) => v.id !== id)
    const resultado = formParaVeiculo(f, outros, atual)
    if (!resultado.ok) {
      setErros(resultado.erros)
      setErroGeral({ titulo: 'Confira os campos destacados.' })
      return
    }
    setErros({})
    setErroGeral(null)
    setSalvando(true)
    try {
      const registro: Veiculo = atual
        ? { ...resultado.dados, id: atual.id, criado_em: atual.criado_em, atualizado_em: agoraIso(), registrado_por: config.usuario }
        : criarRegistro(resultado.dados, config.usuario)
      const acao = atual ? 'alterado' : 'cadastrado'
      const r = await salvar([registro], `Carro ${registro.placa} ${acao} por ${config.usuario}`)
      if (r.conflitos.length) window.alert('Este carro também foi alterado no outro celular. Ficou a versão mais recente.')
      substituirPor(!atual && voltarPara ? voltarPara : `carros/${registro.id}`)
    } catch (e) {
      setErroGeral(explicarErro(e))
      setSalvando(false)
    }
  }

  const resumoFin = previaFinanciamento(f)

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      <Secao titulo="Identificação">
        <div className="grid grid-cols-2 gap-3">
          <CampoTexto {...texto('placa')} rotulo="Placa *" autoCapitalize="characters" placeholder="ABC1D23" />
          <CampoTexto {...texto('idGestora')} rotulo="ID na gestora" inputMode="numeric" dica="Ex.: 237" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <CampoTexto {...texto('marca')} rotulo="Marca *" placeholder="GM" />
          <CampoTexto {...texto('modelo')} rotulo="Modelo *" placeholder="ONIX PLUS" />
        </div>
        <CampoTexto {...texto('apelido')} rotulo="Apelido" placeholder="Ex.: Onix branco" />
        <div className="grid grid-cols-3 gap-3">
          <CampoNumero {...texto('anoFab')} rotulo="Ano fab." />
          <CampoNumero {...texto('anoMod')} rotulo="Ano mod." />
          <CampoTexto {...texto('cor')} rotulo="Cor" />
        </div>
        <CampoNumero {...texto('renavam')} rotulo="Renavam" />
        <CampoTexto {...texto('chassi')} rotulo="Chassi" autoCapitalize="characters" />
      </Secao>

      <Secao titulo="Compra">
        <CampoData {...texto('dataAquisicao')} rotulo="Data da aquisição *" />
        <div className="grid grid-cols-2 gap-3">
          <CampoDinheiro {...texto('valorAquisicao')} rotulo="Valor pago (R$) *" />
          <CampoDinheiro {...texto('custosIniciais')} rotulo="Custos iniciais (R$)" dica="Transferência, emplacamento, preparação…" />
        </div>
        <CampoNumero {...texto('kmInicial')} rotulo="Km na compra" />
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5" checked={f.financiado} onChange={(e) => mudar('financiado')(e.target.checked)} />
          <span>Comprado com financiamento</span>
        </label>
        {f.financiado && (
          <div className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
            <div className="grid grid-cols-2 gap-3">
              <CampoDinheiro {...texto('entrada')} rotulo="Entrada (R$)" />
              <CampoNumero {...texto('parcelas')} rotulo="Nº de parcelas *" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <CampoDinheiro {...texto('valorParcela')} rotulo="Valor da parcela (R$) *" />
              <CampoData {...texto('primeiraParcela')} rotulo="1ª parcela *" />
            </div>
            {resumoFin && (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Financiado: {formatarReais(resumoFin.financiado)} · Total das parcelas: {formatarReais(resumoFin.total)} · Juros:{' '}
                {formatarReais(resumoFin.juros)}
                {resumoFin.juros < 0 && ' (negativo: confira os valores)'}
              </p>
            )}
            <p className="text-sm text-slate-500 dark:text-slate-400">
              As parcelas são consideradas pagas no vencimento; não é preciso lançá-las como despesa.
            </p>
          </div>
        )}
      </Secao>

      <Secao titulo="Valor e vida útil">
        <div className="grid grid-cols-2 gap-3">
          <CampoDinheiro {...texto('valorMercado')} rotulo="Valor de mercado (R$)" dica="Ex.: tabela FIPE" />
          <CampoData {...texto('valorMercadoData')} rotulo="Data da cotação" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <CampoDinheiro {...texto('residualEstimado')} rotulo="Residual estimado (R$)" dica="Quanto deve valer ao fim da vida útil" />
          <CampoNumero {...texto('vidaUtilMeses')} rotulo="Vida útil (meses)" />
        </div>
      </Secao>

      <Secao titulo="Situação">
        <Alternativas
          rotulo="Quem aluga o carro hoje"
          valor={f.administracao}
          aoMudar={mudar('administracao')}
          opcoes={[
            { valor: 'gestora', rotulo: 'Gestora' },
            { valor: 'direto', rotulo: 'Direto' },
          ]}
        />
        <Alternativas
          rotulo="Situação"
          valor={f.situacao}
          aoMudar={mudar('situacao')}
          opcoes={[
            { valor: 'ativo', rotulo: 'Ativo' },
            { valor: 'inativo', rotulo: 'Inativo' },
            { valor: 'vendido', rotulo: 'Vendido' },
          ]}
        />
        {f.situacao === 'vendido' && (
          <div className="grid grid-cols-2 gap-3">
            <CampoData {...texto('dataVenda')} rotulo="Data da venda *" />
            <CampoDinheiro {...texto('valorVenda')} rotulo="Valor da venda (R$) *" />
          </div>
        )}
        <div>
          <label htmlFor="obs" className="rotulo">Observações</label>
          <textarea id="obs" className="campo min-h-24 py-2" value={f.obs} onChange={(e) => mudar('obs')(e.target.value)} />
        </div>
      </Secao>

      {erroGeral && <AvisoErro explicacao={erroGeral} />}
      <button type="submit" className="botao-primario w-full" disabled={salvando || !online}>
        {salvando ? 'Salvando…' : atual ? 'Salvar alterações' : 'Cadastrar carro'}
      </button>
    </form>
  )
}

function previaFinanciamento(f: FormVeiculo) {
  const valor = lerReais(f.valorAquisicao)
  const entrada = f.entrada.trim() ? lerReais(f.entrada) : 0
  const parcelas = Number(f.parcelas)
  const parcela = lerReais(f.valorParcela)
  if (valor === null || entrada === null || parcela === null || !Number.isInteger(parcelas) || parcelas < 1) return null
  const financiado = valor - entrada
  const total = parcelas * parcela
  return { financiado, total, juros: total - financiado }
}
