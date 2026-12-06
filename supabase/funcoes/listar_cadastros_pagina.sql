-- listar_cadastros_pagina(integer,integer,text,text,text,boolean): versão atual (todas as migrações até a v0.1.0b rodadas), tirada do banco com pg_get_functiondef.
-- Esta função foi mudada por "remendo" (troca de texto via pg_get_functiondef) em alguma migração, então o corpo
-- inteiro não existia escrito em nenhum arquivo. A partir daqui, mudar esta função = criar uma migração nova com
-- o corpo inteiro (create or replace) e atualizar este arquivo. O teste test:casa confere que o arquivo e o banco
-- são iguais. Rodar este arquivo sozinho no SQL Editor recria a função como está hoje.
CREATE OR REPLACE FUNCTION public.listar_cadastros_pagina(p_pagina integer DEFAULT 1, p_por integer DEFAULT 100, p_busca text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_cidade text DEFAULT NULL::text, p_meus boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  por integer := least(greatest(coalesce(p_por, 100), 1), 5000);
  pag integer := greatest(coalesce(p_pagina, 1), 1);
  q   text := public.norm_nome(p_busca);
  res jsonb;
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  with base as (
    select c.* from public.cadastros c
     where not coalesce(p_meus, false) or c.enviado_por = auth.uid()),
  filtrada as (
    select b.* from base b
     where (p_cidade is null or b.cidade = p_cidade)
       and (p_status is null or (p_status = 'revisar' and public.motivo_revisar_cadastro(b) is not null)
            or b.status::text = p_status)
       and (q is null or public.norm_nome(concat_ws(' ', b.id_app, b.nome, b.cidade, public.nome_de(b.enviado_por), b.observacao)) like '%' || q || '%')),
  pagina as (
    select f.* from filtrada f order by f.enviado_em desc, f.id offset (pag - 1) * por limit por)
  select jsonb_build_object(
    'itens', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'id_app', c.id_app, 'voltas', c.voltas, 'reprovacoes_lista', public.reprovacoes_do_cadastro(c.id), 'voltou_em', c.voltou_em, 'voltou_texto', c.voltou_texto, 'reenviado_em', c.reenviado_em, 'nome', c.nome, 'cidade', c.cidade, 'observacao', c.observacao,
        'status', c.status, 'enviado_por', c.enviado_por, 'enviado_por_nome', public.nome_de(c.enviado_por),
        'enviado_em', c.enviado_em, 'status_desde', c.status_desde,
        'motivo', c.motivo, 'detalhe', c.detalhe,
        'decidido_por_nome', case when c.decidido_por is not null then public.nome_de(c.decidido_por) end,
        'decidido_em', c.decidido_em,
        'revisar', public.motivo_revisar_cadastro(c), 'revisado', c.revisado,
        'reprovacoes', (select count(*) from public.eventos e where e.cadastro_id = c.id and e.tipo = 'reprovado'),
        'pode_desfazer', (select e.tipo in ('aprovado', 'reprovado', 'encerrado') from public.eventos e
                           where e.cadastro_id = c.id and e.tipo not in ('editado', 'revisado') order by e.id desc limit 1))
        order by c.enviado_em desc, c.id) from pagina c), '[]'),
    'total', (select count(*) from filtrada),
    'pagina', pag, 'por', por,
    'contagens', (select jsonb_build_object(
        'cadastros', count(*),
        'aguardando_analise', count(*) filter (where status = 'aguardando_analise'),
        'aguardando_contato', count(*) filter (where status = 'aguardando_contato'),
        'aprovado', count(*) filter (where status = 'aprovado'),
        'encerrado', count(*) filter (where status = 'encerrado')) from base),
    'cidades', coalesce((select jsonb_agg(distinct b.cidade order by b.cidade) from base b where b.cidade is not null), '[]'))
  into res;
  return res;
end $function$;
