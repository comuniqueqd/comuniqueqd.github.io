-- =====================================================================
-- 0.8.2 "Resolver a preventiva" (pedido do usuário, 15/12/2026)
-- A restrição preventiva pode ser resolvida (liberada) por qualquer pessoa com papel nas restrições, inclusive o
-- suporte, pelo botão Resolver do Atendimento. Liberar antes do prazo e reverter encerramento continuam só com
-- monitorador e moderador. liberar_bloqueio com corpo inteiro (o da v0.1.7 + a permissão). Pode rodar de novo.
-- =====================================================================

create or replace function public.liberar_bloqueio(p_bloqueio uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bloqueios; quem text := (select nome from public.membros where email = public.meu_email());
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  select * into b from public.bloqueios where id = p_bloqueio for update;
  if b.id is null then raise exception 'Bloqueio não encontrado.'; end if;
  -- 0.8.2: a preventiva qualquer um resolve; liberar antes do prazo e reverter encerramento continuam com monitorador e moderador
  if not b.preventiva and public.meu_papel_bloq() not in ('moderador', 'monitorador') then
    raise exception 'Seu acesso não permite esta ação.';
  end if;
  if coalesce(btrim(p_motivo), '') = '' then
    raise exception '%', case when b.preventiva then 'Escreva o que foi conversado com o entregador.'
                              when b.horas is null then 'Informe o motivo para reverter o encerramento.'
                              else 'Informe o motivo da liberação.' end;
  end if;
  if public.situacao_bloqueio(b) not in ('bloqueado', 'encerramento') then
    raise exception 'Este bloqueio não está ativo.';  -- o front traduz para "restrição" (App.u.restricao)
  end if;
  update public.bloqueios set liberado_em = now(), liberado_por = auth.uid(), motivo_liberacao = left(btrim(p_motivo), 300)
   where id = b.id;
  -- 0.1.7: liberar a preventiva resolve a tratativa dela
  if b.preventiva then
    update public.tarefas set status = 'concluida', concluida_em = now(), concluida_por = auth.uid(), nota = left(btrim(p_motivo), 600)
     where bloqueio_id = b.id and status = 'pendente' and tipo = 'tratativa';
  end if;
  insert into public.eventos_bloqueio (bloqueio_id, tipo, por, por_nome, detalhe)
  values (b.id, 'liberado_antes', auth.uid(), quem,
          case when b.preventiva then 'Restrição preventiva liberada: ' when b.horas is null then 'Encerramento revertido: ' else '' end
          || left(btrim(p_motivo), 300));
  perform public.notificar(b.registrado_por,
    case when b.preventiva
      then format('A restrição preventiva de %s foi liberada por %s: %s', b.nome_entregador, quem, btrim(p_motivo))
      when b.horas is null
      then format('O encerramento de parceria de %s (%s) foi revertido por %s: %s', b.nome_entregador, b.infracao, quem, btrim(p_motivo))
      else format('%s (%s) foi liberado antes do prazo por %s: %s', b.nome_entregador, b.infracao, quem, btrim(p_motivo)) end,
    '#ficha/' || lower(b.id_app));
end $$;

notify pgrst, 'reload schema';
