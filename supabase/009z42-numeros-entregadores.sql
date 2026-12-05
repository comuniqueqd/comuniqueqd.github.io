-- 009z42 "Espera na loja e rota" (05/12/2026, pedido do usuário)
-- Dois números a mais no quadro "Os números dos entregadores" da Tarefas para hoje:
--   tempo de espera na loja (média por pedido) e atrasos de entregador com vários pedidos (causa "rota").
-- Só função nova (não redefine nada). Pode rodar de novo.

create or replace function public.numeros_entregadores_hoje(p_cidade text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.papel := public.exigir_bloq('moderador', 'monitorador');
        tudo boolean := p_cidade = '*'; cs text[]; lim int; ref date;
begin
  if coalesce(p_cidade, '') = '' then return null; end if;
  -- consulta direta às cidades da Regras de equipe (não usar cidade_monitorada: ver 009z26)
  cs := case when tudo then array(select c.nome from public.cidades c where c.ativa is not false) else array[p_cidade] end;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  select max(dia) into ref from public.pedidos_dia where cidade = any(cs) and pedidos > 0;
  if ref is null then return null; end if;
  return (select jsonb_build_object('ate', ref,
      'pedidos', w.p1, 'atraso', w.a1,
      'espera', round(w.es1, 1), 'espera_antes', round(w.es0, 1), 'espera10', w.e10,
      'rota', w.r1, 'rota_antes', w.r0,
      'rota_pct', round(w.r1::numeric * 100 / nullif(w.a1, 0), 0),
      'rota_pontos', round(w.r1::numeric * 100 / nullif(w.p1, 0), 1))
    from (select sum(pedidos) filter (where dia > ref - 7) p1, sum(atraso) filter (where dia > ref - 7) a1,
                 sum(soma_espera) filter (where dia > ref - 7) / nullif(sum(n_espera) filter (where dia > ref - 7), 0) es1,
                 sum(soma_espera) filter (where dia <= ref - 7) / nullif(sum(n_espera) filter (where dia <= ref - 7), 0) es0,
                 sum(espera10) filter (where dia > ref - 7) e10,
                 sum(at_rota) filter (where dia > ref - 7) r1, sum(at_rota) filter (where dia <= ref - 7) r0
            from public.pedidos_resumo where cidade = any(cs) and dia between ref - 13 and ref and atraso_min = lim) w);
end $$;

revoke execute on function public.numeros_entregadores_hoje(text) from public, anon;
grant execute on function public.numeros_entregadores_hoje(text) to authenticated;
notify pgrst, 'reload schema';
