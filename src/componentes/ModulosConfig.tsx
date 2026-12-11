import { useState } from 'react'
import { useApp } from '../contexto'
import { useConfigFrota } from '../dados/configFrota'
import { explicarErro, type Explicacao } from '../dados/erros'
import { MODULOS, type Modulo } from '../dominio/modulos'
import { AvisoErro } from './Aviso'

/** Liga e desliga os módulos complementares. Vale para os dois celulares (fica em dados/config.json). */
export function ModulosConfig() {
  const { online, config: aparelho } = useApp()
  const { modulos, salvar, config } = useConfigFrota()
  const [salvando, setSalvando] = useState<Modulo | null>(null)
  const [erro, setErro] = useState<Explicacao | null>(null)

  async function alternar(m: Modulo) {
    setSalvando(m)
    setErro(null)
    const novo = !modulos[m]
    const nome = MODULOS.find((x) => x.chave === m)!.nome
    try {
      await salvar({ modulos: { ...config?.modulos, ...modulos, [m]: novo } }, `Módulo "${nome}" ${novo ? 'ligado' : 'desligado'} por ${aparelho.usuario}`)
    } catch (e) {
      setErro(explicarErro(e))
    } finally {
      setSalvando(null)
    }
  }

  return (
    <section className="cartao space-y-3">
      <h2 className="font-semibold">Módulos</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Desligar só esconde do menu; nada é apagado. Vale para os dois celulares.
      </p>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {MODULOS.map((m) => (
          <li key={m.chave}>
            <label className="flex min-h-14 items-center justify-between gap-3 py-2">
              <span>
                <span className="block font-medium">{m.nome}</span>
                <span className="block text-sm text-slate-500 dark:text-slate-400">{m.descricao}</span>
              </span>
              <input
                type="checkbox"
                role="switch"
                className="size-6 shrink-0 accent-blue-700"
                checked={modulos[m.chave]}
                disabled={!online || salvando !== null}
                onChange={() => void alternar(m.chave)}
              />
            </label>
          </li>
        ))}
      </ul>
      {erro && <AvisoErro explicacao={erro} />}
    </section>
  )
}
