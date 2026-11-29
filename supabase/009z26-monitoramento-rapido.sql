-- 009z26 "Monitoramento rápido" (29/11/2026, defeito real: "canceling statement due to statement timeout" ao trocar
-- de tela no Monitoramento)
-- As funções do Monitoramento filtravam as cidades da Regras de equipe chamando public.cidade_monitorada(cidade)
-- linha por linha. Como ela é security definer, o Postgres não consegue juntá-la à consulta e chama a função
-- dezenas de milhares de vezes por tela (83 mil linhas: 237 ms no Postgres local contra 7 ms com a consulta direta;
-- o Supabase do plano grátis é umas 25 vezes mais lento, e passava do limite de tempo).
-- Esta migração troca, no corpo de cada função que usa a cidade_monitorada, a chamada pela consulta direta
-- (cidade in (select nome from public.cidades)), que o Postgres resolve de uma vez só. O resultado é o mesmo.
-- A função cidade_monitorada continua existindo (migrações antigas a usam). Pode rodar de novo.
-- Migração nova que reescrever uma função do Monitoramento por inteiro: usar a consulta direta, não a função.

do $$
declare f record; def text; novo text;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname <> 'cidade_monitorada' and p.prosrc like '%cidade_monitorada(%'
  loop
    def := pg_get_functiondef(f.oid);
    novo := regexp_replace(def, 'public\.cidade_monitorada\(([A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?)\)',
                           '(\1 in (select cm_.nome from public.cidades cm_))', 'g');
    if novo <> def then execute novo; end if;
  end loop;
end $$;

-- conferência: nenhuma função do Monitoramento chama mais a cidade_monitorada com uma coluna
do $$
declare resto text;
begin
  select string_agg(p.proname, ', ') into resto from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname <> 'cidade_monitorada'
     and p.prosrc ~ 'public\.cidade_monitorada\([A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?\)';
  if resto is not null then raise exception 'Ainda chamam cidade_monitorada linha por linha: %', resto; end if;
end $$;
