-- =====================================================================
-- Comunique 0.3.0 "Atendimento que acompanha" (12/12/2026, pedido do usuário)
-- Rodar no SQL Editor do Supabase depois da v0.2.0. Pode rodar de novo.
--  1. Nova tentativa: cadastro reprovado há 7 dias (desde a reprovação) ganha a marca
--     nova_tentativa_em e o responsável pela cidade (sem responsável: moderadores) recebe
--     um aviso uma vez. A situação continua "aguardando_contato" no banco; a tela mostra
--     "Nova tentativa". Reenviar, aprovar ou encerrar tira a marca.
--  2. Aviso geral: de 15 minutos a 24 horas (antes, até 12 h).
--  3. quem_e: tem_entrega (o ID aparece nos pedidos do Tableau ou já teve restrição) e,
--     no cadastro, status_desde e nova_tentativa_em.
--  4. Primeiro pedido do parceiro: parceiros.primeiro_pedido_em; quando um parceiro ativado
--     aparece pela primeira vez nos pedidos do Tableau, vira notícia em parceiros_semana()
--     e quem ativou e o responsável pela cidade recebem um aviso. Quem já tinha pedido antes
--     desta versão fica marcado sem notícia.
-- =====================================================================

-- ---------- 1. Nova tentativa ----------
alter table public.cadastros add column if not exists nova_tentativa_em timestamptz;

-- qualquer troca de situação tira a marca (reenviou, aprovou, encerrou, reprovou de novo)
create or replace function public.cadastro_limpa_nova_tentativa() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status is distinct from old.status then new.nova_tentativa_em := null; end if;
  return new;
end $$;
drop trigger if exists aah_cadastro_nova_tentativa on public.cadastros;
create trigger aah_cadastro_nova_tentativa before update on public.cadastros
  for each row execute function public.cadastro_limpa_nova_tentativa();

-- rotina de 5 min do site (qualquer papel da ativação): marca e avisa uma vez cada cadastro
create or replace function public.verificar_novas_tentativas() returns integer
language plpgsql security definer set search_path = public as $$
declare c record; n integer := 0; resp text; txt text;
begin
  if public.meu_papel() is null then return 0; end if;
  for c in select * from public.cadastros x
            where x.status = 'aguardando_contato' and x.nova_tentativa_em is null
              and x.status_desde <= now() - interval '7 days'
            order by x.status_desde limit 200 for update skip locked loop
    update public.cadastros set nova_tentativa_em = now() where id = c.id;
    resp := public.responsavel_cidade_email(c.cidade);
    txt := format('Cadastro de %s%s completou 7 dias em nova tentativa. Veja se o entregador reenviou os dados para aprovar, ou encerre a tentativa.',
                  coalesce(nullif(btrim(c.nome), ''), 'ID ' || coalesce(c.id_app, '?')), case when c.cidade is not null then ' (' || c.cidade || ')' else '' end);
    insert into public.notificacoes (para, texto, link)
    select m.user_id, txt, '#cadastro/' || c.id from public.membros m
     where m.user_id is not null
       and (case when resp is not null and exists (select 1 from public.membros r where r.email = resp and r.user_id is not null)
                 then m.email = resp else m.papel = 'moderador' end);
    n := n + 1;
  end loop;
  return n;
end $$;

-- os que já passaram de 7 dias antes desta versão ficam marcados sem aviso (evita uma enxurrada no primeiro dia)
update public.cadastros set nova_tentativa_em = now()
 where status = 'aguardando_contato' and nova_tentativa_em is null and status_desde <= now() - interval '7 days';

-- ---------- 2. Aviso geral até 24 h ----------
create or replace function public.criar_aviso_geral(p_texto text, p_horas numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.avisos_rapidos; quem text := public.nome_de(auth.uid());
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  if nullif(btrim(coalesce(p_texto, '')), '') is null then raise exception 'Escreva o aviso.'; end if;
  if p_horas is null or p_horas < 0.25 or p_horas > 24 then raise exception 'O aviso fica na tela de 15 minutos a 24 horas.'; end if;
  insert into public.avisos_rapidos (tipo, titulo, texto, expira_em, criado_por, criado_por_nome)
  values ('aviso', 'Aviso geral', btrim(p_texto), now() + p_horas * interval '1 hour', auth.uid(), quem)
  returning * into a;
  perform public.avisar_equipe(format('Aviso geral de %s: %s', quem, a.texto), '#inicio', 'aviso_geral');
  return to_jsonb(a);
end $$;

-- ---------- 3. quem_e com tem_entrega ----------
create index if not exists pedidos_resumo_entregador_id_idx on public.pedidos_resumo_entregador (lower(entregador_id));

create or replace function public.quem_e(p_id_app text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d record; v text := lower(regexp_replace(coalesce(p_id_app, ''), '\s', '', 'g')); ficha boolean; reg boolean; entrega boolean; c public.cadastros;
begin
  if public.meu_papel() is null and public.meu_papel_bloq() is null then raise exception 'Sem permissão.'; end if;
  if length(v) < 4 then return null; end if;
  select * into d from public.dados_conhecidos(v);
  ficha := exists (select 1 from public.entregadores e where e.id_app = v);
  reg := exists (select 1 from public.bloqueios b where lower(b.id_app) = v and not b.dados_pendentes)
      or exists (select 1 from public.cadastros x where lower(x.id_app) = v and public.nome_valido(x.nome));
  -- 0.3.0: já entregou = aparece nos pedidos do Tableau (resumo por entregador) ou já teve restrição
  entrega := exists (select 1 from public.pedidos_resumo_entregador r where lower(r.entregador_id) = v)
          or exists (select 1 from public.bloqueios b where lower(b.id_app) = v);
  select * into c from public.cadastros x where lower(x.id_app) = v limit 1;
  return jsonb_build_object('id_app', v, 'nome', d.nome, 'cidade', d.cidade, 'tem_ficha', ficha, 'tem_entrega', entrega,
    'fonte', case when ficha then 'ficha' when reg then 'registro' when d.nome is not null or d.cidade is not null then 'tableau' end,
    'cadastro', case when c.id is not null then jsonb_build_object('id', c.id, 'status', c.status, 'situacao', public.status_texto(c.status),
      'nome', c.nome, 'cidade', c.cidade, 'enviado_em', c.enviado_em, 'enviado_por_nome', public.nome_de(c.enviado_por),
      'motivo', c.motivo, 'detalhe', c.detalhe, 'voltas', c.voltas, 'voltou_em', c.voltou_em,
      'status_desde', c.status_desde, 'nova_tentativa_em', c.nova_tentativa_em,
      'reprovacoes_lista', public.reprovacoes_do_cadastro(c.id)) end);
end $$;

-- ---------- 4. Primeiro pedido do parceiro ----------
alter table public.parceiros add column if not exists primeiro_pedido_em date;        -- dia do 1º pedido nos dados do Tableau
alter table public.parceiros add column if not exists primeiro_pedido_visto_em timestamptz;  -- quando o Comunique percebeu
alter table public.parceiros add column if not exists primeiro_pedido_noticia boolean not null default false;

create table if not exists public.controle_rotinas (
  nome  text primary key,
  valor text,
  em    timestamptz not null default now()
);
alter table public.controle_rotinas enable row level security;   -- sem políticas: só pelas funções

-- p_avisar = falso só na primeira passada (dentro desta migração)
create or replace function public.marcar_primeiros_pedidos(p_avisar boolean) returns integer
language plpgsql security definer set search_path = public as $$
declare p record; n integer := 0; resp text; txt text; novo boolean;
begin
  for p in
    with pend as (select x.id, x.estabelecimento, x.cidade, x.criado_por, x.criado_em from public.parceiros x where x.primeiro_pedido_em is null),
         lojas as (select r.cidade, r.loja, min(r.dia) as dia from public.pedidos_resumo r
                    where r.cidade in (select distinct cidade from pend) and r.pedidos > 0 group by r.cidade, r.loja)
    select pd.id, pd.estabelecimento, pd.cidade, pd.criado_por, pd.criado_em, min(l.dia) as dia
      from pend pd join lojas l on l.cidade = pd.cidade and public.nome_bairro_norm(l.loja) = public.nome_bairro_norm(pd.estabelecimento)
     group by pd.id, pd.estabelecimento, pd.cidade, pd.criado_por, pd.criado_em
  loop
    -- é novidade quando o 1º pedido veio no dia da ativação ou depois (pedido antes = já era cliente)
    novo := p.dia >= (p.criado_em at time zone 'America/Sao_Paulo')::date;
    update public.parceiros set primeiro_pedido_em = p.dia, primeiro_pedido_visto_em = now(),
           primeiro_pedido_noticia = novo and (p_avisar or p.dia >= public.hoje_brasilia() - 7)
     where id = p.id;
    if novo and p_avisar then
      resp := public.responsavel_cidade_email(p.cidade);
      txt := format('%s recebeu o primeiro pedido (%s). Que tal uma mensagem de boas-vindas?', p.estabelecimento, p.cidade);
      insert into public.notificacoes (para, texto, link)
      select distinct m.user_id, txt, '#parceiros/lista' from public.membros m
       where m.user_id is not null and (m.user_id = p.criado_por or (resp is not null and m.email = resp));
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- rotina de 5 min do site: só trabalha quando chegou envio novo do Tableau ou parceiro novo
create or replace function public.verificar_primeiros_pedidos() returns integer
language plpgsql security definer set search_path = public as $$
declare chave text; antes text;
begin
  if public.meu_papel() is null then return 0; end if;
  chave := concat_ws(':', (select max(dia) from public.pedidos_dia), (select count(*) from public.pedidos_dia),
                          (select count(*) from public.parceiros), (select count(*) from public.parceiros where primeiro_pedido_em is null));
  select valor into antes from public.controle_rotinas where nome = 'primeiros_pedidos';
  if antes is not distinct from chave then return 0; end if;
  insert into public.controle_rotinas (nome, valor, em) values ('primeiros_pedidos', chave, now())
  on conflict (nome) do update set valor = excluded.valor, em = excluded.em;
  return public.marcar_primeiros_pedidos(true);
end $$;

-- primeira passada sem avisos no sino (notícia só para o que chegou nos últimos 7 dias)
select public.marcar_primeiros_pedidos(false);

-- notícias sobre parceiros: a semana, os 10 últimos ativados e os primeiros pedidos dos últimos 14 dias
create or replace function public.parceiros_semana()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ini date := public.inicio_semana((now() at time zone 'America/Sao_Paulo')::date);
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  return jsonb_build_object(
    'esta_semana', (select count(*) from public.parceiros p where (p.criado_em at time zone 'America/Sao_Paulo')::date >= ini),
    'semana_passada', (select count(*) from public.parceiros p where (p.criado_em at time zone 'America/Sao_Paulo')::date >= ini - 7
                                                              and (p.criado_em at time zone 'America/Sao_Paulo')::date < ini),
    'ultimos', coalesce((select jsonb_agg(x order by x->>'quando' desc) from (
        select jsonb_build_object('id', p.id, 'estabelecimento', p.estabelecimento, 'cidade', p.cidade,
                 'quem', p.criado_por_nome, 'quando', p.criado_em, 'eu', p.criado_por = auth.uid()) x
          from public.parceiros p order by p.criado_em desc limit 10) s), '[]'),
    'primeiros', coalesce((select jsonb_agg(x order by x->>'dia' desc) from (
        select jsonb_build_object('id', p.id, 'estabelecimento', p.estabelecimento, 'cidade', p.cidade, 'dia', p.primeiro_pedido_em,
                 'quando', p.primeiro_pedido_visto_em, 'quem', p.criado_por_nome, 'eu', p.criado_por = auth.uid()) x
          from public.parceiros p
         where p.primeiro_pedido_noticia and p.primeiro_pedido_em >= public.hoje_brasilia() - 14
         order by p.primeiro_pedido_em desc limit 10) s), '[]'));
end $$;

-- ---------- acesso ----------
revoke all on function public.cadastro_limpa_nova_tentativa() from public, anon, authenticated;
revoke all on function public.marcar_primeiros_pedidos(boolean) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['public.verificar_novas_tentativas()', 'public.verificar_primeiros_pedidos()', 'public.criar_aviso_geral(text, numeric)',
                           'public.quem_e(text)', 'public.parceiros_semana()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
