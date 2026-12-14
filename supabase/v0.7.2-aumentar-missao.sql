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


-- ---------------------------------------------------------------------------------------------------------------
-- "Entregadores ao mesmo tempo" com os dois sinais de falta de entregador (pedido do usuário, alvo 1,5 min):
--   1) poucos entregadores e eles levam muitos pedidos de uma vez (rota acima de rota_alvo, 1,25 pedido por saída);
--   2) poucos entregadores e o pedido demora a ser aceito (tempo até associar acima de assoc_alvo, 1,5 min).
-- Num horário calmo o limite não é quantas rotas cada entregador faz, e sim ter alguém livre quando o pedido chega.
-- Referência (todas as cidades da Regras de equipe, últimas 4 semanas): por faixa de pedidos na hora (1–2, 3–5, 6–10,
-- 11–20, 21+) e por quantos entregadores rodaram, a média do tempo até associar e o tamanho da rota (só combinações
-- com 30+ horas). Quando o turno (nos dias de referência) mostra um dos sinais, "precisa" = o maior entre a conta da
-- rota, os que costumam rodar + 1 e o menor número de entregadores que deixou os dois sinais dentro do alvo nessa
-- faixa (até 20 pedidos por hora sem nenhum dentro: o maior visto + 1; acima de 20 fica a conta da rota).
alter table public.parametros_monitor add column if not exists assoc_alvo numeric not null default 1.5;

create table if not exists public.associar_referencia (
  faixa smallint not null, entregadores smallint not null, media numeric not null, rota numeric, horas int not null,
  primary key (faixa, entregadores));
alter table public.associar_referencia add column if not exists rota numeric;
alter table public.associar_referencia enable row level security;

create or replace function public.faixa_pedidos_hora(p numeric)
returns smallint language sql immutable as $$
  select (case when p <= 2 then 1 when p <= 5 then 2 when p <= 10 then 3 when p <= 20 then 4 else 5 end)::smallint
$$;

create or replace function public.atualizar_associar_referencia()
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.associar_referencia where true;
  insert into public.associar_referencia (faixa, entregadores, media, rota, horas)
  select public.faixa_pedidos_hora(h.pedidos), least(h.entregadores, 12), round(avg(h.soma_associar / h.n_associar), 2),
         round(sum(h.pedidos) / nullif(sum(h.saidas), 0), 2), count(*)
    from public.pedidos_resumo_hora h
   where h.cidade in (select cm_.nome from public.cidades cm_) and h.dia > public.hoje_brasilia() - 29
     and h.n_associar > 0 and h.entregadores > 0
   group by 1, 2 having count(*) >= 30;
end $$;

create or replace function public.ent_suficientes(p_pedidos numeric)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(
    (select min(r.entregadores) from public.associar_referencia r, public.parametros_monitor pm
      where pm.unico and r.faixa = public.faixa_pedidos_hora(p_pedidos) and r.media <= pm.assoc_alvo and coalesce(r.rota, 9) <= pm.rota_alvo),
    (select max(r.entregadores) + 1 from public.associar_referencia r
      where r.faixa = public.faixa_pedidos_hora(p_pedidos) and r.faixa <= 4))
$$;

-- a referência é refeita no fim de cada envio (resumir_pedidos_hora) e agora, uma vez
do $$
declare f text;
begin
  f := pg_get_functiondef('public.resumir_pedidos_hora()'::regprocedure);
  if position('atualizar_associar_referencia' in f) = 0 then
    f := regexp_replace(f, 'end\s*\$function\$\s*$', E'  perform public.atualizar_associar_referencia();\nend $function$');
    if position('atualizar_associar_referencia' in f) = 0 then raise exception 'v0.7.2: não achei o fim de resumir_pedidos_hora'; end if;
    execute f;
  end if;
  f := pg_get_functiondef('public.detalhe_dia_calendario(text, date)'::regprocedure);
  if position('ent_suficientes' in f) = 0 then
    f := regexp_replace(f,
      $r$'precisa', \(select ceil\(\(e->>'pedidos'\)::numeric / pm\.rota_alvo / nullif\(greatest\(\(e->>'rotas_por_entregador'\)::numeric, 0\.5\), 0\)\)$r$,
      $s$'rota_turno', (select round(sum(h.pedidos)::numeric / nullif(sum(h.saidas), 0), 2) from public.pedidos_resumo_hora h
                          where h.cidade = p_cidade and h.dia = any (refs) and h.hora >= t.de and h.hora < t.ate),
        'precisa', (select greatest(ceil((e->>'pedidos')::numeric / pm.rota_alvo / nullif(greatest((e->>'rotas_por_entregador')::numeric, 0.5), 0)),
                        case when (select sum(h.soma_associar) / nullif(sum(h.n_associar), 0) > pm.assoc_alvo
                                       or sum(h.pedidos)::numeric / nullif(sum(h.saidas), 0) > pm.rota_alvo
                                     from public.pedidos_resumo_hora h
                                    where h.cidade = p_cidade and h.dia = any (refs) and h.hora >= t.de and h.hora < t.ate)
                             then greatest(round((e->>'entregadores')::numeric) + 1, public.ent_suficientes((e->>'pedidos')::numeric)) end)$s$);
    f := replace(f, $q$'rota_alvo', pm.rota_alvo)$q$, $q$'rota_alvo', pm.rota_alvo, 'assoc_alvo', pm.assoc_alvo)$q$);
    if position('ent_suficientes' in f) = 0 or position('''assoc_alvo''' in f) = 0 then
      raise exception 'v0.7.2: detalhe_dia_calendario mudou; confira o trecho de precisa.';
    end if;
    execute f;
  end if;
end $$;
select public.atualizar_associar_referencia();

revoke all on function public.atualizar_associar_referencia() from public, anon, authenticated;
revoke all on function public.ent_suficientes(numeric) from public, anon, authenticated;
revoke all on function public.faixa_pedidos_hora(numeric) from public, anon, authenticated;

notify pgrst, 'reload schema';
