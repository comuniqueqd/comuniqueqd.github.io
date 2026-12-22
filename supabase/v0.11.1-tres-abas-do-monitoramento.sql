-- 0.11.1 "As três abas do Monitoramento" (proposta aprovada pelo usuário em 22/12/2026).
-- Só funções novas, só de leitura; não muda nem apaga nada. Pode rodar de novo.
--   parceiros_caminho(): os parceiros ativados nos últimos 30 dias e quando cada um fez o primeiro pedido.
--   entregadores_etiquetas(): quem tem horário combinado nos próximos 7 dias e quem é dedicado (sem o valor).
--   entregadores_comparar(p_de, p_ate, p_cidade): por entregador, as etapas do atraso no período e os últimos 7 dias
--     contra os 7 anteriores.
--   entregadores_novos(p_cidade): os aprovados nos últimos 30 dias, com a primeira entrega, as entregas e o SLA.
--   avisos_proximos(p_cidade): os horários com aviso já planejado de hoje até daqui a 7 dias.
--   parceiros_motivos(p_lojas): por que a loja parou ou está chamando menos (associar por horário, atrasados, cancelados).
--   bairros_fora_da_media(): bairros em que a demora para associar se repete, fora da média daquele horário no mês.
--   parceiros_contatos(): o que aconteceu com os pedidos da loja depois do último contato feito.
--   feitos_de_hoje(): o que já foi marcado hoje como visto ou resolvido, por quem.
--   entregadores_rodando_menos(p_cidade): quem ainda roda, mas bem menos do que nas 4 semanas anteriores.
--   cidade_extras(p_cidade, p_de, p_ate): rotas grandes, dependência de poucos e o que mudou depois dos avisos.

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.parceiros_caminho()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  return (select coalesce(jsonb_agg(jsonb_build_object('estabelecimento', z.estabelecimento, 'cidade', z.cidade, 'ativado', z.ativado,
             'primeiro', z.primeiro,
             -- quem já chamava antes de ser registrado conta como "já chamou", mas não entra na média de dias
             'dias', case when z.primeiro >= z.ativado then z.primeiro - z.ativado end) order by z.ativado), '[]') from (
    select p.estabelecimento, p.cidade, (p.criado_em at time zone 'America/Sao_Paulo')::date ativado, p.primeiro_pedido_em primeiro
      from public.parceiros p
     where (p.criado_em at time zone 'America/Sao_Paulo')::date > public.hoje_brasilia() - 30
       and p.cidade in (select cm_.nome from public.cidades cm_)
       -- sem dados do Tableau da cidade não dá para saber se já chamou
       and exists (select 1 from public.pedidos_dia d where d.cidade = p.cidade and d.pedidos > 0)) z);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.entregadores_etiquetas()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare hoje date := public.hoje_brasilia();
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  return jsonb_build_object('hoje', hoje,
    'combinados', (select coalesce(jsonb_object_agg(z.id, z.j), '{}') from (
        select distinct on (lower(c.id_app)) lower(c.id_app) id,
               jsonb_build_object('dia', c.dia, 'de', c.de, 'ate', c.ate, 'cidade', c.cidade) j
          from public.planejamento_combinados c where c.dia between hoje and hoje + 7
         order by lower(c.id_app), c.dia, c.de) z),
    'dedicados', (select coalesce(jsonb_object_agg(lower(d.id_app), jsonb_build_object('dias', to_jsonb(d.dias), 'turnos', d.turnos, 'cidade', d.cidade)), '{}')
                    from public.entregadores_dedicados d where d.encerrado_em is null));
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.entregadores_comparar(p_de date, p_ate date, p_cidade text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := nullif(upper(btrim(coalesce(p_cidade, ''))), '');
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_de is null or p_ate is null or p_ate < p_de or p_ate - p_de > 120 then raise exception 'Período inválido.'; end if;
  return (select coalesce(jsonb_object_agg(z.cidade || '|' || z.chave, jsonb_build_object(
             'chegada', z.chegada, 'tela', z.tela, 'pedidos', z.p7, 'atraso', z.a7, 'pedidos_antes', z.p14, 'atraso_antes', z.a14)), '{}') from (
    select e.cidade, e.chave,
           coalesce(sum(e.chegada) filter (where e.dia >= p_de), 0) chegada, coalesce(sum(e.tela) filter (where e.dia >= p_de), 0) tela,
           coalesce(sum(e.pedidos) filter (where e.dia > p_ate - 7), 0) p7, coalesce(sum(e.at_entregador) filter (where e.dia > p_ate - 7), 0) a7,
           coalesce(sum(e.pedidos) filter (where e.dia between p_ate - 13 and p_ate - 7), 0) p14,
           coalesce(sum(e.at_entregador) filter (where e.dia between p_ate - 13 and p_ate - 7), 0) a14
      from public.pedidos_resumo_entregador e
     where e.dia between least(p_de, p_ate - 13) and p_ate and (cid is null or e.cidade = cid)
       and e.cidade in (select cm_.nome from public.cidades cm_)
     group by e.cidade, e.chave
    -- só quem atrasou por culpa dele em algum dos períodos: os outros não têm motivo nem comparação para mostrar
    having sum(e.at_entregador) > 0) z);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.entregadores_novos(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); hoje date := public.hoje_brasilia();
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) then return '[]'::jsonb; end if;
  return (with ap as (
      select lower(c.id_app) id, max(c.id_app) id_app, min((ev.em at time zone 'America/Sao_Paulo')::date) aprovado
        from public.cadastros c join public.eventos ev on ev.cadastro_id = c.id and ev.tipo = 'aprovado'
       where c.cidade = cid and c.status = 'aprovado' and c.id_app is not null
       group by lower(c.id_app)
      having min((ev.em at time zone 'America/Sao_Paulo')::date) > hoje - 30),
    en as (
      select lower(e.entregador_id) id, max(e.nome) nome, min(e.dia) primeira, max(e.dia) ultima, sum(e.pedidos) entregas, sum(e.atraso) atraso
        from public.pedidos_resumo_entregador e
       where e.cidade = cid and lower(e.entregador_id) in (select ap.id from ap) group by 1)
    select coalesce(jsonb_agg(jsonb_build_object('id', ap.id_app, 'nome', coalesce(public.nome_do_id(ap.id), en.nome),
             'aprovado', ap.aprovado, 'dias', hoje - ap.aprovado, 'primeira', en.primeira, 'primeira_dias', hoje - en.primeira, 'ultima', en.ultima,
             'entregas', coalesce(en.entregas, 0), 'sla', round(100 - 100.0 * en.atraso / nullif(en.entregas, 0)),
             'contato', (select jsonb_build_object('id', a.id, 'por', coalesce(a.aceita_por_nome, a.criada_por_nome)) from public.atividades a
                          where a.tipo = 'contato_entregador' and a.status in ('aberta', 'aceita') and lower(a.campos->>'id_app') = ap.id
                          order by a.criada_em desc limit 1))
             -- primeiro quem ainda não rodou, do que espera há mais tempo para o mais novo
             order by (en.primeira is not null), ap.aprovado, ap.id), '[]')
      from ap left join en on en.id = ap.id);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.avisos_proximos(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); hoje date := public.hoje_brasilia();
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  return (select coalesce(jsonb_agg(jsonb_build_object('dia', f.dia, 'hora', f.hora, 'tipo', f.tipo) order by f.dia, f.hora, f.tipo), '[]')
            from public.planejamento_faixas f where f.cidade = cid and f.dia between hoje and hoje + 7 and not f.pulado);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 22/12/2026 (pedido do usuário): no lugar de "bairro com demora para associar", o problema de verdade de cada loja.
-- Olha os 14 dias até o último pedido da loja (quem parou é medido em quando ainda chamava).
-- A tela manda as lojas da lista (cidade, loja, último pedido): assim o banco lê só as linhas delas.
create or replace function public.parceiros_motivos(p_lojas jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare alvo numeric;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if jsonb_typeof(p_lojas) is distinct from 'array' or jsonb_array_length(p_lojas) > 1000 then raise exception 'Lista de lojas inválida.'; end if;
  alvo := coalesce((select pm.assoc_alvo from public.parametros_monitor pm where pm.unico), 1.5);
  return (with lj as materialized (select distinct x.cidade, x.loja, x.ultimo from jsonb_to_recordset(p_lojas) x(cidade text, loja text, ultimo date)
                                    where x.cidade in (select cm_.nome from public.cidades cm_) and x.loja is not null and x.ultimo is not null),
    h as (select r.cidade, r.loja, r.hora, sum(r.pedidos) n, sum(r.atraso) atraso, sum(r.n_associar) na, sum(r.soma_associar) sa
            from lj join public.pedidos_resumo r on r.cidade = lj.cidade and r.loja = lj.loja and r.dia between lj.ultimo - 13 and lj.ultimo
           group by 1, 2, 3),
    t as (select h.cidade, h.loja, sum(h.n) n, sum(h.atraso) atraso, sum(h.sa) / nullif(sum(h.na), 0) assoc from h group by 1, 2),
    ci as (select r.cidade, 100.0 * sum(r.atraso) / nullif(sum(r.pedidos), 0) pct from public.pedidos_resumo_hora r
            where r.cidade in (select lj.cidade from lj) and r.dia > public.hoje_brasilia() - 29 group by 1),
    cn as (select c.cidade, c.loja, sum(c.n) n from lj join public.pedidos_resumo_cancel c on c.cidade = lj.cidade and c.loja = lj.loja
              and c.dia between lj.ultimo - 13 and lj.ultimo + 7 group by 1, 2),
    -- os horários com demora: 3 pedidos ou mais e média acima do alvo; os 2 que mais pesam, em ordem de hora
    hr as (select z.cidade, z.loja, jsonb_agg(z.hora order by z.hora) horas from (
             select h.cidade, h.loja, h.hora, row_number() over (partition by h.cidade, h.loja order by h.sa - alvo * h.na desc, h.hora) pos
               from h where h.na >= 3 and h.sa / h.na > alvo) z where z.pos <= 2 group by 1, 2)
    select coalesce(jsonb_object_agg(t.cidade || '|' || t.loja, jsonb_strip_nulls(jsonb_build_object('pedidos', t.n,
                'associar', case when t.assoc > alvo then round(t.assoc, 1) end,
                'horas', case when t.assoc > alvo then hr.horas end,
                'atraso', case when t.atraso >= 2 and (100.0 * t.atraso / t.n >= 20 or (100.0 * t.atraso / t.n >= 10 and 100.0 * t.atraso / t.n >= ci.pct + 5))
                               then round(100.0 * t.atraso / t.n) end,
                'atraso_cidade', round(ci.pct),
                'cancelados', case when cn.n >= 3 and 100.0 * cn.n / (cn.n + t.n) >= 10 then cn.n end))), '{}')
      from t left join ci using (cidade) left join cn using (cidade, loja) left join hr using (cidade, loja) where t.n >= 5);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- O bairro só é problema quando a demora se repete: em 3 dias ou mais dos últimos 7, pedido acima do alvo E do dobro da
-- média daquele horário na cidade no mês, e isso em 30% ou mais dos pedidos do bairro.
create or replace function public.bairros_fora_da_media()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare alvo numeric; ult date; ini timestamptz;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  alvo := coalesce((select pm.assoc_alvo from public.parametros_monitor pm where pm.unico), 1.5);
  ult := (select max(d.dia) from public.pedidos_dia d where d.pedidos > 0);
  if ult is null then return '{}'::jsonb; end if;
  ini := (ult - 6)::timestamp at time zone 'America/Sao_Paulo';
  return (with mh as (select r.cidade, r.hora, sum(r.soma_associar) / nullif(sum(r.n_associar), 0) media from public.pedidos_resumo_hora r
                       where r.dia > ult - 28 and r.cidade in (select cm_.nome from public.cidades cm_) group by 1, 2),
    pl as (select p.cidade, p.bairro, (p.chamado_em at time zone 'America/Sao_Paulo')::date dia, p.t_aceitar > alvo and p.t_aceitar > 2 * mh.media fora
             from public.pedidos_log p
             join mh on mh.cidade = p.cidade and mh.hora = extract(hour from p.chamado_em at time zone 'America/Sao_Paulo')::int
            where p.chamado_em >= ini and p.t_aceitar is not null and p.bairro is not null and p.status = 'finalizado')
    select coalesce(jsonb_object_agg(z.k, z.dias), '{}') from (
      select pl.cidade || '|' || pl.bairro k, count(distinct pl.dia) filter (where pl.fora) dias from pl group by pl.cidade, pl.bairro
      having count(distinct pl.dia) filter (where pl.fora) >= 3 and count(*) filter (where pl.fora) >= 0.3 * count(*)) z);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.parceiros_contatos()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  return (with c as (select distinct on (a.cidade, public.nome_bairro_norm(a.campos->>'contato')) a.cidade, public.nome_bairro_norm(a.campos->>'contato') loja,
                            (a.concluida_em at time zone 'America/Sao_Paulo')::date em, a.concluida_por_nome por
                       from public.atividades a
                      where a.tipo = 'fazer_contato' and a.status = 'concluida' and a.campos->>'contato' is not null
                        and a.concluida_em > now() - interval '45 days' and a.cidade in (select cm_.nome from public.cidades cm_)
                      order by a.cidade, public.nome_bairro_norm(a.campos->>'contato'), a.concluida_em desc),
    ref as (select p.cidade, max(p.dia) ref from public.pedidos_dia p where p.pedidos > 0 group by 1),
    nm as materialized (select n.cidade, n.loja nome, c.loja, c.em from (
             select distinct r.cidade, r.loja from public.pedidos_resumo r where r.cidade in (select c.cidade from c)) n
             join c on c.cidade = n.cidade and c.loja = public.nome_bairro_norm(n.loja)),
    d as (select nm.cidade, nm.loja, r.dia, sum(r.pedidos) n from nm
            join public.pedidos_resumo r on r.cidade = nm.cidade and r.loja = nm.nome and r.dia between nm.em - 40 and nm.em + 45 group by 1, 2, 3)
    select coalesce(jsonb_object_agg(z.cidade || '|' || z.loja, jsonb_build_object('em', z.em, 'por', z.por, 'dias_dados', z.dias_dados,
             'parado', z.parado, 'primeiro', z.primeiro, 'antes', z.antes, 'depois', z.depois)), '{}') from (
      select c.cidade, c.loja, c.em, c.por, greatest(ref.ref - c.em, 0) dias_dados,
             -- dias sem pedido antes do contato; o primeiro pedido e a semana depois dele (o dia do contato não conta em nenhum lado)
             c.em - max(d.dia) filter (where d.dia < c.em) parado, min(d.dia) filter (where d.dia > c.em) - c.em primeiro,
             coalesce(sum(d.n) filter (where d.dia between c.em - 7 and c.em - 1), 0) antes,
             coalesce(sum(d.n) filter (where d.dia between c.em + 1 and c.em + 7), 0) depois
        from c join ref using (cidade) left join d on d.cidade = c.cidade and d.loja = c.loja
       group by c.cidade, c.loja, c.em, c.por, ref.ref) z);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.feitos_de_hoje()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  return (select coalesce(jsonb_agg(jsonb_build_object('cidade', f.cidade, 'grupo', f.grupo, 'chave', f.chave, 'resultado', f.resultado,
                   'por', f.por_nome, 'eu', f.por = auth.uid()) order by f.em), '[]')
            from public.feitos_hoje f where f.dia = public.hoje_brasilia());
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.entregadores_rodando_menos(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); ult date;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) then return '[]'::jsonb; end if;
  ult := (select max(dia) from public.pedidos_resumo_entregador where cidade = cid);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'nome', coalesce(public.nome_do_id(lower(z.id)), z.nome), 'ultima', z.ultima,
             'parado', ult - z.ultima, 'dias', z.dias, 'dias_antes', round(z.dias_antes, 1), 'entregas', z.n, 'entregas_antes', round(z.n_antes),
             'contato', (select jsonb_build_object('id', a.id, 'por', coalesce(a.aceita_por_nome, a.criada_por_nome)) from public.atividades a
                          where a.tipo = 'contato_entregador' and a.status in ('aberta', 'aceita')
                            and lower(a.campos->>'id_app') = lower(z.id) order by a.criada_em desc limit 1))
             order by z.n_antes - z.n desc, z.id), '[]') from (
    select max(e.entregador_id) id, max(e.nome) nome, max(e.dia) ultima,
           count(*) filter (where e.dia > ult - 7) dias, count(*) filter (where e.dia <= ult - 7) / 4.0 dias_antes,
           coalesce(sum(e.pedidos) filter (where e.dia > ult - 7), 0) n, coalesce(sum(e.pedidos) filter (where e.dia <= ult - 7), 0) / 4.0 n_antes
      from public.pedidos_resumo_entregador e
     where e.cidade = cid and e.chave not like '?%' and e.dia > ult - 35
     group by e.chave) z
   -- rodava 3 dias ou mais por semana e fez metade das entregas ou menos; 14 dias parado já é "Pararam"
   where z.dias_antes >= 3 and z.n <= z.n_antes / 2 and z.ultima > ult - 14);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.cidade_extras(p_cidade text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); ult date; tot numeric;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_de is null or p_ate is null or p_ate < p_de or p_ate - p_de > 120 then raise exception 'Período inválido.'; end if;
  if not (cid in (select cm_.nome from public.cidades cm_)) then return null; end if;
  ult := (select max(dia) from public.pedidos_dia where cidade = cid and pedidos > 0);
  tot := (select sum(pedidos) from public.pedidos_resumo_entregador where cidade = cid and dia between p_de and p_ate);
  return jsonb_build_object(
    -- pedidos que saíram da loja junto com outros 2 ou mais
    'rotas', (select jsonb_build_object('pedidos', coalesce(sum(r.pedidos), 0), 'atraso', coalesce(sum(r.atraso), 0), 'rota3', coalesce(sum(r.rota3), 0),
                 'rota3_atraso', coalesce(sum(r.rota3_atraso), 0), 'sozinho', coalesce(sum(r.sozinho), 0), 'sozinho_atraso', coalesce(sum(r.sozinho_atraso), 0),
                 'horas', (select coalesce(jsonb_agg(jsonb_build_object('hora', h.hora, 'rota3', h.n, 'atraso', h.a) order by h.a desc, h.hora), '[]') from (
                     select x.hora, sum(x.rota3) n, sum(x.rota3_atraso) a from public.pedidos_resumo_hora x
                      where x.cidade = cid and x.dia between p_de and p_ate group by 1 having sum(x.rota3_atraso) > 0 order by 3 desc, 1 limit 3) h))
                from public.pedidos_resumo_hora r where r.cidade = cid and r.dia between p_de and p_ate),
    -- quanto das entregas está em 5 entregadores e em 5 lojas
    'entregadores', (select jsonb_build_object('total', tot, 'quantos', (select count(distinct chave) from public.pedidos_resumo_entregador where cidade = cid and dia between p_de and p_ate),
                 'itens', coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'nome', coalesce(public.nome_do_id(lower(z.id)), z.nome), 'n', z.n) order by z.n desc), '[]')) from (
          select max(e.entregador_id) id, max(e.nome) nome, sum(e.pedidos) n from public.pedidos_resumo_entregador e
           where e.cidade = cid and e.dia between p_de and p_ate group by e.chave order by 3 desc, e.chave limit 5) z),
    'lojas', (with l as (select r.loja, sum(r.pedidos) n from public.pedidos_resumo r where r.cidade = cid and r.dia between p_de and p_ate group by 1)
              select jsonb_build_object('total', (select sum(n) from l), 'quantos', (select count(*) from l where loja <> 'Sem loja'),
                 'itens', coalesce(jsonb_agg(jsonb_build_object('nome', z.loja, 'n', z.n) order by z.n desc), '[]'))
                from (select * from l where loja <> 'Sem loja' order by n desc, loja limit 5) z),
    -- o último aviso já passado de cada dia da semana e hora: aquele horário no dia do aviso contra a semana anterior
    'avisos', (select coalesce(jsonb_agg(jsonb_build_object('dow', extract(dow from a.dia)::int, 'hora', a.hora, 'dia', a.dia, 'tipos', a.tipos,
                 'pedidos', h.pedidos, 'atraso', h.atraso, 'pedidos_antes', b.pedidos, 'atraso_antes', b.atraso)), '[]') from (
          select distinct on (extract(dow from f.dia), f.hora) f.dia, f.hora, jsonb_agg(f.tipo order by f.tipo) tipos
            from public.planejamento_faixas f where f.cidade = cid and not f.pulado and f.dia between ult - 34 and ult
           group by f.dia, f.hora order by extract(dow from f.dia), f.hora, f.dia desc) a
          join public.pedidos_resumo_hora h on h.cidade = cid and h.dia = a.dia and h.hora = a.hora
          left join public.pedidos_resumo_hora b on b.cidade = cid and b.dia = a.dia - 7 and b.hora = a.hora));
end $$;

grant execute on function public.parceiros_motivos(jsonb), public.bairros_fora_da_media(), public.parceiros_contatos(), public.feitos_de_hoje(),
  public.entregadores_rodando_menos(text), public.cidade_extras(text, date, date) to authenticated;
grant execute on function public.parceiros_caminho(), public.entregadores_etiquetas(), public.entregadores_comparar(date, date, text),
  public.entregadores_novos(text), public.avisos_proximos(text) to authenticated;
