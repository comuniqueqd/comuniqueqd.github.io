-- 0.11.0 "A página do entregador" (spec docs/specs/inicio-ficha-calendario.md, parte E, aprovada em 21/12/2026).
-- Só funções novas; pode rodar de novo.
--   ficha_entregador(p_id_app): o que a página mostra além do consultar_entregador: aprovação, desde quando roda, a última
--     semana (para o "Precisa de atenção"), combinados (próximos e os do mês), dedicado, adicionais e ajustes do mês,
--     responsável pela cidade, quantas pessoas acompanham e os combinados na linha do tempo.
--   entregas_entregador(p_id_app, p_dias): o bloco Entregas (7 ou 30 dias): detalhes_entregador + a posição dele entre os que
--     mais tiram do SLA da cidade e as horas em que a cidade demora para achar entregador.
-- Valores de combinado só para monitorador e moderador; o financeiro só para quem tem papel na ativação.

-- cidade e chave do entregador nos dados do Tableau (a cidade em que mais entregou nos últimos 35 dias com dados)
create or replace function public.entregador_no_tableau(p_id text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('cidade', z.cidade, 'chave', z.chave, 'nome', z.nome)
    from (select e.cidade, max(e.chave) chave, max(e.nome) nome,
                 sum(e.pedidos) filter (where e.dia >= public.hoje_brasilia() - 35) recentes, max(e.dia) ultimo
            from public.pedidos_resumo_entregador e
           where lower(e.entregador_id) = p_id and e.pedidos > 0 and e.cidade in (select cm_.nome from public.cidades cm_)
           group by e.cidade order by 4 desc nulls last, 5 desc limit 1) z;
$$;

create or replace function public.ficha_entregador(p_id_app text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v text := lower(btrim(coalesce(p_id_app, ''))); hoje date := public.hoje_brasilia(); mes date := date_trunc('month', public.hoje_brasilia())::date;
        pl boolean; tab jsonb; cid_tab text; cid text; ult date; ini date; prim date; nom text; conh record; foi jsonb;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if v = '' then return null; end if;
  pl := public.planeja_bloq();
  tab := public.entregador_no_tableau(v);
  cid_tab := tab->>'cidade';
  select * into conh from public.dados_conhecidos(v);
  nom := coalesce(conh.nome, tab->>'nome');
  cid := coalesce(conh.cidade, cid_tab);
  if cid_tab is not null then
    ult := (select max(d.dia) from public.pedidos_dia d where d.cidade = cid_tab and d.pedidos > 0);
    ini := (select min(d.dia) from public.pedidos_dia d where d.cidade = cid_tab and d.pedidos > 0);
    prim := (select min(e.dia) from public.pedidos_resumo_entregador e where lower(e.entregador_id) = v and e.pedidos > 0);
  end if;
  -- combinados que já passaram: os deste mês e os dos últimos 7 dias
  foi := (select coalesce(jsonb_agg(x || jsonb_build_object('dia', d.dia, 'cidade', d.cidade) order by d.dia desc), '[]')
            from (select distinct c.cidade, c.dia from public.planejamento_combinados c
                   where c.id_app = v and c.dia < hoje and c.dia >= least(mes, hoje - 7)) d,
                 jsonb_array_elements(public.como_foi_combinados(d.cidade, d.dia, pl)) x
           where x->>'id_app' = v);
  return jsonb_build_object('id_app', v, 'nome', nom, 'cidade', cid,
    'tableau', case when cid_tab is not null then jsonb_build_object('cidade', cid_tab, 'chave', tab->>'chave', 'ate', ult,
        'primeira', prim,
        -- a 1ª entrega nos primeiros dias guardados: ele já rodava antes (os resumos ficam só 70 dias)
        'antes', prim <= ini + 1,
        'ultima', (select max(e.dia) from public.pedidos_resumo_entregador e where lower(e.entregador_id) = v and e.pedidos > 0)) end,
    -- os 7 dias até o último com dados: a mesma conta do "sugerido para preventiva" do Monitoramento
    'semana', case when cid_tab is not null then (select jsonb_build_object('pedidos', coalesce(sum(e.pedidos), 0), 'atraso', coalesce(sum(e.atraso), 0),
          'at_entregador', coalesce(sum(e.at_entregador), 0), 'chegada', coalesce(sum(e.chegada), 0), 'tela', coalesce(sum(e.tela), 0))
        from public.pedidos_resumo_entregador e where e.cidade = cid_tab and e.chave = tab->>'chave' and e.dia between ult - 6 and ult) end,
    'cadastro', (select jsonb_build_object('id', c.id, 'status', c.status, 'situacao', public.status_texto(c.status), 'cidade', c.cidade,
          'enviado_em', c.enviado_em, 'enviado_por_nome', public.nome_de(c.enviado_por),
          'aprovado_em', case when c.status = 'aprovado' then coalesce((select max(e.em) from public.eventos e where e.cadastro_id = c.id and e.tipo = 'aprovado'), c.decidido_em) end,
          'aprovado_por_nome', case when c.status = 'aprovado' then (select public.nome_de(e.por) from public.eventos e where e.cadastro_id = c.id and e.tipo = 'aprovado' order by e.em desc limit 1) end,
          'reprovacoes', (select count(*) from public.eventos e where e.cadastro_id = c.id and e.tipo = 'reprovado'))
        from public.cadastros c where lower(c.id_app) = v limit 1),
    'dedicado', public.dedicado_do_entregador(v),
    'proximos', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'cidade', c.cidade, 'dia', c.dia, 'turno', c.turno, 'de', c.de, 'ate', c.ate,
          'valor', case when pl then c.valor end, 'forma', case when pl then c.forma end, 'por_nome', c.por_nome) order by c.dia, c.de), '[]')
        from (select * from public.planejamento_combinados c0 where c0.id_app = v and c0.dia >= hoje order by c0.dia, c0.de limit 14) c),
    'mes', jsonb_build_object('de', mes,
        'combinados', (select count(*) from jsonb_array_elements(foi) x where (x->>'dia')::date >= mes and x->>'situacao' <> 'aguardando'),
        'cumpridos', (select count(*) from jsonb_array_elements(foi) x where (x->>'dia')::date >= mes and x->>'situacao' = 'ok'),
        'aguardando', (select count(*) from jsonb_array_elements(foi) x where (x->>'dia')::date >= mes and x->>'situacao' = 'aguardando')),
    'nao_cumpridos', (select coalesce(jsonb_agg(x order by x->>'dia' desc), '[]') from jsonb_array_elements(foi) x
        where (x->>'dia')::date >= hoje - 7 and x->>'situacao' in ('nao', 'fora')),
    'contato', (select jsonb_build_object('id', a.id, 'por', coalesce(a.aceita_por_nome, a.criada_por_nome)) from public.atividades a
        where a.tipo = 'contato_entregador' and a.status in ('aberta', 'aceita') and lower(a.campos->>'id_app') = v order by a.criada_em desc limit 1),
    'financeiro', case when public.meu_papel() is not null then (select jsonb_build_object(
          'n', count(*), 'total', coalesce(sum(l.valor), 0),
          'pendentes', count(*) filter (where not l.lancado), 'total_pendente', coalesce(sum(l.valor) filter (where not l.lancado), 0),
          'itens', coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'tipo', l.tipo, 'valor', l.valor, 'pedido', l.pedido, 'lancado', l.lancado,
                      'criado_em', l.criado_em, 'por_nome', l.registrado_por_nome) order by l.criado_em desc), '[]'))
        from public.lancamentos_financeiros l
       where lower(l.id_app) = v and l.criado_em >= mes::timestamp at time zone 'America/Sao_Paulo') end,
    'responsavel', public.contato_da_cidade(cid),
    'acompanham', (select count(*) from public.seguindo s where s.tipo = 'entregador' and s.alvo = v),
    'linha', (select coalesce(jsonb_agg(to_jsonb(z) order by z.em desc), '[]') from (
        select c.em, 'planejamento' modulo, format('Combinado para %s, das %sh às %sh', to_char(c.dia, 'DD/MM'), c.de, c.ate) texto, c.por_nome, null::text detalhe
          from public.planejamento_combinados c where c.id_app = v
        union all
        select d.criado_em, 'planejamento', 'Virou entregador dedicado', d.criado_por_nome, d.observacao from public.entregadores_dedicados d where d.id_app = v
        union all
        select d.encerrado_em, 'planejamento', 'Combinado fixo encerrado', d.encerrado_por_nome, d.motivo_encerrar
          from public.entregadores_dedicados d where d.id_app = v and d.encerrado_em is not null
        order by 1 desc limit 100) z));
end $$;

create or replace function public.entregas_entregador(p_id_app text, p_dias integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v text := lower(btrim(coalesce(p_id_app, ''))); tab jsonb; cid text; ch text; det jsonb; de date; ate date; alvo numeric;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  tab := public.entregador_no_tableau(v);
  if tab is null then return null; end if;
  cid := tab->>'cidade'; ch := tab->>'chave';
  det := public.detalhes_entregador(cid, ch, p_dias);
  de := (det->>'de')::date; ate := (det->>'ate')::date;
  if de is null then return null; end if;
  select coalesce(pm.assoc_alvo, 1.5) into alvo from public.parametros_monitor pm where pm.unico;
  alvo := coalesce(alvo, 1.5);
  return det || (with e as (select chave, sum(at_entregador) at_ent, sum(pedidos) pedidos from public.pedidos_resumo_entregador
                             where cidade = cid and dia between de and ate group by chave)
    select jsonb_build_object('alvo', alvo,
      'impacto', round((select at_ent from e where chave = ch) * 100.0 / nullif((select sum(pedidos) from e), 0), 2),
      'posicao', case when (select at_ent from e where chave = ch) > 0
                      then 1 + (select count(*) from e where at_ent > (select at_ent from e where chave = ch)) end,
      -- horas em que a cidade demora para achar entregador (associar acima do alvo nas 2 últimas semanas, 10+ pedidos)
      'precisa', (select coalesce(jsonb_agg(jsonb_build_object('hora', z.hora, 'assoc', z.a) order by z.hora), '[]') from (
          select hora, round(sum(soma_associar) / nullif(sum(n_associar), 0), 1) a from public.pedidos_resumo_hora
           where cidade = cid and dia between ate - 13 and ate group by hora
          having sum(pedidos) >= 10 and sum(soma_associar) / nullif(sum(n_associar), 0) > alvo) z)));
end $$;

grant execute on function public.ficha_entregador(text) to authenticated;
grant execute on function public.entregas_entregador(text, integer) to authenticated;
revoke execute on function public.ficha_entregador(text) from public, anon;
revoke execute on function public.entregas_entregador(text, integer) from public, anon;
revoke execute on function public.entregador_no_tableau(text) from public, anon, authenticated;
