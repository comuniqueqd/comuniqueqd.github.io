-- 0.11.4 "Todas as cidades e De onde vem" (prévia aprovada pelo usuário em 21/12/2026)
-- Aba Cidade do Monitoramento:
--  1. p_cidade = '*' (Todas as cidades = as da Regras de equipe somadas) em monitor_cidade, monitor_cidade_causas,
--     monitor_cidade_dias, monitor_cidade_mapa_mes e cidade_associar (corpos inteiros). Com uma cidade, o resultado é o
--     mesmo de antes. Em Todas, monitor_cidade devolve também por_cidade (as mais longe da meta primeiro) e a cidade de
--     cada bairro e loja; os entregadores e o "precisava de" de cidade_associar somam as cidades.
--  2. monitor_cidade_origens (nova): o quadro "De onde vem". Uma linha por cidade (em Todas) ou por parceiro (com uma
--     cidade): atrasos por causa e cancelados por etapa, no período ou num só dia da semana × hora, e o que mais subiu
--     em relação ao período anterior.
-- Só leitura: não cria tabela nem mexe em dados. Pode rodar de novo.

-- '*' = as cidades da Regras de equipe; uma cidade de fora ou nula = nulo. Interna.
create or replace function public.cidades_do_filtro(p_cidade text)
returns text[] language sql stable security definer set search_path = public as $$
  select case when p_cidade = '*' then (select array_agg(c.nome) from public.cidades c)
              else (select array[c.nome] from public.cidades c where c.nome = p_cidade) end
$$;

create or replace function public.monitor_cidade(p_cidade text default null, p_de date default null, p_ate date default null,
  p_comparar text default 'anterior', p_min integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text; cids text[]; todas boolean; ate date; de date; cde date; cate date; lim integer; mes_meta date;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  cid := coalesce(p_cidade, (select cidade from public.pedidos_dia where pedidos > 0 and cidade in (select c.nome from public.cidades c)
                              group by 1 order by sum(pedidos) desc limit 1));
  cids := public.cidades_do_filtro(cid);
  if cids is null then return jsonb_build_object('vazio', true, 'cidades', '[]'::jsonb); end if;
  todas := cid = '*';
  if todas then ate := coalesce(p_ate, (select max(dia) from public.pedidos_dia where pedidos > 0 and cidade = any(cids)));
  else ate := coalesce(p_ate, (select max(dia) from public.pedidos_resumo where cidade = cid)); end if;
  if todas and ate is null then return jsonb_build_object('vazio', true, 'cidades', '[]'::jsonb); end if;
  de := coalesce(p_de, ate - 29);
  if ate < de then raise exception 'Período inválido.'; end if;
  if coalesce(p_comparar, 'anterior') = 'mes' then cde := (de - interval '1 month')::date; cate := (ate - interval '1 month')::date;
  else cate := de - 1; cde := de - (ate - de + 1); end if;
  mes_meta := date_trunc('month', ate)::date;
  return (with
    -- cada resumo é lido uma vez por período, já somado; o resto sai daqui
    -- (por loja e por dia da semana × hora na mesma leitura: mapa = verdadeiro nas linhas do mapa)
    rm as materialized (select grouping(cidade) = 1 mapa, cidade, loja, extract(dow from dia)::int dow, hora, sum(pedidos) pedidos, sum(atraso) atraso,
                 sum(soma_associar) s_as, sum(n_associar) n_as, sum(soma_total) s_to, sum(n_total) n_to, sum(soma_espera) s_es, sum(n_espera) n_es,
                 sum(at_entregador) e, sum(at_loja) lj, sum(at_aceite) ac, sum(at_rota) ro, sum(at_outras) ou
            from public.pedidos_resumo where cidade = any(cids) and dia between de and ate
           group by grouping sets ((cidade, loja), (extract(dow from dia)::int, hora))),
    ra as (select * from rm where not mapa),
    rc as materialized (select cidade, loja, sum(pedidos) pedidos, sum(atraso) atraso, sum(soma_associar) s_as, sum(n_associar) n_as,
                 sum(soma_total) s_to, sum(n_total) n_to
            from public.pedidos_resumo where cidade = any(cids) and dia between cde and cate group by 1, 2),
    ca as materialized (select cidade, bairro, extract(dow from dia)::int dow, hora, etapa, sum(n) n
            from public.pedidos_resumo_cancel where cidade = any(cids) and dia between de and ate group by 1, 2, 3, 4, 5),
    b as (select cidade, bairro, sum(pedidos) pedidos, sum(atraso) atraso, sum(soma_associar) / nullif(sum(n_associar), 0) assoc,
                 sum(soma_total) / nullif(sum(n_total), 0) total
            from public.pedidos_resumo_bairro where cidade = any(cids) and dia between de and ate group by 1, 2),
    bc as (select cidade, bairro, sum(soma_associar) / nullif(sum(n_associar), 0) assoc, sum(soma_total) / nullif(sum(n_total), 0) total
             from public.pedidos_resumo_bairro where cidade = any(cids) and dia between cde and cate group by 1, 2),
    bl as (select cidade, bairro, jsonb_agg(k order by v desc, k) lojas from (
             select z.*, row_number() over (partition by cidade, bairro order by v desc, k) o from (
               select r2.cidade, r2.bairro, k, sum(v::int) v from public.pedidos_resumo_bairro r2, jsonb_each_text(r2.lojas) as j(k, v)
                where r2.cidade = any(cids) and r2.dia between de and ate group by 1, 2, 3) z) y where o <= 2 group by 1, 2),
    bcan as (select cidade, bairro, sum(n) canc, sum(n) filter (where etapa = 'sem_entregador') sem_ent from ca group by 1, 2),
    t as (select sum(pedidos) pedidos, sum(atraso) atraso, sum(s_as) / nullif(sum(n_as), 0) assoc from ra),
    l as (select cidade, loja, sum(pedidos) pedidos, sum(atraso) atraso, sum(s_es) / nullif(sum(n_es), 0) espera,
                 sum(e) e, sum(lj) lj, sum(ac) ac, sum(ro) ro, sum(ou) ou from ra where loja <> 'Sem loja' group by 1, 2),
    m as (select dow, hora, pedidos, atraso from rm where mapa),
    mc as (select dow, hora, sum(n) canc from ca group by 1, 2),
    -- só em Todas as cidades: uma linha por cidade
    pc as (select cidade, sum(pedidos) pedidos, sum(atraso) atraso, sum(s_as) / nullif(sum(n_as), 0) assoc, sum(s_to) / nullif(sum(n_to), 0) total
             from ra where todas group by 1),
    pa as (select cidade, sum(pedidos) pedidos, sum(atraso) atraso, sum(s_as) / nullif(sum(n_as), 0) assoc, sum(s_to) / nullif(sum(n_to), 0) total
             from rc where todas group by 1),
    pk as (select cidade, sum(n) canc from ca where todas group by 1),
    pp as (select pc.cidade, pc.pedidos, pc.atraso, coalesce(pk.canc, 0) canc, round(100 - pc.atraso * 100.0 / nullif(pc.pedidos, 0), 1) sla,
                  round(100 - pa.atraso * 100.0 / nullif(pa.pedidos, 0), 1) sla_antes,
                  round(coalesce(pk.canc, 0) * 100.0 / nullif(pc.pedidos + coalesce(pk.canc, 0), 0), 1) canc_pct,
                  pc.assoc, pc.assoc - pa.assoc assoc_var, pc.total, pc.total - pa.total total_var,
                  coalesce(mtc.tempo_pct, mt.tempo_pct) meta_tempo, coalesce(mtc.canc_pct, mt.canc_pct) meta_canc
             from pc left join pa using (cidade) left join pk using (cidade)
             left join public.metas_mes mt on mt.mes = mes_meta
             left join public.metas_cidade mtc on mtc.mes = mes_meta and mtc.cidade = pc.cidade
            where pc.pedidos > 0)
    select jsonb_build_object('cidade', cid, 'de', de, 'ate', ate, 'comp_de', cde, 'comp_ate', cate, 'limite', lim,
      'cidades', (select coalesce(jsonb_agg(c order by c), '[]') from (select distinct cidade c from public.pedidos_dia
                    where pedidos > 0 and cidade in (select c2.nome from public.cidades c2)) z),
      'pedidos', t.pedidos, 'atraso', t.atraso, 'sla', round(100 - t.atraso::numeric * 100 / nullif(t.pedidos, 0), 1),
      'assoc', round(t.assoc, 1),
      'cancelados', (select coalesce(sum(n), 0) from ca),
      'por_cidade', case when todas then coalesce((select jsonb_agg(jsonb_build_object('cidade', pp.cidade, 'pedidos', pp.pedidos, 'atraso', pp.atraso,
                 'sla', pp.sla, 'sla_antes', pp.sla_antes, 'meta_tempo', pp.meta_tempo, 'cancelados', pp.canc, 'canc_pct', pp.canc_pct, 'meta_canc', pp.meta_canc,
                 'assoc', round(pp.assoc, 1), 'assoc_var', round(pp.assoc_var, 1), 'total', round(pp.total, 1), 'total_var', round(pp.total_var, 1))
                 -- as mais longe da meta primeiro; cidade com menos de 30 entregas no período fica no fim
                 order by pp.pedidos < 30, coalesce(pp.meta_tempo, 100) - pp.sla desc, pp.cidade) from pp), '[]') end,
      'bairros', coalesce((select jsonb_agg(jsonb_build_object('cidade', b.cidade, 'bairro', b.bairro, 'pedidos', b.pedidos, 'atraso', b.atraso,
                 'pct', round(b.atraso::numeric * 100 / nullif(b.pedidos, 0), 1),
                 'impacto', round(b.atraso::numeric * 100 / nullif(t.pedidos, 0), 2),
                 'assoc', round(b.assoc, 1), 'assoc_var', round(b.assoc - bc.assoc, 1),
                 'total', round(b.total, 1), 'total_var', round(b.total - bc.total, 1),
                 'cancelados', coalesce(bcan.canc, 0), 'sem_entregador', coalesce(bcan.sem_ent, 0), 'lojas', coalesce(bl.lojas, '[]')))
          from b left join bc using (cidade, bairro) left join bl using (cidade, bairro) left join bcan using (cidade, bairro)
         where b.pedidos >= coalesce(p_min, 0)), '[]'),
      'lojas', coalesce((select jsonb_agg(jsonb_build_object('cidade', l.cidade, 'loja', l.loja, 'pedidos', l.pedidos, 'atraso', l.atraso,
                 'pct', round(l.atraso::numeric * 100 / nullif(l.pedidos, 0), 1),
                 'impacto', round(l.atraso::numeric * 100 / nullif(t.pedidos, 0), 2), 'espera', round(l.espera, 1),
                 'causa', case when l.atraso = 0 then null
                               when l.lj >= greatest(l.e, l.ac, l.ro, l.ou) then 'loja'
                               when l.e >= greatest(l.ac, l.ro, l.ou) then 'entregador'
                               when l.ac >= greatest(l.ro, l.ou) then 'aceite'
                               when l.ro >= l.ou then 'rota' else 'outras' end,
                 'pct_antes', round(rc.atraso::numeric * 100 / nullif(rc.pedidos, 0), 1))
                 order by l.atraso desc, l.loja, l.cidade)
          from l left join rc using (cidade, loja) where l.pedidos >= 30 and l.atraso > 0), '[]'),
      'mapa', coalesce((select jsonb_agg(jsonb_build_object('dow', coalesce(m.dow, mc.dow), 'hora', coalesce(m.hora, mc.hora),
                 'pedidos', coalesce(m.pedidos, 0), 'atraso', coalesce(m.atraso, 0), 'cancelados', coalesce(mc.canc, 0)))
          from m full join mc using (dow, hora)), '[]'))
    from t);
end $$;

create or replace function public.monitor_cidade_causas(p_cidade text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare lim integer; cids text[];
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  cids := public.cidades_do_filtro(p_cidade);
  if cids is null then
    return jsonb_build_object('pedidos', 0, 'pedidos_geral', 0, 'causas', '[]'::jsonb, 'etapas', '[]'::jsonb, 'celulas', '[]'::jsonb);
  end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  return (with
    r as materialized (select extract(dow from dia)::int dow, hora, sum(pedidos) pedidos, sum(atraso) atraso, sum(at_entregador) at_entregador,
                 sum(at_loja) at_loja, sum(at_aceite) at_aceite, sum(at_rota) at_rota, sum(at_outras) at_outras
            from public.pedidos_resumo where cidade = any(cids) and dia between p_de and p_ate and atraso_min = lim group by 1, 2),
    t as (select sum(pedidos) pedidos, sum(atraso) atraso, sum(at_entregador) entregador, sum(at_loja) loja, sum(at_aceite) aceite,
                 sum(at_rota) rota, sum(at_outras) outras from r),
    rc as materialized (select extract(dow from dia)::int dow, hora, etapa, sum(n) n from public.pedidos_resumo_cancel
            where cidade = any(cids) and dia between p_de and p_ate group by 1, 2, 3),
    tc as (select sum(n) canc from rc),
    -- entregas de todas as cidades da Regras de equipe no mesmo período (impacto no SLA geral)
    g as (select case when p_cidade = '*' then (select sum(pedidos) from r) else (select sum(pedidos) from public.pedidos_resumo
           where dia between p_de and p_ate and atraso_min = lim and cidade in (select c.nome from public.cidades c)) end pedidos),
    -- motivo de atraso mais comum por dia da semana × hora
    ca as (select distinct on (dow, hora) dow, hora, k causa, n n_causa
             from (select dow, hora, k, sum(n) n from r,
                     lateral (values ('entregador', at_entregador), ('loja', at_loja), ('aceite', at_aceite), ('rota', at_rota), ('outras', at_outras)) v(k, n)
                    group by 1, 2, 3) z
            where n > 0 order by dow, hora, n desc, k),
    ce as (select distinct on (dow, hora) dow, hora, etapa, n n_etapa from rc where n > 0 order by dow, hora, n desc, etapa)
    select jsonb_build_object('pedidos', coalesce(t.pedidos, 0), 'atraso', coalesce(t.atraso, 0), 'cancelados', coalesce(tc.canc, 0),
      'pedidos_geral', coalesce(g.pedidos, 0),
      'causas', coalesce((select jsonb_agg(jsonb_build_object('causa', k, 'n', n,
                            'impacto', round(n * 100.0 / nullif(t.pedidos, 0), 2),
                            'impacto_geral', round(n * 100.0 / nullif(g.pedidos, 0), 2),
                            'pct', round(n * 100.0 / nullif(t.atraso, 0), 1)) order by n desc, k)
                           from (values ('entregador', t.entregador), ('loja', t.loja), ('aceite', t.aceite),
                                        ('rota', t.rota), ('outras', t.outras)) v(k, n)
                          where n > 0), '[]'::jsonb),
      'etapas', coalesce((select jsonb_agg(jsonb_build_object('etapa', etapa, 'n', n,
                            'pct', round(n * 100.0 / nullif(tc.canc, 0), 1)) order by n desc, etapa)
                           from (select etapa, sum(n) n from rc group by 1) z where n > 0), '[]'::jsonb),
      'celulas', coalesce((select jsonb_agg(jsonb_build_object('dow', coalesce(ca.dow, ce.dow), 'hora', coalesce(ca.hora, ce.hora),
                            'causa', ca.causa, 'n_causa', ca.n_causa, 'etapa', ce.etapa, 'n_etapa', ce.n_etapa))
                           from ca full join ce on ce.dow = ca.dow and ce.hora = ca.hora), '[]'::jsonb))
      from t, tc, g);
end $$;

create or replace function public.monitor_cidade_dias(p_cidade text, p_de date, p_ate date, p_dow integer, p_hora integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare lim integer; cids text[];
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  cids := public.cidades_do_filtro(p_cidade);
  if cids is null then return '[]'::jsonb; end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  return coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'pedidos', coalesce(r.pedidos, 0), 'atraso', coalesce(r.atraso, 0),
                     'cancelados', coalesce(c.canc, 0), 'pedidos_dia', coalesce(r.pedidos_dia, 0), 'atraso_dia', coalesce(r.atraso_dia, 0)) order by d.dia)
    from (select g::date dia from generate_series(p_de, p_ate, '1 day') g where extract(dow from g)::int = p_dow) d
    -- o horário escolhido e o dia inteiro na mesma leitura
    left join (select dia, sum(pedidos) filter (where hora = p_hora) pedidos, sum(atraso) filter (where hora = p_hora) atraso,
                      sum(pedidos) pedidos_dia, sum(atraso) atraso_dia from public.pedidos_resumo
                where cidade = any(cids) and dia between p_de and p_ate and extract(dow from dia)::int = p_dow and atraso_min = lim group by dia) r on r.dia = d.dia
    left join (select dia, sum(n) canc from public.pedidos_resumo_cancel
                where cidade = any(cids) and dia between p_de and p_ate and hora = p_hora group by dia) c on c.dia = d.dia
   where r.pedidos is not null or c.dia is not null), '[]'::jsonb);
end $$;

create or replace function public.monitor_cidade_mapa_mes(p_cidade text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare lim integer; cde date; cate date; cids text[];
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  cids := public.cidades_do_filtro(p_cidade);
  if cids is null or p_de is null or p_ate is null then return jsonb_build_object('mapa', '[]'::jsonb); end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  cde := (p_de - interval '1 month')::date;
  cate := (p_ate - interval '1 month')::date;
  return jsonb_build_object('de', cde, 'ate', cate, 'mapa', coalesce((with
    m as (select extract(dow from dia)::int dow, hora, sum(pedidos) pedidos, sum(atraso) atraso
            from public.pedidos_resumo where cidade = any(cids) and dia between cde and cate and atraso_min = lim group by 1, 2),
    mc as (select extract(dow from dia)::int dow, hora, sum(n) canc
             from public.pedidos_resumo_cancel where cidade = any(cids) and dia between cde and cate group by 1, 2)
    select jsonb_agg(jsonb_build_object('dow', coalesce(m.dow, mc.dow), 'hora', coalesce(m.hora, mc.hora),
             'pedidos', coalesce(m.pedidos, 0), 'atraso', coalesce(m.atraso, 0), 'cancelados', coalesce(mc.canc, 0)))
      from m full join mc using (dow, hora)), '[]'::jsonb));
end $$;

create or replace function public.cidade_associar(p_cidade text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cids text[] := public.cidades_do_filtro(upper(btrim(coalesce(p_cidade, '')))); alvo numeric;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if cids is null then return null; end if;
  select coalesce(pm.assoc_alvo, 1.5) into alvo from public.parametros_monitor pm where pm.unico;
  alvo := coalesce(alvo, 1.5);
  -- em Todas, os entregadores e quantos precisava são contados em cada cidade e somados
  return jsonb_build_object('alvo', alvo, 'celulas', (with
      z as materialized (select h.cidade, extract(isodow from h.dia)::int dow, h.hora, sum(h.pedidos) ped,
             round(sum(h.pedidos)::numeric / count(distinct h.dia)) por_dia,
             sum(h.soma_associar) s, sum(h.n_associar) n, avg(h.entregadores) ent
        from public.pedidos_resumo_hora h
       where h.cidade = any(cids) and h.dia between p_de and p_ate and h.pedidos > 0
       group by 1, 2, 3),
      p as materialized (select por_dia, public.ent_suficientes(por_dia) precisa from (select distinct por_dia from z) d)
    select coalesce(jsonb_agg(jsonb_build_object('dow', y.dow, 'hora', y.hora, 'pedidos', y.ped, 'assoc', y.a, 'entregadores', y.ent,
      'precisa', y.precisa) order by y.dow, y.hora), '[]') from (
      select z.dow, z.hora, sum(z.ped) ped, round(sum(z.s) / nullif(sum(z.n), 0), 2) a, round(sum(z.ent), 1) ent, sum(p.precisa) precisa
        from z join p using (por_dia) group by 1, 2) y));
end $$;

-- ---------- "De onde vem" ----------
create or replace function public.monitor_cidade_origens(p_cidade text, p_de date, p_ate date, p_comparar text default 'anterior',
  p_dow integer default null, p_hora integer default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare lim integer; cids text[]; todas boolean := p_cidade = '*'; cde date; cate date; maximo integer;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  cids := public.cidades_do_filtro(p_cidade);
  if cids is null or p_de is null or p_ate is null or p_ate < p_de then return null; end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  if coalesce(p_comparar, 'anterior') = 'mes' then cde := (p_de - interval '1 month')::date; cate := (p_ate - interval '1 month')::date;
  else cate := p_de - 1; cde := p_de - (p_ate - p_de + 1); end if;
  maximo := 7;   -- linhas com nome; o resto soma em "outras"
  return (with
    r as materialized (select dia between p_de and p_ate atual, dia between cde and cate antes, dia, cidade, case when todas then cidade else loja end nome,
                 sum(pedidos) pedidos, sum(atraso) atraso, sum(at_entregador) entregador, sum(at_loja) loja, sum(at_aceite) aceite, sum(at_rota) rota, sum(at_outras) outras
            from public.pedidos_resumo
           where cidade = any(cids) and (dia between p_de and p_ate or dia between cde and cate) and atraso_min = lim
             and (p_dow is null or extract(dow from dia)::int = p_dow) and (p_hora is null or hora = p_hora)
           group by 1, 2, 3, 4, 5),
    c as materialized (select dia between p_de and p_ate atual, dia between cde and cate antes, cidade, case when todas then cidade else loja end nome, etapa, sum(n) n
            from public.pedidos_resumo_cancel
           where cidade = any(cids) and (dia between p_de and p_ate or dia between cde and cate)
             and (p_dow is null or extract(dow from dia)::int = p_dow) and (p_hora is null or hora = p_hora)
           group by 1, 2, 3, 4, 5),
    pares as (select 'at' lado, r.nome, r.cidade, v.k chave, sum(v.n) filter (where r.atual) n, sum(v.n) filter (where r.antes) ant
                from r, lateral (values ('entregador', r.entregador), ('loja', r.loja), ('aceite', r.aceite), ('rota', r.rota), ('outras', r.outras)) v(k, n)
               group by 1, 2, 3, 4
              union all
              select 'ca', nome, cidade, etapa, sum(n) filter (where atual), sum(n) filter (where antes) from c group by 1, 2, 3, 4),
    tot as (select coalesce((select sum(atraso) from r where atual), 0) atraso, coalesce((select sum(n) from c where atual), 0) canc,
                   coalesce((select sum(pedidos) from r where atual), 0) pedidos, coalesce((select sum(pedidos) from r where antes), 0) pedidos_ant,
                   (select count(distinct dia) from r where atual) dias, (select count(distinct dia) from r where antes) dias_ant),
    peso as (select nome, cidade, coalesce(sum(n) filter (where lado = 'at'), 0) / greatest((select atraso from tot), 1) a,
                                  coalesce(sum(n) filter (where lado = 'ca'), 0) / greatest((select canc from tot), 1) k
               from pares group by 1, 2),
    -- as maiores de cada lado, alternando (a loja com muitos atrasos e nenhum cancelado não some em "outras"; empate = a de mais peso)
    ordem as (select nome, cidade, a + k p, row_number() over (order by (nome = 'Sem loja'), least(case when a > 0 then ra end, case when k > 0 then rk end), a + k desc, nome) o
                from (select peso.*, rank() over (order by (nome = 'Sem loja'), a desc) ra, rank() over (order by (nome = 'Sem loja'), k desc) rk from peso) z where a + k > 0),
    -- uma linha sozinha em "outras" ganha o próprio nome (menos a "Sem loja")
    lim_ as (select case when (select count(*) from ordem) = maximo + 1 and not exists (select 1 from ordem where nome = 'Sem loja') then maximo + 1 else maximo end m),
    linhas as (select case when o <= m then row_number() over (partition by o <= m order by p desc, nome) else m + 1 end pos,
                      case when o <= m then nome end nome, case when o <= m then cidade end cidade, nome n0, cidade c0
                 from ordem, lim_),
    soma as (select l.pos, l.nome, l.cidade, p.lado, p.chave, sum(p.n) n from linhas l join pares p on p.nome = l.n0 and p.cidade = l.c0
              where p.n > 0 group by 1, 2, 3, 4, 5),
    -- o que mais subiu: só quando o período anterior tem dados quase inteiros, em número e em % das entregas
    subiu as (select distinct on (lado) lado, nome, cidade, chave, n, coalesce(ant, 0) ant from pares, tot
               where dias_ant * 10 >= dias * 8 and pedidos_ant > 0 and nome <> 'Sem loja' and chave <> 'outras'
                 and n - coalesce(ant, 0) >= greatest(3, coalesce(ant, 0) * 0.1)
                 and n::numeric / nullif(pedidos, 0) > coalesce(ant, 0)::numeric / pedidos_ant
               order by lado, n - coalesce(ant, 0) desc, nome, chave)
    select jsonb_build_object('cidade', p_cidade, 'de', p_de, 'ate', p_ate, 'comp_de', cde, 'comp_ate', cate, 'dow', p_dow, 'hora', p_hora,
      'pedidos', tot.pedidos, 'atraso', tot.atraso, 'cancelados', tot.canc, 'comparavel', dias > 0 and dias_ant * 10 >= dias * 8,
      'linhas', coalesce((select jsonb_agg(jsonb_build_object('nome', g.nome, 'cidade', g.cidade, 'outras', g.nome is null,
                    'quantas', (select count(*) from linhas l where l.pos = g.pos),
                    'at', coalesce((select jsonb_object_agg(chave, n) from soma s where s.pos = g.pos and s.lado = 'at'), '{}'),
                    'ca', coalesce((select jsonb_object_agg(chave, n) from soma s where s.pos = g.pos and s.lado = 'ca'), '{}')) order by g.pos)
                  from (select distinct pos, nome, cidade from linhas) g), '[]'),
      'subiu', coalesce((select jsonb_object_agg(lado, jsonb_build_object('nome', nome, 'cidade', cidade, 'chave', chave, 'n', n, 'antes', ant)) from subiu), '{}'))
    from tot);
end $$;

revoke all on function public.cidades_do_filtro(text) from public, anon, authenticated;
revoke all on function public.monitor_cidade_origens(text, date, date, text, integer, integer) from public, anon;
grant execute on function public.monitor_cidade(text, date, date, text, integer), public.monitor_cidade_causas(text, date, date),
  public.monitor_cidade_dias(text, date, date, integer, integer), public.monitor_cidade_mapa_mes(text, date, date),
  public.cidade_associar(text, date, date), public.monitor_cidade_origens(text, date, date, text, integer, integer) to authenticated;

notify pgrst, 'reload schema';
