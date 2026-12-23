// 0.11.4 "Todas as cidades" e "De onde vem" (prévia aprovada pelo usuário em 21/12/2026), na aba Cidade do Monitoramento.
// Dados: monitor_cidade_origens e o por_cidade de monitor_cidade (supabase/v0.11.4-todas-as-cidades.sql).
// O desenho é um fluxo: motivos do atraso à esquerda, cidades (ou parceiros) no meio, etapas do cancelamento à direita.
// No quadro estreito (celular), os mesmos números em barras (o CSS troca pela largura do quadro).
// 0.12.4 (pedido do usuário): uma cidade sem horário escolhido mostra só os motivos e as etapas; os parceiros entram ao clicar num horário do mapa.
(() => {
  const App = window.App;
  const { el, rpc } = App.u;
  const n1 = (v, c = 1) => (v == null ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c }));
  const n0 = (v) => Number(v || 0).toLocaleString("pt-BR");
  const NS = "http://www.w3.org/2000/svg";
  const sv = (tag, at = {}, ...f) => { const x = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) if (v != null) x.setAttribute(k, v); x.append(...f.flat().filter((y) => y != null)); return x; };
  const curta = (c) => String(c || "").replace(/ - [A-Z]{2}$/, "").toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/ (De|Da|Do|Das|Dos|E) /g, (m) => m.toLowerCase());
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  // nomes do docs/glossario.md
  const MOTIVO = [["rota", "Rota com vários pedidos"], ["entregador", "Entregador"], ["loja", "Espera na loja"], ["aceite", "Demora para associar"], ["outras", "Soma de pequenas demoras"]];
  const ETAPA = [["sem_entregador", "Sem entregador"], ["indo_para_loja", "A caminho da loja"], ["na_loja", "Na loja"], ["saiu_da_loja", "Depois de sair da loja"], ["depois_de_entregar", "Depois de entregar"]];
  const LADO = { at: { nomes: MOTIVO, um: "atraso", varios: "atrasos", dos: "dos atrasos" }, ca: { nomes: ETAPA, um: "cancelado", varios: "cancelados", dos: "dos cancelados" } };
  const nomeDe = (q, k) => (LADO[q].nomes.find((x) => x[0] === k) || [k, k])[1];
  // d = a resposta de monitor_cidade; linha = nome escolhido no meio; faixa = { at: [linha, chave], ca: [...] } clicadas
  const O = { chave: null, dados: null, erro: false, linha: null, faixa: {} };

  const chaveDe = (d, cel, comparar) => [d.cidade, d.de, d.ate, comparar, cel ? cel.join("-") : ""].join("|");
  async function buscar(d, cel, comparar, redesenhar) {
    const chave = chaveDe(d, cel, comparar);
    if (O.chave === chave) return;
    const mesma = O.dados && O.dados.cidade === d.cidade;
    O.chave = chave; O.erro = false; O.faixa = {}; if (!mesma) { O.linha = null; O.dados = null; }
    try {
      const r = await rpc("monitor_cidade_origens", { p_cidade: d.cidade, p_de: d.de, p_ate: d.ate, p_comparar: comparar, p_dow: cel ? cel[0] : null, p_hora: cel ? cel[1] : null });
      if (O.chave === chave) { O.dados = r; redesenhar(); }
    } catch (e) { console.warn("De onde vem:", e); if (O.chave === chave) { O.dados = null; O.erro = true; redesenhar(); } }
  }

  // acoes = { entregadores(cidade), parceiros(cidade, loja), associar(cidade), mapa(cidade, modo) }: a tela em que aquilo se resolve
  function acaoDe(q, k, linha, todas, acoes) {
    if (!linha || linha.outras) return null;
    const c = linha.cidade, em = ` em ${curta(c)}`;
    if (k === "entregador" || k === "indo_para_loja") return ["Ver os entregadores" + em, () => acoes.entregadores(c)];
    if (k === "loja" || k === "na_loja") return todas ? ["Ver os parceiros" + em, () => acoes.parceiros(c)] : linha.nome === "Sem loja" ? null : ["Ver o parceiro na lista", () => acoes.parceiros(c, linha.nome)];
    if (k === "aceite" || k === "sem_entregador") return ["Ver o tempo até associar" + em, () => acoes.associar(c)];
    return [(q === "at" ? "Ver os horários dos atrasos" : "Ver os horários dos cancelamentos") + em, () => acoes.mapa(c, q === "at" ? "atrasos" : "cancelamentos")];
  }

  const lista = (titulo, itens) => el("div", { class: "dov-lado" }, el("h4", { text: titulo }), el("ul", {}, itens));
  const barra = (q, x, base, { on, aoClicar, extra, meta }) => el("li", {}, el("button", { type: "button", class: "dov-barra " + q, "aria-pressed": String(!!on), disabled: !aoClicar, onclick: aoClicar },
    el("span", { class: "dov-barra-t" }, el("b", { text: x.nome }), el("span", { text: `${n0(x.n)} · ${n1((x.n * 100) / base)}%${extra || ""}` })),
    el("span", { class: "dov-trilho", "aria-hidden": "true" }, el("i", { style: `width:${Math.max(2, (x.n * 100) / base)}%` })),
    meta ? el("span", { class: "meta", text: meta }) : null));
  const tituloLado = (q, n) => (q === "at" ? `Motivo do atraso (${n0(n)})` : `Etapa do cancelamento (${n0(n)})`);

  // uma cidade, o período inteiro: só os motivos, sem parceiro nenhum
  function soMotivos(sec, cab, d, o, T, { destaque, redesenhar, acoes, espera }) {
    O.linha = null;
    const itens = (q) => LADO[q].nomes.map(([k, nome]) => ({ k, nome, n: o.linhas.reduce((a, l) => a + Number(l[q][k] || 0), 0) })).filter((x) => x.n).sort((a, b) => b.n - a.n);
    const lados = ["at", "ca"].map((q) => { const l = itens(q);
      return { q, l, top: l.find((x) => x.k === O.faixa[q]?.[1]) || l.find((x) => x.k === destaque) || l.find((x) => x.k !== "outras") || l[0] }; });
    const frase = ({ q, l, top }) => {
      if (!top) return el("div", { class: "dov-frase" }, el("p", { text: q === "at" ? "Nenhum atraso." : "Nenhum cancelamento." }));
      const L = LADO[q], ac = acaoDe(q, top.k, { cidade: d.cidade }, true, acoes);
      return el("div", { class: "dov-frase" }, el("p", {}, top === l[0] ? (q === "at" ? "Maior motivo dos atrasos: " : "Onde mais se cancela: ") : null, el("b", { text: top.nome }),
        `, ${n0(top.n)} de ${App.u.plural(T[q], L.um, L.varios)}.`), ac ? el("button", { class: "btn small", type: "button", onclick: ac[1] }, ac[0]) : null); };
    sec.append(cab(), el("div", { class: "dov-corpo" + (espera ? " espera" : "") },
      el("div", { class: "dov-barras" }, lados.map(({ q, l, top }) => lista(tituloLado(q, T[q]), l.map((x) => barra(q, x, T[q], { on: x === top,
        aoClicar: () => { O.faixa = { ...O.faixa, [q]: [null, x.k] }; redesenhar(); },
        extra: q === "at" && Number(o.pedidos) ? ` · −${n1((x.n * 100) / Number(o.pedidos), 2)} no SLA` : "" }))))),
      el("div", { class: "dov-frases" }, lados.map(frase))));
    return sec;
  }

  function quadro(d, { cel, comparar, redesenhar, limparHora, acoes, largura, destaque }) {
    buscar(d, cel, comparar, redesenhar);
    const todas = d.cidade === "*", o = O.dados;
    const sec = el("section", { class: "panel mon-sec dov" + (!todas && !cel ? " dov-so" : ""), id: "de-onde-vem" });
    const hora = cel ? `${DIAS[cel[0]]} ${cel[1]}h` : null;
    const escolher = (nome) => { O.linha = O.linha === nome ? null : nome; O.faixa = {}; redesenhar(); };
    const cab = (extra) => el("div", { class: "mon-lista-cab" },
      el("div", {}, el("h3", { text: hora ? `De onde vem: ${hora}` : "De onde vem" }),
        el("p", { class: "meta dov-como", text: !todas && !hora ? "Clique num horário do mapa para ver os parceiros." : "Atrasos à esquerda, cancelamentos à direita. Quanto mais larga a faixa, mais pedidos; cada lado tem a sua escala." })),
      el("div", { class: "dov-cab-bt" }, hora ? el("button", { class: "btn small", type: "button", onclick: limparHora }, "Ver todos os horários") : null, extra));
    if (O.erro) { sec.append(cab(), el("p", { class: "meta dov-vazio", text: "Não deu para carregar a origem dos atrasos agora." })); return sec; }
    if (!o) { sec.append(cab(), el("div", { class: "dov-corpo" }, App.u.carregandoEl())); return sec; }
    const linhas = o.linhas.map((l) => ({ ...l, rot: l.outras ? `${todas ? "Outras" : "Outros"} ${n0(l.quantas)}` : todas ? curta(l.nome) : l.nome, id: l.outras ? "*outras" : l.nome }));
    const T = { at: Number(o.atraso), ca: Number(o.cancelados) };
    if (!T.at && !T.ca) { sec.append(cab(), el("p", { class: "meta dov-vazio", text: "Nenhum atraso e nenhum cancelamento." })); return sec; }
    if (!todas && o.dow == null) return soMotivos(sec, cab, d, o, T, { destaque, redesenhar, acoes, espera: O.chave !== chaveDe(o, null, comparar) });
    const num = (l, q, k) => Number(l[q][k] || 0);
    const somaL = (l, q) => LADO[q].nomes.reduce((a, [k]) => a + num(l, q, k), 0);
    const somaK = (q, k) => linhas.reduce((a, l) => a + num(l, q, k), 0);
    const sel = linhas.find((l) => l.id === O.linha) || null;
    // a faixa em destaque: a clicada; senão, a maior (da linha escolhida ou de todas; "outras" e pequenas demoras só se não houver mais nada)
    const maior = (q) => { const c = O.faixa[q]; if (c) { const l = linhas.find((x) => x.id === c[0]); if (l && num(l, q, c[1])) return { l, k: c[1], n: num(l, q, c[1]) }; }
      const pedido = !sel && LADO[q].nomes.some(([k]) => k === destaque) && somaK(q, destaque) ? destaque : null; // o motivo que veio da tela inicial
      let m = null; for (const l of sel ? [sel] : linhas) for (const [k] of LADO[q].nomes) { const n = num(l, q, k); if (!n || (pedido && k !== pedido)) continue;
        const v = l.outras || k === "outras" ? 0 : 1; if (!m || v > m.v || (v === m.v && n > m.n)) m = { l, k, n, v, pedido }; } return m; };
    const top = { at: maior("at"), ca: maior("ca") };
    const clicar = (q, l, k) => { O.faixa = { ...O.faixa, [q]: [l.id, k] }; redesenhar(); };

    // ---------- fluxo (quadro largo) ----------
    const W = Math.max(860, Math.min(1180, Math.round(largura || 1016))), K = 250, G = 12, MIN = 36, x0 = Math.round(W * 0.222), xm1 = Math.round(W * 0.392), xm2 = W - xm1, x3 = W - x0, meio = W / 2;
    const esc = { at: T.at ? K / T.at : 0, ca: T.ca ? K / T.ca : 0 };
    const col = (alts) => { const h = alts.map((x) => Math.max(x, MIN)); return { h, H: h.reduce((a, b) => a + b, 0) + G * (h.length - 1) }; };
    const cM = col(linhas.map((l) => Math.max(somaL(l, "at") * esc.at, somaL(l, "ca") * esc.ca))), cL = { at: col(MOTIVO.map(([k]) => somaK("at", k) * esc.at)), ca: col(ETAPA.map(([k]) => somaK("ca", k) * esc.ca)) };
    const H = Math.max(cM.H, cL.at.H, cL.ca.H), topo = (c) => { let y = (H - c.H) / 2; return c.h.map((h) => { const v = y; y += h + G; return v; }); };
    const yM = topo(cM), y = { at: topo(cL.at), ca: topo(cL.ca) };
    const g = sv("g", { transform: "translate(0,34)" }), fracas = [], fortes = [];
    const fita = (xa, a, xb, b, h, cls) => { const m = (xa + xb) / 2; return sv("path", { class: cls, d: `M${xa},${a}C${m},${a} ${m},${b} ${xb},${b}V${b + h}C${m},${b + h} ${m},${a + h} ${xa},${a + h}Z` }); };
    for (const q of ["at", "ca"]) {
      const usado = LADO[q].nomes.map(([k], j) => y[q][j] + (cL[q].h[j] - somaK(q, k) * esc[q]) / 2);
      linhas.forEach((l, i) => { let yl = yM[i] + (cM.h[i] - somaL(l, q) * esc[q]) / 2;
        LADO[q].nomes.forEach(([k, nome], j) => { const n = num(l, q, k), h = n * esc[q]; if (!n) return;
          const on = sel && !O.faixa[q] ? l === sel : top[q] && l === top[q].l && k === top[q].k;
          const cls = `dov-f ${q}${on ? " on" : ""}`, p = q === "at" ? fita(x0, usado[j], xm1, yl, h, cls) : fita(xm2, yl, x3, usado[j], h, cls);
          p.append(sv("title", {}, `${nome} em ${l.rot}: ${n0(n)}`)); p.addEventListener("click", () => clicar(q, l, k));
          (on ? fortes : fracas).push(p); yl += h; usado[j] += h; }); });
    }
    g.append(...fracas, ...fortes);
    const no = (x, yy, h, cls) => sv("rect", { class: cls, x, y: yy, width: 10, height: h ? Math.max(h, 2) : 0, rx: 3 });
    const txt = (x, yy, cls, anc, t) => sv("text", { x, y: yy, class: cls, "text-anchor": anc }, t);
    const corta = (t, max) => (t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t);
    const base = { at: sel ? somaL(sel, "at") : T.at, ca: sel ? somaL(sel, "ca") : T.ca };
    for (const q of ["at", "ca"]) LADO[q].nomes.forEach(([k, nome], j) => {
      const tot = somaK(q, k), h = tot * esc[q], c = y[q][j] + cL[q].h[j] / 2, n = sel ? num(sel, q, k) : tot, esq = q === "at";
      g.append(no(esq ? x0 - 12 : x3 + 2, c - h / 2, h, "dov-no " + q), txt(esq ? x0 - 22 : x3 + 22, c - 3, "t", esq ? "end" : "start", nome),
        txt(esq ? x0 - 22 : x3 + 22, c + 14, "m", esq ? "end" : "start", `${n0(n)} · ${n1(base[q] ? (n * 100) / base[q] : 0)}%${esq && !hora && Number(o.pedidos) && n ? ` · −${n1((n * 100) / Number(o.pedidos), 2)} no SLA` : ""}`));
    });
    linhas.forEach((l, i) => { const c = yM[i] + cM.h[i] / 2, a = somaL(l, "at") * esc.at, b = somaL(l, "ca") * esc.ca, ap = sel && sel !== l ? " ap" : "";
      const pcts = `${n1(T.at ? (somaL(l, "at") * 100) / T.at : 0)}% · ${n1(T.ca ? (somaL(l, "ca") * 100) / T.ca : 0)}%`;
      const n = sv("g", { class: "dov-linha" + ap, role: "button", tabindex: 0, "aria-pressed": String(sel === l), "aria-label": `${l.rot}: ${n0(somaL(l, "at"))} atrasos e ${n0(somaL(l, "ca"))} cancelados` },
        sv("rect", { class: "dov-alvo", x: xm1 + 16, y: c - 20, width: xm2 - xm1 - 32, height: 40, rx: 8 }),
        no(xm1 + 2, c - a / 2, a, "dov-no at"), no(xm2 - 12, c - b / 2, b, "dov-no ca"), txt(meio, c - 3, "t", "middle", corta(l.rot, 24)), txt(meio, c + 14, "m", "middle", pcts), sv("title", {}, l.rot));
      n.addEventListener("click", () => escolher(l.id));
      n.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); escolher(l.id); document.querySelector("#de-onde-vem .dov-linha[aria-pressed=true]")?.focus(); } });
      g.append(n); });
    const rotMeio = todas ? "Cidade" : "Parceiro";
    const fluxo = sv("svg", { class: "dov-fluxo", viewBox: `0 0 ${W} ${Math.ceil(H) + 40}`, role: "group", "aria-label": "Motivos dos atrasos, " + (todas ? "cidades" : "parceiros") + " e etapas dos cancelamentos" },
      txt(0, 12, "c", "start", tituloLado("at", T.at)), txt(meio, 12, "c", "middle", `${rotMeio}: % dos atrasos · % dos cancelados`), txt(W, 12, "c", "end", tituloLado("ca", T.ca)), g);

    // ---------- barras (quadro estreito) ----------
    const barras = el("div", { class: "dov-barras" },
      el("label", {}, rotMeio + " ", el("select", { onchange: (e) => { O.linha = e.target.value || null; O.faixa = {}; redesenhar(); } },
        el("option", { value: "", text: todas ? "Todas as cidades" : "Todos os parceiros" }), linhas.map((l) => { const op = el("option", { value: l.id, text: l.rot }); op.selected = sel === l; return op; }))),
      ["at", "ca"].map((q) => lista(tituloLado(q, base[q]), LADO[q].nomes.map(([k, nome]) => ({ k, nome, n: sel ? num(sel, q, k) : somaK(q, k) })).filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => {
        const l = sel || linhas.filter((y) => !y.outras && num(y, q, x.k)).sort((a, b) => num(b, q, x.k) - num(a, q, x.k))[0];
        return barra(q, x, base[q], { on: top[q] && top[q].k === x.k, aoClicar: l ? () => clicar(q, l, x.k) : null, meta: !sel && l ? `mais em ${l.rot} (${n0(num(l, q, x.k))})` : null }); }))));

    // ---------- as frases ----------
    const frase = (q) => { const m = top[q]; if (!m) return el("div", { class: "dov-frase" }, el("p", { text: q === "at" ? "Nenhum atraso." : "Nenhum cancelamento." }));
      const L = LADO[q], pct = (n, t) => `${n1(t ? (n * 100) / t : 0)}%`, nome = el("b", { text: nomeDe(q, m.k) });
      const partes = O.faixa[q] ? [nome, ` em ${m.l.rot}: ${App.u.plural(m.n, L.um, L.varios)} (${pct(m.n, T[q])} ${L.dos}).`]
        : sel ? [el("b", { text: sel.rot }), ` tem ${pct(somaL(sel, q), T[q])} ${L.dos}. O que mais pesa: `, nome, ` (${n0(m.n)}).`]
        : m.pedido ? [nome, `: ${App.u.plural(somaK(q, m.k), L.um, L.varios)} (${pct(somaK(q, m.k), T[q])}). Mais em ${m.l.rot} (${n0(m.n)}).`]
        : [q === "at" ? "Maior origem dos atrasos: " : "Maior origem dos cancelamentos: ", nome, ` em ${m.l.rot}, ${App.u.plural(m.n, L.um, L.varios)} (${pct(m.n, T[q])}).`];
      const ac = acaoDe(q, m.k, m.l, todas, acoes), s = !sel && !O.faixa[q] && o.subiu?.[q]?.n - o.subiu?.[q]?.antes >= 5 && o.subiu[q]; // diferença de poucos pedidos não é notícia
      return el("div", { class: "dov-frase" }, el("p", {}, partes),
        s ? el("p", { class: "dov-subiu" }, "O que mais subiu: ", el("b", { text: nomeDe(q, s.chave) }), ` em ${todas ? curta(s.nome) : s.nome}, de ${n0(s.antes)} para ${n0(s.n)}.`) : null,
        ac ? el("button", { class: "btn small", type: "button", onclick: ac[1] }, ac[0]) : null); };
    const nota = o.comparavel ? `O que mais subiu compara com ${App.u.dia(o.comp_de)} a ${App.u.dia(o.comp_ate)}.` : "Sem dados suficientes do período anterior para dizer o que subiu.";
    sec.append(cab(sel || Object.keys(O.faixa).length ? el("button", { class: "btn small", type: "button", onclick: () => { O.linha = null; O.faixa = {}; redesenhar(); } }, "Limpar escolha") : null),
      el("div", { class: "dov-corpo" + (O.chave !== chaveDe(o, o.dow == null ? null : [o.dow, o.hora], comparar) ? " espera" : "") }, fluxo, barras, el("div", { class: "dov-frases" }, frase("at"), frase("ca")), sel || Object.keys(O.faixa).length ? null : el("p", { class: "meta dov-nota", text: nota })));
    return sec;
  }

  // ---------- Por cidade (só em Todas as cidades) ----------
  function porCidade(d, { abrir, varTxt, varCls }) {
    const cor = (ruim) => (ruim == null ? "" : ruim ? "mon-cor-bad" : "mon-cor-ok");
    return el("section", { class: "panel mon-sec", id: "por-cidade" },
      el("div", { class: "mon-lista-cab" }, el("h3", { text: "Por cidade" }), el("span", { class: "meta", text: "as mais longe da meta primeiro" })),
      el("div", { class: "tablewrap mon-tabela" }, el("table", {},
        el("thead", {}, el("tr", {}, ["Cidade", "Entregas", "SLA", "Cancelamentos", "Tempo até associar", "Tempo de entrega", ""].map((h) => el("th", { scope: "col", text: h })))),
        el("tbody", {}, (O.todasCid ? d.por_cidade : d.por_cidade.slice(0, 10)).map((c) => {
          const dif = c.meta_tempo == null ? null : c.sla - c.meta_tempo, ds = c.sla_antes == null ? null : c.sla - c.sla_antes;
          return el("tr", {},
            el("td", {}, el("button", { type: "button", class: "link-ficha", onclick: () => abrir(c.cidade), text: curta(c.cidade) }), el("span", { class: "meta mon-sub", text: c.cidade.slice(-2) })),
            el("td", { "data-r": "Entregas", text: n0(c.pedidos) }),
            el("td", { "data-r": "SLA" }, el("b", { class: cor(dif == null ? null : dif < 0), text: `${n1(c.sla)}%` }),
              el("span", { class: "meta mon-sub", text: dif == null ? "sem meta" : `meta ${n1(c.meta_tempo)}% · ${dif < 0 ? `falta ${n1(-dif)}` : "na meta"}` }),
              ds == null ? null : el("span", { class: "mon-sub mon-dif " + (Math.abs(ds) < 0.5 ? "" : ds < 0 ? "bad" : "ok"), text: Math.abs(ds) < 0.5 ? "igual ao anterior" : `${ds < 0 ? "piorou" : "melhorou"} ${n1(Math.abs(ds))} pt` })),
            el("td", { "data-r": "Cancelamentos" }, el("b", { class: cor(c.meta_canc == null ? null : c.canc_pct > c.meta_canc), text: `${n1(c.canc_pct)}%` }), el("span", { class: "meta mon-sub", text: c.meta_canc == null ? n0(c.cancelados) : `${n0(c.cancelados)} · meta até ${n1(c.meta_canc)}%` })),
            el("td", { "data-r": "Tempo até associar" }, el("b", { text: c.assoc == null ? "—" : `${n1(c.assoc)} min` }), el("span", { class: varCls(c.assoc_var) + " mon-sub", text: varTxt(c.assoc_var) })),
            el("td", { "data-r": "Tempo de entrega" }, el("b", { text: c.total == null ? "—" : `${Math.round(c.total)} min` }), el("span", { class: varCls(c.total_var) + " mon-sub", text: varTxt(c.total_var) })),
            el("td", { class: "mon-acoes" }, el("button", { class: "btn small", type: "button", "aria-label": "Abrir " + curta(c.cidade), onclick: () => abrir(c.cidade) }, "Abrir a cidade")));
        })))),
      d.por_cidade.length > 10 && !O.todasCid ? el("div", { class: "actions mon-mais" }, el("button", { class: "btn", type: "button", onclick: (e) => { O.todasCid = true; e.currentTarget.closest("section").replaceWith(porCidade(d, { abrir, varTxt, varCls })); } }, `Ver todas (${d.por_cidade.length})`)) : null);
  }
  App.origem = { quadro, porCidade, curta, limpar: () => { O.linha = null; O.faixa = {}; } };
})();
