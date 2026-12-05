-- 009z35 "Ajustes da tela inicial" (03/12/2026, proposta aprovada pelo usuário)
--  - tarefas_hoje: o moderador vê todas as cidades (devolve 'todas'; sem cidade própria, abre na cidade com mais
--    entregas nos últimos 7 dias); o monitorador continua só com as cidades dele. Corpo inteiro.
--  - atividades da equipe (automaticas) não têm prazo: fecham sozinhas ao bater a meta. Gatilho que zera o prazo
--    ao criar ou mudar, e as abertas de hoje ficam sem prazo (não contam como atrasadas).
-- Pode rodar de novo.

create or replace function public.tarefas_hoje(p_cidade text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.papel := public.exigir_bloq('moderador', 'monitorador');
        minhas jsonb; todas jsonb; cid text; ref date; lim integer; vmes date;
begin
  select coalesce(jsonb_agg(c.nome order by c.nome), '[]') into minhas
    from public.cidades c where c.ativa is not false and public.responsavel_cidade_email(c.nome) = public.meu_email();
  -- 009z35: o moderador vê todas as cidades (as dele em pílulas, as outras num seletor); sem cidade própria, abre na de mais entregas
  if p = 'moderador' then
    select coalesce(jsonb_agg(c.nome order by c.nome), '[]') into todas from public.cidades c where c.ativa is not false;
  end if;
  cid := coalesce(p_cidade, minhas->>0);
  if cid is null and p = 'moderador' then
    select d.cidade into cid from public.pedidos_dia d
     where d.dia > public.hoje_brasilia() - 8 and d.cidade in (select c.nome from public.cidades c where c.ativa is not false)
     group by 1 order by sum(d.pedidos) desc limit 1;
    cid := coalesce(cid, todas->>0);
  end if;
  if cid is null then return jsonb_build_object('cidades', minhas, 'todas', todas, 'cidade', null); end if;
  if not minhas ? cid and p <> 'moderador' then raise exception 'Esta cidade não é sua.' using errcode = '42501'; end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  select max(dia) into ref from public.pedidos_dia where cidade = cid and pedidos > 0;
  vmes := date_trunc('month', coalesce(ref, public.hoje_brasilia()))::date;
  return jsonb_build_object(
    'cidades', minhas, 'todas', todas, 'cidade', cid, 'ate', ref,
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


create or replace function public.atividade_equipe_sem_prazo()
returns trigger language plpgsql as $$
begin
  if new.automatica then new.prazo := null; new.prazo_avisado_em := null; end if;
  return new;
end $$;
drop trigger if exists aaf_equipe_sem_prazo on public.atividades;
create trigger aaf_equipe_sem_prazo before insert or update of prazo, automatica on public.atividades
  for each row execute function public.atividade_equipe_sem_prazo();
update public.atividades set prazo = null where automatica and prazo is not null;

grant execute on function public.tarefas_hoje(text) to authenticated;
revoke execute on function public.atividade_equipe_sem_prazo() from public, anon, authenticated;
