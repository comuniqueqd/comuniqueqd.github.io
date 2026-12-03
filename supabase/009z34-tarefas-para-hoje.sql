-- 009z34 "Tarefas para hoje" (03/12/2026, proposta aprovada pelo usuário)
-- Tela inicial do monitoramento: os casos que mais pesam nos indicadores de cada cidade de que a pessoa é responsável
-- (os entregadores e os parceiros do Tableau vêm de monitor_entregadores e monitor_parceiros, que já existem) e o que
-- veio da equipe. Aqui:
--  - feitos_hoje (o "Feito" de cada item: some da lista do dia e conta como tarefa concluída por quem marcou);
--  - tarefas_hoje(p_cidade): suas cidades, restrições dos últimos 30 dias, parceiros parados de todos os tamanhos,
--    indicadores da cidade (7 dias contra os 7 anteriores e a meta do mês) e o que já foi feito hoje;
--  - marcar_feito_hoje(...): grava o "Feito" e uma tarefa concluída (modo registro) para contar no painel e no placar;
--  - fechar_tratativas_vencidas(): a tratativa pendente de uma restrição que já terminou se resolve sozinha
--    (encerramento de parceria não tem fim e continua esperando alguém). O site chama na rotina de 5 min.
-- Só funções e uma tabela novas; pode rodar de novo.

create table if not exists public.feitos_hoje (
  id bigserial primary key,
  dia date not null default public.hoje_brasilia(),
  cidade text not null,
  grupo text not null,
  chave text not null,
  titulo text,
  por uuid,
  por_nome text,
  atividade_id uuid,
  em timestamptz not null default now(),
  unique (dia, cidade, grupo, chave)
);
alter table public.feitos_hoje enable row level security;
-- a instalação do zero apaga as funções em cascata e leva junto o padrão da coluna: repõe sempre
alter table public.feitos_hoje alter column dia set default public.hoje_brasilia();

create or replace function public.tarefas_hoje(p_cidade text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.papel := public.exigir_bloq('moderador', 'monitorador');
        minhas jsonb; cid text; ref date; lim integer; vmes date;
begin
  select coalesce(jsonb_agg(c.nome order by c.nome), '[]') into minhas
    from public.cidades c where c.ativa is not false and public.responsavel_cidade_email(c.nome) = public.meu_email();
  cid := coalesce(p_cidade, minhas->>0);
  if cid is null then return jsonb_build_object('cidades', minhas, 'cidade', null); end if;
  if not minhas ? cid and p <> 'moderador' then raise exception 'Esta cidade não é sua.' using errcode = '42501'; end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  select max(dia) into ref from public.pedidos_dia where cidade = cid and pedidos > 0;
  vmes := date_trunc('month', coalesce(ref, public.hoje_brasilia()))::date;
  return jsonb_build_object(
    'cidades', minhas, 'cidade', cid, 'ate', ref,
    'feitos', coalesce((select jsonb_agg(jsonb_build_object('grupo', f.grupo, 'chave', f.chave, 'por', f.por_nome))
                         from public.feitos_hoje f where f.dia = public.hoje_brasilia() and f.cidade = cid), '[]'),
    -- restrições (sem as leves) dos últimos 30 dias, por entregador
    'restricoes', coalesce((with g as (
          select lower(b.id_app) k, min(b.id_app) id, max(b.nome_entregador) nome, count(*) n, max(b.inicio) ultima,
                 bool_or(public.situacao_bloqueio(b) = 'bloqueado') agora, max(b.fim) filter (where public.situacao_bloqueio(b) = 'bloqueado') fim
            from public.bloqueios b
           where b.cidade = cid and not coalesce(b.leve, false) and b.inicio >= now() - interval '30 days' and b.id_app is not null
           group by 1 order by count(*) desc, max(b.inicio) desc limit 3)
        select jsonb_agg(jsonb_build_object('id_app', g.id, 'nome', g.nome, 'n', g.n, 'ultima', g.ultima, 'agora', g.agora, 'fim', g.fim,
                 'infracoes', (select jsonb_agg(jsonb_build_object('infracao', i.infracao, 'n', i.n) order by i.n desc, i.infracao)
                                 from (select b2.infracao, count(*) n from public.bloqueios b2
                                        where lower(b2.id_app) = g.k and b2.cidade = cid and not coalesce(b2.leve, false)
                                          and b2.inicio >= now() - interval '30 days' group by 1) i)) order by g.n desc, g.ultima desc)
          from g), '[]'),
    -- parceiros parados de todos os tamanhos: 3+ dias sem pedido até o último dia enviado, com pedido nas 4 semanas antes
    'parados', case when ref is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('loja', l.loja, 'cidade', cid,
                 'dias', ref - l.ultimo, 'ultimo', l.ultimo, 'n28', l.n28, 'media_dia', round(l.n28::numeric / 28, 1)) order by ref - l.ultimo, l.n28 desc, l.loja)
          from (select loja, max(dia) ultimo, sum(pedidos) filter (where dia > ref - 35) n28 from public.pedidos_resumo
                 where cidade = cid and loja <> 'Sem loja' and dia between ref - 41 and ref and atraso_min = lim group by 1) l
         where ref - l.ultimo >= 3 and l.n28 >= 3), '[]') end,
    'indicadores', case when ref is null then null else (with
        w as (select sum(pedidos) filter (where dia > ref - 7) p1, sum(atraso) filter (where dia > ref - 7) a1,
                     sum(pedidos) filter (where dia <= ref - 7) p0, sum(atraso) filter (where dia <= ref - 7) a0,
                     sum(soma_associar) filter (where dia > ref - 7) / nullif(sum(n_associar) filter (where dia > ref - 7), 0) as1,
                     sum(soma_associar) filter (where dia <= ref - 7) / nullif(sum(n_associar) filter (where dia <= ref - 7), 0) as0,
                     sum(at_entregador) filter (where dia > ref - 7) ent, sum(at_rota) filter (where dia > ref - 7) rota,
                     sum(at_loja) filter (where dia > ref - 7) loja, sum(at_aceite) filter (where dia > ref - 7) aceite,
                     sum(at_outras) filter (where dia > ref - 7) outras
                from public.pedidos_resumo where cidade = cid and dia between ref - 13 and ref and atraso_min = lim),
        cn as (select sum(cancelados) filter (where dia > ref - 7) c1, sum(pedidos + cancelados) filter (where dia > ref - 7) t1,
                      sum(cancelados) filter (where dia <= ref - 7) c0, sum(pedidos + cancelados) filter (where dia <= ref - 7) t0
                 from public.pedidos_dia where cidade = cid and dia between ref - 13 and ref),
        hr as (select extract(dow from dia)::int dow, hora, sum(pedidos) n, sum(atraso) a from public.pedidos_resumo
                where cidade = cid and dia > ref - 7 and atraso_min = lim group by 1, 2 having sum(pedidos) >= 15
                order by sum(atraso)::numeric / sum(pedidos) desc, sum(pedidos) desc limit 1),
        ba as (select bairro, sum(soma_associar) / nullif(sum(n_associar), 0) assoc, sum(n_associar) n from public.pedidos_resumo_bairro
                where cidade = cid and dia > ref - 7 and atraso_min = lim and bairro is not null group by 1 having sum(n_associar) >= 10
                order by 2 desc limit 1)
      select jsonb_build_object(
        'entregas', w.p1, 'entregas_antes', w.p0,
        'sla', round(100 - w.a1::numeric * 100 / nullif(w.p1, 0), 1), 'sla_antes', round(100 - w.a0::numeric * 100 / nullif(w.p0, 0), 1),
        'canc', round(cn.c1::numeric * 100 / nullif(cn.t1, 0), 1), 'canc_antes', round(cn.c0::numeric * 100 / nullif(cn.t0, 0), 1),
        'assoc', round(w.as1, 1), 'assoc_antes', round(w.as0, 1),
        'meta_tempo', coalesce((select tempo_pct from public.metas_cidade where cidade = cid and mes = vmes), (select tempo_pct from public.metas_mes m where m.mes = vmes)),
        'meta_canc', coalesce((select canc_pct from public.metas_cidade where cidade = cid and mes = vmes), (select canc_pct from public.metas_mes m where m.mes = vmes)),
        'causas', (select jsonb_agg(jsonb_build_object('causa', k, 'n', v, 'pontos', round(v::numeric * 100 / nullif(w.p1, 0), 2)) order by v desc)
                     from (values ('rota', w.rota), ('entregador', w.ent), ('loja', w.loja), ('aceite', w.aceite), ('outras', w.outras)) c(k, v) where v > 0),
        'pior_hora', (select jsonb_build_object('dow', dow, 'hora', hora, 'pedidos', n, 'pct', round(a::numeric * 100 / n, 1)) from hr),
        'pior_bairro', (select jsonb_build_object('bairro', bairro, 'assoc', round(assoc, 1)) from ba))
      from w, cn) end);
end $$;

create or replace function public.marcar_feito_hoje(p_cidade text, p_grupo text, p_chave text, p_titulo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.papel := public.exigir_bloq('moderador', 'monitorador');
        quem text := public.nome_de(auth.uid()); f public.feitos_hoje; aid uuid; t text;
begin
  if coalesce(p_cidade, '') = '' or coalesce(p_grupo, '') = '' or coalesce(p_chave, '') = '' then raise exception 'Faltou dizer o que foi feito.'; end if;
  select * into f from public.feitos_hoje where dia = public.hoje_brasilia() and cidade = p_cidade and grupo = p_grupo and chave = p_chave;
  if f.id is not null then raise exception 'Já foi marcado hoje por %.', coalesce(f.por_nome, 'outra pessoa'); end if;
  t := left(coalesce(nullif(btrim(p_titulo), ''), p_chave), 200);
  insert into public.atividades (titulo, criada_por, criada_por_nome, status, aceita_por, aceita_por_nome, aceita_em,
                                 concluida_por, concluida_por_nome, concluida_em, tipo, campos, cidade, modo)
  values (t, auth.uid(), quem, 'concluida', auth.uid(), quem, now(), auth.uid(), quem, now(), 'livre', '{}', p_cidade, 'registro')
  returning id into aid;
  insert into public.feitos_hoje (dia, cidade, grupo, chave, titulo, por, por_nome, atividade_id)
  values (public.hoje_brasilia(), p_cidade, p_grupo, p_chave, t, auth.uid(), quem, aid)
  returning * into f;
  return jsonb_build_object('id', f.id, 'atividade_id', aid);
end $$;

create or replace function public.fechar_tratativas_vencidas()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  with v as (
    update public.tarefas t set status = 'concluida', concluida_em = now(),
           nota = 'Resolvida sozinha: a restrição terminou em ' || to_char(b.fim at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || '.'
      from public.bloqueios b
     where t.bloqueio_id = b.id and t.status = 'pendente' and t.tipo in ('tratativa', 'leves_acumuladas')
       and b.horas is not null and public.situacao_bloqueio(b) in ('liberado', 'liberado_antes')
    returning t.id)
  select count(*) into n from v;
  return n;
end $$;

grant execute on function public.tarefas_hoje(text) to authenticated;
grant execute on function public.marcar_feito_hoje(text, text, text, text) to authenticated;
grant execute on function public.fechar_tratativas_vencidas() to authenticated;
