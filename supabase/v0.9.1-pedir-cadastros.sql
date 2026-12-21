-- 0.9.1 "Pedir mais cadastros" (21/12/2026, prévia aprovada pelo usuário; pode rodar de novo).
-- O quadro "Entregadores novos" troca "umas N aprovações" (que multiplicava a falta pela conversão e explodia nas
-- cidades pequenas) por uma escada: (1) cobrir as horas em que faltou gente, (2) trazer de volta quem parou,
-- (3) pedir mais X cadastros em 2 semanas, com uma conta contida:
--   meta de aprovados = o menor entre os ativos que faltam e 1,5 × o que a cidade aprovou nas últimas 2 semanas (mínimo 2);
--   cadastros a pedir = meta ÷ taxa de aprovação (cadastros enviados que viram aprovados, 60 dias; com menos de 10
--     decididos na cidade, a do estado; depois a de todas) − os que já aguardam análise;
--   teto = o dobro dos cadastros que a cidade recebeu nas últimas 2 semanas (mínimo 4);
--   prazo para pedir = 14 dias − o tempo médio do envio à aprovação.
-- A conversão (aprovados que começam a entregar) não entra na conta. Só função nova.

create or replace function public.escada_entregadores(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); hoje date := public.hoje_brasilia(); ult date; uh date; serv jsonb;
        faltam int; aprov14 int; env14 int; aguard int; taxa numeric; taxa_fonte text; dias numeric; meta int; pedir int; teto int;
        uf text; alvo numeric; ralvo numeric;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if not (cid in (select cm_.nome from public.cidades cm_)) then return null; end if;
  uf := right(cid, 2);
  ult := (select max(dia) from public.pedidos_resumo_entregador where cidade = cid);
  uh := (select max(dia) from public.pedidos_resumo_hora where cidade = cid);
  serv := case when uh is not null then public.servico_entregadores(cid, uh) end;
  faltam := coalesce((serv->>'faltam')::int, 0);
  select pm.novos_assoc_alvo, pm.rota_alvo into alvo, ralvo from public.parametros_monitor pm where pm.unico;

  -- cadastros da cidade
  aprov14 := (select count(*) from (select e.cadastro_id from public.eventos e join public.cadastros c on c.id = e.cadastro_id
                where c.cidade = cid and e.tipo = 'aprovado' group by e.cadastro_id having min(e.em) > now() - interval '14 days') z);
  env14 := (select count(*) from public.cadastros c where c.cidade = cid and c.enviado_em > now() - interval '14 days');
  aguard := (select count(*) from public.cadastros c where c.cidade = cid and c.status = 'aguardando_analise');
  with dec as (select c.cidade, c.status from public.cadastros c where c.enviado_em > now() - interval '60 days' and c.status <> 'aguardando_analise'),
       t as (select 'cidade' f, count(*) n, count(*) filter (where status = 'aprovado') a from dec where cidade = cid
             union all select 'estado', count(*), count(*) filter (where status = 'aprovado') from dec where right(cidade, 2) = uf
             union all select 'todas', count(*), count(*) filter (where status = 'aprovado') from dec)
  select t.a::numeric / t.n, t.f into taxa, taxa_fonte from t where t.n >= 10
   order by case t.f when 'cidade' then 1 when 'estado' then 2 else 3 end limit 1;
  taxa := greatest(coalesce(taxa, 0.6), 0.2);
  taxa_fonte := coalesce(taxa_fonte, 'padrao');
  with ap as (select c.cidade, extract(epoch from min(e.em) - c.enviado_em) / 86400 d
                from public.cadastros c join public.eventos e on e.cadastro_id = c.id and e.tipo = 'aprovado'
               where c.enviado_em > now() - interval '60 days' group by c.id, c.cidade, c.enviado_em)
  select coalesce((select avg(d) from ap where cidade = cid having count(*) >= 5),
                  (select avg(d) from ap where right(cidade, 2) = uf having count(*) >= 5),
                  (select avg(d) from ap), 2) into dias;
  dias := least(greatest(dias, 0), 10);

  if faltam > 0 then
    meta := least(faltam, greatest(2, ceil(1.5 * aprov14)::int));
    teto := greatest(4, 2 * env14);
    pedir := least(teto, greatest(0, ceil(meta / taxa)::int - aguard));
  else meta := 0; pedir := 0; teto := null; end if;

  return jsonb_build_object('cidade', cid, 'ultimo_dado', ult, 'faltam', faltam, 'servico', serv,
    -- 1) horas em que faltou gente: as horas do dia com mais pedidos fora do alvo nas últimas 2 semanas
    'horas', (select coalesce(jsonb_agg(z.hora order by z.hora), '[]') from (
        select hr.hora from public.pedidos_resumo_hora hr
         where hr.cidade = cid and hr.dia > uh - 14 and hr.dia <= uh and hr.pedidos > 0
           and (coalesce(hr.soma_associar / nullif(hr.n_associar, 0), 0) > alvo or coalesce(hr.pedidos::numeric / nullif(hr.saidas, 0), 0) > ralvo)
         group by hr.hora order by sum(hr.pedidos) desc limit 3) z),
    -- 2) quem parou: entregou entre 28 e 14 dias atrás e não entregou mais (a mesma conta do "pararam de entregar")
    'pararam', (select coalesce(jsonb_agg(z.j order by z.sla desc nulls last, z.entregas desc), '[]') from (
        select jsonb_build_object('id', max(e.entregador_id), 'nome', coalesce(public.nome_do_id(lower(max(e.entregador_id))), max(e.nome)),
                 'entregas', sum(e.pedidos), 'ultima', max(e.dia), 'sla', round(100 - 100.0 * sum(e.atraso) / nullif(sum(e.pedidos), 0))) j,
               round(100 - 100.0 * sum(e.atraso) / nullif(sum(e.pedidos), 0)) sla, sum(e.pedidos) entregas
          from public.pedidos_resumo_entregador e
         where e.cidade = cid and e.chave not like '?%' and e.dia > ult - 28
         group by e.chave having max(e.dia) <= ult - 14) z),
    -- 3) pedir mais cadastros
    'cadastros', jsonb_build_object('aprovados_14', aprov14, 'enviados_14', env14, 'aguardando', aguard,
       'taxa', round(taxa * 100), 'taxa_fonte', taxa_fonte, 'dias_aprovar', round(dias, 1),
       'meta', meta, 'pedir', pedir, 'teto', teto, 'prazo', hoje + 14 - ceil(dias)::int, 'meta_ate', hoje + 14));
end $$;

grant execute on function public.escada_entregadores(text) to authenticated;
