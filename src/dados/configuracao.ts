import type { Usuario } from '../dominio/tipos'
import { USUARIOS } from '../dominio/tipos'

/** Configuração deste aparelho. Fica só no localStorage do celular, nunca no repositório. */
export interface ConfigAparelho {
  usuario: Usuario | null
  /** "usuario/frota-dados" */
  repositorio: string
  token: string
}

const CHAVE = 'frota:config'

export const CONFIG_VAZIA: ConfigAparelho = { usuario: null, repositorio: '', token: '' }

export function carregarConfig(): ConfigAparelho {
  try {
    const texto = localStorage.getItem(CHAVE)
    if (!texto) return CONFIG_VAZIA
    const dados = JSON.parse(texto) as Partial<ConfigAparelho>
    return {
      usuario: USUARIOS.find((u) => u === dados.usuario) ?? null,
      repositorio: dados.repositorio ?? '',
      token: dados.token ?? '',
    }
  } catch {
    return CONFIG_VAZIA
  }
}

export function guardarConfig(config: ConfigAparelho): void {
  localStorage.setItem(CHAVE, JSON.stringify(config))
}

/** Aceita "usuario/repo" ou o endereço completo do GitHub. Devolve null se não reconhecer. */
export function normalizarRepositorio(texto: string): string | null {
  const limpo = texto
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '')
  return /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(limpo) ? limpo : null
}

export function configCompleta(config: ConfigAparelho): boolean {
  return Boolean(config.usuario && config.token && normalizarRepositorio(config.repositorio))
}
