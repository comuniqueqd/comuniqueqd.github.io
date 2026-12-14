-- v0.7.2 "Aumentar a missão" (14/12/2026, pedido do usuário)
-- No detalhe do dia do Calendário, quando a estimativa de aprovações ("Entregadores novos") é maior do que o que
-- ainda falta na missão "Aprovar entregadores" da cidade, a tela oferece aumentar a meta da missão que já existe
-- (em vez de criar outra). Só missões da equipe (automática), abertas, de aprovar entregadores; só monitorador ou
-- moderador das restrições (os mesmos que planejam o dia). Pode rodar de novo.

create or replace function public.aumentar_missao(p_id uuid, p_meta int, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.atividades; c jsonb; quem text; antes int; x jsonb;
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  quem := public.nome_de(auth.uid());
  select * into a from public.atividades where id = p_id for update;
  if a.id is null then raise exception 'Missão não encontrada.'; end if;
  if not coalesce(a.automatica, false) or a.tipo <> 'ativar_entregadores' then
    raise exception 'Só dá para aumentar a missão da equipe de aprovar entregadores.';
  end if;
  if a.status <> 'aberta' then raise exception 'Esta missão já foi concluída.'; end if;
  antes := coalesce(a.meta, 0);
  if p_meta is null or p_meta <= antes then raise exception 'A nova meta precisa ser maior que a de hoje (%).', antes; end if;
  if p_meta > 500 then raise exception 'A meta pode ir até 500.'; end if;
  c := jsonb_set(coalesce(a.campos, '{}'), '{quantidade}', to_jsonb(p_meta));
  update public.atividades
     set meta = p_meta, campos = c, titulo = public.titulo_tarefa('ativar_entregadores', c, null),
         descricao = left(concat_ws(E'\n', descricao,
           format('Aumentada de %s para %s por %s%s', antes, p_meta, quem,
                  case when nullif(btrim(p_motivo), '') is not null then ': ' || rtrim(btrim(p_motivo), '.') || '.' else '.' end)), 1500)
   where id = a.id returning * into a;
  for x in select * from jsonb_array_elements(public.participantes_de(a)) loop
    if (x->>'id')::uuid is distinct from auth.uid() then
      perform public.notificar((x->>'id')::uuid, format('A missão subiu para %s entregadores em %s (%s aumentou).', p_meta, a.cidade, quem), '#atividades/pendencias');
    end if;
  end loop;
  return jsonb_build_object('id', a.id, 'titulo', a.titulo, 'meta', a.meta, 'antes', antes, 'progresso', public.progresso_tarefa(a));
end $$;

revoke all on function public.aumentar_missao(uuid, int, text) from public, anon;
grant execute on function public.aumentar_missao(uuid, int, text) to authenticated;

notify pgrst, 'reload schema';
