-- 0.7.1: apagar o planejamento de um dia (pedido do usuário, 14/12/2026). Pode rodar de novo.
-- Sai do dia: os avisos por horário (os repetidos ficam pulados só neste dia, para a repetição não trazer de volta),
-- os entregadores combinados, as citações do dia e o próprio planejamento (observação, missão, salvo por).
-- A missão da equipe (atividade) e as citações da semana continuam.

-- a repetição só cria o planejamento do dia quando acrescenta um aviso (antes criava sempre, e um dia apagado voltava vazio)
create or replace function public.estender_repeticoes()
returns void language plpgsql security definer set search_path = public as $$
declare r public.planejamento_repeticoes; d date; hoje date := public.hoje_brasilia(); lim date;
begin
  for r in select * from public.planejamento_repeticoes where parada_em is null and coalesce(ate, hoje + 84) >= hoje loop
    lim := least(coalesce(r.ate, hoje + 84), hoje + 84);
    d := greatest(r.desde, hoje);
    d := d + ((r.dow - extract(dow from d)::int + 7) % 7);
    while d <= lim loop
      insert into public.planejamento_faixas (cidade, dia, hora, tipo, repeticao_id, por, por_nome)
      values (r.cidade, d, r.hora, r.tipo, r.id, r.por, r.por_nome) on conflict (cidade, dia, hora, tipo) do nothing;
      if found then
        insert into public.planejamentos_dia (cidade, dia, por, por_nome, migrado) values (r.cidade, d, r.por, r.por_nome, true) on conflict (cidade, dia) do nothing;
        perform public.sincronizar_faixas(r.cidade, d);
      end if;
      d := d + 7;
    end loop;
  end loop;
end $$;

create or replace function public.apagar_planejamento_dia(p_cidade text, p_dia date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid text := upper(btrim(coalesce(p_cidade, ''))); n_av int; n_comb int; n_cit int; n_pl int;
begin
  perform public.exigir_bloq('moderador', 'monitorador');
  if cid = '' or cid = '*' or not (cid in (select cm_.nome from public.cidades cm_)) then
    raise exception 'Escolha uma cidade.';
  end if;
  if p_dia is null or p_dia < public.hoje_brasilia() then raise exception 'O dia já passou: o planejamento fica para consulta.'; end if;
  update public.planejamento_faixas set pulado = true
   where cidade = cid and dia = p_dia and repeticao_id is not null and not pulado;
  get diagnostics n_av = row_count;
  delete from public.planejamento_faixas where cidade = cid and dia = p_dia and repeticao_id is null;
  get diagnostics n_comb = row_count; n_av := n_av + n_comb;
  delete from public.planejamento_combinados where cidade = cid and dia = p_dia;
  get diagnostics n_comb = row_count;
  delete from public.planejamento_citados where cidade = cid and dia = p_dia and not da_semana;
  get diagnostics n_cit = row_count;
  delete from public.planejamentos_dia where cidade = cid and dia = p_dia;
  get diagnostics n_pl = row_count;
  if n_pl = 0 and n_av = 0 and n_comb = 0 and n_cit = 0 then raise exception 'Este dia não tem planejamento.'; end if;
  return jsonb_build_object('avisos', n_av, 'combinados', n_comb, 'citacoes', n_cit);
end $$;

grant execute on function public.apagar_planejamento_dia(text, date) to authenticated;
revoke execute on function public.estender_repeticoes() from public, anon, authenticated;
