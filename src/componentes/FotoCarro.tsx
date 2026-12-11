import { useArquivo } from '../dados/hooks'

/** Foto do carro guardada no repositório de dados, ou um desenho no lugar. */
export function FotoCarro({ caminho, className = '' }: { caminho?: string; className?: string }) {
  const { url } = useArquivo(caminho)
  if (url) return <img src={url} alt="" className={`object-cover ${className}`} />
  return (
    <div className={`flex items-center justify-center bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-500 ${className}`}>
      <svg viewBox="0 0 24 24" className="size-1/2 max-h-16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 16l1.5-5A2 2 0 018.4 9.6h7.2a2 2 0 011.9 1.4L19 16M4 16h16v3H4zM7 19v1M17 19v1" />
      </svg>
    </div>
  )
}
