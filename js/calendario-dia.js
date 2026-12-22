// 0.5.0 "Calendário que planeja", parte 3 (front): o detalhe do dia, os quadros "Para planejar o dia", o planejamento,
// o resumo e "Onde este planejamento aparece" (spec docs/specs/calendario.md, itens 4 a 9). O Calendário em si
// (grade, feriados, metas, clima) continua em js/monitoramento.js, que chama App.calDia.detalhe(ctx, d, x).
// Tudo é montado com el()/textContent (nunca innerHTML) e só com tokens do estilo.css. Telefone nunca aparece.
(() => {
  const App = window.App;
  const { $, el, carregandoEl, rpc, msgErro, toast } = App.u;
  const plural = (n, um, varios) => App.u.plural(n, um, varios);

  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const DIAS_CURTO = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const NIVEIS = ["Tranquilo", "Atenção", "Alto", "Crítico", "Extremo"];
  const TURNOS = [["manha", "Manhã", 10, 14], ["tarde", "Tarde", 14, 18], ["noite", "Noite", 18, 23], ["dia", "Dia todo", 10, 23]];
  const QUADROS = { jatemos: "O que já temos", movimento: "Movimento da cidade", previsao: "Previsão para o dia", comecaram: "Engajamento dos novos entregadores",
    bons: "Bons entregadores", tarefas: "Tarefas agendadas", novos: "Entregadores novos", ativos: "Entregadores ativos nesta semana" };
  const CAUSAS = [["rota", "Rota com vários pedidos"], ["entregador", "Atraso do entregador"], ["outras", "Pequenas demoras"], ["loja", "Espera na loja"], ["aceite", "Demora no aceite"]];
  const ETAPAS = { sem_entregador: "Ninguém aceitou", indo_para_loja: "A caminho da loja", na_loja: "Na loja", saiu_da_loja: "Saiu da loja", depois_de_entregar: "Depois de entregar" };
  const FORMAS = { turno: "por turno", hora: "por hora", entrega: "por entrega", garantia: "garantia" };

  // ---------- utilidades ----------
  const fmt = (v, c = 1) => (v == null || Number.isNaN(Number(v)) ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c }));
  const inteiro = (v) => (v == null ? "—" : Math.round(Number(v)).toLocaleString("pt-BR"));
  const min = (v) => (v == null ? "—" : `${fmt(v)} min`);
  const pct = (v) => (v == null ? "—" : `${fmt(v)}%`);
  const sinal = (v) => (Number(v) > 0 ? "+" : Number(v) < 0 ? "−" : "") + inteiro(Math.abs(Number(v)));
  const brl = (v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const hh = (h) => `${h}h`;
  const faixa = (de, ate) => `${hh(de)} às ${hh(ate)}`;
  const dow = (iso) => new Date(iso + "T12:00:00").getDay();
  const ddmm = (iso) => App.u.dia(iso).slice(0, 5);
  const diaCurto = (iso) => `${DIAS_CURTO[dow(iso)]} ${ddmm(iso)}`;
  const diaExt = (iso) => `${DIAS[dow(iso)]} ${ddmm(iso)}`;
  const naDia = (iso) => `${[0, 6].includes(dow(iso)) ? "no" : "na"} ${diaExt(iso)}`;
  const diaPlural = (iso) => DIAS[dow(iso)] + "s";
  const nasUltimas = (n, iso) => `n${[0, 6].includes(dow(iso)) ? "os últimos" : "as últimas"} ${n || 0} ${diaPlural(iso)}`;
  const somaDias = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const semanaDe = (iso) => somaDias(iso, -((dow(iso) + 6) % 7));   // 0.8.0: semana de segunda a domingo
  const listaNomes = (l) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}` : l[0] || "");
  const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
  const cidadeCurta = (c) => String(c || "").replace(/ - [A-Z]{2}$/, "").toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());
  const horaMin = (iso) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { timeZone: App.u.FUSO, hour: "2-digit", minute: "2-digit" }) : "");
  const diaDe = (iso) => App.u.diaChave(iso);
  const nivelTxt = (n) => (typeof n === "number" ? NIVEIS[n] : String(n || "")).toLowerCase();
  const sub = (txt) => el("span", { class: "meta", text: txt });

  // ---------- estado ----------
  const S = { key: null, ctx: null, d: null, x: null, dados: null, erro: null, ui: {}, raiz: null, irPlano: false, modo: "dia", ini: null };
  const semana = () => S.modo === "semana";

  const novoUi = () => ({ sel: new Set(), ord: "entregas", todosAtivos: false, todosBons: false, todosNovos: false, turnos: {}, comb: null, busca: "", sug: false,
    f: null, hComb: null, missao: null, buscaT: null, trab: -1, mostrarSai: true, salvando: false, cadAguardando: null, criados: {}, esc: null, rep: 0, piores: null, obsSem: null });

  const planejaPapel = () => ["moderador", "monitorador"].includes(S.ctx.papel());
  function detalhe(ctx, d, x) {
    S.ctx = ctx; S.d = d; S.x = x; S.modo = "dia"; S.ini = null;
    const key = `${d.cidade}|${x.dia}`;
    if (S.key !== key) { S.key = key; S.dados = null; S.erro = null; S.ui = novoUi(); carregar(key); }
    S.raiz = el("section", { class: "panel mon-dia-det cd-dia", id: "cd-dia", "aria-label": "Dia escolhido" });
    pintar();
    return S.raiz;
  }

  async function listarTarefas() {
    try { return await (App.listarAtividades ? App.listarAtividades(0) : rpc("listar_atividades", { p_concluidas: 0 })); } catch { return []; }
  }
  async function carregar(key) {
    const c = S.d.cidade, dia = S.x.dia;
    if (S.d.todas) { S.dados = { todas: true }; pintar(); return; }
    const futuro = dia >= S.d.hoje;
    try {
      const [det, ent, pl, tar, foi, esc, real] = await Promise.all([
        rpc("detalhe_dia_calendario", { p_cidade: c, p_dia: dia }),
        futuro ? rpc("entregadores_do_dia", { p_cidade: c, p_dia: dia }).catch(() => null) : Promise.resolve(null),
        rpc("planejamento_do_dia", { p_cidade: c, p_dia: dia }),
        listarTarefas(),
        futuro ? Promise.resolve(null) : rpc("como_foi_planejamento", { p_cidade: c, p_de: dia, p_ate: dia }).catch(() => null),
        futuro ? rpc("escada_entregadores", { p_cidade: c }).catch(() => null) : Promise.resolve(null),
        futuro ? Promise.resolve(null) : rpc("realizado_dia", { p_cidade: c, p_dia: dia }).catch(() => null)]);
      // 0.10.1: entregadores dedicados (no dia que vem, quem; no que passou, como foi)
      const ded = await (futuro ? rpc("dedicados_dias", { p_cidade: c, p_de: dia, p_ate: dia })
        : rpc("como_foram_dedicados", { p_cidade: c, p_de: dia, p_ate: dia })).catch(() => null);
      // 0.12.0: quem volta de restrição, o dia parecido e a convocação (sem o SQL da 0.12.0, os blocos não aparecem)
      const [voltam, parecido, convoca] = futuro ? await Promise.all([rpc("voltam_no_dia", { p_cidade: c, p_dia: dia }).catch(() => []),
        rpc("dia_parecido", { p_cidade: c, p_dia: dia }).catch(() => null),
        planejaPapel() ? rpc("convocacao_do_dia", { p_cidade: c, p_dia: dia }).catch(() => null) : null]) : [[], null, null];
      if (S.key !== key) return;
      S.dados = { det, ent, pl, tar: Array.isArray(tar) ? tar : [], foi, esc, real, ded, voltam: voltam || [], parecido, convoca };
    } catch (e) { if (S.key !== key) return; S.erro = msgErro(e); }
    pintar();
  }
  async function atualizarPlano() {
    const c = S.d.cidade, dia = S.x.dia;
    const [pl, tar] = await Promise.all([rpc("planejamento_do_dia", { p_cidade: c, p_dia: dia }), listarTarefas()]);
    if (S.dados) { S.dados.pl = pl; S.dados.tar = Array.isArray(tar) ? tar : []; }
  }
  const pintar = () => { if (S.raiz) { S.raiz.replaceChildren(...(semana() ? conteudoSemana() : conteudo()).filter(Boolean)); alinharQuadros(); vigiarQuadros(); if (S.irPlano && S.dados && !S.dados.todas) rolarPlano(); } };
  // 0.10.1d: os quadros de cada linha de "Para planejar" terminam juntos. O mais baixo mostra mais entregadores
  // (os que estariam atrás de "Ver todos") até a altura do vizinho, para não sobrar espaço em branco.
  function alinharQuadros() {
    for (const g of S.raiz?.querySelectorAll(".cd-grade") || []) {
      const qs = [...g.children].filter((q) => !q.classList.contains("cd-cheio"));
      g.querySelectorAll("li.cd-extra").forEach((li) => li.remove());
      g.querySelectorAll(".cd-lista.cheia").forEach((u) => u.classList.remove("cheia"));
      g.querySelectorAll(".cd-mais").forEach((b) => { b.hidden = false; });
      if (!g.isConnected || !g.offsetWidth) continue;
      g.classList.add("medindo");
      for (let i = 0; i + 1 < qs.length; i += 2) {
        const [a, b] = [qs[i], qs[i + 1]];
        if (a.offsetTop !== b.offsetTop) continue;  // uma coluna só (celular)
        const [q, alvo] = a.offsetHeight < b.offsetHeight ? [a, b.offsetHeight] : [b, a.offsetHeight];
        const ul = q.querySelector(":scope > .cd-lista"), resto = ul?._resto || [];
        let n = 0;
        for (; n < resto.length; n++) {
          const li = resto[n](); li.classList.add("cd-extra"); ul.append(li);
          if (q.offsetHeight > alvo) { li.remove(); break; }
        }
        if (n && n < resto.length) ul.classList.add("cheia");
        const mais = q.querySelector(":scope > .cd-mais");
        if (mais && n && n === resto.length) mais.hidden = true;
      }
      g.classList.remove("medindo");
    }
  }
  let vigia = null, larguraVigia = 0;
  function vigiarQuadros() {
    if (vigia?.alvo === S.raiz) return;
    vigia?.disconnect(); larguraVigia = S.raiz.offsetWidth;
    vigia = new ResizeObserver(() => { const w = S.raiz?.offsetWidth || 0; if (w !== larguraVigia) { larguraVigia = w; alinharQuadros(); } });
    vigia.alvo = S.raiz; vigia.observe(S.raiz);
    S.raiz.addEventListener("toggle", (e) => { if (e.target.closest?.(".cd-grade")) alinharQuadros(); }, true);
  }
  // lista de um quadro: os 4 primeiros (ou até o que está com o Combinar aberto); o resto fica guardado para alinharQuadros
  function listaQuadro(itens, todos, desenha) {
    const n = todos ? itens.length : Math.max(4, itens.findIndex((x) => x.id === S.ui.abComb) + 1);
    const ul = el("ul", { class: "cd-lista" }, itens.slice(0, n).map(desenha));
    ul._resto = itens.slice(n).map((x) => () => desenha(x));
    return ul;
  }
  async function escrever(fn, ok) {
    try { await fn(); if (ok) toast(ok); await (semana() ? atualizarSemana() : atualizarPlano()); }
    catch (e) { toast(msgErro(e)); }
    pintar();
  }
  function rolarPlano() {
    S.irPlano = false;
    const alvo = $("#cd-plano") || $("#cd-resumo");
    if (alvo) { alvo.scrollIntoView({ behavior: App.u.rolar ? undefined : "smooth", block: "start" }); alvo.focus?.({ preventScroll: true }); }
  }
  const pedirPlano = () => { S.irPlano = true; if (S.dados) pintar(); };

  // ---------- partes de leitura do banco ----------
  const dd = () => S.dados || {};
  const det = () => dd().det || {};
  const pl = () => dd().pl || {};
  const plano = () => pl().plano || null;
  const pode = () => !!pl().pode_planejar;
  const cidadeNome = () => cidadeCurta(S.d.cidade);

  // horário de atenção: o que foi escolhido no mapa; senão o salvo; senão o sugerido (pico + 3 horas)
  function selFaixa() { const s = [...S.ui.sel].sort((a, b) => a - b); return s.length ? [s[0], s[s.length - 1] + 1] : null; }
  function sugerida() { const h = det().sugerido?.hora ?? 19; return [h, Math.min(24, h + 3)]; }
  function faixaSalva() { const p = plano(); return p?.atencao_de != null ? [p.atencao_de, p.atencao_ate] : null; }
  const faixaAvisos = () => selFaixa() || S.ui.hComb || faixaSalva() || sugerida();
  const faixaComb = () => S.ui.hComb || faixaSalva() || (selFaixa() && null) || sugerida();

  function formInit() {
    if (S.ui.f) return S.ui.f;
    const p = plano();
    S.ui.f = { convocar: p?.convocar ?? Math.max(0, sugestaoN().n), missaoCidade: !!(p?.missao_cidade ?? (p?.acoes || []).includes?.("missao")),
      obs: p?.observacao || "" };
    return S.ui.f;
  }
  function sugestaoN() {
    const t = (det().turnos || []).filter((z) => z.precisa != null && z.costumam != null);
    if (!t.length) return { n: 0, turno: null };
    const pior = t.reduce((a, b) => (b.precisa - b.costumam > a.precisa - a.costumam ? b : a));
    return { n: pior.precisa - pior.costumam, turno: pior };
  }

  // ---------- pequenos blocos ----------
  // ícone de ponto no canto do título: apagado com "0" quando não pontua, colorido com "+N" quando pontua
  function pt(p, ic, regra) {
    const txt = `${p ? `+${p} ${p === 1 ? "ponto" : "pontos"}` : "Sem ponto"}: ${regra}`;
    return el("span", { class: "cd-pt" + (p ? " sim" : ""), role: "img", title: txt, "aria-label": txt }, App.ic(ic), p ? `+${p}` : "0");
  }
  const fatorCab = (rot, ponto) => el("span", { class: "cd-rot" }, rot, ponto);
  function trio(...itens) {
    return el("div", { class: "cd-trio" }, itens.filter(Boolean).map(([r, v]) => el("div", {}, r, el("b", { text: v }))));
  }
  function barras(itens, ruim) {
    const mx = Math.max(1, ...itens.map((i) => i[1]));
    return el("div", { class: "cd-barras" }, itens.map(([t, n]) => el("div", { class: "cd-barra" }, el("span", { text: t }),
      el("span", { class: "t" }, el("i", { class: ruim ? "c" : "", style: `width:${Math.round((n / mx) * 100)}%` })), el("b", { text: inteiro(n) }))));
  }

  // ---------- citar no planejamento ----------
  function citado(q) { return semana() ? (S.dados?.sem?.semana?.citados || []).find((c) => c.da_semana && c.quadro === q) : (plano()?.citados || []).find((c) => c.quadro === q); }
  // 0.8.4 (pedido do usuário): a frase citada começa dizendo o que está sendo feito com o quadro
  const ABRE = { jatemos: "Utilizando no planejamento o que já temos", movimento: "Visualizando o movimento da cidade",
    previsao: "Utilizando no planejamento a previsão", ativos: "Visualizando os entregadores ativos na semana",
    comecaram: "Trabalhando no engajamento dos novos entregadores", novos: "Trabalhando na entrada de entregadores novos",
    tarefas: "Trabalhando nas tarefas agendadas", bons: "Visualizando os entregadores bons na semana para ajustar combinados e horários" };
  const comAbertura = (quadro, f) => (!f || !ABRE[quadro] || /^(Visualizando|Trabalhando|Utilizando)\b/.test(f) ? f
    : `${ABRE[quadro]}: ${/^[A-ZÀ-Ú][a-zà-ú]/.test(f) ? f[0].toLowerCase() + f.slice(1) : f}`);
  function citarBtn(quadro, montar) {
    if (!pode()) return null;
    const on = !!citado(quadro);
    const b = el("button", { class: "btn small cd-citar", type: "button", "aria-pressed": String(on), onclick: () => {
      const dados = on ? null : montar();
      if (dados) dados[0] = comAbertura(quadro, dados[0]);
      escrever(() => rpc("citar_no_planejamento", { p_cidade: S.d.cidade, p_dia: S.x.dia, p_quadro: quadro, p_frase: dados?.[0] ?? null, p_numeros: dados?.[1] ?? null, p_citar: !on, p_semana: semana() }),
        on ? "Tirei do planejamento." : `Citado no planejamento da semana${semana() ? "" : ` de ${ddmm(semanaDe(S.x.dia))}`}.`);
    } }, App.ic("citar"), el("span", { text: on ? "Citado" : "Citar" }));
    b.setAttribute("aria-label", on ? "Citado no planejamento (clique para tirar)" : "Citar no planejamento");
    return b;
  }

  // ---------- cabeçalho ----------
  function cabecalho() {
    const { x, d } = S, futuro = x.futuro, incompleto = futuro && x.dia < d.hoje;
    const p = plano();
    const planeja = pode();
    const topo = el("div", { class: "cd-cab" },
      el("h3", { text: `${cap(DIAS[dow(x.dia)])}, ${App.u.dia(x.dia)}` }),
      el("span", { class: `pill ${x.nivel >= 3 ? "bad" : x.nivel >= 1 ? "warn" : "ok"}`, text: `${NIVEIS[x.nivel]} ${futuro ? "(previsão)" : "(aconteceu)"} · ${plural(x.pontos, "ponto", "pontos")}` }),
      el("span", { class: "cd-cab-botoes" },
        planeja ? el("button", { class: "btn primary small", type: "button", onclick: () => { S.irPlano = true; rolarPlano(); } }, p ? "Editar o planejamento" : "Planejar este dia") : null,
        el("button", { class: "btn small", type: "button", onclick: () => S.ctx.fechar() }, "Fechar")));
    const faixaPl = p ? el("div", { class: "cd-faixa" }, App.ic("tarefa"),
      el("span", {}, el("b", { text: `Planejado por ${p.por_nome || "alguém"}` }),
        p.atencao_de != null ? ` · atenção ${faixa(p.atencao_de, p.atencao_ate)}` : "",
        ` · ${plural((p.combinados || []).length, "combinado", "combinados")}`),
      el("button", { class: "btn link", type: "button", onclick: () => { const r = $("#cd-resumo"); r?.scrollIntoView({ behavior: "smooth", block: "start" }); } }, "Ver o resumo")) : null;
    return [topo, incompleto ? el("p", { class: "warn-msg", text: `Os pedidos deste dia ainda não chegaram inteiros${x.pedidos ? ` (${x.pedidos} até agora)` : ""}. Até o próximo envio, ele conta como previsão, pelo dia ${x.s_dia ? ddmm(x.s_dia) : "—"}.` }) : null,
      x.s_feriado || x.m_feriado ? el("p", { class: "warn-msg mon-aviso-feriado", text: [x.s_feriado ? `O mesmo dia da semana passada foi feriado (${x.s_feriado})` : null,
        x.m_feriado ? `o mesmo dia do mês passado foi feriado (${x.m_feriado})` : null].filter(Boolean).join("; ").replace(/^o/, "O") + ": a comparação pode enganar." }) : null,
      faixaPl];
  }

  // ---------- "O que já temos" ----------
  function colEsquerda() {
    const { x, d } = S, futuro = x.futuro, dt = det();
    const refSem = x.s_dia ? diaCurto(x.s_dia) : "semana passada", refMes = x.m_dia ? diaCurto(x.m_dia) : "mês passado";
    const R = d.regras || {};
    const clima = x.chance == null ? ["Sem previsão", d.tem_chave ? "a previsão sai até 5 dias antes" : "falta a chave do OpenWeatherMap"]
      : [x.descricao ? cap(x.descricao) : x.p_clima ? "Chuva" : "Sem chuva",
        `${x.chance}% de chance${x.chuva_mm ? `, ${fmt(x.chuva_mm)} mm` : ""}${x.das ? `, das ${x.das} às ${x.ate}` : ""}`];
    const caixas = [];
    caixas.push(el("div", { class: "cd-fat" }, fatorCab("Clima", pt(x.p_clima || 0, "chuva", "chuva de 40% ou mais (ou 1 mm) soma 1 ponto; 70% ou mais (ou 5 mm), 2 pontos")),
      el("b", { class: "v", text: clima[0] }), sub(clima[1]), semana() ? null : chuvaPorHora()));
    const tempoMain = futuro ? x.s_tempo : x.tempo;
    caixas.push(el("div", { class: "cd-fat" }, fatorCab("Tempo de entrega (chamado até a entrega)", pt(x.p_tempo || 0, "tempo", "soma 1 ponto quando passa de 6 min acima do mesmo dia da semana passada e 1 acima do mesmo dia do mês passado")),
      el("b", { class: "v", text: min(tempoMain) }),
      trio([refSem, min(x.s_tempo)], [refMes, min(x.m_tempo)], ["média 4 semanas", min(x.q_tempo)]),
      futuro && !semana() ? sub(`Contando pelo dia ${refSem}, o mesmo dia da semana mais recente com dados.`) : null));
    const cancMain = futuro ? x.s_canc : x.canc_pct;
    const nDe = (n, ped) => (n == null || ped == null ? "—" : `${inteiro(n)} de ${inteiro(ped)}`);
    caixas.push(el("div", { class: "cd-fat" }, fatorCab("Cancelamentos", pt(x.p_canc || 0, "cancelado", "soma 1 ponto quando passa 1 ponto percentual acima da semana passada e 1 acima do mês passado")),
      el("b", { class: "v", text: pct(cancMain) }),
      trio([refSem, nDe(x.s_canc_n, x.s_pedidos)], [refMes, nDe(x.m_canc_n, x.m_pedidos)], ["média 4 semanas", pct(x.q_canc)]),
      !futuro && x.canc != null ? sub(`Neste dia: ${nDe(x.canc, x.pedidos)}.`) : null));
    // tempo até associar, com os turnos
    const tur = (dt.turnos || []).filter((z) => z.assoc != null || z.assoc_ref != null);
    const mxT = Math.max(0.1, ...tur.map((z) => Number(z.assoc ?? z.assoc_ref)));
    const hs = (futuro ? dt.horas_ref : dt.horas) || [];
    const piores = hs.filter((h) => h.pedidos >= 5 && h.assoc != null).sort((a, b) => b.assoc - a.assoc).slice(0, 3);
    const assocMain = futuro ? x.s_assoc : x.assoc;
    caixas.push(el("div", { class: "cd-fat" },
      fatorCab("Tempo médio até associar",
        pt(x.p_assoc || 0, "aguardando", `soma 1 ponto acima de ${fmt(R.assoc_ponto_min ?? 5, 0)} min no dia e 1 quando passa ${fmt(R.assoc_ponto_acima ?? 1.6)} min da referência`)),
      el("b", { class: "v", text: min(assocMain) }),
      trio([refSem, min(x.s_assoc)], [refMes, min(x.m_assoc)], ["média 4 semanas", min(x.q_assoc)]),
      tur.length ? el("div", { class: "cd-turnos-barra" }, tur.map((z) => {
        const v = z.assoc ?? z.assoc_ref;
        return el("div", {}, `${cap(z.turno === "manha" ? "manhã" : z.turno)} `, el("b", { text: min(v) }), el("i", { style: `--w:${Math.round((Number(v) / mxT) * 100)}%` }));
      })) : null,
      sub(`Do chamado até um entregador aceitar.${piores.length ? ` ${piores.length === 1 ? "Pior horário" : "Piores horários"}: ${piores.map((h) => `${h.dia ? diaCurto(h.dia) + " " : ""}${hh(h.hora)} (${min(h.assoc)})`).join(", ")}.` : ""}`)));
    if (x.feriado) caixas.push(el("div", { class: "cd-fat" }, fatorCab("Feriado", pt(x.p_feriado || 0, "feriado", "dia de feriado soma 1 ponto")), el("b", { class: "v", text: x.feriado }), sub("dia de feriado")));
    return el("div", { class: "cd-col" }, el("h4", { class: "cd-tit-citar" }, "O que já temos", citarBtn("jatemos", fraseJaTemos)), ...caixas);
  }

  // 0.12.0 (F5): a chuva por hora, da tarde até a meia-noite, com o atalho para marcar atenção nas horas de chuva
  function chuvaPorHora() {
    const x = S.x; if (x.dia < S.d.hoje) return null;
    const bl = S.ctx.horasClima(x.dia).filter((b) => b.h >= 15).sort((a, b) => a.h - b.h);
    if (!bl.length) return null;
    const F = S.ctx.faixasChuva(bl), horas = F.flatMap((f) => Array.from({ length: f.ate - f.de }, (_, k) => f.de + k)), fs = plano()?.faixas || [];
    const falta = horas.filter((h) => !tem(fs, h, "atencao")), txt = listaNomes(F.map((f) => `das ${faixa(f.de, f.ate)}`));
    return el("div", { class: "cd-chuva" },
      el("div", { class: "cd-chuva-f", role: "list", "aria-label": "Chance de chuva por horário" }, bl.map((b) => {
        const m = F.some((f) => b.h >= f.de && b.h < f.ate);
        return el("div", { class: "cd-chuva-h" + (m ? " sim" : ""), role: "listitem" }, el("span", { text: `${b.h}h–${Math.min(24, b.h + 3)}h` }),
          el("b", { text: `${fmt(b.chance, 0)}%` }), el("span", { text: Number(b.mm) ? `${fmt(b.mm)} mm` : "sem chuva" }));
      })),
      horas.length && pode() && S.dados ? (falta.length
        ? el("button", { class: "btn small", type: "button", onclick: () => marcar(falta.map((h) => ({ dia: x.dia, hora: h, tipo: "atencao" })), true) }, "Marcar atenção nessas horas")
        : sub(`Atenção marcada ${txt}.`)) : null);
  }

  function fraseJaTemos() {
    const x = S.x, fut = x.futuro;
    const clima = x.chance == null ? "sem previsão do tempo" : `${x.descricao ? x.descricao.toLowerCase() : x.p_clima ? "chuva" : "sem chuva"} (${x.chance}%)`;
    const tempo = fut ? x.s_tempo : x.tempo, canc = fut ? x.s_canc : x.canc_pct, assoc = fut ? x.s_assoc : x.assoc;
    return [`${semana() ? "Na semana" : cap(diaExt(x.dia))}: ${clima}; tempo de entrega ${min(tempo)}, cancelamentos ${pct(canc)} e tempo até associar ${min(assoc)}${x.feriado ? `; feriado (${x.feriado})` : ""}.`,
      [["Clima", clima], ["Tempo de entrega", min(tempo)], ["Cancelamentos", pct(canc)], ["Tempo até associar", min(assoc)], ["Pontos", plural(x.pontos || 0, "ponto", "pontos")]]];
  }

  // ---------- "Movimento da cidade" ----------
  function colDireita() {
    const { x, d } = S, futuro = x.futuro, dt = det(), mv = dt.movimento || {};
    const refSem = x.s_dia ? diaCurto(x.s_dia) : "semana passada", refMes = x.m_dia ? diaCurto(x.m_dia) : "mês passado";
    const pior = (h, p) => (h == null ? "—" : `${faixa(h, h + 1)}${p != null ? ` (${fmt(p, 0)}%)` : ""}`);
    const piores = (L, h, p) => (L && L.length ? L.map((z) => `${z.dia && semana() ? diaCurto(z.dia) + " " : ""}${hh(z.hora)} (${fmt(z.pct, 0)}%)`).join(", ") : pior(h, p));
    const cancTxt = (n, v) => (n == null ? (v == null ? "—" : pct(v)) : `${inteiro(n)} (${pct(v)})`);
    const cabs = ["Indicador", ...(futuro ? [] : ["Este dia"]), `Semana passada ${refSem}`, `Mês passado ${refMes}`, "Média de 4 semanas", ...(futuro ? [] : ["Resultado"])];
    const linhaRes = (txt, r) => (futuro ? null : S.ctx.celRes(txt, r));
    const tabela = el("div", { class: "tablewrap" }, el("table", {},
      el("thead", {}, el("tr", {}, cabs.map((h) => el("th", { scope: "col", text: h })))),
      el("tbody", {},
        el("tr", {}, el("td", { text: "Pedidos" }), futuro ? null : el("td", { text: inteiro(x.pedidos) }), el("td", { text: inteiro(x.s_pedidos) }), el("td", { text: inteiro(x.m_pedidos) }), el("td", { text: inteiro(x.q_pedidos) }),
          futuro ? null : el("td", { text: x.pedidos != null && x.s_pedidos ? S.ctx.difTxt(x.pedidos - x.s_pedidos, "") + " na semana" : "—" })),
        el("tr", {}, el("td", { text: "Entregas em até 30 min" }), futuro ? null : el("td", { text: pct(x.sla) }), el("td", { text: pct(x.s_sla) }), el("td", { text: "—" }), el("td", { text: pct(x.q_sla) }), futuro ? null : el("td", { text: "—" })),
        el("tr", {}, el("td", { text: "Tempo de entrega" }), futuro ? null : el("td", { text: min(x.tempo) }), el("td", { text: min(x.s_tempo) }), el("td", { text: min(x.m_tempo) }), el("td", { text: min(x.q_tempo) }),
          linhaRes(x.tempo == null ? null : `${S.ctx.difTxt(x.tempo - (x.s_tempo ?? x.tempo), " min")} na semana · ${S.ctx.difTxt(x.tempo - (x.m_tempo ?? x.tempo), " min")} no mês`, S.ctx.comparar(x.tempo, x.s_tempo, (x.s_tempo || 0) * 0.05))),
        el("tr", {}, el("td", { text: "Cancelados" }), futuro ? null : el("td", { text: cancTxt(x.canc, x.canc_pct) }), el("td", { text: cancTxt(x.s_canc_n, x.s_canc) }), el("td", { text: cancTxt(x.m_canc_n, x.m_canc) }), el("td", { text: pct(x.q_canc) }),
          linhaRes(x.canc_pct == null ? null : `${S.ctx.difTxt(x.canc_pct - (x.s_canc ?? x.canc_pct), " p.p.")} na semana · ${S.ctx.difTxt(x.canc_pct - (x.m_canc ?? x.canc_pct), " p.p.")} no mês`, S.ctx.comparar(x.canc_pct, x.s_canc, 0.5))),
        el("tr", {}, el("td", { text: "Tempo até associar" }), futuro ? null : el("td", { text: min(x.assoc) }), el("td", { text: min(x.s_assoc) }), el("td", { text: min(x.m_assoc) }), el("td", { text: min(x.q_assoc) }), futuro ? null : el("td", { text: "—" })),
        el("tr", {}, el("td", { text: "Horários que mais pesaram" }), futuro ? null : el("td", { text: piores(x.piores, x.pior_hora, null) }), el("td", { text: piores(mv.piores, mv.pior_hora, mv.pior_hora_pct) }), el("td", { text: "—" }), el("td", { text: "—" }), futuro ? null : el("td", { text: "—" })))));
    // motivos dos problemas (atrasos e etapas dos cancelamentos), numa caixa só
    const m = dt.motivos || {}, div = futuro ? Math.max(1, dt.semanas || 1) : 1;
    const atras = CAUSAS.map(([k, t]) => [t, Math.round((m[k] || 0) / div)]).filter((a) => a[1] > 0).sort((a, b) => b[1] - a[1]);
    const canc = Object.entries(dt.cancelados || {}).map(([k, n]) => [ETAPAS[k] || k, Math.round(n / div)]).filter((a) => a[1] > 0).sort((a, b) => b[1] - a[1]);
    const nAt = Math.round((m.atrasos || 0) / div), nCa = canc.reduce((s, a) => s + a[1], 0);
    const quando = semana() ? (futuro ? "na semana, pela média de cada dia" : "nos dias que já passaram") : futuro ? `${nasUltimas(dt.semanas, x.dia)}, média por dia` : `em ${diaCurto(x.dia)}`;
    const motivos = el("div", { class: "cd-fat" }, fatorCab("Motivos dos problemas"),
      atras.length ? [sub(`De onde vieram os atrasos (${nAt} ${quando})`), barras(atras, false)] : sub("Sem atrasos registrados para este dia."),
      canc.length ? [sub(`Em que etapa os pedidos foram cancelados (${nCa})`), barras(canc, true)] : null);
    const meta = x.meta_tempo != null || x.meta_canc != null
      ? el("div", { class: "cd-fat" },
        fatorCab("Meta do mês", pt((x.p_meta_tempo || 0) + (x.p_meta_canc || 0), "meta", "soma 1 ponto se as entregas em até 30 min ficarem abaixo da meta e 1 se os cancelamentos passarem da meta")),
        el("b", { class: "v", text: `${pct(futuro ? x.s_sla : x.sla)} em até 30 min · ${pct(futuro ? x.s_canc : x.canc_pct)} cancelados` }),
        sub(`${x.meta_cidade ? "meta da cidade" : "meta geral"}: ${x.meta_tempo != null ? pct(x.meta_tempo) + " em até 30 min" : "—"} · ${x.meta_canc != null ? "até " + pct(x.meta_canc) + " cancelados" : "—"}${futuro && !semana() ? `. Contando pelo dia ${x.s_dia ? ddmm(x.s_dia) : "—"}, o mesmo dia da semana mais recente com dados.` : ""}`))
      : null;
    const cab = el("h4", { class: "cd-tit-citar" }, "Movimento da cidade", citarBtn("movimento", fraseMovimento));
    return el("div", { class: "cd-col", "data-quadro": "movimento" }, cab, tabela, motivos, meta);
  }
  function fraseMovimento() {
    const mv = det().movimento || {}, x = S.x;
    const causa = CAUSAS.find((c) => c[0] === mv.causa)?.[1]?.toLowerCase();
    const ps = (mv.piores && mv.piores.length ? mv.piores : mv.pior_hora != null ? [{ hora: mv.pior_hora, pct: mv.pior_hora_pct }] : []);
    const psTxt = ps.map((z) => `${z.dia && semana() ? diaCurto(z.dia) + " " : ""}${faixa(z.hora, z.hora + 1)} (${fmt(z.pct, 0)}%)`).join(", ");
    const frase = `${semana() ? "Semana passada" : `${cap(DIAS[dow(x.dia)])} passada${mv.dia ? ` (${ddmm(mv.dia)})` : ""}`}: ${inteiro(mv.pedidos)} pedidos, ${pct(mv.sla)} em até 30 min${ps.length ? `, ${ps.length === 1 ? "pior horário" : "piores horários"}: ${psTxt}` : ""}${causa ? `; a maior parte dos atrasos veio de ${causa}` : ""}.`;
    return [frase, [["Pedidos", inteiro(mv.pedidos)], ["Entregues em até 30 min", pct(mv.sla)], [ps.length > 1 ? "Piores horários" : "Pior horário", ps.length ? psTxt : "—"],
      ["De onde veio o atraso", causa ? `${causa}${mv.causa_pct != null ? `, ${fmt(mv.causa_pct, 0)}% dos atrasos` : ""}` : "—"], ["Tempo até associar", min(mv.assoc)]]];
  }


  // ---------- 0.9.2: dia que passou: a previsão (recalculada pela regra de sempre) × o que aconteceu ----------
  // Vereditos: pedidos e atrasos dentro/acima/abaixo da faixa; entregadores "como previsto" só até 10% de diferença (no máximo 2; com menos de 10 previstos, só o número igual);
  // tempo até associar "mais lento/mais rápido" com diferença acima de 0,2 min.
  const folgaEnt = (p) => Math.min(2, Math.floor(p * 0.1));
  function previsaoPassado() {
    const dt = det(), pv = dt.previsao || {}, rl = S.dados.real || {};
    const hs = dt.horas_ref || [], ap = hs.filter((h) => h.assoc != null && h.pedidos > 0);
    const assocPrev = ap.length ? ap.reduce((a, h) => a + h.assoc * h.pedidos, 0) / ap.reduce((a, h) => a + h.pedidos, 0) : null;
    const faixaV = (v, de, ate, ruimAcima) => {
      if (v == null || de == null) return null;
      if (v >= de - 0.05 && v <= ate + 0.05) return ["ok", "Dentro do previsto"];
      const acima = v > ate;
      return [ruimAcima == null ? "warn" : acima === ruimAcima ? "bad" : "ok", acima ? "Acima do previsto" : "Abaixo do previsto"];
    };
    const entV = (v, p) => {
      if (v == null || p == null) return null;
      const dif = Math.round(v) - Math.round(p);
      return Math.abs(dif) <= folgaEnt(p) ? ["ok", "Como previsto"] : dif > 0 ? ["ok", `${dif} a mais`] : ["bad", `${-dif} a menos`];
    };
    const assocV = (v, p) => {
      if (v == null || p == null) return null;
      const dif = v - p;
      return dif > 0.2 ? ["bad", "Mais lento"] : dif < -0.2 ? ["ok", "Mais rápido"] : ["ok", "Como previsto"];
    };
    const intervalo = (a, b, un = "") => (a == null ? "—" : Math.round(a) === Math.round(b) ? `${fmt(a, 0)}${un}` : `${fmt(a, 0)}${un} a ${fmt(b, 0)}${un}`);
    const caixa = (rot, real, prev, v) => el("div", { class: "cd-pxa" }, rot, el("b", { text: real }), el("span", { class: "meta", text: `previsto ${prev}` }),
      v ? el("span", { class: `pill ${v[0]}`, text: v[1] }) : null);
    const vPed = faixaV(rl.pedidos, pv.pedidos_de, pv.pedidos_ate, null), vEnt = entV(rl.entregadores, pv.entregadores),
          vAss = assocV(rl.assoc, assocPrev), vAtr = faixaV(rl.atraso_pct, pv.atraso_de, pv.atraso_ate, true);
    // turnos: pedidos e entregadores ao mesmo tempo na hora mais cheia do turno, no dia
    const horas = dt.horas || [];
    const linhas = (dt.turnos || []).map((z) => {
      const t = TURNOS.find((u) => u[0] === z.turno), noT = horas.filter((h) => h.hora >= z.de && h.hora < z.ate);
      const ped = noT.length ? noT.reduce((a, h) => a + Number(h.pedidos || 0), 0) : null;
      const pico = noT.slice().sort((a, b) => b.pedidos - a.pedidos)[0];
      const ent = pico ? pico.entregadores : null;
      const difP = ped != null && z.pedidos != null ? Math.round(ped - z.pedidos) : null;
      const tolP = z.pedidos != null ? Math.max(5, z.pedidos * 0.1) : 0;
      const pedTxt = difP == null ? null : Math.abs(difP) <= tolP ? null : difP > 0 ? `${difP} pedidos a mais` : `${-difP} pedidos a menos`;
      const difE = ent != null && z.precisa != null ? Math.round(ent) - Math.round(z.precisa) : null, folga = folgaEnt(z.precisa || 0);
      const entTxt = difE == null ? null : difE < -folga ? `${difE === -1 ? "faltou" : "faltaram"} ${-difE}` : difE > folga ? `${difE} a mais` : "como previsto";
      const assTxt = z.assoc != null && z.assoc_ref != null ? (z.assoc - z.assoc_ref > 0.2 ? "mais lento" : z.assoc - z.assoc_ref < -0.2 ? "mais rápido" : null) : null;
      return { t, z, ped, ent, pedTxt, entTxt, assTxt, falta: difE != null && difE < -folga, mais: difP != null && difP > tolP, lento: assTxt === "mais lento" };
    });
    const cel = (real, prev, nota, ruim) => el("td", {}, el("b", { text: real }), el("span", { class: "meta", text: ` previsto ${prev}` }),
      nota ? el("span", { class: `meta cd-pxa-nota${ruim ? " ruim" : ""}`, text: nota }) : null);
    const tabela = linhas.length ? el("div", { class: "tablewrap" }, el("table", {},
      el("thead", {}, el("tr", {}, ["Turno", "Pedidos", "Entregadores ao mesmo tempo", "Até associar"].map((h) => el("th", { scope: "col", text: h })))),
      el("tbody", {}, linhas.map((l) => el("tr", { class: l.falta ? "falta" : "" },
        el("td", { text: `${l.t[1]} (${faixa(l.z.de, l.z.ate)})` }),
        cel(inteiro(l.ped), inteiro(l.z.pedidos), l.pedTxt, false),
        cel(inteiro(l.ent), inteiro(l.z.precisa), l.entTxt, l.falta),
        cel(min(l.z.assoc), min(l.z.assoc_ref), l.assTxt, l.lento)))))) : null;
    // resumo em uma frase
    const nomes = (ls) => listaNomes(ls.map((l) => (l.t[0] === "manha" ? "de manhã" : l.t[0] === "tarde" ? "à tarde" : "à noite")));
    const partesR = [];
    if (vPed) partesR.push(vPed[1] === "Dentro do previsto" ? "o movimento ficou dentro do previsto" : vPed[1] === "Acima do previsto" ? "teve mais pedidos que o previsto" : "teve menos pedidos que o previsto");
    const falt = linhas.filter((l) => l.falta), mais = linhas.filter((l) => l.mais);
    if (falt.length) partesR.push(`faltaram entregadores ${nomes(falt)}`);
    else if (vEnt && vEnt[0] === "bad") partesR.push("rodaram menos entregadores que o previsto");
    const nomesA = (ls) => listaNomes(ls.map((l) => (l.t[0] === "manha" ? "a manhã" : l.t[0] === "tarde" ? "a tarde" : "a noite")));
    if (mais.length && vPed && vPed[1] === "Dentro do previsto") partesR.push(`${nomesA(mais)} ${mais.length > 1 ? "tiveram" : "teve"} mais pedidos que o esperado`);
    if (vAss && vAss[1] === "Mais lento") partesR.push((falt.length || mais.length ? "por isso " : "") + "o tempo até associar subiu");
    if (vAtr && vAtr[0] === "bad") partesR.push("os atrasos passaram do previsto");
    const frase = partesR.length ? `Resumo: ${partesR.join("; ")}.` : null;
    return el("div", { class: "cd-bloco cd-cheio", "data-quadro": "previsao" },
      el("h4", { text: "Previsão × o que aconteceu" }),
      sub(`A previsão é a que o Comunique mostrava para este dia (o mesmo dia da semana nas ${plural(dt.semanas || 0, "semana", "semanas")} antes). O número grande é o que aconteceu.`),
      pv.pedidos_de == null ? el("p", { class: "meta", text: "Sem histórico suficiente para comparar." }) : [
        el("div", { class: "cd-trio quatro cd-pxa-trio" },
          caixa("Pedidos", inteiro(rl.pedidos), intervalo(pv.pedidos_de, pv.pedidos_ate), vPed),
          caixa("Entregadores", inteiro(rl.entregadores), pv.entregadores != null ? `cerca de ${inteiro(pv.entregadores)}` : "—", vEnt),
          caixa("Até associar", min(rl.assoc), min(assocPrev), vAss),
          caixa("Atrasos", pct(rl.atraso_pct), pv.atraso_de != null ? intervalo(pv.atraso_de, pv.atraso_ate, "%") : "—", vAtr)),
        tabela,
        frase ? el("p", { class: "cd-pxa-resumo", text: frase }) : null]);
  }

  // ---------- Previsão ----------
  function previsao() {
    const dt = det(), pv = dt.previsao || {}, x = S.x;
    const sem = pv.pedidos_de == null;
    const intervalo = (a, b, un = "") => (a == null ? "—" : Math.round(a) === Math.round(b) || fmt(a) === fmt(b) ? `${fmt(a)}${un}` : `${fmt(a, un ? 0 : 0)}${un} a ${fmt(b, un ? 0 : 0)}${un}`);
    const hs = dt.horas_ref || [];
    const ap = hs.filter((h) => h.assoc != null && h.pedidos > 0);
    const assoc = ap.length ? ap.reduce((s, h) => s + h.assoc * h.pedidos, 0) / ap.reduce((s, h) => s + h.pedidos, 0) : null;
    const caixa = (rot, v, title) => el("div", { title: title || null }, rot, el("b", { text: v }));
    // probabilidade: ontem e a semana passada
    const ontem = semana() ? null : S.d.dias.find((z) => z.dia === new Date(new Date(x.dia + "T12:00:00").getTime() - 864e5).toISOString().slice(0, 10));
    const ped = (z) => (z ? z.pedidos ?? z.q_pedidos : null), atr = (z) => (z ? (z.sla != null ? 100 - z.sla : z.q_sla != null ? 100 - z.q_sla : null) : null);
    const prob = [];
    if (ontem && ped(ontem) != null) prob.push(`pedidos ontem (${diaCurto(ontem.dia)}${ontem.futuro ? ", previsão" : ""}) ${inteiro(ped(ontem))}`);
    if (x.s_pedidos != null && x.s_dia) prob.push(`${diaCurto(x.s_dia)} ${inteiro(x.s_pedidos)}`);
    const prob2 = [];
    if (ontem && atr(ontem) != null) prob2.push(`atrasos ontem ${pct(atr(ontem))}`);
    if (x.s_sla != null && x.s_dia) prob2.push(`${diaCurto(x.s_dia)} ${pct(100 - x.s_sla)}`);
    const tur = dt.turnos || [];
    const falta = (z) => z.precisa != null && z.costumam != null && z.precisa > z.costumam;
    const aAlvo = dt.regras?.assoc_alvo ?? 1.5, rAlvo = S.d.regras?.rota_alvo ?? dt.regras?.rota_alvo ?? 1.25;
    // sinais de falta de entregador no turno: o pedido demora a ser aceito ou cada um leva muitos pedidos de uma vez
    const sinais = (z) => [(z.assoc_ref ?? z.assoc) > aAlvo ? `associar em ${min(z.assoc_ref ?? z.assoc)}` : null,
      z.rota_turno > rAlvo ? `${fmt(z.rota_turno, 2)} pedidos por rota` : null].filter(Boolean);
    const tabela = el("div", { class: "tablewrap" }, el("table", {},
      el("thead", {}, el("tr", {}, ["Turno", "Pedidos", "Entregadores ao mesmo tempo", "Até associar"].map((h) => el("th", { scope: "col", text: h })))),
      el("tbody", {}, tur.map((z) => {
        const t = TURNOS.find((u) => u[0] === z.turno);
        return el("tr", { class: falta(z) ? "falta" : "" },
          el("td", {}, falta(z) ? el("b", { text: `${t[1]} (${faixa(z.de, z.ate)})` }) : `${t[1]} (${faixa(z.de, z.ate)})`),
          el("td", { text: inteiro(z.pedidos) }),
          el("td", {}, falta(z) ? el("b", { text: inteiro(z.precisa) }) : inteiro(z.precisa), z.costumam != null ? el("span", { class: "meta", text: ` (costumam rodar ${inteiro(z.costumam)})` }) : "",
            falta(z) && sinais(z).length ? el("span", { class: "meta cd-sinal" }, `poucos entregadores: ${sinais(z).join(" e ")}`) : ""),
          el("td", { text: min(z.assoc_ref ?? z.assoc) }));
      }))));
    return el("div", { class: "cd-bloco cd-cheio", "data-quadro": "previsao" },
      el("h4", { class: "cd-tit-citar" }, semana() ? "Previsão para a semana" : "Previsão para o dia", citarBtn("previsao", () => frasePrevisao(assoc))),
      sem ? el("p", { class: "meta", text: "Sem histórico suficiente para prever." }) : [
        el("div", { class: "cd-trio quatro" }, caixa("Pedidos", intervalo(pv.pedidos_de, pv.pedidos_ate)), caixa("Entregadores", pv.entregadores != null ? `cerca de ${inteiro(pv.entregadores)}` : "—"),
          caixa("Até associar", min(assoc)), caixa("Atrasos", pv.atraso_de != null ? `${intervalo(pv.atraso_de, pv.atraso_ate)}%` : "—", "Entregas acima de 30 min")),
        prob.length || prob2.length ? sub(`Probabilidade: ${[prob.join(" · "), prob2.join(" · ")].filter(Boolean).join("; ")}.`) : null,
        tabela,
        sub(`Entregadores = quantos precisam estar rodando ao mesmo tempo na hora mais cheia do turno. Quando o turno mostra falta de entregador (tempo até associar acima de ${min(aAlvo)} ou mais de ${fmt(rAlvo, 2)} pedido por rota), conta quantos entregadores costumam deixar os dois dentro do alvo com esse movimento, em todas as cidades nas últimas 4 semanas. ${semana() ? "Soma dos 7 dias, cada um pelo mesmo dia da semana nas semanas anteriores; entregadores e pico = o dia mais cheio." : `Previsão pelo mesmo dia da semana nas últimas ${dt.semanas || 0} semanas.`}`)]);
  }
  function frasePrevisao(assoc) {
    const dt = det(), pv = dt.previsao || {}, p = sugestaoN();
    const ped = pv.pedidos_de != null ? `${Math.round(pv.pedidos_de)} a ${Math.round(pv.pedidos_ate)}` : "—";
    const t = p.turno ? TURNOS.find((u) => u[0] === p.turno.turno) : null;
    return [`${ped} pedidos${t ? `; no pico da ${t[1].toLowerCase()} precisa de ${p.turno.precisa} entregadores ao mesmo tempo (costumam rodar ${p.turno.costumam})` : ""}.`,
      [["Pedidos previstos", ped], ["Entregadores", pv.entregadores != null ? `cerca de ${inteiro(pv.entregadores)}` : "—"], ["Até associar", min(assoc)],
        ["Atrasos previstos", pv.atraso_de != null ? `${fmt(pv.atraso_de)}% a ${fmt(pv.atraso_ate)}%` : "—"], ["Cancelamentos previstos", pv.canc_de != null ? `${fmt(pv.canc_de)}% a ${fmt(pv.canc_ate)}%` : "—"],
        ...(t ? [["Pico", `${t[1]}: precisa de ${p.turno.precisa}, costumam rodar ${p.turno.costumam}`]] : [])]];
  }

  // ---------- encaixe e notas (item 6.3) ----------
  const noIntervalo = (horas, [de, ate]) => Object.entries(horas || {}).reduce((s, [h, n]) => (Number(h) >= de && Number(h) < ate ? s + n : s), 0);
  function usual(horas) {
    const e = Object.entries(horas || {}).map(([h, n]) => [Number(h), n]);
    if (!e.length) return null;
    const mx = Math.max(...e.map((z) => z[1])), bons = e.filter((z) => z[1] >= mx * 0.2).map((z) => z[0]);
    return [Math.min(...bons), Math.max(...bons) + 1];
  }
  const turnoTxt = ([a, b]) => (b - a >= 10 ? "dia todo" : a >= 17 ? "noite" : b <= 15 ? "manhã e almoço" : a >= 15 ? "tarde e noite" : "tarde");
  function nota(i, at, mx) {
    const n = noIntervalo(i.horas, at), tot = i.entregas || 0;
    const slaN = ((i.sla ?? 94) * n + 94 * 20) / (n + 20), share = tot ? n / tot : 0;
    return 0.5 * (n / Math.max(1, mx)) + 0.3 * Math.max(0, Math.min(1, (slaN - 80) / 20)) + 0.2 * Math.min(1, share / 0.5);
  }
  const rotuloEnc = (v) => (v >= 0.7 ? ["ótimo", "ok"] : v >= 0.45 ? ["bom", "ok"] : ["fraco", "fraco"]);
  const combinadosIds = () => new Set((plano()?.combinados || []).map((c) => c.id_app));
  function inicioDia(h) { return new Date(`${S.x.dia}T${String(h).padStart(2, "0")}:00:00-03:00`); }
  // quem pode aparecer para combinar: sem restrição preventiva e com restrição que acabe antes do horário
  function aptoParaCombinar(r, at) {
    if (!r) return true;
    if (r.preventiva) return false;
    return !r.fim || new Date(r.fim) <= inicioDia(at[0]);
  }
  function avisoRestricao(r, at) {
    if (!r) return null;
    if (r.preventiva) return "com restrição preventiva (sem prazo para acabar)";
    const fim = new Date(r.fim);
    return `com restrição até ${App.u.dia(diaDe(r.fim))} às ${horaMin(r.fim)}: ${fim <= inicioDia(at[0]) ? "volta a tempo do dia" : "não acaba a tempo do horário combinado"}`;
  }

  // ---------- cartões dos quadros "Para planejar o dia" ----------
  const botoesTurno = (id) => {
    const ts = (S.ui.turnos[id] ||= new Set());
    return el("span", { class: "cd-turnos" }, ["dia", "manha", "tarde", "noite"].map((k) => {
      const nome = TURNOS.find((u) => u[0] === k)[1], on = ts.has(k);
      return el("button", { class: "btn small", type: "button", "aria-pressed": String(on), onclick: () => {
        if (k === "dia") { if (on) ts.clear(); else { ts.clear(); ts.add("dia"); } }
        else { ts.delete("dia"); on ? ts.delete(k) : ts.add(k); }
        pintar();
      } }, nome);
    }));
  };
  // ---------- 0.9.2: visual novo dos quadros (linha por entregador, Combinar num botão só, pílulas no topo) ----------
  const pilulas = (l) => { const v = l.filter(Boolean); return v.length ? el("div", { class: "cd-pils" }, v.map(([c, t]) => el("span", { class: `pill ${c}`, text: t }))) : null; };
  const NOME_T = { dia: "o dia todo", manha: "a manhã", tarde: "a tarde", noite: "a noite" };
  function painelCombinar(id, nome) {
    const ts = (S.ui.turnos[id] ||= new Set()), per = (S.ui.periodo ||= {})[id], at = faixaComb();
    const hs = Array.from({ length: 24 }, (_, h) => h);
    const sel = (k, v) => el("select", { "aria-label": k === "de" ? "Das" : "Às", onchange: (e) => { S.ui.periodo[id][k] = +e.target.value; pintar(); } },
      hs.map((h) => el("option", { value: String(h), selected: h === v, text: `${h}h` })));
    const rot = per ? `Combinar das ${hh(per.de)} às ${hh(per.ate)}` : ts.size ? `Combinar ${listaNomes(["dia", "manha", "tarde", "noite"].filter((k) => ts.has(k)).map((k) => NOME_T[k]))}` : "Combinar";
    const invalido = !!per && per.ate <= per.de;
    return el("div", { class: "cd-comb-p" },
      el("div", { class: "cd-comb-l" }, el("span", { class: "meta", text: "Combinar:" }), per ? null : botoesTurno(id),
        el("button", { class: "btn small", type: "button", "aria-pressed": String(!!per), onclick: () => { if (per) delete S.ui.periodo[id]; else { S.ui.periodo[id] = { de: at[0], ate: at[1] }; ts.clear(); } pintar(); } }, "Escolher horário")),
      per ? el("div", { class: "cd-comb-l" }, el("span", { class: "meta", text: "das" }), sel("de", per.de), el("span", { class: "meta", text: "às" }), sel("ate", per.ate),
        invalido ? el("span", { class: "meta cd-aviso-r", text: "o fim precisa ser depois do início" }) : null) : null,
      el("div", { class: "cd-comb-l" },
        el("button", { class: "btn primary small", type: "button", disabled: invalido, onclick: () => {
          if (per) { abrirCombinar(id, nome, []); Object.assign(S.ui.comb, { ts: ["outro"], de: per.de, ate: per.ate }); pintar(); }
          else abrirCombinar(id, nome, ts);
          S.ui.abComb = null;
        } }, rot),
        el("button", { class: "btn small", type: "button", onclick: () => { S.ui.abComb = null; pintar(); } }, "Cancelar")));
  }
  // linha de um entregador: nome e uma linha cinza à esquerda; pílula e botão à direita; o Combinar abre os turnos ali
  function linhaEnt({ id, nome, meta, extra, pill, combinar, acoes }) {
    const aberto = combinar && S.ui.abComb === id;
    return el("li", { class: "cd-item cd-lin" + (aberto ? " aberto" : "") },
      el("div", { class: "cd-lin-t" }, el("b", { text: nome || id }), meta ? el("span", { class: "meta", text: meta }) : null, ...(extra || [])),
      pill ? el("span", { class: `pill ${pill[0]}`, text: pill[1] }) : el("span"),
      el("span", { class: "acs" }, ...(acoes || []),
        combinar ? el("button", { class: "btn small", type: "button", "aria-expanded": String(aberto), onclick: () => { S.ui.abComb = aberto ? null : id; pintar(); } }, "Combinar") : null),
      aberto ? painelCombinar(id, nome) : null);
  }
  const pillEnc = (cls) => (cls === "ok" ? "ok" : cls === "parcial" || cls === "bom" ? "warn" : cls === "fora" || cls === "fraco" ? "bad" : "cinza");

  // 0.8.3: `ja` = combinado que já existe (Ajustar horário): abre o formulário com o turno, o horário e o valor dele
  function abrirCombinar(id, nome, turnos, ja) {
    const at = faixaComb(), ts = [...(turnos || [])];
    S.ui.comb = { id, nome, ts, comValor: false, valor: "", forma: "turno", erro: "" };
    const faixas = ts.map((k) => (k === "noite" ? at : TURNOS.find((u) => u[0] === k).slice(2)));
    if (ja) Object.assign(S.ui.comb, { ts: [ja.turno || "outro"], de: ja.de, ate: ja.ate, ajuste: true,
      comValor: ja.valor != null, valor: ja.valor != null ? String(ja.valor) : "", forma: ja.forma || "turno" });
    else if (faixas.length) { S.ui.comb.de = Math.min(...faixas.map((f) => f[0])); S.ui.comb.ate = Math.max(...faixas.map((f) => f[1])); }
    else { S.ui.comb.ts = ["noite"]; S.ui.comb.de = at[0]; S.ui.comb.ate = at[1]; }
    S.ui.sug = false; S.ui.busca = "";
    pintar();
    const c = $("#cd-comb-form"); c?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function linhaEnc(i, at) {
    const n = noIntervalo(i.horas, at), tot = i.entregas || 0, p = tot ? Math.round((100 * n) / tot) : 0;
    const t = p >= 50 ? ["encaixa", "ok"] : p > 0 ? ["parcial", "parcial"] : ["fora do horário", "fora"];
    return el("span", { class: `cd-enc ${t[1]}` }, `${p}% no horário de atenção · ${t[0]} `, el("span", { class: "meta", text: `(${plural(n, "entrega", "entregas")} nesse horário)` }));
  }
  function itemAtivo(a, at) {
    const u = usual(a.horas), n = noIntervalo(a.horas, at), p = a.entregas ? Math.round((100 * n) / a.entregas) : 0;
    return linhaEnt({ id: a.id, nome: a.nome,
      meta: `${plural(a.entregas, "entrega", "entregas")} · ${a.dias} de 7 dias${u ? ` · ${turnoTxt(u)}` : ""}`,
      pill: [p >= 50 ? "ok" : p > 0 ? "warn" : "cinza", n > 0 ? `${p}% no horário` : "fora do horário"],
      combinar: n > 0 && !semana() });
  }
  function quadroAtivos() {
    const ent = dd().ent, at = faixaAvisos(), lista = (ent?.ativos || []).map((a) => ({ ...a, _n: noIntervalo(a.horas, at), _p: a.entregas ? noIntervalo(a.horas, at) / a.entregas : 0 }));
    lista.sort((a, b) => (S.ui.ord === "enc" ? b._p - a._p || b.entregas - a.entregas : b.entregas - a.entregas || b._p - a._p));
    const costumam = lista.filter((a) => a._p >= 0.5).length;
    // 0.8.0: a semana atual ainda sem entregas (os dados chegam com 1 dia de atraso) = o banco manda a última semana com dados
    const iniA = ent?.semana_de, passada = !!(iniA && iniA < semanaDe(S.d.hoje));
    const fimA = passada ? [somaDias(iniA, 6), ent.ultimo_dado].filter(Boolean).sort()[0] : null;
    const quando = passada ? `de ${ddmm(iniA)} a ${ddmm(fimA)}` : "nesta semana";
    return el("div", { class: "cd-bloco", "data-quadro": "ativos" },
      el("h4", { class: "cd-tit-citar" }, passada ? `Ativos na última semana com dados (${ddmm(iniA)} a ${ddmm(fimA)})` : "Ativos nesta semana", citarBtn("ativos", () => [
        `${plural(lista.length, "entregador rodou", "entregadores rodaram")} ${quando} em ${cidadeNome()}; ${costumam} ${costumam === 1 ? "costuma" : "costumam"} entregar no horário de atenção (${faixa(at[0], at[1])}).`,
        lista.slice(0, 4).map((a) => [a.nome || a.id, `${plural(a.entregas, "entrega", "entregas")} · ${Math.round(100 * a._p)}% no horário`])])),
      sub(`Horário de atenção: ${faixa(at[0], at[1])}.`),
      pilulas([["cinza", plural(lista.length, "rodou", "rodaram")], costumam ? ["ok", `${costumam} ${costumam === 1 ? "costuma" : "costumam"} no horário`] : null,
        (() => { const f = lista.filter((a) => a._n === 0).length; return f ? ["warn", `${f} só fora do horário`] : null; })()]),
      el("div", { class: "cd-seg", role: "group", "aria-label": "Ordenar" },
        [["entregas", "Mais entregas"], ["enc", "Encaixe no horário"]].map(([k, t]) => el("button", { type: "button", "aria-pressed": String(S.ui.ord === k), class: S.ui.ord === k ? "on" : "", onclick: () => { S.ui.ord = k; pintar(); } }, t))),
      lista.length ? listaQuadro(lista, S.ui.todosAtivos, (a) => itemAtivo(a, at)) : el("p", { class: "meta cd-vazio", text: `Ninguém com entregas ${quando}.` }),
      lista.length > 4 ? el("button", { class: "btn small cd-mais", type: "button", onclick: () => { S.ui.todosAtivos = !S.ui.todosAtivos; pintar(); } }, S.ui.todosAtivos ? "Mostrar menos" : `Ver todos (${lista.length})`) : null
    );
  }

  // ordenados pela nota de encaixe (6.3); fora quem já está combinado ou não pode no horário
  function listaBons() {
    const ent = dd().ent, at = faixaComb(), ja = combinadosIds();
    const base = (ent?.bons || []).filter((b) => !ja.has(b.id) && aptoParaCombinar(b.restricao, at));
    const mx = Math.max(1, ...base.map((b) => noIntervalo(b.horas, at)));
    return base.map((b) => ({ ...b, _nota: nota(b, at, mx), _n: noIntervalo(b.horas, at) })).sort((a, b) => b._nota - a._nota);
  }
  function itemBom(b, at) {
    const e = rotuloEnc(b._nota);
    return linhaEnt({ id: b.id, nome: b.nome,
      meta: `${plural(b._n, "entrega", "entregas")} das ${faixa(at[0], at[1])} · SLA ${fmt(b.sla, 0)}%`,
      extra: [b.aprovado_em ? el("span", { class: "meta" }, el("span", { class: "tag", text: "novo" }), ` aprovado em ${App.u.dia(diaDe(b.aprovado_em))}`) : null,
        b.restricao ? el("span", { class: "meta cd-aviso-r" }, el("b", { text: "Atenção: " }), avisoRestricao(b.restricao, at)) : null],
      pill: [pillEnc(e[1]), `encaixe ${e[0]}`], combinar: !semana() });
  }
  function quadroBons() {
    const at = faixaComb(), L = listaBons();
    return el("div", { class: "cd-bloco", "data-quadro": "bons" },
      el("h4", { class: "cd-tit-citar" }, "Bons para combinar o dia", citarBtn("bons", () => [
        // 0.8.4: texto do usuário
        L.length ? `Visualizando os entregadores bons na semana para ajustar combinados e horários, podem surgir entregadores como ${listaNomes(L.slice(0, 3).map((b) => b.nome || b.id))} ativos na semana.`
          : "Visualizando os entregadores bons na semana para ajustar combinados e horários: ninguém novo para combinar agora.",
        L.slice(0, 3).map((b) => [b.nome || b.id, `SLA ${fmt(b.sla, 0)}% · ${inteiro(b.entregas)} entregas em 30 dias`])])),
      pilulas([L.length ? ["ok", plural(L.length, "indicado", "indicados")] : null, combinadosIds().size ? ["cinza", `${combinadosIds().size} já ${combinadosIds().size === 1 ? "combinado" : "combinados"}`] : null]),
      L.length ? listaQuadro(L, S.ui.todosBons, (b) => itemBom(b, at)) : el("p", { class: "meta cd-vazio", text: "Ninguém indicado agora: quem tem entregas já está combinado ou com restrição." }),
      L.length > 4 ? el("button", { class: "btn small cd-mais", type: "button", onclick: () => { S.ui.todosBons = !S.ui.todosBons; pintar(); } }, S.ui.todosBons ? "Mostrar menos" : `Ver todos (${L.length})`) : null,
      semana() ? sub("Para combinar com um entregador, abra o dia no calendário: o combinado é de cada dia.") : null);
  }

  function quadroComecaram() {
    const ent = dd().ent, C = ent?.comecaram || [], sem = ent?.sem_primeira || 0;
    return el("div", { class: "cd-bloco", "data-quadro": "comecaram" },
      el("h4", { class: "cd-tit-citar" }, "Começaram a rodar", citarBtn("comecaram", () => [
        `${plural(C.length, "entregador começou", "entregadores começaram")} a rodar nos últimos 20 dias${C.length ? ` (${C.slice(0, 3).map((c) => c.nome || c.id).join(", ")})` : ""}${sem ? ` e ${plural(sem, "aprovado ainda não fez", "aprovados ainda não fizeram")} a 1ª entrega` : ""}: chamar os novos para o horário de atenção e acompanhar a 2ª semana.`,
        [...C.slice(0, 5).map((c) => [c.nome || c.id, `${c.sla != null ? `SLA ${fmt(c.sla, 0)}% · ` : ""}${plural(c.entregas, "entrega", "entregas")} · 1ª em ${c.primeira ? ddmm(c.primeira) : "—"}`]), ["Ainda sem a 1ª entrega", plural(sem, "aprovado", "aprovados")]]])),
      sub("1ª entrega nos últimos 20 dias: bom momento para chamar para o horário de atenção."),
      pilulas([C.length ? ["cinza", plural(C.length, "novo", "novos")] : null,
        (() => { const l = C.filter((c) => c.sla != null); if (!l.length) return null; const m = l.reduce((a, c) => a + Number(c.sla), 0) / l.length; return [m >= 90 ? "ok" : m >= 80 ? "warn" : "bad", `SLA médio ${fmt(m, 0)}%`]; })(),
        sem ? ["warn", `${sem} sem a 1ª entrega`] : null]),
      C.length ? listaQuadro(C, S.ui.todosNovos, (c) => linhaEnt({ id: c.id, nome: c.nome,
        meta: `1ª entrega ${c.primeira ? ddmm(c.primeira) : "—"} · ${plural(c.entregas, "entrega", "entregas")}${c.aprovado_em ? ` · aprovado em ${App.u.dia(diaDe(c.aprovado_em))}` : ""}`,
        pill: c.sla != null ? [c.sla >= 90 ? "ok" : c.sla >= 80 ? "warn" : "bad", `SLA ${fmt(c.sla, 0)}%`] : null,
        combinar: !semana(),
        acoes: [el("button", { class: "btn small", type: "button", disabled: !!S.ui.criados[c.id], onclick: () => criarContato(c) }, S.ui.criados[c.id] ? "Contato criado" : "Criar contato")] })) :
        el("p", { class: "meta cd-vazio", text: "Ninguém fez a 1ª entrega nos últimos 20 dias." }),
      C.length > 4 ? el("button", { class: "btn small cd-mais", type: "button", onclick: () => { S.ui.todosNovos = !S.ui.todosNovos; pintar(); } }, S.ui.todosNovos ? "Mostrar menos" : `Ver todos (${C.length})`) : null,
      sem > 0 ? sub(`${plural(sem, "aprovado dos últimos 30 dias ainda não fez", "aprovados dos últimos 30 dias ainda não fizeram")} a 1ª entrega: um contato agora ajuda a não perder o cadastro.`) : null);
  }
  function criarContato(c, detalhe) {
    escrever(async () => {
      await rpc("criar_tarefa", { p_tipo: "contato_entregador", p_campos: { id_app: c.id, cidade: S.d.cidade, motivo: "Outro", detalhe: detalhe || "Entregador novo: chamar para o horário de atenção e acompanhar a 2ª semana." }, p_para: [] });
      S.ui.criados[c.id] = true;
    }, "Contato criado. Aparece em Tarefas.");
  }

  // 0.7.3: quando o quadro está bom, aponta outro quadro do dia que pede atenção; sem nenhum, o que está menos bom para o tempo
  const previsaoVisivel = () => (semana() ? somaDias(S.ini, 6) >= S.d.hoje : (S.x.futuro && S.x.dia >= S.d.hoje) || !!det().futuro);
  const nomeTurno = (id) => (id === "dia" ? "o dia todo" : `o turno da ${(TURNOS.find((u) => u[0] === id)?.[1] || "").toLowerCase()}`);
  function atencoes() {
    const r = [], dt = det(), x = S.x || {};
    const tf = (dt.turnos || []).filter((z) => z.precisa != null && z.costumam != null && z.precisa > z.costumam);
    if (previsaoVisivel() && tf.length) r.push({ q: "previsao", nome: semana() ? "Previsão para a semana" : "Previsão para o dia", motivo: `${nomeTurno(tf[0].turno)} precisa de mais entregadores do que os que costumam rodar` });
    if ((x.p_meta_tempo || 0) + (x.p_meta_canc || 0) > 0) r.push({ q: "movimento", nome: "Movimento da cidade", motivo: "a meta do mês está fora do alvo" });
    const sem = Number(dd().ent?.sem_primeira || 0);
    if (sem > 0) r.push({ q: "comecaram", nome: "Começaram a rodar", motivo: `${plural(sem, "aprovado ainda não fez", "aprovados ainda não fizeram")} a 1ª entrega` });
    return r;
  }
  function menosBom() {
    const mv = det().movimento || {};
    const ps = mv.piores && mv.piores.length ? mv.piores : mv.pior_hora != null ? [{ hora: mv.pior_hora, pct: mv.pior_hora_pct }] : [];
    const causa = CAUSAS.find((c) => c[0] === mv.causa)?.[1]?.toLowerCase();
    if (ps.length) return { q: "movimento", nome: "Movimento da cidade", motivo: `para melhorar o tempo, o horário menos bom foi ${faixa(ps[0].hora, ps[0].hora + 1)} (${fmt(ps[0].pct, 0)}% de atrasos)${causa ? `, a maior parte vindo de ${causa}` : ""}` };
    const tur = (det().turnos || []).filter((z) => z.turno !== "dia" && (z.assoc_ref ?? z.assoc) != null).sort((a, b) => (b.assoc_ref ?? b.assoc) - (a.assoc_ref ?? a.assoc));
    if (previsaoVisivel() && tur.length) return { q: "previsao", nome: semana() ? "Previsão para a semana" : "Previsão para o dia", motivo: `para melhorar o tempo, ${nomeTurno(tur[0].turno)} é o que mais demora para associar (${min(tur[0].assoc_ref ?? tur[0].assoc)})` };
    return null;
  }
  function irQuadro(q) {
    const alvo = document.querySelector(`#cd-dia [data-quadro="${q}"]`);
    if (!alvo) return;
    App.u.rolar(alvo, { block: "start" });
    alvo.classList.add("cd-destaque"); setTimeout(() => alvo.classList.remove("cd-destaque"), 1600);
  }
  function linhaVerifique() {
    const a = atencoes()[0], m = a ? null : menosBom();
    const x = a || m;
    if (!x) return null;
    return el("span", { class: "cd-verifique" }, a ? "Verifique o indicador " : "Veja o indicador ",
      el("button", { class: "link-ficha", type: "button", onclick: () => irQuadro(x.q) }, x.nome), `: ${x.motivo}.`);
  }

  // 0.9.1: escada do "Entregadores novos" (cobrir as horas → trazer de volta → pedir cadastros), com a conta contida do banco
  function horasEscada(H) {
    const hs = [...(H || [])].map(Number).sort((a, b) => a - b), g = [];
    for (const h of hs) { const u = g[g.length - 1]; if (u && h === u[1]) u[1] = h + 1; else g.push([h, h + 1]); }
    return listaNomes(g.map(([a, b]) => `das ${faixa(a, b)}`));
  }
  const FONTE_TAXA = { cidade: "a cidade aprova", estado: "sem dados suficientes da cidade, a conta usa o estado, que aprova", todas: "sem dados suficientes da cidade e do estado, a conta usa todas as cidades, que aprovam", padrao: "ainda sem dados de aprovação, a conta considera" };
  function escadaNovos(esc, sv, em10, conv) {
    const k = esc.cadastros || {}, P = esc.pararam || [], bons = P.filter((z) => Number(z.sla) >= 90).length;
    const horas = horasEscada(esc.horas), nSim = Math.max(1, Math.round(Number(sv?.falta_simult || 1)));
    const ent = (q) => `${q} ${q === 1 ? "entregador" : "entregadores"}`;
    const pedir = Number(k.pedir || 0), meta = Number(k.meta || 0), aguard = Number(k.aguardando || 0);
    const em10t = Math.max(1, Math.round(Number(k.taxa || 0) / 10));
    const degrau = (n, ...c) => el("li", {}, el("span", { class: "cd-esc-n", text: String(n) }), el("div", {}, ...c));
    const lista = S.ui.verParou && P.length ? el("ul", { class: "cd-lista cd-parou" }, P.map((z) => el("li", { class: "cd-item" },
      el("div", { class: "l1" }, el("b", { text: z.nome || z.id }), z.sla != null ? el("b", { class: "cd-sla-n " + (z.sla >= 90 ? "ok" : z.sla >= 80 ? "warn" : "bad"), text: `SLA ${fmt(z.sla, 0)}%` }) : null),
      el("span", { class: "meta", text: `${plural(Number(z.entregas || 0), "entrega", "entregas")} · última em ${z.ultima ? ddmm(z.ultima) : "—"}` }),
      el("div", { class: "acs" },
        App.copiarId ? App.copiarId(z.id) : el("button", { class: "btn small", type: "button", onclick: () => navigator.clipboard?.writeText(z.id) }, "Copiar ID"),
        el("button", { class: "btn small", type: "button", disabled: !!S.ui.criados[z.id], onclick: () => criarContato(z, "Parou de entregar: chamar de volta para as horas de mais movimento.") }, S.ui.criados[z.id] ? "Contato criado" : "Criar contato"))))) : null;
    return [
      el("ol", { class: "cd-escada" },
        degrau(1, el("b", { text: "Cobrir as horas: " }), `combine ${ent(nSim)}${horas ? ` ${horas}` : " para as horas de mais movimento"}.`,
          el("small", { text: semana() ? "Abra o dia no calendário para combinar: o combinado é de cada dia." : "Veja \"Bons para combinar o dia\" logo abaixo." })),
        degrau(2, el("b", { text: "Trazer de volta: " }), P.length ? `${plural(P.length, "entregador parou", "entregadores pararam")} de entregar nas últimas 2 semanas${bons ? `; ${bons} ${bons === 1 ? "tinha" : "tinham"} SLA de 90% ou mais` : ""}.` : "ninguém parou de entregar nas últimas 2 semanas.",
          el("small", { text: "Um contato com quem já conhece a cidade costuma ser mais rápido que um cadastro novo." })),
        degrau(3, pedir > 0 ? el("b", { text: `Pedir mais ${plural(pedir, "cadastro", "cadastros")} nas próximas 2 semanas.` }) : el("b", { text: "Não precisa pedir cadastros agora." }),
          el("small", { text: pedir > 0 ? `Para chegar a ${meta === 1 ? "1 aprovado" : `uns ${meta} aprovados`} até ${ddmm(k.meta_ate)}. Hoje ${aguard === 1 ? "há 1 aguardando" : `há ${aguard} aguardando`} análise.`
            : `Os ${aguard} que aguardam análise já dão conta da meta de ${plural(meta, "aprovado", "aprovados")} até ${ddmm(k.meta_ate)}.` }))),
      lista,
      el("details", { class: "cd-conta" }, el("summary", { text: `Como chegamos em ${pedir}` }),
        `${FONTE_TAXA[k.taxa_fonte] || FONTE_TAXA.padrao} ${em10t} de cada 10 cadastros e leva ${plural(Math.max(1, Math.round(Number(k.dias_aprovar || 0))), "dia", "dias")}, em média, do envio à aprovação; para dar tempo de aprovar, peça até ${ddmm(k.prazo)}. `
        + `A meta é o menor entre os ativos que faltam (${esc.faltam}) e uma vez e meia o que a cidade aprovou nas últimas 2 semanas (${k.aprovados_14}). `
        + (k.teto != null ? `O número nunca passa do dobro dos cadastros que a cidade recebeu nas últimas 2 semanas (${k.enviados_14} × 2, mínimo 4).` : "")
        + (em10 ? ` Para acompanhar: em ${cidadeNome()}, cerca de ${em10} em cada 10 aprovados começam a entregar em até 14 dias${conv?.provisorio ? " (ainda com poucos dados)" : ""}; isso não entra na conta.` : "")),
    ];
  }

  // 0.9.1 (prévia aprovada: "com a expectativa"): com falta de entregadores, os quadrinhos seguem os três passos
  function cardsEscada(esc, sv, conv, assoc, ref, tend) {
    const k = esc.cadastros || {}, P = esc.pararam || [], bons = P.filter((z) => Number(z.sla) >= 90).length;
    const meta = Number(k.meta || 0), pedir = Number(k.pedir || 0), aguard = Number(k.aguardando || 0);
    const apr = Math.round(Number(conv?.aprovados || 0)), com = Number(conv?.comecaram || 0), pct = Number(conv?.conversao || 0);
    const espera = pct ? Math.max(1, Math.round((meta * pct) / 100)) : null;
    const nSim = Math.max(1, Math.round(Number(sv?.falta_simult || 1)));
    const cab = (n, t) => fatorCab(el("span", {}, el("span", { class: "cd-esc-n p" , text: String(n) }), t));
    return el("div", { class: "cd-prob cd-prob-esc" },
      el("div", { class: "cd-fat cd-foco" }, cab(1, "Horas sem gente"), el("b", { class: "v", text: esc.horas?.length ? horasEscada(esc.horas).replace(/das /g, "") : "—" }),
        sub(`faltaram cerca de ${nSim} ${nSim === 1 ? "entregador" : "entregadores"} ao mesmo tempo nas últimas 2 semanas`)),
      el("div", { class: "cd-fat" }, cab(2, "Pararam de entregar"), el("b", { class: "v", text: inteiro(P.length) }),
        sub(`nas últimas 2 semanas${bons ? ` · ${bons} com SLA de 90% ou mais` : ""}`)),
      el("div", { class: "cd-fat" }, cab(3, "Começam a rodar"), el("b", { class: "v", text: apr ? `${com} de ${apr}` : "—" }),
        sub(apr ? `${apr === 1 ? "aprovado começou" : "aprovados começaram"} a rodar em até 14 dias` : "ainda sem aprovados na cidade"),
        el("b", { class: "cd-aprove", text: `Aprove ${meta}?` }),
        sub([espera ? (espera === 1 ? "nesse ritmo, 1 começa a rodar" : `nesse ritmo, uns ${espera} começam a rodar`) : null,
          pedir ? `peça ${pedir === 1 ? "1 cadastro" : `uns ${pedir} cadastros`} até ${ddmm(k.prazo)}` : `os ${aguard} aguardando já bastam`].filter(Boolean).join(" · "))),
      el("div", { class: "cd-fat" }, fatorCab("Tempo até associar"), el("b", { class: "v", text: min(assoc) }), sub(ref != null ? `média de 4 semanas ${min(ref)}${tend ? ` · ${tend}` : ""}` : "sem referência")));
  }

  function quadroNovos() {
    const ent = dd().ent, n = ent?.novos;
    if (!n) return el("div", { class: "cd-bloco", "data-quadro": "novos" }, el("h4", { text: "Entregadores novos" }), el("p", { class: "meta cd-vazio", text: "Sem dados dos entregadores neste dia." }));
    const x = S.x, assoc = x.futuro ? x.s_assoc : x.assoc, ref = x.q_assoc;
    const tend = assoc != null && ref != null ? (assoc > ref + 0.2 ? "subindo" : assoc < ref - 0.2 ? "caindo" : "estável") : null;
    const conv = n.conversao || {}, em10 = conv.conversao != null ? Math.max(1, Math.round(conv.conversao / 10)) : null;
    const faltam = Number(n.faltam || 0), aprov = Number(n.aprovacoes || 0);
    // 0.7.3: com o resumo por hora, o veredito vem do serviço (associar e pedidos por rota nas últimas 2 semanas)
    const sv = n.servico;
    // ritmo: as aprovações divididas pelos dias de hoje até o dia escolhido (na semana, até o fim dela)
    const ateDia = semana() ? somaDias(S.ini, 6) : S.x.dia;
    const nDias = Math.round((new Date(ateDia + "T12:00:00") - new Date(S.d.hoje + "T12:00:00")) / 864e5) + 1;
    // 0.8.0 (pedido do usuário): demora para ser aceito só a partir do alvo do turno (1,5 min); abaixo disso, com falta,
    // é "dá para melhorar" (diminuir ainda mais o associar e os pedidos por rota) e a meta fica só como referência, sem "por dia"
    const aAlvoT = det().regras?.assoc_alvo ?? 1.5;
    const demora = !!sv && Number(sv.assoc) >= aAlvoT, melhorar = !!sv && faltam > 0 && !demora;
    const assocAcima = !!sv && Number(sv.assoc) > Number(sv.alvo);
    const ritmo = !aprov ? "" : melhorar ? `como referência, umas ${aprov} aprovações`
      : nDias > 1 ? `umas ${aprov} aprovações até ${diaCurto(ateDia)}, cerca de ${Math.ceil(aprov / nDias)} por dia` : `umas ${aprov} aprovações`;
    const dem = `A demanda ${Number(n.demanda_pct) >= 0 ? "subiu" : "caiu"} ${fmt(Math.abs(n.demanda_pct), 0)}% e o saldo foi ${sinal(n.saldo)}`;
    const logica = sv ? `Últimas 2 semanas: associar em ${min(sv.assoc)} (alvo ${min(sv.alvo)}) · ${fmt(sv.rota, 2)} pedido por rota (alvo ${fmt(sv.rota_alvo, 2)}) · ${fmt(sv.pct_assoc, 0)}% dos pedidos em horas com associar acima de ${min(sv.alvo)}.` : null;
    const veredito = sv ? (demora && faltam > 0 ? "Faltam entregadores: continue aprovando." : melhorar ? "Dá para melhorar: continue aprovando." : "Tudo ok por aqui: os entregadores dão conta.")
      : faltam > 0 ? "Ainda é pouco: continue aprovando." : "Está bom: o saldo de entregadores acompanha a demanda.";
    const texto = (sv
      ? (faltam > 0
        ? (melhorar
          ? `${dem}. ${assocAcima ? `O tempo até associar está bom (${min(sv.assoc)} nas últimas 2 semanas), mas passou de ${min(sv.alvo)} em ${fmt(sv.pct_assoc, 0)}% dos pedidos. ` : ""}Para diminuir ${assocAcima ? "ainda mais o tempo de associação e a quantidade de pedidos por rota no mesmo entregador" : "a quantidade de pedidos por rota no mesmo entregador"}, faltou cerca de ${fmt(sv.falta_simult, 0)} ${Number(sv.falta_simult) > 1 ? "entregadores" : "entregador"} ao mesmo tempo nessas horas. Isso dá cerca de ${faltam} entregadores ativos a mais.`
          : `${dem}. ${demora ? "Os pedidos demoram para ser aceitos" : "Os pedidos estão se juntando nas mesmas rotas"}: nas horas acima do alvo faltaram cerca de ${fmt(sv.falta_simult, 0)} ${Number(sv.falta_simult) > 1 ? "entregadores" : "entregador"} ao mesmo tempo, o que dá cerca de ${faltam} entregadores ativos a mais.`)
        : `${dem}, mas os pedidos são aceitos rápido e não se juntam nas mesmas rotas: não precisa aprovar agora.`)
      : `${dem}.${faltam > 0 ? ` Faltam cerca de ${faltam} entregadores ativos${ref != null ? ` para o tempo até associar voltar a ${min(ref)}` : ""}.` : ""}`)
      + (faltam > 0 && em10 ? ` Em ${cidadeNome()}, cerca de ${em10} em cada 10 aprovados começam a entregar em até 14 dias${ritmo ? `: ${ritmo}` : ""}${conv.provisorio ? " (estimativa, ainda com poucos dados)" : ""}.` : "");
    const esc = dd().esc, escada = !!(sv && faltam > 0 && esc && esc.cadastros);
    const vered = escada ? (melhorar ? "Dá para melhorar nas horas de mais movimento." : "Faltam entregadores nas horas de mais movimento.") : veredito;
    const textoE = escada ? `${dem}. Faltaram cerca de ${fmt(sv.falta_simult, 0)} ${Number(sv.falta_simult) > 1 ? "entregadores" : "entregador"} ao mesmo tempo${esc.horas?.length ? `, ${horasEscada(esc.horas)}` : ""}, o que dá cerca de ${faltam} entregadores ativos a mais.` : texto;
    const sm = n.semanas || [], mx = Math.max(1, ...sm.map((s) => Math.max(s.comecaram, s.pararam)));
    const grafico = el("div", { class: "cd-fat cd-graf" },
      el("span", { class: "cd-rot" }, "Começaram e pararam por semana", el("span", { class: "cd-como", tabindex: "0", title: "Bom = nas últimas 2 semanas os pedidos são associados em até 1 min e saem com até 1,25 pedido por rota. Ruim = um dos dois passou do alvo; a falta vem das horas que passaram, pelo número de entregadores ao mesmo tempo que costuma manter o alvo com aquele movimento." }, "Como é medido")),
      el("div", { class: "cd-semanas" }, sm.map((s) => el("div", { class: "cd-sm", title: `Semana de ${ddmm(s.semana)}: ${plural(s.comecaram, "começou", "começaram")}, ${plural(s.pararam, "parou", "pararam")}` },
        el("div", { class: "cd-sm-barras" }, el("i", { class: "e", style: `height:${Math.round((s.comecaram / mx) * 100)}%` }), el("i", { class: "q", style: `height:${Math.round((s.pararam / mx) * 100)}%` })), el("span", { text: ddmm(s.semana) })))),
      el("span", { class: "meta" }, el("i", { class: "cd-lg e" }), " começaram ", el("i", { class: "cd-lg q" }), ` pararam · nas últimas ${sm.length} semanas entraram ${sm.reduce((s, z) => s + z.comecaram, 0)} e pararam ${sm.reduce((s, z) => s + z.pararam, 0)}`));
    const qtdMissao = escada ? Number(esc.cadastros.meta || 0) : aprov || faltam, pedir = escada ? Number(esc.cadastros.pedir || 0) : 0;
    return el("div", { class: "cd-bloco", "data-quadro": "novos" },
      el("h4", { class: "cd-tit-citar" }, "Entregadores novos", citarBtn("novos", () => [
        `Demanda ${sinal(n.demanda_pct)}% e saldo ${sinal(n.saldo)}${sv ? `; associar em ${min(sv.assoc)} e ${fmt(sv.rota, 2)} pedido por rota` : ""}${faltam ? `: faltam cerca de ${faltam} entregadores ativos` : sv ? ": os entregadores dão conta" : ""}${escada ? `; cobrir as horas de mais movimento, chamar de volta quem parou${pedir ? ` e pedir mais ${pedir} cadastros em 2 semanas` : ""}` : em10 ? `; com cerca de ${em10} em cada 10 aprovados começando a entregar${ritmo ? `, ${ritmo}` : ""}` : ""}.`,
        [["Começaram a entregar", `${n.comecaram} (antes ${n.comecaram_antes})`], ["Pararam", String(n.pararam)], ["Saldo de ativos", sinal(n.saldo)], ["Demanda", `${sinal(n.demanda_pct)}%`],
          ...(escada ? [["Pararam nas últimas 2 semanas", String((esc.pararam || []).length)], ["Pedir cadastros", String(pedir)]]
            : [...(em10 ? [["Conversão", `cerca de ${em10} em cada 10 aprovados começam em até 14 dias`]] : []), ...(ritmo ? [["Sugestão", ritmo]] : [])])]])),
      // 0.9.2 (pedido do usuário): a frase só aparece quando é positiva
      faltam > 0 ? null : pilulas([["ok", vered.replace(/[.:].*$/, "")]]),
      logica ? el("p", { class: "meta cd-logica", text: logica }) : null,
      escada ? cardsEscada(esc, sv, conv, assoc, ref, tend) : null,
      escada ? el("p", { class: "meta cd-secund", text: `Demanda ${sinal(n.demanda_pct)}% · saldo de ativos ${sinal(n.saldo)} (${inteiro(n.ativos)} entregaram em 14 dias) · ${inteiro(n.comecaram)} começaram e ${inteiro(n.pararam)} pararam em 14 dias` }) : null,
      escada ? null : el("div", { class: "cd-prob" },
        el("div", { class: "cd-fat" }, fatorCab("Começaram a entregar (14 dias)"), el("b", { class: "v", text: inteiro(n.comecaram) }), sub(`14 dias antes: ${inteiro(n.comecaram_antes)} · pararam de entregar: ${inteiro(n.pararam)}`)),
        el("div", { class: "cd-fat" }, fatorCab("Saldo de entregadores ativos"), el("b", { class: "v", text: sinal(n.saldo) }), sub(`${inteiro(n.ativos)} entregaram nos últimos 14 dias`)),
        el("div", { class: "cd-fat" }, fatorCab("Demanda"), el("b", { class: "v", text: `${sinal(n.demanda_pct)}%` }), sub("pedidos das 2 últimas semanas contra as 2 anteriores")),
        el("div", { class: "cd-fat" }, fatorCab("Tempo até associar"), el("b", { class: "v", text: min(assoc) }), sub(ref != null ? `média de 4 semanas ${min(ref)}${tend ? ` · ${tend}` : ""}` : "sem referência"))),
      escada ? null : el("p", { class: "cd-novos-txt" }, el("b", { text: vered }), " ", textoE),
      sv && faltam === 0 ? linhaVerifique() : null,
      ...(escada ? escadaNovos(esc, sv, em10, conv) : []),
      el("details", { class: "cd-conta cd-graf-d" }, el("summary", { text: "Começaram e pararam por semana" }), grafico),
      el("div", { class: "acs" },
        pode() && qtdMissao > 0 ? (missaoAberta() ? (cruzaMissao() ? botaoAumentar(cruzaMissao(), true) : null)
          : el("button", { class: "btn small", type: "button", onclick: () => criarMissaoAprovar(qtdMissao, `${vered} Faltam cerca de ${faltam} entregadores ativos.`) }, `Criar missão: aprovar ${qtdMissao} ${qtdMissao === 1 ? "entregador" : "entregadores"}`)) : null,
        escada && pedir > 0 ? el("button", { class: "btn small", type: "button", disabled: !!S.ui.criados["cad:" + S.d.cidade], onclick: () => criarBuscaCadastros(pedir, esc) }, S.ui.criados["cad:" + S.d.cidade] ? "Tarefa criada" : `Criar tarefa: buscar ${plural(pedir, "cadastro", "cadastros")}`) : null,
        escada && (esc.pararam || []).length ? el("button", { class: "btn small", type: "button", "aria-expanded": String(!!S.ui.verParou), onclick: () => { S.ui.verParou = !S.ui.verParou; pintar(); } }, S.ui.verParou ? "Esconder quem parou" : "Ver quem parou") : null,
        el("button", { class: "btn small", type: "button", onclick: () => App.irFilaCadastros?.(S.d.cidade) }, S.ui.cadAguardando != null ? `Ver cadastros aguardando (${S.ui.cadAguardando})` : "Ver cadastros aguardando")));
  }
  async function contarCadastros() {
    if (S.ui.cadAguardando != null || S.ui.cadBuscando) return;
    S.ui.cadBuscando = true;
    try {
      const r = await rpc("listar_cadastros_pagina", { p_pagina: 1, p_por: 1, p_status: "aguardando_analise", p_cidade: S.d.cidade });
      S.ui.cadAguardando = r?.total ?? (r?.itens || []).length; pintar();
    } catch { S.ui.cadAguardando = null; }
  }
  function criarBuscaCadastros(qtd, esc) {
    const motivo = `Pedir mais ${qtd} cadastros nas próximas 2 semanas (até ${ddmm(esc.cadastros.prazo)}), para chegar a uns ${esc.cadastros.meta} aprovados até ${ddmm(esc.cadastros.meta_ate)}.`;
    escrever(async () => {
      await rpc("criar_tarefa", { p_tipo: "procurar_entregador", p_campos: { cidade: S.d.cidade, ...(esc.horas?.length ? { horarios: horasEscada(esc.horas) } : {}), detalhe: motivo }, p_descricao: motivo, p_responsavel: true });
      S.ui.criados["cad:" + S.d.cidade] = true;
    }, "Tarefa criada. Aparece em Tarefas.");
  }
  function criarMissaoAprovar(qtd, motivo) {
    escrever(async () => {
      await rpc("criar_tarefa", { p_tipo: "ativar_entregadores", p_campos: { cidade: S.d.cidade, quantidade: qtd, motivo }, p_descricao: motivo });
    }, "Missão criada para a equipe. Aparece em Tarefas.");
  }

  // Cruzamento: a estimativa de aprovações ("Entregadores novos") contra o que ainda falta na missão aberta da cidade.
  // Quando a estimativa é maior, a tela oferece aumentar a meta da missão que já existe (não cria outra).
  const missaoAberta = () => { const m = acharMissao(); return m && ehMissao(m) && m.meta != null ? m : null; };
  function cruzaMissao() {
    const m = missaoAberta(), n = dd().ent?.novos;
    if (!m || !n) return null;
    const e = dd().esc?.cadastros, sug = Number(n.faltam || 0) > 0 && e ? Number(e.meta || 0) : Number(n.aprovacoes || 0) || Number(n.faltam || 0), feitos = Number(m.progresso || 0), resta = Math.max(0, m.meta - feitos);
    if (sug <= resta) return null;
    return { m, sug, feitos, resta, nova: Math.min(500, feitos + sug) };
  }
  function botaoAumentar(c, pequeno) {
    const ent = (q) => `${q} ${q === 1 ? "entregador" : "entregadores"}`;
    const motivo = `a meta é de uns ${c.sug} aprovados em ${cidadeNome()} nas próximas 2 semanas e a missão pedia mais ${c.resta}`;
    const ir = () => escrever(async () => { await rpc("aumentar_missao", { p_id: c.m.id, p_meta: c.nova, p_motivo: cap(motivo) }); S.ui.missao = null; }, `Missão aumentada para ${ent(c.nova)}.`);
    if (pequeno) return el("button", { class: "btn small", type: "button", onclick: ir }, `Aumentar a missão para ${ent(c.nova)}`);
    return el("button", { class: "btn cd-missao-b cd-aumentar", type: "button", onclick: ir },
      el("b", { text: `Aumentar a missão para ${ent(c.nova)}` }),
      sub(`Ainda precisa aprovar: ${motivo} (${c.feitos} de ${c.m.meta} já aprovados).`));
  }

  // ---------- Tarefas agendadas ----------
  const ehMissao = (a) => a.automatica && a.tipo === "ativar_entregadores" && (a.campos?.cidade || a.cidade) === S.d.cidade;
  function tarefasDoDia() {
    const dia = S.x.dia;
    const noPeriodo = (d) => (semana() ? d >= S.ini && d <= somaDias(S.ini, 6) : d === dia);
    return (dd().tar || []).filter((a) => a.status !== "concluida" && ((a.previsao && noPeriodo(diaDe(a.previsao)) && (!a.cidade || a.cidade === S.d.cidade)) || ehMissao(a)));
  }
  function quadroTarefas() {
    const L = tarefasDoDia();
    return el("div", { class: "cd-bloco cd-cheio", "data-quadro": "tarefas" },
      el("h4", { class: "cd-tit-citar" }, semana() ? "Tarefas agendadas para a semana" : "Tarefas agendadas para o dia", citarBtn("tarefas", () => [
        L.length ? `Tarefas do dia: ${L.slice(0, 3).map((a) => a.titulo).join("; ")}.` : "Sem tarefas agendadas para o dia.",
        L.slice(0, 5).map((a) => [a.titulo, ehMissao(a) ? `missão da equipe · ${a.progresso ?? 0} de ${a.meta ?? "?"}` : a.aceita_por_nome ? `com ${a.aceita_por_nome}` : "sem dono"])])),
      pilulas([L.length ? ["cinza", plural(L.length, "tarefa", "tarefas")] : null, L.filter(ehMissao).length ? ["ok", plural(L.filter(ehMissao).length, "missão da equipe", "missões da equipe")] : null]),
      L.length ? el("ul", { class: "cd-lista" }, L.map((a) => {
        const m = ehMissao(a), feita = m && a.meta && Number(a.progresso || 0) >= Number(a.meta);
        return linhaEnt({ id: a.id, nome: a.titulo,
          meta: [m ? "missão da equipe" : a.tipo_nome || "tarefa", a.previsao ? `previsão ${ddmm(diaDe(a.previsao))}` : null].filter(Boolean).join(" · "),
          pill: m && a.meta ? [feita ? "ok" : "warn", `${inteiro(a.progresso || 0)} de ${inteiro(a.meta)} aprovados`] : a.aceita_por_nome ? ["ok", `com ${a.aceita_por_nome}`] : ["cinza", "sem dono"] });
      })) :
        el("p", { class: "meta cd-vazio", text: semana() ? "Nenhuma tarefa com previsão para esta semana." : "Nenhuma tarefa com previsão para este dia." }));
  }

  // ---------- planejamento ----------
  const fatorBox = (rot, v, subt) => el("div", { class: "cd-fat" }, fatorCab(rot), v, subt);

  function listaCombinados() {
    const p = plano(), cs = p?.combinados || [], info = pl().combinados_info || {}, at = faixaComb();
    if (!cs.length) return el("p", { class: "meta cd-vazio", text: "Ninguém combinado ainda. Clique no campo do ID para ver os mais indicados." });
    const ent = dd().ent || {}, achados = new Map([...(ent.bons || []), ...(ent.comecaram || []), ...(ent.ativos || [])].map((z) => [z.id, z]));
    return el("ul", { class: "cd-lista cd-comb" }, cs.map((c) => {
      const i = info[c.id_app], a = achados.get(c.id_app), u = a ? usual(a.horas) : null;
      const t = TURNOS.find((z) => z[0] === c.turno);
      const hoje = diaDe(c.em) === S.d.hoje;
      return el("li", { class: "cd-item" },
        el("div", { class: "l1" },
          el("span", {}, el("b", { text: c.nome || c.id_app }), " ", el("span", { class: "tag", text: "combinado" }), " ",
            el("span", { class: "meta", text: `${c.id_app} · ${t ? t[1].toLowerCase() : "outro horário"} (${faixa(c.de, c.ate)})` })),
          el("span", { class: "acs" },
            App.copiarId ? App.copiarId(c.id_app) : el("button", { class: "btn small", type: "button", onclick: () => navigator.clipboard?.writeText(c.id_app) }, "Copiar ID"),
            pode() ? el("button", { class: "btn small", type: "button", onclick: () => abrirCombinar(c.id_app, c.nome, null, c) }, "Ajustar horário") : null,
            pode() ? el("button", { class: "btn small", type: "button", onclick: (e) => repetirCombinado(c, [somaDias(S.x.dia, 1)], e.currentTarget) }, "Repetir amanhã") : null,
            pode() && restoSemana().length > 1 ? el("button", { class: "btn small", type: "button", onclick: (e) => repetirCombinado(c, restoSemana(), e.currentTarget) }, "Repetir na semana") : null,
            el("button", { class: "btn small", type: "button", onclick: () => escrever(() => rpc("tirar_combinado", { p_id: c.id }), "Tirei o combinado.") }, "Tirar"))),
        i ? el("span", { class: "meta" }, `SLA ${fmt(i.sla, 0)}% · ${inteiro(i.entregas)} entregas em 30 dias${u ? ` · costuma rodar ${turnoTxt(u)}` : ""}${i.ultima ? ` · última entrega ${ddmm(i.ultima)}` : ""}`)
          : el("span", { class: "meta", text: "Sem entregas no Tableau nos últimos 30 dias." }),
        a?.aprovado_em ? el("span", { class: "meta" }, el("span", { class: "tag", text: "novo" }), ` aprovado em ${App.u.dia(diaDe(a.aprovado_em))}`) : null,
        i?.restricao ? el("span", { class: "meta cd-aviso-r" }, el("b", { text: "Atenção: " }), avisoRestricao(i.restricao, [c.de, c.ate])) : null,
        el("span", { class: "meta", text: `Combinado por ${c.por_nome || "alguém"} ${hoje ? "hoje" : "em " + ddmm(diaDe(c.em))} às ${horaMin(c.em)}${c.valor != null ? ` · ${brl(c.valor)}${c.forma ? " " + FORMAS[c.forma] : ""}` : c.com_valor ? " · com valor" : ""}` }));
    }));
  }

  // 0.8.3: os dias que faltam na semana (segunda a domingo) depois do dia aberto
  function restoSemana() {
    const fim = somaDias(semanaDe(S.x.dia), 6), l = [];
    for (let d = somaDias(S.x.dia, 1); d <= fim; d = somaDias(d, 1)) l.push(d);
    return l;
  }
  // 0.8.3: copia o combinado (turno, horário e valor) para outros dias; não mexe em quem já está combinado nesses dias
  async function repetirCombinado(c, dias, btn) {
    btn.disabled = true;
    let feitos = 0, ja = 0;
    try {
      for (const dia of dias) {
        const p = await rpc("planejamento_do_dia", { p_cidade: S.d.cidade, p_dia: dia });
        if ((p?.plano?.combinados || []).some((x) => x.id_app === c.id_app)) { ja++; continue; }
        await rpc("combinar_entregador", { p_cidade: S.d.cidade, p_dia: dia, p_id_app: c.id_app, p_turno: c.turno || "outro", p_de: c.de, p_ate: c.ate,
          p_valor: c.valor ?? null, p_forma: c.valor != null ? c.forma : null });
        feitos++;
      }
      const ate = dias.length > 1 ? `até ${diaCurto(dias[dias.length - 1])}` : diaCurto(dias[0]);
      toast(feitos ? `Combinado repetido ${dias.length > 1 ? `em ${plural(feitos, "dia", "dias")}, ${ate}` : `para ${ate}`}${ja ? ` (${plural(ja, "dia já tinha", "dias já tinham")} esse combinado)` : ""}.`
        : `${dias.length > 1 ? "Todos esses dias já têm" : `${cap(ate)} já tem`} esse combinado.`);
      S.ctx.recarregar?.();
    } catch (e) { toast(msgErro(e)); }
    btn.disabled = false;
  }

  // 0.8.3: cita no dia seguinte os mesmos quadros (frase e números de hoje); não mexe no que o dia seguinte já citou
  async function repetirCitados(cit, btn) {
    const dia = somaDias(S.x.dia, 1);
    btn.disabled = true;
    try {
      const p = await rpc("planejamento_do_dia", { p_cidade: S.d.cidade, p_dia: dia });
      const ja = new Set((p?.plano?.citados || []).map((x) => x.quadro));
      const novos = cit.filter((c) => !ja.has(c.quadro));
      for (const c of novos) await rpc("citar_no_planejamento", { p_cidade: S.d.cidade, p_dia: dia, p_quadro: c.quadro, p_frase: c.frase, p_numeros: c.numeros || [], p_citar: true, p_semana: false });
      toast(novos.length ? `${plural(novos.length, "quadro citado", "quadros citados")} também em ${diaCurto(dia)}.` : `${cap(diaCurto(dia))} já tem esses quadros citados.`);
      S.ctx.recarregar?.();
    } catch (e) { toast(msgErro(e)); }
    btn.disabled = false;
  }

  function formCombinar() {
    const c = S.ui.comb; if (!c) return null;
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: !c.erro, text: c.erro || "" });
    const at = faixaComb();
    const marcar = (k) => {
      c.ts = [k];
      const t = k === "noite" ? at : TURNOS.find((u) => u[0] === k).slice(2);
      c.de = t[0]; c.ate = t[1]; pintar();
    };
    const de = el("input", { type: "number", min: 0, max: 23, value: c.de, "aria-label": "Das (hora)", onchange: (e) => { c.de = Number(e.target.value); c.ts = ["outro"]; } });
    const ate = el("input", { type: "number", min: 1, max: 24, value: c.ate, "aria-label": "Até (hora)", onchange: (e) => { c.ate = Number(e.target.value); c.ts = ["outro"]; } });
    const valor = el("input", { type: "number", min: 0, step: "0.01", value: c.valor, "aria-label": "Valor combinado (R$)", class: "cd-valor", onchange: (e) => { c.valor = e.target.value; } });
    const forma = el("select", { "aria-label": "Forma do valor", onchange: (e) => { c.forma = e.target.value; } }, Object.entries(FORMAS).map(([k, t]) => el("option", { value: k, text: t, selected: c.forma === k })));
    const confirmar = async (btn) => {
      c.erro = "";
      const turno = c.ts.length === 1 ? c.ts[0] : "outro";
      let v = null, f = null;
      if (c.comValor) { v = Number(String(c.valor).replace(",", ".")); f = c.forma; if (!(v > 0)) { c.erro = "Digite o valor combinado."; pintar(); return; } }
      const dei = Number(de.value), atei = Number(ate.value);
      btn.disabled = true;
      try {
        await rpc("combinar_entregador", { p_cidade: S.d.cidade, p_dia: S.x.dia, p_id_app: c.id, p_turno: turno === "outro" || !c.ts.length ? "outro" : turno, p_de: dei, p_ate: atei, p_valor: v, p_forma: f });
        S.ui.comb = null; toast(c.ajuste ? "Horário ajustado." : "Combinado salvo.");
        await atualizarPlano(); pintar(); S.ctx.recarregar();
      } catch (e) { c.erro = msgErro(e); btn.disabled = false; pintar(); }
    };
    return el("div", { class: "cd-conf", id: "cd-comb-form", role: "group", "aria-label": "Preencher o combinado" },
      el("b", {}, `${c.ajuste ? "Ajustar o horário de" : "Combinar com"} ${c.nome || c.id}`, " ", el("span", { class: "meta", text: c.id })),
      el("fieldset", { class: "cd-turnos-f" }, el("legend", { text: "Combinado para qual turno?" }),
        TURNOS.map((t) => {
          const faixaT = t[0] === "noite" ? at : [t[2], t[3]];
          return el("button", { class: "btn small", type: "button", "aria-pressed": String(c.ts.length === 1 && c.ts[0] === t[0]), onclick: () => marcar(t[0]) }, `${t[1]} ${faixa(faixaT[0], faixaT[1])}`);
        })),
      el("div", { class: "cd-linha" }, el("label", {}, "Das", de), el("label", {}, "Até", ate)),
      el("label", { class: "cd-chk" }, el("input", { type: "checkbox", checked: c.comValor, onchange: (e) => { c.comValor = e.target.checked; pintar(); } }), " O combinado envolveu valor"),
      c.comValor ? el("div", { class: "cd-linha" }, el("label", {}, "Valor (R$)", valor), el("label", {}, "Forma", forma)) : null,
      erro,
      el("div", { class: "acs" }, el("button", { class: "btn primary small", type: "button", onclick: (e) => confirmar(e.currentTarget) }, c.ajuste ? "Salvar o horário" : "Confirmar combinado"),
        el("button", { class: "btn small", type: "button", onclick: () => { S.ui.comb = null; pintar(); } }, "Cancelar")));
  }

  // campo do ID com a lista dos mais indicados (combobox)
  function campoId() {
    const at = faixaComb(), ja = combinadosIds();
    const ent = dd().ent || {};
    const fonte = [...listaBons().map((b) => ({ id: b.id, nome: b.nome, nota: b._nota, info: `${b._n} entregas das ${faixa(at[0], at[1])} · ${inteiro(b.entregas)} em 30 dias · SLA ${fmt(b.sla, 0)}%`, novo: !!b.aprovado_em, enc: rotuloEnc(b._nota) })),
      ...(ent.comecaram || []).filter((c) => !ja.has(c.id)).map((c) => ({ id: c.id, nome: c.nome, nota: 0, info: `novo, ${plural(c.entregas, "entrega", "entregas")}`, novo: true }))];
    const vistos = new Set(), opcoes = fonte.filter((z) => (vistos.has(z.id) ? false : vistos.add(z.id)));
    const q = S.ui.busca.trim().toLowerCase();
    const L = opcoes.filter((z) => !q || `${z.nome || ""} ${z.id}`.toLowerCase().includes(q)).slice(0, 8);
    const input = el("input", { id: "cd-id", class: "cd-id", placeholder: "ID do entregador", autocomplete: "off", role: "combobox", "aria-expanded": String(S.ui.sug), "aria-controls": "cd-sug", "aria-autocomplete": "list", value: S.ui.busca });
    const lista = el("ul", { class: "cd-sug", id: "cd-sug", role: "listbox", hidden: !S.ui.sug });
    const desenhar = () => {
      const q2 = input.value.trim().toLowerCase();
      const M = opcoes.filter((z) => !q2 || `${z.nome || ""} ${z.id}`.toLowerCase().includes(q2)).slice(0, 8);
      lista.replaceChildren(el("li", { class: "cd-sug-tit", role: "presentation" }, `Mais indicados para ${diaCurto(S.x.dia)}, das ${faixa(at[0], at[1])} `, el("span", { class: "meta", text: "(horário, quantidade e SLA)" })),
        ...(M.length ? M.map((z) => el("li", { role: "option", tabindex: "-1", "data-id": z.id, onmousedown: (e) => e.preventDefault(), onclick: () => escolher(z.id, z.nome) },
          el("span", {}, el("b", { text: z.nome || z.id }), " ", el("span", { class: "meta", text: z.id }), z.novo ? el("span", { class: "tag", text: "novo" }) : null),
          el("span", { class: "meta" }, z.enc ? el("span", { class: `cd-enc ${z.enc[1]}`, text: `encaixe ${z.enc[0]}` }) : null, ` ${z.info}`)))
          : [el("li", { class: "meta", role: "presentation", text: q2 ? "Nenhum indicado com esse texto: digite o ID inteiro e clique em Adicionar." : "Ninguém indicado agora. Digite o ID e clique em Adicionar." })]));
      lista.hidden = false; input.setAttribute("aria-expanded", "true"); S.ui.sug = true;
    };
    const fechar = () => { lista.hidden = true; input.setAttribute("aria-expanded", "false"); S.ui.sug = false; };
    const escolher = (id, nome) => { fechar(); abrirCombinar(id, nome, []); };
    const adicionar = () => {
      const v = input.value.trim().toLowerCase();
      if (!v) { toast("Digite o ID do entregador."); return; }
      if (!/^[a-z0-9]{4,40}$/.test(v)) { toast("O ID tem só letras e números (4 a 40)."); return; }
      const z = opcoes.find((o) => o.id === v);
      escolher(v, z?.nome);
    };
    input.addEventListener("focus", desenhar);
    input.addEventListener("input", () => { S.ui.busca = input.value; desenhar(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") fechar();
      else if (e.key === "Enter") { e.preventDefault(); adicionar(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); lista.querySelector("[role=option]")?.focus(); }
    });
    lista.addEventListener("keydown", (e) => {
      const o = [...lista.querySelectorAll("[role=option]")], i = o.indexOf(document.activeElement);
      if (e.key === "ArrowDown") { e.preventDefault(); o[Math.min(o.length - 1, i + 1)]?.focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); i <= 0 ? input.focus() : o[i - 1].focus(); }
      else if (e.key === "Enter" && i >= 0) { e.preventDefault(); o[i].click(); }
      else if (e.key === "Escape") { fechar(); input.focus(); }
    });
    input.addEventListener("blur", () => setTimeout(() => { if (!lista.contains(document.activeElement)) fechar(); }, 150));
    void L;
    return el("div", { class: "cd-campo cd-sug-wrap" }, input, el("button", { class: "btn small", type: "button", onclick: adicionar }, "Adicionar"), lista);
  }

  function blocoCombinar() {
    const p = plano(), f = formInit(), sg = sugestaoN(), at = faixaComb();
    const cs = p?.combinados || [], fe = cs.length, tv = cs.filter((c) => c.com_valor).length, falta = Math.max(0, f.convocar - fe);
    const t = sg.turno ? TURNOS.find((u) => u[0] === sg.turno.turno) : null;
    const porQue = selFaixa() ? "escolhido no mapa de atrasos" : S.ui.hComb ? "escolhido no mapa de atrasos" : faixaSalva() ? "salvo no planejamento" : det().sugerido
      ? `pelo mapa de calor: ${diaPlural(S.x.dia)}, ${hh(det().sugerido.hora)} com ${det().sugerido.por === "rota" ? "rotas maiores" : "mais atrasos"}` : "sem histórico para sugerir";
    const conv = el("input", { type: "number", min: 0, max: 500, value: f.convocar, class: "cd-num", "aria-label": "Serão convocados", onchange: (e) => { f.convocar = Math.max(0, Math.min(500, Number(e.target.value) || 0)); pintar(); } });
    return el("div", { class: "cd-sec" },
      el("h3", { text: "Combinar com entregadores" }),
      el("div", { class: "cd-prob tres" },
        fatorBox("Sugestão", el("b", { class: "v", text: sg.turno ? `${sg.n > 0 ? "+" : ""}${sg.n} ${Math.abs(sg.n) === 1 ? "entregador" : "entregadores"}` : "—" }),
          sub(sg.turno ? `${sg.n > 0 ? "a mais do que costuma rodar" : "já dá para o que costuma rodar"}: no pico da ${t[1].toLowerCase()} precisa de ${sg.turno.precisa} ao mesmo tempo e, ${nasUltimas(det().semanas, S.x.dia)}, rodaram ${sg.turno.costumam}` : "sem histórico suficiente")),
        fatorBox("Serão convocados", el("span", { class: "v" }, conv), sub(`${plural(fe, "combinado", "combinados")}${tv ? ` · ${tv} com valor` : ""} · faltam ${falta}`)),
        fatorBox("Horário para combinar", el("b", { class: "v", text: faixa(at[0], at[1]) }), sub(porQue))),
      el("h4", { text: "Combinados com entregadores" }),
      listaCombinados(),
      formCombinar(),
      campoId());
  }

  // ---------- 0.12.0 (F1): voltam de restrição ----------
  function voltaMensagem(v) {
    const b = v.restricao;
    App.bloqueios.gerarMensagem({ ...b, nome: b.nome || v.nome }, v.ja_voltou ? {} : { chave: "volta_restricao" });
  }
  function blocoVoltam() {
    const l = dd().voltam || [];
    if (!l.length) return null;
    const comb = combinadosIds(), todos = S.ui.todosVoltam, vis = todos ? l : l.slice(0, 6);
    return el("section", { class: "cd-bloco", id: "cd-voltam", "aria-label": "Voltam de restrição" },
      el("h4", { text: "Voltam de restrição" }),
      sub(`${plural(l.length, "entregador termina", "entregadores terminam")} a restrição ${S.x.dia === S.d.hoje ? "hoje" : "neste dia"}.`),
      el("ul", { class: "cd-lista cd-duas" }, vis.map((v) => {
        const ja = v.combinado || comb.has(String(v.id).toLowerCase()), msg = v.restricao && App.bloqueios?.gerarMensagem ? () => voltaMensagem(v) : null;
        const combina = pode() && !ja;
        return linhaEnt({ id: v.id, nome: v.nome, meta: `${v.ja_voltou ? "voltou" : "volta"} às ${horaMin(v.fim).replace(":", "h").replace(/h00$/, "h")}${v.entregas ? ` · ${plural(v.entregas, "entrega", "entregas")} em 30 dias, ${fmt(v.sla, 0)}% em até 30 min` : " · sem entregas em 30 dias"}`,
          pill: ja ? ["ok", "combinado"] : null, combinar: combina,
          acoes: [combina || !msg ? null : el("button", { class: "btn small", type: "button", onclick: msg }, "Gerar mensagem"),
            App.menuAcoes ? App.menuAcoes(v.nome || v.id, [combina && msg ? ["Gerar mensagem", msg] : null, ["Ver a ficha", () => App.abrirFicha(v.id)],
              ["Copiar ID", async () => { try { await navigator.clipboard.writeText(String(v.id)); toast("ID copiado."); } catch { toast("Não consegui copiar."); } }]]) : null].filter(Boolean) });
      })),
      l.length > 6 ? el("button", { class: "btn small cd-mais", type: "button", onclick: () => { S.ui.todosVoltam = !todos; pintar(); } }, todos ? "Mostrar menos" : `Ver todos (${l.length})`) : null);
  }

  // ---------- 0.12.0 (F3): o dia passado mais parecido e como ele foi ----------
  function blocoParecido() {
    const p = dd().parecido;
    if (!p?.dia) return null;
    const igual = [`também foi ${DIAS[dow(p.dia)]}, com ${inteiro(p.pedidos)} pedidos (a média ${[0, 6].includes(dow(p.dia)) ? "dos" : "das"} ${diaPlural(p.dia)} é ${inteiro(p.esperado)})`,
      p.feriado ? `foi feriado (${p.feriado})` : null, p.mesma_chuva == null ? (p.chuva_dia >= 1 && p.chuva == null ? "sem dados de chuva daquele dia" : null) : p.mesma_chuva ? (p.chuva ? "também tinha previsão de chuva" : "também sem previsão de chuva") : p.chuva ? "tinha previsão de chuva" : "sem previsão de chuva"].filter(Boolean);
    return el("section", { class: "cd-bloco cd-parecido", id: "cd-parecido", "aria-label": "Dia parecido" },
      el("div", { class: "cd-tit-citar" }, el("h4", { text: `Dia parecido: ${diaExt(p.dia)}` }),
        el("button", { class: "btn small", type: "button", onclick: () => S.ctx.verDia(p.dia) }, `Ver ${ddmm(p.dia)}`)),
      trio(["Em até 30 min", pct(p.sla)], p.pior ? [`Associar na pior hora (${hh(p.pior.hora)})`, min(p.pior.assoc)] : null, ["Cancelados", `${inteiro(p.cancelados)} (${pct(p.canc_pct)})`]),
      sub(cap(listaNomes(igual)) + "."));
  }

  // ---------- 0.12.0 (F2): convocação pronta ----------
  function blocoConvocacao() {
    const fx = dd().convoca?.faixas || [];
    if (!fx.length || semana() || pl().passou) return null;
    const c = (S.ui.conv ||= { i: 0, ids: new Set() }), f = fx[Math.min(c.i, fx.length - 1)], comb = combinadosIds();
    const quem = (f.quem || []).filter((q) => !comb.has(String(q.id).toLowerCase())), n = quem.filter((q) => c.ids.has(q.id)).length;
    const convocar = () => App.mensagens.abrir("convocacao", { cidade: cidadeNome(), dia: naDia(S.x.dia), horas: `das ${faixa(f.de, f.ate)}` }, `Convocar ${naDia(S.x.dia)}, das ${faixa(f.de, f.ate)}`,
      quem.length ? { depois: { rotulo: "Marcar quem aceitou", fn: () => { setTimeout(() => { const a = $("#cd-convoca input[type=checkbox]"); a?.scrollIntoView({ block: "center" }); a?.focus({ preventScroll: true }); }, 60); return true; } } } : {});
    const combinar = async (btn) => {
      btn.disabled = true;
      try {
        const r = await rpc("combinar_em_lote", { p_cidade: S.d.cidade, p_dia: S.x.dia, p_ids: quem.filter((q) => c.ids.has(q.id)).map((q) => q.id), p_de: f.de, p_ate: f.ate });
        toast([r.feitos ? `${plural(r.feitos, "combinado salvo", "combinados salvos")}.` : null, r.ja ? `${plural(r.ja, "já estava combinado", "já estavam combinados")}.` : null,
          r.restritos?.length ? `Ainda com restrição nesse horário: ${listaNomes(r.restritos)}.` : null].filter(Boolean).join(" "));
        c.ids.clear(); await atualizarPlano(); pintar(); S.ctx.recarregar();
      } catch (e) { toast(msgErro(e)); btn.disabled = false; }
    };
    return el("div", { class: "cd-sec", id: "cd-convoca" },
      el("h3", { text: "Convocar para as horas sem gente" }),
      sub(`${cap(nasUltimas(dd().convoca.semanas, S.x.dia))}, o tempo até associar ou o tamanho das rotas passou do alvo nestas horas.`),
      el("div", { class: "cd-seg", role: "group", "aria-label": "Horas sem gente" }, fx.map((z, i) => el("button", { type: "button", "aria-pressed": String(z === f), onclick: () => { c.i = i; c.ids.clear(); pintar(); } },
        `${faixa(z.de, z.ate)} · ${z.falta === 1 ? "falta" : "faltam"} ${z.falta}`))),
      quem.length ? [el("b", { class: "cd-conv-t", text: "Quem costuma rodar nessas horas (últimas 4 semanas)" }),
        el("ul", { class: "cd-lista cd-duas" }, quem.filter((q, i) => c.todos || i < 8 || c.ids.has(q.id)).map((q) => el("li", { class: "cd-item cd-conv-i" }, el("label", {},
          el("input", { type: "checkbox", checked: c.ids.has(q.id), onchange: (e) => { e.target.checked ? c.ids.add(q.id) : c.ids.delete(q.id); const id = q.id; pintar(); $(`#cd-convoca input[data-id="${CSS.escape(String(id))}"]`)?.focus({ preventScroll: true }); }, "data-id": q.id }),
          el("span", { class: "cd-lin-t" }, el("b", { text: q.nome || q.id }),
            sub(`${plural(q.dias, "dia", "dias")} · ${fmt(q.sla, 0)}% em até 30 min${q.volta ? ` · volta de restrição em ${ddmm(diaDe(q.volta))}` : ""}`)))))),
        quem.length > 8 && !c.todos ? el("button", { class: "btn small", type: "button", onclick: () => { c.todos = true; pintar(); $("#cd-convoca li:nth-child(9) input")?.focus({ preventScroll: true }); } }, `Ver todos (${quem.length})`) : null]
        : sub("Ninguém livre costuma rodar nessas horas: mande a convocação no grupo dos entregadores."),
      el("div", { class: "acs" }, el("button", { class: "btn small" + (n ? "" : " primary"), type: "button", onclick: convocar }, "Convocar"),
        quem.length ? el("button", { class: "btn small" + (n ? " primary" : ""), type: "button", disabled: !n, onclick: (e) => combinar(e.currentTarget) }, n ? `Combinar os marcados (${n})` : "Combinar os marcados") : null,
        sub(n ? `Entram nos combinados das ${faixa(f.de, f.ate)}.` : "Copie a mensagem, mande no grupo e marque quem aceitou.")));
  }

  // ---------- missão ----------
  function acharMissao() {
    const L = (dd().tar || []).filter((a) => a.status !== "concluida");
    const titulo = `Confirmar os combinados de ${diaCurto(S.x.dia)}`;
    return L.find((a) => ehMissao(a) && a.status === "aberta") || L.find((a) => a.tipo === "livre" && a.cidade === S.d.cidade && (a.titulo || "").startsWith(titulo)) || null;
  }
  function blocoMissao() {
    const f = formInit(), p = plano(), fe = (p?.combinados || []).length, falta = Math.max(0, f.convocar - fe);
    const feita = S.ui.missao || (acharMissao() ? { id: acharMissao().id, titulo: acharMissao().titulo, motivo: acharMissao().descricao || "" } : null);
    const dia = diaExt(S.x.dia), cid = cidadeNome();
    let equipe;
    if (feita) {
      const mo = (feita.motivo || "").split("\n")[0].replace(/^Motivo:\s*/, "").replace(/\.+$/, ""), cz = pode() ? cruzaMissao() : null, ma = missaoAberta();
      equipe = el("div", { class: "cd-feito" }, el("div", { class: "cd-aviso ok" }, el("b", { text: `Missão sugerida: ${feita.titulo}` }),
          mo ? el("div", { class: "q", text: `Motivo: ${mo}. Já aparece para a equipe em Tarefas para hoje.` }) : null,
          ma ? el("div", { class: "q", text: `${Number(ma.progresso || 0)} de ${ma.meta} já aprovados.` }) : null),
        cz ? botaoAumentar(cz) : null,
        el("button", { class: "btn small", type: "button", onclick: () => escrever(async () => { await rpc("excluir_atividade", { p_id: feita.id }); S.ui.missao = null; }, "Missão desfeita.") }, "Desfazer"));
    } else if (falta > 0 || (f.convocar > 0 && fe > 0)) {
      const aprovar = falta > 0;
      const titulo = aprovar ? `Aprovar ${falta} ${falta === 1 ? "entregador" : "entregadores"} · ${cid}` : `Confirmar os combinados de ${diaCurto(S.x.dia)} · ${cid}`;
      const motivo = aprovar ? `faltam ${falta} dos ${f.convocar} entregadores sugeridos para ${dia} (${fe} já combinados)` : `todos os ${f.convocar} entregadores sugeridos já estão combinados`;
      equipe = el("div", { class: "cd-feito" },
        el("button", { class: "btn cd-missao-b", type: "button", onclick: (e) => {
          e.currentTarget.disabled = true;
          escrever(async () => {
            const r = aprovar
              ? await rpc("criar_tarefa", { p_tipo: "ativar_entregadores", p_campos: { cidade: S.d.cidade, quantidade: falta, motivo }, p_descricao: `Motivo: ${motivo}.` })
              : await rpc("criar_tarefa", { p_tipo: "livre", p_titulo: titulo, p_descricao: `Motivo: ${motivo}.`, p_campos: { cidade: S.d.cidade }, p_para: [] });
            S.ui.missao = { id: r.id, titulo: r.titulo || titulo, motivo };
          }, "Missão sugerida para a equipe.");
        } }, el("b", { text: aprovar ? `Sugerir missão: aprovar ${falta} ${falta === 1 ? "entregador" : "entregadores"} em ${cid}` : `Sugerir missão: confirmar os ${fe} combinados no dia` }), sub(`Motivo: ${motivo}`)),
        sub("A missão vai para a equipe toda, sem prazo, e aparece em Tarefas para hoje e na Minha fila."));
    } else equipe = sub("Defina quantos entregadores serão convocados para sugerir uma missão.");
    // buscar entregadores (só com horário escolhido no mapa e responsável na cidade)
    let busca = null;
    const sel = selFaixa(), resp = pl().responsavel;
    if (S.ui.buscaT) {
      const b = S.ui.buscaT;
      busca = el("div", { class: "cd-feito" }, el("div", { class: "cd-aviso ok" }, el("b", { text: `Tarefa pedida a ${b.nome}: Buscar novos entregadores · ${cid} · ${faixa(b.de, b.ate)}` }), el("div", { class: "q", text: `Motivo: ${b.motivo}. Aparece na Minha fila de ${b.nome}, em "Esperando seu aceite", com o relógio de 24 horas.` })),
        el("button", { class: "btn small", type: "button", onclick: () => escrever(async () => { await rpc("excluir_atividade", { p_id: b.id }); S.ui.buscaT = null; }, "Tarefa desfeita.") }, "Desfazer"));
    } else if (sel && resp) {
      const hs = (det().horas_ref || []), tot = hs.reduce((s, h) => s + (h.pedidos * (h.atraso_pct || 0)) / 100, 0);
      const noInt = hs.filter((h) => h.hora >= sel[0] && h.hora < sel[1]).reduce((s, h) => s + (h.pedidos * (h.atraso_pct || 0)) / 100, 0);
      const pc = tot ? Math.round((100 * noInt) / tot) : 0, motivo = `é o horário com mais atrasos nas ${diaPlural(S.x.dia)} (${pc}% dos atrasos do dia)`;
      busca = el("div", { class: "cd-feito" },
        el("button", { class: "btn cd-missao-b", type: "button", onclick: () => escrever(async () => {
          const r = await rpc("criar_tarefa", { p_tipo: "procurar_entregador", p_campos: { cidade: S.d.cidade, horarios: faixa(sel[0], sel[1]), detalhe: `Motivo: ${motivo}.` }, p_descricao: `Motivo: ${motivo}.`, p_responsavel: true });
          S.ui.buscaT = { id: r.id, nome: resp, de: sel[0], ate: sel[1], motivo };
        }, "Tarefa pedida.") }, el("b", { text: `Sugerir tarefa: buscar entregadores para as ${faixa(sel[0], sel[1])}` }), sub(`Motivo: ${motivo}`)),
        sub(`Vai para ${resp}, responsável por ${cid}, como tarefa pessoal de Buscar novos entregadores: tem 24 horas para aceitar; sem aceite, a tarefa vai para a equipe.`));
    } else if (sel && !resp) {
      busca = el("div", { class: "cd-aviso" }, `${cid} ainda não tem responsável. `,
        el("button", { class: "btn small", type: "button", onclick: () => (App.pedirCidades ? App.pedirCidades() : toast("Peça a cidade pela tela Avisos.")) }, "Pedir para ser responsável"));
    }
    const gestao = el("div", { class: "cd-gestao" }, el("h4", { text: "Para a gestão" }),
      f.missaoCidade
        ? [el("div", { class: "cd-aviso ok" }, el("b", {}, App.ic("bandeira"), ` ${cap(diaExt(S.x.dia))} marcada para missão de cidade`),
            el("div", { class: "q", text: "Aparece no calendário com a bandeira e no detalhe do dia, para a gestão. Vale ao salvar o planejamento." })),
          el("button", { class: "btn small", type: "button", onclick: () => { f.missaoCidade = false; pintar(); } }, "Desfazer")]
        : [el("button", { class: "btn cd-missao-b", type: "button", onclick: () => { f.missaoCidade = true; pintar(); } }, el("b", { text: "Sugerir missão de cidade para a gestão" }),
            sub(`Motivo: ${S.x.nivel >= 2 ? "dia de risco alto" : "dia de atenção"}${det().previsao?.pedidos_de != null ? `, previsão de ${Math.round(det().previsao.pedidos_ate)} pedidos` : ""}${sugestaoN().n > 0 ? ` e falta de entregadores das ${faixa(...faixaAvisos())}` : ""}. Bom dia para acionar as missões do aplicativo do entregador.`)),
          sub("Não cria tarefa: só marca o dia no calendário, para a gestão ver que é um bom dia para uma ação de valor na cidade.")]);
    return el("div", { class: "cd-sec" }, el("h3", { text: "Missão para o dia" }), el("h4", { text: "Para a equipe" }), equipe, busca, gestao);
  }

  // ---------- avisos (0.7.0: faixas de 1 hora, várias no dia, convocação lembrada 1 hora antes) ----------
  const NIVEL_ATRASO = (v) => (v >= 14 ? 4 : v >= 10 ? 3 : v >= 8 ? 2 : v >= 5 ? 1 : 0);
  const REPETIR = [[0, "Só esta semana"], [2, "Nas próximas 2 semanas"], [4, "Nas próximas 4 semanas"], [8, "Nas próximas 8 semanas"], [-1, "Até eu tirar"]];
  const tem = (fs, h, tipo) => (fs || []).some((f) => f.hora === h && f.tipo === tipo);
  // horas seguidas do mesmo tipo viram um aviso só (como o banco manda)
  function grupos(fs, tipo) {
    const L = (fs || []).filter((f) => f.tipo === tipo).sort((a, b) => a.hora - b.hora), G = [];
    for (const f of L) {
      const g = G[G.length - 1];
      if (g && g.ate === f.hora) { g.ate = f.hora + 1; g.itens.push(f); } else G.push({ tipo, de: f.hora, ate: f.hora + 1, itens: [f] });
    }
    for (const g of G) { g.repetido = g.itens.some((f) => f.repetido); g.reps = [...new Set(g.itens.map((f) => f.repeticao_id).filter(Boolean))]; }
    return G;
  }
  // faixas de 1 hora com mais atraso: os horários graves; senão as 3 horas com mais atraso
  function pioresFaixas(hs, graves) {
    const ok = (hs || []).filter((h) => h.pedidos >= 5 && h.atraso_pct != null);
    let horas = (graves || []).filter((h) => ok.some((z) => z.hora === h));
    if (!horas.length) horas = ok.slice().sort((a, b) => b.atraso_pct - a.atraso_pct).slice(0, 3).map((h) => h.hora);
    horas.sort((a, b) => a - b);
    const F = [];
    for (const h of horas) { const f = F[F.length - 1]; if (f && f[1] === h) f[1] = h + 1; else F.push([h, h + 1]); }
    const pc = (f) => { const z = ok.filter((h) => h.hora >= f[0] && h.hora < f[1]); const p = z.reduce((s, h) => s + h.pedidos, 0); return p ? z.reduce((s, h) => s + h.pedidos * h.atraso_pct, 0) / p : 0; };
    return F.map((f) => ({ de: f[0], ate: f[1], pct: pc(f) })).sort((a, b) => b.pct - a.pct).slice(0, 3);
  }
  async function marcar(itens, ligar, repetir) {
    await escrever(() => rpc("marcar_faixas", { p_cidade: S.d.cidade, p_itens: itens, p_marcar: ligar, p_repetir: ligar ? repetir || 0 : 0 }),
      ligar ? (repetir ? "Aviso marcado e repetido nas próximas semanas." : "Aviso marcado.") : "Aviso tirado.");
    S.ctx.recarregar?.();
  }
  async function pararRepeticao(ids) {
    await escrever(async () => { for (const id of ids) await rpc("parar_repeticao", { p_id: id }); }, "Repetição parada.");
    S.ctx.recarregar?.();
  }
  // a caixa que abre ao clicar num horário: os dois botões no estilo do "Sugerir missão de cidade"
  function caixaEscolha({ dia, de, ate, pct: p, fs, editar, fechar, extra }) {
    const cid = cidadeNome(), horas = Array.from({ length: ate - de }, (_, k) => de + k);
    const onC = horas.every((h) => tem(fs, h, "convocacao")), onA = horas.every((h) => tem(fs, h, "atencao"));
    const op = (on, ic, titulo, frase, tipo) => el("button", { type: "button", class: "btn cd-missao-b cd-op" + (on ? " on" : ""), "aria-pressed": String(on), disabled: !editar,
      onclick: () => marcar(horas.map((h) => ({ dia, hora: h, tipo })), !on, S.ui.rep) },
      el("span", { class: "cd-op-ic" }, App.ic(ic)), el("span", { class: "cd-op-t" }, el("b", { text: on ? `${titulo}: marcado` : titulo }), sub(frase)));
    const rep = editar ? el("label", { class: "cd-rep" }, "Repetir", el("select", { onchange: (e) => { S.ui.rep = Number(e.target.value); } },
      REPETIR.map(([v, t]) => el("option", { value: v, text: t, selected: S.ui.rep === v })))) : null;
    return el("div", { class: "cd-esc", role: "group", "aria-label": `Avisos para ${faixa(de, ate)}` },
      el("div", { class: "cd-esc-cab" }, el("b", { text: `${semana() ? diaCurto(dia) + ", " : ""}${faixa(de, ate)}` }),
        p != null ? el("span", { class: "pill warn", text: `${fmt(p, 0)}% de atrasos` }) : null,
        el("button", { class: "btn link cd-esc-x", type: "button", onclick: fechar }, "Fechar")),
      el("div", { class: "cd-esc-ops" },
        op(onC, "aviso", "Gerar aviso de convocação", `Às ${hh(Math.max(0, de - 1))}, a equipe é lembrada de mandar a mensagem no grupo dos entregadores.`, "convocacao"),
        op(onA, "olho", "Pedir atenção na cidade", `Das ${hh(de)} às ${hh(ate)}, a equipe acompanha ${cid} de perto.`, "atencao")),
      rep, extra || null,
      !editar ? sub(dia < S.d.hoje ? "Esse dia já passou: só para ler." : "Só monitorador e moderador marcam avisos.") : null);
  }
  function linhaAviso(g, dia, editar) {
    const cid = cidadeNome();
    const txt = g.tipo === "convocacao"
      ? [`Aviso geral às ${hh(Math.max(0, g.de - 1))}`, `${cid}: mandar a mensagem de convocação no grupo dos entregadores para ${diaExt(dia)}, das ${hh(g.de)} às ${hh(g.ate)}.`]
      : [`Aviso geral no dia`, `Atenção em ${cid} ${naDia(dia)}, das ${hh(g.de)} às ${hh(g.ate)}: a equipe acompanha a cidade de perto.`];
    return el("div", { class: "cd-aviso cd-aviso-l" },
      el("div", { class: "q" }, App.ic(g.tipo === "convocacao" ? "aviso" : "olho"), ` ${txt[0]}`, g.repetido ? el("span", { class: "tag", title: "Repete toda semana neste horário" }, App.ic("recorrente"), " repetido") : null),
      el("span", { text: txt[1] }),
      editar ? el("div", { class: "acs" },
        el("button", { class: "btn small", type: "button", onclick: () => marcar(g.itens.map((f) => ({ dia, hora: f.hora, tipo: g.tipo })), false) }, g.repetido ? "Tirar só desta semana" : "Tirar"),
        g.reps.length ? el("button", { class: "btn small", type: "button", onclick: () => pararRepeticao(g.reps) }, "Parar de repetir") : null) : null);
  }
  function blocoAvisos() {
    const dt = det(), hs = dt.horas_ref || [], alvo = dt.regras?.rota_alvo ?? S.d.regras?.rota_alvo ?? 1.25, dia = S.x.dia;
    const fs = plano()?.faixas || [], editar = pode(), graves = new Set(dt.graves || []);
    const porHora = new Map(hs.map((h) => [h.hora, h]));
    const horas = Array.from({ length: 14 }, (_, k) => 10 + k);
    const esc = S.ui.esc;
    const abrir = (de, ate) => { S.ui.esc = { de, ate }; S.ui.sel = new Set(Array.from({ length: ate - de }, (_, k) => de + k)); pintar(); };
    const fechar = () => { S.ui.esc = null; S.ui.sel.clear(); pintar(); };
    const mapa = el("div", { class: "cd-mapa", role: "group", "aria-label": "Atrasos por hora" }, horas.map((h) => {
      const z = porHora.get(h), on = !!esc && h >= esc.de && h < esc.ate;
      const ics = [tem(fs, h, "convocacao") ? "aviso" : null, tem(fs, h, "atencao") ? "olho" : null].filter(Boolean);
      if (!z) return el("span", { class: "cd-hora vazio" }, el("span", { text: hh(h) }), el("b", { text: "—" }));
      const alta = z.rota != null && z.rota > alvo, grave = graves.has(h), pouco = (z.pedidos || 0) < 5;
      return el("button", { type: "button", class: `cd-hora k${NIVEL_ATRASO(z.atraso_pct || 0)}${grave ? " grave" : ""}${pouco ? " pouco" : ""}`, "aria-pressed": String(on),
        "aria-label": `${hh(h)}, ${fmt(z.atraso_pct || 0, 0)}% de atrasos${grave ? ", horário grave" : ""}${z.rota != null ? `, rotas de ${fmt(z.rota, 2)} pedidos` : ""}${ics.length ? ", com aviso marcado" : ""}`,
        title: z.rota != null ? `Rotas de ${fmt(z.rota, 2)} pedidos por saída${alta ? " (acima do normal)" : ""}` : null,
        onclick: () => (on && esc.ate - esc.de === 1 ? fechar() : abrir(h, h + 1)) },
        el("span", { text: hh(h) }), el("b", { text: `${fmt(z.atraso_pct || 0, 0)}%` }),
        z.rota != null ? el("em", { class: alta ? "alta" : "", text: fmt(z.rota, 1) }) : null,
        ics.length ? el("span", { class: "cd-hora-ics", "aria-hidden": "true" }, ics.map((k) => App.ic(k))) : null);
    }));
    const pf = pioresFaixas(hs, dt.graves);
    const sugest = pf.length ? el("div", { class: "cd-piores" }, el("span", { class: "meta", text: pf.length === 1 ? "Pior horário:" : "Piores horários:" }),
      pf.map((f) => el("button", { type: "button", class: "btn small", "aria-pressed": String(!!esc && esc.de === f.de && esc.ate === f.ate), onclick: () => abrir(f.de, f.ate) },
        `${faixa(f.de, f.ate)} · ${fmt(f.pct, 0)}%`))) : null;
    const pcF = (de, ate) => { const z = hs.filter((h) => h.hora >= de && h.hora < ate && h.pedidos); const p = z.reduce((s, h) => s + h.pedidos, 0); return p ? z.reduce((s, h) => s + h.pedidos * (h.atraso_pct || 0), 0) / p : null; };
    const caixa = esc ? caixaEscolha({ dia, de: esc.de, ate: esc.ate, pct: pcF(esc.de, esc.ate), fs, editar, fechar,
      extra: editar ? el("button", { class: "btn small", type: "button", onclick: () => { S.ui.hComb = [esc.de, esc.ate]; pintar(); toast("Horário usado no combinar com entregadores."); } }, "Usar no combinar com entregadores") : null }) : null;
    const G = [...grupos(fs, "convocacao"), ...grupos(fs, "atencao")].sort((a, b) => a.de - b.de);
    const sai = el("details", { class: "cd-sai", open: S.ui.mostrarSai, ontoggle: (e) => { S.ui.mostrarSai = e.currentTarget.open; } },
      el("summary", {}, "Avisos que vão sair ", el("span", { class: "tag", text: String(G.length) })),
      el("div", { class: "cd-sai-corpo" }, G.length ? G.map((g) => linhaAviso(g, dia, editar)) : sub("Clique num horário do mapa (ou num dos piores horários) e escolha o aviso.")));
    return el("div", { class: "cd-sec", id: "cd-avisos" }, el("h3", { text: "Avisos para a equipe" }),
      sub(`Atrasos por hora ${nasUltimas(dt.semanas, dia)}. Clique num horário para gerar o aviso de convocação ou pedir atenção na cidade; dá para marcar vários no mesmo dia.`),
      hs.length ? mapa : sub("Sem histórico por hora para este dia."),
      el("div", { class: "cd-leg" }, [["k0", "até 5%"], ["k1", "5 a 8%"], ["k2", "8 a 10%"], ["k3", "10 a 14%"], ["k4", "14% ou mais"]].map(([k, t]) => el("span", {}, el("i", { class: k }), t)),
        el("span", {}, el("i", { class: "k2 grave" }), "horário grave"), el("span", {}, el("em", { class: "alta", text: "1,3" }), `rota acima de ${fmt(alvo, 2)}`)),
      sugest, caixa, sai);
  }

  function blocoObs() {
    const f = formInit();
    return el("div", { class: "cd-sec" },
      el("label", { class: "cd-obs" }, "Observações", el("textarea", { rows: 2, maxlength: 600, oninput: (e) => { f.obs = e.target.value; } }, f.obs)),
      el("div", { class: "acs" },
        el("button", { class: "btn primary", type: "button", disabled: S.ui.salvando, onclick: salvar }, "Salvar planejamento"),
        sub(plano() ? `Salvo por ${plano().por_nome || "alguém"} às ${horaMin(plano().em)}. Combinados, avisos e citações já salvam sozinhos.` : "Combinados, avisos e citações já salvam sozinhos; o resto vai ao salvar.")));
  }
  async function salvar() {
    const f = formInit();
    S.ui.salvando = true; pintar();
    try {
      await rpc("salvar_planejamento_dia", { p_cidade: S.d.cidade, p_dia: S.x.dia, p_atencao_de: null, p_atencao_ate: null, p_convocar: f.convocar, p_convocacao: false,
        p_convocacao_hora: null, p_convocacao_qtd: null, p_aviso_atencao: false, p_missao_cidade: !!f.missaoCidade, p_observacao: f.obs.trim() || null });
      toast("Planejamento salvo.");
      S.ui.f = null; S.ui.sel.clear(); S.ui.hComb = null;
      await atualizarPlano(); S.ui.salvando = false; S.irPlano = false; pintar();
      S.ctx.recarregar();
      setTimeout(() => $("#cd-resumo")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    } catch (e) { toast(msgErro(e)); S.ui.salvando = false; pintar(); }
  }
  function painelPlano() {
    return el("section", { class: "cd-plano", id: "cd-plano", tabindex: "-1", "aria-label": "Planejamento do dia" },
      el("div", { class: "cd-plano-cab" }, el("h3", { text: `Planejamento do dia · ${diaCurto(S.x.dia)}` })),
      el("div", { class: "cd-plano-corpo" }, blocoCombinar(), blocoConvocacao(), blocoMissao(), blocoAvisos(), blocoObs()));
  }

  // ---------- resumo ----------
  const COBRE = { atencao: ["cobre a atenção", ""], parte: ["cobre parte", "parte"], fora: ["fora da atenção", "fora"] };
  function olhos() {
    const o = (det().olho || []), R = det().regras || {};
    const L = o.map((z) => z.tipo === "associar"
      ? ["Tempo até associar", min(z.valor), `${fmt(R.olho_assoc_min ?? 2, 0)} min ou mais · +${fmt(z.acima)} min sobre o normal`]
      : [`Rotas grandes das ${faixa(z.de, z.ate)}`, `${fmt(z.valor, 0)}%`, `dos pedidos saem com entregadores levando 3 ou mais; nessas rotas ${fmt(z.atraso_rota, 0)}% atrasam (sozinho: ${fmt(z.atraso_sozinho, 0)}%)`]);
    if (S.x.feriado) L.push(["Feriado", S.x.feriado, "dia de feriado: o normal pode não valer"]);
    return L;
  }
  function resumo() {
    const p = plano(); if (!p) return null;
    const f = null; void f;
    const cs = p.combinados || [], tv = cs.filter((c) => c.com_valor).length, cid = cidadeNome();
    const GA = grupos(p.faixas, "atencao"), GC = grupos(p.faixas, "convocacao");
    const at = GA.length ? GA.map((g) => faixa(g.de, g.ate)).join(", ") : null;
    const mis = acharMissao();
    const lis = olhos();
    const nAvisos = GA.length + GC.length;
    const avisoTxt = [...GC.map((g) => `Aviso geral às ${hh(Math.max(0, g.de - 1))}: mensagem de convocação no grupo dos entregadores para as ${faixa(g.de, g.ate)}.`),
      ...GA.map((g) => `Aviso geral no dia: atenção em ${cid} das ${faixa(g.de, g.ate)}.`)];
    const dias = Math.max(1, Math.round((new Date(S.x.dia + "T12:00:00") - new Date(S.d.hoje + "T12:00:00")) / 864e5));
    const restam = mis && mis.meta ? Math.max(0, mis.meta - (mis.progresso || 0)) : 0;
    const vesp = new Date(new Date(S.x.dia + "T12:00:00").getTime() - 864e5).toISOString().slice(0, 10);
    const num = (rot, v, subt) => el("div", {}, el("span", { class: "r" }, rot), el("b", { text: v }), subt ? el("em", { class: "meta", text: subt }) : null);
    const cit = p.citados || [];
    const aberta = cit[S.ui.trab];
    const copiar = () => {
      const t = [`Planejamento de ${diaCurto(S.x.dia)} · ${cid}`, at ? `Atenção na cidade: ${at}` : null, `Combinados: ${cs.length ? cs.map((c) => `${c.nome || c.id_app} (${faixa(c.de, c.ate)})`).join(", ") : "ninguém"}`,
        mis ? `Missão da equipe: ${mis.titulo}` : null, ...avisoTxt, p.observacao ? `Observação: ${p.observacao}` : null].filter(Boolean).join("\n");
      try { navigator.clipboard.writeText(t); toast("Resumo copiado."); } catch { toast("Não consegui copiar."); }
    };
    const planeja = pode();
    const repete = planeja && !pl().passou;   // 0.8.3: repetir combinados e quadros citados em outros dias
    return el("section", { class: "panel cd-resumo", id: "cd-resumo", tabindex: "-1", "aria-label": "Resumo do planejamento" },
      el("div", { class: "cd-cab" }, el("h3", { text: `${planeja || !pl().passou ? "Resumo do planejamento" : "Planejamento"} · ${diaCurto(S.x.dia).replace(/^./, (c) => c.toUpperCase())}` }),
        el("span", { class: `pill ${S.x.nivel >= 3 ? "bad" : S.x.nivel >= 1 ? "warn" : "ok"}`, text: `${nivelTxt(S.x.nivel)} · ${plural(S.x.pontos, "ponto", "pontos")}` }),
        el("span", { class: "meta cd-salvo", text: `salvo por ${p.por_nome || "alguém"} às ${horaMin(p.em)}` })),
      pl().passou ? el("p", { class: "meta", text: `Planejamento de ${ddmm(S.x.dia)} (o dia já passou: só para ler).` }) : null,
      el("div", { class: "cd-rs-nums" },
        num("Combinados", String(cs.length), tv ? `${tv} com valor` : null),
        num("Atenção na cidade", at || "—", GC.length ? `convocação às ${GC.map((g) => hh(Math.max(0, g.de - 1))).join(" e ")}, no grupo` : "sem convocação"),
        num("Missão da equipe", mis ? mis.titulo.split(" · ")[0] : "nenhuma", mis && restam && vesp >= S.d.hoje ? `${Math.ceil(restam / dias)} por dia até ${diaCurto(vesp)}` : null),
        num("Avisos que vão sair", String(nAvisos))),
      pl().passou ? null : el("div", { class: "cd-olho" }, el("span", { class: "cd-olho-rot" }, App.ic("alerta"), " Fique de olho em"),
        lis.length ? el("ul", { class: "cd-olho-l" }, lis.map(([n, v, q]) => el("li", {}, el("span", {}, n, el("small", { text: q })), el("b", { text: v }))))
          : el("span", { class: "cd-olho-ok" }, el("b", { text: "Nada fora do normal" }), " · tempo até associar e tamanho das rotas dentro do normal")),
      el("div", { class: "cd-conv" }, el("b", { text: "Entregadores combinados" }),
        cs.length ? el("ul", { class: "cd-conv-l" }, cs.map((c) => el("li", {},
          el("span", {}, el("b", { text: c.nome || c.id_app }), c.com_valor ? el("span", { class: "cd-moeda", title: "Combinado com valor" }, App.ic("moeda", { rotulo: "combinado com valor" })) : null),
          el("span", { class: "meta", text: faixa(c.de, c.ate) }),
          el("span", { class: "cd-cobre " + (COBRE[c.cobre]?.[1] || ""), text: p.atencao_de != null ? COBRE[c.cobre]?.[0] || "" : "" }),
          repete ? el("span", { class: "acs cd-rep" },
            el("button", { class: "btn small", type: "button", onclick: (e) => repetirCombinado(c, [somaDias(S.x.dia, 1)], e.currentTarget) }, "Repetir amanhã"),
            restoSemana().length > 1 ? el("button", { class: "btn small", type: "button", onclick: (e) => repetirCombinado(c, restoSemana(), e.currentTarget) }, "Repetir na semana") : null) : null))) : el("ul", { class: "cd-vazio-l" }, el("li", { text: "Nenhum entregador combinado ainda." }))),
      el("div", { class: "cd-trab" }, el("div", { class: "cd-trab-cab" }, el("span", { class: "cd-trab-rot", text: "Trabalhado para esse dia" }),
        repete && cit.length ? el("button", { class: "btn small", type: "button", onclick: (e) => repetirCitados(cit, e.currentTarget) }, "Repetir amanhã") : null),
        cit.length ? [el("div", { class: "cd-chips" }, cit.map((c, i) => el("button", { type: "button", class: "cd-chip", "aria-expanded": String(i === S.ui.trab), onclick: () => { S.ui.trab = S.ui.trab === i ? -1 : i; pintar(); } },
          App.ic("citar"), QUADROS[c.quadro] || c.quadro))),
          aberta ? el("div", { class: "cd-cita" }, el("p", { text: comAbertura(aberta.quadro, aberta.frase) }),
            el("dl", {}, (aberta.numeros || []).map(([r, v]) => el("div", {}, el("dt", { text: r }), el("dd", { text: v }))))) : sub("Clique num quadro para ver o que está sendo trabalhado.")]
          : el("ul", { class: "cd-vazio-l" }, el("li", { text: "Nenhum quadro citado ainda. Use “Citar no planejamento” nos quadros acima para registrar no que você está trabalhando." }))),
      p.observacao ? el("div", { class: "cd-obs-r" }, el("span", { class: "meta", text: "Observação" }), el("span", { text: p.observacao })) : null,
      el("div", { class: "acs" },
        planeja ? el("button", { class: "btn small", type: "button", onclick: () => { S.irPlano = true; rolarPlano(); } }, "Editar o planejamento") : null,
        el("button", { class: "btn small", type: "button", onclick: copiar }, "Copiar resumo"),
        planeja && !pl().passou && !S.ui.apagar ? el("button", { class: "btn small danger", type: "button", onclick: () => { S.ui.apagar = true; pintar(); } }, "Apagar o planejamento") : null),
      planeja && !pl().passou && S.ui.apagar ? el("div", { class: "cd-esc cd-apagar", role: "group", "aria-label": "Apagar o planejamento" },
        el("b", { text: `Apagar o planejamento de ${diaCurto(S.x.dia)}?` }),
        sub("Saem os avisos deste dia (os que se repetem ficam só pulados neste dia), os entregadores combinados, os quadros citados e a observação. A missão da equipe continua."),
        el("div", { class: "acs" },
          el("button", { class: "btn small danger", type: "button", onclick: (e) => { e.currentTarget.disabled = true; S.ui.apagar = false;
            escrever(() => rpc("apagar_planejamento_dia", { p_cidade: S.d.cidade, p_dia: S.x.dia }), "Planejamento apagado.").then(() => S.ctx.recarregar?.()); } }, "Apagar"),
          el("button", { class: "btn small", type: "button", onclick: () => { S.ui.apagar = false; pintar(); } }, "Cancelar"))) : null,
      null);
  }


  // =====================================================================================================
  // 0.9.0: "Como foi o planejamento". Nos dias que já passaram e tiveram combinados: se cada entregador
  // rodou e em que horas (entregas por hora do chamado, do Tableau). No dia, uma régua de horas; na semana,
  // as horas combinadas de cada dia. Só aparece quando há combinado.
  // =====================================================================================================
  const FOI = { ok: ["Rodou no horário", "etq-verde"], parte: ["Rodou parte", "etq-ambar"], fora: ["Rodou fora do horário", "etq-ambar"],
    nao: ["Não rodou", "etq-vermelha"], aguardando: ["Aguardando os dados", "cd-foi-esp"] };
  const rodou = (c) => ["ok", "parte", "fora"].includes(c.situacao);
  function contaFoi(dias) {
    const cs = dias.flatMap((d) => (d.dados ? d.combinados : []));
    const tot = cs.reduce((a, c) => a + Number(c.total_horas || 0), 0), cob = cs.reduce((a, c) => a + Number(c.cobertas || 0), 0);
    return { cs, rodaram: cs.filter(rodou).length, pctHoras: tot ? Math.round((100 * cob) / tot) : null, dentro: cs.reduce((a, c) => a + Number(c.dentro || 0), 0),
      fora: cs.reduce((a, c) => a + Number(c.fora || 0), 0) };
  }
  function textoFoi(c) {
    if (c.situacao === "aguardando") return "os pedidos deste dia ainda não chegaram do Tableau";
    if (c.situacao === "nao") return "nenhuma entrega no dia";
    const hs = Object.keys(c.horas || {}).map(Number).sort((a, b) => a - b), fora = hs.filter((h) => h < c.de || h >= c.ate);
    if (c.situacao === "fora") return `${plural(c.fora, "entrega", "entregas")} fora do horário (${fora.map(hh).join(", ")})`;
    return [`${plural(c.dentro, "entrega", "entregas")} no horário`, c.situacao === "parte" ? `entrega em ${c.cobertas} de ${plural(c.total_horas, "hora", "horas")}` : null,
      c.fora ? `${c.fora} fora (${fora.map(hh).join(", ")})` : null].filter(Boolean).join(" · ");
  }
  function reguaFoi(c, de, ate) {
    return el("div", { class: "cd-foi-regua", style: `--n: ${ate - de}`, role: "img",
      "aria-label": `Horário combinado ${faixa(c.de, c.ate)}. ${textoFoi(c)}.` },
      Array.from({ length: ate - de }, (_, k) => {
        const h = de + k, n = Number(c.horas?.[h] || 0), dentro = h >= c.de && h < c.ate;
        return el("span", { class: `cd-foi-h${dentro ? " comb" : ""}${n >= 3 ? " e2" : n ? " e1" : ""}`, title: `${hh(h)}: ${plural(n, "entrega", "entregas")}` }, n ? String(n) : "");
      }));
  }
  function linhaFoi(c, dia) {
    const st = FOI[c.situacao] || FOI.aguardando;
    return el("li", { class: "cd-foi-l" },
      el("div", { class: "cd-foi-nome" }, el("b", { text: c.nome || c.id_app }), sub(`ID ${c.id_app} · combinado ${faixa(c.de, c.ate)}`)),
      dia ? null : el("div", { class: "cd-foi-hs" }, Array.from({ length: c.ate - c.de }, (_, k) => {
        const h = c.de + k, n = Number(c.horas?.[h] || 0);
        return el("span", { class: `cd-foi-h comb${n ? " e1" : ""}`, title: `${hh(h)}: ${plural(n, "entrega", "entregas")}` }, hh(h));
      })),
      dia ? dia : null,
      el("div", { class: "cd-foi-st" }, el("span", { class: `etq ${st[1]}`, text: st[0] }), sub(textoFoi(c)),
        c.situacao === "nao" && c.valor != null ? el("span", { class: "cd-foi-pago", text: `Combinado com valor: ${brl(c.valor)}${c.forma ? " " + FORMAS[c.forma] : ""}` }) : null));
  }
  // 0.9.0: avisos do planejamento (convocação e atenção) em gráfico: cada hora com o dia e o mesmo dia da semana passada
  const dec = (v, c = 1) => (v == null ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c }));
  function mediaPond(hs, k, nk) {
    const l = hs.filter((h) => h[k] != null && Number(h[nk]) > 0);
    const n = l.reduce((a, h) => a + Number(h[nk]), 0);
    return n ? l.reduce((a, h) => a + Number(h[k]) * Number(h[nk]), 0) / n : null;
  }
  function vereditoAviso(a, alvo, d) {
    const hs = a.horas.filter((h) => h.hora >= a.de && h.hora < a.ate), diaPass = `${DIAS[dow(d.dia)]} passada`;
    if (!d.dados) return { cls: "esp", ic: "igual", tit: "Aguardando os dados", sub: "os pedidos deste dia ainda não chegaram do Tableau" };
    if (a.tipo === "convocacao") {
      const par = hs.filter((h) => h.ent != null && h.ent_antes != null);
      const hoje = hs.filter((h) => h.ent != null), mh = hoje.length ? hoje.reduce((x, h) => x + h.ent, 0) / hoje.length : null;
      if (!par.length) return { cls: "esp", ic: "igual", tit: mh == null ? "Sem entregas no horário" : `${dec(mh, 0)} entregadores`, sub: `por hora, em média; sem a ${diaPass} para comparar` };
      const ma = par.reduce((x, h) => x + h.ent_antes, 0) / par.length, mp = par.reduce((x, h) => x + h.ent, 0) / par.length, dif = Math.round(mp - ma);
      const sub = `por hora, ${faixa(a.de, a.ate)}, contra a ${diaPass} (${dec(ma, 0)} → ${dec(mp, 0)})`;
      return dif > 0 ? { cls: "ok", ic: "melhor", tit: `+${plural(dif, "entregador", "entregadores")}`, sub }
        : dif < 0 ? { cls: "mal", ic: "pior", tit: `${plural(-dif, "entregador", "entregadores")} a menos`, sub } : { cls: "igual", ic: "igual", tit: "Igual à semana passada", sub };
    }
    const h0 = mediaPond(hs, "assoc", "n"), h1 = mediaPond(hs, "assoc_antes", "n_antes");
    if (h0 == null) return { cls: "esp", ic: "igual", tit: "Sem pedidos no horário", sub: "" };
    const sub = `tempo até associar ${dec(h0)} min${h1 != null ? ` (${diaPass} ${dec(h1)})` : ""}; alvo ${dec(alvo)}`;
    if (h0 <= alvo) return { cls: "ok", ic: "melhor", tit: "Dentro do alvo", sub };
    if (h1 != null && h0 < h1) return { cls: "meio", ic: "melhor", tit: "Melhorou, ainda acima", sub };
    return { cls: "mal", ic: "pior", tit: h1 != null && h0 > h1 ? "Piorou" : "Acima do alvo", sub };
  }
  function graficoAviso(a, alvo) {
    const conv = a.tipo === "convocacao", k = conv ? "ent" : "assoc", ka = conv ? "ent_antes" : "assoc_antes";
    const vals = a.horas.flatMap((h) => [h[k], h[ka]]).filter((v) => v != null).map(Number);
    const mx = Math.max(...vals, conv ? 1 : alvo * 1.3) * 1.15;
    const alt = (v) => `height: ${Math.max(2, (100 * Number(v)) / mx)}%`;
    const cor = (v) => (conv ? "" : Number(v) <= alvo ? "" : Number(v) <= alvo * 1.2 ? " meio" : " mal");
    const txt = (v) => (conv ? String(v) : dec(v));
    return el("div", { class: "cd-av-graf", role: "img", "aria-label": a.horas.map((h) => `${hh(h.hora)}: ${h[k] == null ? "sem dados" : txt(h[k])}${h[ka] != null ? `, semana passada ${txt(h[ka])}` : ""}`).join("; ") },
      conv ? null : el("span", { class: "cd-av-alvo", style: `bottom: calc(22px + (100% - 22px) * ${alvo / mx})` }, el("i", { text: `alvo ${dec(alvo)} min` })),
      a.horas.map((h) => el("div", { class: `cd-av-col${h.aviso === false ? " fora" : " foco"}` },
        el("div", { class: "cd-av-par" },
          h[ka] != null ? el("span", { class: "cd-av-b ant", style: alt(h[ka]) }, el("span", { text: txt(h[ka]) })) : el("span", { class: "cd-av-b vazio" }),
          h[k] != null ? el("span", { class: "cd-av-b hoje" + cor(h[k]), style: alt(h[k]) }, el("span", { text: txt(h[k]) })) : el("span", { class: "cd-av-b vazio" })),
        el("span", { class: "cd-av-h", text: hh(h.hora) }))));
  }
  function avisoFoi(a, alvo, d) {
    const v = vereditoAviso(a, alvo, d), conv = a.tipo === "convocacao";
    return el("li", { class: "cd-av" },
      el("div", { class: "cd-foi-nome" }, el("b", { text: conv ? `Convocação ${hh(a.de)}` : `Atenção ${hh(a.de)}–${hh(a.ate)}` }),
        sub(conv ? `aviso saiu às ${hh(Math.max(0, a.de - 1))} · entregadores na rua por hora` : "tempo até associar por hora (min)")),
      d.dados ? graficoAviso(a, alvo) : el("div", {}),
      el("div", { class: "cd-av-res" }, el("span", { class: `cd-av-seta ${v.cls}` }, App.ic(v.ic)),
        el("div", {}, el("b", { text: v.tit }), v.sub ? sub(v.sub) : null)));
  }
  function comoFoi() {
    const dias = (dd().foi?.dias || []).filter((d) => d.combinados?.length || d.avisos?.length), alvo = Number(dd().foi?.assoc_alvo ?? 1.5);
    if (!dias.length) return null;
    const k = contaFoi(dias), naSemana = semana();
    const num = (rot, v) => el("div", {}, el("span", { class: "r" }, rot), el("b", { text: v }));
    const copiar = () => {
      const t = [`Como foi o planejamento · ${cidadeNome()} · ${naSemana ? `semana de ${ddmm(S.ini)} a ${ddmm(somaDias(S.ini, 6))}` : diaCurto(S.x.dia)}`,
        k.cs.length ? `${k.rodaram} de ${k.cs.length} combinados rodaram${k.pctHoras != null ? ` · ${k.pctHoras}% das horas combinadas com entrega` : ""} · ${plural(k.dentro, "entrega", "entregas")} no horário` : null,
        ...dias.flatMap((d) => [naSemana ? `\n${cap(diaCurto(d.dia))}` : null,
          ...d.combinados.map((c) => `- ${c.nome || c.id_app} (${faixa(c.de, c.ate)}): ${(FOI[c.situacao] || FOI.aguardando)[0].toLowerCase()}, ${textoFoi(c)}`),
          ...(d.avisos || []).map((a) => { const v = vereditoAviso(a, alvo, d); return `- ${a.tipo === "convocacao" ? `Convocação ${hh(a.de)}` : `Atenção ${hh(a.de)}–${hh(a.ate)}`}: ${v.tit}${v.sub ? `, ${v.sub}` : ""}`; })])].filter(Boolean).join("\n");
      try { navigator.clipboard.writeText(t); toast("Resumo copiado."); } catch { toast("Não consegui copiar."); }
    };
    // régua do dia: das 6h à meia-noite (ou antes, se houve entrega de madrugada)
    const hrs = dias.flatMap((d) => d.combinados.flatMap((c) => [c.de, ...Object.keys(c.horas || {}).map(Number)]));
    const rde = Math.min(6, ...hrs), rate = 24;
    return el("section", { class: "panel cd-foi", id: "cd-foi", "aria-label": "Como foi o planejamento" },
      el("div", { class: "cd-cab" }, el("h3", { text: "Como foi o planejamento" }),
        el("button", { class: "btn small cd-salvo", type: "button", onclick: copiar }, "Copiar resumo")),
      sub(`${naSemana ? "Dias que já passaram e tiveram planejamento." : "Combinados e avisos deste dia."} Rodou = teve entrega dentro do horário combinado (hora do chamado do pedido; os dados do Tableau chegam com 1 dia de atraso).`),
      k.cs.length ? el("div", { class: "cd-rs-nums" },
        num("Combinados que rodaram", `${k.rodaram} de ${k.cs.length}`),
        num("Horas combinadas com entrega", k.pctHoras != null ? `${k.pctHoras}%` : "—"),
        num("Entregas no horário combinado", inteiro(k.dentro)),
        naSemana ? num("Dias com combinados", String(dias.length)) : num("Entregas fora do horário", inteiro(k.fora))) : null,
      dias.map((d) => el("div", { class: "cd-foi-dia" },
        naSemana ? el("h4", { text: [cap(diaCurto(d.dia)), d.combinados.length ? plural(d.combinados.length, "combinado", "combinados") : null,
          d.combinados.length && d.dados ? `${d.combinados.filter(rodou).length} ${d.combinados.filter(rodou).length === 1 ? "rodou" : "rodaram"}` : null,
          d.avisos?.length ? plural(d.avisos.length, "aviso", "avisos") : null].filter(Boolean).join(" · ") }) : null,
        !naSemana && d.combinados.length ? el("div", { class: "cd-foi-l cd-foi-topo", "aria-hidden": "true" }, el("span"),
          el("div", { class: "cd-foi-regua", style: `--n: ${rate - rde}` }, Array.from({ length: rate - rde }, (_, j) => el("span", { class: "cd-foi-rot", text: (rde + j) % 2 ? "" : hh(rde + j) }))), el("span")) : null,
        d.combinados.length ? el("ul", { class: `cd-foi-lista${naSemana ? "" : " dia"}` }, d.combinados.map((c) => linhaFoi(c, naSemana ? null : reguaFoi(c, rde, rate)))) : null,
        d.avisos?.length ? el("div", { class: "cd-av-bloco" }, el("span", { class: "cd-av-rot", text: "Avisos do planejamento" }),
          sub(`Barra cheia = o dia; barra tracejada = a mesma hora na ${DIAS[dow(d.dia)]} passada.`),
          el("ul", { class: "cd-foi-lista" }, d.avisos.map((a) => avisoFoi(a, alvo, d)))) : null)),
      dias.some((d) => d.combinados.length) ? el("div", { class: "cd-foi-leg meta" },
        el("span", {}, el("span", { class: "cd-foi-h comb" }), " horário combinado"),
        el("span", {}, el("span", { class: "cd-foi-h" }), " fora do horário combinado"),
        sub("O número no quadrado é quantas entregas teve naquela hora.")) : null);
  }


  // =====================================================================================================
  // 0.10.1: entregadores dedicados. No dia que vem, quem está combinado e em que horário (sem precisar planejar);
  // nos que passaram, a régua de cada um: horas com entrega, horas livres (tracejado) e cancelados sem
  // entregador na cidade dentro do horário dele (contorno vermelho).
  // =====================================================================================================
  const turnosTxt = (ts) => (App.bloqueios?.turnosDed ? App.bloqueios.turnosDed(ts) : (ts || []).map((t) => `${t.de}h às ${t.ate}h`).join(" e "));
  const noTurno = (ts, h) => (ts || []).some((t) => h >= t.de && h < t.ate);
  function dedicadosDia() {
    const r = dd().ded;
    if (!r?.dedicados || semana()) return null;
    const ids = r.dias?.[0]?.ids || [], l = r.dedicados.filter((d) => ids.includes(d.id_app));
    if (!l.length) return null;
    return el("section", { class: "panel cd-ded", "aria-label": "Entregadores dedicados" },
      el("div", { class: "cd-cab" }, el("h3", { text: "Entregadores dedicados" })),
      sub("Combinado fixo toda semana: aparece sozinho, sem precisar planejar."),
      el("ul", { class: "wk-comb" }, l.map((d) => el("li", {}, el("b", { text: d.nome || d.id_app }),
        el("span", { class: "wk-comb-h", text: turnosTxt(d.turnos) }),
        el("span", { class: "etq etq-verde" }, App.ic("entregador"), "dedicado")))));
  }
  function textoDed(c) {
    if (c.situacao === "aguardando") return "os pedidos deste dia ainda não chegaram do Tableau";
    return [c.dentro || c.fora ? `${plural(c.dentro, "entrega", "entregas")} no horário` : "nenhuma entrega no dia",
      c.total_horas ? `${plural(c.livres, "hora livre", "horas livres")} de ${c.total_horas}` : null,
      c.fora ? `${c.fora} fora do horário` : null,
      c.cancelados ? `${plural(c.cancelados, "pedido cancelado", "pedidos cancelados")} sem entregador no horário dele` : null].filter(Boolean).join(" · ");
  }
  function reguaDed(c, de, ate) {
    return el("div", { class: "cd-foi-regua", style: `--n: ${ate - de}`, role: "img", "aria-label": `Horário dedicado ${turnosTxt(c.turnos)}. ${textoDed(c)}.` },
      Array.from({ length: ate - de }, (_, k) => {
        const h = de + k, n = Number(c.horas?.[h] || 0), dentro = noTurno(c.turnos, h), cn = Number(c.cancelados_horas?.[h] || 0);
        const livre = dentro && !n && c.situacao !== "aguardando";
        return el("span", { class: `cd-foi-h${dentro ? " comb" : ""}${livre ? " livre" : ""}${cn ? " cancel" : ""}${n >= 3 ? " e2" : n ? " e1" : ""}`,
          title: `${hh(h)}: ${plural(n, "entrega", "entregas")}${livre ? ", hora livre" : ""}${cn ? `, ${plural(cn, "cancelado", "cancelados")} sem entregador` : ""}` }, n ? String(n) : cn ? "×" : "");
      }));
  }
  function comoForamDed() {
    const dias = (dd().ded?.dias || []).filter((d) => d.dedicados?.length && d.dedicados[0].situacao);
    if (!dias.length) return null;
    const naSemana = semana(), cs = dias.flatMap((d) => (d.dados ? d.dedicados : []));
    const tot = cs.reduce((a, c) => a + Number(c.total_horas || 0), 0), cob = cs.reduce((a, c) => a + Number(c.cobertas || 0), 0);
    const num = (rot, v) => el("div", {}, el("span", { class: "r" }, rot), el("b", { text: v }));
    const rde = Math.min(6, ...cs.flatMap((c) => [...(c.turnos || []).map((t) => t.de), ...Object.keys(c.horas || {}).map(Number)]), ...dias.flatMap((d) => d.dedicados.flatMap((c) => (c.turnos || []).map((t) => t.de)))), rate = 24;
    return el("section", { class: "panel cd-foi", id: "cd-foi-ded", "aria-label": "Como foram os dedicados" },
      el("div", { class: "cd-cab" }, el("h3", { text: "Como foram os dedicados" })),
      sub("Horas com entrega no horário combinado, horas livres e pedidos cancelados sem entregador na cidade dentro do horário dele (hora do chamado; os dados do Tableau chegam com 1 dia de atraso)."),
      cs.length ? el("div", { class: "cd-rs-nums" },
        num("Horas dedicadas com entrega", tot ? `${Math.round((100 * cob) / tot)}%` : "—"),
        num("Horas livres", inteiro(tot - cob)),
        num("Entregas no horário", inteiro(cs.reduce((a, c) => a + Number(c.dentro || 0), 0))),
        num("Cancelados sem entregador no horário", inteiro(cs.reduce((a, c) => a + Number(c.cancelados || 0), 0)))) : null,
      dias.map((d) => el("div", { class: "cd-foi-dia" },
        naSemana ? el("h4", { text: cap(diaCurto(d.dia)) }) : null,
        el("div", { class: "cd-foi-l cd-foi-topo", "aria-hidden": "true" }, el("span"),
          el("div", { class: "cd-foi-regua", style: `--n: ${rate - rde}` }, Array.from({ length: rate - rde }, (_, j) => el("span", { class: "cd-foi-rot", text: (rde + j) % 2 ? "" : hh(rde + j) }))), el("span")),
        el("ul", { class: "cd-foi-lista dia" }, d.dedicados.map((c) => {
          const st = FOI[c.situacao] || FOI.aguardando;
          return el("li", { class: "cd-foi-l" },
            el("div", { class: "cd-foi-nome" }, el("b", { text: c.nome || c.id_app }), sub(`ID ${c.id_app} · dedicado ${turnosTxt(c.turnos)}`)),
            reguaDed(c, rde, rate),
            el("div", { class: "cd-foi-st" }, el("span", { class: `etq ${st[1]}`, text: st[0] }), sub(textoDed(c)),
              c.valor_semanal != null && c.situacao === "nao" ? el("span", { class: "cd-foi-pago", text: `Dedicado com valor: ${brl(c.valor_semanal)} por semana` }) : null));
        })))),
      el("div", { class: "cd-foi-leg meta" },
        el("span", {}, el("span", { class: "cd-foi-h comb e1" }, "2"), " entregas na hora"),
        el("span", {}, el("span", { class: "cd-foi-h comb livre" }), " hora livre"),
        el("span", {}, el("span", { class: "cd-foi-h comb livre cancel" }, "×"), " cancelado sem entregador no horário")));
  }

  // ---------- montagem ----------
  function conteudo() {
    const partes = [...cabecalho()];
    if (S.erro) { partes.push(el("p", { class: "warn-msg", role: "alert", text: S.erro })); return partes; }
    if (S.d.todas) {
      partes.push(el("div", { class: "cd-2col" }, colEsquerda(), el("div", { class: "cd-col" }, el("h4", { text: "Movimento da cidade" }), colDireita().querySelector(".tablewrap"))));
      partes.push(el("p", { class: "meta", text: "Escolha uma cidade para planejar o dia." }));
      return partes;
    }
    if (!S.dados) { partes.push(carregandoEl()); return partes; }
    const dt = det();
    if (dt.vazio) { partes.push(el("p", { class: "meta", text: "Escolha uma cidade para planejar o dia." })); return partes; }
    const semDados = !S.x.futuro && S.x.pedidos == null;
    if (semDados) partes.push(el("p", { class: "meta", text: "Ainda não chegaram os pedidos deste dia." }));
    partes.push(el("div", { class: "cd-2col" }, colEsquerda(), colDireita()));
    if (S.x.futuro && S.x.dia >= S.d.hoje || dt.futuro) partes.push(previsao());
    else if (S.dados.real) partes.push(previsaoPassado());
    partes.push(blocoParecido(), blocoVoltam());
    if (pode()) {
      contarCadastros();
      const ps = el("div", { class: "cd-grade" }, quadroAtivos(), quadroNovos(), quadroBons(), quadroComecaram(), quadroTarefas());
      partes.push(el("h3", { class: "cd-tit-sec" }, "Para planejar o dia"), ps, painelPlano());
    }
    const r = resumo();
    if (r) partes.push(r);
    else if (!pode() && !pl().passou && S.x.futuro) partes.push(el("p", { class: "meta", text: "Sem planejamento para este dia." }));
    partes.push(dedicadosDia(), comoFoi(), comoForamDed());
    return partes;
  }

  // =====================================================================================================
  // 0.7.0: a semana (domingo a sábado). Os mesmos quadros do dia, com os 7 dias somados; no lugar do mapa
  // do dia, a grade de 7 dias × hora; e o planejamento da semana (avisos, trabalhado, observação).
  // =====================================================================================================
  function semanaDet(ctx, d, ini) {
    S.ctx = ctx; S.d = d; S.modo = "semana"; S.ini = ini;
    const key = `sem|${d.cidade}|${ini}`;
    S.x = S.x && S.key === key ? S.x : { dia: ini, futuro: ini > d.hoje, nivel: 0, pontos: 0 };
    if (S.key !== key) { S.key = key; S.dados = null; S.erro = null; S.ui = novoUi(); carregarSemana(key); }
    S.raiz = el("section", { class: "panel mon-dia-det cd-dia cd-semana", id: "cd-dia", "aria-label": "Semana escolhida" });
    pintar();
    return S.raiz;
  }
  // dias do calendário dos 7 dias (busca o outro mês quando a semana passa da virada)
  async function diasDaSemana(ini) {
    const fim = somaDias(ini, 6), dias = new Map((S.d.dias || []).map((z) => [z.dia, z]));
    const meses = [...new Set([ini, fim].map((z) => z.slice(0, 8) + "01"))].filter((m) => m !== (S.d.mes || "").slice(0, 10));
    for (const m of meses) {
      try { const o = await rpc("monitor_calendario", { p_cidade: S.d.cidade, p_mes: m }); for (const z of o?.dias || []) if (!dias.has(z.dia)) dias.set(z.dia, z); } catch { /* fica sem */ }
    }
    return Array.from({ length: 7 }, (_, k) => dias.get(somaDias(ini, k)) || { dia: somaDias(ini, k), futuro: somaDias(ini, k) >= S.d.hoje, nivel: 0, pontos: 0 });
  }
  async function carregarSemana(key) {
    const c = S.d.cidade, ini = S.ini;
    if (S.d.todas) { S.dados = { todas: true }; pintar(); return; }
    const fim = somaDias(ini, 6), dEnt = S.d.hoje > ini ? (S.d.hoje <= fim ? S.d.hoje : null) : ini;
    try {
      const [ds, sem, ent, tar, dias, foi, esc] = await Promise.all([
        rpc("detalhe_semana_calendario", { p_cidade: c, p_dia: ini }),
        rpc("planejamento_da_semana", { p_cidade: c, p_dia: ini }),
        dEnt ? rpc("entregadores_do_dia", { p_cidade: c, p_dia: dEnt }).catch(() => null) : Promise.resolve(null),
        listarTarefas(), diasDaSemana(ini),
        ini < S.d.hoje ? rpc("como_foi_planejamento", { p_cidade: c, p_de: ini, p_ate: fim }).catch(() => null) : Promise.resolve(null),
        dEnt ? rpc("escada_entregadores", { p_cidade: c }).catch(() => null) : Promise.resolve(null)]);
      const ded = ini < S.d.hoje ? await rpc("como_foram_dedicados", { p_cidade: c, p_de: ini, p_ate: fim }).catch(() => null) : null;
      if (S.key !== key) return;
      S.x = juntarX(dias);
      S.dados = { det: juntarDet(ds?.dias || [], dias, S.x), dets: ds?.dias || [], dias, sem, ent, tar: Array.isArray(tar) ? tar : [], foi, esc, ded,
        pl: { pode_planejar: !!sem?.pode_planejar, passou: !!sem?.passou, responsavel: sem?.responsavel, plano: null } };
    } catch (e) { if (S.key !== key) return; S.erro = msgErro(e); }
    pintar();
  }
  async function atualizarSemana() {
    const sem = await rpc("planejamento_da_semana", { p_cidade: S.d.cidade, p_dia: S.ini });
    if (S.dados) { S.dados.sem = sem; S.dados.pl.pode_planejar = !!sem?.pode_planejar; }
  }
  const num0 = (v) => (v == null || v === "" ? null : Number(v));
  function soma(L, k) { const v = L.map((z) => num0(z[k])).filter((v) => v != null && !Number.isNaN(v)); return v.length ? v.reduce((a, b) => a + b, 0) : null; }
  function media(L, k, w) {
    let a = 0, b = 0;
    for (const z of L) { const v = num0(z[k]), p = num0(z[w]); if (v != null && p) { a += v * p; b += p; } }
    return b ? a / b : null;
  }
  function juntarX(dias) {
    const pas = dias.filter((z) => !z.futuro && z.pedidos != null), futuro = !pas.length;
    const canc = soma(pas, "canc"), ped = soma(pas, "pedidos");
    const pctC = (n, p) => (n == null || p == null ? null : (n * 100) / (p + n || 1));
    const sC = soma(dias, "s_canc_n"), sP = soma(dias, "s_pedidos"), mC = soma(dias, "m_canc_n"), mP = soma(dias, "m_pedidos");
    const chuva = dias.filter((z) => z.p_clima > 0), chances = dias.map((z) => z.chance).filter((v) => v != null);
    const fer = dias.filter((z) => z.feriado).map((z) => `${z.feriado} (${diaCurto(z.dia)})`);
    const m0 = dias.find((z) => z.meta_tempo != null || z.meta_canc != null) || {};
    return { dia: S.ini, futuro, semana: true,
      nivel: Math.max(0, ...dias.map((z) => z.nivel || 0)), pontos: dias.reduce((t, z) => t + (z.pontos || 0), 0),
      risco: dias.filter((z) => z.nivel >= 1).length,
      pedidos: ped, tempo: media(pas, "tempo", "pedidos"), canc, canc_pct: pctC(canc, ped), assoc: media(pas, "assoc", "pedidos"), sla: media(pas, "sla", "pedidos"),
      s_pedidos: sP, s_tempo: media(dias, "s_tempo", "s_pedidos"), s_canc_n: sC, s_canc: pctC(sC, sP), s_assoc: media(dias, "s_assoc", "s_pedidos"), s_sla: media(dias, "s_sla", "s_pedidos"),
      m_pedidos: mP, m_tempo: media(dias, "m_tempo", "m_pedidos"), m_canc_n: mC, m_canc: pctC(mC, mP), m_assoc: media(dias, "m_assoc", "m_pedidos"),
      q_pedidos: soma(dias, "q_pedidos"), q_tempo: media(dias, "q_tempo", "q_pedidos"), q_canc: media(dias, "q_canc", "q_pedidos"), q_assoc: media(dias, "q_assoc", "q_pedidos"), q_sla: media(dias, "q_sla", "q_pedidos"),
      p_clima: soma(dias, "p_clima") || 0, p_tempo: soma(dias, "p_tempo") || 0, p_canc: soma(dias, "p_canc") || 0, p_assoc: soma(dias, "p_assoc") || 0,
      p_meta_tempo: soma(dias, "p_meta_tempo") || 0, p_meta_canc: soma(dias, "p_meta_canc") || 0, p_feriado: soma(dias, "p_feriado") || 0,
      chance: chances.length ? Math.max(...chances) : null, descricao: chances.length ? (chuva.length ? `Chuva em ${plural(chuva.length, "dia", "dias")}` : "Sem chuva prevista") : null,
      feriado: fer.join(", ") || null, meta_tempo: m0.meta_tempo, meta_canc: m0.meta_canc, meta_cidade: m0.meta_cidade };
  }
  function juntarHoras(listas) {
    const M = new Map();
    for (const [L, dia] of listas) for (const h of L || []) {
      const z = M.get(h.hora) || { hora: h.hora, pedidos: 0, _a: 0, _s: 0, _sp: 0, _r: 0, _rp: 0, entregadores: 0, rotas_por_entregador: null };
      const p = Number(h.pedidos) || 0; z.pedidos += p; z._a += p * (Number(h.atraso_pct) || 0);
      if (h.assoc != null) { z._s += p * h.assoc; z._sp += p; }
      if (h.rota != null) { z._r += p * h.rota; z._rp += p; }
      z.entregadores = Math.max(z.entregadores, Number(h.entregadores) || 0); z.rotas_por_entregador = h.rotas_por_entregador ?? z.rotas_por_entregador;
      void dia; M.set(h.hora, z);
    }
    return [...M.values()].sort((a, b) => a.hora - b.hora).map((z) => ({ hora: z.hora, pedidos: Math.round(z.pedidos * 10) / 10, atraso_pct: z.pedidos ? z._a / z.pedidos : null,
      assoc: z._sp ? z._s / z._sp : null, rota: z._rp ? z._r / z._rp : null, entregadores: z.entregadores, rotas_por_entregador: z.rotas_por_entregador }));
  }
  const horasDe = (dt) => (dt.futuro ? dt.horas_ref : dt.horas) || [];
  function juntarDet(dets, dias, x) {
    const ok = dets.filter((d) => d && !d.vazio), usa = x.futuro ? ok : ok.filter((d) => !d.futuro);
    const r = { futuro: x.futuro, semanas: 1, regras: ok[0]?.regras || {} };
    r.horas = juntarHoras(ok.filter((d) => !d.futuro).map((d) => [d.horas, d.dia]));
    r.horas_ref = juntarHoras(ok.map((d) => [d.horas_ref, d.dia]));
    // piores horários de verdade (dia e hora) nos dias que já passaram
    x.piores = ok.filter((d) => !d.futuro).flatMap((d) => (d.horas || []).filter((h) => h.pedidos >= 5 && h.atraso_pct != null).map((h) => ({ dia: d.dia, hora: h.hora, pct: h.atraso_pct })))
      .sort((a, b) => b.pct - a.pct).slice(0, 3);
    r.turnos = ["manha", "tarde", "noite"].map((t) => {
      const L = ok.map((d) => (d.turnos || []).find((z) => z.turno === t)).filter(Boolean);
      if (!L.length) return null;
      const pior = L.reduce((a, b) => ((b.precisa ?? 0) - (b.costumam ?? 0) > (a.precisa ?? 0) - (a.costumam ?? 0) ? b : a));
      const av = (k) => { const v = L.map((z) => z[k]).filter((v) => v != null); return v.length ? v.reduce((a, b) => a + Number(b), 0) / v.length : null; };
      return { ...pior, pedidos: L.reduce((s2, z) => s2 + (Number(z.pedidos) || 0), 0), assoc: av("assoc"), assoc_ref: av("assoc_ref") };
    }).filter(Boolean);
    const pv = ok.map((d) => d.previsao).filter((p) => p && p.pedidos_de != null);
    r.previsao = pv.length ? { pedidos_de: pv.reduce((a, p) => a + p.pedidos_de, 0), pedidos_ate: pv.reduce((a, p) => a + p.pedidos_ate, 0),
      atraso_de: Math.min(...pv.map((p) => p.atraso_de ?? 99)), atraso_ate: Math.max(...pv.map((p) => p.atraso_ate ?? 0)),
      canc_de: Math.min(...pv.map((p) => p.canc_de ?? 99)), canc_ate: Math.max(...pv.map((p) => p.canc_ate ?? 0)), entregadores: Math.max(...pv.map((p) => p.entregadores || 0)) } : {};
    const sh = r.horas_ref.filter((h) => h.pedidos >= 5).sort((a, b) => b.atraso_pct * b.pedidos - a.atraso_pct * a.pedidos)[0];
    r.sugerido = sh ? { hora: sh.hora, rota: sh.rota, atraso_pct: sh.atraso_pct, por: "atraso" } : null;
    r.motivos = {}; r.cancelados = {};
    for (const d of usa) {
      const dv = d.futuro ? Math.max(1, d.semanas || 1) : 1;
      for (const [k, v] of Object.entries(d.motivos || {})) r.motivos[k] = (r.motivos[k] || 0) + (Number(v) || 0) / dv;
      for (const [k, v] of Object.entries(d.cancelados || {})) r.cancelados[k] = (r.cancelados[k] || 0) + (Number(v) || 0) / dv;
    }
    const mvs = ok.map((d) => d.movimento).filter((m) => m && m.pedidos != null);
    const causas = {};
    for (const m of mvs) if (m.causa) causas[m.causa] = (causas[m.causa] || 0) + Number(m.pedidos || 0);
    r.movimento = { pedidos: soma(mvs, "pedidos"), sla: media(mvs, "sla", "pedidos"), assoc: media(mvs, "assoc", "pedidos"),
      causa: Object.entries(causas).sort((a, b) => b[1] - a[1])[0]?.[0] || null,
      piores: mvs.flatMap((m) => (m.piores || []).map((z) => ({ ...z, dia: m.dia }))).sort((a, b) => b.pct - a.pct).slice(0, 3) };
    r.olho = ok.flatMap((d) => (d.olho || []).map((o) => ({ ...o, dia: d.dia })));
    return r;
  }

  // ---------- cabeçalho da semana ----------
  function cabecalhoSemana() {
    const x = S.x, fim = somaDias(S.ini, 6), sem = S.dados?.sem?.semana, planeja = pode();
    const algo = sem && ((sem.citados || []).length || sem.observacao || (sem.dias || []).some((z) => (z.faixas || []).length));
    const topo = el("div", { class: "cd-cab" },
      el("h3", { text: `Semana de ${ddmm(S.ini)} a ${ddmm(fim)}` }),
      S.dados ? el("span", { class: `pill ${x.nivel >= 3 ? "bad" : x.risco ? "warn" : "ok"}`, text: x.risco ? `${plural(x.risco, "dia de risco", "dias de risco")} · pior: ${nivelTxt(x.nivel)}` : "sem dias de risco" }) : null,
      el("span", { class: "cd-cab-botoes" },
        planeja ? el("button", { class: "btn primary small", type: "button", onclick: () => { S.irPlano = true; rolarPlano(); } }, algo ? "Editar a semana" : "Planejar esta semana") : null,
        S.d.todas ? null : el("button", { class: "btn small", type: "button", onclick: () => App.resumoSemana.abrir(S.d.cidade, S.ini) }, "Resumo da semana"),
        el("button", { class: "btn small", type: "button", onclick: () => S.ctx.fechar() }, "Fechar")));
    const mista = S.dados && !x.futuro && fim >= S.d.hoje;
    return [topo, mista ? el("p", { class: "meta", text: "Os números desta semana são dos dias que já passaram; os dias que faltam entram na previsão." }) : null];
  }

  // ---------- grade da semana: 7 dias × hora ----------
  function faixasDia(dia) { return (S.dados?.sem?.semana?.dias || []).find((z) => z.dia === dia)?.faixas || []; }
  function gradeSemana() {
    const dets = S.dados.dets || [], editar = pode(), horas = Array.from({ length: 14 }, (_, k) => 10 + k), esc = S.ui.esc;
    const linhas = dets.map((dt, k) => {
      const dia = somaDias(S.ini, k), hs = new Map(horasDe(dt || {}).map((h) => [h.hora, h])), graves = new Set(dt?.graves || []), fs = faixasDia(dia), passou = dia < S.d.hoje;
      return [el("span", { class: "cd-gs-dia" + (dia === S.d.hoje ? " e-hoje" : ""), text: diaCurto(dia) }),
        ...horas.map((h) => {
          const z = hs.get(h), on = !!esc && esc.dia === dia && h >= esc.de && h < esc.ate;
          const ics = [tem(fs, h, "convocacao") ? "aviso" : null, tem(fs, h, "atencao") ? "olho" : null].filter(Boolean);
          if (!z) return el("span", { class: "cd-gs-c vazio", "aria-hidden": "true" }, ics.map((i) => App.ic(i)));
          const grave = graves.has(h), pouco = (z.pedidos || 0) < 5;
          return el("button", { type: "button", class: `cd-gs-c k${NIVEL_ATRASO(z.atraso_pct || 0)}${grave ? " grave" : ""}${pouco ? " pouco" : ""}${passou ? " passou" : ""}`, "aria-pressed": String(on),
            "aria-label": `${diaCurto(dia)}, ${hh(h)}: ${fmt(z.atraso_pct || 0, 0)}% de atrasos${grave ? ", horário grave" : ""}${pouco ? ", poucos pedidos" : ""}${ics.length ? ", com aviso marcado" : ""}`,
            onclick: () => { S.ui.esc = on ? null : { dia, de: h, ate: h + 1, pct: z.atraso_pct }; pintar(); } },
            ics.length ? ics.map((i) => App.ic(i)) : el("span", { text: fmt(z.atraso_pct || 0, 0) }));
        })];
    });
    const caixa = esc ? caixaEscolha({ dia: esc.dia, de: esc.de, ate: esc.ate, pct: esc.pct, fs: faixasDia(esc.dia), editar: editar && esc.dia >= S.d.hoje, fechar: () => { S.ui.esc = null; pintar(); } }) : null;
    return el("div", { class: "cd-gs-wrap" },
      el("div", { class: "cd-gs", role: "group", "aria-label": "Atrasos por dia e hora" },
        el("span", { class: "cd-gs-h" }), ...horas.map((h) => el("span", { class: "cd-gs-h", text: hh(h) })), ...linhas.flat()),
      el("div", { class: "cd-leg" }, [["k0", "até 5%"], ["k1", "5 a 8%"], ["k2", "8 a 10%"], ["k3", "10 a 14%"], ["k4", "14% ou mais"]].map(([k, t]) => el("span", {}, el("i", { class: k }), t)),
        el("span", {}, el("i", { class: "k2 grave" }), "horário grave"), el("span", {}, el("i", { class: "k1 pouco" }), "poucos pedidos"),
        el("span", {}, App.ic("aviso"), "convocação"), el("span", {}, App.ic("olho"), "atenção")),
      caixa);
  }
  // "Marcar os piores horários da semana": mostra os horários graves dos dias que faltam; nada é marcado até "Confirmar"
  function marcarPiores() {
    const dets = S.dados.dets || [], F = [];
    dets.forEach((dt, k) => {
      const dia = somaDias(S.ini, k);
      if (dia < S.d.hoje || !dt || dt.vazio) return;
      const hs = (dt.graves || []).filter((h) => h >= 10 && h <= 23).map((hora) => ({ dia, hora, tipo: "atencao" }));
      for (const g of grupos(hs, "atencao")) F.push({ dia, de: g.de, ate: g.ate, sel: true });
    });
    if (!F.length) { toast("Nenhum horário grave nos dias que faltam desta semana."); return; }
    S.ui.piores = { F, atencao: true, convocacao: false }; pintar();
  }
  function caixaPiores() {
    const P = S.ui.piores; if (!P) return null;
    const F = P.F, todos = F.every((f) => f.sel), rep = (REPETIR.find(([v]) => v === S.ui.rep) || [])[1];
    const confirmar = (btn) => {
      const tipos = [P.atencao ? "atencao" : null, P.convocacao ? "convocacao" : null].filter(Boolean);
      const itens = F.filter((f) => f.sel).flatMap((f) => tipos.flatMap((tipo) => Array.from({ length: f.ate - f.de }, (_, k) => ({ dia: f.dia, hora: f.de + k, tipo }))));
      if (!tipos.length) { toast("Escolha atenção, convocação ou os dois."); return; }
      if (!itens.length) { toast("Escolha pelo menos um horário."); return; }
      btn.disabled = true;
      const n = F.filter((f) => f.sel).length;
      escrever(async () => { await rpc("marcar_faixas", { p_cidade: S.d.cidade, p_itens: itens, p_marcar: true, p_repetir: S.ui.rep }); S.ui.piores = null; },
        `${tipos.length === 2 ? "Atenção e convocação marcadas" : P.atencao ? "Atenção marcada" : "Convocação marcada"} em ${plural(n, "horário", "horários")}.`).then(() => S.ctx.recarregar?.());
    };
    return el("div", { class: "cd-esc cd-piores-sem", role: "group", "aria-label": "Horários que serão marcados" },
      el("div", { class: "cd-esc-cab" }, el("b", { text: "Estes horários serão marcados" })),
      sub("Os horários graves dos dias que faltam nesta semana. Tire o que não quiser e confirme; nada é marcado antes disso."),
      el("label", { class: "cd-chk" }, el("input", { type: "checkbox", checked: todos, onchange: (e) => { F.forEach((f) => { f.sel = e.target.checked; }); pintar(); } }), el("b", { text: "Todos" })),
      el("div", { class: "cd-piores-l" }, F.map((f) => el("label", { class: "cd-chk" }, el("input", { type: "checkbox", checked: f.sel, onchange: (e) => { f.sel = e.target.checked; pintar(); } }),
        `${diaCurto(f.dia)}, ${faixa(f.de, f.ate)}`))),
      el("div", { class: "cd-piores-o", role: "group", "aria-label": "O que marcar" },
        el("label", { class: "cd-chk" }, el("input", { type: "checkbox", checked: P.atencao, onchange: (e) => { P.atencao = e.target.checked; pintar(); } }), "Pedir atenção na cidade"),
        el("label", { class: "cd-chk" }, el("input", { type: "checkbox", checked: P.convocacao, onchange: (e) => { P.convocacao = e.target.checked; pintar(); } }), "Gerar aviso de convocação (a equipe é lembrada 1 hora antes)")),
      S.ui.rep ? sub(`Repetir: ${rep || "sim"}.`) : null,
      el("div", { class: "acs" },
        el("button", { class: "btn primary small", type: "button", onclick: (e) => confirmar(e.currentTarget) }, "Confirmar"),
        el("button", { class: "btn small", type: "button", onclick: () => { S.ui.piores = null; pintar(); } }, "Cancelar")));
  }

  // ---------- planejamento da semana ----------
  function trabalhado(sem, editavel) {
    const cit = sem?.citados || [], aberta = cit[S.ui.trab];
    return el("div", { class: "cd-trab" }, el("span", { class: "cd-trab-rot", text: "Trabalhado nesta semana" }),
      cit.length ? [el("div", { class: "cd-chips" }, cit.map((c, i) => el("button", { type: "button", class: "cd-chip", "aria-expanded": String(i === S.ui.trab), onclick: () => { S.ui.trab = S.ui.trab === i ? -1 : i; pintar(); } },
        App.ic("citar"), QUADROS[c.quadro] || c.quadro, c.dia ? el("span", { class: "meta", text: ` · ${diaCurto(c.dia)}` }) : null))),
        aberta ? el("div", { class: "cd-cita" }, el("p", { text: comAbertura(aberta.quadro, aberta.frase) }), el("dl", {}, (aberta.numeros || []).map(([r, v]) => el("div", {}, el("dt", { text: r }), el("dd", { text: v })))),
          sub(`Citado por ${aberta.por_nome || "alguém"}${aberta.dia ? ` no dia ${diaCurto(aberta.dia)}` : " na semana"}.`)) : sub("Clique num quadro para ver o que está sendo trabalhado.")]
        : sub(editavel ? "Nada citado ainda. Use “Citar no planejamento” nos quadros acima (aqui ou em qualquer dia da semana)." : "Nada citado nesta semana."));
  }
  // na semana, o mesmo aviso (tipo, horário, repetição) em vários dias vira uma linha só, com os dias
  function linhaAvisoDias(J, editar) {
    const g = J.g, dias = J.dias, cid = cidadeNome(), um = dias.length === 1;
    const quando = um ? diaExt(dias[0]) : dias.length === 7 ? "todos os dias da semana" : dias.map((d) => DIAS_CURTO[dow(d)]).join(", ");
    const txt = g.tipo === "convocacao"
      ? [`Aviso geral às ${hh(Math.max(0, g.de - 1))}`, `${cid}: mandar a mensagem de convocação no grupo dos entregadores ${um ? "para " : "("}${quando}${um ? "" : ")"}, das ${hh(g.de)} às ${hh(g.ate)}.`]
      : [`Aviso geral no dia`, `Atenção em ${cid} ${um ? naDia(dias[0]) : `(${quando})`}, das ${hh(g.de)} às ${hh(g.ate)}: a equipe acompanha a cidade de perto.`];
    const pode = editar && dias.some((d) => d >= S.d.hoje), futuros = dias.filter((d) => d >= S.d.hoje);
    const itens = futuros.flatMap((d) => Array.from({ length: g.ate - g.de }, (_, k) => ({ dia: d, hora: g.de + k, tipo: g.tipo })));
    return el("div", { class: "cd-aviso cd-aviso-l" },
      el("div", { class: "q" }, App.ic(g.tipo === "convocacao" ? "aviso" : "olho"), ` ${txt[0]}`, g.repetido ? el("span", { class: "tag", title: "Repete toda semana neste horário" }, App.ic("recorrente"), " repetido") : null),
      el("span", { text: txt[1] }),
      pode ? el("div", { class: "acs" },
        el("button", { class: "btn small", type: "button", onclick: () => marcar(itens, false) }, g.repetido ? "Tirar só desta semana" : "Tirar"),
        J.reps.length ? el("button", { class: "btn small", type: "button", onclick: () => pararRepeticao(J.reps) }, "Parar de repetir") : null) : null);
  }
  function avisosSemana(sem, editar) {
    const M = new Map();
    for (const z of sem?.dias || []) for (const g of [...grupos(z.faixas, "convocacao"), ...grupos(z.faixas, "atencao")]) {
      const k = `${g.tipo}|${g.de}|${g.ate}|${g.repetido ? 1 : 0}`;
      if (!M.has(k)) M.set(k, { g, dias: [], reps: [] });
      const J = M.get(k); J.dias.push(z.dia); J.reps = [...new Set([...J.reps, ...g.reps])];
    }
    const L = [...M.values()].sort((a, b) => a.g.de - b.g.de || (a.g.tipo === "convocacao" ? -1 : 1));
    return el("details", { class: "cd-sai", open: S.ui.mostrarSai, ontoggle: (e) => { S.ui.mostrarSai = e.currentTarget.open; } },
      el("summary", {}, "Avisos que vão sair na semana ", el("span", { class: "tag", text: String(L.length) })),
      el("div", { class: "cd-sai-corpo" }, L.length ? L.map((J) => linhaAvisoDias(J, editar)) : sub("Nenhum aviso marcado nesta semana.")));
  }
  function painelSemana() {
    const sem = S.dados.sem?.semana, editar = pode();
    if (S.ui.obsSem == null) S.ui.obsSem = sem?.observacao || "";
    const salvarSem = async (btn) => {
      btn.disabled = true;
      try {
        await rpc("salvar_semana", { p_cidade: S.d.cidade, p_dia: S.ini, p_observacao: S.ui.obsSem.trim() || null });
        toast("Semana salva: cada dia com aviso, combinado ou citação virou o planejamento do dia.");
        S.ui.obsSem = null; await atualizarSemana(); pintar(); S.ctx.recarregar?.();
      } catch (e) { toast(msgErro(e)); btn.disabled = false; }
    };
    return el("section", { class: "cd-plano", id: "cd-plano", tabindex: "-1", "aria-label": "Planejamento da semana" },
      el("div", { class: "cd-plano-cab" }, el("h3", { text: `Planejamento da semana · ${ddmm(S.ini)} a ${ddmm(somaDias(S.ini, 6))}` })),
      el("div", { class: "cd-plano-corpo" },
        el("div", { class: "cd-sec" }, el("h3", { text: "Avisos para a equipe" }),
          sub("Atrasos por dia e hora (nos dias que faltam, pela média das semanas anteriores). Clique num horário para gerar o aviso de convocação ou pedir atenção na cidade."),
          gradeSemana(),
          editar ? el("div", { class: "acs" },
            el("button", { class: "btn small", type: "button", onclick: marcarPiores }, "Marcar os piores horários da semana"),
            el("label", { class: "cd-rep" }, "Repetir", el("select", { onchange: (e) => { S.ui.rep = Number(e.target.value); } }, REPETIR.map(([v, t]) => el("option", { value: v, text: t, selected: S.ui.rep === v }))))) : null,
          caixaPiores(), avisosSemana(sem, editar),
          sub("Combinar com entregadores e a missão de cidade são de cada dia: abra o dia no calendário.")),
        el("div", { class: "cd-sec" }, trabalhado(sem, editar)),
        el("div", { class: "cd-sec" },
          editar ? el("label", { class: "cd-obs" }, "Observação da semana", el("textarea", { rows: 2, maxlength: 800, oninput: (e) => { S.ui.obsSem = e.target.value; } }, S.ui.obsSem))
            : sem?.observacao ? el("div", { class: "cd-obs-r" }, el("span", { class: "meta", text: "Observação da semana" }), el("span", { text: sem.observacao })) : null,
          editar ? el("div", { class: "acs" }, el("button", { class: "btn primary", type: "button", onclick: (e) => salvarSem(e.currentTarget) }, "Salvar a semana"),
            sub(sem?.obs_em ? `Salva por ${sem.obs_por_nome || "alguém"} em ${ddmm(diaDe(sem.obs_em))} às ${horaMin(sem.obs_em)}. Avisos e citações já salvam sozinhos.` : "Avisos e citações já salvam sozinhos; a observação vai ao salvar. A equipe e o suporte veem a observação.")) : null)));
  }
  function conteudoSemana() {
    const partes = [...cabecalhoSemana()];
    if (S.erro) { partes.push(el("p", { class: "warn-msg", role: "alert", text: S.erro })); return partes; }
    if (S.d.todas) { partes.push(el("p", { class: "meta", text: "Escolha uma cidade para planejar a semana." })); return partes; }
    if (!S.dados) { partes.push(carregandoEl()); return partes; }
    partes.push(el("div", { class: "cd-2col" }, colEsquerda(), colDireita()));
    if (somaDias(S.ini, 6) >= S.d.hoje) partes.push(previsao());
    if (pode()) {
      contarCadastros();
      partes.push(el("h3", { class: "cd-tit-sec" }, "Para planejar a semana"), el("div", { class: "cd-grade" }, quadroAtivos(), quadroNovos(), quadroBons(), quadroComecaram(), quadroTarefas()));
    }
    partes.push(comoFoi(), comoForamDed(), painelSemana());
    return partes;
  }

  App.calDia = { detalhe, semana: semanaDet, pedirPlano, rolarPlano, comAbertura, contaFoi, vereditoAviso, grupos, CAUSAS };
})();
