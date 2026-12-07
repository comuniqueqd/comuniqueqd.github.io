# Registro de mudanças

A partir da 0.1.0 o Comunique usa versões no formato semver (`MAIOR.MENOR.CORREÇÃO`). A história das versões 008 e 009 está no `CLAUDE.md`.

## 0.1.2 (07/12/2026, silenciosa)

- **Atendimento**: sem a busca do topo e sem os atalhos (tudo sai do ID). ID que já está na base (ficha, registro, Tableau, aprovado ou com restrição agora) não mostra nada de cadastro ou aprovação e tem "Ver a ficha"; com restrição agora, "Gerar mensagem".
- **Valor do bairro**: logo abaixo do campo do ID; a caixinha "Comparar com o bairro do pedido" abre o bairro que o cliente colocou no pedido e mostra o ajuste (bairro onde entregou menos o do pedido; igual ou menor = sem ajuste).
- **O que aconteceu com o que você registrou**: só os 3 últimos.
- **Visão de atendimento**: botão em Tarefas para hoje; no Atendimento, "Voltar para Tarefas para hoje".
- **Menu**: Monitoramento antes de Entregadores.

## 0.1.1 (06/12/2026, silenciosa)

- **Consultar entregador**: cada restrição da ficha tem "Gerar mensagem" (restrição, encerramento, liberação ou leve; com a tratativa pendente e sua, "Contato feito: concluir a tratativa" depois de copiar).

## 0.1.0 "Cole o ID e pronto" (06/12/2026)

Banco: `supabase/v0.1.0-cole-o-id.sql` e `supabase/v0.1.0b-atendimento.sql`, nesta ordem.

- **Atendimento**: o Início do suporte. Cole o ID e veja o cadastro, as restrições e os atalhos; os formulários (restrição, cadastro, adicional, calculadora) abrem na própria tela. Com restrição agora, o que aconteceu com o que você registrou, seus registros e os cadastros que esperam. Monitorador e moderador das restrições continuam com Tarefas para hoje e chegam ao Atendimento pelo menu.
- **Só o ID**: restrição, adicional e cadastro não pedem o nome; nome e cidade chegam com os dados do Tableau. Cadastro sem nome não é mais "revisar" e não cria tarefa de completar.
- **Reprovação com vários motivos**: um cadastro pode ser reprovado de novo depois de reenviado; a mensagem gerada se apresenta, lista os motivos e diz que basta reenviar. Mensagens sem nome mantêm "Olá, {nome}!".
- **Pendentes**: só o ID com Copiar; quem voltou ao suporte sobe para o topo; reprovado que reenviou mostra o motivo de antes; filtros com contagem.
- **Cadastro que volta**: "Reenviou os dados" e "Voltou ao suporte".
- **Resolução com parceiro**: tarefa para o responsável da cidade, criada pelo Atendimento.
- **Registrar adicional**: duas opções (Bairro cobrado errado, Adicional combinado); sem lançar, o código do pedido é obrigatório (também na extensão).
- **Valor do bairro**: na tela Atendimento (fim da coluna da direita), na Calculadora e no Bairro cobrado errado: escolha a cidade, digite o bairro e veja quanto o entregador recebe, sem comparar dois bairros.
- **Seus registros** (Atendimento): hoje, nesta semana e esperando os dados de amanhã, com a situação de cada registro.
- **Tela inicial**: enquanto Tarefas para hoje carrega, a tela antiga não aparece por baixo.
- **Análises → Registros**: registros por pessoa (moderador vê todos; cada um vê os seus).
