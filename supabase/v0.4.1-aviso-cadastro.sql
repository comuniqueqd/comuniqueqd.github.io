-- 0.4.1 (pedido do usuário em 12/12/2026): o aviso de cadastro novo ao responsável da cidade dizia
-- "Cadastro novo em TOBIAS BARRETO - SE: sem nome, enviado por Fulana." (o cadastro não tem nome desde a 0.1.0).
-- Agora: "Cadastro novo em Tobias Barreto, agora são 3 aguardando análise. Enviado por Fulana."
-- Pode rodar de novo. Só troca a função do gatilho; os avisos já gravados ficam como estão.

-- "TOBIAS BARRETO - SE" → "Tobias Barreto"; "VITÓRIA DE SANTO ANTÃO - PE" → "Vitória de Santo Antão" (interna)
create or replace function public.cidade_curta(p_cidade text)
returns text language plpgsql immutable set search_path = public as $$
declare r text := initcap(lower(trim(split_part(coalesce(p_cidade, ''), ' - ', 1)))); w text;
begin
  foreach w in array array['De', 'Da', 'Do', 'Das', 'Dos', 'E'] loop
    r := regexp_replace(r, '(\s)' || w || '(\s)', '\1' || lower(w) || '\2', 'g');
  end loop;
  return r;
end $$;

create or replace function public.avisar_cadastro_novo()
returns trigger language plpgsql security definer set search_path = public as $$
declare u uuid; n int;
begin
  select m.user_id into u from public.membros m where m.email = public.responsavel_cidade_email(new.cidade);
  if u is null then return new; end if;
  select count(*) into n from public.cadastros c where c.cidade = new.cidade and c.status = 'aguardando_analise';
  perform public.notificar(u, format('Cadastro novo em %s, agora %s aguardando análise. Enviado por %s.',
            public.cidade_curta(new.cidade), case when n = 1 then 'é 1' else 'são ' || n end,
            coalesce(public.nome_de(new.enviado_por), '—')),
          '#ativacao/pendentes');
  return new;
end $$;

revoke all on function public.cidade_curta(text) from public, anon, authenticated;
revoke all on function public.avisar_cadastro_novo() from public, anon, authenticated;
