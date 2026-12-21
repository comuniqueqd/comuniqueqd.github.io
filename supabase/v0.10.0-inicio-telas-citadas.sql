-- 0.10.0 "Tela inicial que leva às telas certas" (spec docs/specs/inicio-ficha-calendario.md, aprovada em 21/12/2026).
-- Só funções novas; pode rodar de novo.
--   inicio_entregadores(p_cidade): tudo o que o quadro "Entregadores novos" da tela inicial precisa, num pedido só,
--     no período da tela inicial (últimos 7 dias até o último dia com dados da cidade).
--   entregadores_pararam(p_cidade): quem parou de entregar, com a última entrega, quantos dias rodava por semana antes,
--     se parou depois de uma restrição e se já tem contato pedido.
--   entregadores_ativos_semana(p_cidade): dias que cada entregador rodou nos últimos 7 dias.
--   parceiros_contexto(p_cidade): último contato ou acordo de cada parceiro e se o bairro dele está com demora para associar.
--   cidade_associar(p_cidade, p_de, p_ate): mapa dia da semana × hora do tempo até associar, com entregadores ao mesmo
--     tempo × quantos precisava.

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.inicio_entregadores(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); ult date; ini date; esc jsonb; ent jsonb; nov jsonb;
        alvo numeric; ped7 int; ped_ant int; ativos int; ativos_ant int; pararam_r int;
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
  ativos := (nov->>'ativos')::int; ativos_ant := (nov->>'ativos_antes')::int;
  ped7 := (select coalesce(sum(pedidos), 0) from public.pedidos_resumo_hora where cidade = cid and dia between ult - 13 and ult);
  ped_ant := (select coalesce(sum(pedidos), 0) from public.pedidos_resumo_hora where cidade = cid and dia between ult - 27 and ult - 14);
  -- parou depois de uma restrição: teve restrição (não leve) entre 3 dias antes da última entrega e hoje
  pararam_r := (select count(*) from jsonb_array_elements(coalesce(esc->'pararam', '[]')) p
                 where exists (select 1 from public.bloqueios b join public.infracoes i on i.id = b.infracao_id
                                where lower(b.id_app) = lower(p->>'id') and not coalesce(i.leve, false)
                                  and b.inicio::date >= (p->>'ultima')::date - 3));
  return jsonb_build_object('cidade', cid, 'de', ini, 'ate', ult, 'alvo', alvo,
    -- 1) horas sem gente: dia × hora com o associar acima do alvo nos últimos 7 dias, e as horas que mais se repetem
    'horas_acima', (select count(*) from public.pedidos_resumo_hora h where h.cidade = cid and h.dia between ini and ult
                     and h.pedidos > 0 and h.soma_associar / nullif(h.n_associar, 0) > alvo),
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
    -- quadrados de aceite (quando 1, 2 e 3 estão vazios)
    'pct_acima', (select round(100.0 * coalesce(sum(pedidos) filter (where soma_associar / nullif(n_associar, 0) > alvo), 0) / nullif(sum(pedidos), 0), 1)
                    from public.pedidos_resumo_hora where cidade = cid and dia between ini and ult),
    'cancel_sem', (select coalesce(sum(n), 0) from public.pedidos_resumo_cancel where cidade = cid and dia between ini and ult and etapa = 'sem_entregador'),
    'at_aceite', (select coalesce(sum(at_aceite), 0) from public.pedidos_resumo where cidade = cid and dia between ini and ult
                    and atraso_min = (select analise_atraso_min from public.parametros_pedidos limit 1)));
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.entregadores_pararam(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); ult date;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) then return '[]'::jsonb; end if;
  ult := (select max(dia) from public.pedidos_resumo_entregador where cidade = cid);
  return (select coalesce(jsonb_agg(z.j order by z.ultima desc, z.entregas desc), '[]') from (
    select max(e.dia) ultima, sum(e.pedidos) entregas,
           jsonb_build_object('id', max(e.entregador_id), 'nome', coalesce(public.nome_do_id(lower(max(e.entregador_id))), max(e.nome)),
             'ultima', max(e.dia), 'dias', ult - max(e.dia), 'entregas', sum(e.pedidos),
             'dias_semana', round(count(distinct e.dia) / 2.0, 1),
             'sla', round(100 - 100.0 * sum(e.atraso) / nullif(sum(e.pedidos), 0)),
             'restricao', exists (select 1 from public.bloqueios b join public.infracoes i on i.id = b.infracao_id
                                   where lower(b.id_app) = lower(max(e.entregador_id)) and not coalesce(i.leve, false)
                                     and b.inicio::date >= max(e.dia) - 3),
             'contato', (select jsonb_build_object('id', a.id, 'por', coalesce(a.aceita_por_nome, a.criada_por_nome)) from public.atividades a
                          where a.tipo = 'contato_entregador' and a.status in ('aberta', 'aceita')
                            and lower(a.campos->>'id_app') = lower(max(e.entregador_id)) order by a.criada_em desc limit 1)) j
      from public.pedidos_resumo_entregador e
     where e.cidade = cid and e.chave not like '?%' and e.dia > ult - 28
     group by e.chave having max(e.dia) <= ult - 14) z);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.entregadores_ativos_semana(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); ult date;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) then return '[]'::jsonb; end if;
  ult := (select max(dia) from public.pedidos_resumo_entregador where cidade = cid);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'nome', coalesce(public.nome_do_id(lower(z.id)), z.nome), 'dias', z.d,
             'entregas', z.p, 'sla', round(100 - 100.0 * z.a / nullif(z.p, 0))) order by z.d desc, z.p desc), '[]') from (
    select max(e.entregador_id) id, max(e.nome) nome, count(distinct e.dia) d, sum(e.pedidos) p, sum(e.atraso) a from public.pedidos_resumo_entregador e
     where e.cidade = cid and e.chave not like '?%' and e.dia between ult - 6 and ult group by e.chave) z where z.id is not null);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.parceiros_contexto(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := nullif(upper(btrim(coalesce(p_cidade, ''))), ''); alvo numeric; ult date;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  select coalesce(pm.assoc_alvo, 1.5) into alvo from public.parametros_monitor pm where pm.unico;
  alvo := coalesce(alvo, 1.5);
  return jsonb_build_object(
    -- último acordo por estabelecimento (nome normalizado) e cidade
    'acordos', (select coalesce(jsonb_object_agg(z.k, z.j), '{}') from (
        select distinct on (ac.cidade, public.nome_bairro_norm(ac.estabelecimento))
               ac.cidade || '|' || public.nome_bairro_norm(ac.estabelecimento) k,
               jsonb_build_object('em', ac.criado_em, 'vence', ac.vence_em, 'ajustado', ac.ajustado_em is not null) j
          from public.acordos ac where (cid is null or ac.cidade = cid)
         order by ac.cidade, public.nome_bairro_norm(ac.estabelecimento), ac.criado_em desc) z),
    -- tarefa de contato com estabelecimento aberta (pelo nome no campo do estabelecimento)
    'contatos', (select coalesce(jsonb_object_agg(z.k, z.j), '{}') from (
        select distinct on (a.cidade, public.nome_bairro_norm(a.campos->>'contato'))
               a.cidade || '|' || public.nome_bairro_norm(a.campos->>'contato') k,
               jsonb_build_object('id', a.id, 'por', coalesce(a.aceita_por_nome, a.criada_por_nome), 'em', a.criada_em) j
          from public.atividades a
         where a.tipo = 'fazer_contato' and a.status in ('aberta', 'aceita') and a.campos->>'contato' is not null
           and (cid is null or a.cidade = cid)
         order by a.cidade, public.nome_bairro_norm(a.campos->>'contato'), a.criada_em desc) z),
    -- bairros com demora para associar nos últimos 7 dias com dados (acima do alvo)
    'bairros_demora', (select coalesce(jsonb_agg(z.k), '[]') from (
        select b.cidade || '|' || b.bairro k from public.pedidos_resumo_bairro b
         where (cid is null or b.cidade = cid) and b.cidade in (select cm_.nome from public.cidades cm_)
           and b.dia > (select max(dia) from public.pedidos_resumo_bairro x where x.cidade = b.cidade) - 7
         group by b.cidade, b.bairro having sum(b.pedidos) >= 10
            and sum(b.soma_associar) / nullif(sum(b.n_associar), 0) > alvo) z),
    -- bairro principal de cada loja (onde ela mais entregou nos últimos 28 dias com dados)
    'loja_bairro', (select coalesce(jsonb_object_agg(z.k, z.bairro), '{}') from (
        select distinct on (b.cidade, public.nome_bairro_norm(l.key)) b.cidade || '|' || public.nome_bairro_norm(l.key) k, b.bairro
          from public.pedidos_resumo_bairro b cross join lateral jsonb_each_text(b.lojas) l
         where (cid is null or b.cidade = cid) and b.dia > public.hoje_brasilia() - 35
         group by b.cidade, b.bairro, l.key
         order by b.cidade, public.nome_bairro_norm(l.key), sum(l.value::numeric) desc) z));
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.cidade_associar(p_cidade text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); alvo numeric;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) then return null; end if;
  select coalesce(pm.assoc_alvo, 1.5) into alvo from public.parametros_monitor pm where pm.unico;
  alvo := coalesce(alvo, 1.5);
  return jsonb_build_object('alvo', alvo, 'celulas', (select coalesce(jsonb_agg(jsonb_build_object(
      'dow', z.dow, 'hora', z.hora, 'pedidos', z.ped, 'assoc', z.a, 'entregadores', z.ent,
      'precisa', public.ent_suficientes(round(z.ped::numeric / nullif(z.dias, 0)))) order by z.dow, z.hora), '[]') from (
      select extract(isodow from h.dia)::int dow, h.hora, sum(h.pedidos) ped, count(distinct h.dia) dias,
             round(sum(h.soma_associar) / nullif(sum(h.n_associar), 0), 2) a,
             round(avg(h.entregadores), 1) ent
        from public.pedidos_resumo_hora h
       where h.cidade = cid and h.dia between p_de and p_ate and h.pedidos > 0
       group by 1, 2) z));
end $$;

-- ---------------------------------------------------------------------------------------------------------------
grant execute on function public.inicio_entregadores(text), public.entregadores_pararam(text), public.entregadores_ativos_semana(text),
  public.parceiros_contexto(text), public.cidade_associar(text, date, date) to authenticated;
