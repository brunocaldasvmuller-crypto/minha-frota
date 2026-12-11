/** Alertas dos módulos, mostrados no Início. */
export type NivelAlerta = 'vencido' | 'urgente' | 'atencao' | 'aviso'

export interface AlertaApp {
  nivel: NivelAlerta
  texto: string
  /** rota do app, ex.: "vencimentos/123" */
  rota: string
  /** data de referência (para ordenar) */
  data: string
}

const PESO: Record<NivelAlerta, number> = { vencido: 0, urgente: 1, atencao: 2, aviso: 3 }

export function ordenarAlertas(alertas: AlertaApp[]): AlertaApp[] {
  return [...alertas].sort((a, b) => PESO[a.nivel] - PESO[b.nivel] || a.data.localeCompare(b.data))
}

/** Nível pelo número de dias que faltam (alertas em 30, 15 e 7 dias). */
export function nivelPorDias(dias: number): NivelAlerta | null {
  if (dias < 0) return 'vencido'
  if (dias <= 7) return 'urgente'
  if (dias <= 15) return 'atencao'
  if (dias <= 30) return 'aviso'
  return null
}

export function textoDias(dias: number): string {
  if (dias < -1) return `venceu há ${-dias} dias`
  if (dias === -1) return 'venceu ontem'
  if (dias === 0) return 'vence hoje'
  if (dias === 1) return 'vence amanhã'
  return `vence em ${dias} dias`
}
