import { useEffect, useState, type FormEvent } from 'react'
import { Anexos } from '../componentes/Anexos'
import { Aviso, AvisoErro } from '../componentes/Aviso'
import { CampoTexto, Linha } from '../componentes/Campos'
import { FormEsquema } from '../componentes/FormEsquema'
import { useApp } from '../contexto'
import { explicarErro, type Explicacao } from '../dados/erros'
import { useColecao } from '../dados/hooks'
import { formatarData, formatarDataHora, formatarDataHoraLocal, hojeSaoPaulo } from '../dominio/datas'
import type { Despesa } from '../dominio/despesas'
import { formatarReais } from '../dominio/dinheiro'
import { campoVisivel, formVazio, formatarTelefone, lerForm, mesclarComEsquema, opcoesDe, paraForm, type CampoEsquema, type ErrosGenericos, type FormGenerico } from '../dominio/esquema'
import { formatarCpf, type Motorista } from '../dominio/motoristas'
import { cancelarRegistro, reativarRegistro, type RegistroModulo } from '../dominio/registroModulo'
import { criarRegistro } from '../dominio/registros'
import { agoraIso } from '../dominio/datas'
import { nomeVeiculo, type Veiculo } from '../dominio/veiculos'
import type { Relatorio } from '../dominio/relatorios'
import type { LeituraKm, Manutencao } from '../dominio/manutencao'
import type { Vistoria } from '../dominio/vistorias'
import { link, substituirPor } from '../rotas'
import { acao, maiuscula, type CtxRegistro, type DefinicaoRegistro, type Tom } from './definicao'

export function useCtxRegistro(): CtxRegistro & { carregando: boolean } {
  const veiculos = useColecao<Veiculo>('veiculos')
  const motoristas = useColecao<Motorista>('motoristas')
  const relatorios = useColecao<Relatorio>('relatorios')
  const manutencoes = useColecao<Manutencao>('manutencoes')
  const leiturasKm = useColecao<LeituraKm>('leituras-km')
  const vistorias = useColecao<Vistoria>('vistorias')
  return {
    veiculos: veiculos.itens,
    motoristas: motoristas.itens,
    relatorios: relatorios.itens,
    manutencoes: manutencoes.itens,
    leiturasKm: leiturasKm.itens,
    vistorias: vistorias.itens,
    hoje: hojeSaoPaulo(),
    carregando: veiculos.carregando,
  }
}

const TONS: Record<Tom, string> = {
  alerta: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  ok: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  neutro: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  perigo: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
}

export function Selo({ texto, tom }: { texto: string; tom: Tom }) {
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${TONS[tom]}`}>{texto}</span>
}

/** Item de lista de um registro (usado na lista e na ficha do carro). */
export function ItemRegistro<T extends RegistroModulo>({ def, r, ctx }: { def: DefinicaoRegistro<T>; r: T; ctx: CtxRegistro }) {
  const cancelado = r.situacao === 'cancelado'
  const selo = cancelado ? { texto: def.feminino ? 'cancelada' : 'cancelado', tom: 'neutro' as const } : def.selo?.(r, ctx)
  const valor = def.valor?.(r)
  return (
    <a href={link(`${def.rota}/${r.id}`)} className="flex min-h-14 items-center justify-between gap-3 py-2">
      <span className="min-w-0">
        <span className={`block truncate font-medium ${cancelado ? 'text-slate-400 line-through' : ''}`}>{def.titulo(r, ctx)}</span>
        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{def.linha(r, ctx)}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {valor !== undefined && <span className={`font-medium ${cancelado ? 'text-slate-400 line-through' : ''}`}>{formatarReais(valor)}</span>}
        {selo && <Selo {...selo} />}
      </span>
    </a>
  )
}

export function ListaRegistros<T extends RegistroModulo>({ def, veiculo, motorista }: { def: DefinicaoRegistro<T>; veiculo?: string | null; motorista?: string | null }) {
  const colecao = useColecao<T>(def.colecao)
  const ctx = useCtxRegistro()
  const [verCancelados, setVerCancelados] = useState(false)
  let itens = colecao.itens
  if (veiculo && def.veiculoDe) itens = itens.filter((r) => def.veiculoDe!(r) === veiculo)
  if (motorista && def.motoristaDe) itens = itens.filter((r) => def.motoristaDe!(r) === motorista)
  const ordenados = def.ordenar ? [...itens].sort(def.ordenar) : itens
  const ativos = ordenados.filter((r) => r.situacao !== 'cancelado')
  const cancelados = ordenados.filter((r) => r.situacao === 'cancelado')
  const carro = veiculo ? ctx.veiculos.find((v) => v.id === veiculo) : undefined

  if (colecao.carregando) return <p className="text-slate-500">Carregando…</p>
  return (
    <div className="space-y-3">
      {carro && (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Só do carro {nomeVeiculo(carro)} · <a className="underline" href={link(def.rota)}>ver {def.feminino ? 'todas' : 'todos'}</a>
        </p>
      )}
      {colecao.erro && <AvisoErro explicacao={colecao.erro} />}
      {def.Resumo && ativos.length > 0 && <def.Resumo itens={ativos} ctx={ctx} />}
      {ativos.length === 0 ? (
        <p className="cartao text-slate-500 dark:text-slate-400">Nenhum registro ainda.</p>
      ) : (
        <ul className="cartao divide-y divide-slate-100 py-1 dark:divide-slate-800">
          {ativos.map((r) => (
            <li key={r.id}>
              <ItemRegistro def={def} r={r} ctx={ctx} />
            </li>
          ))}
        </ul>
      )}
      {cancelados.length > 0 &&
        (verCancelados ? (
          <ul className="cartao divide-y divide-slate-100 py-1 dark:divide-slate-800">
            {cancelados.map((r) => (
              <li key={r.id}>
                <ItemRegistro def={def} r={r} ctx={ctx} />
              </li>
            ))}
          </ul>
        ) : (
          <button type="button" className="botao-secundario w-full" onClick={() => setVerCancelados(true)}>
            Ver {def.feminino ? 'canceladas' : 'cancelados'} ({cancelados.length})
          </button>
        ))}
    </div>
  )
}

export function FormRegistro<T extends RegistroModulo>({
  def,
  id,
  padrao,
  voltarPara,
}: {
  def: DefinicaoRegistro<T>
  id?: string
  padrao?: FormGenerico
  voltarPara?: string
}) {
  const { config, online } = useApp()
  const colecao = useColecao<T>(def.colecao)
  const despesas = useColecao<Despesa>('despesas')
  const ctx = useCtxRegistro()
  const atual = id ? colecao.itens.find((r) => r.id === id) : undefined
  const [form, setForm] = useState<FormGenerico | null>(id ? null : formVazio(def.esquema, padrao))
  const [erros, setErros] = useState<ErrosGenericos>({})
  const [erroGeral, setErroGeral] = useState<Explicacao | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (atual && !form) setForm(paraForm(def.esquema, atual as unknown as Record<string, unknown>))
  }, [atual, form, def.esquema])

  if (!form) return <p className="text-slate-500">{colecao.carregando ? 'Carregando…' : 'Registro não encontrado.'}</p>
  const f = form

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!config.usuario) return
    const lido = lerForm(def.esquema, f)
    const extras = lido.ok && def.validar ? def.validar(lido.dados) : {}
    if (!lido.ok || Object.keys(extras).length) {
      setErros(lido.ok ? extras : lido.erros)
      setErroGeral({ titulo: 'Confira os campos destacados.' })
      requestAnimationFrame(() => document.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: 'center' }))
      return
    }
    setErros({})
    setErroGeral(null)
    setSalvando(true)
    try {
      const usuario = config.usuario
      let registro: T = atual
        ? { ...mesclarComEsquema(def.esquema, atual, lido.dados), atualizado_em: agoraIso(), registrado_por: usuario }
        : (criarRegistro({ situacao: 'ok', ...def.inicial?.(), ...lido.dados } as unknown as Omit<T, 'id'>, usuario) as unknown as T)
      if (def.aoSalvar) registro = await def.aoSalvar(registro, atual, { despesas, usuario }, ctx)
      const r = await colecao.salvar([registro], `${maiuscula(def.doQue(registro, ctx))} ${acao(def, atual ? 'alterad' : 'registrad')} por ${usuario}`)
      if (r.conflitos.length) window.alert('Este registro também foi alterado no outro celular. Ficou a versão mais recente.')
      substituirPor(atual ? `${def.rota}/${registro.id}` : (voltarPara ?? `${def.rota}/${registro.id}`))
    } catch (e) {
      setErroGeral(explicarErro(e))
      setSalvando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {def.ajuda && <p className="text-sm text-slate-500 dark:text-slate-400">{def.ajuda}</p>}
      {(() => {
        const s = def.sugestao?.(f, ctx)
        if (!s || f[s.chave]) return null
        return (
          <Aviso tipo="info">
            <p>{s.texto}</p>
            <button type="button" className="botao-secundario mt-2 w-full" onClick={() => setForm((a) => (a ? { ...a, [s.chave]: s.valor } : a))}>
              Usar sugestão
            </button>
          </Aviso>
        )
      })()}
      <section className="cartao">
        <FormEsquema
          esquema={def.esquema}
          form={f}
          erros={erros}
          aoMudar={(chave, valor) => setForm((a) => (a ? { ...a, [chave]: valor } : a))}
          veiculos={ctx.veiculos}
          motoristas={ctx.motoristas}
        />
      </section>
      {erroGeral && <AvisoErro explicacao={erroGeral} />}
      <button type="submit" className="botao-primario w-full" disabled={salvando || !online}>
        {salvando ? 'Salvando…' : atual ? 'Salvar alterações' : `Registrar ${def.singular}`}
      </button>
    </form>
  )
}

/** Valor de um campo para a ficha. */
function valorCampo(c: CampoEsquema, v: unknown, ctx: CtxRegistro): string | null {
  if (v === undefined || v === null || v === '') return null
  switch (c.tipo) {
    case 'dinheiro':
      return formatarReais(v as number)
    case 'data':
      return formatarData(v as string)
    case 'datahora':
      return formatarDataHoraLocal(v as string)
    case 'sim-nao':
      return v ? 'Sim' : 'Não'
    case 'decimal':
      return String(v).replace('.', ',')
    case 'inteiro':
      return (v as number).toLocaleString('pt-BR')
    case 'selecao':
      return opcoesDe(c).find((o) => o.valor === v)?.rotulo ?? String(v)
    case 'carro': {
      const carro = ctx.veiculos.find((x) => x.id === v)
      return carro ? `${nomeVeiculo(carro)} (${carro.placa})` : 'carro não encontrado'
    }
    case 'motorista':
      return ctx.motoristas.find((m) => m.id === v)?.nome ?? 'motorista não encontrado'
    case 'telefone':
      return formatarTelefone(v as string)
    case 'cpf':
      return formatarCpf(v as string)
    default:
      return String(v)
  }
}

export function FichaRegistro<T extends RegistroModulo>({ def, id }: { def: DefinicaoRegistro<T>; id: string }) {
  const { config, online } = useApp()
  const colecao = useColecao<T>(def.colecao)
  const ctx = useCtxRegistro()
  const despesas = useColecao<Despesa>('despesas')
  const [cancelando, setCancelando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<Explicacao | null>(null)
  const [salvando, setSalvando] = useState(false)
  const r = colecao.itens.find((x) => x.id === id)
  if (!r) return <p className="text-slate-500">{colecao.carregando ? 'Carregando…' : 'Registro não encontrado.'}</p>
  const registro = r
  const cancelado = registro.situacao === 'cancelado'
  const selo = cancelado ? null : def.selo?.(registro, ctx)

  async function salvar(novo: T, mensagem: string) {
    if (!config.usuario) return
    setErro(null)
    setSalvando(true)
    try {
      const comAutor = { ...novo, atualizado_em: agoraIso(), registrado_por: config.usuario }
      const final = def.aoSalvar ? await def.aoSalvar(comAutor, registro, { despesas, usuario: config.usuario }, ctx) : comAutor
      await colecao.salvar([final], mensagem)
    } catch (e) {
      setErro(explicarErro(e))
      throw e
    } finally {
      setSalvando(false)
    }
  }

  async function cancelar() {
    if (!config.usuario) return
    try {
      const novo = cancelarRegistro(registro, motivo, config.usuario)
      await salvar(novo, `${maiuscula(def.doQue(registro, ctx))} ${acao(def, 'cancelad')} por ${config.usuario}: ${motivo.trim()}`)
      setCancelando(false)
      setMotivo('')
    } catch (e) {
      if (e instanceof Error && !('tipo' in e)) setErro({ titulo: e.message })
    }
  }

  async function reativar() {
    if (!config.usuario) return
    await salvar(reativarRegistro(registro, config.usuario), `${maiuscula(def.doQue(registro, ctx))} ${acao(def, 'reativad')} por ${config.usuario}`).catch(() => undefined)
  }

  const linhas = def.esquema
    .filter((c) => campoVisivel(c, paraForm(def.esquema, registro as unknown as Record<string, unknown>)))
    .map((c) => ({ c, texto: valorCampo(c, (registro as unknown as Record<string, unknown>)[c.chave], ctx) }))
    .filter((l) => l.texto !== null && l.c.tipo !== 'area')
  const areas = def.esquema.filter((c) => c.tipo === 'area' && (registro as unknown as Record<string, unknown>)[c.chave])

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className={`text-xl font-semibold ${cancelado ? 'text-slate-400 line-through' : ''}`}>{def.titulo(registro, ctx)}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{def.linha(registro, ctx)}</p>
        </div>
        {selo && <Selo {...selo} />}
      </div>

      {cancelado && (
        <Aviso tipo="alerta">
          {def.feminino ? 'Cancelada' : 'Cancelado'}
          {registro.canceladoEm ? ` em ${formatarDataHora(registro.canceladoEm)}` : ''}: {registro.motivoCancelamento}
        </Aviso>
      )}
      {erro && <AvisoErro explicacao={erro} />}

      {def.Extra && !cancelado && <def.Extra r={registro} ctx={ctx} salvar={salvar} />}

      <section className="cartao">
        <dl className="divide-y divide-slate-100 dark:divide-slate-800">
          {linhas.map(({ c, texto }) => (
            <Linha key={c.chave} rotulo={c.rotulo.replace(/ \*$/, '')}>
              {texto}
            </Linha>
          ))}
        </dl>
        {areas.map((c) => (
          <div key={c.chave} className="pt-2">
            <p className="text-sm text-slate-500 dark:text-slate-400">{c.rotulo}</p>
            <p className="whitespace-pre-wrap">{String((registro as unknown as Record<string, unknown>)[c.chave])}</p>
          </div>
        ))}
      </section>

      {def.anexos && (
        <Anexos
          colecao={def.colecao}
          registroId={registro.id}
          anexos={registro.anexos ?? []}
          doQue={def.doQue(registro, ctx)}
          aoMudar={(anexos, mensagem) => salvar({ ...registro, anexos }, mensagem)}
          titulo={def.anexos.titulo}
          vazio={def.anexos.vazio}
          perguntarNome={def.anexos.perguntarNome}
          camera={def.anexos.camera}
        />
      )}

      <div className="cartao space-y-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Registrado em {formatarDataHora(registro.criado_em)}. Última alteração por {registro.registrado_por} em {formatarDataHora(registro.atualizado_em)}.
        </p>
        {!cancelado && (
          <a href={link(`${def.rota}/${registro.id}/editar`)} className="botao-secundario w-full">
            Editar
          </a>
        )}
        {cancelado ? (
          <button type="button" className="botao-secundario w-full" onClick={() => void reativar()} disabled={!online || salvando}>
            Desfazer o cancelamento
          </button>
        ) : !cancelando ? (
          <button type="button" className="botao-perigo w-full" onClick={() => setCancelando(true)} disabled={!online}>
            Cancelar {def.feminino ? 'esta' : 'este'} {def.singular}
          </button>
        ) : (
          <>
            <CampoTexto id="motivo" rotulo="Motivo do cancelamento *" valor={motivo} aoMudar={setMotivo} placeholder="Ex.: lançado em duplicidade" />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="botao-secundario" onClick={() => setCancelando(false)}>
                Voltar
              </button>
              <button type="button" className="botao-perigo" onClick={() => void cancelar()} disabled={salvando || !online || !motivo.trim()}>
                Confirmar
              </button>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Nada é apagado: o registro fica na lista como {def.feminino ? 'cancelada' : 'cancelado'}.</p>
          </>
        )}
      </div>
    </>
  )
}
