-- ver_cadastro(uuid): versão atual (todas as migrações até a v0.1.0b rodadas), tirada do banco com pg_get_functiondef.
-- Esta função foi mudada por "remendo" (troca de texto via pg_get_functiondef) em alguma migração, então o corpo
-- inteiro não existia escrito em nenhum arquivo. A partir daqui, mudar esta função = criar uma migração nova com
-- o corpo inteiro (create or replace) e atualizar este arquivo. O teste test:casa confere que o arquivo e o banco
-- são iguais. Rodar este arquivo sozinho no SQL Editor recria a função como está hoje.
CREATE OR REPLACE FUNCTION public.ver_cadastro(p_cadastro uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c public.cadastros;
begin
  perform public.exigir_papel('moderador', 'monitorador', 'suporte');
  select * into c from public.cadastros where id = p_cadastro;
  if c.id is null then raise exception 'Cadastro não encontrado.'; end if;
  return jsonb_build_object('id', c.id, 'id_app', c.id_app, 'voltas', c.voltas, 'reprovacoes_lista', public.reprovacoes_do_cadastro(c.id), 'voltou_em', c.voltou_em, 'voltou_texto', c.voltou_texto, 'reenviado_em', c.reenviado_em, 'cpf', c.cpf, 'nome', c.nome, 'cidade', c.cidade,
    'observacao', c.observacao, 'status', c.status, 'situacao', public.status_texto(c.status),
    'enviado_por_nome', public.nome_de(c.enviado_por), 'enviado_em', c.enviado_em,
    'revisar', public.motivo_revisar_cadastro(c), 'revisado', c.revisado,
    'casos', public.casos_abertos_de(c.id_app, c.cpf),
    'tarefa_aberta', exists (select 1 from public.atividades a where a.cadastro_id = c.id and a.status <> 'concluida'),
    'edicoes', coalesce((select jsonb_agg(jsonb_build_object('tipo', e.tipo, 'em', e.em, 'por_nome', public.nome_de(e.por), 'detalhe', e.detalhe) order by e.id desc)
                           from public.eventos e where e.cadastro_id = c.id and e.tipo in ('editado', 'revisado')), '[]'));
end $function$;
