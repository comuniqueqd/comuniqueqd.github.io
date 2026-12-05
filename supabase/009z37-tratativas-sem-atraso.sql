-- 009z37 "Tratativas sem atraso" (05/12/2026, pedido do usuário)
-- Desde a 009z34 a tratativa se resolve sozinha quando a restrição termina: ela não atrasa mais.
-- tarefa_atrasada() passa a devolver sempre falso. Com isso:
--   * listar_tarefas e a ficha não marcam mais a tratativa como "atrasada";
--   * resumo_inicio().bloqueios.tratativas_atrasadas e o panorama do turno contam 0;
--   * verificar_atrasos() não avisa mais os moderadores ("Tratativa atrasada há N h").
-- O prazo da tratativa (parametros_bloqueio.tratativa_prazo_horas) continua guardado, sem uso na tela.
-- Pode rodar mais de uma vez.

create or replace function public.tarefa_atrasada(t public.tarefas)
returns boolean language sql stable security definer set search_path = public as $$
  select false
$$;
