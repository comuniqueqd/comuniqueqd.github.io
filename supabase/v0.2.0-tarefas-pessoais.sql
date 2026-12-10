-- 0.2.0 "Tarefas pessoais" (10/12/2026, proposta aprovada pelo usuário e revisada pelos agentes).
-- Uma tarefa pedida para uma pessoa (escolhida ou o responsável pela cidade) é só dela:
--  - a pessoa tem 24 horas para aceitar; faltando 2 horas recebe um aviso (uma vez);
--  - sem aceite em 24 horas, ou se ela devolver (com motivo), a tarefa vai para a equipe e quem pediu é avisado;
--  - aceita, continua fora da vista da equipe (só quem pediu e quem faz veem);
--  - "Aprovar entregadores/parceiros" pedida para uma pessoa conta as aprovações dela desde que a tarefa nasceu;
--    se for para a equipe, vira missão da equipe (conta as de todos, desde que nasceu).
-- O que antes ia para a equipe na hora continua indo na hora (decisão do usuário): tarefa sem pessoa escolhida,
-- missões da equipe, recorrentes sem pessoa e a resolução com parceiro do Atendimento (10 min, como antes).
-- As tarefas antigas abertas não voltam a esperar 24 horas; as antigas já aceitas por quem foi pedida viram pessoais.
-- Também: pedir_tarefa_para (pedir para alguém) passa a valer como pedido pessoal de 24 horas (antes abria para todos
-- na hora, porque a tarefa já tinha mais de 10 min); não se pede para si nem uma missão da equipe; quem sai da equipe
-- deixa os pedidos pessoais dela para a equipe; o moderador não vê mais as tarefas pessoais dos outros.
-- Pode rodar de novo.

alter table public.atividades add column if not exists pessoal boolean not null default false;
alter table public.atividades add column if not exists pessoal_para uuid[] not null default '{}';
alter table public.atividades add column if not exists pedida_para uuid[] not null default '{}';
alter table public.atividades add column if not exists pessoal_desde timestamptz;
alter table public.atividades add column if not exists pessoal_ate timestamptz;
alter table public.atividades add column if not exists aviso_2h_em timestamptz;
alter table public.atividades add column if not exists liberada_em timestamptz;
alter table public.atividades add column if not exists liberada_motivo text;
alter table public.atividades add column if not exists era_para_nome text;
alter table public.atividades add column if not exists devolvida_por uuid;
alter table public.atividades add column if not exists devolvida_por_nome text;
alter table public.atividades add column if not exists devolvida_motivo text;
alter table public.atividades drop constraint if exists atividades_liberada_motivo_check;
alter table public.atividades add constraint atividades_liberada_motivo_check check (liberada_motivo in ('prazo', 'devolvida', 'saiu'));
create index if not exists atividades_pessoal_idx on public.atividades (pessoal_ate) where pessoal and status = 'aberta';

-- antigas já aceitas por quem foi pedida: passam a ser pessoais (saem da vista da equipe)
update public.atividades set pessoal = true, pedida_para = sugeridas_para, pessoal_desde = criada_em,
       pessoal_ate = criada_em + interval '24 hours', sugeridas_para = '{}'
 where status in ('aceita', 'concluida') and not pessoal and not opcional and not coalesce(automatica, false)
   and cardinality(sugeridas_para) > 0 and aceita_por = any (sugeridas_para) and coalesce(tipo, '') <> 'resolucao_parceiro'
   and jsonb_array_length(coalesce(participantes, '[]')) <= 1;

-- o pedido pessoal ainda vale? (aberta com as 24 horas vencidas = já é da equipe, mesmo antes de liberar_vencidas rodar)
create or replace function public.pessoal_ativa(a public.atividades) returns boolean
language sql stable set search_path = public as $$
  select coalesce(a.pessoal, false) and not (a.status = 'aberta' and a.pessoal_ate is not null and a.pessoal_ate <= now())
$$;

create or replace function public.atividade_aberta_para_mim(a public.atividades) returns boolean
language sql stable security definer set search_path = public as $$
  select not coalesce(a.automatica, false)
     and case when public.pessoal_ativa(a) then auth.uid() = any (a.pessoal_para)
              else a.opcional or cardinality(a.sugeridas_para) = 0 or auth.uid() = any (a.sugeridas_para)
                   or a.criada_em <= now() - interval '10 minutes' end
$$;

-- aviso de sistema (vencimento das 24 horas, faltam 2 horas): vai mesmo se quem rodou a rotina for a própria pessoa
create or replace function public.avisar_tarefa(p_para uuid, p_texto text) returns void
language sql security definer set search_path = public as $$
  insert into public.notificacoes (para, texto, link) select p_para, p_texto, '#atividades/pendencias' where p_para is not null
$$;

-- a tarefa sai do pedido pessoal e vai para a equipe (interna)
create or replace function public.liberar_tarefa(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.atividades; era text; equipe boolean; x uuid;
begin
  select * into a from public.atividades where id = p_id for update;
  if a.id is null or not a.pessoal or a.status <> 'aberta' then return; end if;
  select string_agg(m.nome, ', ' order by m.nome) into era from public.membros m
   where m.user_id = any (case when cardinality(a.pedida_para) > 0 then a.pedida_para else a.pessoal_para end);
  era := coalesce(era, a.era_para_nome);   -- quem saiu da equipe já não está em membros
  equipe := a.tipo in ('ativar_entregadores', 'ativar_parceiro') and a.modo = 'solicitacao';
  update public.atividades set pessoal = false, pessoal_para = '{}', liberada_em = now(), liberada_motivo = p_motivo,
         era_para_nome = era, automatica = automatica or equipe,
         escalada_em = case when equipe then coalesce(escalada_em, now()) else escalada_em end
   where id = a.id;
  if a.criada_por is not null then
    perform public.avisar_tarefa(a.criada_por, case p_motivo
      when 'prazo' then format('Foi para a equipe: %s. Era para %s, que não aceitou em 24 horas.', a.titulo, coalesce(era, 'outra pessoa'))
      when 'devolvida' then format('Foi para a equipe: %s. %s devolveu: %s', a.titulo, coalesce(a.devolvida_por_nome, era, 'Alguém'), coalesce(a.devolvida_motivo, '-'))
      else format('Foi para a equipe: %s. Era para %s, que saiu da equipe.', a.titulo, coalesce(era, 'outra pessoa')) end);
  end if;
  if p_motivo = 'prazo' then
    foreach x in array a.pessoal_para loop
      if x is distinct from a.criada_por then
        perform public.avisar_tarefa(x, format('Foi para a equipe (sem aceite em 24 horas): %s', a.titulo));
      end if;
    end loop;
  end if;
  if equipe and a.cidade is not null then perform public.fechar_tarefas_automaticas(a.cidade); end if;
end $$;

-- devolver um pedido pessoal (motivo obrigatório)
create or replace function public.devolver_tarefa(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.atividades; quem text; motivo text := left(btrim(coalesce(p_motivo, '')), 300);
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  quem := public.nome_de(auth.uid());
  select * into a from public.atividades where id = p_id for update;
  if a.id is null then raise exception 'Tarefa não encontrada.'; end if;
  if a.status <> 'aberta' or not public.pessoal_ativa(a) or not (auth.uid() = any (a.pessoal_para)) then
    raise exception 'Esta tarefa não está esperando o seu aceite.';
  end if;
  if motivo = '' then raise exception 'Diga por que está devolvendo.'; end if;
  update public.atividades set pessoal_para = array_remove(pessoal_para, auth.uid()),
         devolvida_por = auth.uid(), devolvida_por_nome = quem, devolvida_motivo = motivo
   where id = a.id returning * into a;
  if cardinality(a.pessoal_para) = 0 then
    perform public.liberar_tarefa(a.id, 'devolvida');
  elsif a.criada_por is distinct from auth.uid() then
    perform public.notificar(a.criada_por, format('%s devolveu: %s. Motivo: %s', quem, a.titulo, motivo), '#atividades/pendencias');
  end if;
end $$;

create or replace function public.aceitar_atividade(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a public.atividades; quem text := (select nome from public.membros where email = public.meu_email()); p jsonb;
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  select * into a from public.atividades where id = p_id for update;
  if a.id is null then raise exception 'Atividade não encontrada.'; end if;
  if a.pessoal and a.status = 'aberta' and not public.pessoal_ativa(a) then
    perform public.liberar_tarefa(a.id, 'prazo');
    select * into a from public.atividades where id = p_id for update;
  end if;
  -- entrar junto: na compartilhada da equipe, ou (pedida para várias pessoas) entre as pessoas para quem foi pedida
  if a.status = 'aceita' and public.compartilhavel(a) and (not a.pessoal or auth.uid() = any (a.pedida_para)) then
    if public.participa(a) then raise exception 'Você já está nesta tarefa.'; end if;
    update public.atividades set participantes = public.participantes_de(a) || jsonb_build_array(jsonb_build_object('id', auth.uid(), 'nome', quem, 'desde', now()))
     where id = a.id;
    for p in select * from jsonb_array_elements(public.participantes_de(a)) loop
      perform public.notificar((p->>'id')::uuid, format('%s entrou junto na tarefa: %s', quem, a.titulo), '#atividades/pendencias');
    end loop;
    return;
  end if;
  if a.status <> 'aberta' then raise exception 'Esta atividade já foi aceita por %.', a.aceita_por_nome; end if;
  if not public.atividade_aberta_para_mim(a) then
    if public.pessoal_ativa(a) then
      raise exception 'Esta tarefa foi pedida para outra pessoa. Se ela não aceitar em 24 horas, vai para a equipe.' using errcode = '42501';
    end if;
    raise exception 'Esta atividade foi sugerida para outras pessoas. Se ninguém aceitar em 10 minutos, ela abre para todos.' using errcode = '42501';
  end if;
  update public.atividades set status = 'aceita', aceita_por = auth.uid(), aceita_por_nome = quem, aceita_em = now(),
         pessoal_para = '{}',
         participantes = case when public.compartilhavel(a) then jsonb_build_array(jsonb_build_object('id', auth.uid(), 'nome', quem, 'desde', now())) else '[]' end
   where id = a.id;
  if a.criada_por is distinct from auth.uid() then
    perform public.notificar(a.criada_por, format('%s aceitou a tarefa: %s', quem, a.titulo), '#atividades/pendencias');
  end if;
end $$;

-- pedir uma tarefa aberta para alguém = pedido pessoal de 24 horas
create or replace function public.pedir_tarefa_para(p_id uuid, p_para uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a public.atividades; m public.membros; quem text := public.nome_de(auth.uid());
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  select * into a from public.atividades where id = p_id for update;
  if a.id is null or a.status <> 'aberta' then raise exception 'Esta tarefa não está mais aberta.'; end if;
  if coalesce(a.automatica, false) then raise exception 'Missões da equipe são de todos: não dá para pedir para uma pessoa.'; end if;
  if a.opcional then raise exception 'Esta tarefa é opcional para a equipe.'; end if;
  if public.pessoal_ativa(a) then raise exception 'Esta tarefa já está esperando o aceite de outra pessoa.'; end if;
  select * into m from public.membros where user_id = p_para;
  if m.user_id is null or m.papel is null then raise exception 'Escolha alguém da equipe.'; end if;
  if m.user_id = auth.uid() then raise exception 'Para fazer você mesmo, use "Eu faço".'; end if;
  update public.atividades set pessoal = true, pessoal_para = array[m.user_id], pedida_para = array[m.user_id], sugeridas_para = '{}',
         pessoal_desde = now(), pessoal_ate = now() + interval '24 hours', aviso_2h_em = null,
         liberada_em = null, liberada_motivo = null, era_para_nome = null, devolvida_por = null, devolvida_por_nome = null, devolvida_motivo = null
   where id = a.id;
  perform public.notificar(m.user_id, format('%s pediu para você: %s. Aceite em até 24 horas.', quem, a.titulo), '#atividades/pendencias');
end $$;

create or replace function public.criar_tarefa(p_tipo text, p_campos jsonb default '{}'::jsonb, p_titulo text default null, p_descricao text default null,
  p_para uuid[] default '{}'::uuid[], p_prazo timestamptz default null, p_modo text default 'solicitacao', p_responsavel boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  quem text := public.nome_de(auth.uid());
  c jsonb;
  tt public.tipos_tarefa;
  titulo text;
  para uuid[];
  cid text;
  equipe boolean;
  pessoal boolean;
  so_eu boolean;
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
    pessoal := cardinality(para) > 0;
    so_eu := para = array[auth.uid()];
    insert into public.atividades (titulo, descricao, criada_por, criada_por_nome, sugeridas_para, tipo, campos, cidade, modo, meta,
                                   automatica, escalada_em, previsao, pessoal, pessoal_para, pedida_para, pessoal_desde, pessoal_ate,
                                   status, aceita_por, aceita_por_nome, aceita_em, participantes)
    values (titulo, nullif(btrim(coalesce(p_descricao, '')), ''), auth.uid(), quem, '{}',
            tt.tipo, c, cid, 'solicitacao', (c->>'quantidade')::int, equipe, case when equipe then now() end, p_prazo,
            pessoal, case when so_eu then '{}' else para end, para,
            case when pessoal then now() end, case when pessoal then now() + interval '24 hours' end,
            case when so_eu then 'aceita' else 'aberta' end,
            case when so_eu then auth.uid() end, case when so_eu then quem end, case when so_eu then now() end,
            case when so_eu and tt.tipo in ('ativar_entregadores', 'ativar_parceiro')
                 then jsonb_build_array(jsonb_build_object('id', auth.uid(), 'nome', quem, 'desde', now())) else '[]' end)
    returning * into a;
    insert into public.notificacoes (para, texto, link)
    select x, format('%s pediu para você: %s. Aceite em até 24 horas.', quem, titulo), '#atividades/pendencias'
      from unnest(para) x where x is distinct from auth.uid();
  end if;
  return public.json_atividade(a);
end $$;

-- recorrente com pessoas escolhidas = pedido pessoal de 24 horas
create or replace function public.gerar_recorrentes() returns integer
language plpgsql security definer set search_path = public as $$
declare r public.tarefas_recorrentes; quando timestamptz; tt public.tipos_tarefa; n int := 0; c jsonb; pes boolean;
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  for r in select * from public.tarefas_recorrentes where ativa for update skip locked loop
    quando := public.ultimo_horario_recorrente(r);
    if r.ultima_em is not null and r.ultima_em >= quando then continue; end if;
    select * into tt from public.tipos_tarefa where tipo = r.tipo;
    c := r.campos;
    pes := cardinality(coalesce(r.para, '{}')) > 0;
    insert into public.atividades (titulo, descricao, criada_por, criada_por_nome, sugeridas_para, prazo, tipo, campos, cidade, modo, meta, checklist, recorrente_id,
                                   pessoal, pessoal_para, pedida_para, pessoal_desde, pessoal_ate)
    values (public.titulo_tarefa(r.tipo, c, r.titulo), r.descricao, r.criada_por, coalesce(r.criada_por_nome, 'Recorrente'), '{}',
            case when tt.prazo_horas is not null then now() + tt.prazo_horas * interval '1 hour' end,
            r.tipo, c, coalesce(c->>'cidade', (select e.cidade from public.entregadores e where e.id_app = c->>'id_app')), 'solicitacao',
            (c->>'quantidade')::int,
            coalesce((select jsonb_agg(jsonb_build_object('texto', x, 'feito', false)) from unnest(r.checklist) x), '[]'), r.id,
            pes, coalesce(r.para, '{}'), coalesce(r.para, '{}'), case when pes then now() end, case when pes then now() + interval '24 hours' end);
    insert into public.notificacoes (para, texto, link)
    select x, format('Tarefa recorrente para você: %s. Aceite em até 24 horas.', public.titulo_tarefa(r.tipo, c, r.titulo)), '#atividades/pendencias' from unnest(r.para) x;
    update public.tarefas_recorrentes set ultima_em = quando where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- a cada 5 min (o front chama): libera os pedidos vencidos, avisa faltando 2 horas, e o de antes
create or replace function public.verificar_tarefas() returns integer
language plpgsql security definer set search_path = public as $$
declare n int := 0; a public.atividades; x uuid;
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  for a in select * from public.atividades y where y.pessoal and y.status = 'aberta' and y.pessoal_ate <= now()
            for update skip locked loop
    perform public.liberar_tarefa(a.id, 'prazo');
    n := n + 1;
  end loop;
  for a in select * from public.atividades y
            where y.pessoal and y.status = 'aberta' and y.aviso_2h_em is null and y.pessoal_ate > now() and y.pessoal_ate <= now() + interval '2 hours'
            for update skip locked loop
    update public.atividades set aviso_2h_em = now() where id = a.id;
    foreach x in array a.pessoal_para loop
      perform public.avisar_tarefa(x, format('Faltam 2 horas para aceitar: %s. Depois, vai para a equipe.', a.titulo));
    end loop;
    n := n + 1;
  end loop;
  for a in select * from public.atividades y
            where y.status = 'aberta' and y.escalada_em is null and y.prazo is not null and not y.opcional and not y.pessoal
              and now() >= y.criada_em + (y.prazo - y.criada_em) / 2
            for update skip locked loop
    update public.atividades set escalada_em = now() where id = a.id;
    insert into public.notificacoes (para, texto, link)
    select m.user_id, format('Tarefa sem ninguém, já na metade do prazo: %s (de %s)', a.titulo, a.criada_por_nome), '#atividades/pendencias'
      from public.membros m where m.user_id is not null and (m.papel = 'moderador' or m.papel_bloqueios = 'moderador');
    n := n + 1;
  end loop;
  for a in select * from public.atividades y
            where y.status = 'aceita' and y.prazo_avisado_em is null and y.prazo is not null and y.aguardando_desde is null and now() > y.prazo
            for update skip locked loop
    update public.atividades set prazo_avisado_em = now() where id = a.id;
    perform public.notificar(a.aceita_por, format('Tarefa atrasada (o prazo era %s): %s',
      to_char(a.prazo at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'), a.titulo), '#atividades/pendencias');
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.progresso_tarefa(a public.atividades) returns integer
language sql stable security definer set search_path = public as $$
  select case
    when a.tipo in ('ativar_entregadores', 'ativar_parceiro') and a.modo = 'registro' then coalesce(a.meta, a.progresso)
    -- automática: toda a equipe, desde que a tarefa nasceu (mesmo sem ninguém ter pegado)
    when a.automatica and a.tipo in ('ativar_entregadores', 'ativar_parceiro') then
      public.aprovacoes_de(a.tipo, null, a.cidade, a.criada_em, a.concluida_em)
    -- pedida para uma pessoa (ou várias): as aprovações de quem está nela desde que a tarefa nasceu (0.2.0)
    when a.pessoal and a.tipo in ('ativar_entregadores', 'ativar_parceiro') and a.aceita_por is not null then
      (select coalesce(sum(public.aprovacoes_de(a.tipo, (p->>'id')::uuid, a.cidade, a.criada_em, a.concluida_em)), 0)::int
         from jsonb_array_elements(public.participantes_de(a)) p)
    when a.tipo in ('ativar_entregadores', 'ativar_parceiro') and a.aceita_por is not null then
      (select coalesce(sum(public.aprovacoes_de(a.tipo, (p->>'id')::uuid, a.cidade, (p->>'desde')::timestamptz, a.concluida_em)), 0)::int
         from jsonb_array_elements(public.participantes_de(a)) p)
    else a.progresso end
$$;

-- quem vê: o pedido pessoal só quem pediu e quem foi pedida (sem o "moderador vê tudo")
create or replace function public.listar_atividades(p_concluidas integer default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p public.papel := public.exigir_papel('moderador', 'monitorador', 'suporte');
begin
  return coalesce((select jsonb_agg(public.json_atividade(a) order by a.criada_em desc)
    from (
      select a.* from public.atividades a
       where (a.status = 'aberta' and (a.automatica or a.criada_por = auth.uid()
                or case when public.pessoal_ativa(a) then auth.uid() = any (a.pessoal_para)
                        else p = 'moderador' or public.atividade_aberta_para_mim(a) end))
          or (a.status = 'aceita' and (not a.pessoal or public.participa(a) or a.criada_por = auth.uid() or auth.uid() = any (a.pedida_para)))
      union all
      (select a.* from public.atividades a
        where a.status = 'concluida' and a.concluida_em > now() - interval '30 days'
          and (not a.pessoal or public.participa(a) or a.criada_por = auth.uid())
          and (p_concluidas is null or p_concluidas > 0)
        order by a.concluida_em desc
        limit p_concluidas)) a), '[]');
end $$;

create or replace function public.pegar_proxima() returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.atividades;
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  select * into a from public.atividades x
   where x.status = 'aberta' and not x.opcional and x.criada_por is distinct from auth.uid() and public.atividade_aberta_para_mim(x)
   order by (auth.uid() = any (x.pessoal_para) or auth.uid() = any (x.sugeridas_para)) desc, x.prazo nulls last, x.criada_em
   limit 1 for update skip locked;
  if a.id is null then return null; end if;
  perform public.aceitar_atividade(a.id);
  select * into a from public.atividades where id = a.id;
  return public.json_atividade(a);
end $$;

-- quem sai da equipe: o de antes + os pedidos pessoais esperando por ela vão para a equipe
create or replace function public.membro_saiu_dos_bloqueios() returns trigger
language plpgsql security definer set search_path = public as $$
declare cids text[]; sai boolean; a public.atividades; resto jsonb; prox jsonb;
begin
  sai := tg_op = 'DELETE' or (coalesce(old.papel_bloqueios::text, '') in ('moderador', 'monitorador')
                             and coalesce(new.papel_bloqueios::text, '') not in ('moderador', 'monitorador'));
  if sai then
    select coalesce(array_agg(distinct c), '{}') into cids from (
      select nome c from public.cidades where responsavel_email = old.email
      union select cidade from public.tarefas where responsavel_email = old.email and status = 'pendente' and cidade is not null) x;
    if tg_op = 'UPDATE' then
      update public.cidades set responsavel_email = null where responsavel_email = old.email;
      -- realocadas para a pessoa (não seguem a cidade): voltam para os moderadores
      update public.tarefas set responsavel_email = null where responsavel_email = old.email and status = 'pendente';
    end if;
    if cardinality(cids) > 0 then perform public.reatribuir_tarefas(cids); end if;
  end if;
  if tg_op = 'DELETE' and old.user_id is not null then
    for a in select * from public.atividades
              where status = 'aberta' and pessoal and old.user_id = any (pessoal_para)
              for update loop
      update public.atividades set pessoal_para = array_remove(pessoal_para, old.user_id), era_para_nome = old.nome where id = a.id returning * into a;
      if cardinality(a.pessoal_para) = 0 then perform public.liberar_tarefa(a.id, 'saiu'); end if;
    end loop;
    for a in select * from public.atividades
              where status = 'aceita' and (aceita_por = old.user_id or participantes @> jsonb_build_array(jsonb_build_object('id', old.user_id::text)))
              for update loop
      resto := coalesce((select jsonb_agg(x order by x->>'desde') from jsonb_array_elements(coalesce(a.participantes, '[]')) x
                          where x->>'id' <> old.user_id::text), '[]');
      if jsonb_array_length(resto) > 0 then
        prox := resto->0;
        update public.atividades set participantes = resto,
               aceita_por = case when aceita_por = old.user_id then (prox->>'id')::uuid else aceita_por end,
               aceita_por_nome = case when aceita_por = old.user_id then prox->>'nome' else aceita_por_nome end
         where id = a.id;
        if a.aceita_por = old.user_id then
          perform public.notificar((prox->>'id')::uuid, format('%s saiu da equipe; a tarefa continua com você: %s', coalesce(old.nome, 'Alguém'), a.titulo), '#atividades/pendencias');
        end if;
      elsif a.aceita_por = old.user_id then
        update public.atividades set status = 'aberta', aceita_por = null, aceita_por_nome = null, aceita_em = null, participantes = '[]',
               pausa_seg = pausa_seg + coalesce(extract(epoch from now() - aguardando_desde)::int, 0),
               aguardando_desde = null, aguardando_motivo = null,
               pessoal = false, pessoal_para = '{}', liberada_em = case when pessoal then now() else liberada_em end,
               liberada_motivo = case when pessoal then 'saiu' else liberada_motivo end,
               era_para_nome = case when pessoal then coalesce(old.nome, era_para_nome) else era_para_nome end
         where id = a.id;
      end if;
    end loop;
  end if;
  return null;
end $$;

-- json_atividade: corpo inteiro (supabase/funcoes/json_atividade.sql)
create or replace function public.json_atividade(a public.atividades) returns jsonb
language sql stable security definer set search_path = public as $function$
  select jsonb_build_object('id', a.id, 'titulo', a.titulo, 'descricao', a.descricao,
    'criada_por', a.criada_por, 'criada_por_nome', a.criada_por_nome, 'criada_em', a.criada_em,
    'sugeridas_para', to_jsonb(a.sugeridas_para),
    'sugeridas_nomes', coalesce((select jsonb_agg(m.nome order by m.nome) from public.membros m where m.user_id = any (a.sugeridas_para)), '[]'),
    'para_todos', not public.pessoal_ativa(a) and (cardinality(a.sugeridas_para) = 0 or a.criada_em <= now() - interval '10 minutes'),
    'para_mim', auth.uid() = any (a.pessoal_para) or (not a.pessoal and coalesce(auth.uid() = any (a.sugeridas_para), false)),
    'opcional', a.opcional, 'opcional_para_mim', a.opcional and not coalesce(auth.uid() = any (a.sugeridas_para), false),
    'cadastro_id', a.cadastro_id,
    'prazo', a.prazo, 'status', a.status,
    'aceita_por', a.aceita_por, 'aceita_por_nome', a.aceita_por_nome, 'aceita_em', a.aceita_em,
    'concluida_por_nome', a.concluida_por_nome, 'concluida_em', a.concluida_em, 'nota', a.nota,
    'previsao', a.previsao, 'previsao_por_nome', a.previsao_por_nome,
    -- 009d2
    'tipo', coalesce(a.tipo, 'livre'), 'tipo_nome', coalesce(t.nome, 'Outra tarefa'), 'tipo_icone', '',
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
    'pode_entrar', a.status = 'aceita' and public.compartilhavel(a) and (not a.pessoal or coalesce(auth.uid() = any (a.pedida_para), false))
                   and not coalesce(public.participa(a), false),
    'pode_excluir', a.criada_por = auth.uid() or public.meu_papel() = 'moderador',
    'recorrente', a.recorrente_id is not null,
    'automatica', a.automatica,
    'revisao', (select jsonb_build_object('resultado', v.resultado, 'comentario', v.comentario, 'por_nome', v.por_nome, 'em', v.em)
                  from public.revisoes_qualidade v where v.atividade_id = a.id and (a.aceita_por = auth.uid() or public.sou_moderador())),
    -- 0.2.0: pedido pessoal
    'pessoal', public.pessoal_ativa(a),
    'para_nomes', coalesce((select jsonb_agg(m.nome order by m.nome) from public.membros m where m.user_id = any (a.pedida_para)), '[]'),
    'pessoal_ate', a.pessoal_ate,
    'esperando_aceite', a.status = 'aberta' and public.pessoal_ativa(a),
    'pedi', a.criada_por = auth.uid(),
    'liberada_em', a.liberada_em, 'liberada_motivo', a.liberada_motivo, 'era_para_nome', a.era_para_nome,
    'devolvida_por_nome', a.devolvida_por_nome, 'devolvida_motivo', a.devolvida_motivo,
    'pode_devolver', a.status = 'aberta' and public.pessoal_ativa(a) and coalesce(auth.uid() = any (a.pessoal_para), false),
    'pode_pedir', a.status = 'aberta' and not coalesce(a.automatica, false) and not a.opcional and not public.pessoal_ativa(a))
  from (select 1) _ left join public.tipos_tarefa t on t.tipo = a.tipo
$function$;

-- resumo_inicio: corpo inteiro (supabase/funcoes/resumo_inicio.sql); muda só o bloco "atividades"
do $$
declare def text := pg_get_functiondef('public.resumo_inicio()'::regprocedure); ini int; fim int; novo text;
begin
  ini := position('''atividades'', (select jsonb_build_object(' in def);
  fim := position('''notificacoes''' in def);
  if ini = 0 or fim = 0 then raise exception 'resumo_inicio: não achei o bloco das atividades'; end if;
  novo := $b$'atividades', (select jsonb_build_object(
      'para_aceitar', count(*) filter (where a.status = 'aberta' and a.criada_por is distinct from auth.uid()
                                         and (public.pessoal_ativa(a) and auth.uid() = any (a.pessoal_para)
                                              or not a.pessoal and not a.automatica and auth.uid() = any (a.sugeridas_para))),
      'opcionais', count(*) filter (where a.status = 'aberta' and a.opcional and not coalesce(auth.uid() = any (a.sugeridas_para), false)),
      'minhas_em_andamento', count(*) filter (where a.status = 'aceita' and public.participa(a)),
      'equipe_abertas', count(*) filter (where a.status in ('aberta', 'aceita') and not public.pessoal_ativa(a)),
      'abertas_para_pegar', count(*) filter (where a.status = 'aberta' and not a.automatica and not a.opcional and a.criada_por is distinct from auth.uid()
                                               and not public.pessoal_ativa(a) and public.atividade_aberta_para_mim(a)),
      'pedidas_por_mim', count(*) filter (where a.status in ('aberta', 'aceita') and not a.automatica and a.criada_por = auth.uid() and not public.participa(a)),
      'pedidas_esperando', count(*) filter (where a.status = 'aberta' and a.criada_por = auth.uid() and public.pessoal_ativa(a)))
      from public.atividades a),
    $b$;
  def := substr(def, 1, ini - 1) || novo || substr(def, fim);
  execute def;
end $$;

-- painel_tarefas: corpo inteiro, com os números dos pedidos pessoais (0.2.0)
create or replace function public.painel_tarefas(p_dias integer default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  ini timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_dias, 30), 365)));
  mod boolean;
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  mod := public.sou_moderador();
  return jsonb_build_object(
    'equipe', mod,
    'agora', (select jsonb_build_object(
        'sem_dono', count(*) filter (where status = 'aberta' and not opcional),
        'em_andamento', count(*) filter (where status = 'aceita' and aguardando_desde is null),
        'aguardando', count(*) filter (where status = 'aceita' and aguardando_desde is not null),
        'atrasadas', count(*) filter (where status <> 'concluida' and aguardando_desde is null and prazo < now() and not opcional))
      from public.atividades),
    'periodo', (select jsonb_build_object(
        'criadas', count(*) filter (where criada_em >= ini and modo = 'solicitacao'),
        'registros', count(*) filter (where criada_em >= ini and modo = 'registro'),
        'concluidas', count(*) filter (where status = 'concluida' and concluida_em >= ini),
        'no_prazo', round(100.0 * count(*) filter (where concluida_em >= ini and public.no_prazo(a) and modo = 'solicitacao')
                    / nullif(count(*) filter (where status = 'concluida' and concluida_em >= ini and modo = 'solicitacao'), 0)),
        'espera_min', round(avg(extract(epoch from aceita_em - criada_em) / 60) filter (where aceita_em >= ini and modo = 'solicitacao')),
        'execucao_min', round(avg(public.segundos_execucao(a) / 60.0) filter (where status = 'concluida' and concluida_em >= ini and modo = 'solicitacao')))
      from public.atividades a),
    -- 0.2.0: pedidos para uma pessoa (nascidos no período; o que ainda espera aceite fica fora dos três de baixo)
    'pessoais', (select jsonb_build_object(
        'pedidas', count(*),
        'aceitas_24h', count(*) filter (where aceita_por = any (pedida_para) and aceita_em <= pessoal_desde + interval '24 hours'),
        'decididas', count(*) filter (where (aceita_por = any (pedida_para) and aceita_em is not null) or liberada_em is not null),
        'para_equipe', count(*) filter (where liberada_motivo in ('prazo', 'saiu')),
        'devolvidas', count(*) filter (where liberada_motivo = 'devolvida'))
      from public.atividades where cardinality(pedida_para) > 0 and pessoal_desde >= ini and modo = 'solicitacao'),
    'por_tipo', coalesce((select jsonb_agg(x order by x->>'nome') from (
        select jsonb_build_object('tipo', t.tipo, 'nome', t.nome, 'icone', '', 'prazo_horas', t.prazo_horas,
          'abertas', count(a.id) filter (where a.status <> 'concluida'),
          'concluidas', count(a.id) filter (where a.status = 'concluida' and a.concluida_em >= ini),
          'no_prazo', round(100.0 * count(a.id) filter (where a.concluida_em >= ini and public.no_prazo(a) and a.modo = 'solicitacao')
                      / nullif(count(a.id) filter (where a.status = 'concluida' and a.concluida_em >= ini and a.modo = 'solicitacao'), 0)),
          'execucao_min', round(avg(public.segundos_execucao(a) / 60.0) filter (where a.status = 'concluida' and a.concluida_em >= ini and a.modo = 'solicitacao'))) x
          from public.tipos_tarefa t left join public.atividades a on coalesce(a.tipo, 'livre') = t.tipo
         group by t.tipo, t.nome, t.prazo_horas
        having count(a.id) filter (where a.status <> 'concluida' or a.concluida_em >= ini) > 0) s), '[]'),
    'por_cidade', coalesce((select jsonb_agg(jsonb_build_object('cidade', cidade, 'abertas', abertas, 'concluidas', concluidas, 'no_prazo', no_prazo) order by concluidas desc, cidade)
      from (select a.cidade, count(*) filter (where a.status <> 'concluida') abertas,
                   count(*) filter (where a.status = 'concluida' and a.concluida_em >= ini) concluidas,
                   round(100.0 * count(*) filter (where a.concluida_em >= ini and public.no_prazo(a) and a.modo = 'solicitacao')
                     / nullif(count(*) filter (where a.status = 'concluida' and a.concluida_em >= ini and a.modo = 'solicitacao'), 0)) no_prazo
              from public.atividades a where a.cidade is not null and (a.status <> 'concluida' or a.concluida_em >= ini)
             group by a.cidade) c), '[]'),
    -- dia da semana (0 = domingo) × hora, pelas tarefas criadas (Brasília)
    'dia_hora', coalesce((select jsonb_agg(jsonb_build_object('dia', d, 'hora', h, 'qtd', n))
      from (select extract(dow from criada_em at time zone 'America/Sao_Paulo')::int d, extract(hour from criada_em at time zone 'America/Sao_Paulo')::int h, count(*) n
              from public.atividades where criada_em >= ini group by 1, 2) z), '[]'),
    -- carga por pessoa: moderador vê todos; os outros, só a própria linha
    'pessoas', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'nome', m.nome, 'eu', m.user_id = auth.uid(),
        'com_ela', (select count(*) from public.atividades a where a.status = 'aceita' and a.aceita_por = m.user_id),
        'atrasadas', (select count(*) from public.atividades a where a.status = 'aceita' and a.aceita_por = m.user_id and a.aguardando_desde is null and a.prazo < now()),
        'concluidas', (select count(*) from public.atividades a where a.status = 'concluida' and a.aceita_por = m.user_id and a.concluida_em >= ini),
        'registros', (select count(*) from public.atividades a where a.modo = 'registro' and a.criada_por = m.user_id and a.criada_em >= ini),
        'no_prazo', (select round(100.0 * count(*) filter (where public.no_prazo(a)) / nullif(count(*), 0)) from public.atividades a
                      where a.status = 'concluida' and a.aceita_por = m.user_id and a.concluida_em >= ini and a.modo = 'solicitacao'),
        'agradecimentos', (select count(*) from public.agradecimentos g where g.para = m.user_id and g.em >= ini),
        -- 0.2.0
        'pedidas_para_ela', (select count(*) from public.atividades a where m.user_id = any (a.pedida_para) and a.pessoal_desde >= ini and a.modo = 'solicitacao'),
        'aceitou_24h', (select count(*) from public.atividades a where m.user_id = any (a.pedida_para) and a.pessoal_desde >= ini and a.modo = 'solicitacao'
                          and a.aceita_por = m.user_id and a.aceita_em <= a.pessoal_desde + interval '24 hours'),
        'espera_aceite_min', (select round(avg(extract(epoch from a.aceita_em - a.pessoal_desde) / 60)) from public.atividades a
                               where m.user_id = any (a.pedida_para) and a.pessoal_desde >= ini and a.aceita_por = m.user_id and a.modo = 'solicitacao'
                                 and a.aceita_em > a.pessoal_desde),
        'devolveu', (select count(*) from public.atividades a where a.devolvida_por = m.user_id and a.pessoal_desde >= ini)) order by m.nome)
      from public.membros m where m.user_id is not null and m.papel is not null and (mod or m.user_id = auth.uid())), '[]'));
end $$;

-- Nova tarefa: "Responsável pela cidade: Fulano" e some quando o responsável é quem está criando
create or replace function public.contato_da_cidade(p_cidade text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nome', split_part(btrim(m.nome), ' ', 1), 'telefone', nullif(btrim(coalesce(m.telefone, '')), ''),
                            'nome_completo', btrim(m.nome), 'sou_eu', m.email = public.meu_email())
    from public.membros m where m.email = public.responsavel_cidade_email(p_cidade)
$$;

grant execute on function public.devolver_tarefa(uuid, text) to authenticated;
revoke execute on function public.liberar_tarefa(uuid, text) from public, anon, authenticated;
revoke execute on function public.avisar_tarefa(uuid, text) from public, anon, authenticated;
grant execute on function public.pessoal_ativa(public.atividades) to authenticated;
