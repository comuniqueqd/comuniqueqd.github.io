# Oferta e procura por horário (guardado para a revisão da tela de Entregadores)

Aprovado como ideia pelo usuário em 05/12/2026; entra na revisão da aba Entregadores do Monitoramento.

- **O que é:** mapa dia × hora com pedidos por entregador ativo (cores: até 4 folga, 4–5,5, 5,5–7 apertado, mais de 7 falta entregador; cortes a confirmar), alternando com "Tempo até associar" e "Entregadores ativos".
- **Layout aprovado (prévia 2):** mapa na largura toda; à direita, o horário escolhido (pedidos, entregadores ativos, pedidos por entregador, tempo até associar, cancelados sem entregador, mês anterior, "Criar tarefa: Buscar novos entregadores") e, embaixo, "Horários com pouca oferta" (5 mais apertados com 20+ pedidos, a confirmar) com "Criar tarefa com estes horários".
- **De onde vem:** nenhum painel do Tableau mostra a oferta ("Solicitações por Hora" e "Pedidos por Hora" são só procura). Entregador ativo = estava com algum pedido na hora (associadoAt → Entregue At), juntando as etapas com o Resumo (entregador por Entrega Id). Quem ficou online sem pedido não aparece.
- **Como fazer:** calcular no envio (como `pedidos_resumo`), numa tabela dia × hora × cidade com entregadores distintos; os pedidos sem sinal são apagados depois do envio, então os dias antigos só entram reenviando os arquivos.
- A prévia usa números agregados de Lagarto (24–30/10), sem nomes.
