-- Comunique 0.1.0 "Cole o ID e pronto", parte 2 (COM-10, COM-11, COM-12 e os dados da tela Atendimento, COM-6).
-- COM-10 Resolução com parceiro: tarefa para o responsável da cidade (moderadores se não houver), previsão de 24 h.
-- COM-11 Cadastro que volta: reprovado → "o entregador reenviou os dados" (volta para análise); enviado e ainda sem
--        decisão → "o entregador entrou no suporte novamente" (conta as voltas e avisa o responsável da cidade).
-- COM-12 O que aconteceu com o que eu registrei; Registros por pessoa (moderador vê todos; cada um vê os seus).
-- Pode rodar de novo. Rodar depois da v0.1.0-cole-o-id.sql.

-- ---------------------------------------------------------------- COM-10 Resolução com parceiro
insert into public.tipos_tarefa (tipo, nome, icone, prazo_horas, ordem, ativo, descricao)
values ('resolucao_parceiro', 'Resolução com parceiro', null, 24, 7, true,
        'Um problema com um estabelecimento que o suporte não conseguiu resolver: o responsável pela cidade cuida.')
on conflict (tipo) do update set nome = excluded.nome, prazo_horas = excluded.prazo_horas, ordem = excluded.ordem, ativo = true, descricao = excluded.descricao;
update public.tipos_tarefa set ordem = 8 where tipo = 'livre';   -- "Outra tarefa" continua a última

create or replace function public.motivos_resolucao_parceiro()
returns text[] language sql immutable as $$
  select array['Parceiro insatisfeito com o atendimento', 'Problema no pedido sem solução', 'Reclamação sobre entregador', 'Outro']
$$;

create or replace function public.validar_campos_tarefa(p_tipo text, p_campos jsonb)
returns jsonb
language plpgsql stable set search_path = public as $function$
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
    when 'resolucao_parceiro' then obrig := array['estabelecimento', 'cidade', 'motivo']; opc := array['pedido', 'id_app', 'detalhe'];
    when 'livre' then obrig := array[]::text[]; opc := array[]::text[];
    else raise exception 'Tipo de tarefa desconhecido.';
  end case;
  foreach k in array obrig || opc loop
    v := nullif(btrim(coalesce(c->>k, '')), '');
    if v is null then
      if k = any (obrig) then
        raise exception 'Preencha: %.', case k when 'cidade' then 'a cidade' when 'quantidade' then 'a quantidade' when 'contato' then 'o nome do estabelecimento'
          when 'motivo' then 'o motivo' when 'id_app' then 'o ID do entregador' when 'tratativa' then 'se é tratativa' when 'pedido' then 'o código do pedido'
          when 'problema' then 'o problema' when 'valor' then 'o valor' when 'referencia' then 'o registro a revisar'
          when 'estabelecimento' then 'o estabelecimento' else k end;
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
  if p_tipo = 'resolucao_parceiro' then
    if not (saida->>'motivo' = any (public.motivos_resolucao_parceiro())) then raise exception 'Escolha o motivo.'; end if;
    if saida->>'motivo' = 'Outro' and saida->>'detalhe' is null then raise exception 'Conte o que aconteceu nos detalhes.'; end if;
    if not exists (select 1 from public.cidades x where x.nome = saida->>'cidade') then raise exception 'Escolha uma cidade da lista.'; end if;
  end if;
  return saida;
end $function$;

create or replace function public.titulo_tarefa(p_tipo text, c jsonb, p_titulo text default null)
returns text
language sql stable set search_path = public as $$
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
    when 'resolucao_parceiro' then format('Resolução com parceiro: %s · %s', c->>'estabelecimento', c->>'cidade')
    else btrim(coalesce(p_titulo, '')) end, 150)
$$;

-- Registrar: qualquer papel (ativação ou restrições). Vai para o responsável pela cidade; sem responsável, moderadores.
create or replace function public.registrar_resolucao_parceiro(p_estabelecimento text, p_cidade text, p_motivo text,
  p_pedido text default null, p_id_app text default null, p_detalhe text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare quem text; c jsonb; para uuid[]; a public.atividades;
begin
  if public.meu_papel() is null and public.meu_papel_bloq() is null then raise exception 'Sem permissão.'; end if;
  quem := public.nome_de(auth.uid());
  c := public.validar_campos_tarefa('resolucao_parceiro', jsonb_strip_nulls(jsonb_build_object(
         'estabelecimento', regexp_replace(btrim(coalesce(p_estabelecimento, '')), '\s+', ' ', 'g'),
         'cidade', upper(regexp_replace(btrim(coalesce(p_cidade, '')), '\s+', ' ', 'g')), 'motivo', p_motivo,
         'pedido', nullif(regexp_replace(coalesce(p_pedido, ''), '\s', '', 'g'), ''),
         'id_app', nullif(regexp_replace(coalesce(p_id_app, ''), '[^A-Za-z0-9]', '', 'g'), ''), 'detalhe', nullif(btrim(coalesce(p_detalhe, '')), ''))));
  select coalesce(array_agg(m.user_id), '{}') into para from public.membros m
   where m.user_id is not null and lower(m.email) = lower(public.responsavel_cidade_email(c->>'cidade'));
  if cardinality(para) = 0 then
    select coalesce(array_agg(m.user_id), '{}') into para from public.membros m
     where m.user_id is not null and (m.papel = 'moderador' or m.papel_bloqueios = 'moderador');
  end if;
  insert into public.atividades (titulo, descricao, criada_por, criada_por_nome, sugeridas_para, tipo, campos, cidade, modo)
  values (public.titulo_tarefa('resolucao_parceiro', c), c->>'detalhe', auth.uid(), quem, para, 'resolucao_parceiro', c, c->>'cidade', 'solicitacao')
  returning * into a;
  insert into public.notificacoes (para, texto, link)
  select x, format('%s pediu uma resolução com parceiro: %s (%s)', quem, c->>'estabelecimento', c->>'motivo'), '#atividades/pendencias'
    from unnest(para) x where x is distinct from auth.uid();
  return public.json_atividade(a);
end $$;

-- Sugestões de estabelecimento: as lojas do Tableau na cidade (mais pedidos primeiro)
create or replace function public.lojas_da_cidade(p_cidade text, p_busca text default null)
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.loja order by x.n desc), '[]') from (
    select r.loja, sum(r.pedidos) n from public.pedidos_resumo r
     where r.cidade = upper(btrim(coalesce(p_cidade, ''))) and r.loja is not null and r.dia >= public.hoje_brasilia() - 60
       and (p_busca is null or btrim(p_busca) = '' or public.nome_bairro_norm(r.loja) like '%' || public.nome_bairro_norm(p_busca) || '%')
       and (public.meu_papel() is not null or public.meu_papel_bloq() is not null)
     group by r.loja order by 2 desc limit 30) x
$$;

-- ---------------------------------------------------------------- COM-11 Cadastro que volta
alter table public.eventos drop constraint if exists eventos_tipo_check;
alter table public.eventos add constraint eventos_tipo_check check (tipo = any (array['enviado', 'aprovado', 'reprovado', 'encerrado', 'desfeito',
  'editado', 'revisado', 'reenviado', 'voltou_suporte']));
alter table public.cadastros add column if not exists voltas integer not null default 0;
alter table public.cadastros add column if not exists voltou_em timestamptz;
alter table public.cadastros add column if not exists voltou_texto text;
alter table public.cadastros add column if not exists reenviado_em timestamptz;
alter table public.cadastros drop constraint if exists cadastros_voltou_texto_check;
alter table public.cadastros add constraint cadastros_voltou_texto_check check (length(voltou_texto) <= 300);

create or replace function public.reenviar_cadastro(p_cadastro uuid, p_texto text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.cadastros; v text := left(nullif(btrim(coalesce(p_texto, '')), ''), 300);
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  select * into c from public.cadastros where id = p_cadastro for update;
  if c.id is null then raise exception 'Cadastro não encontrado.'; end if;
  if c.status <> 'aguardando_contato' then
    raise exception 'Só um cadastro reprovado pode voltar para análise (situação: %).', public.status_texto(c.status);
  end if;
  update public.cadastros set status = 'aguardando_analise', status_desde = now(), motivo = null, detalhe = null,
         decidido_por = null, decidido_em = null, reenviado_em = now()
   where id = c.id;
  insert into public.eventos (cadastro_id, tipo, status_anterior, status_novo, por, detalhe)
  values (c.id, 'reenviado', c.status, 'aguardando_analise', auth.uid(), v);
  return jsonb_build_object('id', c.id, 'status', 'aguardando_analise');
end $$;

create or replace function public.voltou_ao_suporte(p_cadastro uuid, p_texto text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.cadastros; v text := left(nullif(btrim(coalesce(p_texto, '')), ''), 300);
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  select * into c from public.cadastros where id = p_cadastro for update;
  if c.id is null then raise exception 'Cadastro não encontrado.'; end if;
  if c.status <> 'aguardando_analise' then
    raise exception 'Este cadastro já foi decidido (situação: %).', public.status_texto(c.status);
  end if;
  update public.cadastros set voltas = voltas + 1, voltou_em = now(), voltou_texto = v where id = c.id returning * into c;
  insert into public.eventos (cadastro_id, tipo, status_anterior, status_novo, por, detalhe)
  values (c.id, 'voltou_suporte', c.status, c.status, auth.uid(), v);
  return jsonb_build_object('id', c.id, 'voltas', c.voltas, 'voltou_em', c.voltou_em);
end $$;

-- Aviso de Registros: entende os dois tipos novos
create or replace function public.aviso_evento_ativacao()
returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.cadastros; quem text;
begin
  select * into c from public.cadastros where id = new.cadastro_id;
  if c.id is null then return null; end if;
  quem := coalesce(public.nome_de(new.por), 'Alguém');
  perform public.avisar_registro('ativacao',
    format('%s %s: %s%s', quem,
      case new.tipo when 'enviado' then 'enviou um cadastro' when 'aprovado' then 'aprovou o cadastro'
                    when 'reprovado' then 'reprovou o cadastro' when 'encerrado' then 'encerrou o cadastro'
                    when 'desfeito' then 'desfez a decisão do cadastro' when 'editado' then 'editou o cadastro'
                    when 'revisado' then 'conferiu os dados do cadastro'
                    when 'reenviado' then 'informou que o entregador reenviou os dados do cadastro'
                    when 'voltou_suporte' then format('informou que o entregador voltou ao suporte (%sª vez)', c.voltas)
                    else new.tipo end,
      coalesce(c.nome, c.id_app, 'sem nome') || case when c.nome is not null and c.id_app is not null then ' (' || c.id_app || ')' else '' end,
      ' · ' || c.cidade || case when new.motivo is not null then ' · ' || new.motivo else '' end
                        || case when new.tipo in ('reenviado', 'voltou_suporte') and new.detalhe is not null then ' · "' || new.detalhe || '"' else '' end),
    '#cadastro/' || c.id, c.cidade, c.id_app, false, false);
  return null;
end $$;

-- Um cadastro pode ser reprovado várias vezes (o entregador reenvia e manda o dado errado de novo).
-- Reprovações que valeram (sem as desfeitas), da mais recente para a mais antiga.
create or replace function public.reprovacoes_do_cadastro(p_cadastro uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.meu_papel() is null and auth.uid() is not null then null else coalesce((
    select jsonb_agg(jsonb_build_object('em', e.em, 'motivo', e.motivo, 'detalhe', e.detalhe, 'por_nome', public.nome_de(e.por)) order by e.id desc)
      from public.eventos e
     where e.cadastro_id = p_cadastro and e.tipo = 'reprovado'
       and not exists (select 1 from public.eventos d where d.cadastro_id = e.cadastro_id and d.tipo = 'desfeito'
                        and d.detalhe = 'Desfeito: reprovado' and d.id > e.id
                        and not exists (select 1 from public.eventos m where m.cadastro_id = e.cadastro_id and m.id > e.id and m.id < d.id
                                         and m.tipo in ('aprovado', 'reprovado', 'encerrado', 'desfeito')))), '[]'::jsonb) end
$$;

-- As listas de cadastro trazem as voltas e as reprovações (para o ícone e para subir nos Pendentes)
do $$
declare f text; d text;
begin
  foreach f in array array['public.listar_cadastros(text)', 'public.listar_cadastros_pagina(integer, integer, text, text, text, boolean)', 'public.ver_cadastro(uuid)'] loop
    if to_regprocedure(f) is null then raise notice 'Função não encontrada: %', f; continue; end if;
    d := pg_get_functiondef(to_regprocedure(f));
    if position('reprovacoes_do_cadastro' in d) > 0 then continue; end if;
    if position('''voltas''' in d) > 0 then   -- já tinha as voltas (rodada anterior desta migração)
      d := replace(d, '''voltas'', c.voltas,', '''voltas'', c.voltas, ''reprovacoes_lista'', public.reprovacoes_do_cadastro(c.id),');
      execute d; continue;
    end if;
    if position('''id'', c.id, ''id_app'', c.id_app,' in d) = 0 then raise exception 'Trecho não encontrado em %', f; end if;
    d := replace(d, '''id'', c.id, ''id_app'', c.id_app,',
      '''id'', c.id, ''id_app'', c.id_app, ''voltas'', c.voltas, ''reprovacoes_lista'', public.reprovacoes_do_cadastro(c.id), ''voltou_em'', c.voltou_em, ''voltou_texto'', c.voltou_texto, ''reenviado_em'', c.reenviado_em,');
    execute d;
  end loop;
end $$;

-- quem_e: também o cadastro do ID (para perguntar "reenviou os dados?" ou "entrou no suporte de novo?")
create or replace function public.quem_e(p_id_app text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d record; v text := lower(regexp_replace(coalesce(p_id_app, ''), '\s', '', 'g')); ficha boolean; reg boolean; c public.cadastros;
begin
  if public.meu_papel() is null and public.meu_papel_bloq() is null then raise exception 'Sem permissão.'; end if;
  if length(v) < 4 then return null; end if;
  select * into d from public.dados_conhecidos(v);
  ficha := exists (select 1 from public.entregadores e where e.id_app = v);
  reg := exists (select 1 from public.bloqueios b where lower(b.id_app) = v and not b.dados_pendentes)
      or exists (select 1 from public.cadastros x where lower(x.id_app) = v and public.nome_valido(x.nome));
  select * into c from public.cadastros x where lower(x.id_app) = v limit 1;
  return jsonb_build_object('id_app', v, 'nome', d.nome, 'cidade', d.cidade, 'tem_ficha', ficha,
    'fonte', case when ficha then 'ficha' when reg then 'registro' when d.nome is not null or d.cidade is not null then 'tableau' end,
    'cadastro', case when c.id is not null then jsonb_build_object('id', c.id, 'status', c.status, 'situacao', public.status_texto(c.status),
      'nome', c.nome, 'cidade', c.cidade, 'enviado_em', c.enviado_em, 'enviado_por_nome', public.nome_de(c.enviado_por),
      'motivo', c.motivo, 'detalhe', c.detalhe, 'voltas', c.voltas, 'voltou_em', c.voltou_em,
      'reprovacoes_lista', public.reprovacoes_do_cadastro(c.id)) end);
end $$;

-- ---------------------------------------------------------------- COM-12 O que aconteceu
create or replace function public.o_que_aconteceu(p_dias integer default 7, p_limite integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare eu uuid := auth.uid(); de timestamptz := now() - greatest(least(coalesce(p_dias, 7), 60), 1) * interval '1 day';
begin
  if public.meu_papel() is null and public.meu_papel_bloq() is null then raise exception 'Sem permissão.'; end if;
  return coalesce((select jsonb_agg(x.j order by x.em desc) from (
    -- cadastros que eu enviei e foram decididos por outra pessoa
    select e.em, jsonb_build_object('tipo', 'cadastro_' || e.tipo, 'em', e.em, 'cadastro_id', c.id, 'id_app', c.id_app, 'nome', c.nome,
             'cidade', c.cidade, 'motivo', e.motivo, 'detalhe', e.detalhe, 'por', public.nome_de(e.por), 'link', '#cadastro/' || c.id) j
      from public.eventos e join public.cadastros c on c.id = e.cadastro_id
     where c.enviado_por = eu and e.por is distinct from eu and e.tipo in ('aprovado', 'reprovado', 'encerrado') and e.em >= de
       and public.meu_papel() is not null
    union all
    -- restrições que eu registrei e foram tratadas
    select t.concluida_em, jsonb_build_object('tipo', 'restricao_tratada', 'em', t.concluida_em, 'bloqueio_id', b.id, 'id_app', b.id_app,
             'nome', case when b.dados_pendentes then null else b.nome_entregador end, 'cidade', b.cidade, 'infracao', b.infracao,
             'detalhe', t.nota, 'por', public.nome_de(t.concluida_por), 'link', '#ficha/' || lower(b.id_app))
      from public.tarefas t join public.bloqueios b on b.id = t.bloqueio_id
     where b.registrado_por = eu and t.status = 'concluida' and t.tipo in ('tratativa', 'encerramento_parceria', 'leves_acumuladas')
       and t.concluida_por is distinct from eu and t.concluida_em >= de
    union all
    -- restrições que eu registrei e terminaram (pelo prazo ou liberadas antes)
    select coalesce(b.liberado_em, b.fim), jsonb_build_object('tipo', case when b.liberado_em is not null then 'restricao_liberada' else 'restricao_terminou' end,
             'em', coalesce(b.liberado_em, b.fim), 'bloqueio_id', b.id, 'id_app', b.id_app,
             'nome', case when b.dados_pendentes then null else b.nome_entregador end, 'cidade', b.cidade, 'infracao', b.infracao,
             'ocorrencia', b.ocorrencia, 'horas', b.horas, 'inicio', b.inicio, 'fim', b.fim,
             'detalhe', b.motivo_liberacao, 'por', case when b.liberado_por is not null then public.nome_de(b.liberado_por) end,
             'link', '#ficha/' || lower(b.id_app))
      from public.bloqueios b
     where b.registrado_por = eu and not b.leve and b.horas is not null
       and ((b.liberado_em is null and b.fim between de and now()) or (b.liberado_em between de and now()))
    union all
    -- resoluções com parceiro que eu pedi e foram concluídas
    select a.concluida_em, jsonb_build_object('tipo', 'resolucao_concluida', 'em', a.concluida_em, 'atividade_id', a.id,
             'titulo', a.titulo, 'cidade', a.cidade, 'estabelecimento', a.campos->>'estabelecimento', 'motivo', a.campos->>'motivo',
             'detalhe', a.nota, 'por', a.concluida_por_nome, 'link', '#atividades/pendencias')
      from public.atividades a
     where a.criada_por = eu and a.tipo = 'resolucao_parceiro' and a.status = 'concluida' and a.concluida_em >= de
     order by 1 desc limit greatest(least(coalesce(p_limite, 30), 100), 1)) x), '[]');
end $$;

-- ---------------------------------------------------------------- COM-12 Registros por pessoa
-- p_dias: 0 = hoje (Brasília), senão os últimos N dias. Moderador (de qualquer módulo) vê todos; os outros, só a própria linha.
create or replace function public.registros_por_pessoa(p_dias integer default 0)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare de timestamptz; mod boolean := public.sou_moderador();
begin
  if public.meu_papel() is null and public.meu_papel_bloq() is null then raise exception 'Sem permissão.'; end if;
  de := case when coalesce(p_dias, 0) <= 0 then (public.hoje_brasilia()::timestamp at time zone 'America/Sao_Paulo')
             else now() - least(p_dias, 90) * interval '1 day' end;
  return coalesce((select jsonb_agg(x order by x.total desc, x.nome) from (
    select m.user_id as id, m.nome,
           (select count(*) from public.bloqueios b where b.registrado_por = m.user_id and not b.leve and not b.importado and b.inicio >= de) as restricoes,
           (select count(*) from public.bloqueios b where b.registrado_por = m.user_id and b.leve and b.inicio >= de) as leves,
           (select count(*) from public.cadastros c where c.enviado_por = m.user_id and c.enviado_em >= de) as cadastros,
           (select count(*) from public.lancamentos_financeiros l where l.registrado_por = m.user_id and l.tipo = 'adicional' and l.criado_em >= de) as adicionais,
           (select count(*) from public.lancamentos_financeiros l where l.registrado_por = m.user_id and l.tipo = 'ajuste_bairro' and l.criado_em >= de) as ajustes,
           (select count(*) from public.atividades a where a.criada_por = m.user_id and a.tipo = 'resolucao_parceiro' and a.criada_em >= de) as resolucoes,
           (select count(*) from public.bloqueios b where b.registrado_por = m.user_id and b.dados_pendentes)
             + (select count(*) from public.lancamentos_financeiros l where l.registrado_por = m.user_id and not public.nome_valido(l.nome_entregador)) as esperando_tableau,
           0 as total
      from public.membros m
     where m.user_id is not null and (mod or m.user_id = auth.uid())) s
   cross join lateral (select s.id, s.nome, s.restricoes, s.leves, s.cadastros, s.adicionais, s.ajustes, s.resolucoes, s.esperando_tableau,
                              s.restricoes + s.leves + s.cadastros + s.adicionais + s.ajustes + s.resolucoes as total) x
   where mod is false or x.total > 0 or x.esperando_tableau > 0 or x.id = auth.uid()), '[]');
end $$;

-- Os registros de uma pessoa, um por linha (o site agrupa por dia). A própria pessoa ou moderador.
create or replace function public.registros_da_pessoa(p_pessoa uuid default null, p_dias integer default 7)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare quem uuid := coalesce(p_pessoa, auth.uid()); de timestamptz;
begin
  if public.meu_papel() is null and public.meu_papel_bloq() is null then raise exception 'Sem permissão.'; end if;
  if quem is distinct from auth.uid() and not public.sou_moderador() then raise exception 'Só moderadores veem os registros de outra pessoa.'; end if;
  de := case when coalesce(p_dias, 0) <= 0 then (public.hoje_brasilia()::timestamp at time zone 'America/Sao_Paulo')
             else now() - least(p_dias, 90) * interval '1 day' end;
  return coalesce((select jsonb_agg(x.j order by x.em desc) from (
    select b.inicio em, jsonb_build_object('tipo', case when b.leve then 'leve' else 'restricao' end, 'em', b.inicio, 'id', b.id, 'id_app', b.id_app,
             'nome', case when b.dados_pendentes then null else b.nome_entregador end, 'cidade', b.cidade, 'detalhe', b.infracao,
             'esperando_tableau', b.dados_pendentes, 'link', '#ficha/' || lower(b.id_app)) j
      from public.bloqueios b where b.registrado_por = quem and not b.importado and b.inicio >= de
    union all
    select c.enviado_em, jsonb_build_object('tipo', 'cadastro', 'em', c.enviado_em, 'id', c.id, 'id_app', c.id_app, 'nome', c.nome, 'cidade', c.cidade,
             'detalhe', public.status_texto(c.status), 'link', '#cadastro/' || c.id)
      from public.cadastros c where c.enviado_por = quem and c.enviado_em >= de
    union all
    select l.criado_em, jsonb_build_object('tipo', l.tipo, 'em', l.criado_em, 'id', l.id, 'id_app', l.id_app, 'nome', l.nome_entregador, 'cidade', l.cidade,
             'detalhe', 'R$ ' || replace(to_char(l.valor, 'FM999990.00'), '.', ',') || coalesce(' · pedido ' || l.pedido, ''),
             'esperando_tableau', not public.nome_valido(l.nome_entregador), 'link', '#financeiro/lancamentos')
      from public.lancamentos_financeiros l where l.registrado_por = quem and l.criado_em >= de
    union all
    select a.criada_em, jsonb_build_object('tipo', 'resolucao', 'em', a.criada_em, 'id', a.id, 'cidade', a.cidade, 'nome', a.campos->>'estabelecimento',
             'detalhe', a.campos->>'motivo', 'situacao', a.status, 'link', '#atividades/pendencias')
      from public.atividades a where a.criada_por = quem and a.tipo = 'resolucao_parceiro' and a.criada_em >= de
    order by 1 desc limit 500) x), '[]');
end $$;

-- ---------------------------------------------------------------- Cadastro sem nome (decisão do usuário, 06/12/2026)
-- O suporte não pede mais o nome: o monitoramento vê o nome no sistema ao abrir o cadastro.
-- "Falta o nome" deixa de marcar o cadastro para revisar; o conflito com a ficha continua (quando há nome).
create or replace function public.motivo_revisar_cadastro(c public.cadastros)
returns text language sql stable security definer set search_path = public as $$
  select case when auth.uid() is not null and public.meu_papel() is null then null else nullif(concat_ws(' · ',
    case when c.id_app is null then 'falta o ID do entregador' end,
    case when not c.revisado and c.id_app is not null and c.nome is not null
              and exists (select 1 from public.entregadores e where e.id_app = lower(c.id_app)
                           and lower(btrim(e.nome)) <> lower(btrim(c.nome)))
         then 'o ID já tem ficha com outro nome: ' || (select e.nome from public.entregadores e where e.id_app = lower(c.id_app)) end), '') end
$$;

-- ---------------------------------------------------------------- Reprovação com mais de um motivo (pedido do usuário, 06/12/2026)
-- p_motivo pode trazer vários motivos separados por " · " (cada um precisa existir na lista); grava todos juntos.
create or replace function public.decidir(
  p_cadastro uuid, p_acao text, p_motivo text default null, p_detalhe text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  c       public.cadastros;
  novo    public.status_cadastro;
  tipo_ev text;
  tipo_mo text;
  partes  text[];
  v_mot   text := nullif(btrim(coalesce(p_motivo, '')), '');
  v_det   text := left(nullif(btrim(coalesce(p_detalhe, '')), ''), 300);
begin
  perform public.exigir_papel('moderador', 'monitorador');
  select * into c from public.cadastros where id = p_cadastro for update;
  if c.id is null then
    raise exception 'Cadastro não encontrado.';
  end if;

  case p_acao
    when 'aprovar'  then novo := 'aprovado';           tipo_ev := 'aprovado';
    when 'reprovar' then novo := 'aguardando_contato'; tipo_ev := 'reprovado'; tipo_mo := 'reprovacao';
    when 'encerrar' then novo := 'encerrado';          tipo_ev := 'encerrado'; tipo_mo := 'encerramento';
    else raise exception 'Ação inválida: %', p_acao;
  end case;

  if not (c.status = 'aguardando_analise'
          or (c.status = 'aguardando_contato' and p_acao in ('aprovar', 'encerrar'))) then
    raise exception 'Não é possível % um cadastro com situação "%".',
      p_acao, public.status_texto(c.status);
  end if;

  if tipo_mo is not null then
    -- vários motivos só na reprovação; sem repetir, na ordem escolhida
    select array_agg(m order by o) into partes from (
      select distinct on (btrim(x)) btrim(x) m, o from unnest(string_to_array(coalesce(v_mot, ''), ' · ')) with ordinality t(x, o)
       where btrim(x) <> '' order by btrim(x), o) q;
    if partes is null or (tipo_mo = 'encerramento' and cardinality(partes) > 1)
       or exists (select 1 from unnest(partes) m
                   where not exists (select 1 from public.motivos where tipo = tipo_mo and texto = m and ativo)) then
      raise exception 'Escolha o motivo.';
    end if;
    v_mot := array_to_string(partes, ' · ');
    if 'Outro' = any (partes) and v_det is null then
      raise exception 'Descreva o motivo no detalhe.';
    end if;
  else
    v_mot := null; v_det := null;
  end if;

  update public.cadastros
     set status = novo, status_desde = now(), motivo = v_mot, detalhe = v_det,
         decidido_por = auth.uid(), decidido_em = now()
   where id = c.id;
  insert into public.eventos (cadastro_id, tipo, status_anterior, status_novo, por, motivo, detalhe)
  values (c.id, tipo_ev, c.status, novo, auth.uid(), v_mot, v_det);
end $$;

-- Mensagem de reprovação nova (pedido do usuário): quem fala se apresenta, lista os motivos e diz que é só reenviar.
-- Só troca o texto se ninguém editou o modelo.
update public.modelos_mensagem
   set texto = $t$Olá, {nome}! Aqui é {meu_nome}, do suporte. Analisamos o seu cadastro de entregador e, para aprovar, falta ajustar:

{motivo}

É só reenviar os dados corrigidos: o seu cadastro volta para a fila de aprovação e pode ser aprovado. Qualquer dúvida, é só chamar por aqui. Obrigado!$t$
 where chave = 'ativacao_reprovado' and atualizado_por is null;

grant execute on function public.registrar_resolucao_parceiro(text, text, text, text, text, text), public.lojas_da_cidade(text, text),
  public.motivos_resolucao_parceiro(), public.reenviar_cadastro(uuid, text), public.voltou_ao_suporte(uuid, text), public.quem_e(text),
  public.o_que_aconteceu(integer, integer), public.registros_por_pessoa(integer), public.registros_da_pessoa(uuid, integer), public.motivo_revisar_cadastro(public.cadastros), public.reprovacoes_do_cadastro(uuid), public.decidir(uuid, text, text, text) to authenticated;
revoke execute on function public.aviso_evento_ativacao() from public, anon, authenticated;
