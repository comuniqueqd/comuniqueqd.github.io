// 0.12.0 "Resumo da semana" (spec docs/specs/inicio-ficha-calendario.md, F9): uma página para imprimir ou copiar, de segunda
// a domingo. Aberta pelo Calendário (abra uma semana e clique em Resumo da semana). Só leitura, para todos os papéis das restrições.
(() => {
  const App = window.App;
  const { $, el, rpc, msgErro, toast, carregandoEl } = App.u;
  const plural = (n, um, varios) => App.u.plural(n, um, varios);
  const NIVEIS = ["Tranquilo", "Atenção", "Alto", "Crítico", "Extremo"], DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const R = { cidade: "", ini: null, d: null, erro: null, seq: 0, cidades: [] };

  const n1 = (v) => (v == null ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const n0 = (v) => (v == null ? "—" : Math.round(Number(v)).toLocaleString("pt-BR"));
  const somaDias = (iso, n) => { const x = new Date(iso + "T12:00:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const dow = (iso) => new Date(iso + "T12:00:00").getDay();
  const semanaDe = (iso) => somaDias(iso, -((dow(iso) + 6) % 7));
  const ddmm = (iso) => App.u.dia(iso).slice(0, 5);
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  const diaTxt = (iso) => `${DIAS[dow(iso)]} ${ddmm(iso)}`;
  const curta = (c) => String(c || "").replace(/ - [A-Z]{2}$/, "").toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());

  function abrir(cidade, ini) { R.cidade = cidade; R.ini = semanaDe(ini); R.d = null; location.hash = "#calendario/resumo"; }

  async function carregar() {
    const seq = ++R.seq;
    try {
      const hojeC = await rpc("monitor_calendario", { p_cidade: R.cidade || null, p_mes: R.ini ? R.ini.slice(0, 8) + "01" : null });
      if (seq !== R.seq) return;
      if (hojeC.vazio) { R.d = { vazio: true }; R.erro = null; return; }
      R.cidades = hojeC.cidades;
      R.cidade = hojeC.todas ? hojeC.cidades[0] : hojeC.cidade;
      R.ini = R.ini || semanaDe(hojeC.hoje);
      const cid = R.cidade, ini = R.ini, fim = somaDias(ini, 6), dias = new Map(hojeC.todas ? [] : hojeC.dias.map((x) => [x.dia, x]));
      const meses = [...new Set([ini, fim, somaDias(ini, 13)].map((x) => x.slice(0, 8) + "01"))].filter((m) => hojeC.todas || m !== hojeC.mes.slice(0, 10));
      const passou = ini < hojeC.hoje;
      const [num, plan, foi, mot, ...outros] = await Promise.all([
        rpc("numeros_da_semana", { p_cidade: cid, p_dia: ini }), rpc("planejamento_da_semana", { p_cidade: cid, p_dia: ini }),
        passou ? rpc("como_foi_planejamento", { p_cidade: cid, p_de: ini, p_ate: fim }) : null,
        passou ? rpc("monitor_cidade_causas", { p_cidade: cid, p_de: ini, p_ate: fim }) : null,
        ...meses.map((m) => rpc("monitor_calendario", { p_cidade: cid, p_mes: m }))]);
      if (seq !== R.seq) return;
      for (const o of outros) for (const x of o?.dias || []) dias.set(x.dia, x);
      const sete = (de) => Array.from({ length: 7 }, (_, k) => dias.get(somaDias(de, k))).filter(Boolean);
      R.d = { num, plan: plan?.semana?.dias || [], foi: foi?.dias || [], alvo: Number(foi?.assoc_alvo ?? 1.5), causas: mot?.causas || [], semana: sete(ini), proxima: sete(somaDias(ini, 7)), hoje: hojeC.hoje };
      R.erro = null;
    } catch (e) { if (seq === R.seq) R.erro = msgErro(e); }
  }
  async function trocar(cidade, ini) { R.cidade = cidade; R.ini = ini; R.d = null; render(); await carregar(); render(); }

  // ---------- o conteúdo, uma vez só: a tela e o texto copiado saem daqui ----------
  function numeros() {
    const { num } = R.d, s = num?.semana, a = num?.antes || {}, m = num?.meta || {};
    if (!s) return [];
    const dif = (v, b, un, menor) => { if (v == null || b == null) return null; const x = v - b, casas = un === "" ? 0 : 1, r = Number(x.toFixed(casas));
      return { txt: r === 0 ? "igual à semana anterior" : `${r > 0 ? "+" : "−"}${casas ? n1(Math.abs(r)) : n0(Math.abs(r))}${un} contra a semana anterior`, cls: r === 0 ? "igual" : (r < 0) === !!menor ? "melhor" : "pior" }; };
    const da = m.da_cidade ? "da cidade" : "geral";
    return [
      { rot: "Em até 30 min", v: `${n1(s.no_prazo)}%`, dif: dif(s.no_prazo, a.no_prazo, " pt"), meta: m.no_prazo == null ? null : `meta ${da}: ${n1(m.no_prazo)}%`, bom: m.no_prazo == null ? null : s.no_prazo >= m.no_prazo },
      { rot: "Cancelamentos", v: `${n1(s.canc_pct)}%`, dif: dif(s.canc_pct, a.canc_pct, " pt", true), meta: m.canc_pct == null ? null : `meta ${da}: até ${n1(m.canc_pct)}%`, bom: m.canc_pct == null ? null : s.canc_pct <= m.canc_pct },
      { rot: "Entregas", v: n0(s.entregas), dif: dif(s.entregas, a.entregas, ""), meta: m.entregas == null ? null : `meta ${num.dias === 7 ? "da semana" : `de ${plural(num.dias, "dia", "dias")}`}: ${n0(m.entregas)}`, bom: m.entregas == null ? null : s.entregas >= m.entregas },
      { rot: "Entregadores ativos", v: n0(s.ativos), dif: dif(s.ativos, a.ativos, ""), meta: null, bom: null }];
  }
  // dias da semana com nível Atenção ou pior
  const riscos = (l) => l.filter((x) => x.nivel >= 1);
  const porque = (x) => [x.p_clima > 0 ? "chuva" : null, x.p_tempo > 0 ? "tempo de entrega pior" : null, x.p_canc > 0 ? "mais cancelamentos" : null, x.p_assoc > 0 ? "demora para associar" : null,
    x.p_meta_tempo || x.p_meta_canc ? "fora da meta" : null, x.feriado ? `feriado (${x.feriado})` : null].filter(Boolean).join(", ");
  // na convocação o veredito compara entregadores na rua; "igual" sozinho não diria o quê
  const comoAviso = (a, foi) => { const v = App.calDia.vereditoAviso(a, R.d.alvo, foi); return a.tipo === "convocacao" && v.cls === "igual" ? "mesmo número de entregadores da semana anterior" : v.tit.toLowerCase(); };
  function planejado() {
    const { grupos, contaFoi } = App.calDia;
    return R.d.plan.map((p) => {
      const foi = R.d.foi.find((f) => f.dia === p.dia), av = [...grupos(p.faixas, "convocacao"), ...grupos(p.faixas, "atencao")];
      if (!p.combinados && !av.length && !p.missao_cidade && !p.planejado) return null;
      const oque = [p.combinados ? plural(p.combinados, "combinado", "combinados") : null,
        ...av.map((g) => (g.tipo === "convocacao" ? `convocação das ${g.de}h às ${g.ate}h` : `atenção das ${g.de}h às ${g.ate}h`)), p.missao_cidade ? "missão de cidade" : null].filter(Boolean).join(" · ") || "só observação ou quadro citado";
      let como = p.dia >= R.d.hoje ? "ainda vai acontecer" : "aguardando os dados";
      if (foi?.dados) {
        const k = contaFoi([foi]);
        como = [k.cs.length ? `${k.rodaram} de ${k.cs.length} ${k.cs.length === 1 ? "combinado rodou" : "combinados rodaram"}` : null,
          ...(foi.avisos || []).map((a) => `${a.tipo === "convocacao" ? "convocação" : "atenção"} ${a.de}h: ${comoAviso(a, foi)}`)].filter(Boolean).join(" · ") || "—";
      } else if (p.dia < R.d.hoje && !p.combinados && !av.length) como = "—";
      return { dia: p.dia, oque, como };
    }).filter(Boolean);
  }
  // a "próxima semana" do resumo: só dias que ainda vão acontecer; na semana de hoje, é o resto dela
  const proximos = () => riscos(R.d.proxima).filter((x) => x.dia >= R.d.hoje);
  const proxTit = () => { const de = somaDias(R.ini, 7), resto = de < R.d.hoje && somaDias(R.ini, 13) >= R.d.hoje;
    return `${resto ? "Resto desta semana" : somaDias(R.ini, 13) < R.d.hoje ? "Semana seguinte" : "Próxima semana"} (${ddmm(resto ? R.d.hoje : de)} a ${ddmm(somaDias(R.ini, 13))})`; };
  const motivos = () => R.d.causas.filter((c) => c.n > 0).slice(0, 5).map((c) => ({ nome: App.calDia.CAUSAS.find((z) => z[0] === c.causa)?.[1] || c.causa, pct: c.pct, n: c.n }));
  const proximaTxt = (rs) => { const sem = rs.filter((x) => !x.planejado).length;
    return !rs.length ? "Nenhum dia de risco previsto." : `${plural(rs.length, "dia de risco", "dias de risco")}, ${sem ? `${sem} sem planejamento` : rs.length === 1 ? "já com planejamento" : "todos com planejamento"}.`; };
  const titulo = () => `${curta(R.cidade)}, semana de ${ddmm(R.ini)} a ${App.u.dia(somaDias(R.ini, 6))}`;
  const ateTxt = () => { const n = R.d.num; return !n?.dias ? "Os pedidos desta semana ainda não chegaram do Tableau." : n.dias < 7 ? `Números de ${plural(n.dias, "dia", "dias")}, até ${diaTxt(n.ate)}, contra os mesmos dias da semana anterior.` : "Números dos 7 dias, contra a semana anterior."; };

  function texto() {
    const rs = riscos(R.d.semana), pl = planejado(), mo = motivos(), px = proximos();
    const bloco = (t, l) => ["", t, ...l];
    return [`Resumo da semana: ${titulo()}`, ateTxt(), ...numeros().map((x) => `- ${x.rot}: ${x.v}${[x.dif?.txt, x.meta].filter(Boolean).length ? ` (${[x.dif?.txt, x.meta].filter(Boolean).join("; ")})` : ""}`),
      ...bloco("Dias de risco", rs.length ? rs.map((x) => `- ${cap(diaTxt(x.dia))}: ${NIVEIS[x.nivel].toLowerCase()}${porque(x) ? ` (${porque(x)})` : ""}`) : ["- Nenhum"]),
      ...bloco("O que foi planejado e como foi", pl.length ? pl.map((p) => `- ${cap(diaTxt(p.dia))}: ${p.oque}. Como foi: ${p.como}`) : ["- Nenhum planejamento"]),
      ...(mo.length ? bloco("Maiores motivos dos atrasos", mo.map((m) => `- ${m.nome}: ${n1(m.pct)}%`)) : []),
      ...bloco(proxTit(), [proximaTxt(px), ...px.map((x) => `- ${cap(diaTxt(x.dia))}: ${NIVEIS[x.nivel].toLowerCase()}, ${x.planejado ? "planejado" : "sem planejamento"}`)])].join("\n");
  }
  async function copiar() { try { await navigator.clipboard.writeText(texto()); toast("Resumo copiado."); App.uso?.("botao:resumo_semana"); } catch { toast("Não consegui copiar."); } }
  function imprimir() {
    const sec = $("#v-cal-resumo"), antes = document.title;
    sec.classList.add("imprimir"); document.title = `Resumo da semana ${curta(R.cidade)} ${R.ini}`;
    addEventListener("afterprint", () => { sec.classList.remove("imprimir"); document.title = antes; }, { once: true });
    print();
  }

  const selo = (x) => el("span", { class: `pill ${x.nivel >= 3 ? "bad" : x.nivel >= 1 ? "warn" : "ok"}`, text: NIVEIS[x.nivel] });
  function render() {
    const box = $("#cr-corpo"), sel = $("#cr-cidade");
    sel.replaceChildren(...R.cidades.map((c) => el("option", { value: c, text: c }))); if (R.cidade) sel.value = R.cidade;
    $("#cr-semana").textContent = R.ini ? `${ddmm(R.ini)} a ${ddmm(somaDias(R.ini, 6))}` : "";
    for (const b of ["#cr-copiar", "#cr-imprimir"]) $(b).disabled = !R.d || !!R.d.vazio || !!R.erro;
    if (R.erro) return box.replaceChildren(el("p", { class: "warn-msg", role: "alert", text: R.erro }));
    if (!R.d) return box.replaceChildren(carregandoEl());
    if (R.d.vazio) return box.replaceChildren(App.u.vazio("Ainda não há pedidos do Tableau", "O resumo aparece quando um moderador enviar os dados."));
    const rs = riscos(R.d.semana), pl = planejado(), mo = motivos(), px = proximos(), mx = Math.max(1, ...mo.map((m) => Number(m.pct)));
    const linha = (x, fim) => el("li", {}, el("b", { text: cap(diaTxt(x.dia)) }), selo(x), el("span", { class: "meta", text: fim }));
    box.replaceChildren(el("article", { class: "panel cr-folha" },
      el("header", { class: "cr-cab" }, el("h3", { text: titulo() }), el("p", { class: "meta", text: ateTxt() })),
      numeros().length ? el("div", { class: "cr-nums" }, numeros().map((x) => el("div", { class: "cr-num" }, el("span", { class: "r", text: x.rot }), el("b", { text: x.v }),
        x.dif ? el("span", { class: `cr-dif ${x.dif.cls}`, text: x.dif.txt }) : null,
        x.meta ? el("span", { class: "meta", text: `${x.meta} · ` }, x.bom ? "dentro" : el("b", { class: "cr-fora", text: "fora" })) : null))) : "",
      el("div", { class: "cr-duas" },
        el("section", {}, el("h4", { text: "Dias de risco" }), rs.length ? el("ul", { class: "cr-dias" }, rs.map((x) => linha(x, porque(x)))) : el("p", { class: "meta", text: "Nenhum dia de risco nesta semana." })),
        mo.length ? el("section", {}, el("h4", { text: "Maiores motivos dos atrasos" }), el("ul", { class: "cr-mot" }, mo.map((m) => el("li", {}, el("span", { text: m.nome }), el("b", { text: `${n1(m.pct)}%` }),
          el("i", { "aria-hidden": "true", style: `--w:${Math.round((Number(m.pct) / mx) * 100)}%` }))))) : ""),
      el("section", {}, el("h4", { text: "O que foi planejado e como foi" }), pl.length
        ? el("ul", { class: "cr-plan" }, pl.map((p) => el("li", {}, el("b", { text: cap(diaTxt(p.dia)) }), el("span", { text: p.oque }), el("span", { class: "cr-como", text: cap(p.como) }))))
        : el("p", { class: "meta", text: "Nenhum dia desta semana teve planejamento." })),
      el("section", {}, el("h4", { text: proxTit() }), el("p", { text: proximaTxt(px) }),
        px.length ? el("ul", { class: "cr-dias" }, px.map((x) => linha(x, x.planejado ? "planejado" : "sem planejamento"))) : "")));
  }
  $("#cr-cidade").addEventListener("change", (e) => trocar(e.target.value, R.ini));
  $("#cr-antes").addEventListener("click", () => R.ini && trocar(R.cidade, somaDias(R.ini, -7)));
  $("#cr-depois").addEventListener("click", () => R.ini && trocar(R.cidade, somaDias(R.ini, 7)));
  $("#cr-copiar").addEventListener("click", copiar);
  $("#cr-imprimir").addEventListener("click", imprimir);
  App.resumoSemana = { abrir, carregar, render };
})();
