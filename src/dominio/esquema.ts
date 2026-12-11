/**
 * Formulários descritos por um esquema: a mesma descrição serve para mostrar, ler e validar.
 * Usado pelos módulos complementares (vencimentos, multas, manutenções, motoristas…).
 */
import { centavosParaTexto, lerReais } from './dinheiro'
import { dataValida } from './datas'
import { cpfValido } from './motoristas'

export type TipoCampo =
  | 'texto'
  | 'area'
  | 'dinheiro'
  | 'data'
  | 'datahora'
  | 'inteiro'
  | 'decimal'
  | 'selecao'
  | 'sim-nao'
  | 'carro'
  | 'motorista'
  | 'telefone'
  | 'cpf'

export interface Opcao {
  valor: string
  rotulo: string
}

export interface CampoEsquema {
  chave: string
  rotulo: string
  tipo: TipoCampo
  obrigatorio?: boolean
  opcoes?: readonly (string | Opcao)[]
  dica?: string
  placeholder?: string
  /** só aparece e só é lido quando a condição vale */
  quando?: (f: FormGenerico) => boolean
  min?: number
  max?: number
  maiusculas?: boolean
  /** ocupa meia linha */
  metade?: boolean
  /** valor inicial de um registro novo */
  padrao?: string
}

export type FormGenerico = Record<string, string>
export type ErrosGenericos = Record<string, string>
export type ResultadoEsquema = { ok: true; dados: Record<string, unknown> } | { ok: false; erros: ErrosGenericos }

export function opcoesDe(campo: CampoEsquema): Opcao[] {
  return (campo.opcoes ?? []).map((o) => (typeof o === 'string' ? { valor: o, rotulo: o } : o))
}

export function campoVisivel(campo: CampoEsquema, form: FormGenerico): boolean {
  return !campo.quando || campo.quando(form)
}

export function formVazio(esquema: CampoEsquema[], extra: FormGenerico = {}): FormGenerico {
  const f: FormGenerico = {}
  for (const c of esquema) f[c.chave] = c.padrao ?? (c.tipo === 'sim-nao' ? 'nao' : '')
  return { ...f, ...extra }
}

/** Registro → texto dos campos. */
export function paraForm(esquema: CampoEsquema[], registro: Record<string, unknown>): FormGenerico {
  const f = formVazio(esquema)
  for (const c of esquema) {
    const v = registro[c.chave]
    if (v === undefined || v === null) continue
    if (c.tipo === 'dinheiro') f[c.chave] = centavosParaTexto(v as number)
    else if (c.tipo === 'sim-nao') f[c.chave] = v ? 'sim' : 'nao'
    else if (c.tipo === 'decimal') f[c.chave] = String(v).replace('.', ',')
    else f[c.chave] = String(v)
  }
  return f
}

function lerCampo(c: CampoEsquema, bruto: string): unknown {
  const t = (bruto ?? '').trim()
  if (c.tipo === 'sim-nao') return t === 'sim'
  if (!t) {
    if (c.obrigatorio) throw new Error('Obrigatório.')
    return undefined
  }
  switch (c.tipo) {
    case 'dinheiro': {
      const v = lerReais(t)
      if (v === null) throw new Error('Valor inválido. Ex.: 1.234,56')
      if (v < 0) throw new Error('Não pode ser negativo.')
      return v
    }
    case 'data':
      if (!dataValida(t)) throw new Error('Data inválida.')
      return t
    case 'datahora': {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t) || !dataValida(t.slice(0, 10))) throw new Error('Data e hora inválidas.')
      const [h, m] = t.slice(11).split(':').map(Number) as [number, number]
      if (h > 23 || m > 59) throw new Error('Hora inválida.')
      return t
    }
    case 'inteiro': {
      const s = t.replace(/\./g, '')
      if (!/^-?\d+$/.test(s)) throw new Error('Número inteiro.')
      const n = Number(s)
      if ((c.min !== undefined && n < c.min) || (c.max !== undefined && n > c.max)) {
        throw new Error(c.max !== undefined ? `Entre ${c.min ?? 0} e ${c.max}.` : `No mínimo ${c.min}.`)
      }
      return n
    }
    case 'decimal': {
      const s = t.replace(/\./g, '').replace(',', '.')
      if (!/^-?\d+(\.\d+)?$/.test(s)) throw new Error('Número inválido. Ex.: 2,5')
      const n = Number(s)
      if ((c.min !== undefined && n < c.min) || (c.max !== undefined && n > c.max)) throw new Error(`Entre ${c.min ?? 0} e ${c.max}.`)
      return n
    }
    case 'selecao':
      if (!opcoesDe(c).some((o) => o.valor === t)) throw new Error('Escolha uma opção.')
      return t
    case 'telefone': {
      const d = t.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
      if (d.length < 10 || d.length > 11) throw new Error('Com DDD. Ex.: (11) 91234-5678')
      return d
    }
    case 'cpf': {
      const d = t.replace(/\D/g, '')
      if (!cpfValido(d)) throw new Error('CPF inválido.')
      return d
    }
    default:
      return c.maiusculas ? t.toUpperCase() : t
  }
}

/** Lê e valida os campos visíveis. Campos vazios ficam de fora do resultado. */
export function lerForm(esquema: CampoEsquema[], form: FormGenerico): ResultadoEsquema {
  const dados: Record<string, unknown> = {}
  const erros: ErrosGenericos = {}
  for (const c of esquema) {
    if (!campoVisivel(c, form)) continue
    try {
      const v = lerCampo(c, form[c.chave] ?? '')
      if (v !== undefined) dados[c.chave] = v
    } catch (e) {
      erros[c.chave] = (e as Error).message
    }
  }
  return Object.keys(erros).length ? { ok: false, erros } : { ok: true, dados }
}

/**
 * Junta os dados lidos ao registro anterior: campos do esquema que ficaram vazios saem do registro;
 * campos que não são do esquema (id, anexos, situação…) ficam como estavam.
 */
export function mesclarComEsquema<T extends object>(esquema: CampoEsquema[], anterior: T, dados: Record<string, unknown>): T {
  const r = { ...anterior } as Record<string, unknown>
  for (const c of esquema) delete r[c.chave]
  return { ...r, ...dados } as T
}

/** Telefone guardado (só dígitos) → "(11) 91234-5678" */
export function formatarTelefone(d: string): string {
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return d
}

/** Link do WhatsApp para um telefone brasileiro guardado só com dígitos. */
export function linkWhatsApp(telefone: string, mensagem?: string): string {
  const base = `https://wa.me/55${telefone}`
  return mensagem ? `${base}?text=${encodeURIComponent(mensagem)}` : base
}
