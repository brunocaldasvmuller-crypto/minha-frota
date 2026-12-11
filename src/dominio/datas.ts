export const FUSO = 'America/Sao_Paulo'

const formatoIso = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** "Hoje" no formato AAAA-MM-DD, pelo horário de São Paulo. */
export function hojeSaoPaulo(agora: Date = new Date()): string {
  return formatoIso.format(agora)
}

/** Data e hora atual em ISO 8601 (UTC), usada em criado_em e atualizado_em. */
export function agoraIso(agora: Date = new Date()): string {
  return agora.toISOString()
}

/** AAAA-MM-DD → DD/MM/AAAA. */
export function formatarData(data: string): string {
  const [ano, mes, dia] = data.slice(0, 10).split('-')
  return `${dia}/${mes}/${ano}`
}

const formatoDataHora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** Data e hora ISO → "11/12/2026, 14:05" no horário de São Paulo. */
export function formatarDataHora(iso: string): string {
  return formatoDataHora.format(new Date(iso))
}
