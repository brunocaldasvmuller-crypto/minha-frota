import { Layout, PrecisaConfigurar } from './componentes/Layout'
import { useApp } from './contexto'
import { link, useRota } from './rotas'
import { CarroFicha } from './telas/CarroFicha'
import { CarroForm } from './telas/CarroForm'
import { Carros } from './telas/Carros'
import { Configuracoes } from './telas/Configuracoes'
import { DespesaForm } from './telas/DespesaForm'
import { Despesas } from './telas/Despesas'
import { Inicio } from './telas/Inicio'
import { Lancar } from './telas/Lancar'
import { Mais } from './telas/Mais'
import { RelatorioDetalhe } from './telas/RelatorioDetalhe'
import { RelatorioForm } from './telas/RelatorioForm'
import { Resultado } from './telas/Resultado'
import { RelatoriosAmpliados } from './telas/RelatoriosAmpliados'
import { RelatorioImportar } from './telas/RelatorioImportar'
import { RelatorioLote } from './telas/RelatorioLote'
import { Relatorios } from './telas/Relatorios'
import { DEFINICOES } from './modulos/registro'
import { RotaModulo } from './modulos/Rotas'

export default function App() {
  const { partes, parametros } = useRota()
  const { configurado } = useApp()
  const [primeira = 'inicio', segunda, terceira] = partes

  if (primeira === 'mais' && segunda === 'configuracoes') {
    return <Layout aba="mais" titulo="Configurações" voltar="mais"><Configuracoes /></Layout>
  }
  if (primeira === 'mais' && !segunda) return <Layout aba="mais" titulo="Mais"><Mais /></Layout>
  if (primeira === 'inicio' || !configurado) {
    return (
      <Layout aba={primeira === 'inicio' ? 'inicio' : 'mais'} titulo="Minha Frota">
        {primeira === 'inicio' ? <Inicio /> : <PrecisaConfigurar />}
      </Layout>
    )
  }

  if (primeira === 'mais' && segunda === 'resultado') {
    return <Layout aba="mais" titulo="Resultado por período" voltar="mais"><Resultado tipoInicial={parametros.get('periodo')} /></Layout>
  }

  if (primeira === 'mais' && segunda === 'relatorios') {
    return <Layout aba="mais" titulo="Relatórios" voltar="mais"><RelatoriosAmpliados abaInicial={parametros.get('aba')} /></Layout>
  }

  if (primeira === 'lancar') return <Layout aba="lancar" titulo="Lançar"><Lancar /></Layout>

  if (primeira === 'carros') {
    if (segunda === 'novo') {
      const inicial = Object.fromEntries(
        ['placa', 'marca', 'modelo', 'idGestora'].flatMap((k) => (parametros.get(k) ? [[k, parametros.get(k)!]] : [])),
      )
      const voltarPara = parametros.get('voltar') ?? undefined
      return (
        <Layout aba="carros" titulo="Cadastrar carro" voltar={voltarPara ?? 'carros'}>
          <CarroForm key={parametros.toString()} inicial={inicial} voltarPara={voltarPara} />
        </Layout>
      )
    }
    if (segunda && terceira === 'editar') {
      return <Layout aba="carros" titulo="Editar carro" voltar={`carros/${segunda}`}><CarroForm key={segunda} id={segunda} /></Layout>
    }
    if (segunda) {
      return (
        <Layout
          aba="carros"
          titulo="Carro"
          voltar="carros"
          acao={<a href={link(`carros/${segunda}/editar`)} className="botao-secundario">Editar</a>}
        >
          <CarroFicha id={segunda} />
        </Layout>
      )
    }
    return (
      <Layout aba="carros" titulo="Carros" acao={<a href={link('carros/novo')} className="botao-primario">+ Novo</a>}>
        <Carros />
      </Layout>
    )
  }

  if (primeira === 'relatorios') {
    if (segunda === 'novo') {
      return <Layout aba="lancar" titulo="Conferir relatório" voltar="lancar"><RelatorioForm /></Layout>
    }
    if (segunda === 'lote') {
      return <Layout aba="lancar" titulo="Importar PDFs antigos" voltar="lancar"><RelatorioLote /></Layout>
    }
    if (segunda === 'importar') {
      return <Layout aba="lancar" titulo="Importar relatório PDF" voltar="lancar"><RelatorioImportar /></Layout>
    }
    if (segunda && terceira === 'editar') {
      return (
        <Layout aba="mais" titulo="Editar relatório" voltar={`relatorios/${segunda}`}>
          <RelatorioForm key={segunda} id={segunda} />
        </Layout>
      )
    }
    if (segunda) {
      return <Layout aba="mais" titulo="Relatório" voltar="relatorios"><RelatorioDetalhe id={segunda} /></Layout>
    }
    return (
      <Layout aba="mais" titulo="Relatórios" voltar="mais" acao={<a href={link('relatorios/novo')} className="botao-primario">+ Novo</a>}>
        <Relatorios />
      </Layout>
    )
  }

  if (primeira === 'despesas') {
    const veiculo = parametros.get('veiculo') ?? ''
    const voltar = () => (window.history.length > 1 ? window.history.back() : window.location.replace(link('despesas')))
    if (segunda === 'nova') {
      return (
        <Layout aba="lancar" titulo="Nova despesa" voltar={veiculo ? `carros/${veiculo}` : 'lancar'}>
          <DespesaForm key={`nova-${veiculo}`} veiculoInicial={veiculo} voltarPara={voltar} />
        </Layout>
      )
    }
    if (segunda) {
      return (
        <Layout aba="mais" titulo="Despesa" voltar="despesas">
          <DespesaForm key={segunda} id={segunda} voltarPara={voltar} />
        </Layout>
      )
    }
    return (
      <Layout aba="mais" titulo="Despesas" voltar="mais" acao={<a href={link(veiculo && veiculo !== 'geral' ? `despesas/nova?veiculo=${veiculo}` : 'despesas/nova')} className="botao-primario">+ Nova</a>}>
        <Despesas filtro={veiculo} />
      </Layout>
    )
  }

  const def = DEFINICOES.find((d) => d.rota === primeira)
  if (def) return <RotaModulo key={primeira} def={def} segunda={segunda} terceira={terceira} parametros={parametros} />

  return <Layout aba="inicio" titulo="Minha Frota"><Inicio /></Layout>
}
