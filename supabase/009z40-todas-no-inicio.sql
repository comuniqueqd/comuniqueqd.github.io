-- 009z40 "Todas as cidades na tela inicial" (05/12/2026, pedido do usuário)
-- Tarefas para hoje ganha a opção "Todas as cidades" (as da Regras de equipe somadas):
--  - tarefas_hoje('*'): restrições, parceiros parados e "Como está" de todas as cidades; meta geral; 'tudo' = verdadeiro
--    (corpo inteiro, a partir do da 009z38);
--  - os casos marcados (Vi/Resolvido) em "Todas as cidades" ficam com a cidade '*': somem do dia em todas as telas;
--  - marcar_feito_hoje: a tarefa concluída de um caso marcado em "Todas as cidades" fica sem cidade (corpo inteiro).
-- Pode rodar de novo.

create or replace function public.tarefas_hoje(p_cidade text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.papel := public.exigir_bloq('moderador', 'monitorador');
        minhas jsonb; subs jsonb; todas jsonb; cid text; cs text[]; ref date; lim integer; vmes date; tudo boolean := p_cidade = '*';
begin
  -- 009z38: as cidades da pessoa = responsável ou sub-responsável
  select coalesce(jsonb_agg(c.nome order by c.nome), '[]') into minhas
    from public.cidades c where c.ativa is not false and public.cidade_e_minha(c.nome);
  select coalesce(jsonb_agg(s.cidade order by s.cidade), '[]') into subs
    from public.cidades_sub s join public.cidades c on c.nome = s.cidade
   where s.email = public.meu_email() and c.ativa is not false and public.responsavel_cidade_email(c.nome) is distinct from public.meu_email();
  -- 009z38: monitorador e moderador escolhem qualquer cidade (as deles em pílulas, as outras num seletor)
  select coalesce(jsonb_agg(c.nome order by c.nome), '[]') into todas from public.cidades c where c.ativa is not false;
  -- 009z40: '*' = todas as cidades da Regras de equipe somadas
  cid := case when tudo then '*' else coalesce(p_cidade, minhas->>0) end;
  if cid is null then
    select d.cidade into cid from public.pedidos_dia d
     where d.dia > public.hoje_brasilia() - 8 and d.cidade in (select c.nome from public.cidades c where c.ativa is not false)
     group by 1 order by sum(d.pedidos) desc limit 1;
    cid := coalesce(cid, todas->>0);
  end if;
  if cid is null then return jsonb_build_object('cidades', minhas, 'subs', subs, 'todas', todas, 'cidade', null); end if;
  if not tudo and not exists (select 1 from public.cidades c where c.nome = cid) then raise exception 'Cidade não encontrada.'; end if;
  cs := case when tudo then array(select c.nome from public.cidades c where c.ativa is not false) else array[cid] end;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  select max(dia) into ref from public.pedidos_dia where cidade = any(cs) and pedidos > 0;
  vmes := date_trunc('month', coalesce(ref, public.hoje_brasilia()))::date;
  return jsonb_build_object(
    'cidades', minhas, 'subs', subs, 'todas', todas, 'cidade', cid, 'tudo', tudo, 'ate', ref,
    'feitos', coalesce((select jsonb_agg(jsonb_build_object('grupo', f.grupo, 'chave', f.chave, 'por', f.por_nome, 'resultado', f.resultado))
                         from public.feitos_hoje f where f.dia = public.hoje_brasilia() and (tudo or f.cidade in (cid, '*'))), '[]'),
    'restricoes', coalesce((with g as (
          select lower(b.id_app) k, min(b.id_app) id, max(b.nome_entregador) nome, count(*) n, max(b.inicio) ultima,
                 bool_or(public.situacao_bloqueio(b) = 'bloqueado') agora, max(b.fim) filter (where public.situacao_bloqueio(b) = 'bloqueado') fim
            from public.bloqueios b
           where b.cidade = any(cs) and not coalesce(b.leve, false) and b.inicio >= now() - interval '30 days' and b.id_app is not null
           group by 1 order by count(*) desc, max(b.inicio) desc limit 3)
        select jsonb_agg(jsonb_build_object('id_app', g.id, 'nome', g.nome, 'n', g.n, 'ultima', g.ultima, 'agora', g.agora, 'fim', g.fim,
                 'infracoes', (select jsonb_agg(jsonb_build_object('infracao', i.infracao, 'n', i.n) order by i.n desc, i.infracao)
                                 from (select b2.infracao, count(*) n from public.bloqueios b2
                                        where lower(b2.id_app) = g.k and b2.cidade = any(cs) and not coalesce(b2.leve, false)
                                          and b2.inicio >= now() - interval '30 days' group by 1) i)) order by g.n desc, g.ultima desc)
          from g), '[]'),
    'parados', case when ref is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('loja', l.loja, 'cidade', l.cidade,
                 'dias', ref - l.ultimo, 'ultimo', l.ultimo, 'n28', l.n28, 'media_dia', round(l.n28::numeric / 28, 1)) order by ref - l.ultimo, l.n28 desc, l.loja)
          from (select cidade, loja, max(dia) ultimo, sum(pedidos) filter (where dia > ref - 35) n28 from public.pedidos_resumo
                 where cidade = any(cs) and loja <> 'Sem loja' and dia between ref - 41 and ref and atraso_min = lim group by 1, 2) l
         where ref - l.ultimo >= 3 and l.n28 >= 3), '[]') end,
    'indicadores', case when ref is null then null else (with
        w as (select sum(pedidos) filter (where dia > ref - 7) p1, sum(atraso) filter (where dia > ref - 7) a1,
                     sum(pedidos) filter (where dia <= ref - 7) p0, sum(atraso) filter (where dia <= ref - 7) a0,
                     sum(soma_associar) filter (where dia > ref - 7) / nullif(sum(n_associar) filter (where dia > ref - 7), 0) as1,
                     sum(soma_associar) filter (where dia <= ref - 7) / nullif(sum(n_associar) filter (where dia <= ref - 7), 0) as0,
                     sum(at_entregador) filter (where dia > ref - 7) ent, sum(at_rota) filter (where dia > ref - 7) rota,
                     sum(at_loja) filter (where dia > ref - 7) loja, sum(at_aceite) filter (where dia > ref - 7) aceite,
                     sum(at_outras) filter (where dia > ref - 7) outras
                from public.pedidos_resumo where cidade = any(cs) and dia between ref - 13 and ref and atraso_min = lim),
        cn as (select sum(cancelados) filter (where dia > ref - 7) c1, sum(pedidos + cancelados) filter (where dia > ref - 7) t1,
                      sum(cancelados) filter (where dia <= ref - 7) c0, sum(pedidos + cancelados) filter (where dia <= ref - 7) t0
                 from public.pedidos_dia where cidade = any(cs) and dia between ref - 13 and ref),
        hr as (select extract(dow from dia)::int dow, hora, sum(pedidos) n, sum(atraso) a from public.pedidos_resumo
                where cidade = any(cs) and dia > ref - 7 and atraso_min = lim group by 1, 2 having sum(pedidos) >= 15
                order by sum(atraso)::numeric / sum(pedidos) desc, sum(pedidos) desc limit 1),
        ba as (select bairro, sum(soma_associar) / nullif(sum(n_associar), 0) assoc, sum(n_associar) n from public.pedidos_resumo_bairro
                where cidade = any(cs) and dia > ref - 7 and atraso_min = lim and bairro is not null group by 1 having sum(n_associar) >= 10
                order by 2 desc limit 1)
      select jsonb_build_object(
        'entregas', w.p1, 'entregas_antes', w.p0,
        'sla', round(100 - w.a1::numeric * 100 / nullif(w.p1, 0), 1), 'sla_antes', round(100 - w.a0::numeric * 100 / nullif(w.p0, 0), 1),
        'canc', round(cn.c1::numeric * 100 / nullif(cn.t1, 0), 1), 'canc_antes', round(cn.c0::numeric * 100 / nullif(cn.t0, 0), 1),
        'assoc', round(w.as1, 1), 'assoc_antes', round(w.as0, 1),
        'meta_tempo', coalesce((select tempo_pct from public.metas_cidade where not tudo and cidade = cid and mes = vmes), (select tempo_pct from public.metas_mes m where m.mes = vmes)),
        'meta_canc', coalesce((select canc_pct from public.metas_cidade where not tudo and cidade = cid and mes = vmes), (select canc_pct from public.metas_mes m where m.mes = vmes)),
        'causas', (select jsonb_agg(jsonb_build_object('causa', k, 'n', v, 'pontos', round(v::numeric * 100 / nullif(w.p1, 0), 2)) order by v desc)
                     from (values ('rota', w.rota), ('entregador', w.ent), ('loja', w.loja), ('aceite', w.aceite), ('outras', w.outras)) c(k, v) where v > 0),
        'pior_hora', (select jsonb_build_object('dow', dow, 'hora', hora, 'pedidos', n, 'pct', round(a::numeric * 100 / n, 1)) from hr),
        'pior_bairro', (select jsonb_build_object('bairro', bairro, 'assoc', round(assoc, 1)) from ba))
      from w, cn) end);
end $$;


create or replace function public.marcar_feito_hoje(p_cidade text, p_grupo text, p_chave text, p_titulo text, p_resultado text default 'resolvido')
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.papel := public.exigir_bloq('moderador', 'monitorador');
        quem text := public.nome_de(auth.uid()); f public.feitos_hoje; aid uuid; t text;
        res text := coalesce(nullif(btrim(p_resultado), ''), 'resolvido');
begin
  if coalesce(p_cidade, '') = '' or coalesce(p_grupo, '') = '' or coalesce(p_chave, '') = '' then raise exception 'Faltou dizer o que foi feito.'; end if;
  if res not in ('resolvido', 'vi') then raise exception 'Escolha Vi ou Resolvido.'; end if;
  select * into f from public.feitos_hoje where dia = public.hoje_brasilia() and cidade = p_cidade and grupo = p_grupo and chave = p_chave;
  if f.id is not null then
    raise exception 'Já foi marcado hoje por % (%).', coalesce(f.por_nome, 'outra pessoa'), case when f.resultado = 'vi' then 'visto' else 'resolvido' end;
  end if;
  t := left(coalesce(nullif(btrim(p_titulo), ''), p_chave), 200);
  if res = 'resolvido' then
    insert into public.atividades (titulo, criada_por, criada_por_nome, status, aceita_por, aceita_por_nome, aceita_em,
                                   concluida_por, concluida_por_nome, concluida_em, tipo, campos, cidade, modo)
    values (t, auth.uid(), quem, 'concluida', auth.uid(), quem, now(), auth.uid(), quem, now(), 'livre', '{}', nullif(p_cidade, '*'), 'registro')
    returning id into aid;
  end if;
  insert into public.feitos_hoje (dia, cidade, grupo, chave, titulo, por, por_nome, atividade_id, resultado)
  values (public.hoje_brasilia(), p_cidade, p_grupo, p_chave, t, auth.uid(), quem, aid, res)
  returning * into f;
  return jsonb_build_object('id', f.id, 'atividade_id', aid, 'resultado', res);
end $$;

grant execute on function public.tarefas_hoje(text) to authenticated;
grant execute on function public.marcar_feito_hoje(text, text, text, text, text) to authenticated;
notify pgrst, 'reload schema';
