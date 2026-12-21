// 0.5.0 (spec do Calendário, item 10): "A semana em [cidade]", quadro do Atendimento (a tela inicial do suporte).
// Só leitura: hoje e os 6 dias seguintes com a cor do nível e os ícones do Calendário; ao abrir um dia, o porquê, os 4
// quadrinhos da previsão e, quando há planejamento, o que foi planejado (sem valores e sem telefone: o banco não manda).
// Dados: semana_cidade (planejamento e cidades em atenção hoje), monitor_calendario (nível e pontos) e, só para o dia aberto,
// detalhe_dia_calendario. Se o banco ainda não tem as funções, o quadro some e o resto da tela segue normal.
(() => {
  "use strict";
  const { u } = App;
  const { $, el, rpc } = u;
  const NIVEIS = ["Tranquilo", "Atenção", "Alto", "Crítico", "Extremo"];
  const NIVEL_HOJE = ["", "atenção hoje", "alto hoje", "crítico hoje", "extremo hoje"];
  const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const DIAS_C = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const LS_CIDADE = "comunique-semana-cidade", LS_REDUZIDA = "comunique-semana-reduzida";
  const lerLS = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const gravarLS = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* sem armazenamento: segue sem lembrar */ } };

  const QUADROS = { jatemos: "O que já temos", movimento: "Movimento da cidade", previsao: "Previsão", comecaram: "Engajamento dos novos entregadores",
    bons: "Bons entregadores", tarefas: "Tarefas agendadas", novos: "Entregadores novos", ativos: "Entregadores ativos" };
  const W = { mot: {}, cid: null, cidades: [], dados: null, cal: {}, pior: {}, sel: 0, det: {}, reduzido: lerLS(LS_REDUZIDA) === "1", trab: -1, atenTodas: false,
    em: 0, erro: false, vazio: false, carregando: false, seq: 0, iniciou: false };

  const n1 = (v) => Number(v).toFixed(1).replace(".", ",");
  const h = (n) => `${Number(n)}h`;
  const maiusc = (s) => String(s).replace(/^./, (c) => c.toUpperCase());
  // "LAGARTO - SE" → "Lagarto"; "TOBIAS BARRETO - SE" → "Tobias Barreto"
  const curta = (c) => String(c || "").split(" - ")[0].toLowerCase().split(" ")
    .map((w, i) => (i > 0 && ["de", "da", "do", "das", "dos"].includes(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
  const horaTxt = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || "")); return m ? (m[2] === "00" ? `${+m[1]}h` : `${+m[1]}h${m[2]}`) : String(t || ""); };
  const somaDias = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return u.diaChave(d); };
  const mesDe = (iso) => iso.slice(0, 8) + "01";
  const nomeDia = (iso) => DIAS[new Date(iso + "T12:00:00").getDay()];

  // ícones do dia (os mesmos do Calendário): [ícone, texto]; "alerta" é o nível, "tarefa" é o planejamento
  const TEXTO = { alerta: "crítico ou extremo", chuva: "chuva", tempo: "tempo de entrega pior", aguardando: "demora para associar",
    cancelado: "mais cancelamentos", meta: "fora da meta do mês", feriado: "feriado", tarefa: "planejado" };
  function marcasDia(x, planejado) {
    const m = [x.nivel >= 3 ? "alerta" : null, x.p_clima > 0 ? "chuva" : null, x.p_tempo > 0 ? "tempo" : null, x.p_assoc > 0 ? "aguardando" : null,
      x.p_canc > 0 ? "cancelado" : null, x.p_meta_tempo || x.p_meta_canc ? "meta" : null, x.feriado ? "feriado" : null].filter(Boolean);
    return planejado ? [...m.slice(0, 2), "tarefa"] : m.slice(0, 3);
  }
  const porque = (x) => {
    const m = [x.p_clima > 0 ? "chuva" : null, x.p_tempo > 0 ? "tempo de entrega pior" : null, x.p_assoc > 0 ? "demora para associar" : null,
      x.p_canc > 0 ? "mais cancelamentos" : null, x.p_meta_tempo || x.p_meta_canc ? "fora da meta do mês" : null, x.feriado ? `feriado (${x.feriado})` : null].filter(Boolean);
    return `${u.plural(x.pontos || 0, "ponto", "pontos")}${m.length ? ": " + m.join(", ") : ""}`;
  };

  // ---------- carregar ----------
  async function buscar(cid) {
    const hoje = u.diaChave(new Date()), fim = somaDias(hoje, 6);
    const meses = [mesDe(hoje)]; if (mesDe(fim) !== meses[0]) meses.push(mesDe(fim));
    const [sem, ded, ...cals] = await Promise.all([rpc("semana_cidade", { p_cidade: cid }),
      rpc("dedicados_dias", { p_cidade: cid, p_de: hoje, p_ate: fim }).catch(() => null),   // 0.10.1: entregadores dedicados
      ...meses.map((m) => rpc("monitor_calendario", { p_cidade: cid, p_mes: m }))]);
    return { sem, cals, ded };
  }
  async function carregar(cid) {
    const seq = ++W.seq; W.carregando = true; W.erro = false; desenhar();
    try {
      let r = cid ? await buscar(cid) : null;
      if (!r || r.cals[0]?.vazio) {
        // sem cidade guardada (ou ela saiu da lista): a cidade padrão do Calendário
        const hoje = u.diaChave(new Date());
        const c0 = await rpc("monitor_calendario", { p_cidade: null, p_mes: mesDe(hoje) });
        if (c0?.vazio || !c0?.cidade) { if (seq === W.seq) { W.vazio = true; W.carregando = false; W.em = Date.now(); desenhar(); } return; }
        r = await buscar(c0.cidade);
      }
      if (seq !== W.seq) return;
      const c = r.cals[0];
      W.cid = r.sem.cidade || c.cidade; W.dados = r.sem; W.ded = r.ded; W.vazio = false; W.det = {};
      W.cal = {}; for (const k of r.cals) for (const d of k.dias || []) W.cal[d.dia] = d;
      W.cidades = [...new Set([...(c.cidades || []), ...Object.keys(r.sem.niveis_hoje || {}), W.cid])];
      W.pior[W.cid] = Math.max(0, ...(r.sem.dias || []).map((d) => W.cal[d.dia]?.nivel || 0));
      W.em = Date.now(); W.carregando = false; W.sel = Math.min(W.sel, Math.max(0, (r.sem.dias || []).length - 1));
      if (cid && W.cid !== cid) gravarLS(LS_CIDADE, W.cid);
      desenhar();
      if (!W.reduzido) abrirDia();
    } catch (e) {
      if (seq !== W.seq) return;
      console.error("semana_cidade:", e);
      W.erro = true; W.carregando = false; W.em = Date.now(); desenhar();   // banco antigo ou sem acesso: o quadro some, a tela continua
    }
  }
  async function abrirDia() {
    const d = W.dados?.dias?.[W.sel]; if (!d || W.reduzido) return;
    const k = `${W.cid}|${d.dia}`; if (W.det[k]) return;
    W.det[k] = { carregando: true }; desenhar();
    motivos(W.cid);
    try { W.det[k] = await rpc("detalhe_dia_calendario", { p_cidade: W.cid, p_dia: d.dia }); }
    catch (e) { console.error("detalhe_dia_calendario:", e); W.det[k] = { erro: true }; }
    if (W.dados?.dias?.[W.sel]?.dia === d.dia) desenhar();
  }
  // 0.8.3: os 3 maiores motivos dos atrasos da cidade nas últimas 4 semanas (mesma função da aba Cidade do Monitoramento)
  async function motivos(cid) {
    if (!cid || W.mot[cid]) return;
    W.mot[cid] = { carregando: true };
    const hoje = u.diaChave(new Date());
    try { W.mot[cid] = await rpc("monitor_cidade_causas", { p_cidade: cid, p_de: somaDias(hoje, -28), p_ate: hoje }); }
    catch (e) { console.warn("monitor_cidade_causas:", e); W.mot[cid] = { erro: true }; }
    if (W.cid === cid) desenhar();
  }
  // chamado pela tela Atendimento: a cidade guardada, senão a que a pessoa mais registrou (função), senão a padrão
  function iniciar(cidadePreferida) {
    if (W.carregando || (W.iniciou && Date.now() - W.em < 300000)) return;
    W.iniciou = true;
    let c = lerLS(LS_CIDADE) || null;
    if (!c) { try { c = cidadePreferida?.() || null; } catch (_) { c = null; } }
    carregar(c);
  }

  // ---------- desenho ----------
  function ordemCidades() {
    const hojeN = W.dados?.niveis_hoje || {}, aten = new Set((W.dados?.atencao_hoje || []).map((a) => a.cidade));
    const nv = (c) => Number(hojeN[c] || 0), pr = (c) => W.pior[c] || 0;
    const ordem = (a, b) => nv(b) - nv(a) || pr(b) - pr(a) || curta(a).localeCompare(curta(b), "pt-BR");
    const em = W.cidades.filter((c) => nv(c) > 0 || aten.has(c)).sort(ordem);
    const outras = W.cidades.filter((c) => !em.includes(c)).sort(ordem);
    return { em, outras, nv };
  }
  function seletor() {
    const { em, outras, nv } = ordemCidades();
    const op = (c) => el("option", { value: c, text: curta(c) + (nv(c) > 0 ? ` · ${NIVEL_HOJE[nv(c)] || "atenção hoje"}` : ""), selected: c === W.cid });
    const sel = el("select", { id: "wk-cid", "aria-label": "Cidade", onchange: (e) => { gravarLS(LS_CIDADE, e.target.value); W.sel = 0; W.trab = -1; carregar(e.target.value).then(() => $("#wk-cid")?.focus()); } },
      ...(em.length ? [el("optgroup", { label: "Atenção hoje" }, em.map(op)), el("optgroup", { label: "Outras cidades" }, outras.map(op))] : outras.map(op)));
    sel.value = W.cid;
    return sel;
  }
  // 0.7.0: no fim do quadro, só as cidades com horário grave hoje (cada uma com os horários); "planejado" discreto
  function atencaoHoje() {
    const l = (W.dados?.atencao_hoje || []).filter((a) => (a.faixas || []).length);
    if (!l.length) {
      // sem horário grave: as cidades pelo nível do dia, da maior prioridade para a menor
      const pn = Object.entries(W.dados?.niveis_hoje || {}).filter(([, n]) => Number(n) >= 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      if (!pn.length) return el("div", { class: "wk-hoje vazio", role: "group", "aria-label": "Cidades em atenção hoje" },
        el("span", { class: "wk-hoje-rot", text: "Cidades em atenção hoje" }), el("ul", { class: "wk-vazio-l" }, el("li", { text: "Nenhuma cidade em atenção hoje." })));
      const maxN = W.reduzido && !W.atenTodas ? 4 : pn.length;
      return el("div", { class: "wk-hoje", role: "group", "aria-label": "Cidades em atenção hoje" },
        el("span", { class: "wk-hoje-rot", text: "Cidades em atenção hoje:" }),
        ...pn.slice(0, maxN).map(([c, n]) => el("button", { type: "button", class: "wk-hc", "aria-pressed": String(c === W.cid), title: `nível de hoje: ${NIVEIS[n].toLowerCase()} (sem horário grave)`,
          "aria-label": `${curta(c)}: nível de hoje ${NIVEIS[n].toLowerCase()}, sem horário grave`,
          onclick: () => { gravarLS(LS_CIDADE, c); W.sel = 0; W.trab = -1; carregar(c).then(() => $("#wk-cid")?.focus()); } },
          curta(c), el("small", { text: NIVEIS[n].toLowerCase() }))),
        pn.length > maxN ? el("button", { type: "button", class: "btn link wk-mais-cid", onclick: () => { W.atenTodas = true; desenhar(); } }, `mais ${pn.length - maxN}`) : null);
    }
    const max = W.reduzido && !W.atenTodas ? 4 : l.length;
    const itens = l.slice(0, max).map((a) => {
      const fx = a.faixas.map((f) => `${h(f.de)}–${h(f.ate)}`).join(", ");
      const tit = `horário grave hoje: ${a.faixas.map((f) => `das ${h(f.de)} às ${h(f.ate)}`).join(" e ")}${a.planejado ? " · planejado" : ""}`;
      return el("button", { type: "button", class: "wk-hc", "aria-pressed": String(a.cidade === W.cid), title: tit, "aria-label": `${curta(a.cidade)}: ${tit}`,
        onclick: () => { gravarLS(LS_CIDADE, a.cidade); W.sel = 0; W.trab = -1; carregar(a.cidade).then(() => $("#wk-cid")?.focus()); } },
        App.ic("alerta"), curta(a.cidade), el("small", { text: fx }), a.planejado ? el("span", { class: "wk-pl-marca", text: "planejado" }) : null);
    });
    return el("div", { class: "wk-hoje", role: "group", "aria-label": "Cidades em atenção hoje" },
      el("span", { class: "wk-hoje-rot", text: "Cidades em atenção hoje:" }), ...itens,
      l.length > max ? el("button", { type: "button", class: "btn link wk-mais-cid", onclick: () => { W.atenTodas = true; desenhar(); } }, `mais ${l.length - max}`) : null);
  }
  function botaoDia(d, i) {
    const x = W.cal[d.dia] || { nivel: 0 }, t = new Date(d.dia + "T12:00:00"), hoje = d.dia === W.dados.hoje;
    const mk = marcasDia(x, !!d.plano), nv = x.nivel || 0;
    const nd = dedDia(d.dia).length;
    const desc = `${nomeDia(d.dia)} ${u.dia(d.dia)}: ${NIVEIS[nv].toLowerCase()}${d.plano ? ", com planejamento" : ""}${nd ? `, ${u.plural(nd, "dedicado", "dedicados")}` : ""}${mk.length ? " · " + mk.map((k) => TEXTO[k]).join(", ") : ""}`;
    return el("button", { type: "button", role: "tab", id: `wk-d${i}`, class: `wk-d v${nv}${hoje ? " hoje" : ""}`, "aria-selected": String(i === W.sel), "aria-controls": "wk-det",
      tabindex: i === W.sel ? "0" : "-1", "data-wk": String(i), title: desc, "aria-label": desc },
      el("span", { class: "dw", text: DIAS_C[t.getDay()] }), el("span", { class: "dn", text: String(t.getDate()) }),
      el("span", { class: "di", "aria-hidden": "true" }, mk.map((k) => App.ic(k))),
      W.ded?.dedicados?.length ? el("span", { class: "dd", "aria-hidden": "true" }, dedDia(d.dia).length ? [App.ic("entregador"), String(dedDia(d.dia).length)] : []) : null);
  }
  // 0.10.1: dedicados do dia (combinado fixo toda semana): nome e horário, sem valor
  const dedDia = (dia) => { const ids = (W.ded?.dias || []).find((x) => x.dia === dia)?.ids || []; return (W.ded?.dedicados || []).filter((d) => ids.includes(d.id_app)); };
  function dedicados(dia) {
    const l = dedDia(dia);
    if (!l.length) return null;
    return el("div", { class: "wk-sec" }, el("span", { class: "wk-rot", text: "Dedicados (todo dia combinado, sem precisar planejar)" }),
      el("ul", { class: "wk-comb" }, l.map((d) => el("li", {}, el("b", { text: d.nome || d.id_app }),
        el("span", { class: "wk-comb-h", text: App.bloqueios?.turnosDed ? App.bloqueios.turnosDed(d.turnos) : "" }),
        el("span", { class: "etq etq-verde" }, App.ic("entregador"), "dedicado")))));
  }

  // ---- o dia aberto ----
  const quadrinho = (rot, valor, sub) => el("div", { class: "wk-n" }, el("span", { text: rot }), el("b", { text: valor }), sub || el("em", { class: "wk-vazio", "aria-hidden": "true" }, " "));
  // 0.7.0: os horários mais cheios (até 3), não só o primeiro
  function horarioCheio(det) {
    const l = (det.futuro ? det.horas_ref : det.horas?.length ? det.horas : det.horas_ref) || [];
    const m = l.filter((z) => Number(z.pedidos) >= 5).sort((a, b) => Number(b.pedidos) - Number(a.pedidos)).slice(0, 3).map((z) => Number(z.hora)).sort((a, b) => a - b);
    return m.length ? m.map(h).join(", ") : det.sugerido?.hora != null ? `${h(det.sugerido.hora)} às ${h(det.sugerido.hora + 1)}` : "—";
  }
  function climaEl(x) {
    if (!x || x.chance == null) return el("em", { class: "wk-clima" }, "Sem previsão do tempo");
    const chuva = x.p_clima > 0 || /chuv|temporal|garoa/i.test(x.descricao || "");
    const desc = x.descricao ? maiusc(x.descricao) : chuva ? "Chuva" : "Sem chuva";
    const faixa = x.das ? ` das ${horaTxt(x.das)} às ${horaTxt(x.ate)}` : "";
    return el("em", { class: "wk-clima" }, App.ic(chuva ? "chuva" : "sol"), `${desc}${faixa} (${x.chance}%)`);
  }
  function quadrinhos(d, x, det) {
    const p = det.previsao;
    const ped = p?.pedidos_de != null ? `${p.pedidos_de} a ${p.pedidos_ate}` : "—";
    const ent = p?.entregadores ? `cerca de ${p.entregadores}` : "—";
    const assoc = x ? (x.futuro ? (x.s_assoc ?? x.q_assoc) : x.assoc) : null;
    return el("div", { class: "wk-nums" }, quadrinho("Pedidos previstos", ped), quadrinho("Entregadores", ent),
      quadrinho("Horários mais cheios", horarioCheio(det), climaEl(x)), quadrinho("Até associar", assoc != null ? `${n1(assoc)} min` : "—"));
  }
  // "Fique de olho em": só o que está fora do normal, com o motivo (itens 10 e 11 da spec)
  function olho(det, x) {
    const r = det.regras || {}, itens = [];
    for (const o of det.olho || []) {
      if (o.tipo === "associar") itens.push([`${n1(o.valor)} min`, "Tempo até associar", `${Number(r.olho_assoc_min ?? 2)} min ou mais · +${n1(o.acima)} min sobre o normal`]);
      else if (o.tipo === "rotas") itens.push([`${Math.round(o.valor)}%`, `Rotas grandes das ${h(o.de)} às ${h(o.ate)}`,
        `dos pedidos saem com entregadores levando 3 ou mais; nessas rotas ${Math.round(o.atraso_rota)}% atrasam (sozinho: ${Math.round(o.atraso_sozinho)}%)`]);
    }
    const feriado = x?.feriado ? el("span", { class: "meta", text: " dia de feriado: o normal pode não valer" }) : null;
    return el("div", { class: "wk-olho" + (itens.length ? "" : " ok") }, el("span", { class: "wk-olho-rot" }, App.ic("alerta"), "Fique de olho em"),
      itens.length ? el("ul", { class: "wk-olho-l" }, itens.map(([v, n, q]) => el("li", {}, el("span", {}, n, el("small", { text: q })), el("b", { text: v }))))
        : el("ul", { class: "wk-olho-l" }, el("li", {}, el("span", {}, "Nada fora do normal", el("small", { text: "Tempo até associar e tamanho das rotas dentro do normal." })))),
      feriado);
  }
  function listaCombinados(p) {
    const l = p.combinados || [];
    if (!l.length) return el("span", { class: "wk-vazio-t", text: "Nenhum entregador combinado ainda." });
    const R = { atencao: "cobre a atenção", parte: "cobre parte", fora: "fora da atenção" };
    return el("ul", { class: "wk-comb" }, l.map((c) => el("li", {}, el("b", { text: c.nome || "Entregador" }),
      el("span", { class: "wk-comb-h", text: c.de != null ? `${h(c.de)} às ${h(c.ate)}` : c.turno || "" }),
      c.cobre ? el("span", { class: "pill wk-cobre " + c.cobre, text: R[c.cobre] }) : el("span"))));
  }
  // horas seguidas do mesmo tipo viram um aviso só
  function grupos(fs, tipo) {
    const L = (fs || []).filter((f) => f.tipo === tipo).map((f) => f.hora).sort((a, b) => a - b), G = [];
    for (const x of L) { const g = G[G.length - 1]; if (g && g[1] === x) g[1] = x + 1; else G.push([x, x + 1]); }
    return G;
  }
  function mensagensDoDia(p) {
    const l = [];
    for (const [de, ate] of grupos(p.faixas, "convocacao")) l.push([`Mensagem de convocação às ${h(Math.max(de - 1, 0))}`, `lembrete para a equipe mandar a mensagem no grupo dos entregadores para as ${h(de)} às ${h(ate)}`, `${h(Math.max(de - 1, 0))} · convocação no grupo`]);
    for (const [de, ate] of grupos(p.faixas, "atencao")) l.push([`Aviso geral às ${h(Math.max(Math.min(de - 1, 9), 0))}`, `atenção na cidade das ${h(de)} às ${h(ate)}`, `${h(Math.max(Math.min(de - 1, 9), 0))} · aviso geral de atenção`]);
    return l;
  }
  function avisosQueVaoSair(p) {
    const l = mensagensDoDia(p);
    return l.length ? el("div", { class: "wk-sec" }, el("span", { class: "wk-rot", text: "Avisos que vão sair" }),
      el("ul", { class: "wk-avisos" }, l.map(([a, b]) => el("li", {}, App.ic("tempo"), el("span", {}, el("b", { text: a }), el("br"), b))))) : null;
  }
  // 0.7.0: o que está sendo trabalhado no dia aberto (citações do dia e da semana toda, e a observação da semana)
  function semanaDoDia(dia) { const ini = somaDias(dia, -((new Date(dia + "T12:00:00").getDay() + 6) % 7)); return (W.dados?.semanas || []).find((w) => w.inicio === ini); }
  function citados(dia) {
    // 0.8.5: só o que vale para o dia aberto (citado nesse dia ou na semana toda)
    const w = semanaDoDia(dia), l = (w?.citados || []).filter((c) => !c.dia || c.dia === dia);
    if (!l.length && !w?.observacao) return null;
    const aberta = l[W.trab];
    return el("div", { class: "wk-sec" }, el("span", { class: "wk-rot", text: "Trabalhado para esse dia" }),
      w?.observacao ? el("div", { class: "wk-obs" }, el("span", { class: "wk-rot", text: "Observação da semana" }), w.observacao) : null,
      l.length ? el("div", { class: "wk-chips" }, l.map((c, k) => el("button", { type: "button", class: "wk-chip", "aria-expanded": String(k === W.trab),
        onclick: () => { W.trab = W.trab === k ? -1 : k; desenhar(); } }, App.ic("citar"), QUADROS[c.quadro] || c.quadro, c.dia ? null : el("small", { text: " · semana toda" })))) : null,
      !l.length ? null :
      aberta ? el("div", { class: "wk-frase" }, el("p", { text: App.calDia?.comAbertura?.(aberta.quadro, aberta.frase) ?? aberta.frase }),
        (aberta.numeros || []).length ? el("dl", { class: "wk-cita" }, aberta.numeros.map(([a, b]) => el("div", {}, el("dt", { text: String(a) }), el("dd", { text: String(b) })))) : null)
        : el("span", { class: "meta", text: "Toque num quadro para ver o que está sendo trabalhado." }));
  }
  const CAUSA = { loja: "Espera na loja", entregador: "Atraso do entregador", aceite: "Demora para associar", rota: "Rota com vários pedidos", outras: "Soma de pequenas demoras" };
  function quadroMotivos() {
    const m = W.mot[W.cid], l = (m?.causas || []).slice(0, 3);
    return el("div", { class: "wk-n wk-mot" }, el("span", { text: "Maiores motivos dos atrasos" }),
      el("b", { text: !m || m.carregando ? "…" : l.length ? CAUSA[l[0].causa] || l[0].causa : "—" }),
      !m || m.carregando ? el("em", { text: "carregando" }) : m.erro ? el("em", { text: "não deu para carregar agora" })
        : l.length ? el("ul", { class: "wk-mot-l" }, el("li", { text: `${n1(l[0].pct)}% dos atrasos nas últimas 4 semanas` }),
            l.slice(1).map((x, i) => el("li", { text: `${i + 2}º ${CAUSA[x.causa] || x.causa} · ${n1(x.pct)}%` })))
        : el("em", { text: "nenhum atraso nas últimas 4 semanas" }));
  }
  function planejamento(p) {
    const GA = grupos(p.faixas, "atencao"), GC = grupos(p.faixas, "convocacao");
    const cobre = GA.length ? GA.map(([a, b]) => `${h(a)} às ${h(b)}`).join(", ") : "—";
    const conv = GC.length ? `convocação às ${GC.map(([a]) => h(Math.max(a - 1, 0))).join(" e ")}, no grupo` : "sem convocação";
    return el("div", { class: "wk-pl" },
      el("div", { class: "wk-pl-cab" }, el("b", { text: "Planejamento do dia" }), p.por_nome ? el("span", { class: "meta", text: `por ${p.por_nome}` }) : null),
      el("div", { class: "wk-nums tres" },
        el("div", { class: "wk-n" }, el("span", { text: "Atenção na cidade" }), el("b", { text: cobre }), el("em", { text: conv })),
        quadroMotivos(),
        el("div", { class: "wk-n" }, el("span", {}, App.ic("tarefa"), "Missão de cidade"), el("b", { text: p.missao_cidade ? "Sugerida à gestão" : "nenhuma" }), el("em", { text: p.missao_cidade ? "bandeira no Calendário" : "" }))),
      el("div", { class: "wk-sec" }, el("span", { class: "wk-rot", text: "Combinados" }), listaCombinados(p)),
      avisosQueVaoSair(p),
      p.observacao ? el("div", { class: "wk-obs" }, el("span", { class: "wk-rot", text: "Observação" }), p.observacao) : null);
  }
  function detalhe() {
    const d = W.dados.dias[W.sel], x = W.cal[d.dia], hoje = d.dia === W.dados.hoje, nv = x?.nivel || 0;
    const det = W.det[`${W.cid}|${d.dia}`];
    const cab = el("h4", {}, `${nomeDia(d.dia)}, ${u.dia(d.dia)}`, el("span", { class: "tag", text: `${hoje ? "hoje" : "previsão"} · ${NIVEIS[nv].toLowerCase()}` }),
      el("button", { type: "button", class: "btn small wk-min", "aria-expanded": String(!W.reduzido), "aria-controls": "wk-mais", onclick: () => {
        W.reduzido = !W.reduzido; gravarLS(LS_REDUZIDA, W.reduzido ? "1" : "0"); desenhar(); $("#wk-det .wk-min")?.focus(); if (!W.reduzido) abrirDia(); } }, W.reduzido ? "Ver detalhes" : "Reduzir"));
    const linha = el("span", { class: "meta", text: (x ? porque(x) : "Sem dados deste dia") + (W.reduzido && d.plano ? " · com planejamento" : "") });
    if (W.reduzido) return [cab, linha];
    const duvida = W.dados.responsavel ? el("span", { class: "meta", text: `Dúvidas sobre o dia: fale com ${W.dados.responsavel}.` })
      : el("span", { class: "meta", text: `${curta(W.cid)} ainda não tem responsável.` });
    let corpo;
    if (!det || det.carregando) corpo = [u.carregandoEl()];
    else if (det.erro) corpo = [el("span", { class: "meta", text: "Não deu para carregar os detalhes deste dia agora." })];
    else {
      const semDados = det.vazio || !det.semanas;
      corpo = [quadrinhos(d, x, det),
        semDados ? el("span", { class: "meta", text: "Sem histórico suficiente para prever." }) : null,
        semDados ? null : olho(det, x),
        d.plano ? planejamento(d.plano)
          : el("span", { class: "meta", text: "Sem planejamento para este dia." + (d.aviso_responsavel ? " O responsável pela cidade foi avisado." : "") }),
        dedicados(d.dia),
        citados(d.dia)].flat();
    }
    return [cab, linha, el("div", { class: "wk-mais", id: "wk-mais" }, ...corpo.filter(Boolean), duvida)];
  }
  function desenhar() {
    const sec = $("#atd-semana"); if (!sec) return;
    if (W.erro || (W.vazio && !W.dados)) { sec.hidden = true; sec.replaceChildren(); return; }
    sec.hidden = false;
    if (!W.dados) { sec.replaceChildren(el("h3", { text: "A semana da cidade" }), u.carregandoEl()); return; }
    const dias = W.dados.dias || [];
    sec.replaceChildren(
      el("div", { class: "wk-cab" }, el("h3", {}, "A semana em ", seletor())),
      !dias.length ? el("span", { class: "meta", text: "Esta cidade ainda não está nas regras de equipe." })
        : el("div", { class: "wk-dias" + (W.carregando ? " carregando" : ""), role: "tablist", "aria-label": "Dias da semana", onclick: (e) => {
            const b = e.target.closest("[data-wk]"); if (!b) return; W.sel = +b.dataset.wk; W.trab = -1; desenhar(); $(`#wk-d${W.sel}`)?.focus(); abrirDia(); },
          onkeydown: (e) => { if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return; e.preventDefault();
            W.sel = (W.sel + (e.key === "ArrowRight" ? 1 : dias.length - 1)) % dias.length; W.trab = -1; desenhar(); $(`#wk-d${W.sel}`)?.focus(); abrirDia(); } },
          dias.map(botaoDia)),
      dias.length ? el("div", { class: "wk-det", id: "wk-det", role: "tabpanel", "aria-labelledby": `wk-d${W.sel}` }, ...detalhe()) : null,
      atencaoHoje());
  }
  // o Atendimento chama a cada App.render: só desenha se ainda não desenhou (o resto é por clique)
  function render() { const sec = $("#atd-semana"); if (sec && !sec.childElementCount && (W.dados || W.carregando)) desenhar(); }

  App.semana = { iniciar, render, carregar: () => carregar(W.cid), curta };
})();
