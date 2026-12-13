-- 0.6.2 (13/12/2026, defeito visto pelo usuário): no Calendário, o quadro "Começaram a rodar" mostrava só o ID de quem
-- já tem entrega. O nome vinha do cadastro (que não tem mais nome desde a 0.1.0) ou da ficha; agora cai no nome das
-- entregas do Tableau. Troca só esse trecho de entregadores_do_dia (via pg_get_functiondef). Pode rodar de novo.
do $$
declare f text; velho text := 'coalesce(c.nome, (select nome from public.entregadores en where en.id_app = lower(c.id_app))) nome,';
begin
  f := pg_get_functiondef('public.entregadores_do_dia(text, date)'::regprocedure);
  if position('nome_tableau_' in f) = 0 then
    if position(velho in f) = 0 then raise exception 'v0.6.2: não achei o nome em entregadores_do_dia'; end if;
    f := replace(f, velho, 'coalesce(c.nome, (select nome from public.entregadores en where en.id_app = lower(c.id_app)),
                                        (select max(nome_tableau_.nome) from public.pedidos_resumo_entregador nome_tableau_
                                          where lower(nome_tableau_.entregador_id) = lower(c.id_app) and nome_tableau_.nome is not null)) nome,');
    execute f;
  end if;
end $$;
