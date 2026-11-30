-- 009z28 "Cidade rápida" (30/11/2026, defeito real: "canceling statement due to statement timeout" na aba Cidade
-- do Monitoramento, com a lista de cidades vazia)
-- Medido no Supabase: ler pedidos_resumo inteira (86 mil linhas) leva ~1,6 s, e monitor_cidade lia a tabela inteira
-- duas vezes só para escolher a cidade padrão e montar a lista de cidades, mais uma para o último dia da cidade
-- (não havia índice por cidade) e várias para os números do período: passava do limite de tempo.
--  1. índices (cidade, dia) nos três resumos usados por cidade;
--  2. a lista de cidades e a cidade padrão do Calendário, da Cidade e das Entregadores saem de pedidos_dia
--     (uma linha por dia e cidade, ~2 mil linhas), não dos resumos grandes; só cidades com entregas (pedidos > 0),
--     como antes (uma cidade só com cancelados não tinha linha nos resumos).
-- Pode rodar de novo.

create index if not exists pedidos_resumo_cidade_dia_idx on public.pedidos_resumo (cidade, dia);
create index if not exists pedidos_resumo_bairro_cidade_dia_idx on public.pedidos_resumo_bairro (cidade, dia);
create index if not exists pedidos_resumo_cancel_cidade_dia_idx on public.pedidos_resumo_cancel (cidade, dia);
create index if not exists pedidos_dia_cidade_idx on public.pedidos_dia (cidade, dia);

do $$
declare f record; def text; novo text;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('monitor_cidade', 'monitor_calendario', 'monitor_entregadores')
  loop
    def := pg_get_functiondef(f.oid);
    novo := replace(def, 'select cidade from public.pedidos_resumo where (cidade in (select cm_.nome from public.cidades cm_)) group by 1',
                         'select cidade from public.pedidos_dia where pedidos > 0 and (cidade in (select cm_.nome from public.cidades cm_)) group by 1');
    novo := replace(novo, 'select distinct cidade c from public.pedidos_resumo where (cidade in',
                          'select distinct cidade c from public.pedidos_dia where pedidos > 0 and (cidade in');
    novo := replace(novo, 'jsonb_agg(distinct cidade order by cidade) from public.pedidos_resumo_entregador where (cidade in',
                          'jsonb_agg(distinct cidade order by cidade) from public.pedidos_dia where pedidos > 0 and (cidade in');
    if novo <> def then execute novo; end if;
  end loop;
end $$;

-- conferência: nenhuma das três lê mais um resumo inteiro para a lista de cidades
do $$
declare resto text;
begin
  select string_agg(p.proname, ', ') into resto from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('monitor_cidade', 'monitor_calendario', 'monitor_entregadores')
     and (p.prosrc like '%from public.pedidos_resumo where (cidade in (select cm_.nome from public.cidades cm_))%'
       or p.prosrc like '%distinct cidade order by cidade) from public.pedidos_resumo_entregador%');
  if resto is not null then raise exception 'Ainda leem o resumo inteiro para a lista de cidades: %', resto; end if;
end $$;

analyze public.pedidos_resumo;
analyze public.pedidos_resumo_bairro;
analyze public.pedidos_resumo_cancel;
analyze public.pedidos_dia;
