-- 0.10.1c (22/12/2026, pedido do usuário): nas Notícias rápidas, a missão de aprovar entregadores/parceiros
-- diz quantos foram aprovados (meta batida ou encerrada antes). Só acrescenta 'meta' e 'feitos' ao que
-- noticias_rapidas devolve; o resto é igual à 009y1e. Pode rodar de novo.
create or replace function public.noticias_rapidas(p_limite int default 6)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare lim int := greatest(1, least(coalesce(p_limite, 6), 20));
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  return coalesce((select jsonb_agg(x order by x->>'quando' desc) from (
    select x from (
      select jsonb_build_object('tipo', 'tarefa', 'id', a.id::text, 'titulo', a.titulo, 'cidade', a.cidade,
               'quem', coalesce(a.concluida_por_nome, a.aceita_por_nome, a.criada_por_nome), 'quando', a.concluida_em,
               'equipe', a.automatica, 'eu', coalesce(a.concluida_por, a.aceita_por) = auth.uid(),
               'aprovar', case a.tipo when 'ativar_entregadores' then 'entregadores' when 'ativar_parceiro' then 'parceiros' end,
               'meta', a.meta,
               'feitos', case when a.tipo in ('ativar_entregadores', 'ativar_parceiro') then public.progresso_tarefa(a) end) x
        from public.atividades a
       where a.status = 'concluida' and a.concluida_em > now() - interval '7 days'
      union all
      select jsonb_build_object('tipo', 'acordo', 'id', c.id::text, 'titulo', c.estabelecimento, 'cidade', c.cidade,
               'quem', c.criado_por_nome, 'quando', c.criado_em, 'equipe', false, 'eu', c.criado_por = auth.uid())
        from public.acordos c
       where c.criado_em > now() - interval '7 days') t
     order by x->>'quando' desc
     limit lim) s), '[]');
end $$;

revoke all on function public.noticias_rapidas(int) from public, anon;
grant execute on function public.noticias_rapidas(int) to authenticated;

notify pgrst, 'reload schema';
