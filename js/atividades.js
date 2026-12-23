// Módulo "Atividades": a caixa de entrada de cada pessoa. Junta as pendências dos dois módulos
// (cadastros para analisar, tratativas de bloqueio) e os avisos recebidos.
// As tarefas de bloqueio vêm da tabela "tarefas"; as da ativação, dos números de cadastros;
// as atividades sugeridas (qualquer pessoa cria, alguém aceita), da tabela "atividades".
// 009d2: a aba "Tarefas" mostra as atividades como cards por tipo (campos próprios, prazo padrão, progresso,
// aguardando terceiro, checklist, comentários com @menções, agradecimentos, "Pegar a próxima").
(() => {
  "use strict";
  const App = window.App;
  const { $, el, dt, duracao, toast, vazio, carregandoEl, rpc, msgErro } = App.u;
  const S = App.S;
  const A = { tipos: null, tarefas: null, atividades: null, caixa: {}, marcando: false, conf: {}, det: {}, detH: {} };
  const staffAtiv = () => ["moderador", "monitorador"].includes(S.me?.papel);
  const staffBloq = () => ["moderador", "monitorador"].includes(S.me?.papel_bloqueios);
  const render = () => App.render();

  function totalPendencias() {
    const r = S.resumo;
    if (!r) return null;
    return (staffAtiv() ? r.ativacao.aguardando_analise : 0) + (staffBloq() ? r.bloqueios?.tratativas_pendentes || 0 : 0)
      + (r.atividades?.para_aceitar || 0) + (r.atividades?.minhas_em_andamento || 0) + (r.pedidos_cidade?.length || 0);
  }

  // 0.2.0 (proposta aprovada): cartão pequeno com a linha do tipo (ícone + nome) acima do título, para o título não quebrar;
  // "previa" = até 3 linhas fixas dentro do cartão (cadastros e tratativas), sem mudar o tamanho dele.
  const etiqueta = (m) => String(m || "").charAt(0) + String(m || "").slice(1).toLowerCase();
  const ICONE_MOD = { "Ativação": "ativacao", "Restrições": "bloqueio", "Retorno": "tempo", "Cidades": "inicio" };
  function item({ modulo, titulo, detalhe, acoes = [], extra = null, estado = "pendente", atrasada = false, opcional = false, icone = null, previa = null, relogio = null, classe = "" }) {
    const ic = icone || (ICONE_MOD[modulo] ? App.ic(ICONE_MOD[modulo]) : null);
    return el("li", { class: "fila-card" + (atrasada ? " atrasada" : "") + (opcional ? " opcional" : "") + (extra ? " aberto" : "") + (classe ? " " + classe : "") },
      el("div", { class: "fila-tipo" }, ic, el("span", { text: etiqueta(modulo) + (opcional ? " · Opcional" : "") })),
      el("div", { class: "fila-card-t" }, el("b", { text: titulo })),
      detalhe ? el("div", { class: "meta fila-det" + (estado === "atrasada" ? " ruim" : "") }, ...(Array.isArray(detalhe) ? detalhe : [detalhe])) : null,
      previa, relogio,
      acoes.length ? el("div", { class: "actions" }, acoes) : null,
      extra);
  }
  // linhas fixas da prévia: [nome, detalhe]; "e mais N" quando há mais
  const previaLinhas = (linhas, total) => linhas.length ? el("ul", { class: "fila-previa" },
    ...linhas.slice(0, 3).map(([a, b]) => el("li", {}, el("b", { text: a }), el("span", { class: "meta", text: b || "" }))),
    total > 3 ? el("li", { class: "meta fila-mais", text: `e mais ${total - 3}` }) : null) : null;

  const porPrazo = (x, y) => String(x.previsao || x.prazo || "9").localeCompare(String(y.previsao || y.prazo || "9")) || String(x.criada_em).localeCompare(String(y.criada_em));
  const voce = (n) => (n === S.me.nome ? "você" : n);
  const cidadeTxt = (c) => (c ? App.u.nomeCidade?.(c) || c : null);
  const quemEsta = (a) => (a.participantes?.length ? a.participantes.map((p) => (typeof p === "string" ? p : p.nome)) : [a.aceita_por_nome]).map(voce).join(", ");
  const paraTxt = (a) => (a.para_nomes || []).map(voce).join(", ");
  const tag = (txt, cls = "") => el("span", { class: "tag " + cls, text: txt });
  const devolvidaTxt = (a) => a.liberada_motivo === "devolvida" ? `devolvida${a.devolvida_motivo ? ": " + a.devolvida_motivo : ""}` : a.liberada_motivo === "prazo" ? "sem aceite em 24 horas" : "saiu da equipe";
  function miniTarefa(a, tipo) {
    if (A.det[a.id]) return el("li", { class: "fila-card aberto", "data-tipo": tipo, "data-id": a.id }, cartaoAtividade(a),
      el("div", { class: "actions" }, el("button", { class: "btn link", type: "button", onclick: () => { delete A.det[a.id]; delete A.caixa["a" + a.id]; render(); } }, "Fechar os detalhes")));
    const pedida = a.criada_por === S.me.id ? "pedida por você" : a.criada_por_nome ? `pedida por ${a.criada_por_nome}` : null;
    const prev = a.aguardando_desde ? tag("aguardando terceiro", "aguardo") : a.previsao && a.status === "aceita" ? `previsão ${App.u.dia ? App.u.dia(a.previsao) : dt(a.previsao)}` : null;
    let det;
    if (tipo === "aceite") det = [cidadeTxt(a.cidade), pedida, a.progresso_automatico ? "só as suas aprovações contam" : null];
    else if (tipo === "pedi") det = a.esperando_aceite ? [`para ${paraTxt(a)}`, tag("esperando aceite")]
      : a.liberada_em && a.status === "aberta" ? [tag("foi para a equipe", "foi"), `era para ${a.era_para_nome || paraTxt(a)}`]
      : a.status === "aceita" ? [`com ${quemEsta(a)}`, a.pessoal ? tag("aceita", "ok") : null] : [`era para ${a.era_para_nome || paraTxt(a)}`, `com ${quemEsta(a)}`];
    else if (tipo === "comvoce") det = [cidadeTxt(a.cidade), a.pessoal ? pedida : "da equipe, você pegou", prev];
    else if (tipo === "abertas") det = [cidadeTxt(a.cidade), a.liberada_em ? `${pedida || ""} · era para ${a.era_para_nome || ""}`.replace(/^ · /, "") : a.criada_por === S.me.id ? "criada por você" : a.criada_por_nome ? `criada por ${a.criada_por_nome}` : null];
    else det = [cidadeTxt(a.cidade), a.status === "aceita" ? `com ${quemEsta(a)}` : pedida, prev];
    det = det.filter(Boolean).flatMap((x, i) => (i ? [" · ", x] : [x]));
    const progresso = a.meta && a.progresso_automatico && tipo === "comvoce"
      ? el("div", { class: "fila-prog" }, App.u.progresso(a.progresso, a.meta, `${a.progresso} de ${a.meta}`), el("span", { class: "meta", text: `${a.progresso} de ${a.meta} ${a.tipo === "ativar_parceiro" ? "ativados" : "aprovados"} por você` })) : null;
    const abrir = (comNota) => () => { A.det[a.id] = true; if (comNota) A.caixa["a" + a.id] = { texto: "" }; render(); };
    const aceitar = a.esperando_aceite && a.pode_aceitar;
    const acoes = [
      a.pode_aceitar ? el("button", { class: "btn approve small", type: "button", onclick: (e) => acaoAtividade("aceitar_atividade", { p_id: a.id }, e.currentTarget, a.compartilhavel && !a.pessoal ? "Tarefa aceita. Outras pessoas ainda podem entrar junto." : "Tarefa aceita. Ela está com você.") }, aceitar ? "Aceitar" : "Eu faço") : null,
      // 0.12.5 (pedido do usuário): "Feita por alguém" no lugar de "Devolver", que fica em Detalhes. Aprovar conta sozinho
      // (o banco recusa concluir no nome de outra pessoa), então ali continua o Devolver.
      !a.pode_devolver ? null : a.compartilhavel ? el("button", { class: "btn small", type: "button", onclick: () => janelaDevolver(a) }, "Devolver")
        : el("button", { class: "btn small", type: "button", onclick: () => janelaFeitaPor(a) }, "Feita por alguém"),
      a.pode_entrar ? el("button", { class: "btn approve small", type: "button", onclick: (e) => acaoAtividade("aceitar_atividade", { p_id: a.id }, e.currentTarget, "Você entrou na tarefa. Suas aprovações contam junto.") }, "Entrar junto") : null,
      a.pode_concluir && !a.pode_entrar && a.status === "aceita" && tipo === "comvoce" ? el("button", { class: "btn approve small", type: "button", onclick: abrir(true) }, "Concluir") : null,
      a.pode_pedir && (tipo === "abertas" || tipo === "pedi") ? el("button", { class: "btn small", type: "button", onclick: () => janelaPedir(a) }, "Pedir para alguém") : null,
      a.cadastro_id && a.status !== "concluida" ? el("button", { class: "btn small", type: "button", onclick: () => App.abrirCadastro(a.cadastro_id) }, "Completar agora") : null,
      el("button", { class: "btn link", type: "button", onclick: abrir(false) }, "Detalhes"),
    ].filter(Boolean);
    const li = item({ modulo: a.tipo === "livre" ? "Outra tarefa" : a.tipo_nome || "Tarefa", icone: App.icTipo(a.tipo), titulo: a.titulo, detalhe: det, acoes,
      opcional: a.opcional_para_mim && a.status === "aberta", previa: progresso, classe: tipo === "aceite" ? "espera-aceite" : "",
      relogio: a.esperando_aceite && a.pessoal_ate ? el("div", { class: "fila-relogio" }, App.u.aceite(a.pessoal_ate)) : null });
    li.dataset.tipo = tipo; li.dataset.id = a.id; li.dataset.tarefa = a.tipo;
    return li;
  }
  function filaHistorico(box, filtros) {
    $("#at-filtros").replaceChildren(filtros);
    if (!A.atividades) return box.replaceChildren(carregandoEl());
    const l = A.atividades.filter((a) => a.status === "concluida").sort((x, y) => String(y.concluida_em).localeCompare(String(x.concluida_em)));
    const lim = A.concLimite || 50, temMais = l.length > lim;
    box.replaceChildren(el("div", { class: "grupo", id: "at-historico" },
      el("h3", {}, "Concluídas nos últimos 30 dias", el("span", { class: "count", text: l.length > lim ? lim + "+" : l.length })),
      l.length ? el("ul", { class: "fila-linhas" }, l.slice(0, lim).map((a) => A.detH[a.id]
        ? el("li", { class: "aberto" }, cartaoAtividade(a), el("button", { class: "btn link", type: "button", onclick: () => { delete A.detH[a.id]; render(); } }, "Fechar os detalhes"))
        : el("li", {}, el("span", {}, el("b", { text: a.titulo }), a.cidade ? ` · ${App.u.nomeCidade?.(a.cidade) || a.cidade}` : "", ` · ${a.concluida_por_nome || ""}`),
          el("span", { class: "meta" }, `concluída ${dt(a.concluida_em)} `, el("button", { class: "btn link", type: "button", onclick: () => { A.detH[a.id] = true; render(); } }, "Detalhes")))))
        : vazio("Nada concluído", "Nenhuma tarefa concluída nos últimos 30 dias."),
      temMais ? el("div", { class: "paginas" }, el("button", { class: "btn small", type: "button",
        onclick: async (e) => { e.currentTarget.disabled = true; A.concLimite = lim + 50;
          try { A.atividades = await listarAtividades(A.concLimite + 1); } catch (err) { return toast(msgErro(err)); } render(); } }, "Ver mais")) : null));
  }

  // 0.2.0 (proposta aprovada): a Minha fila em dois blocos. "Seu": Esperando seu aceite (pedidas para você, 24 horas para
  // aceitar ou devolver), Com você (o que você aceitou ou pegou, mais cadastros, tratativas, retornos e pedidos de cidade)
  // e Que você pediu (para acompanhar). "Da equipe": Missões, Abertas, Em andamento com a equipe e Opcionais.
  function renderPendencias() {
    const box = $("#at-lista");
    const r = S.resumo;
    const histBtn = el("button", { class: "chip hist" + (A.hist ? " ativo" : ""), type: "button", id: "at-hist", "aria-pressed": String(!!A.hist),
      onclick: () => { A.hist = !A.hist; A.atividades = null; render(); App.carregar(); } }, [App.ic("tempo"), "Histórico"]);
    if (A.hist) return filaHistorico(box, el("div", { class: "fila-filtro", id: "at-fila-filtros", role: "group", "aria-label": "Mostrar" }, histBtn));
    if (!r || (S.me.papel_bloqueios && !A.tarefas) || !A.atividades) return box.replaceChildren(carregandoEl());
    const L = A.atividades.filter((x) => x.status !== "concluida");
    const outros = [];
    const tipar = (tipo, li, n = 1) => { li.dataset.tipo = tipo; li.dataset.n = n; return li; };
    // Pedidos para ser responsável de cidade (moderadores, 008b)
    outros.push(...App.avisos.cartoesPedidos(item).map((li) => tipar("pedidos", li)));
    // 009z4 (NF-9): retornos combinados com o entregador (lembrete no comentário da ficha)
    for (const l of A.lembretes || []) {
      const quem = l.nome || "ID " + l.id_app;
      const li = item({ modulo: "Retorno", titulo: `Retornar a ${quem}`, estado: l.vencido ? "atrasada" : "pendente", atrasada: l.vencido,
        detalhe: `${l.vencido ? "Era para " : "Lembrete para "}${dt(l.lembrar_em)} · ${l.texto}`,
        acoes: [el("button", { class: "btn small primary", type: "button", onclick: (e) => acaoAtividade("concluir_lembrete", { p_id: l.id }, e.currentTarget, "Retorno feito.") }, "Feito"),
          el("button", { class: "btn link", type: "button", onclick: () => App.abrirFicha?.(l.id_app) }, "Ver a ficha")] });
      li.dataset.lembrete = l.id;
      outros.push(tipar("retornos", li));
    }
    // 0.5.0: combinado com valor no planejamento do dia vira, no dia seguinte, o lembrete de registrar o adicional
    const brl = (v) => "R$ " + Number(v).toFixed(2).replace(".", ",");
    const FORMA = { turno: "fechado no turno", hora: "por hora", entrega: "por entrega", garantia: "garantia mínima no turno" };
    for (const l of A.combinados || []) {
      const quem = l.nome || "ID " + l.id_app;
      const li = item({ modulo: "Adicional", titulo: `Registrar o adicional combinado com ${quem}`, estado: "pendente",
        detalhe: `${brl(l.valor)}, ${FORMA[l.forma] || l.forma} · combinado para ${App.u.dia(l.dia)} em ${l.cidade}`,
        acoes: [el("button", { class: "btn small primary", type: "button", onclick: () => App.financeiro?.abrirAdicional("adicional", { id: l.id_app, cidade: l.cidade }) }, "Registrar adicional"),
          el("button", { class: "btn small", type: "button", onclick: (e) => acaoAtividade("concluir_lembrete_combinado", { p_id: l.id, p_resultado: "feito" }, e.currentTarget, "Lembrete fechado.") }, "Feito"),
          el("button", { class: "btn link", type: "button", onclick: (e) => acaoAtividade("concluir_lembrete_combinado", { p_id: l.id, p_resultado: "nao_precisou" }, e.currentTarget, "Lembrete fechado.") }, "Não foi preciso")] });
      li.dataset.combinado = l.id;
      outros.push(tipar("retornos", li));
    }
    // 009y2: "porta-cartões": o botão abre logo abaixo os cartões curtos (os mesmos da tela inicial)
    const porta = (chave, txt, href, rotulo) => {
      const aberta = App.previa?.aberta("fila") === chave;
      if (!App.previa) return { acoes: [el("a", { class: "btn primary small", href }, "Abrir")] };
      return { acoes: [el("button", { class: "btn small" + (aberta ? "" : " primary"), type: "button", "aria-expanded": String(aberta), onclick: () => App.previa.alternar("fila", chave) }, aberta ? "Fechar" : rotulo)],
        extra: aberta ? App.previa.tira({ chave, txt, href }) : null };
    };
    const cads = [];
    if (staffAtiv() && r.ativacao.aguardando_analise) {
      const n = r.ativacao.aguardando_analise, txt = App.u.plural(n, "cadastro aguardando análise", "cadastros aguardando análise");
      // 0.2.1 (pedido do usuário): os da cidade em que a pessoa é responsável (ou sub) ganham o selo e vêm primeiro na prévia
      const minhas = App.minhasCidadesAgora?.() || new Set();
      const todos = A.cadPrev || [], meus = todos.filter((c) => minhas.has(c.cidade));
      const prev = [...meus, ...todos.filter((c) => !minhas.has(c.cidade))]
        .map((c) => [c.nome || "ID " + c.id_app, [cidadeTxt(c.cidade), c.enviado_em ? "há " + duracao(c.enviado_em).txt : null].filter(Boolean).join(" · ")]);
      const selo = meus.length ? el("span", { class: "etq etq-cidade" }, App.ic("local"),
        meus.length === todos.length && todos.length === n ? (n === 1 ? "da sua cidade" : "todos da sua cidade") : `${meus.length} da sua cidade`) : null;
      cads.push(tipar("cadastros", item({ modulo: "Ativação", titulo: txt, detalhe: selo, previa: previaLinhas(prev, n), ...porta("cadastros", txt, "#ativacao/pendentes", "Ver os cadastros") }), n));
    }
    if (!staffAtiv() && (r.ativacao.aguardando_analise || r.ativacao.aguardando_contato))
      cads.push(tipar("cadastros", item({ modulo: "Ativação", titulo: "Seus cadastros em andamento",
        detalhe: `${r.ativacao.aguardando_analise} aguardando análise · ${r.ativacao.aguardando_contato} aguardando novo contato`,
        acoes: [el("a", { class: "btn small", href: "#ativacao/pendentes" }, "Acompanhar")] })));
    // Restrições (009z37: tratativas não atrasam mais; o cartão diz quando a restrição termina)
    const minhasTrat = [], trats = [];
    for (const t of A.tarefas || []) {
      const b = t.bloqueio;
      const tipo = App.bloqueios.TAREFA[t.tipo] || "Tratativa";
      if (t.tipo === "completar_dados") {
        if (staffBloq()) trats.push(tipar("tratativas", item({ modulo: "Restrições", titulo: `${tipo}: ID ${b.id_app}`,
          detalhe: `Registrado só com o ID (${b.infracao}) por ${b.registrado_por_nome}. Falta nome e cidade.`,
          acoes: [el("a", { class: "btn approve small", href: "#bloqueios/tratativas" }, "Completar")] })));
        continue;
      }
      if (staffBloq() && t.minha) minhasTrat.push(t);
      else if (!staffBloq() && b.registrado_por === S.me.id)  // 009x6: o suporte vê todas, mas acompanha só as que registrou
        trats.push(tipar("tratativas", item({ modulo: "Restrições", titulo: `Acompanhando: ${tipo.toLowerCase()} de ${b.nome}`,
          detalhe: [`com ${t.responsavel_nome}`, b.infracao, App.bloqueios.fimRestricao?.(b)].filter(Boolean).join(" · "),
          acoes: [el("a", { class: "btn small", href: "#bloqueios/historico" }, "Ver no Histórico")] })));
    }
    if (minhasTrat.length) {
      const txt = App.u.plural(minhasTrat.length, "tratativa com você", "tratativas com você");
      const prev = minhasTrat.map((t) => { const b = t.bloqueio || {};
        return [b.nome || "ID " + b.id_app, [b.infracao, t.tipo === "encerramento_parceria" ? "encerramento" : b.ocorrencia ? `${b.ocorrencia}ª vez` : null].filter(Boolean).join(" · ")]; });
      trats.unshift(tipar("tratativas", item({ modulo: "Restrições", titulo: txt, previa: previaLinhas(prev, minhasTrat.length), ...porta("tratativas", txt, "#bloqueios/tratativas", "Ver as tratativas") }), minhasTrat.length));
    }
    // tarefas
    const paraAceitar = L.filter((x) => !x.automatica && x.status === "aberta" && x.pode_aceitar && x.para_mim && !x.opcional_para_mim && x.criada_por !== S.me.id).sort(porPrazo);
    const ja = new Set(paraAceitar.map((x) => x.id));
    const comigo = L.filter((x) => !x.automatica && x.status === "aceita" && x.sou_participante).sort(porPrazo);
    comigo.forEach((x) => ja.add(x.id));
    const pedi = L.filter((x) => x.pedi && !x.automatica && !x.sou_participante && x.para_nomes?.length)
      .sort((x, y) => (y.esperando_aceite - x.esperando_aceite) || String(x.pessoal_ate || x.criada_em).localeCompare(String(y.pessoal_ate || y.criada_em)));
    const daEquipe = L.filter((x) => x.automatica);
    const abertas = L.filter((x) => !x.automatica && !ja.has(x.id) && !x.esperando_aceite && ((x.status === "aberta" && !x.opcional_para_mim) || x.pode_entrar)).sort(porPrazo);
    const andamento = L.filter((x) => !x.automatica && !ja.has(x.id) && x.status === "aceita" && !x.pessoal && !x.pode_entrar);
    const opcionais = L.filter((x) => x.status === "aberta" && x.opcional_para_mim && x.pode_aceitar && !ja.has(x.id)).map((a) => miniTarefa(a, "opcionais"));
    const nRev = r.bloqueios_revisar || 0;   // os "revisar" dos bloqueios (vindos da planilha): um cartão só, opcional
    if (S.me.papel_bloqueios && nRev)
      opcionais.push(tipar("opcionais", item({ modulo: "Restrições", opcional: true, titulo: `Revisar registros da planilha: faltam ${nRev}`,
        acoes: [el("button", { class: "btn small", type: "button", onclick: () => App.bloqueios?.abrirRevisar?.() }, "Abrir os registros para revisar")] })));
    const comVoce = [...cads, ...trats, ...comigo.map((a) => miniTarefa(a, "comvoce")), ...outros];
    const grupos = [
      ["aceite", "Esperando seu aceite", paraAceitar.length],
      ["comvoce", "Com você", comVoce.length],
      ["pedi", "Que você pediu", pedi.length],
      ["equipe", "Missões da equipe", daEquipe.length],
      ["abertas", "Abertas para a equipe", abertas.length],
      ["andamento", "Em andamento com a equipe", andamento.length],
      ["opcionais", "Opcionais", opcionais.length],
    ].filter(([, , n]) => n);
    if (A.filtroFila && !grupos.some(([t]) => t === A.filtroFila)) A.filtroFila = null;
    const f = A.filtroFila || null, ver = (t) => !f || f === t;
    const chip = (t, rotulo, n) => el("button", { class: "chip" + (f === t ? " ativo" : ""), type: "button", "aria-pressed": String(f === t), "data-filtro": t || "tudo",
      onclick: () => { A.filtroFila = f === t ? null : t; render(); } }, n == null ? rotulo : `${rotulo} · ${n}`);
    const filtros = el("div", { class: "fila-filtro", id: "at-fila-filtros", role: "group", "aria-label": "Mostrar" },
      ...(grupos.length > 1 ? [chip(null, "Tudo"), ...grupos.map(([t, rotulo, n]) => chip(t, rotulo, n))] : []), histBtn);
    A.limGrupo = A.limGrupo || {};
    const secao = (id, tit, lista) => {
      if (!lista.length || !ver(id)) return null;
      const lim = A.limGrupo[id] || 30;
      return el("div", { class: "grupo", id: "at-g-" + id }, el("h3", {}, tit, el("span", { class: "count", text: lista.length })),
        el("ul", { class: "fila-grade" }, lista.slice(0, lim)),
        lista.length > lim ? el("button", { class: "btn link mais-pend", type: "button", onclick: () => { A.limGrupo[id] = lim + 30; render(); } }, `Mostrar mais ${Math.min(30, lista.length - lim)} (de ${lista.length})`) : null);
    };
    const seu = [
      secao("aceite", "Esperando seu aceite", paraAceitar.map((a) => miniTarefa(a, "aceite"))),
      secao("comvoce", "Com você", comVoce),
      secao("pedi", "Que você pediu", pedi.map((a) => miniTarefa(a, "pedi"))),
    ].filter(Boolean);
    const equipe = [
      ver("equipe") && daEquipe.length ? el("div", { class: "grupo", id: "at-equipe-fila" }, el("h3", {}, "Missões da equipe", el("span", { class: "count", text: daEquipe.length })),
        el("div", { class: "equipe-lista" }, daEquipe.map((a) => App.cartaoEquipe ? App.cartaoEquipe(a) : cartaoAtividade(a)))) : null,
      secao("abertas", "Abertas para a equipe", abertas.map((a) => miniTarefa(a, "abertas"))),
      secao("andamento", "Em andamento com a equipe", andamento.map((a) => miniTarefa(a, "andamento"))),
      secao("opcionais", "Opcionais: quem puder, pega", opcionais),
    ].filter(Boolean);
    const partes = [
      ...(seu.length ? [el("div", { class: "fila-bloco-t", text: "Seu" }), ...seu] : []),
      ...(equipe.length ? [el("div", { class: "fila-bloco-t", text: "Da equipe" }), ...equipe] : []),
    ];
    $("#at-filtros").replaceChildren(filtros);
    box.replaceChildren(...(partes.length ? partes : [vazio("Tudo em dia", "Nada esperando por você agora. Novas tarefas aparecem aqui assim que forem criadas.")]));
  }

  // 0.2.0: devolver um pedido pessoal (motivo obrigatório; quem pediu recebe o motivo)
  function janelaDevolver(a) {
    const MOT = ["Não é da minha cidade", "Precisa de outra pessoa", "Outro"];
    const outro = el("textarea", { rows: 2, maxlength: 300, placeholder: "Escreva o motivo", "aria-label": "Motivo", hidden: true });
    const radios = el("div", { class: "opcoes", role: "radiogroup", "aria-label": "Motivo" }, MOT.map((m, i) =>
      el("label", {}, el("input", { type: "radio", name: "dev-motivo", value: m, checked: i === 0 || null, onchange: () => { outro.hidden = m !== "Outro"; if (m === "Outro") outro.focus(); } }), m === "Outro" ? "Outro (escreva)" : m)));
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const d = App.u.janela("Devolver a tarefa", el("p", { style: "margin-top:0", text: a.titulo }),
      el("p", { class: "meta", text: `${a.criada_por_nome || "Quem pediu"} recebe um aviso com o motivo.` }), radios, outro, erro,
      el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: async (e) => {
        const m = radios.querySelector("input:checked")?.value;
        const motivo = m === "Outro" ? outro.value.trim() : m;
        if (!motivo) { erro.textContent = "Escreva o motivo."; erro.hidden = false; return outro.focus(); }
        const sozinho = (a.para_nomes || []).length <= 1;
        await acaoAtividade("devolver_tarefa", { p_id: a.id, p_motivo: motivo }, e.currentTarget, sozinho ? "Devolvida. A tarefa foi para a equipe." : "Devolvida."); d.close();
      } }, "Devolver para a equipe"), el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
    d.id = "janela-devolver";
  }

  // ---------- atividades sugeridas ----------
  function preencherPessoas() {
    const box = $("#at-para");
    const sig = S.pessoas.map((p) => p.id).join("|");
    if (box.dataset.sig === sig) return;
    const marcadas = new Set([...box.querySelectorAll("input:checked")].map((x) => x.value));
    box.dataset.sig = sig;
    box.replaceChildren(...S.pessoas.map((p) => {
      const cb = el("input", { type: "checkbox", value: p.id }); cb.checked = marcadas.has(p.id);
      return el("label", {}, cb, p.id === S.me.id ? `${p.nome} (você)` : p.nome);
    }));
  }
  // ---------- tarefas em cards (009d2; antes "atividades sugeridas") ----------
  // Campos de cada tipo (o banco valida de novo em validar_campos_tarefa)
  const CAMPOS = {
    ativar_entregadores: [["cidade", "Cidade", "cidade", true], ["quantidade", "Quantos entregadores aprovar", "numero", true], ["motivo", "Motivo", "texto", false]],
    ativar_parceiro: [["cidade", "Cidade", "cidade", true], ["quantidade", "Quantos parceiros ativar", "numero", true]],
    // 009z36 (pedido do usuário): os tipos novos e os motivos de lista
    fazer_contato: [["contato", "Estabelecimento", "texto", true], ["cidade", "Cidade", "cidade", true], ["motivo", "Motivo", "lista_est", true], ["telefone", "Número", "texto", false]],
    contato_entregador: [["id_app", "ID do entregador", "id", true], ["cidade", "Cidade", "cidade", false], ["motivo", "Motivo", "lista", true]],
    pedido_problema: [["pedido", "Código do pedido (sem os números)", "texto", true], ["cidade", "Cidade", "cidade", true], ["problema", "O que aconteceu", "texto", true]],
    pagamento_entregador: [["id_app", "ID do entregador", "id", true], ["valor", "Valor (R$)", "valor", true], ["motivo", "Motivo", "texto", true]],
    revisar_registro: [["referencia", "Qual registro (ID, pedido ou link)", "texto", true], ["motivo", "O que revisar", "texto", true]],
    criar_comunicado: [["cidade", "Cidade", "cidade", true], ["motivo", "Sobre o quê", "texto", true]],
    procurar_entregador: [["cidade", "Cidade", "cidade", true], ["horarios", "Horários com pouca oferta", "horarios", false]],
    livre: [],
  };
  const HORARIOS = ["Manhã", "Almoço", "Tarde", "Noite", "Madrugada", "Fim de semana"];
  const EQUIPE = ["ativar_entregadores", "ativar_parceiro"];
  const ROTULO_CAMPO = Object.fromEntries(Object.values(CAMPOS).flat().map(([k, r]) => [k, r]));
  const F = { tipo: "procurar_entregador", modo: "solicitacao", destino: "responsavel", resp: {} };
  // 009z36: previsão de resolução (só referência) no lugar do prazo
  const horasTxt = (h) => (h == null ? "sem previsão" : h < 1 ? `${Math.round(h * 60)} min` : h >= 72 && h % 24 === 0 ? `${h / 24} dias` : `${String(h).replace(".", ",")} horas`);
  const tempo = (seg) => { if (seg == null) return "—"; const m = Math.round(seg / 60); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + " min" : ""}`.trim() : `${Math.round(m / 144) / 10} dias`.replace(".", ","); };
  const tipoDe = (t) => A.tipos?.tipos.find((x) => x.tipo === t);
  const previsaoTipo = (t) => (EQUIPE.includes(t?.tipo) ? "Até bater a meta" : t?.prazo_horas == null ? "Sem previsão" : "Previsão: " + horasTxt(t.prazo_horas));

  // campos do tipo dentro de um elemento (usado na Nova tarefa e nas recorrentes, js/painel.js)
  function montarCampos(box, tipo) {
    if (box.dataset.tipo === tipo) return;
    box.dataset.tipo = tipo;
    const lista = "at-cidades-" + (box.id || "x");
    box.replaceChildren(...(CAMPOS[tipo] || []).map(([k, rot, tp, obrig]) => {
      let campo;
      if (tp === "sim_nao") campo = el("select", { "data-campo": k }, el("option", { value: "", text: "Escolha" }), el("option", { value: "sim", text: "Sim" }), el("option", { value: "nao", text: "Não" }));
      else if (tp === "lista" || tp === "lista_est") campo = el("select", { "data-campo": k }, el("option", { value: "", text: "Escolha o motivo" }),
        ...((tp === "lista" ? A.tipos?.motivos_contato : A.tipos?.motivos_estabelecimento) || []).map((m) => el("option", { value: m, text: m })));
      else if (tp === "horarios") return el("fieldset", { class: "largo nt-horarios", "data-campo": k, "data-multi": "1" }, el("legend", {}, rot, el("span", { class: "hint", text: " Opcional" })),
        el("div", { class: "chips-linha" }, HORARIOS.map((h) => el("label", { class: "chip-check" }, el("input", { type: "checkbox", value: h }), h))));
      else campo = el("input", { "data-campo": k, maxlength: 600, inputmode: tp === "numero" || tp === "valor" ? "decimal" : null, list: tp === "cidade" ? lista : null,
        placeholder: tp === "cidade" ? "CIDADE - UF" : tp === "id" ? "Só letras e números" : null, autocomplete: "off" });
      return el("label", { class: tp === "texto" && k !== "telefone" ? "largo" : null }, el("span", {}, rot, obrig ? el("span", { class: "req", text: " *" }) : el("span", { class: "hint", text: " Opcional" })), campo);
    }), el("datalist", { id: lista }, App.u.CIDADES.map((c) => el("option", { value: c }))));
    // as recorrentes antigas de contato com entregador ainda podem ter "é tratativa?"
    const trat = box.querySelector("[data-campo=tratativa]"), mot = box.querySelector("[data-campo=motivo]");
    if (tipo === "contato_entregador" && trat && mot) { const ver = () => (mot.closest("label").hidden = trat.value !== "nao"); trat.addEventListener("change", ver); ver(); }
  }
  const lerCampos = (box) => {
    const campos = {};
    for (const c of box.querySelectorAll("[data-campo]")) {
      if (c.closest("label")?.hidden) continue;
      if (c.dataset.multi) { const v = [...c.querySelectorAll("input:checked")].map((x) => x.value).join(", "); if (v) campos[c.dataset.campo] = v; continue; }
      if (c.value.trim()) campos[c.dataset.campo] = c.value.trim();
    }
    return campos;
  };
  App.tarefasCampos = { CAMPOS, montarCampos, lerCampos, tipos: () => A.tipos };

  // ---------- 009z36: Nova tarefa (só para criar) ----------
  function cartoesTipos() {
    const box = $("#at-tipos");
    if (!A.tipos) return box.replaceChildren(carregandoEl());
    if (box.dataset.sig !== A.tipos.tipos.map((t) => t.tipo + t.prazo_horas).join("|")) {
      box.dataset.sig = A.tipos.tipos.map((t) => t.tipo + t.prazo_horas).join("|");
      box.replaceChildren(...A.tipos.tipos.filter((t) => t.tipo !== "resolucao_parceiro").map((t) => el("button", { class: "nt-tipo" + (EQUIPE.includes(t.tipo) ? " equipe" : ""), type: "button", "data-tipo": t.tipo,
        onclick: () => { F.tipo = t.tipo; F.destino = EQUIPE.includes(t.tipo) ? "equipe" : "responsavel"; renderFormTarefa(); if (matchMedia("(max-width: 900px)").matches) App.u.rolar($("#at-form"), { block: "start" }); } },
        el("span", { class: "nt-ic" }, App.icTipo(t.tipo)),
        el("b", {}, t.nome, EQUIPE.includes(t.tipo) ? el("span", { class: "nt-eq", text: "da equipe" }) : null),
        t.descricao ? el("span", { class: "nt-d", text: t.descricao }) : null,
        el("span", { class: "nt-pr", text: previsaoTipo(t) }))));
    }
    if (!tipoDe(F.tipo)) F.tipo = A.tipos.tipos[0]?.tipo || "livre";
    box.querySelectorAll(".nt-tipo").forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.tipo === F.tipo)));
  }
  function renderFormTarefa() {
    if (!A.tipos) return;
    cartoesTipos();
    const t = tipoDe(F.tipo) || { tipo: "livre", nome: "Outra tarefa" };
    $("#at-f-nome").textContent = t.nome; $("#at-f-desc").textContent = t.descricao || "";
    montarCampos($("#at-campos"), F.tipo);
    $("#at-titulo-box").hidden = F.tipo !== "livre";
    const reg = F.modo === "registro", equipe = EQUIPE.includes(F.tipo);
    $("#at-modo").querySelectorAll("input").forEach((r) => (r.checked = r.value === F.modo));
    const temCidade = !!(CAMPOS[F.tipo] || []).find(([k]) => k === "cidade");
    // 0.2.0: "Para quem" em todos os tipos; o responsável aparece pelo nome (e some quando é a própria pessoa)
    const cid = $("#at-campos [data-campo=cidade]")?.value || "";
    const resp = cid ? F.resp[cid] : null;
    if (cid && resp === undefined) { F.resp[cid] = null; rpc("contato_da_cidade", { p_cidade: cid }).then((r) => { F.resp[cid] = r || {}; renderFormTarefa(); }).catch(() => (F.resp[cid] = {})); }
    const semResp = cid && resp && !resp.nome_completo && !resp.nome, souEu = !!resp?.sou_eu;
    const optResp = $("#at-destino input[value=responsavel]");
    const mostraResp = temCidade && !souEu && !semResp;
    if (!mostraResp && F.destino === "responsavel") F.destino = souEu ? "eu" : "equipe";
    optResp.disabled = !mostraResp; optResp.closest("label").hidden = !mostraResp;
    optResp.closest("label").lastChild.textContent = resp?.nome_completo || resp?.nome ? ` Responsável pela cidade: ${resp.nome_completo || resp.nome}` : " Responsável pela cidade";
    $("#at-destino input[value=equipe]").closest("label").lastChild.textContent = equipe ? " Toda a equipe (missão da equipe)" : " Toda a equipe";
    const optEu = $("#at-destino input[value=eu]"); optEu.closest("label").hidden = !souEu;
    if (!souEu && F.destino === "eu") F.destino = temCidade && !semResp ? "responsavel" : "equipe";
    $("#at-destino").querySelectorAll("input").forEach((r) => (r.checked = r.value === F.destino));
    $("#at-para-box").hidden = reg;
    $("#at-para").hidden = F.destino !== "pessoas";
    const pessoal = F.destino === "responsavel" || F.destino === "pessoas";
    const quemNome = F.destino === "responsavel" ? (resp?.nome_completo || resp?.nome || "o responsável") : "a pessoa";
    $("#at-previsao").replaceChildren(...(reg ? []
      : F.destino === "eu" ? ["Você é o responsável pela cidade: a tarefa já fica com você."]
      : equipe && !pessoal ? [el("b", { text: "Missão da equipe" }), ": todos participam, as aprovações na cidade contam sozinhas e ela fecha ao bater a meta."]
      : equipe ? [`Contam as aprovações de ${quemNome}${cid ? " em " + cid : ""} a partir de agora. Se não aceitar em 24 horas ou devolver, a tarefa vira missão da equipe e você recebe um aviso.`]
      : pessoal ? [`${quemNome === "a pessoa" ? "A pessoa tem" : quemNome + " tem"} `, el("b", { text: "24 horas para aceitar" }), ". Se não aceitar ou devolver, a tarefa vai para a equipe e você recebe um aviso.",
          ...(t.prazo_horas == null ? [] : [" Previsão de resolução: ", el("b", { text: horasTxt(t.prazo_horas) }), "."])]
      : t.prazo_horas == null ? ["Vai para toda a equipe agora. Sem previsão de resolução."]
      : ["Vai para toda a equipe agora. Previsão de resolução: ", el("b", { text: horasTxt(t.prazo_horas) }), ". Serve de referência, não é prazo."]));
    const outro = $("#at-campos [data-campo=motivo]")?.value === "Outro";
    $("#at-desc-dica").textContent = outro ? "Obrigatório quando o motivo é “Outro”" : "Opcional";
    $("#at-enviar").textContent = reg ? "Registrar o que fiz" : "Criar tarefa";
  }
  // "Você pediu recentemente": as 5 últimas que a pessoa criou
  function renderRecentes() {
    const box = $("#at-recentes");
    const l = (A.atividades || []).filter((a) => a.criada_por === S.me.id && a.modo !== "registro")
      .sort((x, y) => String(y.criada_em).localeCompare(String(x.criada_em))).slice(0, 5);
    if (!l.length) return box.replaceChildren();
    const st = (a) => (a.status === "concluida" ? ["concluída", "c"] : a.esperando_aceite ? ["esperando aceite", "o"]
      : a.status === "aceita" ? [`com ${quemEsta(a)}`, "a"] : a.liberada_em ? ["foi para a equipe", "o"] : ["aberta", "o"]);
    box.replaceChildren(el("div", { class: "nt-recentes" }, el("h3", { text: "Você pediu recentemente" }),
      el("ul", {}, l.map((a) => { const [txt, cls] = st(a);
        const para = a.automatica ? "missão da equipe" : a.para_nomes?.length ? "para " + paraTxt(a) : "para a equipe";
        return el("li", {}, el("span", {}, el("b", { text: a.tipo_nome || "Tarefa" }), ` · ${a.cidade ? App.u.nomeCidade?.(a.cidade) || a.cidade : a.titulo} · ${para}`), el("span", { class: "nt-st " + cls, text: txt }));
      })),
      el("a", { class: "btn link", href: "#atividades/pendencias" }, "Ver a Minha fila")));
  }
  function renderNova() { preencherPessoas(); renderFormTarefa(); renderRecentes(); App.painel?.renderRecorrentes(); }

  $("#at-modo").addEventListener("change", (e) => { F.modo = e.target.value; renderFormTarefa(); });
  $("#at-destino").addEventListener("change", (e) => { F.destino = e.target.value; renderFormTarefa(); });
  $("#at-campos").addEventListener("change", (e) => { if (["motivo", "cidade"].includes(e.target.dataset.campo)) renderFormTarefa(); });
  // contato com entregador: o ID mostra quem é e completa a cidade pela ficha
  $("#at-campos").addEventListener("focusout", async (e) => {
    if (e.target.dataset.campo !== "id_app") return;
    const id = e.target.value.trim(), linha = $("#at-quem");
    if (!/^[A-Za-z0-9]{4,40}$/.test(id)) { linha.hidden = true; return; }
    let r; try { r = await rpc("quem_e", { p_id_app: id }); } catch (_) { return; }
    if (!r?.tem_ficha) { linha.textContent = "ID sem ficha: diga a cidade."; linha.hidden = false; return; }
    linha.textContent = `${r.nome}${r.cidade ? " · " + r.cidade : ""} (da ficha)`; linha.hidden = false;
    const cid = $("#at-campos [data-campo=cidade]"); if (cid && !cid.value && r.cidade) cid.value = r.cidade;
  });
  function limparForm() {
    $("#at-form").reset(); document.querySelectorAll("#at-para input").forEach((x) => (x.checked = false));
    $("#at-campos").dataset.tipo = ""; $("#at-quem").hidden = true; $("#at-erro").hidden = true;
    F.modo = "solicitacao"; F.destino = EQUIPE.includes(F.tipo) ? "equipe" : "responsavel"; renderFormTarefa();
  }
  $("#at-limpar").addEventListener("click", limparForm);
  $("#at-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const erro = $("#at-erro"); erro.hidden = true;
    const falta = (m) => { erro.textContent = m; erro.hidden = false; };
    const titulo = $("#at-titulo").value.trim();
    if (F.tipo === "livre" && !titulo) return falta("Escreva o que precisa ser feito.");
    const campos = lerCampos($("#at-campos"));
    const desc = $("#at-descricao").value.trim();
    if (campos.motivo === "Outro" && !desc) return falta("Conte nos detalhes qual é o motivo.");
    const reg = F.modo === "registro", equipe = EQUIPE.includes(F.tipo);
    const para = reg ? [] : F.destino === "eu" ? [S.me.id] : F.destino !== "pessoas" ? [] : [...document.querySelectorAll("#at-para input:checked")].map((x) => x.value);
    if (!reg && F.destino === "pessoas" && !para.length) return falta("Escolha pelo menos uma pessoa.");
    const btn = $("#at-enviar"); btn.disabled = true;
    try {
      const a = await rpc("criar_tarefa", { p_tipo: F.tipo, p_campos: campos, p_titulo: titulo || null, p_descricao: desc || null,
        p_para: para, p_modo: F.modo, p_responsavel: !reg && F.destino === "responsavel" });
      limparForm();
      // 0.2.0: o aviso diz para onde a tarefa foi
      const quem = (a?.para_nomes || []).filter((n) => n !== S.me.nome).join(", ");
      toast(reg ? "Registrado: entrou nos seus números."
        : a?.status === "aceita" ? "Tarefa criada. Ela já está com você."
        : a?.automatica ? "Missão da equipe criada: todos participam."
        : a?.esperando_aceite && quem ? `Pedido enviado para ${quem}. Tem 24 horas para aceitar.`
        : "Tarefa criada para toda a equipe.");
      await App.carregar();
    } catch (e) { falta(msgErro(e)); }
    finally { btn.disabled = false; }
  });
  $("#at-proxima").addEventListener("click", async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const a = await rpc("pegar_proxima");
      toast(a ? `Com você agora: ${a.titulo}` : "Nenhuma tarefa aberta para você agora.");
      await App.carregar();
    } catch (err) { toast(msgErro(err)); } finally { b.disabled = false; }
  });

  async function acaoAtividade(fn, args, btn, msg) {
    if (btn) btn.disabled = true;
    try { await rpc(fn, args); delete A.caixa["a" + args.p_id]; delete A.conf[args.p_id]; if (msg) toast(msg); await App.carregar(); }
    catch (e) { if (btn) btn.disabled = false; toast(msgErro(e)); await App.carregar(); }
  }

  // janelas: aguardando terceiro, pedir para alguém, comentários
  function janelaAguardar(a) {
    const mot = el("input", { maxlength: 300, placeholder: "Ex.: esperando o parceiro mandar os documentos" });
    const d = App.u.janela("Aguardando terceiro", el("p", { class: "meta", style: "margin-top:0", text: "O relógio da tarefa para e o prazo anda junto, até você retomar." }),
      el("label", {}, "Esperando o quê?", mot),
      el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: async (e) => {
        if (!mot.value.trim()) return mot.focus();
        await acaoAtividade("aguardar_terceiro", { p_id: a.id, p_motivo: mot.value.trim() }, e.currentTarget, "Tarefa pausada."); d.close();
      } }, "Pausar"), el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
    d.id = "janela-aguardar";
    setTimeout(() => mot.focus(), 30);
  }
  function janelaPedir(a) {
    const sel = el("select", { "aria-label": "Pessoa" }, el("option", { value: "", text: "Escolha a pessoa" }),
      ...S.pessoas.filter((p) => p.id !== S.me.id).map((p) => el("option", { value: p.id, text: p.nome })));
    const d = App.u.janela("Pedir para alguém", el("p", { style: "margin-top:0", text: a.titulo }), sel,
      el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: async (e) => {
        if (!sel.value) return sel.focus();
        await acaoAtividade("pedir_tarefa_para", { p_id: a.id, p_para: sel.value }, e.currentTarget, "Pedido enviado. A pessoa tem 24 horas para aceitar."); d.close();
      } }, "Pedir"), el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
  }
  // 0.10.1c (pedido do usuário): concluir a tarefa aberta no nome de quem fez, e não de quem clicou.
  // antes: chamado na hora de marcar (a tela inicial usa para buscar a lista de novo)
  function janelaFeitaPor(a, antes) {
    const sel = el("select", { "aria-label": "Quem fez" }, el("option", { value: "", text: "Escolha quem fez" }),
      ...S.pessoas.filter((p) => p.id !== S.me.id).map((p) => el("option", { value: p.id, text: p.nome })));
    const d = App.u.janela("Feita por alguém", el("p", { style: "margin-top:0", text: a.titulo }), sel,
      el("p", { class: "meta", text: "A tarefa fica concluída no nome dessa pessoa, que recebe um aviso." }),
      el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: async (e) => {
        if (!sel.value) return sel.focus();
        antes?.();
        await acaoAtividade("concluir_por_alguem", { p_id: a.id, p_quem: sel.value }, e.currentTarget, `Tarefa concluída por ${sel.selectedOptions[0].text}.`); d.close();
      } }, "Marcar como feita"), el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
  }
  async function janelaComentarios(a) {
    const lista = el("div", { class: "comentarios-tarefa" }, carregandoEl());
    const txt = el("textarea", { rows: 3, maxlength: 1000, placeholder: "Escreva… use @ e o nome para avisar alguém", id: "at-comentario" });
    const marcar = el("select", { "aria-label": "Marcar alguém", onchange: (e) => { if (e.target.value) { txt.value += (txt.value && !txt.value.endsWith(" ") ? " " : "") + "@" + e.target.value + " "; e.target.value = ""; txt.focus(); } } },
      el("option", { value: "", text: "@ Marcar alguém" }), ...S.pessoas.filter((p) => p.id !== S.me.id).map((p) => el("option", { value: p.nome, text: p.nome })));
    const carregar = async () => {
      const c = await rpc("comentarios_da_tarefa", { p_id: a.id });
      lista.replaceChildren(...(c.length ? c.map((x) => el("div", { class: "comentario" }, el("b", { text: x.por_nome }), el("span", { class: "meta", text: " · " + dt(x.em) }),
        el("div", { class: "rapido-texto", text: x.texto }))) : [el("p", { class: "meta", text: "Nenhum comentário ainda." })]));
    };
    const d = App.u.janela("Comentários: " + a.titulo, lista, txt,
      el("div", { class: "actions" }, marcar, el("button", { class: "btn primary", type: "button", onclick: async (e) => {
        const t = txt.value.trim(); if (!t) return txt.focus();
        const baixo = App.u.norm(t);
        const mencoes = S.pessoas.filter((p) => baixo.includes("@" + App.u.norm(p.nome))).map((p) => p.id);
        const b = e.currentTarget; b.disabled = true;
        try { await rpc("comentar_tarefa", { p_id: a.id, p_texto: t, p_mencoes: mencoes }); txt.value = ""; await carregar(); App.carregar(); }
        catch (err) { toast(msgErro(err)); } finally { b.disabled = false; }
      } }, "Comentar")));
    d.id = "janela-comentarios";
    carregar().catch((e) => lista.replaceChildren(el("p", { class: "warn-msg", text: msgErro(e) })));
  }

  function resumoCampos(a) {
    const c = a.campos || {}, mostrar = ["contato", "telefone", "pedido", "problema", "referencia", "motivo", "detalhe"];
    const partes = mostrar.filter((k) => c[k] && !(a.tipo === "contato_entregador" && k === "motivo")).map((k) => `${ROTULO_CAMPO[k] || k}: ${c[k]}`);
    if (c.id_app && App.abrirFicha) partes.unshift(null);
    return partes.length || c.id_app ? el("div", { class: "campos-tarefa" },
      c.id_app && App.abrirFicha ? el("button", { class: "link-ficha", type: "button", onclick: () => App.abrirFicha(c.id_app) }, "Ficha " + c.id_app) : null,
      ...partes.filter(Boolean).map((p) => el("span", { text: p }))) : null;
  }
  function blocoProgresso(a) {
    if (!a.meta) return null;
    return el("div", { class: "progresso-tarefa" },
      App.u.progresso(a.progresso, a.meta, `Progresso: ${a.progresso} de ${a.meta}`),  // 009l: <progress> nativo
      el("span", { class: "meta", text: `${a.progresso} de ${a.meta}${a.progresso_automatico ? (a.automatica ? ` (conta sozinho: ${a.tipo === "ativar_parceiro" ? "parceiros ativados" : "entregadores aprovados"} por qualquer pessoa da equipe, na cidade, desde que a tarefa foi criada)` : ` (conta sozinho: ${a.tipo === "ativar_parceiro" ? "parceiros ativados" : "entregadores aprovados"} por quem pegou, na cidade)`) : ""}${a.progresso >= a.meta ? ", meta atingida" : ""}` }),
      !a.progresso_automatico && a.pode_mexer && a.status !== "aberta" ? el("button", { class: "btn small", type: "button", onclick: (e) => acaoAtividade("avancar_tarefa", { p_id: a.id, p_delta: 1 }, e.currentTarget) }, "+1") : null,
      !a.progresso_automatico && a.pode_mexer && a.status !== "aberta" && a.progresso > 0 ? el("button", { class: "btn link", type: "button", onclick: (e) => acaoAtividade("avancar_tarefa", { p_id: a.id, p_delta: -1 }, e.currentTarget) }, "−1") : null);
  }
  function blocoChecklist(a) {
    const l = a.checklist || [];
    if (!l.length && !(a.status === "aceita" && a.pode_mexer)) return null;
    const feitos = l.filter((x) => x.feito).length;
    const novo = el("input", { maxlength: 200, placeholder: "Novo item", "aria-label": "Novo item do checklist" });
    const chave = "ck" + a.id;
    return el("details", { class: "checklist-tarefa", open: A.caixa[chave] ? true : null, ontoggle: (e) => { if (e.target.open) A.caixa[chave] = true; else delete A.caixa[chave]; } },
      el("summary", { text: l.length ? `Checklist ${feitos}/${l.length}` : "Checklist" }),
      el("ul", {}, l.map((x, i) => {
        const cb = el("input", { type: "checkbox", disabled: !a.pode_mexer || null }); cb.checked = !!x.feito;
        cb.addEventListener("change", () => { cb.blur(); acaoAtividade("checklist_tarefa", { p_id: a.id, p_acao: "marcar", p_indice: i }); });
        return el("li", {}, el("label", { class: "marcar" + (x.feito ? " feito" : "") }, cb, x.texto, x.feito && x.por_nome ? el("span", { class: "meta", text: ` · ${x.por_nome}` }) : null),
          a.pode_mexer ? el("button", { class: "btn link", type: "button", "aria-label": "Remover " + x.texto, onclick: () => acaoAtividade("checklist_tarefa", { p_id: a.id, p_acao: "remover", p_indice: i }) }, App.ic("fechar")) : null);
      })),
      a.pode_mexer ? el("form", { class: "actions", onsubmit: (e) => { e.preventDefault(); novo.blur(); if (novo.value.trim()) acaoAtividade("checklist_tarefa", { p_id: a.id, p_acao: "incluir", p_texto: novo.value.trim() }); } },
        novo, el("button", { class: "btn small", type: "submit" }, "Incluir")) : null);
  }

  function cartaoAtividade(a) {
    const espera = duracao(a.criada_em);
    const minAbrir = Math.max(0, 10 - Math.floor((Date.now() - new Date(a.criada_em)) / 60000));
    // 0.2.0: pedida para uma pessoa (24 horas para aceitar) ou para a equipe; as sugeridas antigas continuam com os 10 min
    const sug = a.sugeridas_nomes || [];
    const para = a.automatica ? "Missão da equipe"
      : a.para_nomes?.length && a.esperando_aceite ? `Pedida para ${paraTxt(a)}`
      : a.para_nomes?.length ? `Pedida para ${paraTxt(a)}`
      : a.liberada_em ? `Foi para a equipe (era para ${a.era_para_nome || "outra pessoa"}, ${devolvidaTxt(a)})`
      : !sug.length ? "Para todos"
      : a.para_todos ? `Sugerida para ${sug.join(", ")} · aberta para todos`
      : `Sugerida para ${sug.join(", ")} · abre para todos em ${minAbrir} min`;
    const atrasada = a.atrasada;
    const cx = A.caixa["a" + a.id];
    const antesDaMeta = a.automatica && (a.progresso || 0) < (a.meta || 0);  // 009y1d: concluir a atividade da equipe antes da meta pede o motivo
    const nota = cx ? el("textarea", { rows: "2", maxlength: "600", placeholder: antesDaMeta ? "Por que concluir antes de bater a meta? (obrigatório)" : "Como ficou? (opcional)", "aria-label": "Nota da conclusão", oninput: (e) => (cx.texto = e.target.value) }) : null;
    if (nota) nota.value = cx.texto;
    const prevPassou = a.status === "aceita" && a.previsao && new Date(a.previsao) < Date.now();
    const minha = a.sou_participante;
    const quemEsta = (a.participantes?.length ? a.participantes : [a.aceita_por_nome]).map((n) => (n === S.me.nome ? "você" : n)).join(", ");
    const tempos = a.status === "aberta" ? null
      : a.modo === "registro" ? "Registro do que já foi feito"
      : a.status === "concluida" ? (a.seg_execucao == null ? null : `Esperou ${tempo(a.seg_espera)} até alguém pegar · levou ${tempo(a.seg_execucao)}`)
      : `Esperou ${tempo(a.seg_espera)} até alguém pegar · trabalhando há ${tempo(a.seg_execucao)}`;
    return el("article", { class: "card tarefa-card" + (a.opcional_para_mim && a.status === "aberta" ? " opcional" : "") + (a.status === "concluida" ? " tratada" : "") + (atrasada ? " atrasada" : "") + (prevPassou ? " previsao-passou" : "") + (a.aguardando_desde ? " aguardando" : ""), "data-id": a.id, "data-tipo": a.tipo },
      el("div", { class: "head" },
        el("span", { class: "name" }, a.tipo !== "livre" ? el("span", { class: "tag tipo" }, App.icTipo(a.tipo), a.tipo_nome) : null,
          a.opcional ? el("span", { class: "tag opcional", text: a.opcional_para_mim ? "Opcional" : "Opcional para os outros" }) : null,
          a.recorrente ? el("span", { class: "tag", title: "Tarefa que se repete" }, App.ic("recorrente", { rotulo: "Tarefa que se repete" })) : null, a.titulo),
        a.status === "aberta" ? el("span", { class: "esperando" + (espera.velho ? " velho" : ""), text: `esperando há ${espera.txt}` }) : null),
      resumoCampos(a),
      a.descricao ? el("div", { class: "obs", text: a.descricao }) : null,
      // 009j (cartão enxuto): quem criou, quando, cidade, para quem e prazo numa linha só
      el("div", { class: "meta linha-tarefa" },
        `Por ${a.criada_por === S.me.id ? "você" : a.criada_por_nome} · ${dt(a.criada_em)}${a.cidade ? " · " + a.cidade : ""}${a.modo === "registro" ? " · Registro do que já foi feito" : " · " + para}`,
        a.prazo && a.status !== "concluida" ? el("span", {}, " · Prazo: ", a.aguardando_desde ? "parado enquanto aguarda terceiro" : App.u.prazo(a.prazo, a.criada_em)) : null),  // 009z5 (A5-20)  // 009z (M2)
      a.esperando_aceite && a.pessoal_ate ? el("div", { class: "bullet pendente" }, el("span", {}, App.u.aceite(a.pessoal_ate, "Aceite até"), ". Depois disso, vai para a equipe.")) : null,
      a.aguardando_desde ? el("div", { class: "bullet aguardando" }, el("span", {}, el("b", { icone: "aguardando" }, "Aguardando terceiro"), ` desde ${dt(a.aguardando_desde)}: ${a.aguardando_motivo}`)) : null,
      a.status === "aceita" && !a.aguardando_desde ? el("div", { class: "bullet pendente" }, el("span", {}, el("b", { text: "Em andamento" }), ` com ${quemEsta} desde ${dt(a.aceita_em)}`, tempos ? el("span", { class: "meta tempos", icone: "tempo" }, tempos) : null)) : null,
      a.pode_entrar ? el("div", { class: "bullet juntos" }, el("span", {}, el("b", { icone: "juntos" }, "Já tem gente trabalhando nela"), ` (${quemEsta}). Dá para entrar junto: as suas aprovações também contam.`)) : null,
      a.status === "aceita" ? App.u.previsao(a, "atividade", a.id, a.pode_prever) : null,
      a.status === "concluida" ? el("div", { class: "bullet concluida" }, el("span", {}, el("b", { text: "Concluída" }), ` por ${a.concluida_por_nome} em ${dt(a.concluida_em)}${a.nota ? " — " + a.nota : ""}`,
        tempos && a.modo !== "registro" ? el("span", { class: "meta tempos", icone: "tempo" }, tempos) : null)) : null,
      a.aguardando_desde && tempos ? el("div", { class: "meta tempos", icone: "tempo" }, tempos) : null,
      blocoProgresso(a),
      blocoChecklist(a),
      a.agradecimentos.length ? el("div", { class: "meta agradecimentos", icone: "agradecer" }, "Agradeceram: " + a.agradecimentos.join(", ")) : null,
      a.revisao ? el("div", { class: "bullet " + (a.revisao.resultado === "ok" ? "concluida" : "atrasada") }, el("span", {},
        el("b", { icone: a.revisao.resultado === "ok" ? "ok" : "ajustar" }, a.revisao.resultado === "ok" ? "Revisada: tudo certo" : "Revisada: pediu ajuste"), ` por ${a.revisao.por_nome}${a.revisao.comentario ? " — " + a.revisao.comentario : ""}`)) : null,
      el("div", { class: "actions" },
        a.pode_aceitar ? el("button", { class: "btn approve small", type: "button", onclick: (e) => acaoAtividade("aceitar_atividade", { p_id: a.id }, e.currentTarget, a.compartilhavel && !a.pessoal ? "Tarefa aceita. Outras pessoas ainda podem entrar junto." : "Tarefa aceita. Ela está com você.") }, a.esperando_aceite ? "Aceitar" : "Eu faço") : null,
        a.pode_devolver && !a.compartilhavel ? el("button", { class: "btn small", type: "button", onclick: () => janelaFeitaPor(a) }, "Feita por alguém") : null,
        a.pode_devolver ? el("button", { class: "btn small", type: "button", onclick: () => janelaDevolver(a) }, "Devolver") : null,
        a.pode_entrar ? el("button", { class: "btn approve small", type: "button", onclick: (e) => acaoAtividade("aceitar_atividade", { p_id: a.id }, e.currentTarget, "Você entrou na tarefa. Suas aprovações contam junto.") }, [App.ic("juntos"), "Entrar junto"]) : null,
        a.pode_pedir ? el("button", { class: "btn small", type: "button", onclick: () => janelaPedir(a) }, "Pedir para alguém") : null,
        a.cadastro_id && a.status !== "concluida" ? el("button", { class: "btn small", type: "button", onclick: () => App.abrirCadastro(a.cadastro_id) }, "Completar o cadastro") : null,
        a.pode_concluir && !cx ? el("button", { class: "btn approve small", type: "button", onclick: () => { A.caixa["a" + a.id] = { texto: "" }; render(); } }, "Concluir") : null,
        cx ? el("button", { class: "btn approve small", type: "button", onclick: (e) => acaoAtividade("concluir_atividade", { p_id: a.id, p_nota: cx.texto || null }, e.currentTarget, "Tarefa concluída.") }, "Confirmar conclusão") : null,
        cx ? el("button", { class: "btn link", type: "button", onclick: () => { delete A.caixa["a" + a.id]; render(); } }, "Cancelar") : null,
        a.pode_concluir && !a.pode_entrar && !cx && !a.aguardando_desde ? el("button", { class: "btn small", type: "button", onclick: () => janelaAguardar(a), icone: "aguardando" }, "Aguardando terceiro") : null,
        a.pode_concluir && !a.pode_entrar && a.aguardando_desde ? el("button", { class: "btn small primary", type: "button", onclick: (e) => acaoAtividade("aguardar_terceiro", { p_id: a.id, p_motivo: null }, e.currentTarget, "Tarefa retomada.") }, [App.ic("tocar"), "Retomar"]) : null,
        el("button", { class: "btn small quiet", type: "button", onclick: () => janelaComentarios(a), icone: "comentario", "aria-label": `Comentários${a.comentarios ? " (" + a.comentarios + ")" : ""}` }, a.comentarios ? String(a.comentarios) : "Comentar"),
        a.pode_agradecer ? el("button", { class: "btn small quiet", type: "button", "aria-pressed": String(a.agradeci), onclick: (e) => acaoAtividade("agradecer_tarefa", { p_id: a.id }, e.currentTarget, a.agradeci ? null : "Agradecimento enviado.") }, [App.ic("agradecer"), a.agradeci ? "Agradecido" : "Agradecer"]) : null,
        el("span", { class: "spacer" }),
        a.pode_excluir && a.status !== "concluida" ? (A.conf[a.id]
          ? el("span", {}, el("button", { class: "btn danger small", type: "button", onclick: (e) => acaoAtividade("excluir_atividade", { p_id: a.id }, e.currentTarget, "Tarefa excluída.") }, "Confirmar exclusão"),
              el("button", { class: "btn link", type: "button", onclick: () => { delete A.conf[a.id]; render(); } }, "Cancelar"))
          : el("button", { class: "btn quiet small", type: "button", onclick: () => { A.conf[a.id] = true; render(); } }, "Excluir")) : null),
      nota);
  }






  // 009x (AT4): só as N concluídas mais recentes (pede uma a mais para saber se há "Ver mais"); 0 = nenhuma.
  const listarAtividades = (n) => rpc("listar_atividades", { p_concluidas: n });
  App.listarAtividades = listarAtividades;

  App.modulo({
    id: "atividades", nome: "Tarefas",   // 009z35 (pedido do usuário): o menu passou a se chamar Tarefas
    abas: [
      { id: "nova", nome: "Nova tarefa", secao: "v-at-nova" },   // 009z36 (pedido do usuário): a primeira é só para criar
      { id: "pendencias", nome: "Minha fila", secao: "v-at-pendencias", contador: "c-at-pend", alerta: true },  // 009m: antes "Pendências"
      // 009m: o Painel foi para as Análises (aba "Tarefas") e os Avisos viraram item do menu de cima
    ],
    async carregarTipos() { A.tipos = await rpc("tipos_tarefa"); },
    async carregar(aba) {
      await Promise.all([
        aba === "nova" ? App.painel.carregarRecorrentes() : null,
        aba === "pendencias" && !A.hist && S.me.papel_bloqueios ? rpc("listar_tarefas", { p_status: "pendente", p_minhas: staffBloq() }).then((d) => (A.tarefas = d)) : null,  // 009z5 (A2-20): p_minhas só para quem trata; o suporte acompanha as que registrou
        aba === "pendencias" && S.me.papel_bloqueios ? rpc("lembretes_combinados").then((d) => (A.combinados = d)).catch(() => (A.combinados = [])) : null,  // 0.5.0
        aba === "pendencias" && S.me.papel_bloqueios ? rpc("meus_lembretes").then((d) => (A.lembretes = d)).catch(() => (A.lembretes = [])) : null,  // 009z4 (NF-9)
        listarAtividades(aba === "pendencias" && A.hist ? (A.concLimite || 50) + 1 : aba === "nova" ? 20 : 0).then((d) => (A.atividades = d)),
        aba === "nova" && !A.tipos ? rpc("tipos_tarefa").then((d) => (A.tipos = d)) : null,
        // 0.2.0: as 3 primeiras linhas do cartão "cadastros aguardando análise"
        // 0.2.1: até 200 (para contar os da sua cidade e pôr eles primeiro), com as cidades da pessoa
        aba === "pendencias" && !A.hist && staffAtiv() ? Promise.all([rpc("listar_cadastros_pagina", { p_pagina: 1, p_por: 200, p_status: "aguardando_analise" }), App.minhasCidades?.()])
          .then(([d]) => (A.cadPrev = d?.itens || [])).catch(() => (A.cadPrev = [])) : null,
      ]);
    },
    render(aba) { ({ nova: renderNova, pendencias: renderPendencias })[aba]?.(); },
    contadores() {
      App.contador("c-at-pend", totalPendencias() || 0);
      // 009v: as tarefas em aberto (sem dono, não criadas por mim) também contam; sem a 009v no banco, fica o para_aceitar
      // 0.2.0: as pedidas para mim não entram mais em abertas_para_pegar (esperam o meu aceite), então não descontam
      const at = S.resumo?.atividades || {}, abertas = at.abertas_para_pegar ?? 0;
      App.contador("c-at-menu", (totalPendencias() || 0) + abertas);   // 009u: o número também no menu
    },
    totalPendencias,
  });
  App.devolverTarefa = janelaDevolver;
  App.tarefaFeitaPor = janelaFeitaPor;
})();
