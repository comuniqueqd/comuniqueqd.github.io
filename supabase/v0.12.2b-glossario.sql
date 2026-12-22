-- 0.12.2 "Uma palavra só" (22/12/2026, decisões do usuário no docs/glossario.md; pode rodar de novo; rodar antes de publicar).
--   1. Alvo do tempo até associar = 1,5 min em tudo: o quadro Entregadores novos do Calendário usava 1 min
--      (parametros_monitor.novos_assoc_alvo), então deixa de pedir gente nas horas entre 1 e 1,5 min.
--   2. Ativo = entregou nos últimos 7 dias: inicio_entregadores() contava 14 dias, e a lista que ele abre, 7.
--   3. "Demora para associar" no motivo de descarte do pedido (era "Demorou para alguém aceitar"), também nos já gravados.
-- Não apaga nada. inicio_entregadores() e descartar_pedido() com o corpo inteiro.

alter table public.parametros_monitor alter column novos_assoc_alvo set default 1.5;
update public.parametros_monitor set novos_assoc_alvo = 1.5 where unico and novos_assoc_alvo = 1.0;

create or replace function public.inicio_entregadores(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); ult date; ini date; esc jsonb; ent jsonb; nov jsonb;
        alvo numeric; ped7 int; ped_ant int; ativos int; ativos_ant int; pararam_r int; ue date;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) then return null; end if;
  ult := (select max(dia) from public.pedidos_resumo_hora where cidade = cid);
  if ult is null then return jsonb_build_object('cidade', cid, 'sem_dados', true); end if;
  ini := ult - 6;
  select coalesce(pm.assoc_alvo, 1.5) into alvo from public.parametros_monitor pm where pm.unico;
  alvo := coalesce(alvo, 1.5);
  esc := public.escada_entregadores(cid);
  ent := public.entregadores_do_dia(cid, public.hoje_brasilia());
  nov := ent->'novos';
  -- 0.12.2: ativo = entregou nos últimos 7 dias (a mesma conta da lista "Ativos nos últimos 7 dias" do Monitoramento)
  ue := (select max(dia) from public.pedidos_resumo_entregador where cidade = cid);
  select count(distinct chave) filter (where dia > ue - 7), count(distinct chave) filter (where dia <= ue - 7) into ativos, ativos_ant
    from public.pedidos_resumo_entregador where cidade = cid and dia > ue - 14 and dia <= ue and chave not like '?%';
  ped7 := (select coalesce(sum(pedidos), 0) from public.pedidos_resumo_hora where cidade = cid and dia between ini and ult);
  ped_ant := (select coalesce(sum(pedidos), 0) from public.pedidos_resumo_hora where cidade = cid and dia between ini - 7 and ini - 1);
  -- parou depois de uma restrição: teve restrição (não leve) entre 3 dias antes da última entrega e hoje
  pararam_r := (select count(*) from jsonb_array_elements(coalesce(esc->'pararam', '[]')) p
                 where exists (select 1 from public.bloqueios b join public.infracoes i on i.id = b.infracao_id
                                where lower(b.id_app) = lower(p->>'id') and not coalesce(i.leve, false)
                                  and b.inicio::date >= (p->>'ultima')::date - 3));
  return jsonb_build_object('cidade', cid, 'de', ini, 'ate', ult, 'alvo', alvo,
    -- 1) horas sem gente: dia × hora com o associar acima do alvo nos últimos 7 dias, e as horas que mais se repetem
    'horas_acima', (select count(*) from public.pedidos_resumo_hora h where h.cidade = cid and h.dia between ini and ult
                     and h.pedidos > 0 and h.soma_associar / nullif(h.n_associar, 0) > alvo),
    -- 0.11.5: os horários do dia que passaram do alvo em 3 dias ou mais (o que mais se repete primeiro)
    'horarios', (select coalesce(jsonb_agg(jsonb_build_object('hora', z.hora, 'dias', z.dias, 'assoc', z.a) order by z.dias desc, z.a desc, z.hora), '[]') from (
                   select h.hora, count(*) filter (where h.soma_associar / nullif(h.n_associar, 0) > alvo) dias,
                          round(sum(h.soma_associar) / nullif(sum(h.n_associar), 0), 2) a
                     from public.pedidos_resumo_hora h where h.cidade = cid and h.dia between ini and ult and h.pedidos > 0
                    group by h.hora) z where z.dias >= 3),
    'horas', coalesce(esc->'horas', '[]'),
    'falta_simult', esc->'servico'->'falta_simult',
    -- 2) pararam | começaram
    'pararam', jsonb_array_length(coalesce(esc->'pararam', '[]')), 'pararam_restricao', pararam_r,
    'pararam_lista', (select coalesce(jsonb_agg(jsonb_build_object('id', p->>'id', 'nome', p->>'nome')), '[]') from jsonb_array_elements(coalesce(esc->'pararam', '[]')) p),
    'comecaram', (nov->>'comecaram')::int,
    -- 3) começam a rodar
    'conversao', nov->'conversao', 'aprove', (esc->'cadastros'->>'meta')::int, 'aguardando', (esc->'cadastros'->>'aguardando')::int,
    'pedir', (esc->'cadastros'->>'pedir')::int, 'faltam', (esc->>'faltam')::int,
    -- 4) associar média e 5) piores horários
    'assoc', (select round(sum(soma_associar) / nullif(sum(n_associar), 0), 2) from public.pedidos_resumo_hora where cidade = cid and dia between ini and ult),
    'assoc_antes', (select round(sum(soma_associar) / nullif(sum(n_associar), 0), 2) from public.pedidos_resumo_hora where cidade = cid and dia between ini - 7 and ini - 1),
    'piores', (select coalesce(jsonb_agg(jsonb_build_object('hora', z.hora, 'assoc', z.a) order by z.a desc), '[]') from (
                 select hora, round(sum(soma_associar) / nullif(sum(n_associar), 0), 2) a from public.pedidos_resumo_hora
                  where cidade = cid and dia between ini and ult group by hora having sum(pedidos) >= 10 and sum(n_associar) > 0
                  order by 2 desc limit 3) z),
    -- 6) ativos
    'ativos', ativos, 'ativos_antes', ativos_ant,
    'por_ativo', round(ped7::numeric / nullif(ativos, 0), 1), 'por_ativo_antes', round(ped_ant::numeric / nullif(ativos_ant, 0), 1),
    -- quadrados do associar (quando 1, 2 e 3 estão vazios)
    'pct_acima', (select round(100.0 * coalesce(sum(pedidos) filter (where soma_associar / nullif(n_associar, 0) > alvo), 0) / nullif(sum(pedidos), 0), 1)
                    from public.pedidos_resumo_hora where cidade = cid and dia between ini and ult),
    'cancel_sem', (select coalesce(sum(n), 0) from public.pedidos_resumo_cancel where cidade = cid and dia between ini and ult and etapa = 'sem_entregador'),
    'at_aceite', (select coalesce(sum(at_aceite), 0) from public.pedidos_resumo where cidade = cid and dia between ini and ult
                    and atraso_min = (select analise_atraso_min from public.parametros_pedidos limit 1)));
end $$;

grant execute on function public.inicio_entregadores(text) to authenticated;

create or replace function public.descartar_pedido(p_entrega_id text, p_motivo text, p_texto text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.pedidos_log; m text; t text := nullif(btrim(coalesce(p_texto, '')), '');
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  m := case p_motivo when 'loja' then 'Demora da loja' when 'rota' then 'Rota com vários pedidos' when 'app' then 'Problema no app'
                     when 'cliente' then 'Problema com o cliente' when 'aceite' then 'Demora para associar'
                     when 'outro' then 'Outro' end;
  if m is null then raise exception 'Escolha o motivo.'; end if;
  if p_motivo = 'outro' and t is null then raise exception 'Escreva o motivo.'; end if;
  if length(coalesce(t, '')) > 400 then raise exception 'O motivo pode ter no máximo 400 caracteres.'; end if;
  select * into p from public.pedidos_log where entrega_id = p_entrega_id for update;
  if p.entrega_id is null then raise exception 'Pedido não encontrado (pode ter sido apagado pelo prazo de guarda).'; end if;
  if p.decisao is not null then
    raise exception 'Este pedido já foi decidido por % em %.', p.decidido_por_nome,
      to_char(p.decidido_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI');
  end if;
  update public.pedidos_log set decisao = 'descartado', motivo = m || coalesce(': ' || t, ''), decidido_por = auth.uid(),
         decidido_por_nome = public.nome_de(auth.uid()), decidido_em = now()
   where entrega_id = p.entrega_id;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.descartar_pedido(text, text, text) to authenticated;

update public.pedidos_log set motivo = replace(motivo, 'Demorou para alguém aceitar', 'Demora para associar')
 where decisao = 'descartado' and motivo like 'Demorou para alguém aceitar%';

notify pgrst, 'reload schema';
