-- 0.1.7 "Preventiva para todos" (08/12/2026, pedido do usuário)
-- 1) Qualquer papel nas restrições (suporte, monitorador, moderador) registra a restrição preventiva.
-- 2) A tratativa vai para o responsável da cidade (tarefa `tratativa`, como nas restrições com prazo): é ele quem conversa
--    com o entregador. Liberar a preventiva resolve a tratativa; resolver a tratativa libera a preventiva
--    (sem texto, fica "Contato feito com o responsável."). Liberar continua só com monitorador e moderador.
-- 3) As preventivas ativas sem tratativa ganham a delas.
-- Pode rodar de novo. Depende da v0.1.3.

create or replace function public.registrar_restricao_preventiva(p_id_app text, p_cidade text default null, p_observacao text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id     text := regexp_replace(coalesce(p_id_app, ''), '[^A-Za-z0-9]', '', 'g');
  v_cidade text := nullif(upper(regexp_replace(btrim(coalesce(p_cidade, '')), '\s+', ' ', 'g')), '');
  v_obs    text := nullif(btrim(coalesce(p_observacao, '')), '');
  quem     text := (select nome from public.membros where email = public.meu_email());
  i        public.infracoes;
  b        public.bloqueios;
  conh     record;
  resp     jsonb;
  pend     boolean;
  oc       record;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if length(v_id) < 4 then raise exception 'Preencha o ID do entregador.'; end if;
  if length(coalesce(v_obs, '')) > 600 then raise exception 'A observação pode ter no máximo 600 caracteres.'; end if;
  select * into i from public.infracoes where nome = 'Atraso na Coleta ou na Entrega Sem Justificativa' and not leve;
  if i.id is null then raise exception 'Não achei a infração de atraso nas regras.'; end if;
  perform pg_advisory_xact_lock(hashtext(lower(v_id)));
  if exists (select 1 from public.bloqueios x where lower(x.id_app) = lower(v_id) and public.situacao_bloqueio(x) in ('bloqueado', 'encerramento')) then
    raise exception 'Este entregador já está com uma restrição agora.';
  end if;
  select * into conh from public.dados_conhecidos(v_id);
  v_cidade := coalesce(v_cidade, conh.cidade);
  if v_cidade is null then raise exception 'Não sei a cidade deste entregador: escolha a cidade.'; end if;
  if not exists (select 1 from public.cidades where nome = v_cidade) then raise exception 'Escolha uma cidade da lista.'; end if;
  resp := public.contato_da_cidade(v_cidade);
  if resp is null then
    raise exception '% ainda não tem responsável. A restrição preventiva precisa de alguém para o entregador procurar.', v_cidade;
  end if;
  pend := conh.nome is null;
  select * into oc from public.calcular_ocorrencia(v_id, i.id, now());
  insert into public.bloqueios (id_app, nome_entregador, cidade, infracao_id, infracao, ocorrencia, ocorrencia_total,
                                horas, inicio, fim, registrado_por, registrado_por_nome, observacao, leve, dados_pendentes, preventiva)
  values (v_id, coalesce(conh.nome, '(a completar)'), v_cidade, i.id, i.nome, oc.ocorrencia, oc.total,
          0, now(), null, auth.uid(), quem, coalesce(v_obs, 'Restrição preventiva pelos tempos de entrega.'), false, pend, true)
  returning * into b;
  -- 0.1.7: a tratativa (conversar com o entregador e liberar) vai para o responsável da cidade
  insert into public.tarefas (tipo, bloqueio_id, cidade, responsavel_email)
  values ('tratativa', b.id, b.cidade, public.responsavel_da_cidade(b.cidade));
  insert into public.eventos_bloqueio (bloqueio_id, tipo, por, por_nome, em, detalhe)
  values (b.id, 'registrado', auth.uid(), quem, b.inicio,
          b.ocorrencia || 'ª ocorrência · restrição preventiva, até falar com ' || (resp->>'nome'));
  return jsonb_build_object('id', b.id, 'ocorrencia', b.ocorrencia, 'nome', case when pend then null else b.nome_entregador end,
    'cidade', b.cidade, 'responsavel', resp, 'bloqueio', public.json_bloqueio(b));
end $$;


create or replace function public.liberar_bloqueio(p_bloqueio uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bloqueios; quem text := (select nome from public.membros where email = public.meu_email());
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  select * into b from public.bloqueios where id = p_bloqueio for update;
  if b.id is null then raise exception 'Bloqueio não encontrado.'; end if;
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


-- Resolver a tratativa de uma preventiva libera a restrição (corpo inteiro; antes na 002)
create or replace function public.concluir_tratativa(p_tarefa uuid, p_nota text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  t    public.tarefas;
  b    public.bloqueios;
  p    public.papel := public.exigir_bloq('moderador', 'monitorador');
  quem text := (select nome from public.membros where email = public.meu_email());
begin
  select * into t from public.tarefas where id = p_tarefa for update;
  if t.id is null then raise exception 'Tarefa não encontrada.'; end if;
  if t.status <> 'pendente' then raise exception 'Esta tratativa já foi concluída.'; end if;
  if t.tipo = 'completar_dados' then raise exception 'Use "Completar dados" para esta tarefa.'; end if;
  if p = 'monitorador' and t.responsavel_email is distinct from public.meu_email() then
    raise exception 'Esta tratativa é de outro responsável.' using errcode = '42501';
  end if;
  select * into b from public.bloqueios where id = t.bloqueio_id;
  if b.preventiva and public.situacao_bloqueio(b) = 'bloqueado' then
    perform public.liberar_bloqueio(b.id, coalesce(nullif(btrim(coalesce(p_nota, '')), ''), 'Contato feito com o responsável.'));
    return;
  end if;
  update public.tarefas set status = 'concluida', concluida_em = now(), concluida_por = auth.uid(),
         nota = left(nullif(btrim(coalesce(p_nota, '')), ''), 600)
   where id = t.id;
  insert into public.eventos_bloqueio (bloqueio_id, tipo, por, por_nome, detalhe)
  values (b.id, 'tratativa_concluida', auth.uid(), quem, nullif(btrim(coalesce(p_nota, '')), ''));
  perform public.notificar(b.registrado_por,
    format('Tratativa realizada por %s: %s (%s). %s', quem, b.nome_entregador, b.infracao,
           case when b.horas is null then 'Parceria encerrada.'
                when public.situacao_bloqueio(b) = 'bloqueado' then 'O bloqueio continua até ' || to_char(b.fim at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || '.'
                else 'O bloqueio já terminou.' end),
    '#bloqueios/meus');
end $$;

-- As preventivas ativas que nasceram sem tratativa ganham a delas
insert into public.tarefas (tipo, bloqueio_id, cidade, responsavel_email)
select 'tratativa', b.id, b.cidade, public.responsavel_da_cidade(b.cidade)
  from public.bloqueios b
 where b.preventiva and public.situacao_bloqueio(b) = 'bloqueado'
   and not exists (select 1 from public.tarefas t where t.bloqueio_id = b.id);

grant execute on function public.registrar_restricao_preventiva(text, text, text), public.liberar_bloqueio(uuid, text),
  public.concluir_tratativa(uuid, text) to authenticated;
