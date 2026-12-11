import { Layout } from './componentes/Layout'
import { useRota } from './rotas'
import { Carros } from './telas/Carros'
import { Configuracoes } from './telas/Configuracoes'
import { Inicio } from './telas/Inicio'
import { Lancar } from './telas/Lancar'
import { Mais } from './telas/Mais'
import { TesteGravacao } from './telas/TesteGravacao'

export default function App() {
  const rota = useRota()
  switch (rota) {
    case 'lancar':
      return <Layout rota={rota} titulo="Lançar"><Lancar /></Layout>
    case 'carros':
      return <Layout rota={rota} titulo="Carros"><Carros /></Layout>
    case 'mais':
      return <Layout rota={rota} titulo="Mais"><Mais /></Layout>
    case 'mais/configuracoes':
      return <Layout rota={rota} titulo="Configurações" voltar="mais"><Configuracoes /></Layout>
    case 'mais/teste':
      return <Layout rota={rota} titulo="Teste de gravação" voltar="mais"><TesteGravacao /></Layout>
    default:
      return <Layout rota={rota} titulo="Minha Frota"><Inicio /></Layout>
  }
}
