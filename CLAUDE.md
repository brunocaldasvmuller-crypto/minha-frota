# Minha Frota — instruções do projeto para o Claude Code

## Finalidade principal

Aplicativo pessoal para **dois usuários** (eu e meu pai) acompanharmos os carros que temos numa gestora de frotas. A gestora aluga os carros a motoristas de aplicativo e toda semana nos manda um **relatório de proprietário** em PDF com o valor semanal de cada carro, as manutenções descontadas e o valor líquido do repasse.

O núcleo do app, que vem antes de tudo:

1. Lançar o relatório de cada semana (sexta ou sábado), de preferência importando o PDF.
2. Lançar nossas próprias despesas que não passam pela gestora (IPVA, seguro, licenciamento, parcela de financiamento etc.).
3. Mostrar, no celular, quanto cada carro rendeu de verdade e em quanto tempo ele se paga.

Depois do núcleo vêm os **módulos complementares** (motoristas, contratos e cobranças diretas, manutenção preventiva, multas, documentos e vencimentos, vistorias, ocorrências, relatórios ampliados). Eles existem para quando quisermos controlar mais coisas ou alugar algum carro direto, sem a gestora. Se algum for demais, eu peço para tirar.

Não é produto para vender. Ninguém além de nós dois usa.

## Como trabalhar comigo

- Fale em português do Brasil. Código e nomes também em português, sem acento.
- Trabalhe em entregas pequenas (seção "Plano de entregas"). Ao fim de cada uma: testes passando, instruções de como eu confiro no celular e **pare para eu validar**.
- Antes de cada entrega, diga em poucas linhas o que vai fazer e o que depende de mim. Não tome decisão de negócio sozinho.
- Prefira o mais simples que funcione. Sem servidor, sem banco pago, sem biblioteca pesada sem motivo.
- Não faça commit nem push sem eu pedir. Nunca coloque token, senha ou dado pessoal no repositório do app.
- Quando eu precisar criar algo no GitHub (repositório, token, Pages), me dê o passo a passo; não tente fazer por mim.
- Se a documentação do GitHub tiver mudado em relação ao que está aqui, siga a documentação e me avise.
- **Nunca invente legislação, prazos legais ou percentuais permitidos.** Onde depender disso (juros, multa, prazo de indicação de condutor, modelo de contrato), deixe configurável e marque `[CONFIRMAR COM ADVOGADO]`.

## Arquitetura (custo zero)

- **Repositório do app** (público, porque o GitHub Pages gratuito só publica repositório público): só código. Nenhum dado, nenhum segredo, nenhum relatório real.
- **Repositório de dados** (privado, ex.: `frota-dados`): arquivos JSON em `dados/`, PDFs originais em `relatorios/`, fotos e anexos em `arquivos/`. Cada gravação é um commit: histórico e cópia de tudo de graça.
- O app é um site estático (PWA) publicado no GitHub Pages, instalável na tela inicial do celular.
- O app lê e grava o repositório de dados pela **API REST do GitHub (Contents API)** com um **token de acesso pessoal fine-grained**, limitado a esse único repositório, com permissão só de leitura e escrita de conteúdo.
- O token é colado uma vez em cada celular, fica guardado só no aparelho e nunca vai para o repositório. "Configurações" tem "Remover token deste aparelho".
- Cada aparelho guarda o nome de quem usa ("Bruno" ou "Marcio"); todo registro grava `registrado_por`.
- Fotos são reduzidas no próprio celular antes de enviar (JPEG, lado maior até 1600 px) para o repositório não crescer à toa.

Tecnologia: Vite + React + TypeScript estrito, Tailwind CSS, `vite-plugin-pwa`, `pdfjs-dist` para ler o PDF no navegador, um gerador de PDF no navegador para o contrato (módulo complementar), Vitest para testes, GitHub Actions para publicar no Pages. Use versões estáveis atuais.

### Organização dos dados

Um arquivo por coleção, para gravações pequenas e menos conflito:

```
dados/config.json  veiculos.json  relatorios.json  despesas.json
dados/motoristas.json  contratos.json  cobrancas.json  pagamentos.json  caucoes.json
dados/manutencoes.json  planos.json  leituras-km.json  multas.json  vencimentos.json
dados/vistorias.json  ocorrencias.json
relatorios/AAAA-MM-DD.pdf
arquivos/<colecao>/<id>/<nome>.jpg|pdf
```

### Gravação sem conflito

Nós dois podemos salvar ao mesmo tempo. Para não perder dado:

1. O app baixa cada arquivo e guarda o `sha`.
2. Ao salvar, envia o arquivo com esse `sha`.
3. Se o GitHub recusar por `sha` desatualizado, o app baixa a versão nova, **mescla por `id`** (registros novos dos dois lados entram; na edição do mesmo registro vale a mais recente por `atualizado_em`, e o app avisa) e tenta de novo.
4. Mensagem de commit legível: `Relatório 02/10/2026 lançado por Marcio`.
5. Sem internet, o app mostra os dados da última leitura e não deixa salvar (avisa claramente).

### Convenções

- Dinheiro em **centavos**, inteiro. Arredondar só na exibição e nos rateios.
- Datas `AAAA-MM-DD`; data e hora só onde importa (multa). "Hoje" é a data local de `America/Sao_Paulo`.
- Todo registro tem `id`, `criado_em`, `atualizado_em`, `registrado_por`.
- Registros de dinheiro não são apagados: são cancelados com motivo.
- Regras de cálculo moram em `src/dominio/`, como funções puras com testes. Telas só chamam essas funções.

---

# NÚCLEO

## Dados do núcleo

```ts
type Veiculo = {
  id: string; idGestora?: string; placa: string; marca: string; modelo: string; apelido?: string
  anoFab?: number; anoMod?: number; cor?: string; renavam?: string; chassi?: string
  dataAquisicao: string; valorAquisicao: number; custosIniciais: number; kmInicial?: number
  financiamento?: { entrada: number; parcelas: number; valorParcela: number; primeiraParcela: string }
  valorMercado?: number; valorMercadoData?: string; residualEstimado?: number; vidaUtilMeses?: number
  administracao: 'gestora' | 'direto'          // quem aluga o carro hoje
  situacao: 'ativo' | 'inativo' | 'vendido'; dataVenda?: string; valorVenda?: number
  foto?: string; anexos?: { nome: string; caminho: string; data: string }[]; obs?: string
}
type Relatorio = {            // um por semana
  id: string; dataPagamento: string; arquivoPdf?: string
  valorRecebidoConta?: number  // o que caiu no banco, para conferir com o total
  itens: ItemRelatorio[]; totalManutencoes: number; totalLiquido: number; obs?: string
}
type ItemRelatorio = {
  veiculoId: string; idGestora: string; diarias: number; valorSemanal: number
  statusVeiculo: string; statusLocacao: string
  manutencoes: { idGestora: string; numero: string; vencimento: string; pagamento: string; descricao: string; valor: number; obs?: string }[]
  subtotalManutencoes: number; liquido: number
}
type Despesa = {              // despesas que NÃO vêm no relatório
  id: string; veiculoId?: string   // vazio = geral, rateada entre os carros
  data: string; dataPagamento?: string; valor: number
  categoria: 'IPVA' | 'Licenciamento' | 'Seguro' | 'Parcela do financiamento' | 'Rastreador' | 'Documentação' | 'Taxa da gestora' | 'Manutenção fora do relatório' | 'Multa' | 'Outros'
  mesesRateio: number; descricao?: string; origem?: 'manual' | 'manutencao' | 'multa' | 'vencimento'; origemId?: string
  situacao: 'ok' | 'cancelada'
}
```

## Importação do relatório em PDF

O relatório vem do sistema da gestora sempre no mesmo formato. Texto extraído de um relatório real (dados do proprietário e placas trocados):

```
Relatório de Proprietário, Veículos e Manutenções — Pagamento: sexta 02/10/2026
ID Nome Proprietário CPF Telefone
113 NOME DO PROPRIETARIO 00000000000 900000000
ID Nº Diárias Valor Semanal Veículos Status Veículo Status Locação
314 1 7 R$ 650,00 FIAT ARGO AAA1A11 Disponível Locado
239 2 7 R$ 600,00 FIAT ARGO DRIVE BBB2B22 Disponível Locado
237 3 7 R$ 650,00 GM ONIX PLUS CCC3C33 Disponível Locado
Manutenções do veículo: FIAT ARGO - Placa: AAA1A11 VL Semanal: R$ 650,00 | (7 dias)
ID Nº Vencimento Pagamento Descrição Valor R$ Obs.
Nenhuma manutenção registrada para este veículo
Subtotal: R$ 0,00 Semanal Líquido: R$ 650,00
Manutenções do veículo: FIAT ARGO DRIVE - Placa: BBB2B22 VL Semanal: R$ 600,00 | (7 dias)
ID Nº Vencimento Pagamento Descrição Valor R$ Obs.
Nenhuma manutenção registrada para este veículo
Subtotal: R$ 0,00 Semanal Líquido: R$ 600,00
Manutenções do veículo: GM ONIX PLUS - Placa: CCC3C33 VL Semanal: R$ 650,00 | (7 dias)
ID Nº Vencimento Pagamento Descrição Valor R$ Obs.
237 1 28/09/2026 02/10/2026 TROCA DA BATERIA R$ 240,00
Subtotal: R$ 240,00 Semanal Líquido: R$ 410,00
Total Geral Manutenções: R$ 240,00
Total Geral Semanal Líquido: R$ 1.660,00
```

Fluxo:

1. Botão "Importar relatório": escolho o PDF no celular (pode vir do WhatsApp ou do e-mail).
2. O app extrai o texto com `pdfjs-dist`, interpreta e mostra uma **tela de conferência** com tudo preenchido e editável. Nada é gravado sem eu tocar em "Confirmar".
3. A placa liga o item ao veículo cadastrado; o ID da gestora (314, 239, 237) é guardado também. Placa desconhecida → o app oferece cadastrar o carro ali mesmo.
4. Ao confirmar, grava o relatório e o PDF em `relatorios/AAAA-MM-DD.pdf`.
5. **Não guarde o CPF nem o telefone do proprietário** que vêm no cabeçalho; ignore essas linhas.
6. "Lançar manualmente" usa o mesmo formulário da conferência, para quando não houver PDF.

Conferências automáticas, mostradas como alerta (não bloqueiam):

- Para cada carro: `líquido = valor semanal − subtotal de manutenções`. Se diárias < 7, mostre os dois números e deixe eu decidir; não presuma que a gestora faz proporcional.
- Soma dos subtotais = "Total Geral Manutenções"; soma dos líquidos = "Total Geral Semanal Líquido".
- Já existe relatório com a mesma data de pagamento → aviso de duplicidade.
- Carro ativo com `administracao = gestora` que não aparece no relatório → aviso.
- Quando eu informar o valor que caiu na conta, comparar com o total líquido.

Testes do parser com o texto acima: 3 itens; Onix com 1 manutenção de R$ 240,00 e líquido de R$ 410,00; total líquido de R$ 1.660,00. Para afinar o parser com o PDF real, eu coloco relatórios verdadeiros em `fixtures-privadas/`, que **deve estar no `.gitignore`**. A ordem do texto extraído pelo pdf.js pode ser diferente da acima; o parser deve procurar padrões, não posição de linha.

## Indicadores por carro (período: semana, mês, ano, desde a compra)

- **Receita** = líquido dos relatórios da gestora no período + (módulo de contratos diretos) receita por competência das cobranças do carro.
- **Bruto da gestora** = soma de valor semanal × (diárias ÷ 7). **Manutenções da gestora** = soma dos subtotais.
- **Despesas próprias** = despesas do carro espalhadas por dia ao longo de `mesesRateio` a partir da data, somando os dias do período, mais o rateio das despesas gerais pelos dias de cada carro na frota. Parcela do financiamento **não** entra (é caixa, não custo); só os juros entram no retorno.
- **Resultado** = receita − despesas próprias.
- **Ocupação** = dias com carro alugado ÷ dias do carro na frota (na gestora, dias alugados = diárias do relatório).
- **Depreciação** (se houver vida útil) = (valor de aquisição − residual) ÷ dias da vida útil × dias na frota. **Lucro** = resultado − depreciação.
- **Retorno desde a compra** = (resultado acumulado − juros pagos + valor de mercado − investimento) ÷ investimento, em que investimento = valor de aquisição + custos iniciais e juros pagos = (parcelas × valor da parcela − valor financiado) × parcelas vencidas ÷ total de parcelas.
- **Payback**: semanas até o caixa acumulado do carro (− entrada ou valor à vista − custos iniciais − parcelas pagas − despesas pagas + receitas recebidas) ficar ≥ 0; se ainda não ficou, estimar pelo resultado médio das últimas 8 semanas.

Teste: Onix com valor semanal de R$ 650,00, manutenção de R$ 240,00 e 7 diárias → bruto R$ 650,00, líquido R$ 410,00, ocupação de 100% naquela semana.

---

# MÓDULOS COMPLEMENTARES

Cada módulo entra depois do núcleo, um por entrega, e pode ser desligado em "Configurações" (o menu esconde o que estiver desligado).

## Motoristas

Cadastro de quem dirige cada carro: nome, telefone, CNH (número, categoria, validade, EAR), início, situação, observações, documentos anexados. Na gestora, serve para saber quem estava com o carro (informado por ela); no aluguel direto, é o locatário. Ficha com histórico de carros, pagamentos (se direto), multas e ocorrências. Botão de WhatsApp (`https://wa.me/55DDDNUMERO`). Exportar os dados de um motorista em JSON (pedido do titular, LGPD). CPF só se for aluguel direto, validado.

## Contratos e cobranças diretas (para carros com `administracao = direto`)

- **Contrato**: motorista, carro, valor por ciclo, periodicidade (semanal, quinzenal, mensal), dia de vencimento (0–6 com 0 = domingo; ou 1–31 no mensal), cobrança no início ou no fim do ciclo, início, fim previsto, caução, franquia de km por semana, valor do km excedente, forma de pagamento, condições. Situações: rascunho, ativo, encerrado. O vínculo com o carro é uma lista de períodos `{veiculoId, inicio, fim}`, para permitir troca de carro no meio da semana; o app impede o mesmo carro em dois contratos no mesmo período.
- **Ciclos**: âncora = primeiro dia ≥ início com o dia de vencimento (semanal e quinzenal) ou o dia do mês ajustado ao fim do mês (mensal). Se a âncora é depois do início, há ciclo parcial do início até a véspera da âncora. Valor = `round(valor × dias ÷ dias do ciclo)`. Último ciclo cortado no fim previsto. Vencimento = primeiro dia do ciclo ou o dia seguinte ao último. Id da cobrança = contrato + data de início (não duplica). Gerar até 8 ciclos à frente e ter "Gerar próximas cobranças".
  - Teste: início na quarta 09/12/2026, semanal, vencimento segunda, R$ 650 → 09/12 a 13/12 (5 de 7 dias) = **R$ 464,29**; depois 14–20/12 e 21–27/12.
  - Teste: mensal, início 25/01/2026, dia 10, fim 20/04/2026 → 25/01–09/02 (16 de 31), 10/02–09/03 (28 de 28), 10/03–09/04 (31 de 31), 10/04–20/04 (11 de 30).
- **Cobrança separada de pagamento.** O pagamento é aplicado nas cobranças em aberto do motorista, da mais antiga para a mais nova, com prioridade para a cobrança de onde parti; a sobra vira crédito ("Aplicar crédito"). Prévia da aplicação antes de confirmar.
  - Teste: cobranças de R$ 650 vencidas em 01/12 e 08/12 + pagamento de R$ 1.000 → a primeira quitada e a segunda com R$ 300 em aberto.
- Situação: paga, a vencer, parcial, vencida (depois da tolerância), cancelada, perdida (inadimplência baixada, sai da receita). Encargos estimados = saldo × multa% + saldo × juros% ao dia × dias de atraso, só exibidos; percentuais configuráveis `[CONFIRMAR COM ADVOGADO]`.
- Ações: ativar (exige vistoria de entrega ou marcação "já em andamento"), trocar carro, reajustar (recalcula cobranças futuras sem pagamento), renovar, encerrar (cancela ciclos seguintes, deixa o último proporcional) e **acerto final** (saldo, caução, km excedente sugerido, avarias; usar caução para quitar; devolver caução).
- PDF do contrato gerado no celular a partir de um modelo com variáveis `{{...}}`, marcado como exemplo `[CONFIRMAR COM ADVOGADO]`.
- Lembrete de cobrança pelo WhatsApp com a mensagem pronta.
- **Sem bloqueio remoto de veículo.**

## Manutenção própria e planos preventivos

- Ordem de serviço feita por nós (fora da gestora): carro, tipo (Troca de óleo, Pneus, Freios, Suspensão, Bateria, Revisão, Corretiva, Sinistro, Outro), entrada, saída, km, oficina, valor, quem paga, anexos. Ao fechar com valor, vira despesa "Manutenção fora do relatório".
- As manutenções que vêm no relatório da gestora aparecem no mesmo histórico do carro, identificadas como "gestora".
- Planos preventivos por km e por data ("óleo a cada 10.000 km ou 180 dias"), com alerta aos 90%. Manutenção do mesmo tipo, da gestora ou própria, atualiza a última execução.
- Leituras de km manuais; km atual estimado pela média diária.

## Multas

As notificações chegam no nome do proprietário. Cadastro: carro, data e hora, auto de infração, órgão, local, infração, valor, pontos, prazo de indicação do condutor (o que está na notificação), motorista responsável, situação da indicação (pendente, feita, não se aplica), destino (repassada à gestora, repassada ao motorista, paga por nós). O app sugere o motorista pela data e hora quando houver contrato direto ou registro de quem estava com o carro. Pago por nós vira despesa "Multa". Alerta quando o prazo de indicação estiver a 7 dias. Foto da notificação anexada.

## Documentos e vencimentos

IPVA, licenciamento, seguro, vistoria GNV, rastreador, CNH do motorista e outros: data de vencimento, valor, anexo, resolvido. Alertas em 30, 15 e 7 dias. Marcar como pago pode gerar a despesa correspondente.

## Vistorias

Entrega e devolução do carro (à gestora ou ao motorista) e vistorias periódicas: km, combustível, pneus, lataria, interior, acessórios, avarias, observações e **8 fotos guiadas** (frente, traseira, lateral esquerda, lateral direita, painel, interior dianteiro, interior traseiro, porta-malas), tiradas pela câmera do celular. Comparação lado a lado de duas vistorias do mesmo carro, ângulo por ângulo.

## Ocorrências

Registro datado por carro e por motorista: acidente, avaria, reclamação, carro parado, outro.

## Relatórios ampliados

- Resultado por carro e da frota no período (todos os indicadores, linha de total), despesas por categoria, fluxo de caixa mensal (12 meses realizado + 3 previsto com parcelas e vencimentos conhecidos), inadimplência (se houver contrato direto).
- Exportar CSV com `;` e BOM, e cópia completa em JSON.

## Futuro (não fazer sem eu pedir)

Assistente em linguagem natural ("quanto o Onix rendeu no trimestre?"), integração com rastreador, Pix automático, API oficial do WhatsApp.

---

## Telas (celular primeiro)

Barra inferior: **Início**, **Lançar**, **Carros**, **Mais**.

- **Início**: líquido do mês e do ano; última semana lançada e aviso se falta a desta semana (a partir de sexta); um cartão por carro com o líquido das últimas 4 semanas, manutenções do mês e selo quando não teve repasse ou teve menos de 7 diárias; alertas dos módulos ligados (vencimentos, multas, manutenção, cobranças vencidas).
- **Lançar**: Importar relatório PDF, Lançar relatório à mão, Nova despesa e, conforme os módulos ligados, Nova multa, Nova manutenção, Nova vistoria, Registrar pagamento.
- **Carros**: lista; ficha com dados de compra e financiamento, histórico semana a semana, despesas, manutenções, multas, vistorias, documentos e indicadores.
- **Mais**: relatórios lançados (com o PDF original), motoristas, contratos, multas, vencimentos, vistorias, resultado por período, configurações (token, nome, módulos ligados, encargos), exportar.

Visual limpo, números grandes, alvos de toque de 44 px, funciona bem em Android e iPhone comuns. Tema claro e escuro seguindo o sistema.

## Segurança

- Repositório do app público, **sem dados**. Repositório de dados privado.
- Token fine-grained só para o repositório de dados, só "Contents: read and write", com validade. O app avisa quando o token for recusado e explica como gerar outro.
- Um token por celular, para revogar um sem afetar o outro. Celular perdido: revogar o token; os dados continuam no repositório.
- Dados de motoristas só o necessário; nada de CPF se o carro está na gestora.

## Plano de entregas

| Entrega | Conteúdo | Pronto quando |
| --- | --- | --- |
| 0. Fundação | Dois repositórios, publicação no Pages via Actions, PWA instalável, configuração de token e nome, leitura e gravação com tratamento de conflito | Eu e meu pai salvamos um teste ao mesmo tempo e nada se perde |
| 1. Carros e despesas | Cadastro de carros (com financiamento) e despesas próprias | Os carros cadastrados com dados de compra |
| 2. Relatório manual | Formulário do relatório semanal com conferência de totais | O relatório de 02/10/2026 lançado à mão bate com o PDF |
| 3. Importar PDF | Parser, tela de conferência e gravação do PDF original | O PDF real entra sem eu digitar nada e os testes do parser passam |
| 4. Indicadores | Início, ficha do carro, resultado por período, CSV | Os testes de indicadores passam e vejo retorno e payback de cada carro |
| 5. Lançar o passado | Importação em lote dos PDFs antigos | Histórico completo desde a compra de cada carro |
| 6. Documentos e multas | Vencimentos e multas com alertas | IPVA, licenciamento e seguro cadastrados e alertando |
| 7. Manutenção e vistorias | OS própria, planos preventivos, km, vistorias com fotos e comparação | Uma vistoria completa feita no celular com as 8 fotos |
| 8. Motoristas e ocorrências | Cadastro, ficha, exportação de dados | Ficha de um motorista com histórico |
| 9. Contratos diretos | Contratos, ciclos, cobranças, pagamentos, caução, acerto, PDF | Os testes de ciclos e de aplicação de pagamento passam |
| 10. Relatórios ampliados | Fluxo de caixa, inadimplência, despesas por categoria, cópia completa | Fluxo de caixa de 12 meses bate com os lançamentos |
