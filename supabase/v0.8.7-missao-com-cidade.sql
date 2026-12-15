-- 0.8.7 (15/12/2026, pedido do usuário): "Outra tarefa" (tipo livre) pode guardar a cidade.
-- O botão "Sugerir missão: confirmar os combinados" do Calendário criava a tarefa sem cidade,
-- e a tela Tarefas para hoje contava essa tarefa no número de todas as cidades.
-- Pode rodar de novo.
do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.validar_campos_tarefa(text,jsonb)'::regprocedure) into d;
  if position($q$when 'livre' then obrig := array[]::text[]; opc := array['cidade'];$q$ in d) > 0 then return; end if;
  n := replace(d, $q$when 'livre' then obrig := array[]::text[]; opc := array[]::text[];$q$,
                  $q$when 'livre' then obrig := array[]::text[]; opc := array['cidade'];$q$);
  if n = d then raise exception 'validar_campos_tarefa: trecho do tipo livre não encontrado.'; end if;
  execute n;
end $$;

-- as missões de confirmar combinados que já existem ganham a cidade do título
update public.atividades a set cidade = c.nome
  from public.cidades c
 where a.tipo = 'livre' and a.cidade is null
   and a.titulo like 'Confirmar os combinados de % · %'
   and lower(split_part(c.nome, ' - ', 1)) = lower(btrim(split_part(a.titulo, ' · ', 2)));
