-- 009z38 "Cidades para todos" (05/12/2026, pedidos do usuário)
--  - Sub-responsável: quem pede uma cidade que já tem responsável vira sub-responsável dela (pode haver vários).
--    Recebe os avisos da cidade (motivo 'sub'); as tratativas continuam só com o responsável.
--    cidades_sub (cidade, email); pedidos_cidade.sub; pedir_cidade e decidir_pedido_cidade com corpo inteiro;
--    sair_sub_cidade(p_cidade, p_email) (a própria pessoa ou um moderador); cidades_sem_responsavel devolve
--    também as cidades com responsável (para pedir a sub-responsabilidade); avisar_registro com corpo inteiro.
--  - tarefas_hoje (corpo inteiro): as cidades da pessoa são as que ela é responsável ou sub-responsável;
--    monitorador e moderador escolhem qualquer cidade ('todas'); sem cidade própria, abre na de mais entregas.
--  - marcar_feito_hoje(..., p_resultado): 'resolvido' (como antes: conta como tarefa e aparece nas notícias)
--    ou 'vi' (só tira o item do dia; não conta e não gera aviso nem notícia). A de 4 argumentos sai.
-- Pode rodar de novo.

create table if not exists public.cidades_sub (
  cidade    text not null references public.cidades (nome) on update cascade on delete cascade,
  email     text not null,
  nome      text,
  desde     timestamptz not null default now(),
  por_nome  text,
  primary key (cidade, email)
);
alter table public.cidades_sub enable row level security;

alter table public.pedidos_cidade add column if not exists sub boolean not null default false;
alter table public.feitos_hoje add column if not exists resultado text not null default 'resolvido';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'feitos_hoje_resultado_check') then
    alter table public.feitos_hoje add constraint feitos_hoje_resultado_check check (resultado in ('resolvido', 'vi'));
  end if;
end $$;

-- a pessoa (pelo e-mail) é responsável ou sub-responsável da cidade?
create or replace function public.cidade_e_minha(p_cidade text, p_email text default null)
returns boolean language sql stable security definer set search_path = public as $$
  select public.responsavel_cidade_email(p_cidade) = coalesce(p_email, public.meu_email())
      or exists (select 1 from public.cidades_sub s where s.cidade = p_cidade and s.email = coalesce(p_email, public.meu_email()))
$$;

create or replace function public.cidades_sem_responsavel()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare eu text := public.meu_email();
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  return jsonb_build_object(
    'cidades', coalesce((select jsonb_agg(jsonb_build_object('cidade', c.nome, 'gestao', c.gestao,
        'meu_pedido', exists (select 1 from public.pedidos_cidade p where p.cidade = c.nome and p.email = eu and p.status = 'pendente'),
        'pedidos', (select count(*) from public.pedidos_cidade p where p.cidade = c.nome and p.status = 'pendente')) order by c.nome)
      from public.cidades c where c.ativa and public.responsavel_cidade_email(c.nome) is null), '[]'),
    -- 009z38: as que já têm responsável (para pedir para ser sub-responsável)
    'com_responsavel', coalesce((select jsonb_agg(jsonb_build_object('cidade', c.nome,
        'responsavel', coalesce((select m.nome from public.membros m where m.email = public.responsavel_cidade_email(c.nome)), 'outra pessoa'),
        'sou_responsavel', public.responsavel_cidade_email(c.nome) = eu,
        'sou_sub', exists (select 1 from public.cidades_sub s where s.cidade = c.nome and s.email = eu),
        'subs', coalesce((select jsonb_agg(jsonb_build_object('email', s.email, 'nome', coalesce(s.nome, s.email)) order by s.nome)
                            from public.cidades_sub s where s.cidade = c.nome), '[]'),
        'meu_pedido', exists (select 1 from public.pedidos_cidade p where p.cidade = c.nome and p.email = eu and p.status = 'pendente')) order by c.nome)
      from public.cidades c where c.ativa and public.responsavel_cidade_email(c.nome) is not null), '[]'),
    'meus', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'cidade', p.cidade, 'status', p.status, 'criado_em', p.criado_em,
        'decidido_por_nome', p.decidido_por_nome, 'nota', p.nota, 'sub', p.sub) order by p.id desc)
      from (select * from public.pedidos_cidade where email = eu order by id desc limit 10) p), '[]'));
end $$;

create or replace function public.pedir_cidade(p_cidade text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_cidade text := upper(regexp_replace(btrim(coalesce(p_cidade, '')), '\s+', ' ', 'g'));
  eu text := public.meu_email();
  quem text := (select nome from public.membros where email = eu);
  vsub boolean;
  novo bigint;
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  if not exists (select 1 from public.cidades where nome = v_cidade and ativa) then raise exception 'Escolha uma cidade da lista.'; end if;
  if public.responsavel_cidade_email(v_cidade) = eu then raise exception 'Você já é responsável por esta cidade.'; end if;
  if exists (select 1 from public.cidades_sub where cidade = v_cidade and email = eu) then raise exception 'Você já é sub-responsável por esta cidade.'; end if;
  if exists (select 1 from public.pedidos_cidade where cidade = v_cidade and email = eu and status = 'pendente') then
    raise exception 'Você já pediu esta cidade. Aguarde a resposta de um moderador.';
  end if;
  -- 009z38: cidade com responsável vira pedido de sub-responsável
  vsub := public.responsavel_cidade_email(v_cidade) is not null;
  insert into public.pedidos_cidade (cidade, email, nome, sub) values (v_cidade, eu, quem, vsub) returning id into novo;
  insert into public.notificacoes (para, texto, link, categoria, cidade, motivo)
  select m.user_id, format('%s pediu para ser %s por %s. Aprove ou recuse nas suas Pendências.', quem,
                           case when vsub then 'sub-responsável' else 'responsável' end, v_cidade),
         '#atividades/pendencias', 'cidades', v_cidade, 'moderador'
    from public.membros m
   where m.user_id is not null and m.email <> eu and (m.papel = 'moderador' or m.papel_bloqueios = 'moderador');
  return novo;
end $$;

create or replace function public.decidir_pedido_cidade(p_id bigint, p_aprovar boolean, p_nota text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  p    public.pedidos_cidade;
  quem text := (select nome from public.membros where email = public.meu_email());
  uid  uuid;
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  if not public.sou_moderador() then raise exception 'Só moderadores aprovam pedidos de cidade.' using errcode = '42501'; end if;
  select * into p from public.pedidos_cidade where id = p_id for update;
  if p.id is null or p.status <> 'pendente' then raise exception 'Este pedido já foi respondido.'; end if;
  if not p_aprovar and nullif(btrim(coalesce(p_nota, '')), '') is null then raise exception 'Diga o motivo da recusa.'; end if;
  if not exists (select 1 from public.membros where email = p.email) then raise exception 'Esta pessoa não está mais na equipe.'; end if;
  update public.pedidos_cidade set status = case when p_aprovar then 'aprovado' else 'recusado' end,
         decidido_em = now(), decidido_por_nome = quem, nota = nullif(btrim(coalesce(p_nota, '')), '')
   where id = p.id;
  uid := (select user_id from public.membros where email = p.email);
  if not p_aprovar then
    perform public.notificar(uid, format('Pedido para ser %s por %s recusado por %s: %s',
      case when p.sub then 'sub-responsável' else 'responsável' end, p.cidade, quem, btrim(p_nota)), '#avisos/para-mim');
  elsif public.responsavel_cidade_email(p.cidade) is null then
    -- a cidade está sem responsável (inclusive um pedido de sub cuja cidade ficou livre): a pessoa vira a responsável
    update public.cidades set responsavel_email = p.email where nome = p.cidade;
    delete from public.cidades_sub where cidade = p.cidade and email = p.email;
    perform public.reatribuir_tarefas(array[p.cidade]);
    -- os outros pedidos desta cidade continuam esperando: aprovados depois, viram sub-responsáveis
    update public.pedidos_cidade set sub = true where cidade = p.cidade and status = 'pendente' and id <> p.id;
    perform public.notificar(uid, format('Pedido aprovado por %s: agora você é responsável por %s e recebe os avisos dela.', quem, p.cidade), '#avisos/para-mim');
  elsif public.responsavel_cidade_email(p.cidade) = p.email then
    null;  -- já é a responsável
  else
    insert into public.cidades_sub (cidade, email, nome, por_nome)
    values (p.cidade, p.email, (select nome from public.membros where email = p.email), quem)
    on conflict (cidade, email) do nothing;
    perform public.notificar(uid, format('Pedido aprovado por %s: agora você é sub-responsável por %s e recebe os avisos dela. As tratativas continuam com o responsável.', quem, p.cidade), '#avisos/para-mim');
  end if;
end $$;

-- a própria pessoa deixa de ser sub-responsável, ou um moderador tira
create or replace function public.sair_sub_cidade(p_cidade text, p_email text default null)
returns void language plpgsql security definer set search_path = public as $$
declare alvo text := coalesce(p_email, public.meu_email());
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  if alvo <> public.meu_email() and not public.sou_moderador() then
    raise exception 'Só moderadores tiram outra pessoa da cidade.' using errcode = '42501';
  end if;
  delete from public.cidades_sub where cidade = p_cidade and email = alvo;
  if not found then raise exception 'Esta pessoa não é sub-responsável desta cidade.'; end if;
  if alvo <> public.meu_email() then
    perform public.notificar((select user_id from public.membros where email = alvo),
      format('%s tirou você da sub-responsabilidade de %s.', (select nome from public.membros where email = public.meu_email()), p_cidade), '#avisos/para-mim');
  end if;
end $$;

-- quem sai da equipe deixa de ser sub-responsável
create or replace function public.membro_removido_limpa_subs()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.cidades_sub where email = old.email;
  return null;
end $$;
drop trigger if exists zz_membro_removido_limpa_subs on public.membros;
create trigger zz_membro_removido_limpa_subs after delete on public.membros
  for each row execute function public.membro_removido_limpa_subs();

-- avisos: o sub-responsável recebe os da cidade (motivo 'sub'). Corpo inteiro (009x5 + a linha do sub).
create or replace function public.avisar_registro(
  p_categoria text, p_texto text, p_link text, p_cidade text, p_id_app text, p_bq boolean, p_leve boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  resp  text;
  v_id  text := lower(p_id_app);
  cat   text := case when p_leve then 'leves' else p_categoria end;
  chv   text := 'leves:' || coalesce(p_cidade, '-') || ':' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD');
  r     record;
  n     integer;
begin
  if auth.uid() is null or nullif(btrim(coalesce(p_texto, '')), '') is null then return; end if;
  resp := case when p_cidade is not null then public.responsavel_cidade_email(p_cidade) end;
  for r in
    select x.user_id, x.motivo from (
      select m.user_id,
             case when v_id is not null and exists (select 1 from public.seguindo s where s.para = m.user_id and s.tipo = 'entregador' and s.alvo = v_id) then 'de_olho'
                  when resp is not null and m.email = resp then 'cidade'
                  -- 009z38: sub-responsável da cidade
                  when p_cidade is not null and exists (select 1 from public.cidades_sub cs where cs.cidade = p_cidade and cs.email = m.email) then 'sub'
                  when p_cidade is not null and exists (select 1 from public.seguindo s where s.para = m.user_id and s.tipo = 'cidade' and s.alvo = p_cidade) then 'seguindo'
                  when (m.papel = 'moderador' or m.papel_bloqueios = 'moderador')
                       and (resp is null or exists (select 1 from public.preferencias_aviso p where p.para = m.user_id and p.receber_tudo)) then 'moderador' end motivo
        from public.membros m
       where m.user_id is not null and m.user_id <> auth.uid()
         and (not p_bq or m.papel_bloqueios is not null)) x
     where x.motivo is not null
       and (x.motivo = 'de_olho' or not exists (select 1 from public.preferencias_aviso p where p.para = x.user_id and cat = any (p.silenciados)))
       and not exists (select 1 from public.notificacoes k where k.para = x.user_id and k.criada_em = now())
  loop
    if p_leve and r.motivo <> 'de_olho' then
      select coalesce(max(contagem), 0) into n from public.notificacoes where para = r.user_id and chave = chv;
      delete from public.notificacoes where para = r.user_id and chave = chv;
      insert into public.notificacoes (para, texto, link, categoria, cidade, motivo, chave, contagem)
      values (r.user_id, left(format('%s %s %s hoje. A última: %s', n + 1,
                case when n + 1 = 1 then 'infração leve nova' else 'infrações leves novas' end,
                coalesce('em ' || p_cidade, 'sem cidade'), p_texto), 500),
              '#bloqueios/historico', 'leves', p_cidade, r.motivo, chv, n + 1);
    else
      insert into public.notificacoes (para, texto, link, categoria, cidade, id_app, motivo)
      values (r.user_id, left(p_texto, 500), p_link, cat, p_cidade, v_id, r.motivo);
    end if;
  end loop;
end $$;

-- pedidos de cidade nas Pendências do moderador: dizem se é sub-responsável
do $$
declare d text := pg_get_functiondef('public.resumo_e_avisos()'::regprocedure);
begin
  if position('''sub'', p.sub' in d) = 0 then
    if position('''id'', p.id, ''cidade'', p.cidade,' in d) = 0 then raise exception 'resumo_e_avisos: trecho dos pedidos de cidade não encontrado'; end if;
    execute replace(d, '''id'', p.id, ''cidade'', p.cidade,', '''id'', p.id, ''cidade'', p.cidade, ''sub'', p.sub,');
  end if;
end $$;

create or replace function public.tarefas_hoje(p_cidade text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.papel := public.exigir_bloq('moderador', 'monitorador');
        minhas jsonb; subs jsonb; todas jsonb; cid text; ref date; lim integer; vmes date;
begin
  -- 009z38: as cidades da pessoa = responsável ou sub-responsável
  select coalesce(jsonb_agg(c.nome order by c.nome), '[]') into minhas
    from public.cidades c where c.ativa is not false and public.cidade_e_minha(c.nome);
  select coalesce(jsonb_agg(s.cidade order by s.cidade), '[]') into subs
    from public.cidades_sub s join public.cidades c on c.nome = s.cidade
   where s.email = public.meu_email() and c.ativa is not false and public.responsavel_cidade_email(c.nome) is distinct from public.meu_email();
  -- 009z38: monitorador e moderador escolhem qualquer cidade (as deles em pílulas, as outras num seletor)
  select coalesce(jsonb_agg(c.nome order by c.nome), '[]') into todas from public.cidades c where c.ativa is not false;
  cid := coalesce(p_cidade, minhas->>0);
  if cid is null then
    select d.cidade into cid from public.pedidos_dia d
     where d.dia > public.hoje_brasilia() - 8 and d.cidade in (select c.nome from public.cidades c where c.ativa is not false)
     group by 1 order by sum(d.pedidos) desc limit 1;
    cid := coalesce(cid, todas->>0);
  end if;
  if cid is null then return jsonb_build_object('cidades', minhas, 'subs', subs, 'todas', todas, 'cidade', null); end if;
  if not exists (select 1 from public.cidades c where c.nome = cid) then raise exception 'Cidade não encontrada.'; end if;
  select analise_atraso_min into lim from public.parametros_pedidos where unico;
  select max(dia) into ref from public.pedidos_dia where cidade = cid and pedidos > 0;
  vmes := date_trunc('month', coalesce(ref, public.hoje_brasilia()))::date;
  return jsonb_build_object(
    'cidades', minhas, 'subs', subs, 'todas', todas, 'cidade', cid, 'ate', ref,
    'feitos', coalesce((select jsonb_agg(jsonb_build_object('grupo', f.grupo, 'chave', f.chave, 'por', f.por_nome, 'resultado', f.resultado))
                         from public.feitos_hoje f where f.dia = public.hoje_brasilia() and f.cidade = cid), '[]'),
    'restricoes', coalesce((with g as (
          select lower(b.id_app) k, min(b.id_app) id, max(b.nome_entregador) nome, count(*) n, max(b.inicio) ultima,
                 bool_or(public.situacao_bloqueio(b) = 'bloqueado') agora, max(b.fim) filter (where public.situacao_bloqueio(b) = 'bloqueado') fim
            from public.bloqueios b
           where b.cidade = cid and not coalesce(b.leve, false) and b.inicio >= now() - interval '30 days' and b.id_app is not null
           group by 1 order by count(*) desc, max(b.inicio) desc limit 3)
        select jsonb_agg(jsonb_build_object('id_app', g.id, 'nome', g.nome, 'n', g.n, 'ultima', g.ultima, 'agora', g.agora, 'fim', g.fim,
                 'infracoes', (select jsonb_agg(jsonb_build_object('infracao', i.infracao, 'n', i.n) order by i.n desc, i.infracao)
                                 from (select b2.infracao, count(*) n from public.bloqueios b2
                                        where lower(b2.id_app) = g.k and b2.cidade = cid and not coalesce(b2.leve, false)
                                          and b2.inicio >= now() - interval '30 days' group by 1) i)) order by g.n desc, g.ultima desc)
          from g), '[]'),
    'parados', case when ref is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('loja', l.loja, 'cidade', cid,
                 'dias', ref - l.ultimo, 'ultimo', l.ultimo, 'n28', l.n28, 'media_dia', round(l.n28::numeric / 28, 1)) order by ref - l.ultimo, l.n28 desc, l.loja)
          from (select loja, max(dia) ultimo, sum(pedidos) filter (where dia > ref - 35) n28 from public.pedidos_resumo
                 where cidade = cid and loja <> 'Sem loja' and dia between ref - 41 and ref and atraso_min = lim group by 1) l
         where ref - l.ultimo >= 3 and l.n28 >= 3), '[]') end,
    'indicadores', case when ref is null then null else (with
        w as (select sum(pedidos) filter (where dia > ref - 7) p1, sum(atraso) filter (where dia > ref - 7) a1,
                     sum(pedidos) filter (where dia <= ref - 7) p0, sum(atraso) filter (where dia <= ref - 7) a0,
                     sum(soma_associar) filter (where dia > ref - 7) / nullif(sum(n_associar) filter (where dia > ref - 7), 0) as1,
                     sum(soma_associar) filter (where dia <= ref - 7) / nullif(sum(n_associar) filter (where dia <= ref - 7), 0) as0,
                     sum(at_entregador) filter (where dia > ref - 7) ent, sum(at_rota) filter (where dia > ref - 7) rota,
                     sum(at_loja) filter (where dia > ref - 7) loja, sum(at_aceite) filter (where dia > ref - 7) aceite,
                     sum(at_outras) filter (where dia > ref - 7) outras
                from public.pedidos_resumo where cidade = cid and dia between ref - 13 and ref and atraso_min = lim),
        cn as (select sum(cancelados) filter (where dia > ref - 7) c1, sum(pedidos + cancelados) filter (where dia > ref - 7) t1,
                      sum(cancelados) filter (where dia <= ref - 7) c0, sum(pedidos + cancelados) filter (where dia <= ref - 7) t0
                 from public.pedidos_dia where cidade = cid and dia between ref - 13 and ref),
        hr as (select extract(dow from dia)::int dow, hora, sum(pedidos) n, sum(atraso) a from public.pedidos_resumo
                where cidade = cid and dia > ref - 7 and atraso_min = lim group by 1, 2 having sum(pedidos) >= 15
                order by sum(atraso)::numeric / sum(pedidos) desc, sum(pedidos) desc limit 1),
        ba as (select bairro, sum(soma_associar) / nullif(sum(n_associar), 0) assoc, sum(n_associar) n from public.pedidos_resumo_bairro
                where cidade = cid and dia > ref - 7 and atraso_min = lim and bairro is not null group by 1 having sum(n_associar) >= 10
                order by 2 desc limit 1)
      select jsonb_build_object(
        'entregas', w.p1, 'entregas_antes', w.p0,
        'sla', round(100 - w.a1::numeric * 100 / nullif(w.p1, 0), 1), 'sla_antes', round(100 - w.a0::numeric * 100 / nullif(w.p0, 0), 1),
        'canc', round(cn.c1::numeric * 100 / nullif(cn.t1, 0), 1), 'canc_antes', round(cn.c0::numeric * 100 / nullif(cn.t0, 0), 1),
        'assoc', round(w.as1, 1), 'assoc_antes', round(w.as0, 1),
        'meta_tempo', coalesce((select tempo_pct from public.metas_cidade where cidade = cid and mes = vmes), (select tempo_pct from public.metas_mes m where m.mes = vmes)),
        'meta_canc', coalesce((select canc_pct from public.metas_cidade where cidade = cid and mes = vmes), (select canc_pct from public.metas_mes m where m.mes = vmes)),
        'causas', (select jsonb_agg(jsonb_build_object('causa', k, 'n', v, 'pontos', round(v::numeric * 100 / nullif(w.p1, 0), 2)) order by v desc)
                     from (values ('rota', w.rota), ('entregador', w.ent), ('loja', w.loja), ('aceite', w.aceite), ('outras', w.outras)) c(k, v) where v > 0),
        'pior_hora', (select jsonb_build_object('dow', dow, 'hora', hora, 'pedidos', n, 'pct', round(a::numeric * 100 / n, 1)) from hr),
        'pior_bairro', (select jsonb_build_object('bairro', bairro, 'assoc', round(assoc, 1)) from ba))
      from w, cn) end);
end $$;

-- "Vi" ou "Resolvido". Só o resolvido vira tarefa concluída (conta nos números e aparece nas notícias).
drop function if exists public.marcar_feito_hoje(text, text, text, text);
create or replace function public.marcar_feito_hoje(p_cidade text, p_grupo text, p_chave text, p_titulo text, p_resultado text default 'resolvido')
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.papel := public.exigir_bloq('moderador', 'monitorador');
        quem text := public.nome_de(auth.uid()); f public.feitos_hoje; aid uuid; t text;
        res text := coalesce(nullif(btrim(p_resultado), ''), 'resolvido');
begin
  if coalesce(p_cidade, '') = '' or coalesce(p_grupo, '') = '' or coalesce(p_chave, '') = '' then raise exception 'Faltou dizer o que foi feito.'; end if;
  if res not in ('resolvido', 'vi') then raise exception 'Escolha Vi ou Resolvido.'; end if;
  select * into f from public.feitos_hoje where dia = public.hoje_brasilia() and cidade = p_cidade and grupo = p_grupo and chave = p_chave;
  if f.id is not null then
    raise exception 'Já foi marcado hoje por % (%).', coalesce(f.por_nome, 'outra pessoa'), case when f.resultado = 'vi' then 'visto' else 'resolvido' end;
  end if;
  t := left(coalesce(nullif(btrim(p_titulo), ''), p_chave), 200);
  if res = 'resolvido' then
    insert into public.atividades (titulo, criada_por, criada_por_nome, status, aceita_por, aceita_por_nome, aceita_em,
                                   concluida_por, concluida_por_nome, concluida_em, tipo, campos, cidade, modo)
    values (t, auth.uid(), quem, 'concluida', auth.uid(), quem, now(), auth.uid(), quem, now(), 'livre', '{}', p_cidade, 'registro')
    returning id into aid;
  end if;
  insert into public.feitos_hoje (dia, cidade, grupo, chave, titulo, por, por_nome, atividade_id, resultado)
  values (public.hoje_brasilia(), p_cidade, p_grupo, p_chave, t, auth.uid(), quem, aid, res)
  returning * into f;
  return jsonb_build_object('id', f.id, 'atividade_id', aid, 'resultado', res);
end $$;

grant execute on function public.tarefas_hoje(text) to authenticated;
grant execute on function public.marcar_feito_hoje(text, text, text, text, text) to authenticated;
grant execute on function public.sair_sub_cidade(text, text) to authenticated;
grant execute on function public.cidades_sem_responsavel() to authenticated;
grant execute on function public.pedir_cidade(text) to authenticated;
grant execute on function public.decidir_pedido_cidade(bigint, boolean, text) to authenticated;
revoke all on function public.cidade_e_minha(text, text) from public, anon, authenticated;
revoke all on function public.membro_removido_limpa_subs() from public, anon, authenticated;
revoke all on function public.avisar_registro(text, text, text, text, text, boolean, boolean) from public, anon, authenticated;

notify pgrst, 'reload schema';
