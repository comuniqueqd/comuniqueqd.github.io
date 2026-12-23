-- 0.12.2 "Busca com aprovação" (22/12/2026, pedido e prévia aprovados pelo usuário).
-- busca_rapida (corpo inteiro; antes na 008) ganha "pessoas": um item por entregador, com a situação do cadastro na
-- ativação, se está com restrição agora, se a parceria foi encerrada e se é dedicado. As listas antigas
-- (entregadores, cadastros, casos, comentarios, avisos) continuam iguais: a extensão usa. Só leitura; pode rodar de novo.
-- Rodar a 007 ou a 008 de novo exige rodar esta depois.

create or replace function public.busca_rapida(p_q text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  q   text := btrim(coalesce(p_q, ''));
  k   text := lower(regexp_replace(coalesce(p_q, ''), '[^A-Za-z0-9]', '', 'g'));
  dig text := regexp_replace(q, '\D', '', 'g');
  bq  boolean := public.meu_papel_bloq() is not null;
  pes jsonb;
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  if length(q) < 3 then return jsonb_build_object('entregadores', '[]'::jsonb, 'cadastros', '[]'::jsonb, 'pessoas', '[]'::jsonb); end if;

  with fichas as (
    select e.id_app id from public.entregadores e
     where bq and ((k <> '' and e.id_app like k || '%') or e.nome ilike '%' || q || '%')
     order by (e.id_app = k) desc, e.nome limit 6),
  cads as (
    select c.id cad, lower(c.id_app) id from public.cadastros c
     where (k <> '' and lower(c.id_app) like k || '%') or c.nome ilike '%' || q || '%'
     order by (lower(c.id_app) = k) desc nulls last, c.enviado_em desc limit 6),
  achados as (
    select id, null::uuid cad from fichas
    union select id, null::uuid from cads where id is not null
    union select null, cad from cads where id is null),            -- cadastro antigo, sem ID
  todos as (
    select * from achados
    union all select k, null::uuid                                 -- ID que ninguém cadastrou ainda
     where not exists (select 1 from achados) and k = lower(q) and length(k) >= 4 and k ~ '\d'),
  linhas as (
    select t.id, c.id cad, c.status, c.motivo, c.detalhe, c.status_desde, c.enviado_em, c.enviado_por, c.cidade cad_cidade, c.nome cad_nome,
           e.id_app is not null ficha, coalesce(e.nome, c.nome, d.nome) nome, coalesce(e.cidade, c.cidade, d.cidade) cidade,
           t.id is not null and (exists (select 1 from public.pedidos_resumo_entregador r where lower(r.entregador_id) = t.id)
                              or exists (select 1 from public.bloqueios b where lower(b.id_app) = t.id)) entregou,
           bq and exists (select 1 from public.bloqueios b where lower(b.id_app) = t.id and public.situacao_bloqueio(b) = 'bloqueado') restrito,
           bq and exists (select 1 from public.bloqueios b where lower(b.id_app) = t.id and public.situacao_bloqueio(b) = 'encerramento') encerrada,
           bq and exists (select 1 from public.entregadores_dedicados x where x.id_app = t.id
                            and (x.encerrado_em is null or public.hoje_brasilia() < x.encerrado_ate)) dedicado
      from todos t
      left join public.cadastros c on c.id = t.cad or lower(c.id_app) = t.id
      left join public.entregadores e on e.id_app = t.id
      left join lateral public.dados_conhecidos(t.id) d on t.id is not null)
  select coalesce(jsonb_agg(jsonb_build_object('id_app', l.id, 'nome', l.nome, 'cidade', l.cidade, 'tem_ficha', l.ficha, 'entregou', l.entregou,
           'restrito', l.restrito, 'encerrada', l.encerrada, 'dedicado', l.dedicado,
           'cadastro', case when l.cad is not null then jsonb_build_object('id', l.cad, 'id_app', l.id, 'nome', l.cad_nome, 'cidade', l.cad_cidade,
             'status', l.status, 'motivo', l.motivo, 'detalhe', l.detalhe, 'status_desde', l.status_desde, 'enviado_em', l.enviado_em,
             'enviado_por', l.enviado_por, 'enviado_por_nome', public.nome_de(l.enviado_por)) end)), '[]')
    into pes
    from (select * from linhas order by coalesce(id = k, false) desc, nome nulls last, enviado_em desc nulls last limit 6) l;

  return jsonb_build_object(
    'pessoas', pes,
    'entregadores', case when not bq then '[]'::jsonb else coalesce((select jsonb_agg(x) from (
        select e.id_app, e.nome, e.cidade,
               (select count(*) from public.bloqueios b where lower(b.id_app) = e.id_app and not b.leve) bloqueios
          from public.entregadores e
         where e.id_app like k || '%' or e.nome ilike '%' || q || '%'
         order by (e.id_app = lower(q)) desc, e.nome limit 6) x), '[]') end,
    'cadastros', coalesce((select jsonb_agg(x) from (
        select c.id, c.id_app, c.cpf, c.nome, c.cidade, public.status_texto(c.status) situacao, c.status
          from public.cadastros c
         where lower(c.id_app) like k || '%'
            or (length(dig) >= 5 and c.cpf like dig || '%') or c.nome ilike '%' || q || '%'
         order by c.enviado_em desc limit 5) x), '[]'),
    'casos', coalesce((select jsonb_agg(x) from (
        select z.id, z.nivel, z.status, z.detalhe, z.criado_em from public.casos z
         where z.detalhe ilike '%' || q || '%' or z.nome ilike '%' || q || '%' or lower(z.id_app) like lower(q) || '%'
            or (length(dig) >= 5 and z.cpf like dig || '%')
         order by (z.status = 'aberto') desc, z.criado_em desc limit 5) x), '[]'),
    'comentarios', case when not bq then '[]'::jsonb else coalesce((select jsonb_agg(x) from (
        select z.id_app, z.texto, z.por_nome, z.em, (select e.nome from public.entregadores e where e.id_app = z.id_app) nome
          from public.comentarios_entregador z
         where z.tipo = 'comentario' and z.texto ilike '%' || q || '%'
         order by z.em desc limit 5) x), '[]') end,
    'avisos', coalesce((select jsonb_agg(x) from (
        select n.texto, n.link, n.criada_em from public.notificacoes n
         where n.para = auth.uid() and n.texto ilike '%' || q || '%'
         order by n.id desc limit 5) x), '[]'));
end $$;

revoke all on function public.busca_rapida(text) from public, anon;
grant execute on function public.busca_rapida(text) to authenticated;
