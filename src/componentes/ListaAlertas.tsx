import type { AlertaApp, NivelAlerta } from '../dominio/alertas'
import { link } from '../rotas'

const COR: Record<NivelAlerta, string> = {
  vencido: 'border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100',
  urgente: 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100',
  atencao: 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100',
  aviso: 'border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100',
}

export function ListaAlertas({ alertas, max = 6 }: { alertas: AlertaApp[]; max?: number }) {
  if (!alertas.length) return null
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Alertas</h2>
      <ul className="space-y-2">
        {alertas.slice(0, max).map((a) => (
          <li key={a.rota + a.texto}>
            <a href={link(a.rota)} className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm ${COR[a.nivel]}`}>
              <span>{a.texto}</span>
              <span aria-hidden="true">›</span>
            </a>
          </li>
        ))}
      </ul>
      {alertas.length > max && <p className="text-sm text-slate-500 dark:text-slate-400">E mais {alertas.length - max} alerta(s).</p>}
    </section>
  )
}
