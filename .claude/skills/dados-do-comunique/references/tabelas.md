# Tabelas, colunas e funções

Conferido em 22/12/2026 com todas as migrações. Na dúvida, o banco manda: `\d tabela` no banco de teste (`testes/carregar-banco.mjs`).

## Caminho do pedido

`pedido_em` → `chamado_em` → `aceite_em` → `chegou_em` → `saiu_em` → `entregue_em` → `finalizado_em`

`pedidos_log`: uma linha por entrega (`entrega_id`). Tempos em minutos:

| Coluna | De → até | Limite (`parametros_pedidos`) |
|---|---|---|
| `t_aceitar` | chamado → aceite | `aceitar_min` |
| `t_chegada` | aceite → chegou na loja | `chegada_min` |
| `t_espera` | chegou → saiu | `espera_min` |
| (percurso) | saiu → entregue | `percurso_min` |
| `t_entrega` | aceite → entregue, o pedido na mão do entregador | `entrega_min` |
| `t_total` | chamado → entregue | `total_min` no Monitoramento, `analise_atraso_min` nas Análises |
| `t_finalizar` | entregue → finalizado | `finalizar_min` |

- `status`: `finalizado` ou `cancelado`. `etapa_cancelou`: `sem_entregador`, `indo_para_loja`, `na_loja`, `saiu_da_loja`, `depois_de_entregar`.
- `rota_n`: pedidos do mesmo entregador, na mesma cidade, que saíram até `rota_janela_min` antes ou depois. 1 = sozinho. Os outros estão em `rota_pedidos`.
- Quanto tempo fica: `guardar_dias` (sem sinal), `guardar_sinal_dias` (com sinal), `guardar_resumo_dias` (resumos).

## Resumos

| Tabela | Uma linha por | Guarda |
|---|---|---|
| `pedidos_dia` | dia, cidade | `pedidos`, `cancelados`; a fonte da lista de cidades e do último dia |
| `pedidos_resumo` | dia, hora, cidade, loja | `pedidos`, `atraso`, `at_entregador/loja/aceite/rota/outras`, `em_rota`, `n_`/`soma_` de preparo, espera, associar, total e percurso (`cliente_rota`, `cliente_so`); `atraso_min` = o limite usado |
| `pedidos_resumo_bairro` | dia, cidade, bairro | pedidos, atraso, tempos (`cliente` = percurso), `lojas` (só as principais), `atraso_min` |
| `pedidos_resumo_cancel` | dia, hora, cidade, loja, bairro, etapa | `n` |
| `pedidos_resumo_entregador` | dia, cidade, chave | pedidos, atraso, `at_entregador`, `em_rota`, tempo total |
| `pedidos_resumo_entregador_hora` | o mesmo, com a hora | |
| `pedidos_resumo_entregador_loja` | o mesmo, com a loja | |
| `pedidos_resumo_hora` | dia, hora, cidade | pedidos, `entregadores` diferentes, `saidas`, associar, atraso sozinho e em rota de 3 ou mais |

`entregadores` por hora não se soma: a mesma pessoa aparece em várias horas.

## O resto

- **Pessoas e lojas**: `entregadores` (ficha, `id_app`), `cadastros` (ativação), `parceiros`, `cidades` (nome `CIDADE - UF`), `cidades_sub`.
- **Restrições**: `bloqueios`, `infracoes`, `tarefas` (tratativas).
- **Metas**: `metas_mes` (geral), `metas_cidade`. `metas` é outra coisa: as metas pessoais de tarefas.
- **Calendário**: `clima_dia`, `feriados`, `planejamentos_dia`, `planejamento_faixas`, `planejamento_combinados`, `planejamento_semana`, `entregadores_dedicados`.
- **Dinheiro**: `lancamentos_financeiros` (`ajuste_bairro` e `adicional`).
- **Uso do app**: `uso_dia` (por recurso, sem dizer quem usou).

## Funções prontas

| Pergunta | Função |
|---|---|
| Quem mais tira do SLA, quem ajuda | `monitor_entregadores`, `monitor_entregador`, `detalhes_entregador` |
| A cidade: bairros, lojas, horários | `monitor_cidade`, `monitor_cidade_dias`, `monitor_cidade_mapa_mes`, `cidade_associar` |
| Por que atrasa ou cancela | `monitor_cidade_causas`, `analise_pedidos`, `analise_pedidos_bairros` |
| Parceiros que pararam ou subiram | `monitor_parceiros`, `parceiros_contexto`, `tempo_estabelecimento` |
| Dias de risco e o que aconteceu | `monitor_calendario`, `detalhe_dia_calendario`, `detalhe_semana_calendario`, `realizado_dia` |
| O planejamento funcionou | `como_foi_planejamento`, `como_foram_dedicados` |
| Falta entregador | `entregadores_do_dia`, `escada_entregadores`, `entregadores_ativos_semana`, `entregadores_pararam` |
| Metas | `metas_monitor` |

Elas conferem o papel de quem chama: no SQL Editor, sem login do app, recusam ("Você não tem acesso a este sistema"). Aí, repita a conta sobre os resumos.
