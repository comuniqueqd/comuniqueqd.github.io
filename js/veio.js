// 0.10.0 (spec docs/specs/inicio-ficha-calendario.md, B0): faixa "Você veio da tela inicial".
// Quem clica num número da tela inicial chega na tela citada com a faixa no topo: o número (igual ao da tela
// inicial), por que está assim e até 3 itens relacionados, cada um com botão. Quem abre a mesma tela pelo menu
// vê a tela como sempre. App.veio(dados) guarda a faixa e troca de tela; depois de cada desenho, pintar() a
// coloca logo abaixo do título da tela certa e a tira quando a pessoa sai dela.
(() => {
  const App = window.App;
  const { el } = App.u;
  const S = App.S;

  // dados: { hash, de, numero, sub, porque: [[rótulo, valor, ruim?]], rel: [{ txt, btn, fn }], antes() }
  function veio(dados) {
    const [mod, aba] = dados.hash.replace(/^#/, "").split("/");
    S.veio = { ...dados, mod, aba: aba || null };
    try { dados.antes?.(); } catch (e) { console.error(e); }
    // antes() pode já ter trocado o endereço: aí o hashchange desenha a tela nova
    if (location.hash !== dados.hash) location.hash = dados.hash;
    else if (App.atual?.mod === mod && (!aba || App.atual?.aba === aba)) App.render();
  }

  function fechar() { S.veio = null; document.querySelectorAll(".veio-faixa").forEach((x) => x.remove()); }

  function faixa(v) {
    const porque = (v.porque || []).filter(Boolean);
    const rel = (v.rel || []).filter(Boolean).slice(0, 3);
    return el("section", { class: "veio-faixa", "aria-label": "Você veio da tela inicial" },
      el("div", { class: "veio-topo" },
        el("span", {}, "Você veio da tela inicial: ", el("b", { text: v.de })),
        el("span", { class: "veio-botoes" },
          el("a", { class: "btn small", href: "#inicio", onclick: () => { S.veio = null; } }, "Voltar ao início"),
          el("button", { class: "btn small link", type: "button", onclick: fechar }, "Fechar"))),
      el("div", { class: "veio-cols" },
        el("div", { class: "veio-c" }, el("span", { class: "veio-r", text: "O número" }), el("b", { class: "veio-num", text: v.numero }),
          v.sub ? el("span", { class: "meta", text: v.sub }) : null),
        porque.length ? el("div", { class: "veio-c" }, el("span", { class: "veio-r", text: "Por que está assim" }),
          el("dl", { class: "veio-pq" }, ...porque.flatMap(([r, val, ruim]) => [el("dt", { text: r }), el("dd", { class: ruim ? "ruim" : "", text: val })]))) : null,
        rel.length ? el("div", { class: "veio-c veio-rel" }, el("span", { class: "veio-r", text: "Relacionado" }),
          el("ul", {}, ...rel.map((r) => el("li", {}, el("span", { text: r.txt }),
            r.btn ? el("button", { class: "btn small", type: "button", onclick: () => r.fn?.() }, r.btn) : null)))) : null));
  }

  function pintar() {
    const v = S.veio;
    document.querySelectorAll(".veio-faixa").forEach((x) => x.remove());
    if (!v) return;
    if (App.atual?.mod !== v.mod || (v.aba && App.atual?.aba !== v.aba)) {
      // ainda trocando de tela (o endereço já é o da faixa): espera o próximo desenho
      if (!location.hash.startsWith(v.hash)) S.veio = null;
      return;
    }
    const mod = App.modulos[App.atual.mod];
    const sec = mod && document.getElementById(mod.abas.find((x) => x.id === App.atual.aba)?.secao);
    if (!sec || sec.hidden) return;
    const f = faixa(v), h = sec.querySelector(":scope > h2");
    if (h) h.after(f); else sec.prepend(f);
  }

  const renderOriginal = App.render;
  App.render = function () {
    renderOriginal.apply(this, arguments);
    try { pintar(); } catch (e) { console.error(e); }
  };
  App.veio = veio;
  App.veioFechar = fechar;
})();
