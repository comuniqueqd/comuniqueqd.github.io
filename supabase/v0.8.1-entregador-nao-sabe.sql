-- =====================================================================
-- 0.8.1 "O entregador ainda não sabe" (pedido do usuário, 15/12/2026)
-- Numa restrição, a marca "O entregador não pode saber da restrição ainda". Com ela marcada, toda mensagem
-- gerada para o entregador vira "ATENÇÃO: VERIFICAR COM O RESPONSÁVEL ANTES DE ENVIAR MENSAGEM (observação)".
-- Marcar: todos que registram restrições. Desmarcar: monitorador, moderador ou quem marcou.
-- Cada marcação fica no histórico da restrição (eventos_bloqueio).
-- Pode rodar de novo.
-- =====================================================================

alter table public.bloqueios add column if not exists sigilo boolean not null default false;
alter table public.bloqueios add column if not exists sigilo_por uuid;
alter table public.bloqueios add column if not exists sigilo_por_nome text;
alter table public.bloqueios add column if not exists sigilo_em timestamptz;

alter table public.eventos_bloqueio drop constraint if exists eventos_bloqueio_tipo_check;
alter table public.eventos_bloqueio add constraint eventos_bloqueio_tipo_check
  check (tipo in ('registrado', 'liberado_antes', 'tratativa_concluida', 'corrigido', 'revisado', 'realocada', 'pendencia_resolvida',
                  'sigilo_marcado', 'sigilo_desmarcado'));

-- marcar ou desmarcar; devolve a restrição (json_bloqueio)
create or replace function public.marcar_sigilo_restricao(p_bloqueio uuid, p_marcar boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare b public.bloqueios; quem text := (select nome from public.membros where email = public.meu_email());
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  select * into b from public.bloqueios where id = p_bloqueio for update;
  if b.id is null then raise exception 'Restrição não encontrada.'; end if;
  if b.leve then raise exception 'Infração leve não tem essa marca.'; end if;
  if coalesce(p_marcar, false) = b.sigilo then return public.json_bloqueio(b); end if;
  if not p_marcar and public.meu_papel_bloq() not in ('moderador', 'monitorador') and b.sigilo_por is distinct from auth.uid() then
    raise exception 'Só monitorador, moderador ou quem marcou pode desmarcar.';
  end if;
  update public.bloqueios set sigilo = p_marcar,
         sigilo_por = case when p_marcar then auth.uid() end,
         sigilo_por_nome = case when p_marcar then quem end,
         sigilo_em = case when p_marcar then now() end
   where id = b.id returning * into b;
  insert into public.eventos_bloqueio (bloqueio_id, tipo, por, por_nome)
    values (b.id, case when p_marcar then 'sigilo_marcado' else 'sigilo_desmarcado' end, auth.uid(), quem);
  return public.json_bloqueio(b);
end $$;

-- json_bloqueio: corpo inteiro (o da v0.1.3) + a marca
create or replace function public.json_bloqueio(b public.bloqueios)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.uid() is not null and public.meu_papel_bloq() is null then null else jsonb_build_object(
    'id', b.id, 'id_app', b.id_app, 'nome', b.nome_entregador, 'cidade', b.cidade,
    'infracao_id', b.infracao_id, 'infracao', b.infracao, 'ocorrencia', b.ocorrencia, 'ocorrencia_total', b.ocorrencia_total,
    'horas', b.horas, 'inicio', b.inicio, 'fim', b.fim, 'situacao', public.situacao_bloqueio(b),
    'liberado_em', b.liberado_em, 'liberado_por_nome', case when b.liberado_por is not null then public.nome_de(b.liberado_por) end,
    'motivo_liberacao', b.motivo_liberacao,
    'registrado_por', b.registrado_por, 'registrado_por_nome', b.registrado_por_nome,
    'observacao', b.observacao, 'importado', b.importado, 'revisar', b.revisar,
    'leve', b.leve, 'dados_pendentes', b.dados_pendentes, 'gerou_bloqueio', b.gerou_bloqueio,
    'corrigido', exists (select 1 from public.eventos_bloqueio e where e.bloqueio_id = b.id and e.tipo = 'corrigido'),
    'anexos', (select count(*) from public.anexos a where a.bloqueio_id = b.id),
    'tarefa', (select public.json_tarefa(t) from public.tarefas t where t.bloqueio_id = b.id),
    'preventiva', b.preventiva,
    'responsavel', public.contato_da_cidade(b.cidade),
    'sigilo', b.sigilo, 'sigilo_por_nome', b.sigilo_por_nome, 'sigilo_em', b.sigilo_em,
    'pode_tirar_sigilo', b.sigilo and (public.meu_papel_bloq() in ('moderador', 'monitorador') or b.sigilo_por = auth.uid())) end
$$;

-- o aviso de Registros entende a marca (corpo inteiro; supabase/funcoes/aviso_evento_bloqueio.sql)
CREATE OR REPLACE FUNCTION public.aviso_evento_bloqueio()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare b public.bloqueios; quem text;
begin
  select * into b from public.bloqueios where id = new.bloqueio_id;
  if b.id is null then return null; end if;
  quem := coalesce(new.por_nome, public.nome_de(new.por), 'Alguém');
  perform public.avisar_registro('bloqueios',
    format('%s %s: %s (%s) · %s%s', quem,
      case new.tipo
        when 'registrado' then case when b.preventiva then 'registrou uma restrição preventiva' when b.leve then 'registrou uma infração leve' else 'registrou um bloqueio' end
        when 'liberado_antes' then case when b.preventiva then 'liberou a restrição preventiva' when b.horas is null then 'reverteu o encerramento' else 'liberou antes do prazo' end
        when 'tratativa_concluida' then 'concluiu a tratativa'
        when 'corrigido' then 'corrigiu os dados do bloqueio' when 'revisado' then 'marcou o bloqueio como revisado'
        when 'realocada' then 'realocou a tratativa' when 'pendencia_resolvida' then 'marcou como resolvido (' || lower(coalesce(new.detalhe, 'pendência')) || ')'
        when 'sigilo_marcado' then 'marcou que o entregador ainda não pode saber da restrição'
        when 'sigilo_desmarcado' then 'liberou a mensagem da restrição ao entregador' else new.tipo end,
      case when b.dados_pendentes then 'sem nome' else b.nome_entregador end, b.id_app, b.infracao,
      case when b.cidade is not null then ' · ' || b.cidade else '' end),
    '#ficha/' || lower(b.id_app), b.cidade, b.id_app, true, b.leve and new.tipo = 'registrado');
  return null;
end $function$;

grant execute on function public.marcar_sigilo_restricao(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
