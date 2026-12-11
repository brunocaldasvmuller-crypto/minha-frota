import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Aviso, AvisoErro } from '../componentes/Aviso'
import { CampoData, CampoDinheiro, CampoNumero, CampoSelecao, CampoTexto, Secao } from '../componentes/Campos'
import { useApp } from '../contexto'
import { explicarErro, type Explicacao } from '../dados/erros'
import { ErroGithub } from '../dados/github'
import { useColecao } from '../dados/hooks'
import { avisosDaLeitura, limparPdfPendente, obterPdfPendente } from '../dados/rascunhoPdf'
import { agoraIso, dataComDia, dataValida, formatarData, hojeSaoPaulo } from '../dominio/datas'
import { formatarReais, lerReais } from '../dominio/dinheiro'
import { criarRegistro } from '../dominio/registros'
import {
  conferirRelatorio,
  formItemVazio,
  formManutencaoVazia,
  formParaRelatorio,
  mensagemRelatorio,
  novoFormRelatorio,
  relatorioParaForm,
  type ErrosRelatorio,
  type FormItem,
  type FormManutencao,
  type FormRelatorio,
  type Relatorio,
} from '../dominio/relatorios'
import { separarMarcaModelo } from '../dominio/leituraPdf'
import { nomeVeiculo, type Veiculo } from '../dominio/veiculos'
import { link, substituirPor } from '../rotas'

export const CHAVE_RASCUNHO_RELATORIO = 'frota:rascunho:relatorio-novo'
const CHAVE_RASCUNHO = CHAVE_RASCUNHO_RELATORIO

function lerRascunho(): FormRelatorio | null {
  try {
    const texto = localStorage.getItem(CHAVE_RASCUNHO)
    return texto ? (JSON.parse(texto) as FormRelatorio) : null
  } catch {
    return null
  }
}

/** Soma o que for possível ler (para mostrar os valores calculados). */
function somar(textos: string[]): number {
  return textos.reduce((s, t) => s + (lerReais(t) ?? 0), 0)
}

function subtotalDoItem(item: FormItem): number {
  return item.subtotal.trim() ? (lerReais(item.subtotal) ?? 0) : somar(item.manutencoes.map((m) => m.valor))
}

function valorDaSemanaDoItem(item: FormItem): number {
  return (item.valorConsiderado.trim() ? lerReais(item.valorConsiderado) : lerReais(item.valorSemanal)) ?? 0
}

function liquidoDoItem(item: FormItem): number {
  return item.liquido.trim() ? (lerReais(item.liquido) ?? 0) : valorDaSemanaDoItem(item) - subtotalDoItem(item)
}

export function RelatorioForm({ id }: { id?: string }) {
  const { config, online, repositorio } = useApp()
  const relatorios = useColecao<Relatorio>('relatorios')
  const veiculos = useColecao<Veiculo>('veiculos')
  const atual = id ? relatorios.itens.find((r) => r.id === id) : undefined
  const [form, setForm] = useState<FormRelatorio | null>(() => (id ? null : lerRascunho()))
  const [recuperado, setRecuperado] = useState(() => !id && lerRascunho() !== null)
  const [erros, setErros] = useState<ErrosRelatorio>({})
  const [erroGeral, setErroGeral] = useState<Explicacao | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [pdf, setPdf] = useState(() => (id ? null : obterPdfPendente()))
  const avisosLeitura = pdf ? avisosDaLeitura() : []

  // Preenche o formulário quando os dados chegarem.
  useEffect(() => {
    if (form) return
    if (id && atual) setForm(relatorioParaForm(atual))
    if (!id && !relatorios.carregando && !veiculos.carregando) {
      setForm(novoFormRelatorio(hojeSaoPaulo(), veiculos.itens, relatorios.itens))
    }
  }, [form, id, atual, relatorios.carregando, veiculos.carregando, relatorios.itens, veiculos.itens])

  // Placa do PDF que acabou de ser cadastrada: liga o item ao carro.
  useEffect(() => {
    if (!form?.itens.some((i) => !i.veiculoId && i.placaPdf)) return
    const achar = (placa?: string) => veiculos.itens.find((v) => v.placa === placa)?.id
    if (!form.itens.some((i) => !i.veiculoId && achar(i.placaPdf))) return
    setForm({ ...form, itens: form.itens.map((i) => (!i.veiculoId && achar(i.placaPdf) ? { ...i, veiculoId: achar(i.placaPdf)! } : i)) })
  }, [form, veiculos.itens])

  // Rascunho automático (só para relatório novo): sair da tela não perde o que foi digitado.
  useEffect(() => {
    if (!id && form) localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(form))
  }, [id, form])

  if (!form) {
    const carregando = relatorios.carregando || veiculos.carregando
    return <p className="text-slate-500">{carregando ? 'Carregando…' : 'Relatório não encontrado.'}</p>
  }
  const f = form

  const atualizar = (fn: (f: FormRelatorio) => FormRelatorio) => setForm((anterior) => (anterior ? fn(anterior) : anterior))
  const mudarCampo = (campo: 'dataPagamento' | 'valorRecebidoConta' | 'totalManutencoes' | 'totalLiquido' | 'obs') => (valor: string) =>
    atualizar((x) => ({ ...x, [campo]: valor }))
  const mudarItem = (i: number, patch: Partial<FormItem>) =>
    atualizar((x) => ({ ...x, itens: x.itens.map((item, k) => (k === i ? { ...item, ...patch } : item)) }))
  const mudarManutencao = (i: number, j: number, patch: Partial<FormManutencao>) =>
    atualizar((x) => ({
      ...x,
      itens: x.itens.map((item, k) =>
        k === i ? { ...item, manutencoes: item.manutencoes.map((m, l) => (l === j ? { ...m, ...patch } : m)) } : item,
      ),
    }))

  const carros = [...veiculos.itens].sort(
    (a, b) => Number(b.administracao === 'gestora') - Number(a.administracao === 'gestora') || nomeVeiculo(a).localeCompare(nomeVeiculo(b)),
  )
  const outros = relatorios.itens.filter((r) => r.id !== id)
  const conversao = formParaRelatorio(f, atual)
  const alertas = conversao.ok ? conferirRelatorio(conversao.dados, veiculos.itens, outros, id) : []
  const somaLiquidos = f.itens.reduce((s, item) => s + liquidoDoItem(item), 0)
  const somaSubtotais = f.itens.reduce((s, item) => s + subtotalDoItem(item), 0)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!config.usuario) return
    const resultado = formParaRelatorio(f, atual)
    if (!resultado.ok) {
      setErros(resultado.erros)
      setErroGeral({ titulo: 'Confira os campos destacados.' })
      requestAnimationFrame(() => document.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: 'center' }))
      return
    }
    setErros({})
    setErroGeral(null)
    setSalvando(true)
    try {
      if (pdf && repositorio) {
        const base = `relatorios/${resultado.dados.dataPagamento}`
        const msg = `PDF do relatório ${formatarData(resultado.dados.dataPagamento)} enviado por ${config.usuario}`
        try {
          await repositorio.enviarArquivo(`${base}.pdf`, pdf.bytes, msg)
          resultado.dados.arquivoPdf = `${base}.pdf`
        } catch (e) {
          // Já existe um PDF com esta data (ex.: relatório reenviado pela gestora): guarda com outro nome.
          if (!(e instanceof ErroGithub) || e.tipo !== 'conflito') throw e
          const alternativo = `${base}-${Date.now().toString(36)}.pdf`
          await repositorio.enviarArquivo(alternativo, pdf.bytes, msg)
          resultado.dados.arquivoPdf = alternativo
        }
      }
      const registro: Relatorio = atual
        ? { ...resultado.dados, id: atual.id, criado_em: atual.criado_em, atualizado_em: agoraIso(), registrado_por: config.usuario }
        : criarRegistro(resultado.dados, config.usuario)
      const r = await relatorios.salvar([registro], mensagemRelatorio(registro.dataPagamento, atual ? 'alterado' : 'lançado', config.usuario))
      if (r.conflitos.length) window.alert('Este relatório também foi alterado no outro celular. Ficou a versão mais recente.')
      if (!id) {
        localStorage.removeItem(CHAVE_RASCUNHO)
        limparPdfPendente()
      }
      substituirPor(`relatorios/${registro.id}`)
    } catch (e) {
      setErroGeral(explicarErro(e))
      setSalvando(false)
    }
  }

  function descartarRascunho() {
    if (!window.confirm('Descartar o rascunho e começar de novo?')) return
    localStorage.removeItem(CHAVE_RASCUNHO)
    limparPdfPendente()
    setPdf(null)
    setRecuperado(false)
    setErros({})
    setForm(novoFormRelatorio(hojeSaoPaulo(), veiculos.itens, relatorios.itens))
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {pdf && (
        <Aviso tipo="info">
          <p>
            Lido do PDF <strong>{pdf.nome}</strong>. Confira tudo; o PDF original será guardado junto quando você confirmar.
          </p>
          {avisosLeitura.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {avisosLeitura.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
        </Aviso>
      )}
      {recuperado && !pdf && (
        <Aviso tipo="info">
          <div className="flex items-center justify-between gap-2">
            <span>Rascunho recuperado.</span>
            <button type="button" className="botao-secundario min-h-9 px-3 text-sm" onClick={descartarRascunho}>Descartar</button>
          </div>
        </Aviso>
      )}

      <div className="cartao space-y-1">
        <CampoData
          id="dataPagamento"
          rotulo="Data do pagamento *"
          valor={f.dataPagamento}
          aoMudar={mudarCampo('dataPagamento')}
          erro={erros.dataPagamento}
          dica={dataValida(f.dataPagamento) ? dataComDia(f.dataPagamento) : undefined}
        />
      </div>

      {f.itens.map((item, i) => (
        <BlocoItem
          key={i}
          indice={i}
          item={item}
          carros={carros}
          erros={erros}
          dataPagamento={f.dataPagamento}
          alertas={alertas.filter((a) => a.item === i).map((a) => a.texto)}
          aoMudar={(patch) => mudarItem(i, patch)}
          aoMudarManutencao={(j, patch) => mudarManutencao(i, j, patch)}
          aoRemover={() => atualizar((x) => ({ ...x, itens: x.itens.filter((_, k) => k !== i) }))}
          aoIncluirManutencao={() =>
            mudarItem(i, { manutencoes: [...item.manutencoes, formManutencaoVazia(item.idGestora, f.dataPagamento)] })
          }
          aoRemoverManutencao={(j) => mudarItem(i, { manutencoes: item.manutencoes.filter((_, l) => l !== j) })}
        />
      ))}
      {erros.itens && <p className="text-sm text-red-600">{erros.itens}</p>}
      <button type="button" className="botao-secundario w-full" onClick={() => atualizar((x) => ({ ...x, itens: [...x.itens, formItemVazio()] }))}>
        + Incluir carro
      </button>

      <Secao titulo="Totais do relatório">
        <p className="text-sm text-slate-500 dark:text-slate-400">Copie do PDF para o app conferir. Vazio = o app soma.</p>
        <div className="grid grid-cols-2 gap-3">
          <CampoDinheiro
            id="totalManutencoes"
            rotulo="Total Geral Manutenções"
            valor={f.totalManutencoes}
            aoMudar={mudarCampo('totalManutencoes')}
            erro={erros.totalManutencoes}
            placeholder={formatarReais(somaSubtotais)}
          />
          <CampoDinheiro
            id="totalLiquido"
            rotulo="Total Geral Semanal Líquido"
            valor={f.totalLiquido}
            aoMudar={mudarCampo('totalLiquido')}
            erro={erros.totalLiquido}
            placeholder={formatarReais(somaLiquidos)}
          />
        </div>
        <CampoDinheiro
          id="valorRecebidoConta"
          rotulo="Valor que caiu na conta"
          valor={f.valorRecebidoConta}
          aoMudar={mudarCampo('valorRecebidoConta')}
          erro={erros.valorRecebidoConta}
          placeholder="Opcional"
        />
        <div>
          <label htmlFor="obs" className="rotulo">Observações</label>
          <textarea id="obs" className="campo min-h-20 py-2" value={f.obs} onChange={(e) => mudarCampo('obs')(e.target.value)} />
        </div>
      </Secao>

      {alertas.length > 0 ? (
        <Aviso tipo="alerta">
          <p className="mb-1 font-medium">Conferência ({alertas.length})</p>
          <ul className="list-disc space-y-1 pl-5">
            {alertas.map((a) => (
              <li key={a.texto}>{a.texto}</li>
            ))}
          </ul>
          <p className="mt-2">Os alertas não impedem de salvar.</p>
        </Aviso>
      ) : (
        conversao.ok && <Aviso tipo="ok">Conferência: tudo bate.</Aviso>
      )}

      {erroGeral && <AvisoErro explicacao={erroGeral} />}
      <button type="submit" className="botao-primario w-full" disabled={salvando || !online}>
        {salvando ? 'Salvando…' : atual ? 'Salvar alterações' : 'Confirmar relatório'}
      </button>
    </form>
  )
}

interface PropsItem {
  indice: number
  item: FormItem
  carros: Veiculo[]
  erros: ErrosRelatorio
  dataPagamento: string
  alertas: string[]
  aoMudar: (patch: Partial<FormItem>) => void
  aoMudarManutencao: (j: number, patch: Partial<FormManutencao>) => void
  aoRemover: () => void
  aoIncluirManutencao: () => void
  aoRemoverManutencao: (j: number) => void
}

function BlocoItem(p: PropsItem) {
  const { indice: i, item, erros } = p
  const c = `itens.${i}`
  const carro = p.carros.find((v) => v.id === item.veiculoId)
  const subtotal = subtotalDoItem(item)
  const liquido = liquidoDoItem(item)

  function escolherCarro(valor: string) {
    if (valor === '__novo') {
      window.location.hash = link('carros/novo')
      return
    }
    const v = p.carros.find((x) => x.id === valor)
    p.aoMudar({ veiculoId: valor, idGestora: item.idGestora || v?.idGestora || '' })
  }

  return (
    <section className={`cartao space-y-3 ${p.alertas.length ? 'ring-2 ring-amber-400' : ''}`}>
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <CampoSelecao
            id={`${c}.veiculoId`}
            rotulo={`Carro ${i + 1}`}
            valor={item.veiculoId}
            aoMudar={escolherCarro}
            erro={erros[`${c}.veiculoId`]}
            opcoes={[
              { valor: '', rotulo: 'Escolha…' },
              ...p.carros.map((v) => ({ valor: v.id, rotulo: `${v.placa} · ${nomeVeiculo(v)}` })),
              { valor: '__novo', rotulo: '+ Cadastrar carro novo…' },
            ]}
          />
        </div>
        <button type="button" className="botao-perigo mt-6 px-3" onClick={p.aoRemover} aria-label={`Tirar carro ${i + 1}`}>✕</button>
      </div>
      {!item.veiculoId && item.placaPdf && (
        <Aviso tipo="alerta">
          <p>
            No PDF: <strong>{item.placaPdf}</strong> {item.descricaoPdf}. Esta placa não está cadastrada.
          </p>
          <a
            className="botao-primario mt-2 w-full"
            href={link(
              `carros/novo?${new URLSearchParams({
                placa: item.placaPdf,
                ...separarMarcaModelo(item.descricaoPdf ?? ''),
                idGestora: item.idGestora,
                voltar: 'relatorios/novo',
              }).toString()}`,
            )}
          >
            Cadastrar este carro
          </a>
        </Aviso>
      )}
      {carro && carro.administracao !== 'gestora' && (
        <p className="text-sm text-amber-700 dark:text-amber-300">Este carro está marcado como aluguel direto.</p>
      )}

      <div className="grid grid-cols-3 gap-3">
        <CampoTexto id={`${c}.idGestora`} rotulo="ID gestora" valor={item.idGestora} aoMudar={(v) => p.aoMudar({ idGestora: v })} inputMode="numeric" />
        <CampoNumero id={`${c}.diarias`} rotulo="Diárias" valor={item.diarias} aoMudar={(v) => p.aoMudar({ diarias: v })} erro={erros[`${c}.diarias`]} />
        <CampoDinheiro id={`${c}.valorSemanal`} rotulo="Semanal" valor={item.valorSemanal} aoMudar={(v) => p.aoMudar({ valorSemanal: v })} erro={erros[`${c}.valorSemanal`]} />
      </div>
      <Detalhes resumo={`Status: ${item.statusVeiculo || '—'} · ${item.statusLocacao || '—'}`}>
        <div className="grid grid-cols-2 gap-3">
          <CampoTexto id={`${c}.statusVeiculo`} rotulo="Status do veículo" valor={item.statusVeiculo} aoMudar={(v) => p.aoMudar({ statusVeiculo: v })} />
          <CampoTexto id={`${c}.statusLocacao`} rotulo="Status da locação" valor={item.statusLocacao} aoMudar={(v) => p.aoMudar({ statusLocacao: v })} />
        </div>
      </Detalhes>

      <div className="space-y-2">
        <p className="rotulo mb-0">Manutenções descontadas</p>
        {item.manutencoes.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">Nenhuma manutenção.</p>}
        {item.manutencoes.map((m, j) => {
          const cm = `${c}.manutencoes.${j}`
          return (
            <div key={j} className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
              <div className="grid grid-cols-[1fr_7rem] gap-2">
                <CampoTexto id={`${cm}.descricao`} rotulo="Descrição" valor={m.descricao} aoMudar={(v) => p.aoMudarManutencao(j, { descricao: v })} erro={erros[`${cm}.descricao`]} placeholder="Troca da bateria" />
                <CampoDinheiro id={`${cm}.valor`} rotulo="Valor" valor={m.valor} aoMudar={(v) => p.aoMudarManutencao(j, { valor: v })} erro={erros[`${cm}.valor`]} />
              </div>
              <Detalhes resumo="Mais dados (ID, nº, datas, obs.)" aberto={Boolean(erros[`${cm}.vencimento`] || erros[`${cm}.pagamento`])}>
                <div className="grid grid-cols-2 gap-2">
                  <CampoTexto id={`${cm}.idGestora`} rotulo="ID" valor={m.idGestora} aoMudar={(v) => p.aoMudarManutencao(j, { idGestora: v })} inputMode="numeric" />
                  <CampoTexto id={`${cm}.numero`} rotulo="Nº" valor={m.numero} aoMudar={(v) => p.aoMudarManutencao(j, { numero: v })} inputMode="numeric" />
                  <CampoData id={`${cm}.vencimento`} rotulo="Vencimento" valor={m.vencimento} aoMudar={(v) => p.aoMudarManutencao(j, { vencimento: v })} erro={erros[`${cm}.vencimento`]} />
                  <CampoData id={`${cm}.pagamento`} rotulo="Pagamento" valor={m.pagamento} aoMudar={(v) => p.aoMudarManutencao(j, { pagamento: v })} erro={erros[`${cm}.pagamento`]} />
                </div>
                <CampoTexto id={`${cm}.obs`} rotulo="Obs." valor={m.obs} aoMudar={(v) => p.aoMudarManutencao(j, { obs: v })} />
              </Detalhes>
              <button type="button" className="text-sm text-red-600 underline dark:text-red-400" onClick={() => p.aoRemoverManutencao(j)}>
                Tirar esta manutenção
              </button>
            </div>
          )
        })}
        <button type="button" className="botao-secundario w-full" onClick={p.aoIncluirManutencao}>+ Manutenção</button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <CampoDinheiro id={`${c}.valorConsiderado`} rotulo="Considerado" valor={item.valorConsiderado} aoMudar={(v) => p.aoMudar({ valorConsiderado: v })} erro={erros[`${c}.valorConsiderado`]} placeholder={item.valorSemanal || '0,00'} />
        <CampoDinheiro id={`${c}.subtotal`} rotulo="Subtotal" valor={item.subtotal} aoMudar={(v) => p.aoMudar({ subtotal: v })} erro={erros[`${c}.subtotal`]} placeholder={formatarReais(subtotal)} />
        <CampoDinheiro id={`${c}.liquido`} rotulo="Líquido" valor={item.liquido} aoMudar={(v) => p.aoMudar({ liquido: v })} erro={erros[`${c}.liquido`]} placeholder={formatarReais(liquido)} />
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Do PDF: "Considerado" é o VL Semanal da seção do carro (quando a gestora usou outro valor na semana). Vazio = calculado.
      </p>
      <p className="text-right text-lg font-semibold">Líquido: {formatarReais(liquido)}</p>
      {p.alertas.map((a) => (
        <p key={a} className="text-sm text-amber-800 dark:text-amber-300">⚠ {a}</p>
      ))}
    </section>
  )
}

function Detalhes({ resumo, aberto, children }: { resumo: string; aberto?: boolean; children: ReactNode }) {
  return (
    <details open={aberto} className="group">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm text-slate-600 dark:text-slate-400">
        <span className="mr-1 transition group-open:rotate-90">›</span> {resumo}
      </summary>
      <div className="space-y-2 pt-1">{children}</div>
    </details>
  )
}
