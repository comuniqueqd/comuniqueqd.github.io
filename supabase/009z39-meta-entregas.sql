-- 009z39 "Meta de entregas" (05/12/2026, pedido do usuário)
-- A meta do mês na tela inicial ganha o total de entregas: metas_mes.entregas (META GERAL da planilha) e
-- metas_cidade.entregas (META POR CIDADE). Cidade sem meta de entregas própria NÃO cai na geral (a geral é a soma
-- de todas as cidades); "Todas as cidades" usa a geral.
--  - monitor_calendario devolve meta_entregas em cada dia (trocado via pg_get_functiondef);
--  - salvar_meta_mes e metas_monitor aceitam/devolvem entregas (corpo inteiro; a de 4 argumentos sai).
-- Os números da empresa vão por SQL privado, fora do repositório. Pode rodar de novo.

alter table public.metas_mes add column if not exists entregas integer;
alter table public.metas_cidade add column if not exists entregas integer;

do $$
declare def text; novo text;
begin
  def := pg_get_functiondef('public.monitor_calendario(text, date)'::regprocedure);
  if def like '%meta_entregas%' then return; end if;
  novo := replace(def, 'mtc.mes is not null meta_cidade',
    'mtc.mes is not null meta_cidade, case when todas then mt.entregas else mtc.entregas end meta_entregas');
  novo := replace(novo, '''meta_cidade'', p.meta_cidade,', '''meta_cidade'', p.meta_cidade, ''meta_entregas'', p.meta_entregas,');
  if novo = def or novo not like '%end meta_entregas%' or novo not like '%''meta_entregas'', p.meta_entregas%' then
    raise exception 'monitor_calendario não tem o trecho esperado das metas (rode a 009z30 antes).';
  end if;
  execute novo;
end $$;

drop function if exists public.salvar_meta_mes(date, numeric, numeric, text);
create or replace function public.salvar_meta_mes(p_mes date, p_tempo_pct numeric, p_canc_pct numeric, p_cidade text default null, p_entregas integer default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_bloq('moderador');
  if p_mes is null then raise exception 'Escolha o mês.'; end if;
  if p_tempo_pct is not null and (p_tempo_pct < 0 or p_tempo_pct > 100) or p_canc_pct is not null and (p_canc_pct < 0 or p_canc_pct > 100) then
    raise exception 'As metas são porcentagens entre 0 e 100.'; end if;
  if p_entregas is not null and p_entregas < 0 then raise exception 'A meta de entregas não pode ser negativa.'; end if;
  if p_cidade is null or p_cidade = '*' then
    insert into public.metas_mes as m (mes, tempo_pct, canc_pct, entregas, por_nome)
    values (date_trunc('month', p_mes)::date, p_tempo_pct, p_canc_pct, p_entregas, public.nome_de(auth.uid()))
    on conflict (mes) do update set tempo_pct = excluded.tempo_pct, canc_pct = excluded.canc_pct, entregas = excluded.entregas, por_nome = excluded.por_nome, em = now();
    return;
  end if;
  if not exists (select 1 from public.cidades c where c.nome = p_cidade) then raise exception 'Cidade não encontrada.'; end if;
  if p_tempo_pct is null and p_canc_pct is null and p_entregas is null then
    delete from public.metas_cidade where mes = date_trunc('month', p_mes)::date and cidade = p_cidade;
    return;
  end if;
  insert into public.metas_cidade as m (mes, cidade, tempo_pct, canc_pct, entregas, por_nome)
  values (date_trunc('month', p_mes)::date, p_cidade, p_tempo_pct, p_canc_pct, p_entregas, public.nome_de(auth.uid()))
  on conflict (mes, cidade) do update set tempo_pct = excluded.tempo_pct, canc_pct = excluded.canc_pct, entregas = excluded.entregas, por_nome = excluded.por_nome, em = now();
end $$;

create or replace function public.metas_monitor(p_ano integer default null, p_cidade text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ano integer := coalesce(p_ano, extract(year from public.hoje_brasilia())::int);
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_cidade is null or p_cidade = '*' then
    return (select coalesce(jsonb_agg(jsonb_build_object('mes', mes, 'tempo_pct', tempo_pct, 'canc_pct', canc_pct, 'entregas', entregas, 'por', por_nome) order by mes), '[]')
              from public.metas_mes where extract(year from mes) = ano);
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('mes', m.mes, 'tempo_pct', coalesce(c.tempo_pct, m.tempo_pct), 'canc_pct', coalesce(c.canc_pct, m.canc_pct),
                   'entregas', c.entregas, 'da_cidade', c.mes is not null, 'por', coalesce(c.por_nome, m.por_nome)) order by m.mes), '[]')
            from (select mes, tempo_pct, canc_pct, por_nome from public.metas_mes where extract(year from mes) = ano
                  union select mes, null, null, null from public.metas_cidade
                         where cidade = p_cidade and extract(year from mes) = ano and mes not in (select mes from public.metas_mes)) m
            left join public.metas_cidade c on c.mes = m.mes and c.cidade = p_cidade);
end $$;

grant execute on function public.salvar_meta_mes(date, numeric, numeric, text, integer) to authenticated;
grant execute on function public.metas_monitor(integer, text) to authenticated;
