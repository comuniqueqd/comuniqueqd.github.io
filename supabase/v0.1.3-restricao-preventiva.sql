-- 0.1.3 "Restrição preventiva" (07/12/2026, pedido do usuário)
-- 1) Restrição preventiva: sem horas e sem prazo; fica até o entregador falar com o responsável da cidade, que libera.
--    Conta como ocorrência de atraso (infração "Atraso na Coleta ou na Entrega Sem Justificativa"): a próxima restrição
--    por atraso conta a preventiva na sequência (dentro da janela de 60 dias). Só monitorador e moderador registram,
--    e só em cidade com responsável.
-- 2) Mensagens: o contato do responsável da cidade no fim ({contato_final}); modelo novo `restricao_preventiva`.
-- Pode rodar de novo. Os telefones da equipe (membros.telefone) entram por SQL privado, fora do repositório.

alter table public.bloqueios add column if not exists preventiva boolean not null default false;
-- a preventiva grava horas = 0 e fim nulo (horas nulas continuam = encerramento de parceria)
alter table public.bloqueios drop constraint if exists bloqueios_horas_check;
alter table public.bloqueios add constraint bloqueios_horas_check check (horas > 0 or (preventiva and horas = 0));
alter table public.bloqueios drop constraint if exists bloqueios_check1;
alter table public.bloqueios add constraint bloqueios_check1 check ((horas is null) = (fim is null) or (preventiva and fim is null));

-- Situação: a preventiva continua "bloqueado" (com restrição agora) até ser liberada; não tem fim.
create or replace function public.situacao_bloqueio(b public.bloqueios)
returns text language sql stable as $$
  select case
    when b.liberado_em is not null and b.horas is null then 'revertido'
    when b.liberado_em is not null then 'liberado_antes'
    when b.preventiva then 'bloqueado'
    when b.horas is null then 'encerramento'
    when now() < b.fim then 'bloqueado'
    else 'liberado'
  end
$$;

-- Responsável da cidade (primeiro nome e telefone) para a mensagem ao entregador
create or replace function public.contato_da_cidade(p_cidade text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nome', split_part(btrim(m.nome), ' ', 1), 'telefone', nullif(btrim(coalesce(m.telefone, '')), ''))
    from public.membros m where m.email = public.responsavel_cidade_email(p_cidade)
$$;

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
    'responsavel', public.contato_da_cidade(b.cidade)) end
$$;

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
  perform public.exigir_bloq('moderador', 'monitorador');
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
  insert into public.eventos_bloqueio (bloqueio_id, tipo, por, por_nome, em, detalhe)
  values (b.id, 'registrado', auth.uid(), quem, b.inicio,
          b.ocorrencia || 'ª ocorrência · restrição preventiva, até falar com ' || (resp->>'nome'));
  return jsonb_build_object('id', b.id, 'ocorrencia', b.ocorrencia, 'nome', case when pend then null else b.nome_entregador end,
    'cidade', b.cidade, 'responsavel', resp, 'bloqueio', public.json_bloqueio(b));
end $$;

-- Liberar: o motivo é o que foi conversado; o aviso diz "restrição preventiva"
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

-- Aviso de Registros (corpo inteiro; supabase/funcoes/aviso_evento_bloqueio.sql): "registrou uma restrição preventiva" / "liberou a restrição preventiva"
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
        when 'realocada' then 'realocou a tratativa' when 'pendencia_resolvida' then 'marcou como resolvido (' || lower(coalesce(new.detalhe, 'pendência')) || ')' else new.tipo end,
      case when b.dados_pendentes then 'sem nome' else b.nome_entregador end, b.id_app, b.infracao,
      case when b.cidade is not null then ' · ' || b.cidade else '' end),
    '#ficha/' || lower(b.id_app), b.cidade, b.id_app, true, b.leve and new.tipo = 'registrado');
  return null;
end $function$;


-- Mensagens: contato do responsável no fim (o front monta {contato_final}: "Dúvidas? Fale com X: telefone." ou,
-- sem responsável, "Dúvidas? É só responder esta mensagem que a nossa equipe analisa.")
update public.modelos_mensagem set texto = replace(texto, 'Se acredita que houve algum engano, responda esta mensagem que nossa equipe analisa.', '{contato_final}')
 where chave in ('restricao', 'encerramento') and texto like '%Se acredita que houve algum engano, responda esta mensagem que nossa equipe analisa.%';
update public.modelos_mensagem set texto = replace(texto, 'Qualquer dúvida, é só chamar a gente.', '{contato_final}')
 where chave = 'leve' and texto like '%Qualquer dúvida, é só chamar a gente.%';
insert into public.modelos_mensagem (chave, grupo, tipo, opcao, titulo, texto, ordem)
values ('restricao_preventiva', 'bloqueio', 'restricao_preventiva', 1, 'Restrição preventiva',
$t$Olá, {nome}! Tudo bem?

Nos últimos dias, os seus tempos em {cidade} (para chegar na loja e para entregar ao cliente) ficaram acima do esperado. Por isso, a sua conta está com uma restrição temporária preventiva.

Ela termina assim que você falar com {responsavel}, responsável pela sua cidade, pelo {contato_responsavel}. Na conversa, vamos entender o que aconteceu e combinar como melhorar.

Contamos com você!$t$, 5)
on conflict (chave) do nothing;

grant execute on function public.registrar_restricao_preventiva(text, text, text), public.contato_da_cidade(text) to authenticated;
