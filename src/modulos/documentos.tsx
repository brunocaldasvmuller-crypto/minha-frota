import { useState } from 'react'
import { CampoData } from '../componentes/Campos'
import { useApp } from '../contexto'
import { useColecao } from '../dados/hooks'
import { diasAte, formatarData, formatarDataHoraLocal } from '../dominio/datas'
import type { Despesa } from '../dominio/despesas'
import { formatarReais } from '../dominio/dinheiro'
import { DESTINO, ESQUEMA_MULTA, INDICACAO, despesaDaMulta, rotuloDe, tituloMulta, type Multa } from '../dominio/multas'
import { despesaDaOrigem, sincronizarDespesa } from '../dominio/registroModulo'
import { criarRegistro } from '../dominio/registros'
import { nomeVeiculo } from '../dominio/veiculos'
import { textoDias, nivelPorDias } from '../dominio/alertas'
import {
  ESQUEMA_VENCIMENTO,
  categoriaDoVencimento,
  despesaDoVencimento,
  proximoVencimento,
  tituloVencimento,
  type Vencimento,
} from '../dominio/vencimentos'
import { link, substituirPor } from '../rotas'
import type { CtxRegistro, DefinicaoRegistro } from './definicao'

export function nomeCarro(ctx: CtxRegistro, id?: string): string {
  const v = ctx.veiculos.find((x) => x.id === id)
  return v ? nomeVeiculo(v) : ''
}

function alvoVencimento(v: Vencimento, ctx: CtxRegistro): string {
  if (v.motoristaId) return ctx.motoristas.find((m) => m.id === v.motoristaId)?.nome ?? 'motorista'
  return nomeCarro(ctx, v.veiculoId)
}

export const VENCIMENTOS: DefinicaoRegistro<Vencimento> = {
  modulo: 'documentos',
  colecao: 'vencimentos',
  rota: 'vencimentos',
  singular: 'vencimento',
  plural: 'Vencimentos',
  descricaoMenu: 'IPVA, licenciamento, seguro, CNH… com alertas',
  lancar: { nome: 'Novo vencimento', descricao: 'IPVA, licenciamento, seguro, vistoria GNV, CNH' },
  feminino: false,
  esquema: ESQUEMA_VENCIMENTO,
  titulo: (v) => tituloVencimento(v),
  linha: (v, ctx) => `${alvoVencimento(v, ctx)} · vence ${formatarData(v.vencimento)}`,
  valor: (v) => v.valor,
  selo: (v, ctx) => {
    if (v.resolvido) return { texto: 'resolvido', tom: 'ok' }
    const dias = diasAte(ctx.hoje, v.vencimento)
    const nivel = nivelPorDias(dias)
    if (!nivel) return null
    return { texto: textoDias(dias), tom: nivel === 'vencido' || nivel === 'urgente' ? 'perigo' : 'alerta' }
  },
  doQue: (v, ctx) => `vencimento ${tituloVencimento(v)} de ${alvoVencimento(v, ctx)} (${formatarData(v.vencimento)})`,
  ordenar: (a, b) => Number(Boolean(a.resolvido)) - Number(Boolean(b.resolvido)) || a.vencimento.localeCompare(b.vencimento),
  veiculoDe: (v) => v.veiculoId,
  motoristaDe: (v) => v.motoristaId,
  anexos: { titulo: 'Documentos', vazio: 'Nenhum documento. Ex.: boleto, apólice, CRLV.', perguntarNome: 'Nome do documento (ex.: Boleto IPVA)' },
  Extra: ExtraVencimento,
}

function ExtraVencimento({ r, ctx, salvar }: { r: Vencimento; ctx: CtxRegistro; salvar: (r: Vencimento, msg: string) => Promise<void> }) {
  const { config, online } = useApp()
  const despesas = useColecao<Despesa>('despesas')
  const vencimentos = useColecao<Vencimento>('vencimentos')
  const [data, setData] = useState(ctx.hoje)
  const [gerar, setGerar] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const categoria = categoriaDoVencimento(r.tipo)
  const despesa = despesaDaOrigem(despesas.itens, 'vencimento', r.id)
  const temProximo = vencimentos.itens.some(
    (o) => o.id !== r.id && o.situacao !== 'cancelado' && o.tipo === r.tipo && o.veiculoId === r.veiculoId && o.motoristaId === r.motoristaId && o.vencimento > r.vencimento,
  )

  async function resolver() {
    if (!config.usuario) return
    setSalvando(true)
    try {
      const desejada = gerar ? despesaDoVencimento(r, data) : null
      if (desejada) {
        const d = sincronizarDespesa(despesa, desejada, config.usuario, '')
        if (d) await despesas.salvar([d], `Despesa ${desejada.categoria} ${formatarReais(desejada.valor)} (${alvoVencimento(r, ctx)}) lançada por ${config.usuario}`)
      }
      await salvar({ ...r, resolvido: true, resolvidoEm: data }, `Vencimento ${tituloVencimento(r)} de ${alvoVencimento(r, ctx)} resolvido por ${config.usuario}`)
    } finally {
      setSalvando(false)
    }
  }

  async function reabrir() {
    if (!config.usuario) return
    const { resolvidoEm: _r, ...resto } = r
    await salvar({ ...resto, resolvido: false } as Vencimento, `Vencimento ${tituloVencimento(r)} de ${alvoVencimento(r, ctx)} reaberto por ${config.usuario}`)
  }

  async function renovar() {
    if (!config.usuario) return
    setSalvando(true)
    try {
      const novo = criarRegistro({ ...proximoVencimento(r), situacao: 'ok' as const }, config.usuario)
      await vencimentos.salvar([novo], `Vencimento ${tituloVencimento(novo)} de ${alvoVencimento(novo, ctx)} (${formatarData(novo.vencimento)}) registrado por ${config.usuario}`)
      substituirPor(`vencimentos/${novo.id}/editar`)
    } finally {
      setSalvando(false)
    }
  }

  if (r.resolvido) {
    return (
      <section className="cartao space-y-3">
        <p>
          Resolvido{r.resolvidoEm ? ` em ${formatarData(r.resolvidoEm)}` : ''}.
          {despesa && despesa.situacao !== 'cancelada' && (
            <>
              {' '}
              Despesa lançada: <a className="underline" href={link(`despesas/${despesa.id}`)}>{formatarReais(despesa.valor)}</a>.
            </>
          )}
        </p>
        {!temProximo && (
          <button type="button" className="botao-primario w-full" disabled={!online || salvando} onClick={() => void renovar()}>
            Criar o próximo ({formatarData(proximoVencimento(r).vencimento)})
          </button>
        )}
        <button type="button" className="botao-secundario w-full" disabled={!online || salvando} onClick={() => void reabrir().catch(() => undefined)}>
          Reabrir
        </button>
      </section>
    )
  }

  return (
    <section className="cartao space-y-3">
      <h2 className="font-semibold">Marcar como pago / resolvido</h2>
      <CampoData id="resolvidoEm" rotulo="Data" valor={data} aoMudar={setData} />
      {categoria && r.valor ? (
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5" checked={gerar} onChange={(e) => setGerar(e.target.checked)} />
          <span>
            Lançar despesa {categoria} de {formatarReais(r.valor)}
            {despesa && despesa.situacao !== 'cancelada' ? ' (atualiza a já lançada)' : ''}
          </span>
        </label>
      ) : (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {categoria ? 'Informe o valor (Editar) para lançar a despesa junto.' : 'Este tipo não gera despesa.'}
        </p>
      )}
      <button type="button" className="botao-primario w-full" disabled={!online || salvando || !data} onClick={() => void resolver().catch(() => undefined)}>
        {salvando ? 'Salvando…' : 'Marcar como resolvido'}
      </button>
    </section>
  )
}

export const MULTAS: DefinicaoRegistro<Multa> = {
  modulo: 'documentos',
  colecao: 'multas',
  rota: 'multas',
  singular: 'multa',
  plural: 'Multas',
  descricaoMenu: 'Multas dos carros e prazos de indicação do condutor',
  lancar: { nome: 'Nova multa', descricao: 'Notificação recebida, com prazo de indicação' },
  feminino: true,
  esquema: ESQUEMA_MULTA,
  ajuda: 'As notificações chegam no nome do proprietário. Registre o prazo de indicação do condutor que está na notificação.',
  titulo: (m) => tituloMulta(m),
  linha: (m, ctx) => `${nomeCarro(ctx, m.veiculoId)} · ${formatarDataHoraLocal(m.dataHora)} · ${rotuloDe(DESTINO, m.destino)}`,
  valor: (m) => m.valor,
  selo: (m, ctx) => {
    if (m.indicacao === 'pendente' && m.prazoIndicacao) {
      const dias = diasAte(ctx.hoje, m.prazoIndicacao)
      if (dias < 0) return { texto: 'prazo de indicação passou', tom: 'perigo' }
      if (dias <= 7) return { texto: `indicar em ${dias} dia(s)`, tom: 'perigo' }
      return { texto: 'indicação pendente', tom: 'alerta' }
    }
    if (m.destino === 'a-definir') return { texto: 'destino a definir', tom: 'alerta' }
    return { texto: rotuloDe(INDICACAO, m.indicacao) === 'Feita' ? 'condutor indicado' : rotuloDe(DESTINO, m.destino), tom: 'neutro' }
  },
  doQue: (m, ctx) => `multa ${m.autoInfracao ? `${m.autoInfracao} ` : ''}do ${nomeCarro(ctx, m.veiculoId)} (${formatarDataHoraLocal(m.dataHora)})`,
  ordenar: (a, b) => b.dataHora.localeCompare(a.dataHora),
  inicial: () => ({ indicacao: 'pendente', destino: 'a-definir' }),
  veiculoDe: (m) => m.veiculoId,
  motoristaDe: (m) => m.motoristaId,
  anexos: { titulo: 'Notificação e comprovantes', vazio: 'Anexe a foto da notificação.', perguntarNome: 'Nome (ex.: Notificação, Comprovante)', camera: false },
  aoSalvar: async (m, _anterior, { despesas, usuario }, ctx) => {
    const desejada = despesaDaMulta(m)
    const existente = despesaDaOrigem(despesas.itens, 'multa', m.id)
    const motivo = m.situacao === 'cancelado' ? 'Multa cancelada' : `Multa ${rotuloDe(DESTINO, m.destino).toLowerCase()}`
    const d = sincronizarDespesa(existente, desejada, usuario, motivo)
    if (d) await despesas.salvar([d], `Despesa da multa do ${nomeCarro(ctx, m.veiculoId)} ${d.situacao === 'cancelada' ? 'cancelada' : 'lançada'} por ${usuario}`)
    return m
  },
}
