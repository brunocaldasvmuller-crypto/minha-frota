import { useApp } from '../contexto'
import { link } from '../rotas'

export function Inicio() {
  const { configurado, config } = useApp()

  if (!configurado) {
    return (
      <div className="cartao space-y-3">
        <h2 className="text-lg font-semibold">Vamos configurar este aparelho</h2>
        <p className="text-slate-600 dark:text-slate-400">
          Informe quem usa este celular, o repositório de dados e o token de acesso.
        </p>
        <a href={link('mais/configuracoes')} className="botao-primario w-full">
          Abrir Configurações
        </a>
      </div>
    )
  }

  return (
    <>
      <div className="cartao">
        <p className="text-slate-600 dark:text-slate-400">Olá,</p>
        <p className="text-2xl font-semibold">{config.usuario}</p>
      </div>
      <div className="cartao space-y-2">
        <h2 className="font-semibold">Fundação pronta</h2>
        <p className="text-slate-600 dark:text-slate-400">
          Os resumos dos carros aparecem aqui a partir das próximas entregas. Por enquanto, use o teste de gravação.
        </p>
        <a href={link('mais/teste')} className="botao-secundario w-full">
          Abrir teste de gravação
        </a>
      </div>
    </>
  )
}
