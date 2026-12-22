-- 0.10.1c (22/12/2026, pedido do usuário): "Feita por alguém" nas tarefas abertas da tela inicial.
-- Conclui a tarefa no nome de quem fez (e não de quem clicou): conta para a pessoa no painel, nas metas, no placar
-- e nas Notícias rápidas. Fica guardado quem marcou. Só acrescenta uma coluna e uma função; pode rodar de novo.
alter table public.atividades add column if not exists concluida_marcada_por uuid;
comment on column public.atividades.concluida_marcada_por is '0.10.1c: quem marcou a tarefa como feita por outra pessoa (nulo = concluída pela própria pessoa)';

create or replace function public.concluir_por_alguem(p_id uuid, p_quem uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a public.atividades; eu text := (select nome from public.membros where email = public.meu_email());
        fez text := (select nome from public.membros where user_id = p_quem);
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  if fez is null then raise exception 'Escolha quem fez a tarefa.'; end if;
  select * into a from public.atividades where id = p_id for update;
  if a.id is null then raise exception 'Atividade não encontrada.'; end if;
  if a.status = 'concluida' then raise exception 'Esta atividade já foi concluída por %.', a.concluida_por_nome; end if;
  if a.status <> 'aberta' then raise exception 'Esta atividade já foi aceita por %.', a.aceita_por_nome; end if;
  if public.compartilhavel(a) then raise exception 'Esta tarefa conta sozinha as aprovações de cada pessoa.'; end if;
  if not public.atividade_aberta_para_mim(a) then
    raise exception 'Esta tarefa foi pedida para outra pessoa.' using errcode = '42501';
  end if;
  -- aceita_em fica vazio de propósito: ninguém marcou quando a pessoa começou, então a tarefa não entra nas médias de tempo
  update public.atividades set status = 'concluida', aceita_por = p_quem, aceita_por_nome = fez,
         concluida_por = p_quem, concluida_por_nome = fez, concluida_em = now(), pessoal_para = '{}',
         concluida_marcada_por = nullif(auth.uid(), p_quem)
   where id = a.id;
  if p_quem is distinct from auth.uid() then
    perform public.notificar(p_quem, format('%s marcou como feita por você a tarefa: %s', eu, a.titulo), '#atividades/pendencias');
  end if;
  if a.criada_por is distinct from auth.uid() and a.criada_por is distinct from p_quem then
    perform public.notificar(a.criada_por, format('%s concluiu a atividade: %s', fez, a.titulo), '#atividades/pendencias');
  end if;
end $$;

revoke all on function public.concluir_por_alguem(uuid, uuid) from public, anon;
grant execute on function public.concluir_por_alguem(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
