-- 009z30 "Metas por cidade" (30/11/2026, pedido do usuário)
-- A 009z24 guardava uma meta só por mês (a META GERAL da planilha) e o Calendário comparava todas as cidades com ela.
-- A planilha também tem a META POR CIDADE: agora cada cidade usa a meta dela no mês; sem meta própria, cai na geral.
-- "Todas as cidades" continua com a geral.
--  - metas_cidade (mês, cidade, tempo_pct, canc_pct), sem políticas (só pelas funções);
--  - monitor_calendario: meta_tempo/meta_canc = a da cidade, senão a geral, e meta_cidade (verdadeiro quando é a da
--    cidade), trocado via pg_get_functiondef;
--  - salvar_meta_mes ganha p_cidade (nulo = meta geral; com cidade e as duas metas vazias = tira a meta da cidade);
--  - metas_monitor ganha p_cidade (as metas da cidade no ano).
-- Os números da empresa vão por SQL privado, fora do repositório. Pode rodar de novo.

create table if not exists public.metas_cidade (
  mes date not null,
  cidade text not null,
  tempo_pct numeric,
  canc_pct numeric,
  por_nome text,
  em timestamptz not null default now(),
  primary key (mes, cidade),
  constraint metas_cidade_mes_dia1 check (extract(day from mes) = 1)
);
alter table public.metas_cidade enable row level security;

do $$
declare def text; novo text;
begin
  def := pg_get_functiondef('public.monitor_calendario(text, date)'::regprocedure);
  if def like '%metas_cidade%' then return; end if;
  novo := replace(def, 'left join public.metas_mes mt on mt.mes = date_trunc(''month'', d.dia)::date',
    'left join public.metas_mes mt on mt.mes = date_trunc(''month'', d.dia)::date
            left join public.metas_cidade mtc on not todas and mtc.cidade = cid and mtc.mes = date_trunc(''month'', d.dia)::date');
  novo := replace(novo, 'mt.tempo_pct meta_tempo, mt.canc_pct meta_canc',
    'coalesce(mtc.tempo_pct, mt.tempo_pct) meta_tempo, coalesce(mtc.canc_pct, mt.canc_pct) meta_canc, mtc.mes is not null meta_cidade');
  novo := replace(novo, '''meta_canc'', p.meta_canc,', '''meta_canc'', p.meta_canc, ''meta_cidade'', p.meta_cidade,');
  if novo = def or novo not like '%mtc.cidade = cid%' or novo not like '%coalesce(mtc.tempo_pct%' or novo not like '%''meta_cidade'', p.meta_cidade%' then
    raise exception 'monitor_calendario não tem o trecho esperado das metas (rode a 009z24 e a 009z25 antes).';
  end if;
  execute novo;
end $$;

drop function if exists public.salvar_meta_mes(date, numeric, numeric);
create or replace function public.salvar_meta_mes(p_mes date, p_tempo_pct numeric, p_canc_pct numeric, p_cidade text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_bloq('moderador');
  if p_mes is null then raise exception 'Escolha o mês.'; end if;
  if p_tempo_pct is not null and (p_tempo_pct < 0 or p_tempo_pct > 100) or p_canc_pct is not null and (p_canc_pct < 0 or p_canc_pct > 100) then
    raise exception 'As metas são porcentagens entre 0 e 100.'; end if;
  if p_cidade is null or p_cidade = '*' then
    insert into public.metas_mes as m (mes, tempo_pct, canc_pct, por_nome)
    values (date_trunc('month', p_mes)::date, p_tempo_pct, p_canc_pct, public.nome_de(auth.uid()))
    on conflict (mes) do update set tempo_pct = excluded.tempo_pct, canc_pct = excluded.canc_pct, por_nome = excluded.por_nome, em = now();
    return;
  end if;
  if not exists (select 1 from public.cidades c where c.nome = p_cidade) then raise exception 'Cidade não encontrada.'; end if;
  if p_tempo_pct is null and p_canc_pct is null then
    delete from public.metas_cidade where mes = date_trunc('month', p_mes)::date and cidade = p_cidade;
    return;
  end if;
  insert into public.metas_cidade as m (mes, cidade, tempo_pct, canc_pct, por_nome)
  values (date_trunc('month', p_mes)::date, p_cidade, p_tempo_pct, p_canc_pct, public.nome_de(auth.uid()))
  on conflict (mes, cidade) do update set tempo_pct = excluded.tempo_pct, canc_pct = excluded.canc_pct, por_nome = excluded.por_nome, em = now();
end $$;

drop function if exists public.metas_monitor(integer);
create or replace function public.metas_monitor(p_ano integer default null, p_cidade text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ano integer := coalesce(p_ano, extract(year from public.hoje_brasilia())::int);
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if p_cidade is null or p_cidade = '*' then
    return (select coalesce(jsonb_agg(jsonb_build_object('mes', mes, 'tempo_pct', tempo_pct, 'canc_pct', canc_pct, 'por', por_nome) order by mes), '[]')
              from public.metas_mes where extract(year from mes) = ano);
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('mes', m.mes, 'tempo_pct', coalesce(c.tempo_pct, m.tempo_pct), 'canc_pct', coalesce(c.canc_pct, m.canc_pct),
                   'da_cidade', c.mes is not null, 'por', coalesce(c.por_nome, m.por_nome)) order by m.mes), '[]')
            from (select mes, tempo_pct, canc_pct, por_nome from public.metas_mes where extract(year from mes) = ano
                  union select mes, null, null, null from public.metas_cidade
                         where cidade = p_cidade and extract(year from mes) = ano and mes not in (select mes from public.metas_mes)) m
            left join public.metas_cidade c on c.mes = m.mes and c.cidade = p_cidade);
end $$;

grant execute on function public.salvar_meta_mes(date, numeric, numeric, text) to authenticated;
grant execute on function public.metas_monitor(integer, text) to authenticated;
