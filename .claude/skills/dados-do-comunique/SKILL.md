---
name: dados-do-comunique
description: "Use ao responder pergunta com números do Comunique, escrever ou revisar SQL sobre pedidos, entregadores, parceiros, restrições ou metas, montar análise ou gráfico do Monitoramento, Calendário ou Análises, ou quando dois números da mesma coisa não batem (SLA, atraso, impacto, cancelamento, tempo até associar)."
---

# Dados do Comunique

O que cada número significa, de qual tabela sai e onde ele engana. Tabelas e colunas: [references/tabelas.md](references/tabelas.md).

**Regra principal:** já existe função para quase tudo (`references/tabelas.md`, "Funções prontas"). Use a mesma conta da tela; conta nova só quando a pergunta é nova. Limites vêm de `parametros_pedidos` e `parametros_monitor`, nunca escritos no SQL.

## Antes de calcular

1. **Até quando há dados?** Os arquivos do Tableau chegam com pelo menos 1 dia de atraso. O período termina no último dia de `pedidos_dia` da cidade, não em hoje. O último dia pode estar incompleto.
2. **Quais cidades?** O banco guarda todas as do Tableau; a tela só conta as da Regras de equipe: `cidade in (select nome from public.cidades)`. Nunca `cidade_monitorada(cidade)` linha por linha (passa do limite de tempo). Lista de cidades: de `pedidos_dia`.
3. **Resumo ou pedido?** Use os resumos (`pedidos_resumo*`). O pedido inteiro (`pedidos_log`) some depressa: sem sinal, em `guardar_dias`; com sinal, em `guardar_sinal_dias`. Contar SLA em `pedidos_log` antigo dá errado, porque só sobraram os atrasados.
4. **Que dia é?** Dia e hora são do **chamado**, em Brasília. A semana vai de segunda a domingo: `inicio_semana(data)`.

## O que cada número é

| Na tela | Conta |
|---|---|
| Atraso | chamado até a entrega acima de `analise_atraso_min` (30 min) |
| SLA, "no prazo" | `100 - 100 * atraso / pedidos` |
| Impacto no SLA (pontos) | atrasos daquele motivo ou pessoa / **todos** os pedidos da cidade * 100 |
| Impacto no SLA geral | o mesmo, dividido pelos pedidos de todas as cidades da Regras de equipe |
| Cancelamentos | `cancelados / (entregas + cancelados)` |
| Tempo até associar | chamado até o aceite |
| Preparo · espera · percurso | pedido até o chamado · chegou até saiu · saiu até entregue |
| Média de tempo | `sum(soma_x) / nullif(sum(n_x), 0)` |
| Meta | a da cidade em `metas_cidade`; campo vazio usa a geral de `metas_mes`, menos a de entregas |

`pedidos` nos resumos são só os **entregues**. Os cancelados ficam em `pedidos_resumo_cancel` e em `pedidos_dia.cancelados`.

## Duas contas de "culpa do entregador"

Elas não batem, e é de propósito:

- **Motivo do atraso** (`pedidos_resumo.at_*`): cada atraso tem um motivo só, a etapa que mais passou do próprio limite (`causa_atraso()`). Nenhuma passou: `at_outras`, "Soma de pequenas demoras". Os motivos somam o total de atrasos. Use para "por que atrasou".
- **Peso de uma pessoa** (`pedidos_resumo_entregador.at_entregador`): atraso em que ela demorou para chegar na loja ou, saindo sozinha, ficou tempo demais com o pedido. Use para "quem mais tira do SLA".

Diga qual usou. Não some uma com a outra.

## Exemplo: SLA e motivo principal por cidade, últimos 7 dias com dados

```sql
with ult as (
  select d.cidade, max(d.dia) as dia
  from public.pedidos_dia d
  where d.pedidos > 0 and d.cidade in (select nome from public.cidades)
  group by d.cidade
), t as (
  select r.cidade, sum(r.pedidos) as entregas, sum(r.atraso) as atrasos,
         sum(r.at_entregador) as entregador, sum(r.at_loja) as loja,
         sum(r.at_aceite) as aceite, sum(r.at_rota) as rota, sum(r.at_outras) as outras,
         sum(r.soma_associar) / nullif(sum(r.n_associar), 0) as min_associar
  from public.pedidos_resumo r
  join ult u on u.cidade = r.cidade and r.dia between u.dia - 6 and u.dia
  where r.atraso_min = (select analise_atraso_min from public.parametros_pedidos)
  group by r.cidade
)
select t.cidade, t.entregas,
       round(100 - 100.0 * t.atrasos / t.entregas, 1) as sla,
       m.motivo, round(100.0 * m.n / t.entregas, 2) as impacto_pontos,
       round(t.min_associar, 1) as min_associar
from t
cross join lateral (
  select v.motivo, v.n
  from (values ('entregador', t.entregador), ('loja', t.loja), ('aceite', t.aceite),
               ('rota', t.rota), ('soma de pequenas demoras', t.outras)) v(motivo, n)
  order by v.n desc limit 1
) m
where t.entregas >= 30
order by sla;
```

## Relações que o banco permite

- **Entregador**: `pedidos_resumo_entregador.chave` = `entregador_id` ou `'?' || nome em minúsculas` (sem ID). Liga com `entregadores.id_app` e `bloqueios.id_app` por `lower()`. Nome igual não é a mesma pessoa.
- **Parceiro**: `parceiros.estabelecimento` liga com `pedidos_resumo.loja` por `nome_bairro_norm()` dos dois lados **e** a cidade.
- **Bairro × hora e rota × bairro**: só em `pedidos_log`, poucos dias. Avise que o período é curto.
- **Atraso × clima, feriado ou planejamento**: por cidade e dia (`clima_dia`, `feriados`, `planejamentos_dia`).
- Coisas que andam juntas não provam causa. Compare o mesmo dia da semana e a mesma hora antes de concluir.

## Onde os números enganam

- **Média de médias**: some as somas e divida pelas contagens.
- **Poucos pedidos**: 1 atraso em 3 não é "33%". Use o mínimo das telas (10 no horário ou na pessoa, 30 na loja, bairro ou cidade) e mostre a quantidade ao lado da porcentagem.
- **Pontos × porcentagem**: SLA de 90% para 87% caiu 3 **pontos**, não 3%.
- **Pedidos feitos à mão no Quero Log não aparecem.** "Parou de chamar" quer dizer que parou de chamar pelo automático.
- **Cancelado não tem motivo escrito**, só a etapa em que parou (`etapa_cancelou`).
- **Linha contada com outro limite**: `atraso_min` diz com quantos minutos aquela linha foi contada. Filtre pelo limite de hoje, como no exemplo; dia que sumir do resultado precisa ter os arquivos reenviados.
- **Nomes antigos no resumo**: `acima45` e `causa_*` são do sinal do Monitoramento. Para atraso, use `atraso` e `at_*`.
- **Restrição**: a situação muda com o tempo; use `situacao_bloqueio(b)`. Encerramento tem horas nulas; preventiva não tem fim; leve não conta como restrição comum.

## Ao entregar

- Diga o período, as cidades e quantos pedidos entraram na conta.
- Na tela e no texto é **restrição**, nunca "bloqueio"; ID do entregador, nunca CPF.
- O repositório é público: resultado com nome ou ID de entregador, telefone, meta da empresa ou valor pago não entra em arquivo, teste, commit nem pull request. Exemplo leva dado inventado.
- No Supabase de verdade, só leitura. Mudança é migração que o Lopes roda.
- Gráfico: skill `tufte`, com os tokens do `estilo.css`. Consulta lenta ou índice: skill `supabase-postgres-best-practices`.
