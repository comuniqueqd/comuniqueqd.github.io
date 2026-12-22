# Glossário do Comunique

A palavra certa para cada coisa e como cada número é contado. Interno: não é uma tela do app.

- As definições saíram do código e das specs em 22/12/2026 (versão 0.10.1e). Quando o app mudar uma regra, mude aqui na mesma versão.
- **(a confirmar)** marca o que o Lopes ainda precisa decidir. A lista está no fim.
- Vários limites ficam em tabelas de parâmetros do banco e podem ser mudados. O valor daqui é o que as migrações gravam.

## Tempo da entrega

O caminho de um pedido: **chamado → associado → chegou na loja → saiu da loja → entregue → finalizado**.

| Termo | O que é |
|---|---|
| **Chamado** | A hora em que a loja pediu um entregador. É dela que sai o dia e a hora do pedido nos mapas. |
| **Associar** | Um entregador aceitar o pedido. **Tempo até associar** = do chamado até o aceite. |
| **Alvo do associar** | 1,5 min nos mapas e na tela inicial. O quadro Entregadores novos do Calendário usa 1 min. O dia ganha ponto no Calendário acima de 5 min. (a confirmar) |
| **Coleta** | Do aceite até chegar na loja. Atrasada acima de 15 min. |
| **Espera na loja** | Da chegada até a saída da loja. Atrasada acima de 10 min. |
| **Tempo em tela** | Do aceite até a entrega. Atrasado acima de 30 min, só quando o entregador saiu com um pedido só. |
| **Tempo de entrega** | Do chamado até a entrega. |
| **Atrasado** | Entregue mais de 30 min depois do chamado. |
| **SLA** | A % das entregas feitas em até 30 min do chamado. Pode ser da cidade, geral ou de um entregador. |
| **SLA geral** | O SLA somando só as cidades da Regras de equipe. |
| **Impacto no SLA** | Quantos pontos (pt) o SLA subiria sem aqueles atrasos. |
| **Finalização tardia** | O entregador marcou "entregue" e demorou mais de 10 min para finalizar. |

## Por que atrasou

Cada pedido atrasado tem **uma** causa: a etapa que mais passou do próprio limite.

| Causa | Quando é |
|---|---|
| **Entregador** ("por culpa dele") | Coleta acima de 15 min, ou tempo em tela acima de 30 min saindo sozinho. |
| **Loja** | Espera na loja acima de 10 min. |
| **Demora no aceite** | Mais de 10 min até alguém aceitar. |
| **Rota com vários pedidos** | Saiu com outro pedido e levou mais de 15 min da loja ao cliente. |
| **Soma de pequenas demoras** | Atrasou, mas nenhuma etapa passou do limite dela. |

- **Rota:** os pedidos do mesmo entregador que saíram com até 5 min de diferença. **Rota grande** = 3 pedidos ou mais.
- **Cancelado sem entregador ("Ninguém aceitou"):** o pedido caiu antes de alguém aceitar.

## Entregadores

| Termo | O que é |
|---|---|
| **Entregador novo** | Quem começou a entregar há pouco. O quadro **Entregadores novos** também mostra quem parou e quantos aprovar. |
| **Ativo** | Quem fez pelo menos uma entrega no período. O período muda conforme a tela. (a confirmar) |
| **Rodando menos** | Rodava 3 dias ou mais por semana (média das 4 semanas anteriores) e fez metade das entregas ou menos nos últimos 7 dias. |
| **Parou de entregar** | Entregou nas últimas 4 semanas, mas nada nos últimos 14 dias. |
| **Começou a rodar** | Fez a primeira entrega. Na lista do Calendário: aprovado há até 60 dias, com a primeira entrega há até 20. |
| **Conversão** | A parte dos aprovados que faz a primeira entrega em até 14 dias. |
| **Horários sem gente** | Na tela inicial: os horários do dia em que o tempo até associar passou do alvo em 3 dias ou mais dos últimos 7. |
| **Horas sem gente** | No Calendário: as horas com mais falta de entregador nas últimas 2 semanas. |
| **Entregadores ao mesmo tempo** | Quantos estavam rodando na mesma hora. |
| **De olho / Acompanhar** | Receber aviso de tudo o que acontece com aquele entregador. |
| **Entregadores de atenção** | A lista antiga de quem estava perto do limite. Saiu da tela; não confundir com "atenção" do Calendário. |

## Parceiros

| Termo | O que é |
|---|---|
| **Parceiro** | A loja, o estabelecimento. |
| **Parou de chamar** | 3 dias ou mais sem pedido, sendo que chamava 1 ou mais por dia. |
| **Chamando menos** | A última semana ficou abaixo da metade da média, com média de 7 ou mais pedidos por semana. |
| **Chamando mais** | A última semana passou de 1,5 vez a média, com a mesma média mínima. |
| **Voltou a chamar** | Pediu de novo depois de 7 dias ou mais parado. |
| **Ativado sem pedido** | Parceiro ativado que ainda não aparece nos pedidos do Tableau. |
| **Motivo da loja** | O que está fora do normal nos 14 dias até o último pedido dela: associar acima do alvo (com os horários), 20% ou mais de atrasados (ou 5 pontos acima da cidade) e cancelados. |
| **Bairro fora da média do horário** | Em 3 dias ou mais dos últimos 7, pedidos do bairro demoraram para associar mais que o alvo e que o dobro da média daquele horário no mês, em 30% ou mais dos pedidos. |
| **Acordo** | O combinado com a loja, com data para o ajuste. Com **entregador** a palavra é **combinado**. |

## Calendário e planejamento

| Termo | O que é |
|---|---|
| **Nível do dia** | Tranquilo (0 ou 1 ponto), Atenção (2), Alto (3), Crítico (4) e Extremo (5 ou mais). |
| **Dia de risco** | Dia futuro com nível Atenção ou pior. |
| **Planejado** | Já tem alguma coisa salva no planejamento do dia. |
| **Combinado** | O entregador que topou rodar naquele dia e horário, com ou sem valor. |
| **Dedicado** | O combinado fixo, que se repete toda semana nos mesmos dias e horários. |
| **Convocação** | A mensagem no grupo pedindo gente. O app só lembra a equipe e não envia nada. |
| **Atenção na cidade** | O aviso geral para a equipe ficar de olho num horário. Não fala de convocação. |
| **Citar** | Levar um quadro para o planejamento, com a frase e os números daquele momento. |
| **Turnos** | Manhã 10h às 14h, Tarde 14h às 18h, Noite 18h às 23h. |
| **Semana** | De segunda a domingo. |
| **Bandeira (missão de cidade)** | Sugestão para a gestão. Só marca o dia; não cria tarefa. |

## Restrições

| Termo | O que é |
|---|---|
| **Restrição** | O que antes se chamava bloqueio. Para o entregador, **restrição temporária**. |
| **Encerramento de parceria** | A saída definitiva. Tem nome próprio, não é "restrição". |
| **Restrição preventiva** | Sem prazo: dura até alguém falar com o entregador e liberar. Conta como ocorrência de atraso. |
| **Infração** | O motivo da restrição. A **ocorrência** diz qual vez é (1ª, 2ª, 3ª) e define a punição. |
| **Infração leve** | Aviso de 30 min que não conta como ocorrência normal. 3 em 50 dias viram uma restrição. Na tela da equipe, nunca "(aviso)". |
| **Agravante** | O que deixa a punição mais pesada, marcado no registro. |
| **Tratativa** | O contato com o entregador depois da restrição. Resolver a tratativa não libera a restrição, menos na preventiva. |
| **O entregador ainda não sabe** | A marca que segura as mensagens até o responsável confirmar. |
| **Pendência** | O aviso rápido de prestação de contas (retenção de valores). |

## Calendário

| Termo | O que é |
|---|---|
| **Volta de restrição** | O dia e a hora em que o prazo da restrição termina. A preventiva não conta: ela não tem prazo. |
| **Horas sem gente** | No Calendário, as horas em que o tempo até associar ou o tamanho das rotas passou do alvo no mesmo dia das últimas 4 semanas. **Faltam N** = os que precisam rodar ao mesmo tempo menos os que costumam. |
| **Convocar** | Copiar a mensagem para chamar entregadores. O app não envia nada. |
| **Dia parecido** | O dia passado mais parecido com um dia que vem: mesmo dia da semana, movimento, chuva e feriado. |
| **Chuva por hora** | A previsão em blocos de 3 horas. A etiqueta aparece com 40% de chance ou 1 mm ou mais. |
| **Resumo da semana** | A página para imprimir ou copiar, de segunda a domingo, contra a semana anterior nos mesmos dias. |

## Cadastro e equipe

| Termo | O que é |
|---|---|
| **Ativação** | O pedido de entrada do entregador: enviar, aprovar ou reprovar. |
| **Ficha** | O registro do entregador, com tudo sobre ele. |
| **Encerrar a tentativa** | Desistir de um cadastro reprovado. Não é encerramento de parceria. |
| **Tarefa** | Algo para alguém fazer. No texto da tela, nunca "atividade". |
| **Missão da equipe** | A tarefa de aprovar entregadores ou parceiros que é de todos, tem meta e fecha sozinha. |
| **Eu faço** | Assumir uma tarefa aberta. (a confirmar: ainda existe "Pegar a próxima") |
| **Feita por alguém** | Concluir a tarefa no nome de quem fez, não de quem clicou. |
| **Aviso** | O que chega no sino. O **aviso geral** é outra coisa: o recado que fica na tela de todos. |
| **Responsável / sub-responsável** | Os dois recebem os avisos da cidade. As tratativas são só do responsável. |
| **Regras de equipe** | A lista das cidades da operação. Só elas entram no Monitoramento e no SLA geral. |
| **Adicional** | Valor pago ao entregador fora da corrida. |
| **Ajuste de bairro** | A diferença paga quando o bairro foi cobrado errado. |
| **Lançado** | Já colocado no sistema para o entregador receber. |
| **Excluir / Remover** | **Excluir** para registro, **Remover** para pessoa ou acesso. |

## Para o Lopes confirmar

1. **Ativo.** Na tela inicial, "Ativos" conta quem entregou nos últimos **14 dias**, mas o clique abre uma lista do Monitoramento com os últimos **7 dias**. No Calendário vale a **semana** (segunda a domingo). Os números não batem. Proposta: "ativo" = 7 dias em todo lugar, e dizer o período quando for outro.
2. **Alvo do associar.** 1,5 min nos mapas e na tela inicial, 1 min em Entregadores novos do Calendário. Proposta: 1,5 em tudo, ou dar outro nome ao de 1 min.
3. **Associar, aceite ou "ninguém aceitou".** As telas usam os três para a mesma etapa. Proposta: **associar** para o tempo e **aceite** só na causa do atraso.
4. **"Eu faço" ou "Pegar".** Os botões dizem "Eu faço", mas existe "Pegar a próxima". Proposta: ficar com "Eu faço" e "Fazer a próxima".
