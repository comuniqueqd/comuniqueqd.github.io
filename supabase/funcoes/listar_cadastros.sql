-- listar_cadastros(text): versão atual (todas as migrações até a v0.1.0b rodadas), tirada do banco com pg_get_functiondef.
-- Esta função foi mudada por "remendo" (troca de texto via pg_get_functiondef) em alguma migração, então o corpo
-- inteiro não existia escrito em nenhum arquivo. A partir daqui, mudar esta função = criar uma migração nova com
-- o corpo inteiro (create or replace) e atualizar este arquivo. O teste test:casa confere que o arquivo e o banco
-- são iguais. Rodar este arquivo sozinho no SQL Editor recria a função como está hoje.
CREATE OR REPLACE FUNCTION public.listar_cadastros(p_escopo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'id_app', c.id_app, 'voltas', c.voltas, 'reprovacoes_lista', public.reprovacoes_do_cadastro(c.id), 'voltou_em', c.voltou_em, 'voltou_texto', c.voltou_texto, 'reenviado_em', c.reenviado_em, 'cpf', c.cpf, 'nome', c.nome, 'cidade', c.cidade, 'observacao', c.observacao,
      'status', c.status, 'enviado_por', c.enviado_por, 'enviado_por_nome', public.nome_de(c.enviado_por),
      'enviado_em', c.enviado_em, 'status_desde', c.status_desde,
      'motivo', c.motivo, 'detalhe', c.detalhe,
      'decidido_por_nome', case when c.decidido_por is not null then public.nome_de(c.decidido_por) end,
      'decidido_em', c.decidido_em,
      'previsao', c.previsao, 'previsao_por_nome', c.previsao_por_nome,
      'revisar', public.motivo_revisar_cadastro(c), 'revisado', c.revisado,
      'caso_aberto', exists (select 1 from public.casos k where k.status = 'aberto' and (k.cadastro_id = c.id or k.novo_cadastro_id = c.id)),
      'tarefa_aberta', exists (select 1 from public.atividades a where a.cadastro_id = c.id and a.status <> 'concluida'),
      'historico', case when p_escopo = 'pendentes' and c.id_app is not null then public.historico_resumo(c.id_app) end,
      'reprovacoes', (select count(*) from public.eventos e where e.cadastro_id = c.id and e.tipo = 'reprovado'),
      'pode_desfazer', (select e.tipo in ('aprovado', 'reprovado', 'encerrado') from public.eventos e
                         where e.cadastro_id = c.id and e.tipo not in ('editado', 'revisado') order by e.id desc limit 1))
      order by c.status_desde)
    from public.cadastros c
    where case p_escopo
            when 'pendentes' then c.status in ('aguardando_analise', 'aguardando_contato')
            when 'meus' then c.enviado_por = auth.uid()
            when 'todos' then true
            else false
          end
      -- 009z5 (A2-23): fora de 'pendentes', só os 500 mais recentes (a chamada antiga devolvia tudo, dezenas de MB)
      and (p_escopo = 'pendentes' or c.id in (select c2.id from public.cadastros c2 order by c2.status_desde desc limit 500))), '[]');
end $function$;
