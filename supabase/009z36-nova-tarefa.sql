-- 009z36 "Nova tarefa" (05/12/2026, prévia aprovada pelo usuário)
-- A aba Tarefas vira só para criar (Nova tarefa) e as tarefas deixam de ter prazo: cada tipo tem uma previsão de resolução,
-- que é só referência. Aqui:
--  - tipos_tarefa ganha ativo e descricao; tipos novos/renomeados: Buscar novos entregadores (7 dias), Contato com entregador
--    (48 h, motivos de lista), Contato com estabelecimento (48 h, motivos de lista), Comunicado para entregadores (48 h),
--    Aprovar entregadores/parceiros (atividades da equipe, sem previsão) e Outra tarefa; saem Pedido com problema, Pagamento ao
--    entregador e Revisar registro (as abertas fecham sozinhas e as recorrentes desses tipos ficam desligadas);
--  - prazo some: toda atividade nasce sem prazo e com previsao = agora + horas do tipo (gatilho aag_tarefa_previsao);
--    as que estavam abertas passam o prazo para a previsão;
--  - criar_tarefa(..., p_responsavel): "Para quem" = Responsável pela cidade (padrão no site), Toda a equipe ou Escolher pessoas;
--  - atividade da equipe: só moderador conclui antes da meta (concluir_atividade e json_atividade com o corpo inteiro).
-- Pode rodar de novo.

alter table public.tipos_tarefa add column if not exists ativo boolean not null default true;
alter table public.tipos_tarefa add column if not exists descricao text;
update public.tipos_tarefa set nome = x.nome, prazo_horas = x.h, ordem = x.o, ativo = x.at, descricao = x.d
  from (values
    ('procurar_entregador', 'Buscar novos entregadores', 168::numeric, 1, true, 'A cidade está com pouca oferta de entregadores em alguns horários: buscar gente nova para a região.'),
    ('contato_entregador', 'Contato com entregador', 48, 2, true, 'Falar com um entregador sobre dificuldades para entregar, conduta no suporte ou outro assunto.'),
    ('fazer_contato', 'Contato com estabelecimento', 48, 3, true, 'Falar com um parceiro: baixa de pedidos, tempo de entrega, acordo, treinamento ou dúvidas.'),
    ('criar_comunicado', 'Comunicado para entregadores', 48, 4, true, 'Preparar um aviso para os entregadores de uma cidade.'),
    ('ativar_entregadores', 'Aprovar entregadores', null, 5, true, 'Meta da equipe numa cidade. Toda aprovação conta sozinha e ela fecha ao bater a meta.'),
    ('ativar_parceiro', 'Aprovar parceiros', null, 6, true, 'Meta de parceiros ativados numa cidade. Conta sozinha a cada parceiro ativado.'),
    ('livre', 'Outra tarefa', null, 7, true, 'Qualquer outra coisa, escrita com as suas palavras.'),
    ('pedido_problema', 'Pedido com problema', 4, 90, false, null),
    ('pagamento_entregador', 'Pagamento ao entregador', 24, 91, false, null),
    ('revisar_registro', 'Revisar registro', 48, 92, false, null)) x(tipo, nome, h, o, at, d)
 where tipos_tarefa.tipo = x.tipo;

create or replace function public.motivos_contato_entregador()
returns text[] language sql immutable as $$
  select array['Dificuldades para entregar', 'Má conduta no suporte', 'Prestação de contas', 'Retorno de itens',
               'Confirmação de entrega', 'Problema com o veículo', 'Outro']
$$;
create or replace function public.motivos_contato_estabelecimento()
returns text[] language sql immutable as $$
  select array['Verificar baixa de pedidos', 'Verificar tempo de entrega', 'Realizar acordo', 'Fazer treinamento', 'Tirar dúvidas', 'Outro']
$$;

-- campos (corpo inteiro; igual a supabase/funcoes/validar_campos_tarefa.sql): contato com entregador sem "é tratativa?",
-- com a cidade; buscar entregadores com os horários; os motivos antigos do contato continuam valendo nas recorrentes
CREATE OR REPLACE FUNCTION public.validar_campos_tarefa(p_tipo text, p_campos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  c jsonb := coalesce(p_campos, '{}');
  saida jsonb := '{}';
  k text;
  v text;
  n numeric;
  obrig text[];
  opc text[];
begin
  if jsonb_typeof(c) <> 'object' then raise exception 'Campos inválidos.'; end if;
  case p_tipo
    when 'ativar_entregadores', 'ativar_parceiro' then obrig := array['cidade', 'quantidade']; opc := array['motivo'];
    when 'fazer_contato' then obrig := array['contato', 'cidade', 'motivo']; opc := array['telefone', 'detalhe'];
    when 'contato_entregador' then obrig := array['id_app']; opc := array['cidade', 'tratativa', 'motivo', 'detalhe'];
    when 'pedido_problema' then obrig := array['pedido', 'cidade', 'problema']; opc := array[]::text[];
    when 'pagamento_entregador' then obrig := array['id_app', 'valor', 'motivo']; opc := array[]::text[];
    when 'revisar_registro' then obrig := array['referencia', 'motivo']; opc := array[]::text[];
    when 'criar_comunicado' then obrig := array['cidade', 'motivo']; opc := array[]::text[];
    when 'procurar_entregador' then obrig := array['cidade']; opc := array['horarios', 'detalhe'];
    when 'livre' then obrig := array[]::text[]; opc := array[]::text[];
    else raise exception 'Tipo de tarefa desconhecido.';
  end case;
  foreach k in array obrig || opc loop
    v := nullif(btrim(coalesce(c->>k, '')), '');
    if v is null then
      if k = any (obrig) then
        raise exception 'Preencha: %.', case k when 'cidade' then 'a cidade' when 'quantidade' then 'a quantidade' when 'contato' then 'o nome do estabelecimento'
          when 'motivo' then 'o motivo' when 'id_app' then 'o ID do entregador' when 'tratativa' then 'se é tratativa' when 'pedido' then 'o código do pedido'
          when 'problema' then 'o problema' when 'valor' then 'o valor' when 'referencia' then 'o registro a revisar' else k end;
      end if;
      continue;
    end if;
    if length(v) > 600 then raise exception 'Um dos campos passou de 600 caracteres.'; end if;
    if k = 'quantidade' then
      begin n := v::numeric; exception when others then raise exception 'A quantidade precisa ser um número.'; end;
      if n < 1 or n > 1000 or n <> trunc(n) then raise exception 'A quantidade vai de 1 a 1000.'; end if;
      saida := saida || jsonb_build_object(k, n::int);
    elsif k = 'valor' then
      begin n := replace(v, ',', '.')::numeric; exception when others then raise exception 'O valor precisa ser um número.'; end;
      if n <= 0 or n > 100000 then raise exception 'O valor precisa ser maior que zero.'; end if;
      saida := saida || jsonb_build_object(k, round(n, 2));
    elsif k = 'tratativa' then
      if v not in ('true', 'false', 'sim', 'nao', 'não') then raise exception 'Diga se é tratativa.'; end if;
      saida := saida || jsonb_build_object(k, v in ('true', 'sim'));
    elsif k = 'id_app' then
      if v !~ '^[A-Za-z0-9]{4,40}$' then raise exception 'O ID do entregador tem só letras e números (4 a 40).'; end if;
      saida := saida || jsonb_build_object(k, lower(v));
    elsif k = 'cidade' then
      saida := saida || jsonb_build_object(k, upper(v));
    else
      saida := saida || jsonb_build_object(k, v);
    end if;
  end loop;
  if p_tipo = 'contato_entregador' and not coalesce((saida->>'tratativa')::boolean, false)
     and not coalesce(saida->>'motivo' = any (public.motivos_contato_entregador() || array['Solicitação de troca', 'Ajuda por conta de veículo']), false) then
    raise exception 'Escolha o motivo do contato.';
  end if;
  return saida;
end $function$;

create or replace function public.titulo_tarefa(p_tipo text, c jsonb, p_titulo text default null)
returns text language sql stable set search_path = public as $$
  select left(case p_tipo
    when 'ativar_entregadores' then format('Aprovar %s %s · %s', c->>'quantidade',
                                           case when (c->>'quantidade') = '1' then 'entregador' else 'entregadores' end, c->>'cidade')
    when 'ativar_parceiro' then format('Aprovar %s %s · %s', c->>'quantidade',
                                       case when (c->>'quantidade') = '1' then 'parceiro' else 'parceiros' end, c->>'cidade')
    when 'fazer_contato' then format('Contato com estabelecimento: %s · %s', c->>'contato', c->>'cidade')
    when 'contato_entregador' then format('Contato com entregador %s%s', coalesce((select e.nome from public.entregadores e where e.id_app = c->>'id_app'), c->>'id_app'),
                                          case when coalesce((c->>'tratativa')::boolean, false) then ' · tratativa' else ' · ' || (c->>'motivo') end)
    when 'pedido_problema' then format('Pedido com problema: %s · %s', c->>'pedido', c->>'cidade')
    when 'pagamento_entregador' then format('Pagamento ao entregador %s · R$ %s', coalesce((select e.nome from public.entregadores e where e.id_app = c->>'id_app'), c->>'id_app'),
                                            replace(to_char((c->>'valor')::numeric, 'FM999990.00'), '.', ','))
    when 'revisar_registro' then format('Revisar registro: %s', c->>'referencia')
    when 'criar_comunicado' then format('Comunicado para entregadores · %s', c->>'cidade')
    when 'procurar_entregador' then format('Buscar novos entregadores · %s', c->>'cidade')
    else btrim(coalesce(p_titulo, '')) end, 150)
$$;

create or replace function public.tipos_tarefa()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  return jsonb_build_object('tipos', coalesce((select jsonb_agg(to_jsonb(t) order by t.ordem) from public.tipos_tarefa t where t.ativo), '[]'),
                            'motivos_contato', to_jsonb(public.motivos_contato_entregador()),
                            'motivos_estabelecimento', to_jsonb(public.motivos_contato_estabelecimento()));
end $$;

-- sem prazo: a tarefa nasce com a previsão do tipo (só referência; ninguém é avisado quando passa)
create or replace function public.tarefa_previsao()
returns trigger language plpgsql set search_path = public as $$
declare h numeric;
begin
  if new.modo = 'solicitacao' and not coalesce(new.automatica, false) and new.previsao is null then
    select prazo_horas into h from public.tipos_tarefa where tipo = coalesce(new.tipo, 'livre');
    if h is not null then new.previsao := now() + h * interval '1 hour'; end if;
  end if;
  new.prazo := null; new.prazo_avisado_em := null;
  return new;
end $$;
drop trigger if exists aag_tarefa_previsao on public.atividades;
create trigger aag_tarefa_previsao before insert on public.atividades for each row execute function public.tarefa_previsao();

-- as abertas: o prazo vira previsão
update public.atividades set previsao = coalesce(previsao, prazo), prazo = null, prazo_avisado_em = null
 where status <> 'concluida' and prazo is not null;
-- os tipos que saíram: as abertas fecham sozinhas e as recorrentes ficam desligadas
update public.atividades set status = 'concluida', concluida_em = now(), concluida_por_nome = 'Comunique',
       pausa_seg = pausa_seg + coalesce(extract(epoch from now() - aguardando_desde)::int, 0), aguardando_desde = null,
       nota = 'Fechada sozinha: este tipo de tarefa saiu do Comunique.'
 where tipo in ('pedido_problema', 'pagamento_entregador', 'revisar_registro') and status in ('aberta', 'aceita');
update public.tarefas_recorrentes set ativa = false where tipo in ('pedido_problema', 'pagamento_entregador', 'revisar_registro') and ativa;

-- criar_tarefa com "Para quem": p_responsavel = o responsável pela cidade (sem responsável, vai para toda a equipe)
drop function if exists public.criar_tarefa(text, jsonb, text, text, uuid[], timestamptz, text);
create or replace function public.criar_tarefa(p_tipo text, p_campos jsonb default '{}', p_titulo text default null,
  p_descricao text default null, p_para uuid[] default '{}', p_prazo timestamptz default null, p_modo text default 'solicitacao',
  p_responsavel boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  quem text := public.nome_de(auth.uid());
  c jsonb;
  tt public.tipos_tarefa;
  titulo text;
  para uuid[];
  cid text;
  equipe boolean;
  a public.atividades;
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  select * into tt from public.tipos_tarefa where tipo = coalesce(p_tipo, 'livre');
  if tt.tipo is null then raise exception 'Tipo de tarefa desconhecido.'; end if;
  if coalesce(p_modo, '') not in ('solicitacao', 'registro') then raise exception 'Escolha se é um pedido ou um registro do que você já fez.'; end if;
  c := public.validar_campos_tarefa(tt.tipo, p_campos);
  titulo := public.titulo_tarefa(tt.tipo, c, p_titulo);
  if coalesce(titulo, '') = '' then raise exception 'Escreva o que precisa ser feito.'; end if;
  if length(coalesce(p_descricao, '')) > 1500 then raise exception 'A descrição pode ter no máximo 1500 caracteres.'; end if;
  select coalesce(array_agg(distinct m.user_id), '{}') into para from public.membros m where m.user_id = any (coalesce(p_para, '{}'));
  if cardinality(para) <> cardinality(array(select distinct x from unnest(coalesce(p_para, '{}')) x)) then
    raise exception 'Alguma pessoa escolhida não faz parte da equipe.';
  end if;
  cid := coalesce(c->>'cidade', (select e.cidade from public.entregadores e where e.id_app = c->>'id_app'));
  if p_modo = 'solicitacao' and coalesce(p_responsavel, false) and cardinality(para) = 0 then
    if cid is null then raise exception 'Diga a cidade para mandar ao responsável dela.'; end if;
    select coalesce(array_agg(m.user_id), '{}') into para from public.membros m
     where m.user_id is not null and lower(m.email) = lower(public.responsavel_cidade_email(cid));
  end if;
  if p_modo = 'registro' then
    insert into public.atividades (titulo, descricao, criada_por, criada_por_nome, sugeridas_para, prazo, status, aceita_por, aceita_por_nome, aceita_em,
                                   concluida_por, concluida_por_nome, concluida_em, tipo, campos, cidade, modo, meta)
    values (titulo, nullif(btrim(coalesce(p_descricao, '')), ''), auth.uid(), quem, '{}', null, 'concluida', auth.uid(), quem, now(),
            auth.uid(), quem, now(), tt.tipo, c, cid, 'registro', (c->>'quantidade')::int)
    returning * into a;
  else
    equipe := tt.tipo in ('ativar_entregadores', 'ativar_parceiro') and cardinality(para) = 0;
    insert into public.atividades (titulo, descricao, criada_por, criada_por_nome, sugeridas_para, tipo, campos, cidade, modo, meta,
                                   automatica, escalada_em, previsao)
    values (titulo, nullif(btrim(coalesce(p_descricao, '')), ''), auth.uid(), quem, para,
            tt.tipo, c, cid, 'solicitacao', (c->>'quantidade')::int, equipe, case when equipe then now() end, p_prazo)
    returning * into a;
    insert into public.notificacoes (para, texto, link)
    select x, format('%s pediu para você: %s', quem, titulo), '#atividades/pendencias' from unnest(para) x where x is distinct from auth.uid();
  end if;
  return public.json_atividade(a);
end $$;

-- concluir (corpo inteiro; o resto igual à 009y1d)
create or replace function public.concluir_atividade(p_id uuid, p_nota text default null)
returns void language plpgsql security definer set search_path = public as $$
declare a public.atividades; quem text := (select nome from public.membros where email = public.meu_email()); p jsonb;
        v_nota text := left(nullif(btrim(coalesce(p_nota, '')), ''), 600);
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  select * into a from public.atividades where id = p_id for update;
  if a.id is null then raise exception 'Atividade não encontrada.'; end if;
  if coalesce(a.automatica, false) then
    -- atividade da equipe: só moderador conclui (009z36, pedido do usuário); antes da meta, com o motivo
    if a.status not in ('aberta', 'aceita') then raise exception 'Esta atividade já foi concluída.'; end if;
    if not public.sou_moderador() then
      raise exception 'A atividade da equipe fecha sozinha ao bater a meta; só um moderador conclui antes.' using errcode = '42501';
    end if;
    if coalesce(public.progresso_tarefa(a), 0) < coalesce(a.meta, 0) and v_nota is null then
      raise exception 'Conte por que a atividade está sendo concluída antes de bater a meta.';
    end if;
  else
    if a.status <> 'aceita' then raise exception 'Só dá para concluir uma atividade aceita.'; end if;
    if not public.participa(a) and public.meu_papel() <> 'moderador' then
      raise exception 'Só quem está na tarefa (ou um moderador) conclui esta atividade.' using errcode = '42501';
    end if;
  end if;
  update public.atividades set status = 'concluida', concluida_por = auth.uid(), concluida_por_nome = quem, concluida_em = now(),
         pausa_seg = pausa_seg + coalesce(extract(epoch from now() - aguardando_desde)::int, 0), aguardando_desde = null,
         progresso = case when tipo in ('ativar_entregadores', 'ativar_parceiro') then public.progresso_tarefa(a) else progresso end,
         nota = v_nota where id = a.id;
  if a.criada_por is distinct from auth.uid() then
    perform public.notificar(a.criada_por, format('%s concluiu a atividade: %s', quem, a.titulo), '#atividades/sugeridas');
  end if;
  for p in select * from jsonb_array_elements(public.participantes_de(a)) loop
    if (p->>'id')::uuid is distinct from auth.uid() and (p->>'id')::uuid is distinct from a.criada_por then
      perform public.notificar((p->>'id')::uuid, format('%s concluiu a tarefa em que você estava: %s', quem, a.titulo), '#atividades/sugeridas');
    end if;
  end loop;
end $$;

-- o cartão (corpo inteiro, igual a supabase/funcoes/json_atividade.sql): "Concluir" da atividade da equipe só para moderador
CREATE OR REPLACE FUNCTION public.json_atividade(a atividades)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object('id', a.id, 'titulo', a.titulo, 'descricao', a.descricao,
    'criada_por', a.criada_por, 'criada_por_nome', a.criada_por_nome, 'criada_em', a.criada_em,
    'sugeridas_para', to_jsonb(a.sugeridas_para),
    'sugeridas_nomes', coalesce((select jsonb_agg(m.nome order by m.nome) from public.membros m where m.user_id = any (a.sugeridas_para)), '[]'),
    'para_todos', cardinality(a.sugeridas_para) = 0 or a.criada_em <= now() - interval '10 minutes',
    'para_mim', auth.uid() = any (a.sugeridas_para),
    'opcional', a.opcional, 'opcional_para_mim', a.opcional and not coalesce(auth.uid() = any (a.sugeridas_para), false),
    'cadastro_id', a.cadastro_id,
    'prazo', a.prazo, 'status', a.status,
    'aceita_por', a.aceita_por, 'aceita_por_nome', a.aceita_por_nome, 'aceita_em', a.aceita_em,
    'concluida_por_nome', a.concluida_por_nome, 'concluida_em', a.concluida_em, 'nota', a.nota,
    'previsao', a.previsao, 'previsao_por_nome', a.previsao_por_nome,
    -- 009d2
    'tipo', coalesce(a.tipo, 'livre'), 'tipo_nome', coalesce(t.nome, 'Outra tarefa'), 'tipo_icone', coalesce(t.icone, '📝'),
    'campos', a.campos, 'cidade', a.cidade, 'modo', a.modo,
    'meta', a.meta, 'progresso', public.progresso_tarefa(a), 'progresso_automatico', a.tipo in ('ativar_entregadores', 'ativar_parceiro') and a.modo = 'solicitacao',
    'aguardando_desde', a.aguardando_desde, 'aguardando_motivo', a.aguardando_motivo,
    'checklist', a.checklist,
    'seg_espera', extract(epoch from coalesce(a.aceita_em, now()) - a.criada_em)::int,
    'seg_execucao', public.segundos_execucao(a),
    'atrasada', a.prazo is not null and a.status <> 'concluida' and a.aguardando_desde is null and now() > a.prazo,
    'comentarios', (select count(*) from public.comentarios_tarefa x where x.atividade_id = a.id),
    'agradecimentos', coalesce((select jsonb_agg(g.de_nome order by g.em) from public.agradecimentos g where g.atividade_id = a.id), '[]'),
    'agradeci', exists (select 1 from public.agradecimentos g where g.atividade_id = a.id and g.de = auth.uid()),
    'pode_agradecer', a.status = 'concluida' and a.aceita_por is not null and a.aceita_por <> auth.uid(),
    'pode_mexer', public.pode_mexer_tarefa(a),
    'pode_aceitar', a.status = 'aberta' and public.atividade_aberta_para_mim(a),
    'pode_concluir', (a.status = 'aceita' and (public.participa(a) or public.meu_papel() = 'moderador')) or (coalesce(a.automatica, false) and a.status in ('aberta', 'aceita') and public.sou_moderador()),
    'pode_prever', a.status = 'aceita' and (public.participa(a) or public.meu_papel() = 'moderador'),
    'compartilhavel', public.compartilhavel(a)) || jsonb_build_object(
    'participantes', coalesce((select jsonb_agg(p->>'nome') from jsonb_array_elements(public.participantes_de(a)) p), '[]'),
    'sou_participante', coalesce(public.participa(a), false),
    'pode_entrar', a.status = 'aceita' and public.compartilhavel(a) and not coalesce(public.participa(a), false),
    'pode_excluir', a.criada_por = auth.uid() or public.meu_papel() = 'moderador',
    'recorrente', a.recorrente_id is not null,
    'automatica', a.automatica,
    'revisao', (select jsonb_build_object('resultado', v.resultado, 'comentario', v.comentario, 'por_nome', v.por_nome, 'em', v.em)
                  from public.revisoes_qualidade v where v.atividade_id = a.id and (a.aceita_por = auth.uid() or public.sou_moderador())))
  from (select 1) _ left join public.tipos_tarefa t on t.tipo = a.tipo
$function$;

revoke all on function public.criar_tarefa(text, jsonb, text, text, uuid[], timestamptz, text, boolean) from public, anon;
grant execute on function public.criar_tarefa(text, jsonb, text, text, uuid[], timestamptz, text, boolean) to authenticated;
grant execute on function public.tipos_tarefa() to authenticated;
grant execute on function public.concluir_atividade(uuid, text) to authenticated;
revoke all on function public.tarefa_previsao() from public, anon, authenticated;
revoke all on function public.motivos_contato_estabelecimento() from public, anon, authenticated;
revoke all on function public.validar_campos_tarefa(text, jsonb) from public, anon, authenticated;
revoke all on function public.titulo_tarefa(text, jsonb, text) from public, anon, authenticated;
revoke all on function public.json_atividade(public.atividades) from public, anon, authenticated;
notify pgrst, 'reload schema';
