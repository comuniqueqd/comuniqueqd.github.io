// 009z18 "Monitoramento novo" (desenho "Monitoramento: proposta das 4 abas", aprovado pelo usuário em 28/11/2026).
// Abas: Entregadores (ranking no SLA: quem mais pesa / quem mais ajuda), Parceiros (js/parceiros.js, App.semChamar),
// Pedidos atrasados (oculta: abre pelo entregador; js/pedidos.js) e Enviar dados (moderador). Tudo vem dos resumos que o
// banco monta a cada envio do Tableau (supabase/009z18-monitoramento-novo.sql).
(() => {
  const App = window.App;
  const { $, el, vazio, carregandoEl, rpc, msgErro, toast } = App.u;
  const S = App.S;
  const papel = () => S.me?.papel_bloqueios;
  const mod = () => papel() === "moderador";
  const plural = (n, um, varios) => App.u.plural(n, um, varios);
  // 0.11.3: a cidade escolhida vale para as três abas, até a pessoa trocar. "" = todas as cidades ("*" vira "").
  // 0.11.4: a aba Cidade também soma todas, com "*" (M.todas): só quando a pessoa escolheu "Todas as cidades".
  // Sem escolha nenhuma, ela abre na cidade de mais entregas.
  const M = { cidade: "", todas: false, ultimo: null, ouvintes: [] };
  App.cidadeMon = {
    get: () => M.cidade,
    set: (v) => { const n = !v || v === "*" ? "" : v; if (n === M.cidade && M.todas === !n) return; M.cidade = n; M.todas = !n; M.ouvintes.forEach((f) => f()); },
    daCidade: () => (M.todas ? "*" : M.cidade),
    // desenha as opções de um seletor de cidade das três abas
    opcoes(sel, cidades, todas, valor = M.cidade) {
      const l = valor && valor !== "*" && !cidades.includes(valor) ? [...cidades, valor].sort() : cidades;
      sel.replaceChildren(...(todas ? [el("option", { value: todas === "*" ? "*" : "", text: "Todas as cidades" })] : []), ...l.map((c) => el("option", { value: c, text: c })));
      sel.value = valor;
      (sel.closest("label") || sel).hidden = l.length <= 1;
    },
  };
  const comCidade = (f, ler = App.cidadeMon.get) => Object.defineProperty(f, "cidade", { enumerable: true, get: ler, set: App.cidadeMon.set });
  // 0.11.3: Vi e Resolvido de hoje, os mesmos da tela inicial, nas abas Entregadores e Parceiros
  const F = { lista: null };
  App.feitos = {
    pode: () => ["moderador", "monitorador"].includes(papel()),
    async carregar() { F.lista = await rpc("feitos_de_hoje", {}).catch(() => F.lista); },
    de: (cidade, grupos, chave) => (F.lista || []).find((f) => grupos.includes(f.grupo) && f.chave === String(chave) && (f.cidade === cidade || f.cidade === "*")),
    etiqueta(cidade, grupos, chave) { const f = App.feitos.de(cidade, grupos, chave);
      return f ? el("span", { class: "tag cru", text: `${f.resultado === "vi" ? "Visto" : "Resolvido"} hoje por ${f.eu ? "você" : String(f.por || "alguém").split(" ")[0]}` }) : null; },
    // para o fim do menu Ações; nulo quando já foi marcado hoje ou para quem não marca
    menu: (cidade, grupo, chave, titulo) => (!F.lista || !App.feitos.pode() || App.feitos.de(cidade, [grupo], chave) ? null : async (resultado) => {
      try { await rpc("marcar_feito_hoje", { p_cidade: cidade, p_grupo: grupo, p_chave: String(chave), p_titulo: titulo, p_resultado: resultado });
        toast(resultado === "vi" ? "Marcado como visto. Não conta como tarefa." : "Resolvido. Contou como tarefa concluída por você e aparece nas notícias."); }
      catch (e) { toast(msgErro(e)); }
      await App.feitos.carregar(); App.render(); }),
  };
  const E = { dados: null, filtros: comCidade({ busca: "", dias: 30, min: 30, modo: "pesa" }), limite: 10, aberto: null, detalhe: {} };
  M.ouvintes.push(() => { E.dados = null; E.limite = 10; E.aberto = null; E.detalhe = {}; });
  const n1 = (v, casas = 1) => (v == null ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }));
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

  // 0.10.0 (spec B1/B2): "Ativos" (dias que rodou na semana) e "Pararam" (última entrega, restrição, contato) são listas da cidade
  // 0.11.3: "Novos" = aprovados nos últimos 30 dias (já rodou? primeira entrega, entregas, SLA)
  const LISTA_EXTRA = { ativos: "entregadores_ativos_semana", menos: "entregadores_rodando_menos", pararam: "entregadores_pararam", novos: "entregadores_novos" };
  const extra = () => !!LISTA_EXTRA[E.filtros.modo];
  const planeja = () => ["moderador", "monitorador"].includes(papel());
  async function carregar() {
    const f = E.filtros;
    E.dados = await rpc("monitor_entregadores", { p_dias: f.dias, p_cidade: f.cidade || null, p_busca: f.busca.trim() || null,
      p_min: f.min, p_modo: extra() ? "pesa" : f.modo, p_limite: extra() ? 10 : E.limite });
    E.lista2 = null;
    if (extra() && f.cidade) E.lista2 = await rpc(LISTA_EXTRA[f.modo], { p_cidade: f.cidade });
    // 0.11.3: combinados e dedicados (etiquetas) e, no ranking, o motivo do atraso e os últimos 7 dias contra os 7 anteriores
    const d = E.dados;
    [E.etq, E.comp] = await Promise.all([rpc("entregadores_etiquetas", {}).catch(() => null),
      f.modo === "pesa" && d && !d.vazio ? rpc("entregadores_comparar", { p_de: d.de, p_ate: d.ate, p_cidade: f.cidade || null }).catch(() => null) : null, App.feitos.carregar()]);
    if (!E.rest) E.rest = await rpc("listar_bloqueios", { p_escopo: "ativos" }).catch(() => []);
  }
  // 0.10.0: tarefa de contato com um entregador que parou (a mesma do Calendário)
  App.contatoEntregador = async (id, cidade, motivo) => {
    try { await rpc("criar_tarefa", { p_tipo: "contato_entregador", p_campos: { id_app: id, cidade, motivo: "Outro", detalhe: motivo || "Parou de entregar: chamar de volta." }, p_para: [] });
      toast("Contato criado. Aparece em Tarefas."); if (extra()) recarregar(); }
    catch (e) { toast(msgErro(e)); }
  };
  const restDe = (id) => !!id && (E.rest || []).find((b) => b.situacao === "bloqueado" && String(b.id_app).toLowerCase() === String(id).toLowerCase());
  function acoesEnt(x) {
    return App.menuAcoes ? App.menuAcoes(x.nome || x.id || "entregador", [
      x.id && !restDe(x.id) && ["moderador", "monitorador"].includes(papel()) ? ["Restrição preventiva", () => App.preventivaNoInicio?.({ ...x, cidade: x.cidade || E.filtros.cidade })] : null,
      x.id ? ["Ver a ficha", () => App.abrirFicha?.(x.id)] : null,
      x.chave ? ["Ver os pedidos atrasados", () => App.pedidos.doEntregador(x)] : null,
      x.id ? ["Copiar ID", () => App.copiarId?.(x.id)] : null],
      x.chave && x.cidade && E.filtros.modo === "pesa" ? App.feitos.menu(x.cidade, "sla", x.chave, `Entregador que mais pesa no SLA: ${x.nome || x.id}`) : null) : null;
  }
  const diaPerto = (iso) => { const h = E.etq?.hoje; return !h ? App.u.dia(iso).slice(0, 5) : iso === h ? "hoje" : iso === somaDia(h, 1) ? "amanhã" : App.u.dia(iso).slice(0, 5); };
  const etiquetasEnt = (x) => { const id = String(x.id || "").toLowerCase(), c = E.etq?.combinados?.[id], dd = E.etq?.dedicados?.[id];
    return [c ? el("span", { class: "tag", title: `Horário combinado em ${c.cidade}`, text: `combinado ${diaPerto(c.dia)} ${c.de}h às ${c.ate}h` }) : null,
      dd ? el("span", { class: "tag", title: App.bloqueios?.turnosDed?.(dd.turnos) || "", text: `dedicado ${App.bloqueios?.diasDed?.(dd.dias) || ""}` }) : null,
      ...etiquetasRest(x), restDe(x.id) ? App.bloqueios?.etiquetaSigilo?.(restDe(x.id)) : null,
      x.chave ? App.feitos.etiqueta(x.cidade, ["sla"], x.chave) : null].filter(Boolean); };
  const etiquetasRest = (x) => [restDe(x.id) ? el("span", { class: "tag bad", text: restDe(x.id).preventiva ? "preventiva" : `com restrição${restDe(x.id).fim ? " até " + App.u.dia(restDe(x.id).fim).slice(0, 5) : ""}` }) : null,
    x.pedidos && Number(x.at_entregador) / Number(x.pedidos) > 0.2 && !restDe(x.id) ? el("span", { class: "tag warn", text: "sugerido para preventiva" }) : null];
  function renderExtra(box) {
    const f = E.filtros, l = E.lista2;
    $("#me-lista-tit").textContent = { ativos: "Ativos nos últimos 7 dias", menos: "Rodando menos nos últimos 7 dias", pararam: "Pararam de entregar", novos: "Aprovados nos últimos 30 dias" }[f.modo];
    if (!f.cidade) { $("#me-contagem").textContent = ""; return box.replaceChildren(vazio("Escolha uma cidade", "Ativos, Rodando menos, Pararam e Novos mostram os entregadores de uma cidade.")); }
    if (!l) return box.replaceChildren(carregandoEl());
    $("#me-contagem").textContent = plural(l.length, "entregador", "entregadores");
    if (f.modo === "novos") return renderNovos(box, l);
    if (f.modo === "menos") return renderMenos(box, l);
    if (!l.length) return box.replaceChildren(vazio(f.modo === "ativos" ? "Ninguém rodou nos últimos 7 dias" : "Ninguém parou de entregar", ""));
    const cab = f.modo === "ativos" ? ["Entregador", "Dias que rodou", "Entregas", "SLA", ""] : ["Entregador", "Última entrega", "Antes rodava", "", ""];
    box.replaceChildren(el("div", { class: "tablewrap mon-tabela" }, el("table", {},
      el("thead", {}, el("tr", {}, cab.map((h) => el("th", { scope: "col", text: h })))),
      el("tbody", {}, l.map((x) => el("tr", { class: "mon-linha" },
        el("td", {}, el("button", { class: "link-ficha mon-nome", type: "button", onclick: () => x.id && App.abrirFicha?.(x.id) }, x.nome || x.id || "Sem nome"),
          el("span", { class: "meta mon-sub", text: x.id ? `ID ${x.id}` : "Sem ID" }), ...etiquetasEnt(x),
          x.restricao ? el("span", { class: "tag bad", text: "parou depois de uma restrição" }) : null),
        ...(f.modo === "ativos"
          ? [el("td", { text: `${x.dias} de 7` }), el("td", { text: Number(x.entregas).toLocaleString("pt-BR") }), el("td", { class: Number(x.sla) < 85 ? "mon-cor-bad" : "", text: x.sla == null ? "—" : `${x.sla}%` })]
          : [el("td", { text: `há ${plural(x.dias, "dia", "dias")}` }), el("td", { text: `${n1(x.dias_semana)} dias por semana` }),
            el("td", {}, x.contato ? tagContato(x)
              : el("button", { class: "btn small primary", type: "button", onclick: () => App.contatoEntregador?.(x.id, f.cidade, "Parou de entregar") }, "Criar contato"))]),
        el("td", { class: "mon-acoes" }, acoesEnt(x))))))));
  }
  const tagContato = (x) => el("span", { class: "tag cru", text: `Contato pedido por ${String(x.contato.por || "").split(" ")[0]}` });
  // 0.11.3: quem ainda roda, mas fez metade das entregas ou menos: dá para chamar antes de a pessoa parar
  function renderMenos(box, l) {
    if (!l.length) return box.replaceChildren(vazio("Ninguém está rodando menos", "Aqui entra quem rodava 3 dias ou mais por semana e fez metade das entregas ou menos nos últimos 7 dias."));
    const cid = E.filtros.cidade;
    const ultimaEm = (n) => (E.dados?.ate ? App.u.dia(somaDia(E.dados.ate, -n)).slice(0, 5) : `${plural(n, "dia", "dias")} antes do último dado`);
    box.replaceChildren(el("p", { class: "meta mon-nota", text: "Rodavam 3 dias ou mais por semana e fizeram metade das entregas ou menos nos últimos 7 dias, comparados com a média das 4 semanas anteriores." }),
      el("div", { class: "tablewrap mon-tabela" }, el("table", {},
        el("thead", {}, el("tr", {}, ["Entregador", "Dias que rodou", "Entregas na semana", "Diferença", "Última entrega", "", ""].map((h) => el("th", { scope: "col", text: h })))),
        el("tbody", {}, l.map((x) => { const dif = Math.round(x.entregas - x.entregas_antes);
          return el("tr", { class: "mon-linha" },
            el("td", {}, el("button", { class: "link-ficha mon-nome", type: "button", onclick: () => App.abrirFicha?.(x.id) }, x.nome || `ID ${x.id}`),
              x.nome ? el("span", { class: "meta mon-sub", text: `ID ${x.id}` }) : null, ...etiquetasEnt(x)),
            el("td", {}, String(x.dias), el("span", { class: "meta mon-sub", text: `antes, ${n1(x.dias_antes)} por semana` })),
            el("td", {}, String(x.entregas), el("span", { class: "meta mon-sub", text: `antes, ${x.entregas_antes} por semana` })),
            el("td", {}, el("b", { class: "mon-cor-bad", text: `−${plural(Math.abs(dif), "entrega", "entregas")}` })),
            el("td", { text: ultimaEm(x.parado) }),
            el("td", {}, x.contato ? tagContato(x) : el("button", { class: "btn small primary", type: "button",
              onclick: () => App.contatoEntregador(x.id, cid, `Rodando menos: ${x.entregas} entregas nos últimos 7 dias, antes ${x.entregas_antes} por semana. Perguntar o que mudou.`) }, "Criar contato")),
            el("td", { class: "mon-acoes" }, acoesEnt({ ...x, cidade: cid }))); })))));
  }
  // 0.11.3: quem foi aprovado há pouco: primeiro quem ainda não rodou, com o botão que resolve
  function renderNovos(box, l) {
    const cid = E.filtros.cidade, ja = l.filter((x) => x.primeira).length;
    if (!l.length) return box.replaceChildren(vazio("Ninguém foi aprovado nos últimos 30 dias", ""));
    $("#me-contagem").textContent = `${plural(l.length, "aprovado", "aprovados")} · ${ja} já ${ja === 1 ? "rodou" : "rodaram"} · ${l.length - ja} ainda não`;
    const ha = (n) => (n === 0 ? "hoje" : `há ${plural(n, "dia", "dias")}`);
    box.replaceChildren(el("div", { class: "tablewrap mon-tabela" }, el("table", {},
      el("thead", {}, el("tr", {}, ["Entregador", "Aprovado", "Primeira entrega", "Entregas", "SLA", ""].map((h) => el("th", { scope: "col", text: h })))),
      el("tbody", {}, l.map((x) => { const sla = x.sla == null ? null : Number(x.sla), ruim = sla != null && sla < 85;
        return el("tr", { class: "mon-linha" },
          el("td", {}, el("button", { class: "link-ficha mon-nome", type: "button", onclick: () => App.abrirFicha?.(x.id) }, x.nome || `ID ${x.id}`),
            x.nome ? el("span", { class: "meta mon-sub", text: `ID ${x.id}` }) : null, ...etiquetasEnt(x)),
          el("td", { text: ha(x.dias) }),
          el("td", { class: x.primeira ? "" : "mon-cor-bad", text: !x.primeira ? "ainda não rodou" : x.primeira < x.aprovado ? "já entregava antes" : ha(x.primeira_dias) }),
          el("td", { text: x.primeira ? Number(x.entregas).toLocaleString("pt-BR") : "—" }),
          el("td", { class: ruim ? "mon-cor-bad" : sla >= 90 ? "mon-cor-ok" : "", text: sla == null ? "—" : `${sla}%` }),
          el("td", { class: "mon-acoes" }, !x.primeira
            ? (x.contato ? tagContato(x) : el("button", { class: "btn small primary", type: "button",
              onclick: () => App.contatoEntregador(x.id, cid, `Aprovado há ${plural(x.dias, "dia", "dias")} e ainda sem a primeira entrega: chamar para rodar.`) }, "Criar contato"))
            : planeja() && !ruim ? el("button", { class: "btn small", type: "button", onclick: () => App.ficha?.combinar({ id_app: x.id, nome: x.nome, cidade: cid }) }, "Combinar horário")
              : el("button", { class: "btn small", type: "button", onclick: () => App.abrirFicha?.(x.id) }, "Ver a ficha"), acoesEnt({ ...x, chave: null, cidade: cid }))); })))));
  }
  // 0.11.3: o motivo mais comum do atraso (no período) e os últimos 7 dias contra os 7 anteriores
  const compDe = (x) => E.comp?.[x.cidade + "|" + x.chave];
  function celMotivo(x) {
    const c = compDe(x);
    if (!c || !(c.chegada + c.tela)) return el("td", { text: "—" });
    const chega = c.chegada >= c.tela, n = Math.max(c.chegada, c.tela);
    return el("td", {}, chega ? "Chega tarde na loja" : "Demora com o pedido em tela", el("span", { class: "meta mon-sub", text: `${n} de ${plural(x.at_entregador, "atraso", "atrasos")}` }));
  }
  function celCompara(x) {
    const c = compDe(x);
    if (!c || c.pedidos < 5 || c.pedidos_antes < 5) return el("td", { class: "meta", text: "poucas entregas" });
    const a = (c.atraso * 100) / c.pedidos, b = (c.atraso_antes * 100) / c.pedidos_antes, dif = a - b;
    const t = Math.abs(dif) < 3 ? "igual" : dif > 0 ? "piorou" : "melhorou";
    return el("td", {}, el("span", { class: "mon-dif " + (t === "piorou" ? "bad" : t === "melhorou" ? "ok" : ""), text: t }), el("span", { class: "meta mon-sub", text: `de ${Math.round(b)}% para ${Math.round(a)}%` }));
  }
  async function recarregar() { try { await carregar(); } catch (e) { toast(msgErro(e)); } render(); }

  function numeros(d) {
    const ajuda = E.filtros.modo === "ajuda", l = d.lista || [];
    const ganho = l.reduce((s, x) => s + Number(E.filtros.cidade ? x.impacto_cidade : x.impacto_geral), 0);
    const cid = E.filtros.cidade ? E.filtros.cidade.replace(/ - [A-Z]{2}$/, "") : null;
    const card = (rot, valor, sub, destaque) => el("div", { class: "mon-num" + (destaque ? " destaque" : "") },
      el("span", { class: "mon-num-rot", text: rot }), el("span", { class: "mon-num-val", text: valor }), el("span", { class: "meta", text: sub }));
    $("#me-numeros").classList.toggle("tres", extra());
    $("#me-numeros").replaceChildren(...[
      card(cid ? `SLA de ${cid}` : "SLA de todas as cidades", `${n1(d.sla)}%`, `entregas em até ${d.limite} min`),
      extra() ? null : card(ajuda ? `Se ${l.length === 1 ? "este atrasasse" : `estes ${l.length} atrasassem`} como a média` : `Sem os atrasos ${l.length === 1 ? "deste" : `destes ${l.length}`}`,
        `${n1(ajuda ? d.sla - ganho : d.sla + ganho)}%`, `${ajuda ? "o SLA cairia" : "o SLA subiria"} ${n1(ganho)} ${Math.abs(ganho) === 1 ? "ponto" : "pontos"}`, true),
      card("Entregas no período", Number(d.pedidos).toLocaleString("pt-BR"), cid ? `só ${cid}` : plural(d.n_cidades, "cidade", "cidades")),
      card("Atrasos com causa no entregador", Number(d.at_entregador).toLocaleString("pt-BR"),
        d.atraso ? `${Math.round((d.at_entregador * 100) / d.atraso)}% de todos os atrasos` : "nenhum atraso")].filter(Boolean));
  }

  function detalhe(x) {
    const det = E.detalhe[x.chave];
    if (!det) return el("td", { colspan: E.filtros.modo === "ajuda" ? "7" : "8", class: "mon-det" }, carregandoEl());
    const linha = (rot, v) => el("div", { class: "mon-det-linha" }, el("span", { text: rot }), el("b", { text: v }));
    const pct = (a, p) => (p ? (a * 100) / p : null);
    const agora = pct(det.atraso, det.pedidos), antes = det.antes?.pedidos ? pct(det.antes.atraso, det.antes.pedidos) : null;
    const tend = antes == null ? "Sem dados do período anterior" : Math.abs(agora - antes) < 0.5 ? `Igual ao período anterior (${n1(antes)}% de atraso)`
      : agora > antes ? `Piorou: ${n1(antes)}% de atraso no período anterior` : `Melhorou: ${n1(antes)}% de atraso no período anterior`;
    const dias = (det.dias || []).map((y) => DIAS[y.dow]).join(" e ");
    const horas = (det.horas || []).map((y) => y.hora).sort((a, b) => a - b);
    const quando = dias || horas.length ? [dias, horas.length ? `por volta das ${horas.map((h) => h + "h").join(", ")}` : ""].filter(Boolean).join(", ") : "Sem atrasos do entregador guardados (45 dias)";
    return el("td", { colspan: E.filtros.modo === "ajuda" ? "7" : "8", class: "mon-det" }, el("div", { class: "mon-det-grade" },
      el("div", {}, el("span", { class: "mon-det-rot", text: "De onde vêm os atrasos" }),
        linha(`Chegou na loja depois de ${E.dados.regras_chegada ?? 15} min`, det.chegada),
        linha(`Mais de ${E.dados.limite} min com o pedido em tela`, det.tela),
        linha("Finalizou mais de 10 min depois", det.finalizou)),
      el("div", {}, el("span", { class: "mon-det-rot", text: "Quando mais atrasa" }),
        el("p", { text: quando[0].toUpperCase() + quando.slice(1) }),
        det.bairros?.length ? el("p", { text: "Bairros: " + det.bairros.join(", ") }) : null,
        x.tempo != null ? el("p", { class: "meta", text: `Tempo médio de entrega dele: ${Math.round(x.tempo)} min${x.dif == null ? "" : Math.abs(x.dif) < 0.5 ? " (igual à cidade)" : ` (${x.dif > 0 ? "+" : "−"}${Math.round(Math.abs(x.dif))} min que a cidade)`}` }) : null,
        det.media_cidade_hora != null ? el("p", { class: "meta", text: `Média da cidade nesse horário: ${Math.round(det.media_cidade_hora)} min` }) : null),
      el("div", {}, el("span", { class: "mon-det-rot", text: "Histórico" }),
        el("p", { text: x.id ? plural(det.restricoes, "restrição nos últimos 60 dias", "restrições nos últimos 60 dias") : "Sem ID: confira o nome antes de registrar" }),
        el("p", { text: tend }),
        el("div", { class: "actions" },
          el("button", { class: "btn small primary", type: "button", onclick: () => App.pedidos.doEntregador(x) }, "Ver os pedidos atrasados"),
          x.id ? el("button", { class: "btn small", type: "button", onclick: () => App.abrirFicha?.(x.id) }, "Ficha do entregador") : null))));
  }
  async function abrir(x) {
    E.aberto = E.aberto === x.chave ? null : x.chave;
    render();
    if (E.aberto && !E.detalhe[x.chave]) {
      try { E.detalhe[x.chave] = await rpc("monitor_entregador", { p_chave: x.chave, p_dias: E.filtros.dias }); }
      catch (e) { toast(msgErro(e)); E.aberto = null; }
      render();
    }
  }

  function render() {
    // a busca e o mínimo só valem para o ranking
    ["#me-busca", "#me-min"].forEach((s) => { $(s).closest("label").hidden = extra(); });
    desenhar();
    // no celular cada linha vira um bloco, com o nome da coluna em cima do valor (estilo.css)
    document.querySelectorAll("#me-lista table").forEach((t) => {
      const cab = [...t.querySelectorAll("thead th")].map((h) => h.textContent);
      t.querySelectorAll("tr.mon-linha").forEach((l) => [...l.cells].forEach((c, i) => { if (cab[i]) c.dataset.rot = cab[i]; }));
    });
  }
  function desenhar() {
    const d = E.dados, box = $("#me-lista");
    if (!d) return box.replaceChildren(carregandoEl());
    App.cidadeMon.opcoes($("#me-cidade"), d.cidades || [], true);
    if (d.vazio) {
      $("#me-numeros").replaceChildren(); $("#me-dados").textContent = "";
      return box.replaceChildren(vazio("Ainda não há pedidos do Tableau", mod() ? "Envie os arquivos na aba Enviar dados." : "Quando um moderador enviar os dados do Tableau, o ranking aparece aqui."));
    }
    const ajuda = E.filtros.modo === "ajuda", porCidade = !!E.filtros.cidade;
    if (extra()) { $("#me-dados").textContent = `Dados do Tableau até ${App.u.dia(d.ate)}`; numeros(d);
      document.querySelectorAll("[data-me-modo]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.meModo === E.filtros.modo)));
      return renderExtra(box); }
    $("#me-dados").textContent = `Dados do Tableau de ${App.u.dia(d.de)} a ${App.u.dia(d.ate)}`;
    numeros(d);
    document.querySelectorAll("[data-me-modo]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.meModo === E.filtros.modo)));
    $("#me-lista-tit").textContent = ajuda ? "Quem mais ajuda no SLA" : "Quem mais pesa no SLA";
    $("#me-contagem").textContent = `${plural(d.entregadores, "entregador", "entregadores")} · ordenado pelo impacto no SLA ${porCidade ? "da cidade" : "de todas as cidades"}`;
    if (!d.lista.length) return box.replaceChildren(vazio("Ninguém com esses filtros", ajuda ? "" : "Nenhum entregador com atraso causado por ele no período."));
    const sinal = ajuda ? "+" : "−", cor = ajuda ? "ok" : "bad";
    const max = Math.max(...d.lista.map((x) => Number(porCidade ? x.impacto_cidade : x.impacto_geral)), 0.01);
    const linhas = [];
    d.lista.forEach((x, i) => {
      const imp = Number(porCidade ? x.impacto_cidade : x.impacto_geral);
      const aberto = E.aberto === x.chave;
      const dif = x.dif == null ? "" : Math.abs(x.dif) < 0.5 ? "igual à cidade" : `${x.dif > 0 ? "+" : "−"}${Math.round(Math.abs(x.dif))} min da cidade`;
      linhas.push(el("tr", { class: "mon-linha" + (aberto ? " aberta" : ""), onclick: (e) => { if (!e.target.closest("button")) abrir(x); } },
        el("td", { class: "meta", text: i + 1 }),
        el("td", {}, el("button", { class: "link-ficha mon-nome", type: "button", "aria-expanded": String(aberto), onclick: () => abrir(x) }, x.nome || x.id || "Sem nome"),
          el("span", { class: "meta mon-sub", text: [x.id ? `ID ${x.id}` : "Sem ID", x.cidade].join(" · ") }), ...(ajuda ? [] : etiquetasEnt(x))),
        el("td", { text: Number(x.pedidos).toLocaleString("pt-BR") }),
        ...(ajuda ? [
          el("td", {}, el("b", { text: x.atraso }), " ", el("span", { class: "meta", text: `(${n1(x.pct)}%)` })),
          el("td", {}, el("b", { text: x.tempo == null ? "—" : `${Math.round(x.tempo)} min` }), " ",
            el("span", { class: "mon-dif " + (x.dif > 0.5 ? "bad" : x.dif < -0.5 ? "ok" : ""), text: dif }))]
          : [el("td", {}, el("b", { text: x.at_entregador }), " ", el("span", { class: "meta", text: `(${Math.round((x.at_entregador * 100) / (x.pedidos || 1))}%)` })),
            celMotivo(x), celCompara(x)]),
        el("td", {}, el("div", { class: "mon-impacto" }, el("b", { class: "mon-cor-" + cor, text: sinal + n1(imp, 2) }),
          el("span", { class: "mon-imp-barra", "aria-hidden": "true" }, el("span", { class: cor, style: `width:${Math.round((imp / max) * 100)}%` }))),
          el("span", { class: "meta mon-sub", text: porCidade ? `${sinal}${n1(x.impacto_geral, 2)} no geral` : `${sinal}${n1(x.impacto_cidade, 2)} na cidade` })),
        el("td", { class: "mon-acoes" }, acoesEnt(x))));
      if (aberto) linhas.push(el("tr", { class: "mon-det-tr" }, detalhe(x)));
    });
    box.replaceChildren(el("div", { class: "tablewrap mon-tabela" }, el("table", {},
      el("thead", {}, el("tr", {}, ["#", "Entregador", "Entregas", ...(ajuda ? ["Atrasos", "Tempo médio"] : ["Atrasos por culpa dele", "Motivo mais comum", "Últimos 7 dias contra os 7 antes"]), porCidade ? "Impacto no SLA da cidade" : "Impacto no SLA geral", ""].map((h) => el("th", { scope: "col", text: h })))),
      el("tbody", {}, linhas))),
      d.entregadores > d.lista.length ? el("div", { class: "actions mon-mais" }, el("button", { class: "btn", type: "button",
        onclick: () => { E.limite += 10; recarregar(); } }, `Mostrar mais 10 (${(d.entregadores - d.lista.length).toLocaleString("pt-BR")} restantes)`)) : el("span"));
  }

  let espera = null;
  const mudou = (k, v, ja) => { E.filtros[k] = v; E.limite = 10; E.aberto = null; E.detalhe = {}; clearTimeout(espera); espera = setTimeout(recarregar, ja ? 0 : 400); };
  $("#me-busca").addEventListener("input", (e) => mudou("busca", e.target.value));
  $("#me-cidade").addEventListener("change", (e) => mudou("cidade", e.target.value, true));
  $("#me-dias").addEventListener("change", (e) => mudou("dias", Number(e.target.value), true));
  $("#me-min").addEventListener("change", (e) => mudou("min", Number(e.target.value), true));
  $("#me-filtros").addEventListener("submit", (e) => e.preventDefault());
  document.querySelectorAll("[data-me-modo]").forEach((b) => b.addEventListener("click", () => mudou("modo", b.dataset.meModo, true)));

  // ---------- Cidade ----------
  const C = { dados: null, f: comCidade({ bairro: "", de: "", ate: "", comparar: "anterior", ordem: "assoc", min: 30 }, App.cidadeMon.daCidade), modo: "atrasos", cel: null, limB: 10 };
  M.ouvintes.push(() => { C.dados = null; C.cel = null; C.limB = 10; C.f.de = ""; C.f.ate = ""; $("#mc-de").value = ""; $("#mc-ate").value = "";
    C.destaque = null; C.horasMarca = null; C.porEspera = false; C.buscaLoja = ""; App.origem.limpar(); });
  const CAUSA = { loja: "Espera na loja", entregador: "Entregador", aceite: "Demora para associar", rota: "Rota com vários pedidos", outras: "Soma de pequenas demoras" };
  const varTxt = (v) => (v == null ? "" : Math.abs(v) < 0.5 ? "igual ao anterior" : `${v > 0 ? "piorou" : "melhorou"} ${n1(Math.abs(v))} min`);
  const varCls = (v) => "mon-dif " + (v == null || Math.abs(v) < 0.5 ? "" : v > 0 ? "bad" : "ok");
  async function carregarCidade() {
    const f = C.f;
    const ler = (de) => rpc("monitor_cidade", { p_cidade: f.cidade || null, p_de: de || null, p_ate: f.ate || null, p_comparar: f.comparar, p_min: f.min });
    // 0.11.4: com todas as cidades e sem período escolhido, os últimos 7 dias (medido no Supabase em 22/12: a primeira
    // leitura de 30 dias de todas as cidades leva cerca de 4 segundos).
    const curto = f.cidade === "*" && !f.de && !f.ate ? somaDia(M.ultimo || somaDia(App.u.diaChave(new Date()), -1), -6) : null;
    C.dados = curto ? await ler(curto).catch(() => ler(null)) : await ler(f.de);
    // 0.12.4: o último dia com dados não era o esperado: lê de novo, para serem mesmo 7 dias
    if (curto && C.dados?.ate && C.dados.de !== somaDia(C.dados.ate, -6)) C.dados = await ler(somaDia(C.dados.ate, -6));
    if (!f.ate && C.dados?.ate) M.ultimo = C.dados.ate;
    // 0.11.3: o resto da tela é buscado junto (antes era um pedido depois do outro); sem algum deles, a tela segue sem ele.
    //   motivos (009z27), mapa do mês anterior (009z32), tempo até associar (0.10.0, B4), a meta do mês e os avisos planejados
    Object.assign(C, { motivos: null, assoc: null, mapaMes: null, cal: null, avisos: null, extras: null });
    const d = C.dados;
    if (!d || d.vazio) return;
    const per = { p_cidade: d.cidade, p_de: d.de, p_ate: d.ate };
    const tenta = (nome, args) => rpc(nome, args).catch((e) => { console.warn(nome, e); return null; });
    // 0.11.4: com todas as cidades, o aviso planejado, as rotas grandes e a dependência não se somam: ficam para cada cidade
    const uma = (nome, args) => (ehTodas(d) ? null : tenta(nome, args));
    const [motivos, assoc, mapaMes, cal, avisos, extras] = await Promise.all([tenta("monitor_cidade_causas", per), tenta("cidade_associar", per), tenta("monitor_cidade_mapa_mes", per),
      tenta("monitor_calendario", { p_cidade: d.cidade, p_mes: App.u.diaChave(new Date()).slice(0, 8) + "01" }), uma("avisos_proximos", { p_cidade: d.cidade }), uma("cidade_extras", per)]);
    if (C.dados === d) Object.assign(C, { motivos, assoc, mapaMes, cal, avisos, extras });
  }
  async function recarregarCidade() { try { await carregarCidade(); } catch (e) { toast(msgErro(e)); } renderCidade(); }
  // 0.11.3 (spec B4): a próxima vez daquele dia da semana e hora, e se já tem aviso planejado para ela
  const hojeBr = () => App.u.diaChave(new Date());
  function proximaVez(dw, h) {
    const hoje = hojeBr(), agora = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: App.u.FUSO }));
    let n = (dw - diaSem(hoje) + 7) % 7;
    if (!n && h <= agora) n = 7;
    return somaDia(hoje, n);
  }
  const avisosDe = (dia, h) => (C.avisos || []).filter((a) => a.dia === dia && a.hora === h).map((a) => (a.tipo === "convocacao" ? "convocação" : "atenção"));
  const diaRot = (iso) => { const t = DIAS[diaSem(iso)]; return `${t[0].toUpperCase()}${t.slice(1)} ${App.u.dia(iso).slice(0, 5)}`; };
  async function marcarAtencao(dia, h, btn) {
    btn.disabled = true;
    try {
      await rpc("marcar_faixas", { p_cidade: C.dados.cidade, p_itens: [{ dia, hora: h, tipo: "atencao" }], p_marcar: true, p_repetir: 0 });
      C.avisos = await rpc("avisos_proximos", { p_cidade: C.dados.cidade });
      toast(`Atenção marcada para ${diaRot(dia).toLowerCase()} às ${h}h. Para tirar, abra o dia no Calendário.`); renderCidade();
    } catch (e) { btn.disabled = false; toast(msgErro(e)); }
  }
  // no painel do horário escolhido
  function avisoCelula(dw, h) {
    if (!C.avisos) return null;
    const dia = proximaVez(dw, h), av = avisosDe(dia, h);
    return el("div", { class: "mon-aviso-cel" + (av.length ? " tem" : "") },
      el("span", { text: av.length ? `${diaRot(dia)} já tem aviso: ${av.join(" e ")}` : `${diaRot(dia)} ainda sem aviso planejado` }), ultimoAviso(dw, h),
      el("div", { class: "actions" },
        !av.length && planeja() ? el("button", { class: "btn small", type: "button", onclick: (e) => marcarAtencao(dia, h, e.currentTarget) }, "Marcar atenção") : null,
        el("button", { class: "btn small link", type: "button", onclick: () => abrirCalendario(C.dados.cidade, dia) }, planeja() ? "Planejar este horário" : "Ver no Calendário")));
  }
  // 0.11.3: o último aviso que já saiu neste horário: os atrasos do dia do aviso contra os da semana anterior
  function ultimoAviso(dw, h) {
    const a = (C.extras?.avisos || []).find((x) => x.dow === dw && x.hora === h);
    if (!a) return null;
    const pct = (n, t) => (Number(t) ? Math.round((n * 100) / t) : null), agora = pct(a.atraso, a.pedidos), antes = pct(a.atraso_antes, a.pedidos_antes);
    if (agora == null) return null;
    const dif = antes == null ? null : agora - antes, d5 = App.u.dia(a.dia).slice(0, 5);
    const res = dif == null ? "sem a semana anterior para comparar" : Math.abs(dif) < 3 ? `quase igual à semana anterior (${antes}%)` : `${dif < 0 ? "melhor" : "pior"} que na semana anterior (${antes}%)`;
    return el("span", { class: "meta mon-aviso-res" }, `Último aviso em ${d5}: ${agora}% de atraso, `, el("span", { class: dif == null || Math.abs(dif) < 3 ? "" : dif < 0 ? "mon-cor-ok" : "mon-cor-bad", text: res }));
  }
  // 0.11.3: rotas de 3 ou mais pedidos e quanto a cidade depende de poucos
  function rotasGrandes(d) {
    const r = C.extras?.rotas;
    if (!r || !Number(r.pedidos)) return null;
    const pct = (a, b) => (Number(b) ? (Number(a) * 100) / Number(b) : null), at3 = pct(r.rota3_atraso, r.rota3), at1 = pct(r.sozinho_atraso, r.sozinho);
    const linha = (rot, v, cls) => el("div", { class: "mon-det-linha" }, el("span", { text: rot }), el("b", { class: cls || "", text: v }));
    return el("section", { class: "panel mon-sec mon-extra" }, el("div", { class: "mon-lista-cab" }, el("h3", { text: "Rotas com 3 pedidos ou mais" })),
      el("div", { class: "mon-extra-corpo" }, !Number(r.rota3) ? el("p", { class: "meta", text: "Nenhuma rota desse tamanho no período." }) : [
        linha("Pedidos nessas rotas", `${Number(r.rota3).toLocaleString("pt-BR")} (${n1(pct(r.rota3, r.pedidos))}% das entregas)`),
        linha("Atrasados nessas rotas", `${n1(at3)}%`, at1 != null && at3 > at1 + 3 ? "mon-cor-bad" : ""),
        at1 == null ? null : linha("Atrasados quando o pedido sai sozinho", `${n1(at1)}%`),
        linha("Quanto pesam no SLA da cidade", `−${n1(pct(r.rota3_atraso, r.pedidos), 2)} pontos`, "mon-cor-bad"),
        r.horas?.length ? el("p", { class: "meta", text: `Mais atrasos de rota grande às ${r.horas.map((h) => `${h.hora}h (${h.atraso})`).join(", ")}.` }) : null]));
  }
  function dependencia(d) {
    const x = C.extras; if (!x?.entregadores?.itens?.length) return null;
    const bloco = (tit, g, abre) => { const n = g.itens.reduce((s, i) => s + Number(i.n), 0), p = Number(g.total) ? (n * 100) / Number(g.total) : 0;
      return el("div", {}, el("p", { class: "mon-dep-frase" }, el("b", { text: `${n1(p, 0)}%` }), ` das entregas ${tit(g.itens.length)}`, el("span", { class: "meta", text: ` (de ${g.quantos} no período)` })),
        el("ol", { class: "mon-dep" }, g.itens.map((i) => el("li", {}, abre && i.id ? el("button", { class: "link-ficha", type: "button", onclick: () => App.abrirFicha?.(i.id) }, i.nome || `ID ${i.id}`) : el("span", { text: i.nome || "Sem nome" }),
          el("span", { class: "meta", text: `${n1((Number(i.n) * 100) / Number(g.total))}%` }))))); };
    return el("section", { class: "panel mon-sec mon-extra" }, el("div", { class: "mon-lista-cab" }, el("h3", { text: "De quem a cidade depende" })),
      el("div", { class: "mon-extra-corpo mon-dep-duo" },
        bloco((n) => (n === 1 ? "são de 1 entregador" : `são de ${n} entregadores`), x.entregadores, true),
        x.lojas?.itens?.length ? bloco((n) => (n === 1 ? "saem de 1 loja" : `saem de ${n} lojas`), x.lojas) : null));
  }
  function extrasCidade(d) {
    const l = [rotasGrandes(d), dependencia(d)].filter(Boolean);
    return l.length ? el("div", { class: "mon-extras" }, l) : null;
  }
  // 0.11.3: os 5 horários em que mais faltou entregador (associar acima do alvo e menos gente do que precisava)
  function faltaEntregador(d) {
    const A = C.assoc, alvo = Number(A?.alvo ?? 1.5);
    if (!A) return null;
    const l = (A.celulas || []).map((x) => ({ ...x, dw: x.dow % 7, tem: Math.round(Number(x.entregadores)), quer: Number(x.precisa) }))
      .filter((x) => x.precisa != null && x.pedidos >= 5 && Number(x.assoc) > alvo && x.quer > x.tem)
      .sort((a, b) => (b.quer - b.tem) - (a.quer - a.tem) || b.assoc - a.assoc).slice(0, 5);
    const cab = el("div", { class: "mon-lista-cab" }, el("div", {}, el("h3", { text: "Horários com mais falta de entregador" }),
      el("p", { class: "meta", style: "margin:0", text: `Onde o pedido demorou mais de ${n1(alvo)} min para associar e havia menos entregadores do que precisava.` })),
      l.length ? el("button", { class: "btn small primary", type: "button", onclick: () => tarefaHorarios(d.cidade, l) }, "Buscar entregadores para estes horários") : null);
    if (!l.length) return el("section", { class: "panel mon-sec mon-falta" }, cab, el("p", { class: "meta mon-nota", text: "Nenhum horário com falta de entregador no período." }));
    return el("section", { class: "panel mon-sec mon-falta" }, cab, el("div", { class: "tablewrap mon-tabela" }, el("table", {},
      el("thead", {}, el("tr", {}, ["Horário", "Até associar", "Entregadores ao mesmo tempo", "Precisava de", "Faltaram", "Próxima vez"].map((h) => el("th", { scope: "col", text: h })))),
      el("tbody", {}, l.map((x) => { const dia = proximaVez(x.dw, x.hora), av = avisosDe(dia, x.hora);
        return el("tr", {}, el("td", {}, el("b", { text: `${DIAS[x.dw]} ${x.hora}h` })), el("td", {}, el("b", { class: "mon-cor-bad", text: `${n1(x.assoc)} min` })),
          el("td", { text: x.tem }), el("td", { text: x.quer }), el("td", {}, el("b", { class: "mon-cor-bad", text: x.quer - x.tem })),
          el("td", {}, av.length ? el("span", { class: "tag", text: `${av.join(" e ")} em ${App.u.dia(dia).slice(0, 5)}` })
            : planeja() ? el("button", { class: "btn small", type: "button", onclick: (e) => marcarAtencao(dia, x.hora, e.currentTarget) }, `Marcar atenção em ${App.u.dia(dia).slice(0, 5)}`)
              : el("span", { class: "meta", text: `${App.u.dia(dia).slice(0, 5)}, sem aviso` }))); })))));
  }
  function tarefaHorarios(cidade, l) {
    const horarios = l.map((x) => `${DIAS[x.dw]} ${x.hora}h`).join(", ");
    App.u.janela("Criar tarefa: Buscar novos entregadores",
      el("p", { style: "margin:0", text: `${cidade} · ${horarios}` }),
      el("p", { class: "meta", text: "Vai para o responsável pela cidade. Se ele não aceitar em 24 horas, fica aberta para a equipe." }),
      el("div", { class: "actions" },
        el("button", { class: "btn primary", type: "button", onclick: async (e) => {
          const bt = e.currentTarget; bt.disabled = true;
          const motivo = `Horários com mais falta de entregador: ${l.map((x) => `${DIAS[x.dw]} ${x.hora}h (faltaram ${x.quer - x.tem})`).join(", ")}.`;
          try {
            await rpc("criar_tarefa", { p_tipo: "procurar_entregador", p_campos: { cidade, horarios, detalhe: motivo }, p_descricao: motivo, p_responsavel: true });
            bt.closest("dialog").close(); toast("Tarefa criada.");
          } catch (err) { bt.disabled = false; toast(msgErro(err)); }
        } }, "Criar tarefa"),
        el("button", { class: "btn link", type: "button", onclick: (e) => e.currentTarget.closest("dialog").close() }, "Cancelar")));
  }
  // 0.11.3: a meta do mês (ou da semana) no topo, os mesmos números da tela inicial; os botões mexem nesta tela
  function metaCidade(d) {
    if (!C.cal || C.cal.vazio) return null;
    const ver = (modo) => (m) => { C.modo = modo; C.cel = null; C.f.de = m.de; C.f.ate = m.ate; $("#mc-de").value = m.de; $("#mc-ate").value = m.ate;
      recarregarCidade().then(() => App.u.rolar($("#mc-corpo .mon-mapa"))); };
    return App.quadroMeta({ cal: C.cal, cid: d.cidade, semMes: true, alvoAssoc: C.assoc?.alvo ?? 1.5, ir: {
      calendario: (piores, m) => abrirCalendario(d.cidade, null, { mes: m.ate, piores: piores.map((x) => x.dia) }),
      motivos: ver("atrasos"), cancelamentos: ver("cancelamentos"), associar: ver("associar"), parceiros: () => App.semChamar?.abrir(d.cidade) } });
  }
  function mapaAssociar(d) {
    const A = C.assoc, alvo = Number(A?.alvo ?? 1.5);
    const k = (dow, h) => (A?.celulas || []).find((x) => (x.dow % 7) === dow && x.hora === h);
    const horas = []; for (let h = 10; h <= 23; h++) horas.push(h);
    const ordemDias = [1, 2, 3, 4, 5, 6, 0];
    const nivel = (v) => (v == null ? -1 : Math.min(4, Math.floor((Number(v) / (alvo * 2)) * 5)));
    const marca = new Set(C.horasMarca || []);
    const cel = C.cel && k(C.cel[0], C.cel[1]);
    const lado = cel ? [
      el("b", { class: "mon-lado-tit", text: `${DIAS[C.cel[0]]} ${cel.hora}h` }),
      el("div", { class: "mon-det-linha" }, el("span", { text: "Até associar" }), el("b", { class: Number(cel.assoc) > alvo ? "mon-cor-bad" : "", text: `${n1(cel.assoc)} min` })),
      el("div", { class: "mon-det-linha" }, el("span", { text: "Entregadores ao mesmo tempo" }), el("b", { text: n1(cel.entregadores, 0) })),
      cel.precisa != null ? el("div", { class: "mon-det-linha" }, el("span", { text: "Precisava de" }), el("b", { class: Number(cel.precisa) > Number(cel.entregadores) ? "mon-cor-bad" : "", text: n1(cel.precisa, 0) })) : null,
      el("div", { class: "mon-det-linha" }, el("span", { text: "Pedidos no período" }), el("b", { text: cel.pedidos })),
      avisoCelula(C.cel[0], C.cel[1])].filter(Boolean)
      : [el("p", { class: "meta", text: "Escolha um horário no mapa para ver os números." })];
    return el("div", { class: "mon-mapa-corpo" },
      el("div", { class: "mon-mapa-grade", role: "grid", "aria-label": "Tempo até associar por dia e hora" },
        el("div", { class: "mon-mapa-linha cab", role: "row" }, el("span"), horas.map((h) => el("span", { role: "columnheader", class: marca.has(h) ? "marca" : "", text: h + "h" }))),
        ordemDias.map((dw) => el("div", { class: "mon-mapa-linha", role: "row" }, el("span", { role: "rowheader", text: DIAS[dw].slice(0, 3) }),
          horas.map((h) => { const x = k(dw, h), on = C.cel && C.cel[0] === dw && C.cel[1] === h;
            return el("button", { type: "button", role: "gridcell", class: `mon-cel n${nivel(x?.assoc)}${on ? " on" : ""}${marca.has(h) ? " marca" : ""}`, "aria-pressed": String(!!on),
              "aria-label": `${DIAS[dw]} ${h}h: ${x ? `associar em ${n1(x.assoc)} min` : "sem pedidos"}`, onclick: () => { C.cel = [dw, h]; renderCidade(); },
              text: x ? n1(x.assoc) : "" }); })))),
      el("div", { class: "mon-mapa-lado" }, lado));
  }
  function mapaCidade(d) {
    if (C.modo === "associar") return el("section", { class: "panel mon-mapa" },
      el("div", { class: "mon-lista-cab" }, el("div", {}, el("h3", { text: "Quando acontece" }),
        el("p", { class: "meta", style: "margin:0", text: `Tempo até associar (do chamado até o pedido ter um entregador) por dia da semana e hora; o alvo é ${n1(C.assoc?.alvo ?? 1.5)} min.${C.horasMarca?.length ? " As horas marcadas são as da tela inicial." : ""}` })),
        segModo()),
      C.assoc ? mapaAssociar(d) : el("p", { class: "meta", text: "Sem os dados do tempo até associar." }));
    const at = C.modo === "atrasos";
    const k = (dow, h) => d.mapa.find((x) => x.dow === dow && x.hora === h);
    const horas = []; for (let h = 10; h <= 23; h++) horas.push(h);
    const val = (x) => (!x ? null : at ? (x.pedidos ? (x.atraso * 100) / x.pedidos : null) : (x.pedidos + x.cancelados ? (x.cancelados * 100) / (x.pedidos + x.cancelados) : null));
    const vals = d.mapa.map(val).filter((v) => v != null);
    const max = Math.max(1, ...vals);
    const ordemDias = [1, 2, 3, 4, 5, 6, 0];
    const cel = C.cel && k(C.cel[0], C.cel[1]);
    // 30/11 (009z32): seta quando o horário ficou melhor ou pior que no mesmo período do mês anterior
    // (só com 10 pedidos ou mais nos dois períodos e diferença de 3 pontos ou mais)
    const antes = (dow, h) => C.mapaMes && (C.mapaMes.mapa || []).find((x) => x.dow === dow && x.hora === h);
    const volume = (x) => (!x ? 0 : at ? x.pedidos : x.pedidos + x.cancelados);
    const tendencia = (x, dow, h) => { const a = antes(dow, h), v = val(x), va = val(a);
      if (v == null || va == null || volume(x) < 10 || volume(a) < 10) return null;
      const dif = v - va; return Math.abs(dif) < 3 ? null : { dif, va, pior: dif > 0 }; };
    const nivel = (v) => (v == null ? -1 : Math.min(4, Math.floor((v / max) * 5)));
    return el("section", { class: "panel mon-mapa" },
      el("div", { class: "mon-lista-cab" }, el("div", {}, el("h3", { text: "Quando acontece" }),
        el("p", { class: "meta", style: "margin:0", text: at ? `Entregas acima de ${d.limite} min por dia da semana e hora do chamado; a cor é a % do horário.` : "Pedidos cancelados por dia da semana e hora do chamado; a cor é a % do horário." })),
        segModo()),
      el("div", { class: "mon-mapa-corpo" },
        el("div", { class: "mon-mapa-grade", role: "grid", "aria-label": "Mapa por dia e hora" },
          el("div", { class: "mon-mapa-linha cab", role: "row" }, el("span"), horas.map((h) => el("span", { role: "columnheader", text: h + "h" }))),
          ordemDias.map((dw) => el("div", { class: "mon-mapa-linha", role: "row" }, el("span", { role: "rowheader", text: DIAS[dw].slice(0, 3) }),
            horas.map((h) => { const x = k(dw, h), v = val(x), on = C.cel && C.cel[0] === dw && C.cel[1] === h;
              return el("button", { type: "button", role: "gridcell", class: `mon-cel n${nivel(v)}${on ? " on" : ""}`, "aria-pressed": String(!!on),
                "aria-label": `${DIAS[dw]} ${h}h: ${v == null ? "sem pedidos" : `${at ? x.atraso + " atrasadas" : x.cancelados + " canceladas"} (${n1(v)}%)`}${(() => { const td = tendencia(x, dw, h); return td ? `, ${td.pior ? "pior" : "melhor"} que no mês anterior (${n1(td.va)}%)` : ""; })()}`, onclick: () => { C.cel = [dw, h]; renderCidade(); buscarDiasCelula(d, dw, h); },
                // 28/11 (pedido do usuário): o número de entregas (atrasadas ou canceladas); a cor continua pela %
                text: v == null ? "" : String(at ? x.atraso : x.cancelados) },
                (() => { const td = tendencia(x, dw, h); return td ? App.ic(td.pior ? "pior" : "melhor", { classe: "mon-cel-tend " + (td.pior ? "pior" : "melhor") }) : null; })()); })))),
        el("div", { class: "mon-mapa-lado" }, cel ? [
          // 01/12 (pedido do usuário): painel compacto, sem o rótulo "Horário escolhido"; o mês anterior logo depois do SLA do horário
          el("b", { class: "mon-lado-tit", text: `${DIAS[cel.dow]} ${cel.hora}h` }),
          el("div", { class: "mon-det-linha" }, el("span", { text: "Pedidos" }), el("b", { text: cel.pedidos })),
          at ? el("div", { class: "mon-det-linha" }, el("span", { text: `Acima de ${d.limite} min` }), el("b", { text: `${cel.atraso} (${n1(val(cel))}%)` }))
             : null,
          // 30/11 (pedido do usuário): o SLA do horário escolhido, junto do mês anterior
          at && cel.pedidos ? el("div", { class: "mon-det-linha" }, el("span", { text: "SLA neste horário" }), el("b", { text: `${n1(100 - val(cel))}%` })) : null,
          at ? mesCelula(cel, at, tendencia) : null,
          at ? null
             : el("div", { class: "mon-det-linha" }, el("span", { text: "Cancelados" }), el("b", { text: `${cel.cancelados} (${n1(val(cel) ?? 0)}%)` })),
          at && !ehTodas(d) ? el("div", { class: "mon-det-linha" }, el("span", { text: "Impacto no SLA da cidade" }), el("b", { text: `−${n1((cel.atraso * 100) / (d.pedidos || 1), 2)} ponto` }))
             : null,
          // 30/11 (pedido do usuário): também o impacto no SLA geral (todas as cidades da Regras de equipe)
          at && C.motivos && Number(C.motivos.pedidos_geral) ? el("div", { class: "mon-det-linha" }, el("span", { text: "Impacto no SLA geral" }),
            el("b", { text: `−${n1((cel.atraso * 100) / Number(C.motivos.pedidos_geral), 2)} ponto` })) : null,
          at ? null : el("p", { class: "meta", text: "Cancelamento não entra no SLA de entrega: aqui conta como pedido perdido." }),
          at ? null : mesCelula(cel, at, tendencia), motivoCelula(cel, at), avisoCelula(C.cel[0], C.cel[1])].filter(Boolean)
          : el("p", { class: "meta", text: "Escolha um horário no mapa para ver os números." }))),
      // 30/11 (pedido do usuário): a legenda das cores e das setas fica abaixo do mapa, para o painel do lado não crescer
      // 01/12 (pedido do usuário): abaixo do mapa, os dias do horário escolhido, centralizados; a legenda das cores e das setas no fim do quadro, à esquerda
      cel ? el("div", { class: "mon-faixa" }, diasCelula(cel, at)) : null,
      el("div", { class: "mon-legendas", "aria-hidden": "true" },
        el("div", { class: "mon-legenda" }, el("span", { text: "menos" }), [0, 1, 2, 3, 4].map((i) => el("span", { class: "mon-cel n" + i })), el("span", { text: "mais" })),
        C.mapaMes ? el("div", { class: "mon-legenda mon-legenda-tend" },
          el("span", { class: "par" }, App.ic("melhor", { classe: "mon-cel-tend melhor" }), "melhor"),
          el("span", { class: "par" }, App.ic("pior", { classe: "mon-cel-tend pior" }), "pior"),
          el("span", { class: "frase", text: "que o mesmo período do mês anterior" })) : null));
  }
  const MODOS_MAPA = { atrasos: "Atrasos", cancelamentos: "Cancelamentos", associar: "Até associar" };
  const segModo = () => el("div", { class: "seg", role: "group", "aria-label": "O que mostrar no mapa" },
    Object.entries(MODOS_MAPA).map(([m, t]) => el("button", { type: "button", "aria-pressed": String(C.modo === m), onclick: () => { C.modo = m; C.cel = null; renderCidade(); } }, t)));
  // 30/11 (009z32): o mesmo horário no mesmo período do mês anterior, no painel do lado
  function mesCelula(cel, at, tendencia) {
    const a = C.mapaMes && (C.mapaMes.mapa || []).find((x) => x.dow === cel.dow && x.hora === cel.hora);
    if (!C.mapaMes) return null;
    const vol = !a ? 0 : at ? a.pedidos : a.pedidos + a.cancelados;
    if (!vol) return el("div", { class: "mon-det-linha" }, el("span", { text: at ? "SLA no mês anterior" : "Mês anterior" }), el("b", { text: "sem pedidos" }));
    const v = at ? (a.atraso * 100) / a.pedidos : (a.cancelados * 100) / vol, td = tendencia(cel, cel.dow, cel.hora);
    return el("div", { class: "mon-det-linha" }, el("span", { text: at ? "SLA no mês anterior" : "Mês anterior" }),
      el("b", { class: td ? (td.pior ? "mon-cor-bad" : "mon-cor-ok") : "", text: `${n1(at ? 100 - v : v)}%${td ? ` (${td.pior ? "pior" : "melhor"} agora)` : ""}` }));
  }
  // 30/11 (009z31, pedido do usuário): cada quadrado soma todos os dias daquele dia da semana no período;
  // ao clicar, os dias que entraram na soma, com o pior marcado
  async function buscarDiasCelula(d, dw, h) {
    const chave = [d.cidade, d.de, d.ate, dw, h].join("|");
    if (C.celDias && C.celDias.chave === chave) return;
    C.celDias = { chave, lista: null };
    try { const lista = await rpc("monitor_cidade_dias", { p_cidade: d.cidade, p_de: d.de, p_ate: d.ate, p_dow: dw, p_hora: h });
      if (C.celDias.chave === chave) { C.celDias.lista = lista || []; renderCidade(); } }
    catch (e) { console.warn("Dias do horário:", e); if (C.celDias.chave === chave) C.celDias = null; }
  }
  function diasCelula(cel, at) {
    const d = C.dados, chave = d && [d.cidade, d.de, d.ate, cel.dow, cel.hora].join("|");
    if (!C.celDias || C.celDias.chave !== chave) { if (d) buscarDiasCelula(d, cel.dow, cel.hora); return null; }
    if (!C.celDias.lista) return null;
    const pctDe = (x) => (at ? (x.pedidos ? (x.atraso * 100) / x.pedidos : null) : (x.pedidos + x.cancelados ? (x.cancelados * 100) / (x.pedidos + x.cancelados) : null));
    const lista = C.celDias.lista, pior = lista.reduce((m, x) => ((pctDe(x) ?? -1) > (pctDe(m) ?? -1) ? x : m), lista[0]);
    if (!lista.length) return null;
    return el("div", { class: "mon-cel-dias" }, el("span", { class: "mon-det-rot", text: `Dias neste horário (${DIAS[cel.dow]} ${cel.hora}h)` }),
      el("ul", { class: "mon-dias-chips" }, lista.map((x) => { const v = pctDe(x), ehPior = lista.length > 1 && x === pior && v;
        return el("li", { class: "mon-dia-chip" + (ehPior ? " pior" : "") },
          el("b", { text: `${App.u.dia(x.dia).slice(0, 5)}${ehPior ? " · pior" : ""}` }), " ",
          `${at ? x.atraso : x.cancelados} de ${at ? x.pedidos : x.pedidos + x.cancelados}${v == null ? "" : ` (${n1(v)}%)`}`); })));
  }
  // etapa em que o pedido foi cancelado (o Tableau não traz o motivo escrito)
  const ETAPA = { sem_entregador: "Sem entregador", indo_para_loja: "Com o entregador a caminho da loja",
    na_loja: "Com o entregador na loja", saiu_da_loja: "Depois de sair da loja", depois_de_entregar: "Depois de entregar" };
  function motivoCelula(cel, at) {
    const m = C.motivos && (C.motivos.celulas || []).find((x) => x.dow === cel.dow && x.hora === cel.hora);
    if (!m) return null;
    const txt = at ? (m.causa ? `${CAUSA[m.causa] || m.causa} (${m.n_causa})` : null) : (m.etapa ? `${ETAPA[m.etapa] || m.etapa} (${m.n_etapa})` : null);
    return txt ? el("div", { class: "mon-det-linha" }, el("span", { text: at ? "Motivo mais comum" : "Cancelados mais vezes" }), el("b", { text: txt })) : null;
  }
  // 0.11.4: "Todas as cidades" ("*") soma as cidades da Regras de equipe; os maiores motivos passaram para "De onde vem" (js/origem.js)
  const ehTodas = (d) => d.cidade === "*";
  const irPara = (sel) => { const alvo = $(sel); if (alvo) App.u.rolar(alvo); };
  // cada origem leva à tela em que se resolve, na mesma cidade e no mesmo período
  async function mudarCidade(cid, { modo, loja, alvo }) {
    const d = C.dados, outra = d.cidade !== cid;
    if (outra) App.cidadeMon.set(cid);   // limpa o que era da cidade anterior; o período escolhido continua
    if (modo) C.modo = modo;
    C.cel = null; C.horasMarca = null; C.destaque = null; C.buscaLoja = loja || ""; C.porEspera = alvo === "#mc-lojas" && !loja;
    if (outra) { Object.assign(C.f, { de: d.de, ate: d.ate, bairro: "" }); $("#mc-de").value = d.de; $("#mc-ate").value = d.ate; $("#mc-bairro").value = ""; await recarregarCidade(); }
    else renderCidade();
    irPara(alvo || "#mc-corpo .mon-mapa");
  }
  const ACOES = { entregadores: (c) => abrirEntregadores(c, "pesa"), parceiros: (c, loja) => mudarCidade(c, { loja, alvo: "#mc-lojas" }),
    associar: (c) => mudarCidade(c, { modo: "associar" }), mapa: (c, modo) => mudarCidade(c, { modo }) };
  function renderCidade() {
    const d = C.dados, box = $("#mc-corpo");
    if (!d) return box.replaceChildren(carregandoEl());
    if (d.vazio) return box.replaceChildren(vazio("Ainda não há pedidos do Tableau", mod() ? "Envie os arquivos na aba Enviar dados." : "Quando um moderador enviar os dados do Tableau, a cidade aparece aqui."));
    App.cidadeMon.opcoes($("#mc-cidade"), d.cidades, "*", d.cidade);
    if (!C.f.de) $("#mc-de").value = d.de; if (!C.f.ate) $("#mc-ate").value = d.ate;
    $("#mc-dados").textContent = `Dados do Tableau de ${App.u.dia(d.de)} a ${App.u.dia(d.ate)} · comparado com ${App.u.dia(d.comp_de)} a ${App.u.dia(d.comp_ate)}`;
    const busca = App.u.norm(C.f.bairro || "").toLowerCase();
    const ord = C.f.ordem;
    const bairros = d.bairros.filter((b) => !busca || App.u.norm(b.bairro).toLowerCase().includes(busca))
      .sort((a, b) => Number(b[ord] ?? -1) - Number(a[ord] ?? -1));
    const todas = ehTodas(d), slaDe = todas ? "SLA geral" : "SLA da cidade", cidDe = (x) => (todas ? el("span", { class: "meta mon-sub", text: App.origem.curta(x.cidade) }) : null);
    const cidNome = d.cidade.replace(/ - [A-Z]{2}$/, "");
    const tabB = el("section", { class: "panel mon-sec" },
      el("div", { class: "mon-lista-cab" }, el("h3", { text: ord === "assoc" ? "Bairros com mais dificuldade para associar" : "Bairros" }),
        el("span", { class: "meta", text: `${plural(d.bairros.length, "bairro", "bairros")} · ${Number(d.pedidos || 0).toLocaleString("pt-BR")} entregas · ${slaDe} ${n1(d.sla)}%` })),
      bairros.length ? el("div", { class: "tablewrap mon-tabela" }, el("table", {},
        el("thead", {}, el("tr", {}, ["Bairro", "Entregas", "Atrasadas", "Impacto no " + slaDe, "Tempo até associar", "Tempo de entrega", "Cancelados", "Lojas mais pedidas", ""].map((h) => el("th", { scope: "col", text: h })))),
        el("tbody", {}, bairros.slice(0, C.limB).map((b) => el("tr", {},
          el("td", {}, el("b", { text: b.bairro }), cidDe(b)),
          el("td", { text: Number(b.pedidos).toLocaleString("pt-BR") }),
          el("td", {}, el("b", { class: b.pct >= 15 ? "mon-cor-bad" : "", text: b.atraso }), " ", el("span", { class: "meta", text: `(${n1(b.pct)}%)` })),
          el("td", {}, el("b", { class: "mon-cor-bad", text: `−${n1(b.impacto, 2)}` }), " ", el("span", { class: "meta", text: "pontos" })),
          el("td", {}, el("b", { text: b.assoc == null ? "—" : `${n1(b.assoc)} min` }), el("span", { class: varCls(b.assoc_var) + " mon-sub", text: varTxt(b.assoc_var) })),
          el("td", {}, el("b", { text: b.total == null ? "—" : `${Math.round(b.total)} min` }), el("span", { class: varCls(b.total_var) + " mon-sub", text: varTxt(b.total_var) })),
          el("td", {}, el("span", { text: b.cancelados }), b.sem_entregador ? el("span", { class: "meta mon-sub", text: `${b.sem_entregador} sem entregador` }) : null),
          el("td", { class: "meta", text: (b.lojas || []).join(", ") }),
          el("td", { class: "mon-acoes" }, el("button", { class: "btn small", type: "button", onclick: () => tarefaProcurar(todas ? b.cidade : d.cidade, b) }, "Procurar entregador"))))))) : el("p", { class: "meta", style: "padding:0 var(--s5)", text: "Nenhum bairro com esses filtros." }),
      bairros.length > C.limB ? el("div", { class: "actions mon-mais" }, el("button", { class: "btn", type: "button", onclick: () => { C.limB += 10; renderCidade(); } }, `Mostrar mais 10 (${bairros.length - C.limB} restantes)`)) : null,
      el("p", { class: "meta mon-nota", text: `Impacto = quantos pontos o SLA ${todas ? "geral" : "de " + cidNome} subiria sem os atrasos daquele bairro. Tempo até associar = do chamado até o pedido ter um entregador.` }));
    // 30/11 (pedido do usuário): posição de cada parceiro no ranking (pelos atrasos) e busca que mostra a posição
    // do parceiro procurado, mesmo fora dos 10 primeiros; a busca redesenha só as linhas (o campo não perde o foco)
    const ranking = d.lojas.map((l, i) => ({ l, pos: i + 1 }));
    const linhaLoja = ({ l, pos }) => {
      const dif = l.pct_antes == null ? null : l.pct - l.pct_antes;
      const tend = dif == null ? "sem comparação" : Math.abs(dif) < 1 ? "igual" : dif > 0 ? "piorou" : "melhorou";
      return el("tr", {},
        el("td", {}, el("span", { class: "mon-pos", title: `${pos}º de ${ranking.length} parceiros`, text: pos }), el("b", { text: l.loja }), cidDe(l)),
        el("td", { text: l.pedidos }),
        el("td", {}, el("b", { text: l.atraso }), " ", el("span", { class: "meta", text: `(${n1(l.pct)}%)` })),
        el("td", {}, el("b", { class: "mon-cor-bad", text: `−${n1(l.impacto, 2)}` }), " ", el("span", { class: "meta", text: "pontos" })),
        el("td", { text: l.espera == null ? "—" : `${Math.round(l.espera)} min` }),
        el("td", { text: CAUSA[l.causa] || "—" }),
        el("td", {}, el("span", { class: "mon-dif " + (tend === "piorou" ? "bad" : tend === "melhorou" ? "ok" : ""), text: tend })),
        el("td", { class: "mon-acoes" }, App.menuAcoes?.(l.loja, [["Registrar acordo", () => App.registrarAcordo?.(l.loja, todas ? l.cidade : d.cidade)],
          planeja() && App.tempoEstabelecimento ? ["Tempo do estabelecimento", () => App.tempoEstabelecimento(l.loja, todas ? l.cidade : d.cidade)] : null])));
    };
    const corpoL = el("tbody");
    const avisoL = el("p", { class: "meta mon-busca-aviso", hidden: true });
    const desenharLojas = () => {
      const q = App.u.norm((C.buscaLoja || "").trim());
      const lista = q ? ranking.filter((x) => App.u.norm(x.l.loja).includes(q)) : (C.porEspera ? [...ranking].sort((a, b) => Number(b.l.espera || 0) - Number(a.l.espera || 0)) : ranking).slice(0, 10);
      corpoL.replaceChildren(...lista.map(linhaLoja));
      avisoL.hidden = !q;
      avisoL.textContent = !q ? "" : lista.length
        ? `${plural(lista.length, "parceiro encontrado", "parceiros encontrados")} entre ${ranking.length}; o número é a posição no ranking de atrasos.`
        : "Nenhum parceiro com esse nome na lista (só entram lojas com 30 pedidos ou mais e algum atraso no período).";
    };
    const buscaL = el("input", { type: "search", class: "mon-busca-loja", placeholder: "Buscar parceiro", "aria-label": "Buscar parceiro", value: C.buscaLoja || "",
      oninput: (e) => { C.buscaLoja = e.target.value; desenharLojas(); } });
    const tabL = el("section", { class: "panel mon-sec protege-foco", id: "mc-lojas" },
      el("div", { class: "mon-lista-cab" }, el("h3", { text: C.porEspera ? "Parceiros com mais espera na loja" : "Parceiros com mais pedidos atrasados" }),
        el("div", { class: "mon-cab-dir" }, C.porEspera ? el("button", { class: "btn small", type: "button", onclick: () => { C.porEspera = false; renderCidade(); irPara("#mc-lojas"); } }, "Ordenar por atrasos") : null, el("span", { class: "meta", text: "lojas com 30 pedidos ou mais no período" }), d.lojas.length ? buscaL : null)),
      d.lojas.length ? avisoL : null,
      d.lojas.length ? el("div", { class: "tablewrap mon-tabela" }, el("table", {},
        el("thead", {}, el("tr", {}, ["Parceiro", "Pedidos", "Atrasados", "Impacto no " + slaDe, "Espera na loja", "Causa mais comum", "Tendência", ""].map((h) => el("th", { scope: "col", text: h })))),
        corpoL)) : el("p", { class: "meta", style: "padding:0 var(--s5) var(--s4)", text: "Nenhuma loja com 30 pedidos ou mais e atrasos no período." }));
    desenharLojas();
    // 29/11 (pedido do usuário): "Quando acontece" em destaque, no início da página
    const origem = App.origem.quadro(d, { cel: C.cel, comparar: C.f.comparar, destaque: C.destaque, redesenhar: renderCidade, largura: box.clientWidth - 48, acoes: ACOES,
      limparHora: () => { C.cel = null; renderCidade(); } });
    const cidades = todas ? App.origem.porCidade(d, { abrir: (c) => mudarCidade(c, {}), varTxt, varCls }) : null;
    // 0.11.3: antes do mapa, a meta (os mesmos números da tela inicial)
    box.replaceChildren(...[metaCidade(d), mapaCidade(d), origem, cidades, todas ? null : faltaEntregador(d), todas ? null : extrasCidade(d), tabB, tabL].filter(Boolean));
  }
  function tarefaProcurar(cidade, b) {
    App.u.janela("Criar tarefa: Procurar entregador",
      el("p", { style: "margin:0", text: `${b.bairro} · ${cidade}` }),
      el("p", { class: "meta", text: `Tempo até associar: ${b.assoc == null ? "—" : n1(b.assoc) + " min"} · ${b.sem_entregador} cancelados sem entregador no período. A tarefa fica aberta para a equipe em Atividades → Tarefas.` }),
      el("div", { class: "actions" },
        el("button", { class: "btn primary", type: "button", onclick: async (e) => {
          const bt = e.currentTarget; bt.disabled = true;
          try {
            await rpc("criar_tarefa", { p_tipo: "procurar_entregador", p_campos: { cidade, detalhe: `Bairro ${b.bairro}: demora para associar (${n1(b.assoc)} min em média)` }, p_para: [] });
            bt.closest("dialog").close(); toast("Tarefa criada para a equipe.");
          } catch (err) { bt.disabled = false; toast(msgErro(err)); }
        } }, "Criar tarefa"),
        el("button", { class: "btn link", type: "button", onclick: (e) => e.currentTarget.closest("dialog").close() }, "Cancelar")));
  }
  const mudouC = (k, v, ja) => { C.f[k] = v; C.limB = 10; clearTimeout(espera); espera = setTimeout(recarregarCidade, ja ? 0 : 400); };
  $("#mc-cidade").addEventListener("change", (e) => mudouC("cidade", e.target.value, true));
  $("#mc-de").addEventListener("change", (e) => mudouC("de", e.target.value, true));
  $("#mc-ate").addEventListener("change", (e) => mudouC("ate", e.target.value, true));
  $("#mc-comparar").addEventListener("change", (e) => mudouC("comparar", e.target.value, true));
  $("#mc-min").addEventListener("change", (e) => mudouC("min", Number(e.target.value), true));
  $("#mc-bairro").addEventListener("input", (e) => { C.f.bairro = e.target.value; renderCidade(); });
  $("#mc-ordem").addEventListener("change", (e) => { C.f.ordem = e.target.value; renderCidade(); });
  $("#mc-filtros").addEventListener("submit", (e) => e.preventDefault());

  // ---------- Calendário ----------
  // Pedidos do usuário (28/11): abre sem dia escolhido; tempo e cancelamentos valem 1 ponto pela semana passada e 1 pelo
  // mês passado; 5 níveis (o último, "extremo"). A previsão do tempo é buscada aqui no navegador, uma vez por cidade por
  // dia, e guardada no banco (salvar_clima): quem abrir depois só lê.
  const K = { dados: null, cidade: "", mes: null, sel: null, semana: null, semanas: [], buscandoClima: {}, etiquetas: null };
  const NIVEIS = ["Tranquilo", "Atenção", "Alto", "Crítico", "Extremo"];
  const isoDia = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const somaDia = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const diaSem = (iso) => new Date(iso + "T12:00:00").getDay();
  const UFS = { AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo",
    GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná",
    PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima",
    SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins" };
  $("#mk-cidade").addEventListener("change", (e) => { K.cidade = e.target.value; K.sel = null; recarregarCalendario(); });
  async function carregarCalendario() {
    K.dados = await rpc("monitor_calendario", { p_cidade: K.cidade || null, p_mes: K.mes });
    // 0.12.0: as etiquetas do mês (quem volta de restrição e a chuva por hora). Sem o SQL da 0.12.0, o mês segue como antes
    K.etiquetas = null;
    if (!K.dados.vazio) { K.cidade = K.dados.cidade; await buscarEtiquetas(); buscarClima(); }
    // 0.7.0: o resumo de cada semana da grade (avisos, trabalhados)
    K.semanas = [];
    if (!K.dados.vazio && !K.dados.todas && K.dados.dias?.length) {
      const ini = somaDia(K.dados.dias[0].dia, -diaSem(K.dados.dias[0].dia)), fim = K.dados.dias[K.dados.dias.length - 1].dia;
      try { K.semanas = await rpc("semanas_planejamento", { p_cidade: K.dados.cidade, p_de: ini, p_ate: somaDia(fim, 6 - diaSem(fim)) }) || []; } catch { K.semanas = []; }
    }
  }
  async function buscarEtiquetas() {
    try { K.etiquetas = await rpc("calendario_etiquetas", { p_cidade: K.dados.cidade, p_mes: K.dados.mes }); } catch { K.etiquetas = null; }
  }
  // 0.12.0: os blocos de 3 horas da previsão com chuva (40% de chance ou 1 mm), da tarde até a meia-noite; seguidos viram uma faixa
  const molhado = (b) => Number(b.chance) >= 40 || Number(b.mm) >= 1;
  function faixasChuva(horas) {
    const F = [];
    for (const b of [...(horas || [])].sort((a, c) => a.h - c.h)) {
      if (b.h < 15 || !molhado(b)) continue;
      const f = F[F.length - 1], ate = Math.min(24, b.h + 3);
      if (f && f.ate === b.h) { f.ate = ate; f.chance = Math.max(f.chance, Number(b.chance) || 0); } else F.push({ de: b.h, ate, chance: Number(b.chance) || 0 });
    }
    return F;
  }
  function etiquetasDia(dia) {
    const e = K.etiquetas?.dias?.[dia];
    if (!e) return [];
    const chuva = faixasChuva(e.horas).sort((a, b) => (b.ate - b.de) - (a.ate - a.de) || b.chance - a.chance)[0];
    return [e.voltam ? ["volta", e.voltam === 1 ? "1 volta" : `${e.voltam} voltam`, `${plural(e.voltam, "entregador volta", "entregadores voltam")} de restrição`] : null,
      chuva ? ["chuva", `chuva ${chuva.de}h–${chuva.ate}h`, `chuva das ${chuva.de}h às ${chuva.ate}h`] : null].filter(Boolean).slice(0, 3);
  }
  async function recarregarCalendario() { try { await carregarCalendario(); } catch (e) { toast(msgErro(e)); } renderCalendario(); }
  // OpenWeatherMap: acha a cidade (nome + estado) e soma a previsão de 3 em 3 horas por dia de Brasília
  async function buscarClima() {
    const d = K.dados, cid = d.cidade;
    if (d.todas || !d.tem_chave || K.buscandoClima[cid]) return;
    // 0.12.0: a previsão de hoje só vale se já trouxe as horas (a guardada antes da 0.12.0 não tinha)
    const climaEm = K.etiquetas ? K.etiquetas.clima_horas_em : d.clima_em;
    if (climaEm && App.u.diaChave(climaEm) === App.u.diaChave(new Date().toISOString())) return;
    K.buscandoClima[cid] = true;
    try {
      const chave = await rpc("chave_clima");
      if (!chave) return;
      const [nome, uf] = cid.split(" - ");
      let pos = null;
      try { pos = JSON.parse(localStorage.getItem("comunique-geo-" + cid) || "null"); } catch { /* sem armazenamento */ }
      if (!pos) {
        const g = await (await fetch(`https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(nome)},BR&limit=5&appid=${chave}`)).json();
        const achado = (Array.isArray(g) ? g : []).find((x) => !uf || x.state === UFS[uf]) || (Array.isArray(g) ? g[0] : null);
        if (!achado) return;
        pos = { lat: achado.lat, lon: achado.lon };
        try { localStorage.setItem("comunique-geo-" + cid, JSON.stringify(pos)); } catch { /* ok */ }
      }
      const f = await (await fetch(`https://api.openweathermap.org/data/2.5/forecast?lat=${pos.lat}&lon=${pos.lon}&units=metric&lang=pt_br&appid=${chave}`)).json();
      const dias = {};
      for (const x of f.list || []) {
        const dt = new Date(x.dt * 1000), dia = App.u.diaChave(dt.toISOString());
        const hora = Number(new Intl.DateTimeFormat("pt-BR", { timeZone: App.u.FUSO, hour: "2-digit", hourCycle: "h23" }).format(dt));
        const o = dias[dia] || (dias[dia] = { dia, chance: 0, chuva_mm: 0, descricao: null, horas: [], blocos: [] });
        const pop = Math.round((x.pop || 0) * 100), mm = x.rain?.["3h"] || 0;
        o.chuva_mm += mm;
        if (pop > o.chance) { o.chance = pop; o.descricao = x.weather?.[0]?.description || null; }
        if (pop >= 40 || mm >= 1) o.horas.push(hora);
        o.blocos.push({ h: hora, chance: pop, mm: Math.round(mm * 10) / 10 });
      }
      const itens = Object.values(dias).map((o) => ({ dia: o.dia, chance: o.chance, chuva_mm: Math.round(o.chuva_mm * 10) / 10, descricao: o.descricao,
        das: o.horas.length ? Math.min(...o.horas) + "h" : null, ate: o.horas.length ? Math.min(23, Math.max(...o.horas) + 3) + "h" : null, horas: o.blocos }));
      if (!itens.length) return;
      await rpc("salvar_clima", { p_cidade: cid, p_itens: itens });
      K.dados = await rpc("monitor_calendario", { p_cidade: cid, p_mes: K.mes });
      await buscarEtiquetas();
      renderCalendario();
    } catch (e) { console.warn("Previsão do tempo:", e); }
  }
  function renderCalendario() {
    const d = K.dados, box = $("#mk-corpo");
    if (!d) return box.replaceChildren(carregandoEl());
    if (d.vazio) return box.replaceChildren(vazio("Ainda não há pedidos do Tableau", mod() ? "Envie os arquivos na aba Enviar dados." : "Quando um moderador enviar os dados do Tableau, o calendário aparece aqui."));
    // 28/11 (pedido do usuário): as cidades num seletor, no lugar dos botões
    const selK = $("#mk-cidade");
    // 009z24: "Todas as cidades" = as cidades da Regras de equipe somadas
    selK.replaceChildren(el("option", { value: "*", text: "Todas as cidades" }), ...d.cidades.map((c) => el("option", { value: c, text: c }))); selK.value = d.cidade;
    selK.closest("label").hidden = d.cidades.length <= 1;
    $("#mk-dados").textContent = `Dados do Tableau até ${d.ultimo_dado ? App.u.dia(d.ultimo_dado) : "—"}${d.clima_em ? ` · previsão do tempo de ${App.u.dt(d.clima_em)}` : d.tem_chave ? "" : " · sem previsão do tempo"}`;
    const hoje = d.hoje, futuros = d.dias.filter((x) => x.futuro), mesNome = new Date(d.mes + "T12:00:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    // 0.5.0: o primeiro quadro é o próximo dia de atenção (de hoje em diante), com o atalho para gerar o planejamento
    const prox = d.dias.find((x) => x.dia >= hoje && x.nivel >= 1);
    const planeja = !d.todas && ["moderador", "monitorador"].includes(papel());
    const card = (v, t) => el("div", { class: "mon-num" }, el("span", { class: "mon-num-val", text: v }), el("span", { class: "meta", text: t }));
    const risco = futuros.filter((x) => x.nivel >= 1);
    const numeros = el("div", { class: "mon-numeros cinco" },
      el("div", { class: "mon-num" }, el("span", { class: "mon-num-val", text: prox ? App.u.dia(prox.dia).slice(0, 5) : "—" }),
        el("span", { class: "meta", text: prox ? `próximo dia de atenção · ${NIVEIS[prox.nivel].toLowerCase()}` : "próximo dia de atenção" }),
        prox && planeja ? el("button", { class: "btn small", type: "button", onclick: () => { K.sel = prox.dia; App.calDia.pedirPlano(); renderCalendario(); } }, "Gerar planejamento") : null),
      card(d.dias.filter((x) => x.nivel >= 1).length, "dias de atenção ou mais no mês"),
      card(d.dias.filter((x) => x.nivel >= 3).length, "dias críticos ou extremos no mês"),
      card(futuros.filter((x) => x.planejado).length, "próximos dias com planejamento"),
      card(risco.filter((x) => !x.planejado).length, "dias de risco sem planejamento"));
    const passados = d.dias.filter((x) => !x.futuro);
    const mudaMes = (n) => { const m = new Date(d.mes + "T12:00:00"); m.setMonth(m.getMonth() + n); K.mes = isoDia(m).slice(0, 8) + "01"; K.sel = null; K.semana = null; recarregarCalendario(); };
    const primeiroDow = (new Date(d.mes + "T12:00:00").getDay() + 6) % 7;   // 0.8.0: a linha começa na segunda
    const vazios = Array.from({ length: primeiroDow }, () => el("span", { class: "mon-dia vazio", "aria-hidden": "true" }));
    // 0.7.0: à esquerda de cada linha, o botão da semana (clicar abre a semana, como o dia)
    const ini0 = somaDia(d.mes.slice(0, 10), -primeiroDow), nLinhas = Math.ceil((primeiroDow + d.dias.length) / 7);
    const botaoSemana = (r) => {
      const ini = somaDia(ini0, 7 * r), fim = somaDia(ini, 6), w = (K.semanas || []).find((z) => z.semana === ini) || {};
      const dias = d.dias.filter((x) => x.dia >= ini && x.dia <= fim), passou = fim < hoje;
      const risco = dias.filter((x) => x.futuro && x.dia >= hoje && x.nivel >= 1 && !x.planejado).length;
      const st = d.todas ? ["", ""] : passou ? [w.trabalhados ? `passou · ${plural(w.trabalhados, "trabalhado", "trabalhados")}` : "passou", ""]
        : w.avisos || w.trabalhados || w.observacao ? [`planejada${w.avisos ? ` · ${plural(w.avisos, "aviso", "avisos")}` : ""}`, "ok"]
        : risco ? [`${plural(risco, "dia de risco", "dias de risco")} sem nada`, "ruim"] : ["sem planejamento", ""];
      const on = K.semana === ini;
      return el("button", { type: "button", class: "mon-semana" + (on ? " on" : "") + (st[1] ? " " + st[1] : ""), "aria-pressed": String(on), disabled: !!d.todas,
        "aria-label": `Semana de ${App.u.dia(ini)} a ${App.u.dia(fim)}${st[0] ? ": " + st[0] : ""}`,
        onclick: () => { K.semana = on ? null : ini; K.sel = null; renderCalendario(); } },
        el("b", { text: `Semana ${ini.slice(8)} a ${fim.slice(8)}/${fim.slice(5, 7)}` }), st[0] ? el("span", { text: st[0] }) : null);
    };
    const cal = el("section", { class: "panel mon-cal" },
      el("div", { class: "mon-cal-cab" },
        el("div", { class: "actions", style: "margin:0" },
          el("button", { class: "btn small", type: "button", "aria-label": "Mês anterior", onclick: () => mudaMes(-1) }, "‹"),
          el("h3", { text: mesNome }),
          el("button", { class: "btn small", type: "button", "aria-label": "Próximo mês", onclick: () => mudaMes(1) }, "›")),
        el("div", { class: "mon-cal-resumo" },
          el("span", { text: `Já aconteceu: ${passados.filter((x) => x.nivel >= 3).length} críticos ou extremos, ${passados.filter((x) => x.nivel === 2).length} altos` }),
          el("span", { text: `Previsão: ${futuros.filter((x) => x.nivel >= 3).length} críticos ou extremos, ${futuros.filter((x) => x.nivel === 1 || x.nivel === 2).length} de atenção ou altos, chuva em ${futuros.filter((x) => x.p_clima > 0).length} ${futuros.filter((x) => x.p_clima > 0).length === 1 ? "dia" : "dias"}` }))),
      el("div", { class: "mon-cal-grade com-semana" },
        el("span", { class: "mon-cal-sem", text: "semana" }), ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map((x) => el("span", { class: "mon-cal-sem", text: x })),
        ...comSemanas([...vazios, ...d.dias.map((x) => {
          const futuro = x.futuro, n = Number(x.dia.slice(8));
          // 28/11 (pedido do usuário): a cor já diz o nível; no dia ficam os ícones do que deu ponto
          const etqs = etiquetasDia(x.dia);   // 0.12.0
          const marcas = marcasDia(x), desenhos = etqs.some((t) => t[0] === "chuva") ? marcas.filter((m) => m[0] !== "chuva") : marcas;
          const res = futuro ? null : resultado(x);
          return el("button", { type: "button", class: `mon-dia ${futuro ? "f" : "p"}${x.nivel}${x.dia === hoje ? " e-hoje" : ""}${K.sel === x.dia ? " on" : ""}${(S.veio && K.piores || []).includes(x.dia) ? " pior-meta" : ""}`,
            "aria-pressed": String(K.sel === x.dia),
            title: [res, ...marcas.map((m) => m[1]), ...etqs.map((t) => t[2]), x.nivel_antigo != null ? `Antes da regra nova: ${NIVEIS[x.nivel_antigo].toLowerCase()}. O nível mudou com a regra nova.` : null].filter(Boolean).join(" · ") || null,
            "aria-label": `${App.u.dia(x.dia)}: ${NIVEIS[x.nivel]}, ${futuro ? (x.dia < hoje ? "dados ainda incompletos, previsão" : "previsão") : "já aconteceu"}${res ? ", " + res.toLowerCase() : ""}${marcas.length ? " · " + marcas.map((m) => m[1]).join(", ") : ""}${etqs.length ? " · " + etqs.map((t) => t[2]).join(", ") : ""}`,
            onclick: () => { K.sel = K.sel === x.dia ? null : x.dia; K.semana = null; renderCalendario(); } },
            el("span", { class: "num", text: n }), x.dia === hoje ? el("span", { class: "niv", text: "Hoje" }) : null,
            res && RES[res] ? el("span", { class: "res " + RES[res], "aria-hidden": "true" }, App.ic(RES[res], { classe: "mon-marca" })) : null,
            desenhos.length ? el("span", { class: "marcas", "aria-hidden": "true" }, desenhos.map((m) => App.ic(m[0], { classe: "mon-marca" }))) : null,
            etqs.length ? el("span", { class: "etqs", "aria-hidden": "true" }, etqs.map((t) => el("span", { class: "mon-etq", text: t[1] }))) : null,
            x.nivel_antigo != null ? el("span", { class: "antigo", "aria-hidden": "true" }, App.ic("historico", { classe: "mon-marca" })) : null);
        })], botaoSemana)),
      el("div", { class: "mon-cal-leg" }, NIVEIS.map((t, i) => el("span", {}, el("i", { class: "f" + i }), t + " (previsão)")),
        el("span", {}, el("i", { class: "p2" }), "cor clara = já aconteceu")),
      el("div", { class: "mon-cal-leg icones" }, MARCAS.map(([ic, t]) => el("span", {}, App.ic(ic, { classe: "mon-marca" }), t)),
        d.dias.some((x) => x.nivel_antigo != null) ? el("span", {}, el("i", { class: "antigo-leg" }, App.ic("historico", { classe: "mon-marca" })), "nível mudou com a regra nova") : null,
        d.dias.some((x) => etiquetasDia(x.dia).some((t) => t[0] === "volta")) ? el("span", { class: "leg-etq" }, el("span", { class: "mon-etq", text: "2 voltam" }), " voltam de restrição no dia") : null),
      el("div", { class: "mon-cal-leg icones" }, el("b", { text: "Dias que já passaram:" }),
        Object.entries(RES).map(([t, ic]) => el("span", { class: "res " + ic }, App.ic(ic, { classe: "mon-marca" }), t.replace(" que a semana passada", "").replace(" à semana passada", ""))),
        el("span", { class: "meta", text: "(contra o mesmo dia da semana passada)" })));
    const partes = [numeros, cal];
    const x = K.sel && d.dias.find((y) => y.dia === K.sel);
    if (x) partes.push(detalheDia(d, x));
    else if (K.semana && !d.todas) partes.push(App.calDia.semana(ctxCal(), d, K.semana));
    if (mod() && !d.tem_chave) partes.push(chaveClima());
    if (!d.todas && ["moderador", "monitorador"].includes(papel())) partes.push(feriadosCidade(d));
    if (mod()) partes.push(metasMes(d));
    box.replaceChildren(...partes);
  }
  // dia que já passou: melhor ou pior que o mesmo dia da semana passada (tempo de entrega e cancelamentos)
  function comparar(v, ref, tolerancia) {
    if (v == null || ref == null) return null;
    return v > ref + tolerancia ? "pior" : v < ref - tolerancia ? "melhor" : "igual";
  }
  function resultado(x) {
    if (x.pedidos == null) return null;
    const t = comparar(x.tempo, x.s_tempo, (x.s_tempo || 0) * 0.05), c = comparar(x.canc_pct, x.s_canc, 0.5);
    const r = [t, c].filter(Boolean);
    if (!r.length) return "Sem comparação";
    return r.includes("pior") && r.includes("melhor") ? "Misto" : r.includes("pior") ? "Pior que a semana passada" : r.includes("melhor") ? "Melhor que a semana passada" : "Igual à semana passada";
  }
  // 28/11 (pedido do usuário): o resultado do dia que passou em ícone, no lugar do texto
  const RES = { "Melhor que a semana passada": "melhor", "Pior que a semana passada": "pior", "Igual à semana passada": "igual", "Misto": "misto" };
  // ícones do dia: [ícone, texto]
  const MARCAS = [["alerta", "crítico ou extremo"], ["chuva", "chuva"], ["tempo", "tempo de entrega pior"], ["cancelado", "mais cancelamentos"],
    ["meta", "fora da meta do mês"], ["feriado", "feriado"], ["aguardando", "demora para associar"], ["tarefa", "planejado"], ["bandeira", "missão de cidade"]];
  function marcasDia(x) {
    const t = Object.fromEntries(MARCAS);
    return [x.nivel >= 3 ? "alerta" : null, x.p_clima > 0 ? "chuva" : null, x.p_tempo > 0 ? "tempo" : null, x.p_canc > 0 ? "cancelado" : null,
      x.p_meta_tempo || x.p_meta_canc ? "meta" : null, x.feriado ? "feriado" : null, x.p_assoc > 0 ? "aguardando" : null,
      x.planejado ? "tarefa" : null, (x.plano?.acoes || []).includes("missao") ? "bandeira" : null].filter(Boolean).map((k) => [k, t[k]]);
  }
  // 009z24: feriados municipais da cidade (os nacionais o banco calcula; os estaduais vêm prontos)
  function feriadosCidade(d) {
    const box = el("details", { class: "panel mon-dia-det mon-metas", id: "mk-feriados" }, el("summary", { text: `Feriados de ${d.cidade}` }));
    const lista = el("ul", { class: "mon-feriados" }, el("li", { class: "meta", text: "Carregando…" }));
    const dia = el("input", { type: "date", required: true }), nome = el("input", { maxlength: 80, required: true, placeholder: "Ex.: Aniversário da cidade" });
    const todo = el("input", { type: "checkbox", checked: true });
    const carregar = async () => {
      try {
        const fs = await rpc("feriados_da_cidade", { p_cidade: d.cidade });
        lista.replaceChildren(...(fs.length ? fs.map((f) => el("li", {},
          el("b", { text: f.mes_dia ? `${f.mes_dia.slice(3)}/${f.mes_dia.slice(0, 2)}` : App.u.dia(f.dia) }), " ", f.nome,
          el("span", { class: "meta", text: f.estadual ? " · estadual" : f.mes_dia ? " · todo ano" : " · só neste ano" }),
          f.estadual ? null : el("button", { class: "btn link", type: "button", onclick: async () => {
            try { await rpc("excluir_feriado", { p_id: f.id }); toast("Feriado tirado."); await recarregarCalendario(); } catch (err) { toast(msgErro(err)); }
          } }, "Tirar"))) : [el("li", { class: "meta", text: "Nenhum feriado municipal cadastrado." })]));
      } catch (err) { lista.replaceChildren(el("li", { class: "meta", text: msgErro(err) })); }
    };
    box.addEventListener("toggle", () => { if (box.open) carregar(); }, { once: true });
    box.append(el("p", { class: "meta", text: "Os feriados nacionais (inclusive Carnaval, Sexta-feira Santa e Corpus Christi) e os do estado já entram sozinhos. Aqui vão os da cidade. Dia de feriado soma 1 ponto." }),
      lista,
      el("form", { onsubmit: async (e) => {
        e.preventDefault();
        try { await rpc("salvar_feriado", { p_cidade: d.cidade, p_dia: dia.value, p_nome: nome.value, p_todo_ano: todo.checked });
          toast("Feriado salvo."); await recarregarCalendario(); }
        catch (err) { toast(msgErro(err)); }
      } },
        el("div", { class: "linha" }, el("label", {}, "Dia", dia), el("label", {}, "Nome", nome)),
        el("label", {}, todo, " Repete todo ano"),
        el("div", { class: "actions" }, el("button", { class: "btn primary", type: "submit" }, "Salvar feriado"))));
    return box;
  }
  // 009z24: metas do mês (planilha da empresa), só o moderador muda
  function metasMes(d) {
    const mes = d.mes, m = (d.dias.find((x) => x.meta_tempo != null || x.meta_canc != null)) || {};
    // 30/11 (009z30): cada cidade tem a meta dela; sem meta própria, vale a geral; "Todas as cidades" muda a geral
    const daCidade = !d.todas && !!m.meta_cidade;
    const salvar = async (tp, cc, en, msg) => {
      try { await rpc("salvar_meta_mes", { p_mes: mes, p_tempo_pct: tp, p_canc_pct: cc, p_cidade: d.todas ? null : d.cidade, p_entregas: en });
        toast(msg); await recarregarCalendario(); }
      catch (err) { toast(msgErro(err)); }
    };
    const tempo = el("input", { type: "number", min: 0, max: 100, step: "0.01", value: m.meta_tempo ?? "" });
    const canc = el("input", { type: "number", min: 0, max: 100, step: "0.01", value: m.meta_canc ?? "" });
    // 009z39: meta de entregas do mês (a da cidade não cai na geral)
    const ment = d.dias.find((x) => x.meta_entregas != null) || {};
    const entregas = el("input", { type: "number", min: 0, step: "1", value: ment.meta_entregas ?? "" });
    const nome = new Date(mes + "T12:00:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    return el("details", { class: "panel mon-dia-det mon-metas", id: "mk-metas" },
      el("summary", { text: d.todas ? `Meta geral de ${nome}` : `Metas de ${d.cidade} em ${nome}` }),
      el("p", { class: "meta", text: d.todas
        ? "Meta geral da empresa: vale para Todas as cidades e para a cidade que não tem meta própria no mês."
        : daCidade ? "Meta própria da cidade neste mês." : "Esta cidade não tem meta própria neste mês: vale a meta geral. Salvar aqui cria a meta da cidade." }),
      el("p", { class: "meta", text: "Cada dia ganha 1 ponto se a % de entregas em até 30 min ficar abaixo da meta e 1 se os cancelamentos passarem da meta. Dia que ainda vai acontecer conta pelo mesmo dia da semana mais recente com dados." }),
      el("form", { onsubmit: (e) => { e.preventDefault();
        salvar(tempo.value === "" ? null : Number(tempo.value), canc.value === "" ? null : Number(canc.value), entregas.value === "" ? null : Math.round(Number(entregas.value)), "Metas salvas."); } },
        el("div", { class: "linha" }, el("label", {}, "Entregas em até 30 min (%)", tempo), el("label", {}, "Cancelamentos (%)", canc), el("label", {}, "Entregas no mês", entregas)),
        el("div", { class: "actions" }, el("button", { class: "btn primary", type: "submit" }, "Salvar metas"),
          daCidade ? el("button", { class: "btn", type: "button", onclick: () => salvar(null, null, null, "A cidade passa a usar a meta geral.") }, "Usar a meta geral") : null)));
  }
  // 0.5.0: o detalhe do dia, os quadros de planejar e o resumo moram em js/calendario-dia.js (App.calDia)
  const ctxCal = () => ({ K, rpc, papel, mod, n1, DIAS, NIVEIS, comparar, difTxt, celRes, recarregar: recarregarCalendario, render: renderCalendario,
    fechar: () => { K.sel = null; K.semana = null; renderCalendario(); },
    // 0.12.0: chuva por hora do dia e "Ver DD/MM" (dia parecido)
    horasClima: (dia) => K.etiquetas?.dias?.[dia]?.horas || [], faixasChuva,
    verDia: async (dia) => { K.mes = dia.slice(0, 8) + "01"; K.sel = dia; K.semana = null; await recarregarCalendario();
      $("#cd-dia")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); } });
  function detalheDia(d, x) { return App.calDia.detalhe(ctxCal(), d, x); }
  // 0.7.0: as células da grade em linhas de 7, cada linha começando pelo botão da semana
  function comSemanas(celulas, botao) {
    const r = [];
    for (let i = 0; i < celulas.length; i += 7) r.push(botao(i / 7), ...celulas.slice(i, i + 7));
    return r;
  }
  const difTxt = (v, un) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${n1(Math.abs(v), Math.abs(v) >= 10 || un === "" ? 0 : 1)}${un}`);
  const celRes = (txt, r) => el("td", {}, r ? el("b", { class: r === "pior" ? "mon-cor-bad" : r === "melhor" ? "mon-cor-ok" : "", text: r[0].toUpperCase() + r.slice(1) }) : null,
    txt ? el("span", { class: "meta mon-sub", text: txt }) : null);
  function chaveClima() {
    const inp = el("input", { class: "mono", autocomplete: "off", spellcheck: "false", placeholder: "Chave da API" });
    return el("form", { class: "panel mon-dia-det", onsubmit: async (e) => {
      e.preventDefault();
      try { await rpc("salvar_chave_clima", { p_chave: inp.value.trim() }); toast("Chave salva. A previsão aparece em seguida."); await recarregarCalendario(); }
      catch (err) { toast(msgErro(err)); }
    } }, el("h4", { text: "Previsão do tempo" }),
      el("p", { class: "meta", text: "Cole a chave do OpenWeatherMap (openweathermap.org, em API keys). Ela fica guardada no banco e só é lida por quem é da equipe." }),
      el("div", { class: "linha", style: "display:flex;gap:8px;flex-wrap:wrap" }, inp, el("button", { class: "btn primary", type: "submit" }, "Salvar chave")));
  }

  // 009z34: a tela inicial abre a aba Cidade já na cidade escolhida
  // 0.10.0 (spec B4): quem vem da tela inicial abre no mesmo período, no modo do mapa certo, com as horas marcadas
  const abrirCidade = (cid, o = {}) => { if (cid) App.cidadeMon.set(cid); C.porEspera = false; C.buscaLoja = ""; App.origem.limpar();
    C.dados = null; C.cel = null;
    if (o.de) { C.f.de = o.de; C.f.ate = o.ate || ""; const de = $("#mc-de"), ate = $("#mc-ate"); if (de) de.value = o.de; if (ate) ate.value = o.ate || ""; }
    if (o.modo) C.modo = o.modo;
    C.horasMarca = o.horas || null;
    C.buscaLoja = o.loja || "";   // 0.11.3: vindo de Parceiros, a loja já procurada no ranking
    C.destaque = o.motivo || (o.modo === "cancelamentos" ? "sem_entregador" : null);
    if (location.hash !== "#monitoramento/cidade") location.hash = "#monitoramento/cidade"; };
  // 009z39: a tela inicial abre o Calendário da cidade, já no dia clicado
  // 0.10.0: quem vem da tela inicial abre na cidade, nos últimos 7 dias e no filtro certo
  const abrirEntregadores = (cid, modo) => { Object.assign(E.filtros, { cidade: cid && cid !== "*" ? cid : "", dias: 7, modo: modo || "pesa", busca: "" }); E.limite = 10; E.aberto = null; E.detalhe = {}; E.dados = null;
    const dsel = $("#me-dias"); if (dsel) dsel.value = "7";
    if (location.hash !== "#monitoramento/entregadores") location.hash = "#monitoramento/entregadores"; else recarregar(); };
  // 0.10.0 (spec B5): vindo da meta do mês, os dias que mais puxaram a meta para baixo ficam marcados
  const abrirCalendario = (cid, dia, o = {}) => { K.cidade = cid || ""; K.mes = (dia || o.mes) ? (dia || o.mes).slice(0, 8) + "01" : null; K.sel = dia || null; K.dados = null;
    K.piores = o.piores || null; location.hash = "#calendario/mes"; };
  App.monitoramento = { E, carregar, render, abrirCidade, abrirCalendario, abrirEntregadores, marcasDia };
  App.modulo({
    id: "monitoramento", nome: "Monitoramento",
    acesso: () => !!papel(),
    abas: [{ id: "entregadores", nome: "Entregadores", secao: "v-mon-entregadores" },
           { id: "parceiros", nome: "Parceiros", secao: "v-pa-sem" },
           { id: "cidade", nome: "Cidade", secao: "v-mon-cidade" },
           { id: "atrasados", nome: "Pedidos atrasados", secao: "v-bq-pedidos", oculta: true, dono: "entregadores" },
           // 009z18b (pedido do usuário): "Enviar dados" é o botão do canto do título, como no desenho, e não uma aba
           { id: "enviar", nome: "Enviar dados", secao: "v-mon-enviar", pode: mod, oculta: true }],
    padrao: () => "entregadores",
    async carregar(aba) {
      if (aba === "enviar") return;
      if (aba === "parceiros") return App.semChamar?.carregar();
      if (aba === "cidade") return carregarCidade();
      if (aba === "atrasados") {
        const B = App.bloqueios?.B;   // as cidades da janela de registrar vêm das regras das Restrições
        return Promise.all([App.pedidos.carregar(), B && !B.regras ? rpc("regras_bloqueio").then((d) => { B.regras = d; B.regrasEm = Date.now(); }) : null]);
      }
      return carregar();
    },
    render(aba) {
      document.querySelectorAll("[data-mon-enviar]").forEach((b) => (b.hidden = !mod()));
      if (aba === "enviar") App.pedidos.renderImportar();
      else if (aba === "parceiros") App.semChamar?.render();
      else if (aba === "cidade") renderCidade();
      else if (aba === "atrasados") App.pedidos.render();
      else render();
    },
  });
  // 0.10.1e (pedido do usuário): o Calendário saiu das abas do Monitoramento para um item próprio do menu, com o mesmo
  // acesso. O código e a seção (v-mon-calendario) continuam aqui; #monitoramento/calendario leva para cá (js/base.js).
  App.modulo({
    id: "calendario", nome: "Calendário",
    acesso: () => !!papel(),
    abas: [{ id: "mes", nome: "Calendário", secao: "v-mon-calendario" },
           { id: "resumo", nome: "Resumo da semana", secao: "v-cal-resumo", oculta: true, dono: "mes" }],   // 0.12.0 (js/resumo-semana.js)
    padrao: () => "mes",
    carregar: (aba) => (aba === "resumo" ? App.resumoSemana.carregar() : carregarCalendario()),
    render(aba) {
      if (aba === "resumo") return App.resumoSemana.render();
      document.querySelectorAll("[data-mon-enviar]").forEach((b) => (b.hidden = !mod()));
      renderCalendario();
    },
  });
})();
