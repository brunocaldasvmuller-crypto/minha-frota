import { dataValida } from './datas'
import { lerReais } from './dinheiro'

export type ErrosForm<F> = Partial<Record<keyof F, string>>

export type ResultadoForm<D, F> = { ok: true; dados: D } | { ok: false; erros: ErrosForm<F> }

/** Leitores de campo: devolvem o valor, undefined (vazio) ou lançam a mensagem de erro. */
export class ErroCampo extends Error {}

function opcional(texto: string): string | undefined {
  const t = texto.trim()
  return t ? t : undefined
}

function obrigatorio(texto: string, mensagem = 'Obrigatório.'): string {
  const t = texto.trim()
  if (!t) throw new ErroCampo(mensagem)
  return t
}

function dinheiroOpcional(texto: string, { positivo = false } = {}): number | undefined {
  if (!texto.trim()) return undefined
  const c = lerReais(texto)
  if (c === null) throw new ErroCampo('Valor inválido. Ex.: 1.234,56')
  if (c < 0 || (positivo && c === 0)) throw new ErroCampo(positivo ? 'Deve ser maior que zero.' : 'Não pode ser negativo.')
  return c
}

function dinheiroObrigatorio(texto: string, opcoes: { positivo?: boolean } = {}): number {
  const c = dinheiroOpcional(texto, opcoes)
  if (c === undefined) throw new ErroCampo('Obrigatório.')
  return c
}

function inteiroOpcional(texto: string, min: number, max: number): number | undefined {
  const t = texto.trim().replace(/\./g, '')
  if (!t) return undefined
  if (!/^\d+$/.test(t)) throw new ErroCampo('Número inteiro.')
  const n = Number(t)
  if (n < min || n > max) throw new ErroCampo(`Entre ${min} e ${max}.`)
  return n
}

function dataOpcional(texto: string): string | undefined {
  const t = texto.trim()
  if (!t) return undefined
  if (!dataValida(t)) throw new ErroCampo('Data inválida.')
  return t
}

function dataObrigatoria(texto: string): string {
  const d = dataOpcional(texto)
  if (!d) throw new ErroCampo('Obrigatório.')
  return d
}

/** Executa leitores campo a campo, juntando os erros. */
export function coletor<F>() {
  const erros: ErrosForm<F> = {}
  function campo<T>(nome: keyof F, ler: () => T): T {
    try {
      return ler()
    } catch (e) {
      if (!(e instanceof ErroCampo)) throw e
      erros[nome] = e.message
      return undefined as T
    }
  }
  function erro(nome: keyof F, mensagem: string) {
    erros[nome] ??= mensagem
  }
  return { campo, erro, erros, temErros: () => Object.keys(erros).length > 0 }
}

export const leitores = {
  opcional, obrigatorio, dinheiroOpcional, dinheiroObrigatorio, inteiroOpcional, dataOpcional, dataObrigatoria,
}
