// Módulo "Financeiro" (009b, prévia da 011): o que é pago ao entregador fora da corrida normal.
// - Registrar adicional (registrar_adicional): adicional = valor combinado (total) − valor da entrega.
// - Pendentes (009k: no topo de Lançamentos): o que EU registrei e ainda não foi lançado no sistema (adicionais e ajustes de bairro).
//   Qualquer pessoa pode marcar como lançado (marcar_lancado).
// - Lançamentos: lista com filtros + números (resumo_financeiro) e CSV.
// - Acordos (009d): acordos fechados com parceiros; vencidos ficam na tela inicial de todos até o ajuste (App.ajustarAcordo).
(() => {
  "use strict";
  const App = window.App;
  const { $, el, dt, toast, vazio, carregandoEl, rpc, msgErro, tabela, barras, baixarCSV } = App.u;
  const S = App.S;
  const G = { acordos: null, cidades: null, meus: null, pend: null, lista: null, resumo: null, erro: null, confirmar: {} };
  const brl = (v) => (v == null ? "—" : "R$ " + Number(v).toFixed(2).replace(".", ","));
  const valor = (s) => { const t = String(s || "").replace(/[^\d,.-]/g, ""); if (!t) return null; const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); return Number.isFinite(n) ? n : NaN; };
  const TIPO = { adicional: "Adicional", ajuste_bairro: "Ajuste de bairro" };
  const ORIGEM = { qd: "QD", outros: "Outros" };

  // ---------- registrar adicional ----------
  const form = $("#fi-form"), erro = $("#fi-erro");
  const radio = (nome) => form.querySelector(`input[name="${nome}"]:checked`)?.value || null;
  $("#fi-id").addEventListener("input", (e) => { e.target.value = e.target.value.replace(/[^A-Za-z0-9]/g, ""); procurarDono(); });
  // 009u (A4): ao digitar o ID, diz de quem é (nome e cidade da ficha) ou avisa que não há ficha
  let donoTimer = 0, dono = null;
  function procurarDono() {
    clearTimeout(donoTimer);
    const id = $("#fi-id").value.trim(), linha = $("#fi-quem");
    dono = null;
    if (id.length < 4) { linha.replaceChildren(); return; }
    donoTimer = setTimeout(async () => {
      let r = null;
      try { r = await rpc("quem_e", { p_id_app: id }); } catch (_) { linha.replaceChildren(); return; }   // banco sem a 009u
      if ($("#fi-id").value.trim() !== id) return;
      dono = r;
      // 0.1.0: o nome não é pedido: o banco completa pela ficha ou pelo Tableau
      linha.replaceChildren(r?.nome
        ? el("span", { text: `${r.nome}${r.cidade ? " · " + r.cidade : ""}` })
        : el("span", { text: "ID novo: dá para registrar só com ele." }));
    }, 350);
  }
  form.addEventListener("input", () => { erro.hidden = true; renderPrevia(); });
  form.addEventListener("reset", () => { erro.hidden = true; dono = null; $("#fi-quem").replaceChildren(); setTimeout(() => { renderPrevia(); $("#fi-id").focus(); }); });
  // adicional rápido: combinado = entrega + x
  $("#fi-rapidos").replaceChildren(el("span", { class: "meta", text: "Adicional rápido:" }), ...[2, 3, 5, 10].map((x) =>
    el("button", { class: "chip", type: "button", onclick: () => {
      const e = valor($("#fi-entrega").value);
      if (e == null || Number.isNaN(e)) { $("#fi-entrega").focus(); return toast("Preencha primeiro o valor da entrega."); }
      $("#fi-combinado").value = (e + x).toFixed(2).replace(".", ","); renderPrevia();
    } }, `+ R$ ${x}`)));
  function renderPrevia() {
    const e = valor($("#fi-entrega").value), p = valor($("#fi-valor-pedido").value), c = valor($("#fi-combinado").value);
    const box = $("#fi-previa");
    if (e == null || c == null || Number.isNaN(e) || Number.isNaN(c)) return box.replaceChildren();
    const ad = Math.round((c - e) * 100) / 100;
    box.replaceChildren(el("div", { class: "fe-total" + (ad <= 0 ? " negativo" : "") },
      el("span", { text: "Adicional para o entregador" }), el("strong", { text: brl(Math.max(ad, 0)) }),
      ad > 0 && p > 0 ? el("span", { class: "meta", text: `${((ad / p) * 100).toFixed(1).replace(".", ",")}% do valor do pedido` }) : null,
      ad <= 0 ? el("p", { class: "warn-msg", text: "O valor combinado precisa ser maior que o valor da entrega." }) : null));
  }
  // ---------- 0.1.0: o que registrar (Adicional combinado | Bairro cobrado errado) ----------
  G.modo = "adicional";
  const AJ = () => App.ferramentas;
  function setModo(m) {
    G.modo = m === "ajuste" ? "ajuste" : "adicional";
    document.querySelectorAll("[data-fi-modo]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.fiModo === G.modo)));
    document.querySelectorAll("[data-fi-so]").forEach((x) => (x.hidden = x.dataset.fiSo !== G.modo));
    $("#fi-enviar").textContent = G.modo === "ajuste" ? "Registrar ajuste" : "Registrar adicional";
    $("#fi-sub").textContent = G.modo === "ajuste"
      ? "O cliente informou um bairro e a entrega terminou em outro: o entregador recebe a diferença. É o mesmo registro da Calculadora de bairro."
      : "O que foi combinado com o entregador além do valor da entrega. O adicional é o valor combinado menos o valor da entrega. Só o ID é obrigatório: o nome vem da ficha ou do Tableau.";
    erro.hidden = true; $("#fi-repetido").hidden = true;
    if (G.modo === "ajuste") AJ()?.tarifas().then(() => renderAjuste()).catch(() => {});
    renderAjuste();
  }
  document.querySelectorAll("[data-fi-modo]").forEach((b) => b.addEventListener("click", () => setModo(b.dataset.fiModo)));
  const ajCalc = () => { const c = $("#fi-aj-cidade").value; return { c, ...(AJ()?.calcular(c, $("#fi-aj-informado").value, $("#fi-aj-real").value) || {}) }; };
  function renderAjuste() {
    if (G.modo !== "ajuste") return;
    const F = AJ(), sel = $("#fi-aj-cidade"), cids = F?.cidadesComBairros() || [];
    if (sel.options.length !== cids.length + 1) {
      const a = sel.value;
      sel.replaceChildren(el("option", { value: "", text: cids.length ? "Escolha a cidade" : "Carregando as cidades…" }), ...cids.map((c) => el("option", { value: c, text: c })));
      sel.value = a || (cids.length === 1 ? cids[0] : "");
    }
    const dl = $("#fi-bairros"), lista = F?.bairrosDa(sel.value) || [];
    if (dl.dataset.cidade !== sel.value || dl.options.length !== lista.length) {
      dl.dataset.cidade = sel.value;
      dl.replaceChildren(...lista.map((b) => el("option", { value: b.nome, label: `${brl(b.recebe)} para o entregador` })));
    }
    const { c, bi, br, dif } = ajCalc(), box = $("#fi-aj-resultado");
    if (!c || !bi || !br) return box.replaceChildren();
    const iguais = bi.id === br.id;
    box.replaceChildren(el("div", { class: "fe-total" + (dif < 0 ? " negativo" : "") },
      el("span", { text: iguais ? "Os dois bairros são iguais: não há ajuste." : `${bi.nome} (${brl(bi.recebe)}) → ${br.nome} (${brl(br.recebe)})` }),
      iguais ? null : el("span", { text: "Ajuste para o entregador" }), iguais ? null : el("strong", { text: brl(Math.max(dif, 0)) }),
      dif < 0 ? el("p", { class: "warn-msg", text: `O bairro real paga menos (${brl(dif)}). O ajuste fica zero; confira os bairros.` }) : null));
  }
  ["#fi-aj-informado", "#fi-aj-real"].forEach((x) => $(x).addEventListener("input", renderAjuste));
  const ajConsulta = AJ()?.consulta(() => $("#fi-aj-cidade").value, "fi-bairros");   // 0.1.0: ver só o valor de um bairro
  if (ajConsulta) $("#fi-aj-consulta").replaceChildren(ajConsulta);
  $("#fi-aj-cidade").addEventListener("change", () => { $("#fi-aj-informado").value = ""; $("#fi-aj-real").value = ""; renderAjuste(); ajConsulta?.atualizar(); });
  $("#fi-lancado").addEventListener("change", () => { $("#fi-pedido-req").hidden = $("#fi-lancado").checked; });
  async function enviarAjuste(falha, confirmar) {
    const { c, bi, br } = ajCalc(), repetido = $("#fi-repetido");
    if (!c) return falha("Escolha a cidade.");
    if (!bi || !br) return falha("Escolha os dois bairros da lista.");
    const btn = $("#fi-enviar");
    btn.disabled = true;
    try {
      const r = await AJ().registrarAjuste({ cidade: c, bi, br, id: $("#fi-id").value.trim(), origem: radio("fi-origem"), lancado: $("#fi-lancado").checked,
        pedido: $("#fi-pedido").value.trim(), motivo: $("#fi-aj-motivo").value, confirmar });
      if (r?.precisa_confirmar) {
        repetido.hidden = false;
        return repetido.replaceChildren(el("p", { style: "margin:0", text: r.texto }),
          el("div", { class: "actions" },
            el("button", { class: "btn primary small", type: "button", onclick: () => { confirmarRepetido = true; form.requestSubmit(); } }, "Registrar mesmo assim"),
            el("button", { class: "btn small", type: "button", onclick: () => { repetido.hidden = true; } }, "Não registrar")));
      }
      toast(r.lancado ? `Ajuste de ${brl(r.valor)} registrado.` : `Ajuste de ${brl(r.valor)} registrado. Ficou nos pendentes (em Lançamentos) até ser lançado.`);
      form.reset(); App.carregar();
    } catch (err) { falha(msgErro(err)); } finally { btn.disabled = false; }
  }
  // o "Registrar adicional" da tela inicial (e quem mais quiser) abre já numa das duas opções, com o que se sabe
  App.financeiro = {
    abrirAdicional(tipo, dados = {}) {
      G.abrir = { tipo: tipo === "ajuste" ? "ajuste" : "adicional", ...dados, tentativas: 0 };
      if (location.hash === "#financeiro/adicional") aplicarAbrir(); else location.hash = "#financeiro/adicional";
    },
  };
  function aplicarAbrir() {
    const a = G.abrir; if (!a) return;
    setModo(a.tipo);
    if (a.id) { $("#fi-id").value = String(a.id).replace(/[^A-Za-z0-9]/g, ""); procurarDono(); }
    const sel = a.tipo === "ajuste" ? $("#fi-aj-cidade") : $("#fi-cidade");
    if (a.cidade) { const op = [...sel.options].find((o) => o.value === a.cidade); if (op) sel.value = a.cidade; else if (a.tentativas++ < 10) { setTimeout(aplicarAbrir, 300); return; } }
    if (a.tipo === "ajuste") renderAjuste();
    G.abrir = null;
  }
  // 009x3 (A8-04): adicional igual a um já registrado (mesmo ID e pedido, ou mesmo ID e valor no dia) pergunta antes
  let confirmarRepetido = false;
  form.addEventListener("reset", () => { confirmarRepetido = false; $("#fi-repetido").hidden = true; $("#fi-pedido-req").hidden = false; setTimeout(renderAjuste); });
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    erro.hidden = true;
    const repetido = $("#fi-repetido"), confirmar = confirmarRepetido;
    confirmarRepetido = false; repetido.hidden = true;
    const falha = (t) => { erro.textContent = t; erro.hidden = false; };
    if ($("#fi-id").value.trim().length < 4) return falha("Digite o ID do entregador.");
    if (!radio("fi-origem")) return falha("Escolha de onde veio o pedido (QD ou outros).");
    if (!$("#fi-lancado").checked && !$("#fi-pedido").value.trim()) { $("#fi-pedido").focus(); return falha("Preencha o código do pedido: o valor ainda não foi lançado no sistema."); }
    if (G.modo === "ajuste") return enviarAjuste(falha, confirmar);
    const e = valor($("#fi-entrega").value), p = valor($("#fi-valor-pedido").value), c = valor($("#fi-combinado").value);
    if (!radio("fi-mercado")) return falha("Diga se o pedido é de mercado.");
    if (!$("#fi-motivo").value) return falha("Escolha o motivo do adicional.");
    if ([e, p, c].some((x) => x == null || Number.isNaN(x))) return falha("Preencha o valor da entrega, o valor do pedido e o valor combinado.");
    const btn = $("#fi-enviar");
    btn.disabled = true;
    try {
      const r = await rpc("registrar_adicional", { p_cidade: $("#fi-cidade").value || null, p_id_app: $("#fi-id").value.trim(), p_nome: null,
        p_origem: radio("fi-origem"), p_mercado: radio("fi-mercado") === "sim", p_motivo: $("#fi-motivo").value,
        p_valor_entrega: e, p_valor_pedido: p, p_valor_combinado: c, p_lancado: $("#fi-lancado").checked,
        p_pedido: $("#fi-pedido").value.trim() || null, p_observacao: $("#fi-obs").value.trim() || null, ...(confirmar ? { p_confirmar: true } : {}) });
      if (r?.precisa_confirmar) {
        repetido.hidden = false;
        return repetido.replaceChildren(el("p", { style: "margin:0", text: r.texto }),
          el("div", { class: "actions" },
            el("button", { class: "btn primary small", type: "button", onclick: () => { confirmarRepetido = true; form.requestSubmit(); } }, "Registrar mesmo assim"),
            el("button", { class: "btn small", type: "button", onclick: () => { repetido.hidden = true; } }, "Não registrar")));
      }
      toast(r.lancado ? `Adicional de ${brl(r.valor)} registrado.` : `Adicional de ${brl(r.valor)} registrado. Ficou nos pendentes (em Lançamentos) até ser lançado.`);
      form.reset();
      App.carregar();
    } catch (err) { falha(msgErro(err)); } finally { btn.disabled = false; }
  });

  const descricao = (l) => l.tipo === "ajuste_bairro" ? `${l.bairro_informado} → ${l.bairro_real}` : `${l.motivo || "Adicional"}${l.mercado ? " · mercado" : ""} · pedido ${brl(l.valor_pedido)}`;
  function botaoLancar(l) {
    return el("button", { class: "btn small" + (l.lancado ? " quiet" : " primary"), type: "button", onclick: async (e) => {
      const bt = e.currentTarget; bt.disabled = true;
      try { await rpc("marcar_lancado", { p_id: l.id, p_lancado: !l.lancado }); toast(l.lancado ? "Voltou para pendente." : "Marcado como lançado."); App.carregar(); }
      catch (err) { bt.disabled = false; toast(msgErro(err)); }
    } }, l.lancado ? "Desfazer lançado" : "Marcar como lançado");
  }
  // 009z4 (A16-05): mensagem ao entregador quando o lançamento já foi feito
  function botaoMensagem(l) {
    if (!l.lancado || !App.mensagens) return null;
    return el("button", { class: "btn small", type: "button", onclick: () => App.mensagens.abrir(l.tipo === "ajuste_bairro" ? "ajuste_bairro" : "adicional_lancado", {
      nome: App.mensagens.primeiroNome(l.nome_entregador) || "", valor: brl(l.valor), pedido: l.pedido || "[código do pedido]",
      bairro_informado: l.bairro_informado || "", bairro_real: l.bairro_real || "", cidade: l.cidade || "" }) }, "Mensagem");
  }
  function botaoApagar(l) {
    if (!(l.meu || S.me?.papel === "moderador" || S.me?.papel_bloqueios === "moderador")) return null;
    if (!G.confirmar[l.id]) return el("button", { class: "btn quiet small", type: "button", onclick: () => { G.confirmar[l.id] = true; App.render(); } }, "Apagar");
    return el("span", {}, el("button", { class: "btn danger small", type: "button", onclick: async (e) => {
      const bt = e.currentTarget; bt.disabled = true;
      try { await rpc("excluir_lancamento", { p_id: l.id }); delete G.confirmar[l.id]; toast("Registro apagado."); App.carregar(); }
      catch (err) { bt.disabled = false; toast(msgErro(err)); }
    } }, "Confirmar"), el("button", { class: "btn link", type: "button", onclick: () => { delete G.confirmar[l.id]; App.render(); } }, "Cancelar"));
  }
  const cartao = (l, acoes = true) => el("article", { class: "card fin-card" + (l.lancado ? "" : " pendente") },
    el("div", { class: "head" },
      el("span", { class: "name" }, el("strong", { text: brl(l.valor) }), el("span", { class: "tag", text: TIPO[l.tipo] }),
        l.lancado ? el("span", { class: "pill aprovado", text: "Lançado" }) : el("span", { class: "pill aguardando_analise", text: "Não lançado" })),
      el("span", { class: "meta", text: dt(l.criado_em) })),
    el("div", {}, App.abrirFicha ? el("button", { class: "link-ficha", type: "button", onclick: () => App.abrirFicha(l.id_app) }, l.nome_entregador || "sem nome") : l.nome_entregador,
      " ", el("span", { class: "mono meta", text: l.id_app }), el("span", { class: "meta", text: ` · ${l.cidade || "sem cidade"} · ${ORIGEM[l.origem]}` })),
    el("div", { class: "meta", text: descricao(l) + (l.pedido ? ` · código do pedido ${l.pedido}` : "") + (l.observacao ? ` · ${l.observacao}` : "") }),
    l.lancado ? el("div", { class: "meta", text: `Lançado por ${l.lancado_por_nome || "—"} em ${dt(l.lancado_em)}` }) : null,
    acoes || l.lancado ? el("div", { class: "actions" }, acoes ? botaoLancar(l) : null, botaoMensagem(l), acoes ? botaoApagar(l) : null) : null);

  function renderAdicional() {
    App.atalhoPendentes?.();
    if (G.abrir) aplicarAbrir();
    const sel = $("#fi-cidade"), cids = G.cidades || [];
    if (sel.options.length !== cids.length + 1) {
      const atual = sel.value;
      sel.replaceChildren(el("option", { value: "", text: "Usar a cidade da ficha" }), ...cids.map((c) => el("option", { value: c, text: c })));
      sel.value = atual;
    }
    renderPrevia(); renderAjuste();
    const box = $("#fi-meus");
    if (!G.meus) return box.replaceChildren(carregandoEl());
    box.replaceChildren(...(G.meus.length ? G.meus.map((l) => cartao(l, !l.lancado)) : [vazio("Nada registrado nos últimos 7 dias", "Seus adicionais e ajustes aparecem aqui.")]));
  }
  function renderPendentes() {
    const box = $("#fi-pend-lista");
    // 009x (A3-05): enquanto carrega, a caixa já fica numa linha só (antes ela abria grande e encolhia, e a tela pulava)
    if (!G.pend) { $("#fi-pend-box")?.classList.add("vazia"); return box.replaceChildren(G.erro ? vazio(G.erro) : el("p", { class: "meta nada-pend", text: "Conferindo os seus pendentes…" })); }
    const total = G.pend.reduce((s, l) => s + Number(l.valor), 0);
    box.replaceChildren(...(G.pend.length
      ? [el("p", { class: "meta", text: `${G.pend.length} pendente(s), ${brl(total)} no total.` }), ...G.pend.map((l) => cartao(l))]
      : [el("p", { class: "nada-pend", icone: "ok" }, "Nada pendente: tudo o que você registrou já foi lançado no sistema.")]));
    $("#fi-pend-box")?.classList.toggle("vazia", !G.pend.length);  // 009k: sem pendentes, a caixa fica numa linha só
  }
  // ---------- lançamentos e números ----------
  ["#fi-l-dias", "#fi-l-cidade", "#fi-l-tipo"].forEach((s) => $(s).addEventListener("change", () => { G.lista = null; G.resumo = null; App.render(); App.carregar(); }));
  $("#fi-l-csv").addEventListener("click", () => {
    if (!G.lista) return;
    baixarCSV("financeiro", ["data", "tipo", "id_entregador", "nome", "cidade", "origem", "mercado", "motivo", "pedido", "bairro_informado", "bairro_real",
      "recebe_informado", "recebe_real", "valor_entrega", "valor_pedido", "valor_combinado", "valor", "lancado", "lancado_por", "lancado_em", "registrado_por", "observacao"],
    G.lista.map((l) => [l.criado_em, TIPO[l.tipo], l.id_app, l.nome_entregador, l.cidade, ORIGEM[l.origem], l.mercado == null ? "" : l.mercado ? "sim" : "não", l.motivo, l.pedido,
      l.bairro_informado, l.bairro_real, l.recebe_informado, l.recebe_real, l.valor_entrega, l.valor_pedido, l.valor_combinado, l.valor,
      l.lancado ? "sim" : "não", l.lancado_por_nome, l.lancado_em, l.registrado_por_nome, l.observacao]));
  });
  function renderLancamentos() {
    const R = G.resumo, sel = $("#fi-l-cidade");
    const cids = G.cidades || [];
    if (sel.options.length !== cids.length + 1) { const a = sel.value; sel.replaceChildren(el("option", { value: "", text: "Todas as cidades" }), ...cids.map((c) => el("option", { value: c, text: c }))); sel.value = a; }
    const tile = (k, v, d, cls = "") => el("div", { class: "tile " + cls }, el("div", { class: "k", text: k }), el("div", { class: "v", text: v }), d ? el("div", { class: "d", text: d }) : null);
    $("#fi-l-tiles").replaceChildren(...(R ? [
      tile("Total pago a mais", brl(R.total), `${R.n} registro(s)`),
      tile("Adicionais", brl(R.adicionais.total), `${R.adicionais.n} · pedidos somam ${brl(R.adicionais.pedidos)}`),
      tile("Ajustes de bairro", brl(R.ajustes.total), `${R.ajustes.n} registro(s)`),
      tile("Ainda não lançados", brl(R.pendentes.total), `${R.pendentes.n} registro(s)`, R.pendentes.n ? "hl" : "good"),
    ] : [carregandoEl()]));
    const painel = (titulo, ...c) => el("div", { class: "panel" }, el("h3", { text: titulo }), ...c);
    $("#fi-l-graficos").replaceChildren(...(R ? [
      painel("Por cidade", ...barras(R.por_cidade.map((x) => ({ rotulo: x.cidade, qtd: Number(x.total), extra: `${brl(x.total)} · ${x.n}` })), "var(--accent)", "Nada no período.")),
      painel("Motivos dos adicionais", ...barras(R.por_motivo.map((x) => ({ rotulo: x.motivo || "—", qtd: Number(x.total), extra: `${brl(x.total)} · ${x.n}` })), "var(--warn)", "Nenhum adicional no período.")),
      painel("Por tamanho do pedido (adicionais)", ...barras(R.faixas_pedido.map((x) => ({ rotulo: x.faixa, qtd: Number(x.total),
        extra: `${brl(x.total)} · ${x.n}${x.pct_pedido != null ? ` · ${String(x.pct_pedido).replace(".", ",")}% do pedido` : ""}` })), "var(--jade)", "Nenhum adicional no período.")),
      painel("Origem e mercado",
        ...barras(R.por_origem.map((x) => ({ rotulo: ORIGEM[x.origem] || x.origem, qtd: Number(x.total), extra: `${brl(x.total)} · ${x.n}` })), "var(--ok)", "Nada no período."),
        el("p", { class: "meta", text: `Adicionais de mercado: ${brl(R.mercado.sim.total)} (${R.mercado.sim.n}) · fora de mercado: ${brl(R.mercado.nao.total)} (${R.mercado.nao.n})` })),
      painel("Bairros mais trocados (ajustes)", R.pares_bairros.length ? el("ol", { class: "lista-num" }, R.pares_bairros.map((x) =>
        el("li", {}, `${x.informado} → ${x.real}`, el("span", { class: "meta", text: ` · ${x.cidade} · ${x.n}× · ${brl(x.total)}` })))) : el("p", { class: "meta", text: "Nenhum ajuste no período." })),
      painel("Quem registrou", ...barras(R.por_pessoa.map((x) => ({ rotulo: x.nome, qtd: Number(x.total), extra: `${brl(x.total)} · ${x.n}` })), "var(--muted)", "Nada no período.")),
    ] : []));
    const t = $("#fi-l-tabela");
    if (!G.lista) return t.replaceChildren(...tabela([["Data"]], [], G.erro || "Carregando…"));
    t.replaceChildren(...tabela([["Data"], ["Tipo"], ["Entregador"], ["Cidade"], ["Detalhe"], ["Valor", 1], ["Lançado"], [""]],
      G.lista.map((l) => el("tr", {},
        el("td", { class: "nowrap-data", text: dt(l.criado_em) }), el("td", { text: TIPO[l.tipo] }),
        el("td", {}, l.nome_entregador || "sem nome", el("div", { class: "meta mono", text: l.id_app })),
        el("td", { text: l.cidade || "—" }),
        el("td", {}, descricao(l), el("div", { class: "meta", text: `${ORIGEM[l.origem]} · por ${l.registrado_por_nome || "—"}` })),
        el("td", { class: "num" }, el("strong", { text: brl(l.valor) })),
        el("td", { text: l.lancado ? `Sim, ${l.lancado_por_nome || ""}` : "Não" }),
        el("td", { style: "white-space:nowrap" }, botaoLancar(l), botaoMensagem(l), botaoApagar(l)))),
      "Nenhum registro com esse filtro."));
  }

  // ---------- acordos fechados ----------
  const acForm = $("#fi-ac-form"), acErro = $("#fi-ac-erro");
  acForm.addEventListener("input", () => (acErro.hidden = true));
  $("#fi-ac-filtro").addEventListener("change", () => App.carregar());
  acForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const b = $("#fi-ac-enviar"); b.disabled = true;
    try {
      await rpc("registrar_acordo", { p_estabelecimento: $("#fi-ac-estab").value.trim(), p_cidade: $("#fi-ac-cidade").value.trim(),
        p_acordo: $("#fi-ac-texto").value.trim(), p_vence_em: $("#fi-ac-vence").value || null });
      acForm.reset(); toast("Acordo registrado. No vencimento, ele aparece na tela inicial de todos."); App.carregar();
    } catch (e) { acErro.textContent = msgErro(e); acErro.hidden = false; } finally { b.disabled = false; }
  });
  const diaBR = (d) => d.split("-").reverse().join("/");
  const situacaoAcordo = (a) => a.situacao === "ajustado" ? el("span", { class: "pill liberado", text: `Ajuste feito por ${a.ajustado_por_nome || "—"}` })
    : a.situacao === "vencido" ? el("span", { class: "pill bloqueado", text: a.dias === 0 ? "Vence hoje: fazer o ajuste" : `Vencido há ${-a.dias} dia(s): fazer o ajuste` })
    : el("span", { class: "pill pendente", text: a.dias === 1 ? "Vence amanhã" : `Vence em ${a.dias} dias` });
  // "Ajuste feito" (tela inicial e lista): qualquer pessoa, com uma nota opcional
  App.ajustarAcordo = function (a) {
    const nota = el("input", { maxlength: 500, placeholder: "Ex.: taxa voltou ao valor normal no sistema" });
    const e2 = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const d = App.u.janela("Ajuste do acordo",
      el("p", { style: "margin:0" }, el("b", { text: a.estabelecimento }), ` · ${a.cidade}`),
      el("p", { class: "rapido-texto", style: "margin:0", text: a.acordo }),
      el("label", {}, "O que foi feito (opcional)", nota), e2,
      el("div", { class: "actions" },
        el("button", { class: "btn primary", type: "button", onclick: async (e) => {
          const bt = e.currentTarget; bt.disabled = true;
          try { await rpc("ajustar_acordo", { p_id: a.id, p_nota: nota.value.trim() || null }); d.close(); toast("Ajuste registrado. O aviso saiu da tela de todos."); App.carregar(); }
          catch (err) { bt.disabled = false; e2.textContent = msgErro(err); e2.hidden = false; }
        } }, "Ajuste feito"),
        el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
    d.id = "janela-acordo";
  };
  function renderAcordos() {
    $("#fi-ac-cidades").replaceChildren(...[...new Set([...(G.cidades || []), ...App.u.CIDADES])].map((c) => el("option", { value: c })));
    const box = $("#fi-ac-lista");
    if (G.erro) return box.replaceChildren(el("p", { class: "warn-msg", text: G.erro }));
    if (!G.acordos) return box.replaceChildren(carregandoEl());
    if (!G.acordos.length) return box.replaceChildren(vazio("Nenhum acordo aqui."));
    const souMod = S.me.papel === "moderador" || S.me.papel_bloqueios === "moderador";
    box.replaceChildren(el("ul", { class: "acordos-lista" }, G.acordos.map((a) => el("li", { class: "acordo " + a.situacao },
      el("div", { class: "acordo-topo" }, el("b", { text: a.estabelecimento }), el("span", { class: "meta", text: " · " + a.cidade }), situacaoAcordo(a)),
      el("div", { class: "rapido-texto", text: a.acordo }),
      el("div", { class: "meta", text: `vence em ${diaBR(a.vence_em)} · registrado por ${a.criado_por_nome || "—"} em ${dt(a.criado_em)}` +
        (a.ajustado_em ? ` · ajuste em ${dt(a.ajustado_em)}${a.nota ? ": " + a.nota : ""}` : "") }),
      el("div", { class: "actions" },
        a.situacao !== "ajustado" ? el("button", { class: "btn small" + (a.situacao === "vencido" ? " primary" : ""), type: "button", onclick: () => App.ajustarAcordo(a) }, "Ajuste feito") : null,
        App.mensagens ? el("button", { class: "btn small", type: "button", onclick: () => App.mensagens.abrir("acordo_confirmacao",
          { estabelecimento: a.estabelecimento, acordo: String(a.acordo || "").replace(/[.\s]+$/, ""), vence: diaBR(a.vence_em), cidade: a.cidade }) }, "Mensagem de confirmação") : null,
        a.meu || souMod ? el("button", { class: "btn small link", type: "button", onclick: async (e) => {
          if (!G.confirmar["ac" + a.id]) { G.confirmar["ac" + a.id] = true; e.currentTarget.textContent = "Confirmar exclusão"; return; }
          try { await rpc("excluir_acordo", { p_id: a.id }); toast("Acordo excluído."); App.carregar(); } catch (err) { toast(msgErro(err)); }
        } }, "Excluir") : null)))));
  }

  // 0.11.1 (pedido do usuário): a tela Acordos é uma aba de Parceiros (js/parceiros.js)
  App.acordos = {
    async carregar() {
      try {
        if (!G.cidades) G.cidades = (await rpc("tarifas_bairros")).cidades.map((c) => c.nome);
        G.acordos = await rpc("listar_acordos", { p_situacao: $("#fi-ac-filtro").value || null }); G.erro = null;
      } catch (e) { G.erro = msgErro(e); throw e; }
    },
    render: renderAcordos,
  };
  App.modulo({
    id: "financeiro", nome: "Financeiro",
    abas: [
      { id: "adicional", nome: "Registrar adicional", secao: "v-fi-adicional" },
      { id: "lancamentos", nome: "Lançamentos", secao: "v-fi-lancamentos", contador: "c-fin-pend", alerta: true },  // 009k: com os pendentes no topo
    ],
    async carregar(aba) {
      try {
        if (!G.cidades) G.cidades = (await rpc("tarifas_bairros")).cidades.map((c) => c.nome);
        if (aba === "adicional") G.meus = (await rpc("listar_lancamentos", { p_meus: true, p_dias: 7, p_limite: 8 })).itens;
        else {
          const dias = Number($("#fi-l-dias").value), cidade = $("#fi-l-cidade").value || null;
          const [l, r, p] = await Promise.all([
            rpc("listar_lancamentos", { p_tipo: $("#fi-l-tipo").value || null, p_cidade: cidade, p_dias: dias, p_limite: 5000 }),
            rpc("resumo_financeiro", { p_dias: dias, p_cidade: cidade }),
            rpc("listar_lancamentos", { p_pendentes: true, p_meus: true })]);
          G.lista = l.itens; G.resumo = r; G.pend = p.itens;
        }
        G.erro = null;
      } catch (e) { G.erro = msgErro(e); throw e; }
    },
    render: (aba) => (aba === "lancamentos" ? (renderPendentes(), renderLancamentos()) : renderAdicional()),
    contadores() {
      const n = S.resumo?.financeiro_pendentes || 0;
      App.contador("c-fin", n); App.contador("c-fin-pend", n);
    },
  });
})();
