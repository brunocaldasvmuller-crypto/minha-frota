import { useEffect, useState } from 'react'
import { useApp } from '../contexto'
import { useConfigFrota } from '../dados/configFrota'
import { explicarErro, type Explicacao } from '../dados/erros'
import { MODELO_CONTRATO_PADRAO } from '../dominio/contratos'
import { TOLERANCIA_PADRAO } from '../dominio/modulos'
import { Aviso, AvisoErro } from './Aviso'
import { CampoNumero, CampoTexto } from './Campos'

function lerNumero(t: string): number | undefined {
  const n = Number(t.replace(',', '.'))
  return t.trim() === '' || !Number.isFinite(n) || n < 0 ? undefined : n
}
const texto = (n?: number) => (n === undefined ? '' : String(n).replace('.', ','))

/** Configurações dos contratos diretos: tolerância, encargos e modelo do contrato. Vale para os dois celulares. */
export function ContratosConfig() {
  const { online, config: aparelho } = useApp()
  const { config, salvar, carregando } = useConfigFrota()
  const [form, setForm] = useState<Record<string, string> | null>(null)
  const [erro, setErro] = useState<Explicacao | null>(null)
  const [salvo, setSalvo] = useState(false)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!carregando && !form)
      setForm({
        tolerancia: String(config?.toleranciaDias ?? TOLERANCIA_PADRAO),
        multa: texto(config?.multaAtrasoPercentual),
        juros: texto(config?.jurosDiaPercentual),
        locador: config?.nomeLocador ?? '',
        cidade: config?.cidadeContrato ?? '',
        modelo: config?.modeloContrato || MODELO_CONTRATO_PADRAO,
      })
  }, [carregando, form, config])

  if (!form) return null
  const f = form
  const mudar = (chave: string) => (v: string) => {
    setSalvo(false)
    setForm({ ...f, [chave]: v })
  }

  async function gravar() {
    setErro(null)
    setSalvando(true)
    try {
      await salvar(
        {
          toleranciaDias: Math.round(lerNumero(f.tolerancia ?? '') ?? TOLERANCIA_PADRAO),
          multaAtrasoPercentual: lerNumero(f.multa ?? ''),
          jurosDiaPercentual: lerNumero(f.juros ?? ''),
          nomeLocador: f.locador?.trim() || undefined,
          cidadeContrato: f.cidade?.trim() || undefined,
          modeloContrato: f.modelo === MODELO_CONTRATO_PADRAO ? undefined : f.modelo,
        },
        `Configurações dos contratos alteradas por ${aparelho.usuario}`,
      )
      setSalvo(true)
    } catch (e) {
      setErro(explicarErro(e))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <section className="cartao space-y-3">
      <h2 className="font-semibold">Contratos diretos</h2>
      <CampoNumero id="cfg-tolerancia" rotulo="Tolerância (dias depois do vencimento)" valor={f.tolerancia ?? ''} aoMudar={mudar('tolerancia')} />
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Encargos por atraso só aparecem como estimativa; nada é cobrado sozinho. Deixe em branco para não mostrar. [CONFIRMAR COM ADVOGADO]
      </p>
      <div className="grid grid-cols-2 gap-3">
        <CampoTexto id="cfg-multa" rotulo="Multa (%)" inputMode="decimal" valor={f.multa ?? ''} aoMudar={mudar('multa')} />
        <CampoTexto id="cfg-juros" rotulo="Juros ao dia (%)" inputMode="decimal" valor={f.juros ?? ''} aoMudar={mudar('juros')} />
      </div>
      <CampoTexto id="cfg-locador" rotulo="Nome do locador no contrato" valor={f.locador ?? ''} aoMudar={mudar('locador')} />
      <CampoTexto id="cfg-cidade" rotulo="Cidade (data do contrato)" valor={f.cidade ?? ''} aoMudar={mudar('cidade')} />
      <label className="block space-y-1" htmlFor="cfg-modelo">
        <span className="font-medium">Modelo do contrato</span>
        <textarea
          id="cfg-modelo"
          className="campo min-h-64 font-mono text-xs"
          value={f.modelo}
          onChange={(e) => mudar('modelo')(e.target.value)}
        />
      </label>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Variáveis: {'{{locador}} {{motorista}} {{cpf}} {{cnh}} {{telefone}} {{carro}} {{placa}} {{renavam}} {{cor}} {{ano}} {{valor}} {{periodicidade}} {{vencimento}} {{momento_cobranca}} {{inicio}} {{fim}} {{caucao}} {{franquia_km}} {{valor_km}} {{forma_pagamento}} {{condicoes}} {{cidade_data}}'}
      </p>
      <button type="button" className="botao-secundario w-full" onClick={() => mudar('modelo')(MODELO_CONTRATO_PADRAO)}>
        Restaurar modelo de exemplo
      </button>
      {erro && <AvisoErro explicacao={erro} />}
      {salvo && <Aviso tipo="ok">Salvo.</Aviso>}
      <button type="button" className="botao-primario w-full" disabled={!online || salvando} onClick={() => void gravar()}>
        {salvando ? 'Salvando…' : 'Salvar configurações dos contratos'}
      </button>
    </section>
  )
}
