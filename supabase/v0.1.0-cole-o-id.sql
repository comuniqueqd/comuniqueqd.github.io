-- Comunique 0.1.0 "Cole o ID e pronto", parte 1 (COM-7 e COM-8).
-- Restrição só com o ID: nome e cidade vêm da ficha, de registros anteriores ou do Tableau; sem nenhum, a restrição
-- fica com "dados pendentes" e se completa sozinha quando um envio do Tableau trouxer o ID (3 dias de dados depois
-- sem o ID: quem registrou é avisado, uma vez).
-- Lançamentos financeiros: o código do pedido é obrigatório quando o adicional ainda não foi lançado no sistema; o
-- nome e a cidade podem ficar em branco (o Tableau completa depois). Sai a trava "ID sem ficha: preencha o nome".
-- Pode rodar de novo.

-- Índices para achar o entregador no Tableau pelo ID, sem diferenciar maiúsculas
create index if not exists pedidos_resumo_entregador_id_idx on public.pedidos_resumo_entregador (lower(entregador_id), dia desc)
  where entregador_id is not null;
create index if not exists pedidos_log_entregador_lower_idx on public.pedidos_log (lower(entregador_id), chamado_em desc)
  where entregador_id is not null;

alter table public.bloqueios add column if not exists tableau_avisado_em timestamptz;
alter table public.lancamentos_financeiros add column if not exists tableau_avisado_em timestamptz;

-- O que o Tableau sabe do ID: o nome e a cidade do pedido mais recente (só cidade que existe no Comunique)
create or replace function public.dados_tableau(p_id_app text)
returns table(nome text, cidade text)
language sql stable security definer set search_path = public as $$
  with r as (
    (select x.nome, x.cidade, x.dia::timestamptz as em from public.pedidos_resumo_entregador x
      where lower(x.entregador_id) = lower(p_id_app) and public.nome_valido(x.nome) order by x.dia desc limit 1)
    union all
    (select p.entregador_nome, p.cidade, p.chamado_em from public.pedidos_log p
      where lower(p.entregador_id) = lower(p_id_app) and public.nome_valido(p.entregador_nome)
      order by p.chamado_em desc limit 1))
  select regexp_replace(btrim(r.nome), '\s+', ' ', 'g'),
         (select c.nome from public.cidades c where c.nome = r.cidade)
    from r order by r.em desc limit 1
$$;

-- dados_conhecidos: ficha > restrições > cadastros (cidade) > Tableau
create or replace function public.dados_conhecidos(p_id_app text)
returns table(nome text, cidade text)
language sql stable security definer set search_path = public as $$
  with t as (select * from public.dados_tableau(p_id_app))
  select coalesce((select e.nome from public.entregadores e where e.id_app = lower(p_id_app)),
                  (select b.nome_entregador from public.bloqueios b
                    where lower(b.id_app) = lower(p_id_app) and not b.dados_pendentes and public.nome_valido(b.nome_entregador)
                    order by b.inicio desc limit 1),
                  (select c.nome from public.cadastros c where lower(c.id_app) = lower(p_id_app) and public.nome_valido(c.nome) limit 1),
                  (select t.nome from t)),
         coalesce((select e.cidade from public.entregadores e where e.id_app = lower(p_id_app)),
                  (select b.cidade from public.bloqueios b
                    where lower(b.id_app) = lower(p_id_app) and not b.dados_pendentes and b.cidade is not null order by b.inicio desc limit 1),
                  (select c.cidade from public.cadastros c where lower(c.id_app) = lower(p_id_app)
                     and exists (select 1 from public.cidades x where x.nome = c.cidade) limit 1),
                  (select t.cidade from t))
$$;

-- quem_e: diz também de onde veio (ficha, registro, tableau; nulo = ID novo)
create or replace function public.quem_e(p_id_app text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d record; v text := lower(regexp_replace(coalesce(p_id_app, ''), '\s', '', 'g')); ficha boolean; reg boolean;
begin
  if public.meu_papel() is null and public.meu_papel_bloq() is null then raise exception 'Sem permissão.'; end if;
  if length(v) < 4 then return null; end if;
  select * into d from public.dados_conhecidos(v);
  ficha := exists (select 1 from public.entregadores e where e.id_app = v);
  reg := exists (select 1 from public.bloqueios b where lower(b.id_app) = v and not b.dados_pendentes)
      or exists (select 1 from public.cadastros c where lower(c.id_app) = v and public.nome_valido(c.nome));
  return jsonb_build_object('id_app', v, 'nome', d.nome, 'cidade', d.cidade, 'tem_ficha', ficha,
    'fonte', case when ficha then 'ficha' when reg then 'registro' when d.nome is not null or d.cidade is not null then 'tableau' end);
end $$;

-- Restrição só com o ID (COM-7). Nome e cidade continuam aceitos (quem quiser corrigir na hora).
create or replace function public.registrar_bloqueio_agravante(p_id_app text, p_nome text, p_cidade text, p_infracao smallint,
  p_observacao text default null, p_comentario text default null, p_agravante boolean default false, p_solucionado boolean default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_id     text := regexp_replace(coalesce(p_id_app, ''), '[^A-Za-z0-9]', '', 'g');
  v_cidade text := nullif(upper(regexp_replace(btrim(coalesce(p_cidade, '')), '\s+', ' ', 'g')), '');
  v_nome   text := nullif(regexp_replace(btrim(coalesce(p_nome, '')), '\s+', ' ', 'g'), '');
  v_obs    text := nullif(btrim(coalesce(p_observacao, '')), '');
  quem     text := (select nome from public.membros where email = public.meu_email());
  i        public.infracoes;
  b        public.bloqueios;
  ja       public.bloqueios;
  oc       record;
  conh     record;
  pend     boolean;
  usar     boolean;
begin
  perform public.exigir_bloq('moderador', 'monitorador', 'suporte');
  if length(v_id) < 4 then raise exception 'Preencha o ID do entregador.'; end if;
  if v_nome is not null and not public.nome_valido(v_nome) then v_nome := null; end if;
  if length(coalesce(v_nome, '')) > 120 then raise exception 'Nome muito longo.'; end if;
  if v_cidade is not null and not exists (select 1 from public.cidades where nome = v_cidade and ativa) then
    raise exception 'Escolha uma cidade da lista.';
  end if;
  if length(coalesce(p_comentario, '')) > 1500 then raise exception 'O comentário pode ter no máximo 1500 caracteres.'; end if;
  select * into i from public.infracoes where id = p_infracao and ativa and not leve;
  if i.id is null then raise exception 'Escolha a infração.'; end if;
  usar := coalesce(p_agravante, false);
  if i.pendencia is not null and p_solucionado is null then
    raise exception 'Diga se já foi solucionado (%).', lower(i.pendencia);
  end if;
  if usar and i.agravante is null then raise exception 'Esta infração não tem agravante.'; end if;
  perform pg_advisory_xact_lock(hashtext(lower(v_id)));
  select * into ja from public.bloqueios
   where lower(id_app) = lower(v_id) and infracao_id = i.id and inicio > now() - interval '10 minutes' limit 1;
  if ja.id is not null then
    raise exception 'Este entregador já recebeu uma restrição por esta infração há poucos minutos (registrada por %).', ja.registrado_por_nome;
  end if;
  select * into conh from public.dados_conhecidos(v_id);
  v_nome := coalesce(v_nome, conh.nome);
  v_cidade := coalesce(v_cidade, conh.cidade);
  pend := v_nome is null;
  if usar then
    select * into oc from public.calcular_ocorrencia(v_id, i.id, now());
    b := public.inserir_bloqueio(v_id, coalesce(v_nome, '(a completar)'), v_cidade, i.id, now(), auth.uid(), quem, v_obs,
                                 false, null, true, public.horas_com_agravante(i, oc.ocorrencia), pend);
    update public.bloqueios set agravante = i.agravante where id = b.id returning * into b;
    update public.eventos_bloqueio set detalhe = detalhe || ' · agravante: ' || i.agravante
     where bloqueio_id = b.id and tipo = 'registrado';
  else
    b := public.inserir_bloqueio(v_id, coalesce(v_nome, '(a completar)'), v_cidade, i.id, now(), auth.uid(), quem, v_obs,
                                 false, null, false, null, pend);
  end if;
  -- sem nome: a tarefa "Completar dados" (uma por ID). Restrição com tratativa já tem a tarefa dela (uma por restrição).
  if pend and not exists (select 1 from public.tarefas where bloqueio_id = b.id)
     and not exists (select 1 from public.tarefas t join public.bloqueios x on x.id = t.bloqueio_id
                      where lower(x.id_app) = lower(v_id) and t.tipo = 'completar_dados' and t.status = 'pendente') then
    insert into public.tarefas (tipo, bloqueio_id, cidade, responsavel_email)
    values ('completar_dados', b.id, v_cidade, public.responsavel_da_cidade(v_cidade));
  end if;
  perform public.anotar_entregador(v_id, 'comentario', p_comentario, b.id);
  if i.pendencia is not null and not p_solucionado then
    insert into public.avisos_rapidos (tipo, titulo, bloqueio_id, id_app, nome, cidade, criado_por, criado_por_nome)
    values ('pendencia', i.pendencia, b.id, b.id_app, case when b.dados_pendentes then null else b.nome_entregador end, b.cidade,
            auth.uid(), public.nome_de(auth.uid()));
  end if;
  return jsonb_build_object('id', b.id, 'ocorrencia', b.ocorrencia, 'horas', b.horas, 'fim', b.fim, 'agravante', b.agravante,
    'infracao_id', i.id, 'tarefa', exists (select 1 from public.tarefas where bloqueio_id = b.id and tipo <> 'completar_dados'),
    'dados_pendentes', pend, 'nome', case when pend then null else b.nome_entregador end, 'cidade', b.cidade,
    'pendencia', case when i.pendencia is not null and not p_solucionado then i.pendencia end);
end $$;

-- Completa pelo Tableau o que foi registrado só com o ID (chamada no fim de cada envio; interna)
create or replace function public.completar_pelo_tableau()
returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; d record; nb integer := 0; nl integer := 0; avisos integer := 0;
begin
  -- restrições com dados pendentes
  for r in select lower(id_app) as id from public.bloqueios where dados_pendentes group by 1 loop
    select * into d from public.dados_tableau(r.id);
    continue when d.nome is null;
    update public.bloqueios set nome_entregador = d.nome, cidade = coalesce(cidade, d.cidade), dados_pendentes = false
     where lower(id_app) = r.id and dados_pendentes;
    update public.tarefas set status = 'concluida', concluida_em = now(), cidade = coalesce(cidade, d.cidade),
           nota = 'Dados completados pelo Tableau: ' || d.nome || coalesce(' · ' || d.cidade, '')
     where tipo = 'completar_dados' and status = 'pendente'
       and bloqueio_id in (select id from public.bloqueios where lower(id_app) = r.id);
    update public.tarefas set cidade = d.cidade, responsavel_email = public.responsavel_da_cidade(d.cidade)
     where tipo <> 'completar_dados' and status = 'pendente' and cidade is null and d.cidade is not null
       and bloqueio_id in (select id from public.bloqueios where lower(id_app) = r.id);
    nb := nb + 1;
  end loop;
  -- lançamentos sem nome ou sem cidade
  for r in select lower(id_app) as id from public.lancamentos_financeiros
            where not public.nome_valido(nome_entregador) or cidade is null group by 1 loop
    select * into d from public.dados_conhecidos(r.id);
    continue when d.nome is null and d.cidade is null;
    update public.lancamentos_financeiros
       set nome_entregador = case when public.nome_valido(nome_entregador) then nome_entregador else coalesce(d.nome, nome_entregador) end,
           cidade = coalesce(cidade, d.cidade)
     where lower(id_app) = r.id and (not public.nome_valido(nome_entregador) or cidade is null);
    if d.nome is not null then
      perform public.criar_ficha_se_faltar(r.id, d.nome, d.cidade, null, 'Comunique', 'Ficha criada pelo Tableau (lançamento financeiro).', now());
    end if;
    nl := nl + 1;
  end loop;
  -- ainda sem o ID depois de 3 dias de dados do Tableau: avisa quem registrou (uma vez)
  for r in select b.id, b.id_app, b.registrado_por from public.bloqueios b
            where b.dados_pendentes and b.tableau_avisado_em is null and b.registrado_por is not null
              and (select count(distinct dia) from public.pedidos_dia p
                    where p.dia > (b.inicio at time zone 'America/Sao_Paulo')::date and p.pedidos > 0) >= 3 loop
    insert into public.notificacoes (para, texto, link, categoria, id_app)
    values (r.registrado_por, format('A restrição do ID %s continua sem nome: o Tableau não trouxe este ID em 3 dias de dados. Confira o ID ou complete os dados.', r.id_app),
            '#ficha/' || lower(r.id_app), null, r.id_app);
    update public.bloqueios set tableau_avisado_em = now() where id = r.id;
    avisos := avisos + 1;
  end loop;
  for r in select l.id, l.id_app, l.registrado_por from public.lancamentos_financeiros l
            where not public.nome_valido(l.nome_entregador) and l.tableau_avisado_em is null and l.registrado_por is not null
              and (select count(distinct dia) from public.pedidos_dia p
                    where p.dia > (l.criado_em at time zone 'America/Sao_Paulo')::date and p.pedidos > 0) >= 3 loop
    insert into public.notificacoes (para, texto, link, categoria, id_app)
    values (r.registrado_por, format('O lançamento do ID %s continua sem nome: o Tableau não trouxe este ID em 3 dias de dados. Confira o ID.', r.id_app),
            '#financeiro/lancamentos', null, r.id_app);
    update public.lancamentos_financeiros set tableau_avisado_em = now() where id = r.id;
    avisos := avisos + 1;
  end loop;
  return jsonb_build_object('restricoes', nb, 'lancamentos', nl, 'avisos', avisos);
end $$;

-- fechar_importacao_pedidos: no fim da etapa "limpar" (ou do envio inteiro), completa pelo Tableau
create or replace function public.fechar_importacao_pedidos(p_de timestamptz, p_ate timestamptz, p_etapa text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare par public.parametros_pedidos; apagados integer; velhos integer; comp jsonb;
begin
  perform public.exigir_bloq('moderador');
  if p_de is null or p_ate is null or p_ate < p_de then raise exception 'Período inválido.'; end if;
  select * into par from public.parametros_pedidos where unico;
  -- 009z21: o site chama em 3 partes (sinais, resumo, limpar), cada uma dentro do limite de tempo; sem p_etapa, tudo
  if p_etapa is not null and p_etapa not in ('sinais', 'resumo', 'limpar') then raise exception 'Etapa inválida.'; end if;
  if coalesce(p_etapa, 'sinais') = 'sinais' then
  perform public.classificar_pedidos(p_de, p_ate);
  perform public.montar_rotas(p_de, p_ate);
  insert into public.pedidos_dia (dia, cidade, pedidos, cancelados)
  select (chamado_em at time zone 'America/Sao_Paulo')::date, cidade, count(*) filter (where status = 'finalizado'),
         count(*) filter (where status = 'cancelado')
    from public.pedidos_log
   where chamado_em between p_de and p_ate and cidade is not null group by 1, 2
  on conflict (dia, cidade) do update set pedidos = greatest(public.pedidos_dia.pedidos, excluded.pedidos),
         cancelados = greatest(public.pedidos_dia.cancelados, excluded.cancelados);
  if p_etapa = 'sinais' then return jsonb_build_object('etapa', 'sinais'); end if;
  end if;
  if coalesce(p_etapa, 'resumo') = 'resumo' then
  perform public.resumir_pedidos(p_de, p_ate);
  if p_etapa = 'resumo' then return jsonb_build_object('etapa', 'resumo'); end if;
  end if;
  -- v0.1.0: antes da limpeza, completa o que foi registrado só com o ID (os pedidos ainda estão aqui)
  comp := public.completar_pelo_tableau();
  -- só o período calculado agora: o resto do envio ainda não tem os sinais
  delete from public.pedidos_log
   where chamado_em between p_de and p_ate
     and (status = 'cancelado' or (not tem_sinal and decisao is null))
     and coalesce(finalizado_em, entregue_em, chamado_em, importado_em) < now() - par.guardar_dias * interval '1 day';
  get diagnostics apagados = row_count;
  -- pedidos com sinal: só os dos últimos guardar_sinal_dias (já estão nos resumos)
  -- 009z19: só os que chegaram em envios anteriores (os do envio de agora podem ser de dias que ainda vão ser calculados)
  delete from public.pedidos_log where chamado_em < now() - par.guardar_sinal_dias * interval '1 day'
     and importado_em < now() - interval '12 hours';
  get diagnostics velhos = row_count;
  -- resumos, previsão e planejamentos: só o que a comparação com o mês anterior usa
  delete from public.pedidos_resumo where dia < public.hoje_brasilia() - par.guardar_resumo_dias;
  delete from public.pedidos_resumo_bairro where dia < public.hoje_brasilia() - par.guardar_resumo_dias;
  delete from public.pedidos_resumo_cancel where dia < public.hoje_brasilia() - par.guardar_resumo_dias;
  delete from public.pedidos_resumo_entregador where dia < public.hoje_brasilia() - par.guardar_resumo_dias;
  delete from public.pedidos_dia where dia < public.hoje_brasilia() - par.guardar_resumo_dias;
  delete from public.clima_dia where dia < public.hoje_brasilia() - par.guardar_resumo_dias;
  delete from public.planejamentos_dia where dia < public.hoje_brasilia() - par.guardar_resumo_dias;
  return (select jsonb_build_object(
      'pedidos', count(*) filter (where status = 'finalizado'), 'cancelados', count(*) filter (where status = 'cancelado'),
      'com_sinal', count(*) filter (where tem_sinal), 'atencao', count(*) filter (where atencao),
      'chegada', count(*) filter (where sinal_chegada), 'total', count(*) filter (where sinal_total),
      'finalizacao', count(*) filter (where sinal_finalizacao),
      'sem_id', count(*) filter (where tem_sinal and entregador_situacao in ('escolher', 'sem_id')),
      'apagados', apagados + velhos, 'completados', comp)
    from public.pedidos_log where chamado_em between p_de and p_ate);
end $$;

-- Lançamentos (COM-8): sai a trava do nome; código do pedido obrigatório quando não lançado
drop trigger if exists aae_lancamento_exige_nome on public.lancamentos_financeiros;
drop function if exists public.lancamento_exige_nome();

create or replace function public.lancamento_exige_pedido()
returns trigger
language plpgsql set search_path = public as $$
begin
  if not new.lancado and nullif(btrim(coalesce(new.pedido, '')), '') is null then
    raise exception 'Preencha o código do pedido: o valor ainda não foi lançado no sistema.';
  end if;
  return new;
end $$;
drop trigger if exists aae_lancamento_exige_pedido on public.lancamentos_financeiros;
create trigger aae_lancamento_exige_pedido before insert on public.lancamentos_financeiros
  for each row execute function public.lancamento_exige_pedido();

create or replace function public.registrar_adicional(p_cidade text, p_id_app text, p_nome text, p_origem text, p_mercado boolean,
  p_motivo text, p_valor_entrega numeric, p_valor_pedido numeric, p_valor_combinado numeric, p_lancado boolean default false,
  p_pedido text default null, p_observacao text default null, p_confirmar boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v record; l public.lancamentos_financeiros; x public.lancamentos_financeiros;
        ped text := nullif(btrim(coalesce(p_pedido, '')), '');
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  if p_origem is null or p_origem not in ('qd', 'outros') then raise exception 'Escolha de onde veio o pedido (QD ou outros).'; end if;
  if p_mercado is null then raise exception 'Diga se o pedido é de mercado.'; end if;
  if nullif(btrim(coalesce(p_motivo, '')), '') is null then raise exception 'Escolha o motivo do adicional.'; end if;
  if p_valor_entrega is null or p_valor_pedido is null or p_valor_combinado is null then
    raise exception 'Preencha o valor da entrega, o valor do pedido e o valor combinado.';
  end if;
  if p_valor_entrega < 0 or p_valor_pedido < 0 or p_valor_combinado < 0 then raise exception 'Os valores não podem ser negativos.'; end if;
  if p_valor_combinado <= p_valor_entrega then
    raise exception 'O valor combinado precisa ser maior que o valor da entrega (o adicional é a diferença).';
  end if;
  if not coalesce(p_lancado, false) and ped is null then
    raise exception 'Preencha o código do pedido: o valor ainda não foi lançado no sistema.';
  end if;
  select * into v from public.validar_entregador_lancamento(p_id_app, p_nome, p_cidade);
  if not coalesce(p_confirmar, false) then
    select * into x from public.lancamentos_financeiros f
     where f.tipo = 'adicional' and lower(f.id_app) = lower(v.id_app)
       and ((ped is not null and lower(f.pedido) = lower(ped))
         or (f.valor = p_valor_combinado - p_valor_entrega and (f.criado_em at time zone 'America/Sao_Paulo')::date = public.hoje_brasilia()))
     order by f.criado_em desc limit 1;
    if x.id is not null then
      return jsonb_build_object('precisa_confirmar', true, 'parecido', public.json_lancamento(x),
        'texto', format('Já existe um adicional de %s para %s%s, registrado por %s em %s. Registrar mesmo assim?',
          'R$ ' || replace(to_char(x.valor, 'FM999990.00'), '.', ','), coalesce(x.nome_entregador, 'este entregador'),
          case when x.pedido is not null then ' (pedido ' || x.pedido || ')' else '' end,
          coalesce(x.registrado_por_nome, 'alguém'), to_char(x.criado_em at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI')));
    end if;
  end if;
  insert into public.lancamentos_financeiros (tipo, cidade, id_app, nome_entregador, pedido, origem, mercado, motivo,
      valor_entrega, valor_pedido, valor_combinado, valor,
      lancado, lancado_em, lancado_por, lancado_por_nome, observacao, registrado_por, registrado_por_nome)
  values ('adicional', v.cidade, v.id_app, v.nome, ped, p_origem, p_mercado, btrim(p_motivo),
      p_valor_entrega, p_valor_pedido, p_valor_combinado, p_valor_combinado - p_valor_entrega,
      coalesce(p_lancado, false), case when p_lancado then now() end, case when p_lancado then auth.uid() end,
      case when p_lancado then public.nome_de(auth.uid()) end,
      nullif(btrim(coalesce(p_observacao, '')), ''), auth.uid(), public.nome_de(auth.uid()))
  returning * into l;
  return public.json_lancamento(l);
end $$;

create or replace function public.registrar_ajuste_bairro(p_cidade text, p_informado text, p_real text, p_id_app text, p_nome text,
  p_origem text, p_lancado boolean default false, p_pedido text default null, p_motivo text default null,
  p_observacao text default null, p_confirmar boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare bi public.bairros; br public.bairros; v record; l public.lancamentos_financeiros; x public.lancamentos_financeiros;
        ped text := nullif(btrim(coalesce(p_pedido, '')), '');
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  if p_cidade is null then raise exception 'Escolha a cidade.'; end if;
  bi := public.achar_bairro(p_cidade, p_informado);
  br := public.achar_bairro(p_cidade, p_real);
  if bi.id is null then raise exception 'Bairro informado pelo cliente não encontrado em %.', p_cidade; end if;
  if br.id is null then raise exception 'Bairro onde a entrega terminou não encontrado em %.', p_cidade; end if;
  if bi.id = br.id then raise exception 'Os dois bairros são iguais: não há ajuste.'; end if;
  if p_origem is null or p_origem not in ('qd', 'outros') then raise exception 'Escolha de onde veio o pedido (QD ou outros).'; end if;
  if not coalesce(p_lancado, false) and ped is null then
    raise exception 'Preencha o código do pedido: o valor ainda não foi lançado no sistema.';
  end if;
  select * into v from public.validar_entregador_lancamento(p_id_app, p_nome, p_cidade);
  if not coalesce(p_confirmar, false) then
    select * into x from public.lancamentos_financeiros f
     where f.tipo = 'ajuste_bairro' and lower(f.id_app) = lower(v.id_app)
       and ((ped is not null and lower(f.pedido) = lower(ped))
         or (f.bairro_informado = bi.nome and f.bairro_real = br.nome
             and (f.criado_em at time zone 'America/Sao_Paulo')::date = public.hoje_brasilia()))
     order by f.criado_em desc limit 1;
    if x.id is not null then
      return jsonb_build_object('precisa_confirmar', true, 'parecido', public.json_lancamento(x),
        'texto', format('Já existe um ajuste de bairro de %s para %s (%s → %s%s), registrado por %s em %s. Registrar mesmo assim?',
          'R$ ' || replace(to_char(x.valor, 'FM999990.00'), '.', ','), coalesce(x.nome_entregador, 'este entregador'),
          x.bairro_informado, x.bairro_real, case when x.pedido is not null then ', pedido ' || x.pedido else '' end,
          coalesce(x.registrado_por_nome, 'alguém'), to_char(x.criado_em at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI')));
    end if;
  end if;
  insert into public.lancamentos_financeiros (tipo, cidade, id_app, nome_entregador, pedido, origem, motivo,
      bairro_informado, bairro_real, recebe_informado, recebe_real, valor,
      lancado, lancado_em, lancado_por, lancado_por_nome, observacao, registrado_por, registrado_por_nome)
  values ('ajuste_bairro', p_cidade, v.id_app, v.nome, ped, p_origem, nullif(btrim(coalesce(p_motivo, '')), ''),
      bi.nome, br.nome, public.recebe_bairro(bi), public.recebe_bairro(br),
      greatest(public.recebe_bairro(br) - public.recebe_bairro(bi), 0),
      coalesce(p_lancado, false), case when p_lancado then now() end, case when p_lancado then auth.uid() end,
      case when p_lancado then public.nome_de(auth.uid()) end,
      nullif(btrim(coalesce(p_observacao, '')), ''), auth.uid(), public.nome_de(auth.uid()))
  returning * into l;
  return public.json_lancamento(l);
end $$;

grant execute on function public.quem_e(text), public.registrar_bloqueio_agravante(text, text, text, smallint, text, text, boolean, boolean),
  public.registrar_adicional(text, text, text, text, boolean, text, numeric, numeric, numeric, boolean, text, text, boolean),
  public.registrar_ajuste_bairro(text, text, text, text, text, text, boolean, text, text, text, boolean),
  public.fechar_importacao_pedidos(timestamptz, timestamptz, text) to authenticated;
revoke execute on function public.dados_tableau(text), public.completar_pelo_tableau(), public.lancamento_exige_pedido()
  from public, anon, authenticated;
