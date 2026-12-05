// Avisos (008b, parte 1): a tira do sino (os avisos recentes sem sair da tela), a tela de Avisos com
// busca e filtros (listar_avisos) e as cidades sem responsável, com o pedido para ser a responsável.
// Os pedidos esperando resposta aparecem nas Pendências dos moderadores (js/atividades.js).
// 008d: o que a pessoa acompanha (seguir cidade, "de olho nele"), o que ela silenciou e o resumo do dia na tira.
(() => {
  "use strict";
  const App = window.App;
  const { $, el, dt, toast, vazio, carregandoEl, rpc, msgErro, janela } = App.u;
  const S = App.S;
  const V = { lista: null, mais: false, cidades: [], carregandoMais: false, semResp: null, marcando: false, pref: null, dia: null };
  const FILTROS = [["", "Todos os avisos"], ["pessoal", "Para você (tarefas e decisões)"], ["ativacao", "Ativação"],
    ["bloqueios", "Restrições"], ["leves", "Infrações leves (agrupadas)"], ["comentarios", "Comentários e fichas"], ["cidades", "Pedidos de cidade"], ["financeiro", "Financeiro"]];
  const ROTULO = { ativacao: "ATIVAÇÃO", bloqueios: "RESTRIÇÕES", leves: "LEVES", comentarios: "FICHA", cidades: "CIDADE", financeiro: "FINANCEIRO", ajuda: "AJUDA", aviso_geral: "AVISO GERAL", turno: "TURNO" };
  const porque = (x) => ({ cidade: `você é responsável por ${x.cidade}`, moderador: "você é moderador", seguindo: `você segue ${x.cidade}`, sub: `você é sub-responsável por ${x.cidade}`,
    de_olho: "você está de olho neste entregador" })[x.motivo] || null;
  // tipos que dá para silenciar (o que é para você e o "de olho nele" sempre chegam)
  const TIPOS = [["ativacao", "Ativação (cadastros enviados e decididos)"], ["bloqueios", "Restrições, tratativas e correções"],
    ["leves", "Infrações leves (um aviso por cidade e dia)"], ["comentarios", "Comentários e alterações nas fichas"], ["cidades", "Pedidos para ser responsável de cidade"], ["financeiro", "Financeiro (adicionais e ajustes de bairro)"]];

  // ---------- o que acompanho e o que recebo ----------
  async function carregarPref() { V.pref = await rpc("minhas_preferencias"); return V.pref; }
  const seguindo = (tipo, alvo) => !!V.pref?.seguindo.some((x) => x.tipo === tipo && x.alvo === alvo);
  async function alternar(tipo, alvo, seguir, btn) {
    if (btn) btn.disabled = true;
    try {
      V.pref = await rpc("seguir", { p_tipo: tipo, p_alvo: alvo, p_seguir: seguir });
      toast(tipo === "entregador" ? (seguir ? "Você está de olho: recebe tudo o que acontecer com ele." : "Você não está mais de olho nele.")
        : (seguir ? `Você segue ${alvo}: recebe os avisos da cidade.` : `Você deixou de seguir ${alvo}.`));
      App.render();
    } catch (e) { toast(msgErro(e)); } finally { if (btn) btn.disabled = false; }
  }
  // botão da ficha do entregador (js/bloqueios.js)
  function botaoOlho(id) {
    if (!V.pref) { carregarPref().then(() => App.render()).catch(() => {}); return null; }
    const on = seguindo("entregador", id);
    return el("button", { class: "btn small olho", type: "button", "aria-pressed": String(on), title: on ? "Parar de acompanhar" : "Receber aviso de tudo o que acontecer com este entregador",
      onclick: (e) => alternar("entregador", id, !on, e.currentTarget) }, [App.ic("olho"), on ? "De olho nele" : "Ficar de olho"]);
  }
  function renderPref() {
    const box = $("#av-prefs"), p = V.pref;
    if (!p) return box.replaceChildren();
    const sil = new Set(p.silenciados);
    const cidadesSeg = p.seguindo.filter((x) => x.tipo === "cidade"), olhos = p.seguindo.filter((x) => x.tipo === "entregador");
    const sel = el("select", { "aria-label": "Cidade para seguir" }, el("option", { value: "", text: "Escolha uma cidade" }),
      ...p.cidades.filter((c) => !cidadesSeg.some((x) => x.alvo === c)).map((c) => el("option", { value: c, text: c })));
    box.replaceChildren(el("details", { class: "panel", open: box.dataset.aberto === "1" ? true : null, ontoggle: (e) => (box.dataset.aberto = e.target.open ? "1" : "") },
      el("summary", {}, el("b", { text: "O que você acompanha e recebe" }),
        el("span", { class: "meta", text: ` · ${cidadesSeg.length} cidade(s) · de olho em ${olhos.length} · ${sil.size ? sil.size + " tipo(s) silenciado(s)" : "recebe tudo"}` })),
      el("div", { class: "prefs-grid" },
        el("div", {}, el("h4", { text: "Receber avisos de" }),
          ...TIPOS.map(([k, t]) => {
            const cb = el("input", { type: "checkbox", switch: true, role: "switch", "data-pref": k }); cb.checked = !sil.has(k);  // 009l: interruptor
            cb.addEventListener("change", async () => {
              const novos = TIPOS.map(([x]) => x).filter((x) => !box.querySelector(`[data-pref="${x}"]`).checked);
              try { V.pref = await rpc("salvar_preferencias", { p_silenciados: novos }); toast("Preferências salvas."); App.render(); } catch (e) { toast(msgErro(e)); }
            });
            return el("label", { class: "marcar" }, cb, t);
          }),
          el("p", { class: "meta", text: "O que é para você (tarefas, decisões dos seus cadastros, previsões vencidas) e o que vem do “de olho nele” sempre chega." }),
          // 009x5: moderador recebe o das cidades sem responsável; receber tudo é opção
          p.sou_moderador ? (() => {
            const cb = el("input", { type: "checkbox", switch: true, role: "switch", id: "av-receber-tudo" }); cb.checked = !!p.receber_tudo;
            cb.addEventListener("change", async () => {
              try { V.pref = await rpc("salvar_receber_tudo", { p_receber: cb.checked }); toast(cb.checked ? "Você vai receber os avisos de todas as cidades." : "Você vai receber só o seu, o das suas cidades e o das cidades sem responsável."); App.render(); }
              catch (e) { cb.checked = !cb.checked; toast(msgErro(e)); }
            });
            return el("div", {}, el("label", { class: "marcar" }, cb, "Receber também os avisos das cidades que têm responsável"),
              el("p", { class: "meta", text: "Como moderador, você já recebe o que é seu, o das cidades que segue e o das cidades sem responsável." }));
          })() : null),
        el("div", {}, el("h4", { text: "Cidades que você segue" }),
          cidadesSeg.length ? el("div", { class: "chips-seguindo" }, cidadesSeg.map((x) => el("span", { class: "chip" }, x.alvo,
            el("button", { type: "button", title: "Deixar de seguir", "aria-label": "Deixar de seguir " + x.alvo, onclick: (e) => alternar("cidade", x.alvo, false, e.currentTarget) }, App.ic("fechar")))))
            : el("p", { class: "meta", text: "Nenhuma. Siga uma cidade para receber os avisos dela sem ser a responsável." }),
          el("div", { class: "actions" }, sel, el("button", { class: "btn small", type: "button", onclick: (e) => sel.value && alternar("cidade", sel.value, true, e.currentTarget) }, "Seguir cidade"))),
        S.me.papel_bloqueios ? el("div", {}, el("h4", { text: "De olho em" }),
          olhos.length ? el("ul", { class: "meus-pedidos" }, olhos.map((x) => el("li", {},
            el("button", { class: "link-ficha", type: "button", onclick: () => App.abrirFicha(x.alvo) }, x.nome || x.alvo), " ", el("span", { class: "mono meta", text: x.alvo }), " ",
            el("button", { class: "btn link", type: "button", onclick: (e) => alternar("entregador", x.alvo, false, e.currentTarget) }, "Parar"))))
            : el("p", { class: "meta", text: "Ninguém. Na ficha do entregador, use “Ficar de olho” para receber tudo o que acontecer com ele." })) : null,
        App.som ? App.som.painel() : null)));
  }

  // resumo do dia na tira do sino
  function linhaDia() {
    const d = V.dia;
    if (!d) return el("div", { class: "resumo-dia", text: "Hoje: carregando…" });
    const partes = [[d.cadastros, "cadastro(s)"], [d.aprovados, "aprovado(s)"], [d.bloqueios, "bloqueio(s)"], [d.leves, "leve(s)"],
      [d.tratativas, "tratativa(s) resolvida(s)"], [d.saem_hoje, "saem da restrição hoje"]].filter(([v]) => v != null);
    return el("div", { class: "resumo-dia" }, el("b", { text: "Hoje na equipe: " }), partes.map(([v, t]) => `${v} ${t}`).join(" · "),
      el("br"), `Você fez ${App.u.plural(d.voce, "registro", "registros")} hoje.`);
  }

  function marcarLidos() {
    if (!S.notif?.nao_lidas || V.marcando) return;
    V.marcando = true;
    rpc("marcar_notificacoes_lidas").then(() => { S.notif = { ...S.notif, nao_lidas: 0 }; App.render(); })
      .catch((e) => toast(msgErro(e))).finally(() => (V.marcando = false));
  }
  const etiqueta = (x) => el("span", { class: "tag", text: ROTULO[x.categoria] || "PARA VOCÊ" });
  function linhaAviso(x, aoAbrir) {
    return el("li", { class: "aviso" + (x.lida ? "" : " novo") },
      el("a", { href: x.link || "#avisos/para-mim", onclick: aoAbrir },
        el("div", { class: "aviso-topo" }, etiqueta(x), el("span", { class: "meta", text: dt(x.criada_em) })),
        el("div", { class: "aviso-texto", text: x.texto }),
        porque(x) ? el("div", { class: "meta", text: "Você recebeu porque " + porque(x) + "." }) : null));
  }

  // ---------- tira do sino ----------
  // 009i (Modern Web Guidance): a tira é um popover="auto" ligado ao sino por popovertarget. O navegador
  // fecha com Esc e com clique fora, marca o aria-expanded do sino e põe a tira na camada de cima.
  // Sem popover no navegador, vale o jeito antigo (hidden + cliques e Esc tratados aqui).
  const temPopover = App.u.temPopover;
  const sino = $("#b-avisos");
  const tira = el("div", { class: "tira-avisos", id: "tira-avisos", role: "dialog", "aria-label": "Avisos recentes" });
  document.body.append(tira);
  if (temPopover) { tira.setAttribute("popover", "auto"); sino.setAttribute("popovertarget", "tira-avisos"); }
  else { tira.hidden = true; sino.setAttribute("aria-expanded", "false"); }
  const tiraAberta = () => (temPopover ? tira.matches(":popover-open") : !tira.hidden);
  function fecharTira() {
    if (!tiraAberta()) return;
    if (temPopover) tira.hidePopover(); else { tira.hidden = true; sino.setAttribute("aria-expanded", "false"); }
  }
  function preencherTira() {
    const n = S.notif, itens = n?.itens || [];
    const b = sino.getBoundingClientRect();
    tira.style.top = `${b.bottom + scrollY + 6}px`;
    // 009u: no celular o sino não fica no canto; a tira (largura até 500 px) nunca passa da borda esquerda
    const cw = document.documentElement.clientWidth, larg = Math.min(500, cw - 16);
    tira.style.right = `${Math.max(8, Math.min(cw - b.right, cw - larg - 8))}px`;
    tira.replaceChildren(
      el("div", { class: "tira-topo" }, el("b", { text: n?.nao_lidas ? App.u.plural(n.nao_lidas, "aviso novo", "avisos novos") : "Avisos recentes" }),
        el("button", { class: "btn link", type: "button", onclick: fecharTira, "aria-label": "Fechar" }, App.ic("fechar"))),
      linhaDia(),
      itens.length ? el("ul", { class: "lista-avisos" }, itens.slice(0, 12).map((x) => linhaAviso(x, () => fecharTira())))
        : el("p", { class: "meta", style: "padding:12px", text: "Nenhum aviso ainda." }),
      el("div", { class: "tira-pe" }, el("a", { class: "btn small", href: "#avisos/para-mim", onclick: fecharTira }, "Ver todos os avisos")));
    rpc("resumo_do_dia").then((d) => { V.dia = d; const velha = tira.querySelector(".resumo-dia"); if (velha) velha.replaceWith(linhaDia()); }).catch(() => {});
    marcarLidos();
  }
  function abrirTira() {
    if (tiraAberta()) return;
    if (temPopover) tira.showPopover({ source: sino }); else { preencherTira(); tira.hidden = false; sino.setAttribute("aria-expanded", "true"); }
  }
  if (temPopover) {
    tira.addEventListener("beforetoggle", (e) => { if (e.newState === "open") preencherTira(); });
  } else {
    sino.addEventListener("click", (e) => { e.stopPropagation(); tira.hidden ? abrirTira() : fecharTira(); });
    document.addEventListener("click", (e) => { if (!tira.hidden && !tira.contains(e.target)) fecharTira(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !tira.hidden) fecharTira(); });
  }
  addEventListener("hashchange", fecharTira);

  // ---------- tela de Avisos ----------
  const filtros = () => ({ p_busca: $("#av-q").value.trim() || null, p_filtro: $("#av-filtro").value || null,
    p_cidade: $("#av-cidade").value || null, p_nao_lidos: $("#av-nao-lidos").checked });
  async function carregar() {
    const [r, sr] = await Promise.all([rpc("listar_avisos", filtros()), rpc("cidades_sem_responsavel"), carregarPref()]);
    V.lista = r.itens; V.mais = r.mais; V.cidades = r.cidades; V.semResp = sr;
  }
  async function maisAvisos(btn) {
    btn.disabled = true;
    try {
      const r = await rpc("listar_avisos", { ...filtros(), p_antes: V.lista[V.lista.length - 1].id });
      V.lista = V.lista.concat(r.itens); V.mais = r.mais;
      render();
    } catch (e) { btn.disabled = false; toast(msgErro(e)); }
  }
  let espera = null;
  const refiltrar = () => { clearTimeout(espera); espera = setTimeout(async () => {
    try { const r = await rpc("listar_avisos", filtros()); V.lista = r.itens; V.mais = r.mais; V.cidades = r.cidades; render(); } catch (e) { toast(msgErro(e)); } }, 300); };
  $("#av-filtro").replaceChildren(...FILTROS.map(([v, t]) => el("option", { value: v, text: t })));
  for (const id of ["#av-filtro", "#av-cidade", "#av-nao-lidos"]) $(id).addEventListener("change", refiltrar);
  $("#av-q").addEventListener("input", refiltrar);

  function render() {
    const sel = $("#av-cidade"), atual = sel.value;
    const ops = ["", ...V.cidades].join("|");
    if (sel.dataset.ops !== ops) {
      sel.dataset.ops = ops;
      sel.replaceChildren(el("option", { value: "", text: "Todas as cidades" }), ...V.cidades.map((c) => el("option", { value: c, text: c })));
      sel.value = atual;
    }
    const box = $("#at-avisos");
    if (!V.lista) box.replaceChildren(carregandoEl());
    else if (!V.lista.length) box.replaceChildren(vazio("Nenhum aviso", filtros().p_busca || filtros().p_filtro || filtros().p_cidade || filtros().p_nao_lidos
      ? "Nada com esses filtros. Tente outra palavra ou limpe os filtros." : "Quando algo acontecer nas suas cidades, ou para você, o aviso aparece aqui."));
    else box.replaceChildren(...[el("ul", { class: "lista-avisos pagina" }, V.lista.map((x) => linhaAviso(x))),
      V.mais ? el("div", { class: "actions" }, el("button", { class: "btn", type: "button", onclick: (e) => maisAvisos(e.currentTarget) }, "Carregar mais avisos")) : null].filter(Boolean));
    App.u.grifar("busca-tela", box, $("#av-q").value);  // 009l: grifa o termo buscado
    renderPref();
    renderCidades();
    marcarLidos();
  }

  // ---------- cidades sem responsável ----------
  function renderCidades() {
    const box = $("#av-cidades"), d = V.semResp;
    if (!d) return box.replaceChildren();
    const meus = (d.meus || []).slice(0, 5);
    box.replaceChildren(el("details", { class: "panel", open: box.dataset.aberto === "1" ? true : null, ontoggle: (e) => (box.dataset.aberto = e.target.open ? "1" : "") },
      el("summary", {}, el("b", { text: d.cidades.length ? `Cidades sem responsável (${d.cidades.length})` : "Todas as cidades têm responsável" }),
        d.cidades.length ? el("span", { class: "meta", text: " · quer acompanhar uma? Peça para ser a responsável" }) : null),
      el("p", { class: "meta", text: "Os avisos destas cidades vão só para os moderadores. Quer acompanhar uma delas? Peça para ser a responsável: um moderador aprova, e você passa a receber tudo o que acontece lá." }),
      el("p", {}, el("button", { class: "btn small", type: "button", onclick: () => pedirCidades() }, "Ver todas as cidades e pedir")),
      d.cidades.length ? el("ul", { class: "cidades-livres" }, d.cidades.map((c) => el("li", {},
        el("span", {}, c.cidade, c.pedidos ? el("span", { class: "meta", text: ` · ${App.u.plural(c.pedidos, "pedido esperando", "pedidos esperando")}` }) : null),
        c.meu_pedido ? el("span", { class: "tag", text: "Você já pediu" })
          : el("button", { class: "btn link", type: "button", onclick: (e) => pedir(c.cidade, e.currentTarget) }, "Pedir para ser responsável")))) : null,
      meus.length ? el("div", {}, el("h4", { style: "margin:12px 0 6px", text: "Seus pedidos" }),
        el("ul", { class: "meus-pedidos" }, meus.map((p) => el("li", {},
          `${p.cidade}${p.sub ? " (sub-responsável)" : ""} · ${p.status === "pendente" ? "esperando resposta" : p.status === "aprovado" ? "aprovado" : "recusado"}`,
          p.decidido_por_nome && p.status !== "pendente" ? ` por ${p.decidido_por_nome}` : "", p.nota ? ` · ${p.nota}` : "",
          p.status === "pendente" ? el("button", { class: "btn link", type: "button", onclick: (e) => cancelar(p.id, e.currentTarget) }, "Cancelar pedido") : null)))) : null));
  }
  async function pedir(cidade, btn) {
    btn.disabled = true;
    try { await rpc("pedir_cidade", { p_cidade: cidade }); toast("Pedido enviado. Um moderador vai aprovar ou recusar."); await carregar(); render(); }
    catch (e) { btn.disabled = false; toast(msgErro(e)); }
  }
  async function cancelar(id, btn) {
    btn.disabled = true;
    try { await rpc("cancelar_pedido_cidade", { p_id: id }); toast("Pedido cancelado."); await carregar(); render(); }
    catch (e) { btn.disabled = false; toast(msgErro(e)); }
  }

  // ---------- 009z38: janela com todas as cidades para pedir (sem responsável = responsável; com = sub-responsável) ----------
  async function pedirCidades() {
    const corpo = el("div", { class: "pedir-cidades" }, carregandoEl());
    const d = janela("Pedir cidades", el("p", { class: "meta", style: "margin:0",
      text: "Cidade sem responsável: você pede para ser a responsável (recebe os avisos e as tratativas). Cidade com responsável: você pede para ser sub-responsável (recebe os avisos dela; as tratativas continuam com o responsável). Um moderador aprova." }), corpo);
    const desenhar = async () => {
      let r;
      try { r = await rpc("cidades_sem_responsavel"); } catch (e) { corpo.replaceChildren(el("p", { class: "err", text: msgErro(e) })); return; }
      V.semResp = r;
      const mod = !!App.S.resumo?.pedidos_cidade;   // só o moderador recebe os pedidos (e tira sub-responsáveis)
      const acao = (rotulo, fn) => el("button", { class: "btn link small", type: "button", onclick: async (e) => {
        const b = e.currentTarget; b.disabled = true;
        try { await fn(); await desenhar(); } catch (err) { b.disabled = false; toast(msgErro(err)); } } }, rotulo);
      const pedirAqui = (c, sub) => acao(sub ? "Pedir para ser sub-responsável" : "Pedir para ser responsável",
        async () => { await rpc("pedir_cidade", { p_cidade: c }); toast("Pedido enviado. Um moderador vai aprovar ou recusar."); });
      const linha = (c, ...resto) => el("li", {}, el("span", { class: "pc-nome", text: c }), ...resto.filter(Boolean));
      corpo.replaceChildren(
        el("h4", { text: `Sem responsável (${r.cidades.length})` }),
        r.cidades.length ? el("ul", { class: "pc-lista" }, r.cidades.map((c) => linha(c.cidade,
          c.meu_pedido ? el("span", { class: "tag", text: "Você já pediu" }) : pedirAqui(c.cidade, false)))) : el("p", { class: "meta", text: "Todas as cidades têm responsável." }),
        el("h4", { text: `Com responsável (${(r.com_responsavel || []).length})` }),
        el("ul", { class: "pc-lista" }, (r.com_responsavel || []).map((c) => linha(c.cidade,
          el("span", { class: "meta", text: `Responsável: ${c.responsavel}` + (c.subs.length ? ` · Sub: ${c.subs.map((x) => x.nome).join(", ")}` : "") }),
          c.sou_responsavel ? el("span", { class: "tag", text: "Você é a responsável" })
            : c.sou_sub ? el("span", {}, el("span", { class: "tag", text: "Você é sub-responsável" }),
                acao("Sair", async () => { await rpc("sair_sub_cidade", { p_cidade: c.cidade }); toast(`Você saiu de ${c.cidade}.`); }))
            : c.meu_pedido ? el("span", { class: "tag", text: "Você já pediu" }) : pedirAqui(c.cidade, true),
          mod && c.subs.length ? el("span", {}, ...c.subs.map((x) =>
            acao(`Tirar ${x.nome}`, async () => { await rpc("sair_sub_cidade", { p_cidade: c.cidade, p_email: x.email }); toast(`${x.nome} saiu de ${c.cidade}.`); }))) : null))));
    };
    await desenhar();
    d.addEventListener("close", () => { App.carregar?.(); }, { once: true });
  }
  App.pedirCidades = pedirCidades;

  // ---------- pedidos para o moderador (cartões nas Pendências) ----------
  function decidir(p, aprovar, btn) {
    if (aprovar) {
      btn.disabled = true;
      return rpc("decidir_pedido_cidade", { p_id: p.id, p_aprovar: true })
        .then(() => { toast(`${p.nome} agora é ${p.sub ? "sub-responsável" : "responsável"} por ${p.cidade}.`); App.carregar(); })
        .catch((e) => { btn.disabled = false; toast(msgErro(e)); });
    }
    const nota = el("textarea", { rows: "2", maxlength: "300", placeholder: "Ex.: a cidade vai ficar com outra pessoa." });
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const d = janela("Recusar pedido de cidade",
      el("p", { style: "margin:0", text: `${p.nome} pediu para ser ${p.sub ? "sub-responsável" : "responsável"} por ${p.cidade}.` }),
      el("label", {}, "Motivo (a pessoa recebe)", nota), erro,
      el("div", { class: "actions" },
        el("button", { class: "btn reject", type: "button", onclick: async (e) => {
          const b = e.currentTarget; b.disabled = true; erro.hidden = true;
          try { await rpc("decidir_pedido_cidade", { p_id: p.id, p_aprovar: false, p_nota: nota.value.trim() || null }); d.close(); toast("Pedido recusado."); App.carregar(); }
          catch (err) { b.disabled = false; erro.textContent = msgErro(err); erro.hidden = false; }
        } }, "Recusar"),
        el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
    nota.focus();
  }
  function cartoesPedidos(item) {
    return (S.resumo?.pedidos_cidade || []).map((p) => item({ modulo: "CIDADE", titulo: `${p.nome} pediu para ser ${p.sub ? "sub-responsável" : "responsável"} por ${p.cidade}`,
      detalhe: p.sub ? `Pedido feito há ${App.u.duracao(p.criado_em).txt}. A cidade já tem responsável: aprovado, a pessoa vira sub-responsável e recebe os avisos da cidade. As tratativas continuam com o responsável.`
        : `Pedido feito há ${App.u.duracao(p.criado_em).txt}. Aprovado, a pessoa passa a receber todos os avisos da cidade` +
        (["moderador", "monitorador"].includes(p.papel_bloqueios) ? " e as tratativas." : ". As tratativas continuam com os moderadores (para recebê-las, a pessoa precisa ser monitorador ou moderador dos bloqueios)."),
      acoes: [el("button", { class: "btn approve small", type: "button", onclick: (e) => decidir(p, true, e.currentTarget) }, "Aprovar"),
        el("button", { class: "btn link", type: "button", onclick: (e) => decidir(p, false, e.currentTarget) }, "Recusar…")] }));
  }

  App.aoEntrar.push(() => { carregarPref().catch(() => {}); });
  App.avisos = { carregar, render, cartoesPedidos, abrirTira, fecharTira, botaoOlho, carregarPref };

  // 009m: Avisos é um item do menu de cima, com os avisos da pessoa e o que toda a equipe fez (os antigos Registros)
  App.modulo({
    id: "avisos", nome: "Avisos",
    abas: [
      { id: "para-mim", nome: "Para mim", secao: "v-at-avisos", contador: "c-at-avisos", alerta: true },
      { id: "equipe", nome: "Toda a equipe", secao: "v-registros" },
    ],
    padrao: () => "para-mim",
    carregar: (aba) => (aba === "equipe" ? App.modulos.registros.carregar() : carregar()),
    render: (aba) => (aba === "equipe" ? App.modulos.registros.render() : render()),
    contadores() { const n = S.notif?.nao_lidas || 0; App.contador("c-at-avisos", n); App.contador("c-av-menu", n); },
  });
})();
