// Módulo "Bloqueios": registro com cálculo automático da punição, tratativas, painel, histórico e regras.
// As regras (ocorrência, horas, encerramento de parceria, tratativa) são calculadas no banco
// (supabase/002-bloqueios.sql); esta tela só mostra e chama as funções.
(() => {
  "use strict";
  const App = window.App;
  const { $, el, janela, norm, dt, dia, duracao, horas, toast, PAPEL, vazio, carregandoEl, rpc, msgErro,
          tabela, barras, baixarCSV } = App.u;
  const S = App.S;
  const B = {
    regras: null, lista: { ativos: null, todos: null }, abertos: new Set(), eventos: {}, tarefas: { pendente: null, concluida: null },
    metricas: null, previa: null, resultado: null, consulta: null, destaque: null,
    tratVer: "pendente", caixa: {}, confirmar: {}, tipo: "normal", rascunho: {}, pagina: 1, atencao: null,
  };
  const papel = () => S.me?.papel_bloqueios;
  const staff = () => ["moderador", "monitorador"].includes(papel());
  // corrigir um bloqueio: monitorador/moderador em qualquer um; o suporte nos marcados "revisar" e nos que registrou (008b)
  const podeCorrigir = (b) => !b.dados_pendentes && (staff() || (!!papel() && (!!b.revisar || b.registrado_por === S.me?.id)));
  const mod = () => papel() === "moderador";
  const render = () => App.render();
  const carregar = () => App.carregar();

  const SIT = { bloqueado: "Com restrição", liberado: "Liberado", liberado_antes: "Liberado antes do prazo", encerramento: "Parceria encerrada", revertido: "Encerramento revertido" };
  const pillSit = (s) => el("span", { class: "pill " + s, text: SIT[s] });
  const horasTxt = (h) => {
    if (h == null) return "Encerramento de parceria";
    h = Number(h);
    if (h < 1) return `${Math.round(h * 60)} min`;
    return h % 24 === 0 && h >= 48 ? `${h / 24} dias (${h} h)` : `${Math.round(h * 100) / 100} h`.replace(".", ",");
  };
  const punicaoTxt = (b) => (b.preventiva ? "Preventiva (sem prazo)" : horasTxt(b.horas));
  const TAREFA = { tratativa: "Tratativa", encerramento_parceria: "Encerramento de parceria", leves_acumuladas: "Contato por infrações leves", completar_dados: "Completar dados do entregador" };
  const ord = (n) => `${n}ª`;
  // 009z37 (pedido do usuário): a tratativa não atrasa mais (fecha sozinha quando a restrição termina);
  // no lugar do prazo, quando a restrição termina
  // 0.1.3: a preventiva não tem fim; espera o entregador falar com o responsável da cidade
  const aguardando = (b) => `aguardando contato${b.responsavel?.nome ? " com " + b.responsavel.nome : ""}`;
  const fimRestricao = (b) => {
    if (b?.preventiva) return b.situacao === "bloqueado" ? aguardando(b) : "";
    if (!b?.fim) return b?.horas == null && b?.id ? "encerramento de parceria" : "";
    const d = new Date(b.fim);
    return (d > Date.now() ? "restrição termina " : "restrição terminou ") + d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: App.u.FUSO });
  };
  // 009c: término "por volta das 15h" (hora cheia mais próxima)
  const termino = (iso) => {
    if (!iso) return "";
    const d = new Date(new Date(iso).getTime() + 30 * 60000);
    return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: App.u.FUSO })}, por volta das ${Number(d.toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: App.u.FUSO }))}h`;
  };
  // gera a mensagem ao entregador (sempre "restrição temporária" no texto); b = bloqueio (json_bloqueio ou o resultado do registro)
  // modelo e marcadores da mensagem de um bloqueio (também usado em Ferramentas → Mensagens prontas)
  function varsMensagem(b, extra = {}) {
    const chave = b.leve ? "leve" : b.situacao === "liberado_antes" ? "liberacao" : b.preventiva ? "restricao_preventiva" : b.horas == null ? "encerramento" : "restricao";
    // 0.1.3: o contato do responsável da cidade no fim; sem responsável (ou sem telefone), responder a mensagem
    const r = b.responsavel || {};
    const nomeInf = (b.infracao || "").replace(/\s*\(aviso\)\s*$/i, "");
    const v = {
      nome: App.mensagens.primeiroNome(b.nome) || "", cidade: b.cidade || "",
      infracao: b.leve ? nomeInf.charAt(0).toLowerCase() + nomeInf.slice(1) : nomeInf,
      regra: App.mensagens.explicacao(b.infracao_id) || "[explique a regra]",
      ocorrencia: b.ocorrencia ? ord(b.ocorrencia) : "", punicao: punicaoTxt(b), termino: termino(b.fim),
      agravante: b.agravante ? `Foi considerado também: ${b.agravante.charAt(0).toLowerCase() + b.agravante.slice(1)}.\n` : "",
      reincidencia: !b.leve && b.horas == null && b.ocorrencia > 1 ? `Esta foi a sua ${ord(b.ocorrencia)} ocorrência desse tipo, e a política prevê o encerramento a partir dela.\n` : "",
      leves_situacao: extra.leves ? ` Você está com ${extra.leves} de ${extra.limite}.` : "",
      responsavel: r.nome || "a equipe", contato_responsavel: r.telefone || "",
      contato_final: r.nome && r.telefone ? `Dúvidas? Fale com ${r.nome}: ${r.telefone}.` : "Dúvidas? É só responder esta mensagem que a nossa equipe analisa.",
      ...extra.vars };
    return { chave, v };
  }
  // 0.8.1: restrição com "o entregador não pode saber ainda": no lugar da mensagem, o aviso + a observação
  const avisoSigilo = (b) => "ATENÇÃO: VERIFICAR COM O RESPONSÁVEL ANTES DE ENVIAR MENSAGEM" + (b.observacao?.trim() ? ` (${b.observacao.trim()})` : "");
  const abrirSigilo = (b) => App.mensagens.abrir(null, null, "Mensagem ao entregador", { texto: avisoSigilo(b) });
  const etiquetaSigilo = (b) => b.sigilo ? el("span", { class: "tag sigilo", title: b.sigilo_por_nome ? `Marcado por ${b.sigilo_por_nome}${b.sigilo_em ? " em " + dt(b.sigilo_em) : ""}` : "",
    text: "Entregador ainda não sabe" }) : null;
  // marcar: quem registra restrições; desmarcar: monitorador, moderador ou quem marcou (o banco confere)
  async function marcarSigilo(b, marcar, botao, depois) {
    if (botao) botao.disabled = true;
    try {
      const n = await rpc("marcar_sigilo_restricao", { p_bloqueio: b.id, p_marcar: marcar });
      if (n) Object.assign(b, { sigilo: n.sigilo, sigilo_por_nome: n.sigilo_por_nome, sigilo_em: n.sigilo_em, pode_tirar_sigilo: n.pode_tirar_sigilo });
      toast(marcar ? "Marcado: a mensagem gerada vira um aviso para falar com o responsável." : "Pronto: a mensagem ao entregador voltou ao normal.");
      if (depois) depois(); else { render(); carregar(); }
    } catch (e) { toast(msgErro(e)); if (botao) botao.disabled = false; }
  }
  // a caixinha dos formulários e a marca logo depois de gravar (devolve a restrição já com a marca)
  const caixaSigilo = (id, marcada = false, onchange) => { const c = el("input", { type: "checkbox", id, onchange }); c.checked = marcada;
    return el("label", { for: id, class: "sigilo-caixa" }, c, " ", el("span", {}, "O entregador não pode saber da restrição ainda")); };
  async function aplicarSigilo(b, marcada) {
    if (!marcada || !b?.id) return b;
    try { const n = await rpc("marcar_sigilo_restricao", { p_bloqueio: b.id, p_marcar: true }); return { ...b, ...n, nome: b.nome || n?.nome }; }
    catch (e) { toast("Restrição registrada, mas a marca “não pode saber ainda” não foi salva: " + msgErro(e)); return b; }
  }
  const botaoSigilo = (b, depois, classe = "btn link") => !S.me?.papel_bloqueios || b.leve || !["bloqueado", "encerramento"].includes(b.situacao) ? null
    : b.sigilo ? (b.pode_tirar_sigilo ? el("button", { class: classe, type: "button", onclick: (e) => { e.stopPropagation(); marcarSigilo(b, false, e.currentTarget, depois); } }, "Entregador já pode saber") : null)
    : el("button", { class: classe, type: "button", onclick: (e) => { e.stopPropagation(); marcarSigilo(b, true, e.currentTarget, depois); } }, "Entregador não pode saber ainda");
  async function gerarMensagem(b, extra = {}) {
    try { await App.mensagens.carregar(); } catch (e) { return toast(msgErro(e)); }
    if (b.sigilo) return abrirSigilo(b);
    const { chave, v } = varsMensagem(b, extra);
    App.mensagens.abrir(chave, v);
  }
  // 009z4 (LG-3): mensagem a partir da tratativa; depois de copiar, "Contato feito: concluir a tratativa"
  async function mensagemTratativa(b, tarefa) {
    try { await App.mensagens.carregar(); } catch (e) { return toast(msgErro(e)); }
    if (b.sigilo) return abrirSigilo(b);
    const { chave, v } = varsMensagem(b);
    // 0.1.7: na preventiva, a mensagem pede para o entregador procurar o responsável: o contato ainda não foi feito
    App.mensagens.abrir(tarefa.tipo === "leves_acumuladas" ? "leve" : chave, v, null, b.preventiva ? {} : { depois: { rotulo: "Contato feito: concluir a tratativa",
      fn: (btn) => concluir(tarefa.id, "Contato feito com a mensagem pronta.", btn, b.id) } });
  }
  const tratativaMinha = (b) => staff() && b.tarefa?.status === "pendente" && (mod() || b.tarefa.responsavel_email === S.me.email);
  const botaoMensagem = (b, extra) => el("button", { class: "btn", type: "button", onclick: (e) => { e.stopPropagation(); gerarMensagem(b, extra); } }, "Gerar mensagem");

  function falta(iso) {
    const min = Math.max(0, Math.round((new Date(iso) - Date.now()) / 60000));
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60), m = min % 60;
    if (h < 48) return m && h < 10 ? `${h} h ${m} min` : `${h} h`;
    return `${Math.round(h / 24)} dias`;
  }
  const infracoes = (leve = false) => (B.regras?.infracoes || []).filter((i) => !!i.leve === leve);
  const todasInfracoes = () => (B.regras?.infracoes || []);
  const cidadesAtivas = () => (B.regras?.cidades || []).filter((c) => c.ativa);
  const respDaCidade = (nome) => { const c = (B.regras?.cidades || []).find((x) => x.nome === nome); return c?.responsavel_valido ? c.responsavel_nome : "Moderadores"; };
  const buscaB = (b, q) => !q || norm([b.id_app, b.nome, b.cidade, b.infracao, b.registrado_por_nome, b.tarefa?.responsavel_nome].join(" ")).includes(norm(q));
  function preencher(sel, opcoes, primeiro) {
    const cur = sel.value, sig = opcoes.map(([v]) => v).join("|");
    if (sel.dataset.sig === sig) return;
    sel.dataset.sig = sig;
    sel.replaceChildren(el("option", { value: "", text: primeiro }), ...opcoes.map(([v, t]) => el("option", { value: v, text: t })));
    sel.value = opcoes.some(([v]) => String(v) === cur) ? cur : "";
  }
  const opcCidades = (lista) => [...new Set(lista.map((b) => b.cidade).filter(Boolean))].sort().map((c) => [c, c]);
  const opcInfracoes = () => todasInfracoes().map((i) => [String(i.id), i.leve ? `${i.nome} (leve)` : i.nome]);

  // ---------- cartão de um bloqueio (tratativas, bloqueados agora, meus registros) ----------
  function bulletTratativa(b) {
    const t = b.tarefa;
    if (!t) return el("div", { class: "bullet sem", text: b.leve ? "Infração leve: sem tratativa (conta para o limite de leves)." : "Sem tratativa: restrição de menos de 10 h." });
    const tipo = TAREFA[t.tipo] || "Tratativa";
    if (t.status === "pendente") return el("div", { class: "bullet " + (t.atrasada ? "atrasada" : "pendente") }, el("span", {},
      // 009z5 (A5-4): um tempo só: a contagem do prazo ("vence em…"/"venceu há…"); sem prazo, "há N"
      el("b", { text: t.atrasada ? `${tipo} atrasada` : `${tipo} pendente` }),
      ` com ${t.tipo === "completar_dados" ? "o monitoramento" : t.responsavel_nome} · `,
      t.tipo !== "completar_dados" && fimRestricao(b) ? fimRestricao(b) : `há ${duracao(t.criada_em).txt}`,
      t.realocada_em ? ` · realocada por ${t.realocada_por_nome} em ${dt(t.realocada_em)}` : ""));
    return el("div", { class: "bullet concluida" }, el("span", {},
      el("b", { text: `${tipo} realizada` }),
      t.importada ? " (registro importado da planilha)" : ` por ${t.concluida_por_nome} em ${dt(t.concluida_em)}`,
      t.nota ? ` — ${t.nota}` : ""));
  }
  // versão curta para a tabela do Histórico: situação em negrito + quem e quando (a nota vai no histórico aberto)
  function tratativaCurta(b) {
    const t = b.tarefa, data = (iso) => iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: App.u.FUSO }) : "";
    if (!t) return el("div", { class: "bullet sem trat-curta" }, el("span", {}, el("b", { text: b.leve ? "Leve" : "Sem tratativa" }),
      el("span", { class: "meta", text: b.leve ? "conta para o limite" : "menos de 10 h" })));
    const tipo = t.tipo === "tratativa" ? "" : (TAREFA[t.tipo] || "") + ": ";
    if (t.status === "pendente") return el("div", { class: "bullet trat-curta " + (t.atrasada ? "atrasada" : "pendente") }, el("span", {},
      el("b", { text: tipo + (t.atrasada ? "Atrasada" : "Pendente") }),
      el("span", { class: "meta", text: `com ${t.tipo === "completar_dados" ? "o monitoramento" : t.responsavel_nome || "os moderadores"} · há ${duracao(t.criada_em).txt}` })));
    return el("div", { class: "bullet concluida trat-curta", title: t.nota || null }, el("span", {},
      el("b", { text: tipo + "Realizada" }),
      el("span", { class: "meta", text: t.importada ? "veio da planilha" : `por ${t.concluida_por_nome} · ${data(t.concluida_em)}` + (t.nota ? " · com nota" : "") })));
  }
  function cardBloqueio(b, { acoes = true } = {}) {
    const sit = b.situacao;
    const cx = B.caixa[b.id];
    const tarefaMinha = staff() && b.tarefa?.status === "pendente" && (mod() || b.tarefa.responsavel_email === S.me.email || b.tarefa.tipo === "completar_dados");
    const completar = b.tarefa?.tipo === "completar_dados";
    const destacado = B.destaque === b.id;
    const classe = "card " + (sit === "encerramento" ? "encerramento" : sit === "revertido" ? "revertido" : b.tarefa?.status === "concluida" ? "tratada" : "bq")
      + (b.tarefa?.atrasada ? " atrasada" : "") + (b.tarefa?.status === "pendente" && b.tarefa.previsao && new Date(b.tarefa.previsao) < Date.now() ? " previsao-passou" : "") + (destacado ? " destaque" : "");
    return el("article", { class: classe, "data-id": b.id },
      el("div", { class: "head" },
        el("span", { class: "name" }, linkFicha(b), App.u.copiavel(b.id_app, "ID " + b.id_app), pillSit(sit), b.leve ? el("span", { class: "tag", text: "LEVE" }) : null, etiquetaSigilo(b), destacado ? el("span", { class: "tag", text: "RECÉM-REGISTRADO" }) : null),
        el("span", { class: "espera" + (sit === "bloqueado" ? "" : " velho"), text: sit === "bloqueado" ? `libera em ${falta(b.fim)}` : sit === "encerramento" ? "definitivo" : "" })),
      el("dl", { class: "fields" },
        fld(b.leve ? "Infração leve" : "Infração", b.infracao),
        fld("Ocorrência", b.leve ? "Conta para o limite de leves" : b.ocorrencia < b.ocorrencia_total ? `${ord(b.ocorrencia)} para a punição (${ord(b.ocorrencia_total)} no histórico)` : ord(b.ocorrencia)),
        fld("Punição", punicaoTxt(b)),
        fld("Início", dt(b.inicio)),
        fld("Fim", b.preventiva && b.situacao === "bloqueado" ? aguardando(b) : b.fim ? dt(b.fim) : "—"),
        fld("Cidade", b.cidade),
        fld("Registrado por", b.registrado_por === S.me.id ? "Você" : b.registrado_por_nome)),
      alertaRevisar(b),
      b.dados_pendentes ? (tarefaMinha && completar
        ? el("button", { class: "alerta-revisar", type: "button", onclick: () => abrir(b.id, "completar") }, "ID sem cadastro: completar nome e cidade ›")
        : el("span", { class: "alerta-revisar", text: "ID sem cadastro: o monitoramento vai completar nome e cidade." })) : null,
      b.gerou_bloqueio ? el("div", { class: "motivo", text: "Esta infração leve atingiu o limite e gerou uma restrição normal." }) : null,
      b.observacao ? el("div", { class: "obs", text: b.observacao }) : null,
      sit === "liberado_antes" || sit === "revertido" ? el("div", { class: "obs" }, el("b", { text: `${sit === "revertido" ? "Encerramento revertido" : "Liberado antes do prazo"} por ${b.liberado_por_nome} em ${dt(b.liberado_em)}: ` }), b.motivo_liberacao) : null,
      bulletTratativa(b),
      b.tarefa?.status === "pendente" ? App.u.previsao(b.tarefa, "tarefa", b.tarefa.id, tarefaMinha) : null,
      acoes ? el("div", { class: "actions" },
        tarefaMinha ? el("button", { class: "btn approve", type: "button", onclick: () => abrir(b.id, completar ? "completar" : "tratar") },
          completar ? "Completar dados" : b.tarefa.tipo === "encerramento_parceria" ? "Marcar encerramento como tratado" : "Marcar tratativa como resolvida") : null,
        tarefaMinha && !completar ? el("button", { class: "btn", type: "button", onclick: () => mensagemTratativa(b, b.tarefa) }, "Gerar mensagem") : null,
        mod() && b.tarefa?.status === "pendente" && b.tarefa.tipo !== "completar_dados" ? el("button", { class: "btn link", type: "button", onclick: () => realocar(b.tarefa, b) }, "Realocar") : null,
        el("button", { class: "btn link", type: "button", onclick: () => abrirFicha(b.id_app) }, "Consultar entregador"),
        botaoAnexos(b),
        podeCorrigir(b) ? el("button", { class: "btn link", type: "button", onclick: () => abrirCorrecao(b) }, "Corrigir dados") : null,
        botaoSigilo(b),
        el("span", { class: "spacer" }),
        staff() && (sit === "bloqueado" || sit === "encerramento") ? el("button", { class: "btn quiet small", type: "button", onclick: () => abrir(b.id, "liberar") }, sit === "encerramento" ? "Reverter encerramento…" : "Liberar antes do prazo…") : null) : null,
      cx ? caixa(b, cx) : null);
  }
  const fld = (k, v) => el("div", {}, el("dt", { text: k }), el("dd", { text: v || "—" }));

  // ---------- alerta "revisar" e correção de um bloqueio (monitorador e moderador) ----------
  function alertaRevisar(b, curto = false) {
    if (!b.revisar) return null;
    const txt = curto ? "revisar" : "Revisar: " + b.revisar;
    return podeCorrigir(b)
      ? el("button", { class: "alerta-revisar", type: "button", title: "Revisar: " + b.revisar, onclick: (e) => { e.stopPropagation(); abrirCorrecao(b); } }, txt + " ›")
      : el("span", { class: "alerta-revisar", title: b.revisar, text: txt });
  }
  const EVB = { registrado: "Registrado", liberado_antes: "Liberado antes do prazo", tratativa_concluida: "Tratativa realizada", corrigido: "Dados corrigidos", revisado: "Marcado como revisado", realocada: "Tratativa realocada", pendencia_resolvida: "Pendência resolvida", sigilo_marcado: "Marcado: o entregador ainda não pode saber", sigilo_desmarcado: "Liberada a mensagem ao entregador" };
  function opcoesCidade(atual) {
    const nomes = (B.regras?.cidades || []).filter((c) => c.ativa || c.nome === atual).map((c) => c.nome);
    return [el("option", { value: "", text: atual ? "Escolha a cidade" : "Sem cidade (escolha uma, se souber)" }), ...nomes.map((n) => el("option", { value: n, text: n }))];
  }
  function abrirCorrecao(b) {
    const id = el("input", { class: "mono", maxlength: "40", autocomplete: "off", spellcheck: "false", oninput: (e) => (e.target.value = e.target.value.replace(/[^A-Za-z0-9]/g, "")) });
    id.value = b.id_app;
    const nome = el("input", { maxlength: "120", autocomplete: "off" }); nome.value = b.nome;
    const cid = el("select", {}, ...opcoesCidade(b.cidade)); cid.value = b.cidade || "";
    const mot = el("textarea", { maxlength: "300", rows: "2", placeholder: "Ex.: ID conferido no aplicativo; nome completo confirmado com o entregador." });
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const contexto = el("div", { style: "display:grid;gap:8px" }, el("p", { class: "meta", style: "margin:0", text: "Carregando o histórico deste ID…" }));
    const mudou = () => id.value.trim() !== b.id_app || nome.value.trim() !== b.nome || (cid.value || null) !== (b.cidade || null);
    async function enviar(btn, soRevisado) {
      erro.hidden = true;
      if (!soRevisado && !mudou()) { erro.textContent = b.revisar ? "Nada foi alterado. Se os dados estão certos, use “Os dados estão certos”." : "Nada foi alterado."; erro.hidden = false; return; }
      if (!soRevisado && !mot.value.trim()) { erro.textContent = "Informe o motivo da correção."; erro.hidden = false; mot.focus(); return; }
      btn.disabled = true;
      try {
        await rpc("corrigir_bloqueio", soRevisado
          ? { p_bloqueio: b.id, p_id_app: b.id_app, p_nome: b.nome, p_cidade: b.cidade, p_motivo: mot.value.trim() || null }
          : { p_bloqueio: b.id, p_id_app: id.value.trim(), p_nome: nome.value.trim(), p_cidade: cid.value || null, p_motivo: mot.value.trim() });
        d.close();
        toast(soRevisado ? "Marcado como revisado." : "Restrição corrigida. A correção ficou no histórico.");
        await carregar();
        if (B.consulta?.q) reconsultar();
      } catch (e) { btn.disabled = false; erro.textContent = msgErro(e); erro.hidden = false; }
    }
    const d = janela(b.revisar ? "Revisar registro" : "Corrigir dados da restrição",
      b.revisar ? el("div", { class: "alerta-revisar bloco" }, el("b", { text: "Por que revisar: " }), b.revisar) : null,
      el("p", { class: "meta", style: "margin:0", text: `${b.infracao}${b.leve ? " (leve)" : ""} · ${dt(b.inicio)} · ${punicaoTxt(b)} · registrado por ${b.registrado_por_nome}` }),
      el("div", { class: "grid2" },
        el("label", {}, "ID do entregador", id),
        el("label", {}, "Nome do entregador", nome)),
      el("label", {}, "Cidade", cid),
      el("label", {}, "Motivo da correção (obrigatório se alterar algo)", mot),
      el("p", { class: "meta", style: "margin:0", text: "A punição aplicada e a ocorrência gravada não mudam. A correção fica no histórico da restrição e na ficha do entregador." }),
      erro,
      el("div", { class: "actions" },
        el("button", { class: "btn primary", type: "button", onclick: (e) => enviar(e.currentTarget, false) }, "Salvar correção"),
        b.revisar ? el("button", { class: "btn", type: "button", onclick: (e) => enviar(e.currentTarget, true) }, "Os dados estão certos") : null,
        el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")),
      contexto);
    // outros registros com este ID e histórico deste bloqueio, para ajudar a decidir
    Promise.all([rpc("consultar_entregador", { p_busca: b.id_app }), rpc("eventos_do_bloqueio", { p_bloqueio: b.id })]).then(([c, ev]) => {
      const outros = (c.bloqueios || []).filter((x) => x.id !== b.id && x.id_app.toLowerCase() === b.id_app.toLowerCase());
      const ficha = (c.entregadores || []).find((e) => e.id_app === b.id_app.toLowerCase());
      contexto.replaceChildren(...[
        ficha?.nome ? el("p", { class: "meta", style: "margin:0", text: `Cadastro do entregador com este ID: ${ficha.nome}${ficha.cidade ? " · " + ficha.cidade : ""}.` }) : null,
        el("h4", { style: "margin:4px 0 0", text: outros.length ? `Outros ${outros.length} registro(s) com este ID` : "Nenhum outro registro com este ID" }),
        outros.length ? el("ol", { class: "timeline" }, outros.slice(0, 15).map((x) => el("li", {}, el("b", { text: dt(x.inicio) }), ` · ${x.nome} · ${x.cidade || "sem cidade"} · ${x.infracao}${x.leve ? " (leve)" : ""}`))) : null,
        ev.length ? el("h4", { style: "margin:4px 0 0", text: "Histórico deste registro" }) : null,
        ev.length ? el("ol", { class: "timeline" }, ev.map((x) => el("li", {}, el("b", { text: dt(x.em) }), ` · ${EVB[x.tipo] || x.tipo}${x.por_nome ? " por " + x.por_nome : ""}${x.detalhe ? " · " + x.detalhe : ""}`))) : null].filter(Boolean));
    }).catch(() => contexto.replaceChildren());
  }
  // 009z14b: ID com nomes diferentes nas restrições: corrigir cada registro ou, se for a mesma pessoa, usar o nome da ficha em todos
  function abrirNomesDiferentes(f, seus) {
    const grupos = new Map();
    for (const b of seus) { const k = b.nome || "(sem nome)"; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(b); }
    const trocar = f.nome ? seus.filter((b) => podeCorrigir(b) && (b.nome || "").trim().toLowerCase() !== f.nome.trim().toLowerCase()) : [];
    const mot = el("textarea", { maxlength: "300", rows: "2", "aria-label": "Motivo", placeholder: "Ex.: conferido no aplicativo: é o mesmo entregador, o nome estava escrito errado." });
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    async function mesmaPessoa(btn) {
      erro.hidden = true;
      if (!mot.value.trim()) { erro.textContent = "Informe o motivo."; erro.hidden = false; mot.focus(); return; }
      btn.disabled = true;
      try {
        for (const b of trocar) await rpc("corrigir_bloqueio", { p_bloqueio: b.id, p_id_app: b.id_app, p_nome: f.nome, p_cidade: b.cidade, p_motivo: mot.value.trim() });
        d.close();
        toast(`${App.u.plural(trocar.length, "registro corrigido", "registros corrigidos")} com o nome ${f.nome}. A correção ficou no histórico.`);
        await carregar();
        if (B.consulta?.q) reconsultar();
      } catch (e) { btn.disabled = false; erro.textContent = msgErro(e); erro.hidden = false; }
    }
    const d = janela("Nomes diferentes neste ID",
      el("p", { class: "meta", style: "margin:0", text: `O ID ${f.id_app} aparece com ${grupos.size} nomes. Se forem pessoas diferentes, corrija o ID de cada registro que não é deste entregador. A punição e a ocorrência gravadas não mudam.` }),
      ...[...grupos].map(([nome, lista]) => el("div", { class: "nomes-grupo" },
        el("h4", { style: "margin:8px 0 4px", text: `${nome} · ${App.u.plural(lista.length, "registro", "registros")}` }),
        el("ul", { class: "lista-nomes" }, lista.map((b) => el("li", {},
          el("span", { text: `${dt(b.inicio)} · ${b.infracao}${b.leve ? " (leve)" : ""} · ${b.cidade || "sem cidade"}` }),
          podeCorrigir(b) ? el("button", { class: "btn small", type: "button", onclick: () => { d.close(); abrirCorrecao(b); } }, "Corrigir") : null))))),
      trocar.length ? el("div", { class: "box", style: "display:grid;gap:8px;margin-top:8px" },
        el("h4", { style: "margin:0", text: "É a mesma pessoa?" }),
        el("p", { class: "meta", style: "margin:0", text: `Troca o nome de ${App.u.plural(trocar.length, "registro", "registros")} para “${f.nome}”, o nome da ficha.` }),
        el("label", {}, "Motivo (obrigatório)", mot), erro,
        el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: (e) => mesmaPessoa(e.currentTarget) }, `É a mesma pessoa: usar “${f.nome}” em todos`))) : null,
      el("div", { class: "actions" }, el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Fechar")));
  }
  function abrir(id, acao) { B.caixa[id] = B.caixa[id]?.acao === acao ? undefined : { acao, texto: "" }; render(); }
  function caixa(b, cx) {
    if (cx.acao === "completar") {
      const nome = el("input", { "aria-label": "Nome do entregador", placeholder: "Nome do entregador", maxlength: "120", oninput: (e) => (cx.nome = e.target.value) });
      nome.value = cx.nome || "";
      const cid = el("select", { "aria-label": "Cidade", onchange: (e) => (cx.cidade = e.target.value) }, el("option", { value: "", text: "Escolha a cidade" }), ...cidadesAtivas().map((c) => el("option", { value: c.nome, text: c.nome })));
      cid.value = cx.cidade || "";
      return el("div", { class: "box" },
        el("p", { class: "meta", style: "margin:0", text: `Vale para todos os registros do ID ${b.id_app} que estão sem dados. Depois disso, as tarefas vão para o responsável da cidade.` }),
        el("div", { class: "grid2" }, nome, cid),
        el("div", { class: "actions" },
          el("button", { class: "btn approve small", type: "button", onclick: (e) => completarDados(b, cx, e.currentTarget) }, "Salvar dados"),
          el("button", { class: "btn link", type: "button", onclick: () => { delete B.caixa[b.id]; render(); } }, "Cancelar")));
    }
    const tratar = cx.acao === "tratar";
    const reverter = !tratar && b.situacao === "encerramento";
    const txt = el("textarea", { maxlength: "600", rows: "2", placeholder: tratar ? "O que foi feito? (opcional) Ex.: entregador orientado por telefone." : reverter ? "Por que o encerramento está sendo revertido? (obrigatório)" : "Motivo da liberação (obrigatório)", "aria-label": tratar ? "Nota da tratativa" : reverter ? "Motivo da reversão" : "Motivo da liberação", oninput: (e) => (cx.texto = e.target.value) });
    txt.value = cx.texto;
    return el("div", { class: "box" + (tratar ? "" : " encerrar") },
      el("p", { class: "meta", style: "margin:0", text: tratar && b.preventiva
        ? "Escreva o que foi conversado. Marcar como resolvida libera a restrição preventiva e quem registrou recebe um aviso."
        : tratar
        ? "Marcar como resolvida NÃO libera a restrição: ela continua até o fim do prazo. Quem registrou recebe um aviso."
        : reverter ? "A parceria deixa de estar encerrada e o entregador volta a poder trabalhar. Quem registrou recebe um aviso com o motivo."
        : "O entregador volta a poder trabalhar agora. Quem registrou recebe um aviso com o motivo." }),
      txt,
      el("div", { class: "actions" },
        el("button", { class: tratar ? "btn approve small" : "btn danger small", type: "button", onclick: (e) => (tratar ? concluir(b.tarefa.id, cx.texto, e.currentTarget, b.id) : liberar(b, cx.texto, e.currentTarget)) }, tratar ? "Confirmar" : reverter ? "Confirmar reversão" : "Confirmar liberação"),
        el("button", { class: "btn link", type: "button", onclick: () => { delete B.caixa[b.id]; render(); } }, "Cancelar")));
  }
  async function concluir(tarefaId, nota, btn, bloqueioId) {
    btn.disabled = true;
    try {
      await rpc("concluir_tratativa", { p_tarefa: tarefaId, p_nota: nota || null });
      if (bloqueioId) delete B.caixa[bloqueioId];
      toast("Tratativa registrada.");
      await carregar();
      return true;
    } catch (e) { btn.disabled = false; toast(msgErro(e)); return false; }
  }
  async function completarDados(b, cx, btn) {
    if (!String(cx.nome || "").trim() || !cx.cidade) return toast("Preencha o nome e a cidade.");
    btn.disabled = true;
    try { await rpc("completar_dados_bloqueio", { p_tarefa: b.tarefa.id, p_nome: cx.nome, p_cidade: cx.cidade }); delete B.caixa[b.id]; toast("Dados do entregador completados."); await carregar(); }
    catch (e) { btn.disabled = false; toast(msgErro(e)); }
  }
  async function liberar(b, motivo, btn) {
    const reverter = b.situacao === "encerramento";
    if (!String(motivo || "").trim()) return toast(reverter ? "Informe o motivo para reverter o encerramento." : "Informe o motivo da liberação.");
    btn.disabled = true;
    try { await rpc("liberar_bloqueio", { p_bloqueio: b.id, p_motivo: motivo }); delete B.caixa[b.id]; toast(reverter ? `Encerramento de ${b.nome} revertido.` : `${b.nome} foi liberado.`); await carregar(); }
    catch (e) { btn.disabled = false; toast(msgErro(e)); }
  }
  // ---------- anexos (até 3 por bloqueio; imagens comprimidas aqui no navegador) ----------
  const podeAnexos = (b) => staff() || b.registrado_por === S.me.id;
  const botaoAnexos = (b) => podeAnexos(b)
    ? el("button", { class: "btn link", type: "button", onclick: () => abrirAnexos(b) }, b.anexos ? `Anexos (${b.anexos})` : "Anexar…") : null;
  const LIMITE = 300 * 1024, ALVO = 200 * 1024;
  const kb = (n) => `${Math.max(1, Math.round(n / 1024))} KB`;
  const paraBase64 = (blob) => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = erro; r.readAsDataURL(blob); });
  async function comprimir(arquivo) {
    const url = URL.createObjectURL(arquivo);
    try {
      const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error("Não foi possível abrir a imagem.")); i.src = url; });
      let lado = 1600, qualidade = 0.8, blob = null;
      for (let i = 0; i < 8; i++) {
        const esc = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * esc)); c.height = Math.max(1, Math.round(img.naturalHeight * esc));
        const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
        blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", qualidade));
        if (blob.size <= ALVO) break;
        if (qualidade > 0.5) qualidade -= 0.15; else lado = Math.round(lado * 0.75);
      }
      return blob;
    } finally { URL.revokeObjectURL(url); }
  }
  function abrirAnexos(b) {
    const lista = el("ul", { class: "anexos" }, el("li", { class: "meta", text: "Carregando…" }));
    const previa = el("div");
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const arquivo = el("input", { type: "file", accept: "image/jpeg,image/png,image/webp,application/pdf", hidden: true });
    const btnEscolher = el("button", { class: "btn", type: "button", onclick: () => arquivo.click() }, "Escolher imagem ou PDF");
    let itens = [];
    async function atualizar() {
      try { itens = await rpc("listar_anexos", { p_bloqueio: b.id }); }
      catch (e) { itens = []; erro.textContent = msgErro(e); erro.hidden = false; }
      btnEscolher.disabled = itens.length >= 3;
      lista.replaceChildren(...(itens.length ? itens.map((a) => el("li", {},
        el("span", {}, el("b", { text: a.nome }), ` · ${kb(a.tamanho)} · ${a.por_nome || "—"} · ${dt(a.em)}`),
        el("span", {},
          el("button", { class: "btn link", type: "button", onclick: (e) => ver(a, e.currentTarget) }, a.tipo === "application/pdf" ? "Baixar" : "Ver"),
          a.pode_excluir ? el("button", { class: "btn link", type: "button", onclick: (e) => excluirAnexo(a, e.currentTarget) }, "Excluir") : null)))
        : [el("li", { class: "meta", text: "Nenhum anexo nesta restrição." })]));
    }
    async function ver(a, btn) {
      btn.disabled = true;
      try {
        const d = await rpc("baixar_anexo", { p_id: a.id });
        const bytes = Uint8Array.from(atob(d.base64), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: d.tipo }));
        if (d.tipo === "application/pdf") {
          const link = el("a", { href: url, download: d.nome }); document.body.append(link); link.click(); link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
        } else previa.replaceChildren(el("img", { class: "previa-anexo", src: url, alt: d.nome }));
      } catch (e) { toast(msgErro(e)); }
      btn.disabled = false;
    }
    async function excluirAnexo(a, btn) {
      btn.disabled = true;
      try { await rpc("excluir_anexo", { p_id: a.id }); previa.replaceChildren(); toast("Anexo excluído."); await atualizar(); carregar(); }
      catch (e) { btn.disabled = false; toast(msgErro(e)); }
    }
    arquivo.addEventListener("change", async () => {
      const f = arquivo.files[0]; arquivo.value = "";
      if (!f) return;
      erro.hidden = true;
      btnEscolher.disabled = true; btnEscolher.textContent = "Enviando…";
      try {
        let blob = f, nome = f.name, tipo = f.type;
        if (tipo === "application/pdf") {
          if (f.size > LIMITE) throw new Error(`Este PDF tem ${kb(f.size)}. O limite é 300 KB: envie só a página necessária ou um print.`);
        } else if (/^image\//.test(tipo)) {
          blob = await comprimir(f); tipo = "image/jpeg"; nome = nome.replace(/\.[^.]+$/, "") + ".jpg";
          if (blob.size > LIMITE) throw new Error("Mesmo comprimida, a imagem passou de 300 KB. Recorte só a parte necessária.");
        } else throw new Error("Anexe uma imagem (JPG, PNG) ou um PDF.");
        await rpc("anexar", { p_bloqueio: b.id, p_nome: nome, p_tipo: tipo, p_base64: await paraBase64(blob) });
        toast(`Anexo enviado (${kb(blob.size)}).`);
        await atualizar(); carregar();
      } catch (e) { erro.textContent = e.message && !e.code ? e.message : msgErro(e); erro.hidden = false; }
      btnEscolher.textContent = "Escolher imagem ou PDF";
      btnEscolher.disabled = itens.length >= 3;
    });
    const d = janela(`Anexos: ${b.nome}`,
      el("p", { class: "meta", style: "margin:0", text: `${b.infracao} · ${dt(b.inicio)} · até 3 anexos por restrição.` }),
      podeAnexos(b) ? el("div", { class: "aviso-anexo" },
        el("b", { text: "Cuidado antes de anexar. " }),
        "Anexe só quando for realmente necessário para entender o caso (ex.: print de conversa, foto de avaria). ",
        "Não anexe documentos pessoais (RG, CPF, comprovantes, dados bancários), nem imagens com o rosto ou os dados de clientes. ",
        "Imagens são comprimidas automaticamente (cerca de 200 KB); PDFs até 300 KB.") : null,
      lista, erro,
      el("div", { class: "actions" }, btnEscolher, arquivo, el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Fechar")),
      previa);
    atualizar();
  }

  // nome do entregador que abre a ficha
  const linkFicha = (b, texto = b.nome) => el("button", { class: "link-ficha", type: "button", title: "Consultar entregador", onclick: (e) => { e.stopPropagation(); abrirFicha(b.id_app); } }, texto);
  function abrirFicha(id) {
    $("#bq-q-consulta").value = id;
    if (location.hash !== "#bloqueios/consultar") location.hash = "#bloqueios/consultar";
    consultar(id);
    scrollTo({ top: 0 });
  }
  App.abrirFicha = abrirFicha;
  // moderador passa uma tarefa para outra pessoa (monitorador ou moderador dos bloqueios)
  function realocar(t, b) {
    const sel = el("select", {}, el("option", { value: "", text: "Escolha a pessoa" }),
      ...(B.regras?.responsaveis || []).filter((p) => p.email !== t.responsavel_email).map((p) => el("option", { value: p.email, text: `${p.nome} (${PAPEL[p.papel]})` })));
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const d = janela("Realocar tarefa",
      el("p", { style: "margin:0" }, el("b", { text: `${TAREFA[t.tipo] || "Tratativa"}: ${b.nome}` }), ` (${b.infracao})`),
      el("p", { class: "meta", style: "margin:0", text: `Hoje com ${t.responsavel_nome}${t.atrasada ? ` · atrasada há ${duracao(t.criada_em).txt}` : ""}. A pessoa escolhida recebe um aviso.` }),
      el("label", {}, "Passar para", sel),
      erro,
      el("div", { class: "actions" },
        el("button", { class: "btn primary", type: "button", onclick: async (e) => {
          const btn = e.currentTarget;
          if (!sel.value) { erro.textContent = "Escolha a pessoa."; erro.hidden = false; return; }
          btn.disabled = true;
          try { await rpc("realocar_tarefa", { p_tarefa: t.id, p_email: sel.value }); d.close(); toast("Tarefa realocada."); await carregar(); }
          catch (err) { btn.disabled = false; erro.textContent = msgErro(err); erro.hidden = false; }
        } }, "Realocar"),
        el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
  }

  // ---------- tratativas ----------
  function renderTratativas() {
    document.querySelectorAll("[data-trat]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.trat === B.tratVer)));
    const l = B.tarefas[B.tratVer];
    const box = $("#bq-trat-lista");
    // 009x6: todos veem as tratativas de todas as cidades; o monitorador pode ficar só com as dele
    $("#bq-trat-sub").textContent = "Restrições de 10 h ou mais, encerramentos de parceria e contatos por infrações leves de todas as cidades, mais os IDs que precisam de dados. Resolver a tratativa não libera a restrição."
      + (staff() ? "" : " Você acompanha; quem resolve é o responsável da cidade.");
    $("#bq-trat-minhas-box").hidden = !(staff() && !mod());
    if (!l) return box.replaceChildren(carregandoEl());
    preencher($("#bq-trat-cidade"), B.tratVer === "concluida" && B.concCidades ? B.concCidades.map((c) => [c, c]) : opcCidades(l.map((t) => t.bloqueio)), "Todas as cidades");
    const q = $("#bq-q-trat").value, cid = $("#bq-trat-cidade").value;
    const soMinhas = staff() && !mod() && $("#bq-trat-minhas").checked;
    const lista = l.filter((t) => buscaB(t.bloqueio, q) && (!cid || t.bloqueio.cidade === cid) && (!soMinhas || t.minha));
    if (B.tratVer === "concluida") lista.sort((a, b) => String(b.concluida_em).localeCompare(String(a.concluida_em)));
    // PB-4: nas concluídas a busca roda no banco: lista vazia com filtro é "nada com esse filtro", não "nenhuma ainda"
    if (!l.length && B.tratVer === "concluida" && (q || cid)) return box.replaceChildren(vazio("Nada com esse filtro", "Limpe a busca ou troque a cidade."));
    if (!l.length) return box.replaceChildren(vazio(B.tratVer === "pendente" ? "Nenhuma tratativa pendente" : "Nenhuma tratativa concluída ainda", B.tratVer === "pendente" ? "Quando uma restrição de 10 h ou mais for registrada nas suas cidades, ela aparece aqui." : ""));
    if (!lista.length) return box.replaceChildren(vazio("Nada com esse filtro", "Limpe a busca ou troque a cidade."));
    // 0.4.0 (prévia aprovada): uma tabela só, com pílulas de tipo no lugar dos grupos
    const sua = (t) => staff() && App.minhasCidadesAgora?.().has(t.bloqueio.cidade);
    const PILS = [["", "Todas", () => true], ["comigo", "Comigo", (t) => t.minha], ["sua", "Sua cidade", sua],
      ["preventiva", "Preventivas", (t) => t.bloqueio.preventiva], ["encerramento_parceria", "Encerramento de parceria", (t) => t.tipo === "encerramento_parceria"],
      ["leves_acumuladas", "Leves acumuladas", (t) => t.tipo === "leves_acumuladas"], ["completar_dados", "Completar dados", (t) => t.tipo === "completar_dados"]];
    const pils = PILS.filter(([k, , f]) => !k || lista.some(f));
    if (!pils.some(([k]) => k === (B.tratPil || ""))) B.tratPil = "";
    const filtro = PILS.find(([k]) => k === (B.tratPil || ""))[2];
    const vis = lista.filter(filtro);
    const barra = el("div", { class: "trat-cab" },
      el("div", { class: "trat-pils", role: "group", "aria-label": "Tipo de tratativa" }, pils.map(([k, nome, f]) =>
        el("button", { type: "button", "data-trat-pil": k, "aria-pressed": String((B.tratPil || "") === k), onclick: () => { B.tratPil = k; renderTratativas(); } },
          nome, el("span", { class: "count", text: String(lista.filter(f).length) })))),
      el("span", { class: "meta trat-total" }, el("b", { text: String(vis.length) }), B.tratVer === "pendente" ? (vis.length === 1 ? " tratativa aberta" : " tratativas abertas") : (vis.length === 1 ? " resolvida" : " resolvidas")));
    const verMais = B.tratVer === "concluida" && B.concMais ? el("div", { class: "paginas" }, el("button", { class: "btn small", type: "button",
      onclick: async (e) => { e.currentTarget.disabled = true; B.concLimite = (B.concLimite || 100) + 100; try { await carregarConcluidas(); } catch (err) { return toast(msgErro(err)); } renderTratativas(); } }, "Ver mais concluídas")) : null;
    const pend = B.tratVer === "pendente";
    const linhas = vis.flatMap((t, i) => {
      const lin = linhaTratativa(t, i + 1, pend, sua(t));
      return B.tratAberta === t.id ? [lin, el("tr", { class: "trat-detalhe" }, el("td", { colspan: "7" }, cardBloqueio(t.bloqueio)))] : [lin];
    });
    box.replaceChildren(barra,
      el("div", { class: "tablewrap trat-tabwrap" }, el("table", { class: "trat-tab" },
        el("thead", {}, el("tr", {}, el("th", { text: "#" }), el("th", { text: "Entregador" }), el("th", { text: "Infração" }), el("th", { text: "Cidade" }),
          el("th", { text: pend ? "Com quem" : "Resolvida por" }), el("th", { class: "num", text: "Restrição termina" }), el("th", {}, el("span", { class: "so-leitor", text: "Ações" })))),
        el("tbody", {}, linhas))),
      ...(vis.length ? [] : [vazio("Nada neste tipo", "Escolha outra pílula.")]),
      ...(verMais ? [verMais] : []));
  }
  // uma linha da tabela de Tratativas; "Detalhes" abre o cartão completo (liberar, completar dados, anexos…) logo abaixo
  function terminaTxt(b) {
    if (b.preventiva) return el("span", { class: "meta", text: "sem prazo" });
    if (!b.fim) return el("span", { class: "meta", text: b.horas == null ? "encerramento" : "—" });
    const d = new Date(b.fim), data = d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: App.u.FUSO });
    if (d <= Date.now()) return el("span", { class: "meta", title: data, text: "terminou" });
    return el("span", { class: "trat-fim" + (d - Date.now() < 4 * 36e5 ? " perto" : ""), title: data, text: "em " + falta(b.fim) });
  }
  function resolverTratativa(t) {
    const b = t.bloqueio, nota = el("textarea", { rows: 2, maxlength: 600, placeholder: b.preventiva ? "O que foi conversado com o entregador" : "Opcional: como foi o contato" });
    const d = janela(b.preventiva ? "Resolver e liberar a preventiva" : "Marcar a tratativa como resolvida",
      el("p", { style: "margin:0" }, el("b", { text: b.nome || "ID " + b.id_app }), ` · ${b.infracao}`),
      el("p", { class: "meta", style: "margin:0", text: b.preventiva ? "Resolver a preventiva libera o entregador agora." : "Resolver a tratativa não libera a restrição: ela termina sozinha no prazo." }),
      el("label", {}, "Nota", nota),
      el("div", { class: "actions" },
        el("button", { class: "btn approve", type: "button", onclick: async (e) => { if (await concluir(t.id, nota.value.trim(), e.currentTarget, b.id)) d.close(); } }, "Resolvida"),
        el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
  }
  function linhaTratativa(t, pos, pend, daSua) {
    const b = t.bloqueio, nome = b.nome || "ID " + b.id_app;
    const pode = pend && staff() && (mod() || t.minha);
    const ETQ = { encerramento_parceria: ["ruim", "Encerramento de parceria"], completar_dados: ["aviso", "Completar dados"] };
    const etq = b.preventiva ? ["aviso", "Preventiva"] : ETQ[t.tipo] || null;
    const vez = t.tipo === "leves_acumuladas" ? "leves acumuladas" : b.ocorrencia ? `${ord(b.ocorrencia)} vez` : "";
    const abrir = () => { B.tratAberta = B.tratAberta === t.id ? null : t.id; renderTratativas(); };
    const quem = pend ? (t.minha ? "Você" : t.tipo === "completar_dados" ? "Monitoramento" : t.responsavel_nome || "Moderadores")
      : `${t.concluida_por_nome || "—"}${t.concluida_em ? " · " + dia(t.concluida_em) : ""}`;
    const menu = App.menuAcoes ? App.menuAcoes(nome, [
      [B.tratAberta === t.id ? "Fechar os detalhes" : "Detalhes", abrir],
      pend && mod() && t.tipo !== "completar_dados" ? ["Realocar", () => realocar(t, b)] : null,
      // 0.8.1: o mesmo botão de marcar/desmarcar do cartão
      botaoSigilo(b) ? [b.sigilo ? "Entregador já pode saber" : "Entregador não pode saber ainda", () => marcarSigilo(b, !b.sigilo, null, () => renderTratativas())] : null,
      ["Ver a ficha", () => abrirFicha(b.id_app)]]) : el("button", { class: "btn small", type: "button", onclick: abrir }, "Detalhes");
    return el("tr", { class: "trat-tr" + (B.tratAberta === t.id ? " aberta" : ""), "data-tarefa": t.id },
      el("td", { class: "trat-pos", text: String(pos) }),
      el("td", { class: "trat-nome" }, el("button", { type: "button", class: "link-ficha", onclick: () => abrirFicha(b.id_app) }, nome),
        b.id_app ? App.u.copiavel(b.id_app, "ID") : null),
      el("td", { class: "trat-inf", "data-r": "Infração" }, el("span", { text: [App.u.restricao(b.infracao || TAREFA[t.tipo] || ""), vez].filter(Boolean).join(" · ") }),
        etq ? el("span", { class: "etq-trat " + etq[0], text: etq[1] }) : null, etiquetaSigilo(b)),
      el("td", { "data-r": "Cidade" }, b.cidade || "Sem cidade", daSua ? el("span", { class: "tag sua-cidade", text: "sua cidade" }) : null),
      el("td", { "data-r": pend ? "Com quem" : "Resolvida por", class: "trat-quem" }, quem, !pend && t.nota ? el("span", { class: "meta trat-nota", text: t.nota }) : null),
      el("td", { class: "num", "data-r": "Termina" }, t.tipo === "completar_dados" ? el("span", { class: "meta", text: "—" }) : terminaTxt(b)),
      el("td", { class: "trat-acoes" }, el("span", { class: "trat-btns" },
        pode && t.tipo === "completar_dados" ? el("button", { class: "btn small primary", type: "button", onclick: abrir }, "Completar dados") : null,
        pode && t.tipo !== "completar_dados" ? el("button", { class: "btn small approve", type: "button", onclick: () => resolverTratativa(t) }, "Resolvida") : null,
        pend && t.tipo !== "completar_dados" ? el("button", { class: "btn small", type: "button", onclick: () => mensagemTratativa(b, t) }, "Mensagem") : null,
        menu)));
  }

  document.querySelectorAll("[data-trat]").forEach((b) => b.addEventListener("click", () => { B.tratVer = b.dataset.trat; B.concLimite = 100; render(); carregar(); }));
  // 009x (AT4): as concluídas vêm as mais recentes (100 por vez, "Ver mais"); busca e cidade vão para o banco.
  async function carregarConcluidas() {
    const a = { p_limite: B.concLimite || 100, p_busca: $("#bq-q-trat").value.trim() || null, p_cidade: $("#bq-trat-cidade").value || null };
    const chave = JSON.stringify(a);
    const d = await rpc("listar_tarefas_concluidas", a);
    if (chave !== JSON.stringify({ p_limite: B.concLimite || 100, p_busca: $("#bq-q-trat").value.trim() || null, p_cidade: $("#bq-trat-cidade").value || null })) return;
    B.tarefas.concluida = d.itens; B.concMais = d.mais; B.concCidades = d.cidades;
  }
  let concT = null;
  ["#bq-q-trat", "#bq-trat-cidade"].forEach((x) => $(x).addEventListener("input", () => {
    if (B.tratVer !== "concluida") return;
    clearTimeout(concT); concT = setTimeout(async () => { B.concLimite = 100; try { await carregarConcluidas(); } catch (e) { return toast(msgErro(e)); } renderTratativas(); }, 300);
  }));

  // ---------- bloqueados agora ----------
  function renderAtivos() {
    const l = B.lista.ativos, box = $("#bq-ativos-lista");
    if (!l) return box.replaceChildren(carregandoEl());
    preencher($("#bq-ativos-cidade"), opcCidades(l), "Todas as cidades");
    preencher($("#bq-ativos-inf"), opcInfracoes(), "Todas as infrações");
    if (B.atCidadeIr) { $("#bq-ativos-cidade").value = B.atCidadeIr; B.atCidadeIr = null; }
    const q = $("#bq-q-ativos").value, cid = $("#bq-ativos-cidade").value, inf = $("#bq-ativos-inf").value;
    // 0.10.0 (spec B6): os mesmos filtros do quadro Restrições em andamento da tela inicial
    const hojeK = App.u.diaChave(new Date());
    const FIL = { tratativa: ["Tratativa pendente", (b) => b.tarefa?.status === "pendente"], preventiva: ["Preventiva", (b) => !!b.preventiva],
      hoje: ["Terminam hoje", (b) => b.fim && App.u.diaChave(b.fim) === hojeK], todas: ["Todas", () => true] };
    const base = l.filter((b) => buscaB(b, q) && (!cid || b.cidade === cid) && (!inf || String(b.infracao_id) === inf));
    if (!B.atFil || !FIL[B.atFil]) B.atFil = "todas";
    $("#bq-ativos-fils").replaceChildren(...Object.entries(FIL).map(([id, [t, fn]]) => { const n = base.filter(fn).length;
      return id !== "todas" && !n ? null : el("button", { type: "button", class: "hoje-fil", "aria-pressed": String(B.atFil === id), onclick: () => { B.atFil = id; renderAtivos(); } },
        t, el("span", { class: "hoje-fil-n", text: String(n) })); }).filter(Boolean));
    const lista = base.filter(FIL[B.atFil][1])
      .sort((a, b) => (a.fim ? 0 : 1) - (b.fim ? 0 : 1) || String(a.fim || a.inicio).localeCompare(String(b.fim || b.inicio)));
    App.contador("c-ativos", l.length);
    if (!l.length) return box.replaceChildren(vazio("Ninguém com restrição agora", ""));
    if (!lista.length) return box.replaceChildren(vazio("Nada com esse filtro", ""));
    box.replaceChildren(el("div", { class: "queue" }, lista.map((b) => cardBloqueio(b))));
  }

  // ---------- 0.4.0: "Você registrou hoje", ao lado da Nova restrição ----------
  async function carregarHoje() {
    const d = await rpc("listar_bloqueios_pagina", { p_pagina: 1, p_por: 50, p_meus: true });
    const hoje = App.u.diaChave(new Date().toISOString());
    B.hoje = (d?.itens || []).filter((b) => b.inicio && App.u.diaChave(b.inicio) === hoje);
  }
  function renderHoje() {
    const l = B.hoje, box = $("#bq-hoje");
    if (!l) return box.replaceChildren(carregandoEl());
    $("#bq-hoje-n").textContent = l.length ? App.u.plural(l.length, "registro", "registros") : "";
    if (!l.length) return box.replaceChildren(el("p", { class: "meta topo-vazio", text: "Nada registrado hoje ainda. As restrições e infrações leves que você registrar aparecem aqui." }));
    const MOSTRA = 4, hm = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: App.u.FUSO });
    const sit = (b) => b.leve ? "leve" : b.preventiva ? "preventiva" : b.tarefa?.status === "pendente" ? "tratativa pendente" : b.horas == null ? "encerramento" : horasTxt(b.horas);
    box.replaceChildren(el("ul", { class: "topo-lista" }, l.slice(0, MOSTRA).map((b) => el("li", {},
      el("div", { class: "topo-item" },
        el("button", { type: "button", class: "link-ficha topo-nm", onclick: () => abrirFicha(b.id_app) }, b.nome || "ID " + b.id_app),
        el("span", { class: "meta topo-sub", text: [b.cidade, App.u.restricao(b.infracao || ""), b.ocorrencia && !b.leve ? `${ord(b.ocorrencia)} vez` : null, sit(b)].filter(Boolean).join(" · ") })),
      el("span", { class: "meta topo-hora", text: hm(b.inicio) })))),
      el("div", { class: "topo-mais" }, el("span", { class: "meta", text: l.length > MOSTRA ? `${l.length - MOSTRA} a mais hoje` : "" }),
        el("a", { href: "#bloqueios/historico", onclick: () => { $("#bq-hist-meus").checked = true; } }, "Ver no Histórico")));
  }
  // 0.4.0: a Consultar saiu das abas e virou um campo no fim da linha das abas; abre a ficha (a tela da consulta)
  function campoConsulta() {
    const q = el("input", { type: "search", placeholder: "Consultar por ID ou nome", "aria-label": "Consultar entregador por ID ou nome", autocomplete: "off" });
    return el("form", { class: "tabs-extra consulta-abas", role: "search", onsubmit: (e) => { e.preventDefault(); const v = q.value.trim(); if (v) abrirFicha(v); } },
      q);
  }

  // ---------- novo bloqueio ----------
  let tPrevia = null, seqPrevia = 0;
  function pedirPrevia() {
    clearTimeout(tPrevia);
    tPrevia = setTimeout(async () => {
      const id = $("#bq-id").value.trim(), inf = $("#bq-infracao").value;
      const minha = ++seqPrevia;
      if (id.length < 4) { B.previa = null; return renderNovo(); }
      try {
        const p = await rpc("previa_bloqueio", { p_id_app: id, p_infracao: inf ? Number(inf) : null });
        if (minha !== seqPrevia) return;
        B.previa = { ...p, id, inf };
        // sugere o nome e a cidade do cadastro do entregador (ou do último registro com dados)
        if (!$("#bq-nome").value.trim() && p.nome_conhecido) $("#bq-nome").value = p.nome_conhecido;
        if (!$("#bq-cidade").value && p.cidade_conhecida && cidadesAtivas().some((c) => c.nome === p.cidade_conhecida)) $("#bq-cidade").value = p.cidade_conhecida;
      } catch (e) { B.previa = { erro: msgErro(e) }; }
      renderNovo();
    }, 350);
  }
  function renderNovo() {
    const leve = B.tipo === "leve";
    document.querySelectorAll("[data-tipo-bq]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tipoBq === B.tipo)));
    document.querySelectorAll("[data-so-normal]").forEach((x) => (x.hidden = leve));
    $("#bq-rotulo-inf").firstChild.textContent = leve ? "Motivo " : "Infração ";
    $("#bq-enviar").textContent = leve ? "Registrar infração leve" : "Registrar restrição";
    const par = B.regras?.leves;
    $("#bq-tipo-ajuda").textContent = leve
      ? `Aviso rápido: só o ID e o motivo. A cada ${par?.limite ?? 3} infrações leves em ${par?.janela_dias ?? 50} dias, o sistema gera uma restrição normal e uma tarefa de contato.`
      : "Restrição com punição calculada pelas regras (ocorrência, reincidência, encerramento de parceria).";
    preencher($("#bq-cidade"), cidadesAtivas().map((c) => [c.nome, c.nome]), "Escolha a cidade");
    preencher($("#bq-infracao"), infracoes(leve).filter((i) => i.ativa).map((i) => [String(i.id), i.nome]), leve ? "Escolha o motivo" : "Escolha a infração");
    const box = $("#bq-previa"), p = B.previa;
    const id = $("#bq-id").value.trim(), inf = $("#bq-infracao").value;
    if (B.resultado) { box.replaceChildren(resultado(B.resultado)); return; }
    if (!p || id.length < 4) return box.replaceChildren(el("p", { class: "meta", text: leve ? "Digite o ID do entregador e escolha o motivo para ver o aviso antes de registrar." : "Digite o ID do entregador e escolha a infração para ver a punição antes de registrar." }));
    if (p.erro) return box.replaceChildren(el("p", { class: "err", text: p.erro }));
    const partes = [];
    if (inf && p.leve && p.leves) {
      const L = p.leves;
      partes.push(el("div", { class: "previa" },
        el("div", { class: "meta", text: `${ord(L.esta_sera)} infração leve nos últimos ${L.janela_dias} dias (a ${ord(L.limite)} gera restrição)` }),
        el("div", { class: "grande", text: `Aplicar aviso de ${horasTxt(p.horas)}` }),
        el("div", { text: p.nome_conhecido ? `Entregador: ${p.nome_conhecido}${p.cidade_conhecida ? " · " + p.cidade_conhecida : ""}` : "ID sem registro: o monitoramento vai completar nome e cidade." })));
      if (L.gera_bloqueio) partes.push(el("div", { class: "previa encerra" },
        el("div", { class: "meta", text: `Esta é a ${ord(L.esta_sera)} infração leve: atinge o limite.` }),
        el("div", { class: "grande", text: L.bloqueio_encerra ? "Gera também: encerramento de parceria" : `Gera também: restrição de ${horasTxt(L.bloqueio_horas)}` }),
        el("div", { text: `Infração “${L.bloqueio_infracao}”, mais uma tarefa de contato para ${p.cidade_conhecida ? respDaCidade(p.cidade_conhecida) : "o monitoramento"}. Depois disso, a contagem de leves zera.` })));
    }
    if (inf && p.ocorrencia && !p.leve) {
      const infNome = todasInfracoes().find((i) => String(i.id) === inf)?.nome;
      partes.push(el("div", { class: "previa" + (p.encerramento ? " encerra" : "") },
        el("div", { class: "meta", text: `${ord(p.ocorrencia)} ocorrência de “${infNome}”` + (p.reiniciada ? ` · contagem zerada: mais de ${p.janela_dias} dias sem esta infração (${ord(p.total)} no histórico)` : "") }),
        el("div", { class: "grande", text: p.encerramento ? "Encerramento de parceria" : `Aplicar ${horasTxt(p.horas)} de restrição` }),
        !p.encerramento ? el("div", { text: `Se registrar agora, a restrição termina em ${dt(new Date(Date.now() + p.horas * 3600000).toISOString())} e é retirada automaticamente.` }) : el("div", { text: "Restrição definitiva: o entregador não volta à operação." }),
        el("div", { text: p.nome_conhecido ? `Entregador: ${p.nome_conhecido}${p.cidade_conhecida ? " · " + p.cidade_conhecida : ""}` : "ID novo: dá para registrar só com ele. Nome e cidade chegam com os dados do Tableau." }),
        el("div", { class: "meta", text: p.gera_tratativa ? `Gera ${p.encerramento ? "tarefa de encerramento de parceria" : "tratativa"} para ${respDaCidade($("#bq-cidade").value || p.cidade_conhecida)}.` : "Restrição curta: não gera tratativa." })));
      // 009c: pendência (ex.: retenção → aguardando prestação de contas): já foi solucionado?
      if (p.pendencia) {
        const op = (v, rot) => { const r = el("input", { type: "radio", name: "bq-solucionado", value: v, onchange: () => { B.solucionado = v === "sim"; renderNovo(); } });
          r.checked = B.solucionado === (v === "sim"); return el("label", {}, r, " " + rot); };
        partes.push(el("div", { class: "pendencia-pergunta" },
          el("div", {}, el("b", { text: "Já foi solucionado? " }), el("span", { class: "req", text: "*" }),
            el("div", { class: "meta", text: `Se não, fica em “Acontecendo agora” na tela inicial como “${p.pendencia}” até alguém marcar como resolvido.` })),
          el("div", { class: "opcoes", role: "radiogroup", "aria-label": "Já foi solucionado?" }, op("sim", "Sim"), op("nao", "Não"))));
      }
      // 009c: agravante da política (só aparece na infração que tem)
      if (p.agravante) {
        const cb = el("input", { type: "checkbox", id: "bq-agravante", onchange: (e) => { B.agravante = e.target.checked; renderNovo(); } });
        cb.checked = !!B.agravante;
        partes.push(el("label", { class: "agravante", for: "bq-agravante" }, cb,
          el("span", {}, el("b", { text: "Agravante: " }), p.agravante.texto,
            el("div", { class: "meta", text: p.agravante.encerramento ? "Marcado, vira encerramento de parceria." : `Marcado, a punição passa para ${horasTxt(p.agravante.horas)}.` }))));
        if (B.agravante) partes.push(el("div", { class: "previa encerra" },
          el("div", { class: "meta", text: "Com o agravante" }),
          el("div", { class: "grande", text: p.agravante.encerramento ? "Encerramento de parceria" : `Aplicar ${horasTxt(p.agravante.horas)} de restrição` })));
      }
    }
    if (p.comentarios?.length) partes.push(el("div", { class: "panel", style: "margin:0" },
      el("h3", { text: "Comentários sobre este entregador" }), listaComentarios(p.comentarios.slice(0, 5))));
    const hist = p.historico || [];
    const nomeDigitado = norm($("#bq-nome").value.trim());
    partes.push(el("div", { class: "panel", style: "margin:0" },
      el("h3", { text: hist.length ? `Histórico deste ID (${App.u.plural(hist.length, "restrição", "restrições")})` : "Este ID não tem restrições anteriores" }),
      p.cadastro ? el("p", { class: "meta", text: `Cadastro na ativação: ${p.cadastro.situacao} (enviado em ${dt(p.cadastro.enviado_em)}, ${p.cadastro.cidade}).` }) : el("p", { class: "meta", text: "Sem cadastro no módulo de ativação." }),
      hist.length ? el("ol", { class: "timeline" }, hist.slice(0, 12).map((h) => el("li", {},
        el("b", { text: dt(h.inicio) }), ` · ${h.infracao}${h.leve ? " (leve)" : " · " + ord(h.ocorrencia)} · ${horasTxt(h.horas)} · ${SIT[h.situacao]} · por ${h.registrado_por_nome}`,
        !leve && nomeDigitado && !h.dados_pendentes && norm(h.nome) !== nomeDigitado ? el("span", { class: "alerta-revisar", text: ` registrado como “${h.nome}”` }) : null))) : null));
    box.replaceChildren(...partes);
  }
  function resultado(r) {
    if (r.leve) {
      const g = r.gerado;
      return el("div", { style: "display:grid;gap:12px" },
        el("div", { class: "previa" },
          el("div", { class: "meta", text: `Infração leve registrada: ${r.nome || "ID " + r.id_app} · “${r.infracao}” (${ord(r.leves)} de ${r.limite} em ${r.janela_dias} dias)` }),
          el("div", { class: "grande", text: `Aplique aviso de ${horasTxt(r.horas)}` }),
          el("div", { text: `Até ${dt(r.fim)}. O sistema retira sozinho nesse horário.` }),
          r.dados_pendentes ? el("div", { class: "meta", text: "ID sem registro: o monitoramento recebeu a tarefa de completar nome e cidade." }) : null),
        g ? el("div", { class: "previa encerra" },
          el("div", { class: "meta", text: `Limite de infrações leves atingido: restrição normal gerada (“${g.infracao}”, ${ord(g.ocorrencia)} ocorrência).` }),
          el("div", { class: "grande", text: g.horas == null ? "Aplique também: encerramento de parceria" : `Aplique também: restrição de ${horasTxt(g.horas)}` }),
          g.fim ? el("div", { text: `Até ${dt(g.fim)}.` }) : null,
          el("div", { class: "meta", text: `Tarefa de contato enviada para ${g.responsavel}.` })) : null,
        el("div", { class: "actions" },
          botaoMensagem({ leve: true, nome: r.nome, cidade: r.cidade, infracao: r.infracao, infracao_id: r.infracao_id }, { leves: r.leves, limite: r.limite }),
          el("button", { class: "btn primary", type: "button", onclick: () => { B.resultado = null; B.previa = null; renderNovo(); $("#bq-id").focus(); } }, "Registrar outra"),
          el("button", { class: "btn", type: "button", onclick: () => { B.resultado = null; verNoHistorico(r.id_app); } }, "Ver no Histórico")));
    }
    return el("div", { class: "previa" + (r.horas == null ? " encerra" : "") },
      el("div", { class: "meta", text: `Restrição registrada: ${r.nome} · ${ord(r.ocorrencia)} ocorrência de “${r.infracao}”` }),
      el("div", { class: "grande", text: r.horas == null ? "Encerramento de parceria registrado" : `Aplique ${horasTxt(r.horas)} de restrição` }),
      r.fim ? el("div", { text: `Até ${dt(r.fim)}. O sistema retira o bloqueio sozinho nesse horário.` }) : null,
      r.agravante ? el("div", { class: "meta", text: `Com agravante: ${r.agravante}.` }) : null,
      r.pendencia ? el("div", { class: "meta", text: `Ficou em “Acontecendo agora” na tela inicial: “${r.pendencia}”, até alguém marcar como resolvido.` }) : null,
      el("div", { class: "meta", text: r.tarefa ? `Tratativa enviada para ${r.responsavel}. Você recebe um aviso quando ela for feita.` : "Restrição curta: sem tratativa." }),
      el("div", { class: "actions" },
        botaoMensagem({ ...r, situacao: r.horas == null ? "encerramento" : "bloqueado" }),
        el("button", { class: "btn primary", type: "button", onclick: () => { B.resultado = null; B.previa = null; renderNovo(); $("#bq-id").focus(); } }, "Registrar outro"),
        el("button", { class: "btn", type: "button", onclick: () => { B.resultado = null; verNoHistorico(r.id_app); } }, "Ver no Histórico")));
  }
  $("#bq-id").addEventListener("input", (e) => { e.target.value = e.target.value.replace(/[^A-Za-z0-9]/g, ""); B.resultado = null; B.agravante = false; B.solucionado = null; pedirPrevia(); });
  $("#bq-infracao").addEventListener("change", () => { B.resultado = null; B.agravante = false; B.solucionado = null; pedirPrevia(); });
  $("#bq-cidade").addEventListener("change", () => renderNovo());
  $("#bq-nome").addEventListener("change", () => renderNovo());
  $("#bq-form").addEventListener("input", () => ($("#bq-erro").hidden = true));
  document.querySelectorAll("[data-tipo-bq]").forEach((b) => b.addEventListener("click", () => {
    B.tipo = b.dataset.tipoBq; B.resultado = null; B.previa = null;
    $("#bq-infracao").dataset.sig = ""; $("#bq-infracao").value = "";
    $("#bq-erro").hidden = true;
    renderNovo(); pedirPrevia();
  }));
  $("#bq-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const v = { id: $("#bq-id").value.trim(), nome: $("#bq-nome").value.trim(), cidade: $("#bq-cidade").value, inf: $("#bq-infracao").value, obs: $("#bq-obs").value.trim(), com: $("#bq-comentario").value.trim() };
    const leve = B.tipo === "leve";
    const erro = v.id.length < 4 ? "Preencha o ID do entregador." : leve ? (!v.inf ? "Escolha o motivo." : "")
      : !v.inf ? "Escolha a infração."   // 0.1.0 (COM-7): só o ID basta; nome e cidade vêm da ficha ou do Tableau
      : B.previa?.pendencia && B.solucionado == null ? `Diga se já foi solucionado (${B.previa.pendencia.toLowerCase()}).` : "";
    if (erro) { $("#bq-erro").textContent = erro; $("#bq-erro").hidden = false; App.uso?.("erro:restricao_campo"); return; }  // 009z5 (A16-20): contagem sem quem
    const btn = $("#bq-enviar"); btn.disabled = true;
    if (leve) {
      try {
        const r = await rpc("registrar_infracao_leve", { p_id_app: v.id, p_infracao: Number(v.inf), p_observacao: v.obs || null, p_comentario: v.com || null });
        B.resultado = { ...r, leve: true, id_app: v.id, infracao_id: Number(v.inf), infracao: todasInfracoes().find((i) => String(i.id) === v.inf)?.nome };
        $("#bq-form").reset(); B.previa = null;
        toast(r.gerado ? "Infração leve registrada e restrição normal gerada." : `Infração leve registrada: aplique ${horasTxt(r.horas)}.`);
        App.uso?.("envio:leve");
        renderNovo(); carregar();
      } catch (e) { $("#bq-erro").textContent = msgErro(e); $("#bq-erro").hidden = false; App.uso?.("erro:leve"); }
      finally { btn.disabled = false; }
      return;
    }
    try {
      const r = await rpc("registrar_bloqueio_agravante", { p_id_app: v.id, p_nome: v.nome || null, p_cidade: v.cidade || null, p_infracao: Number(v.inf), p_observacao: v.obs || null,
        p_comentario: v.com || null, p_agravante: !!(B.agravante && B.previa?.agravante), p_solucionado: B.previa?.pendencia ? B.solucionado : null });
      B.agravante = false; B.solucionado = null;
      B.resultado = { ...r, nome: r.nome || v.nome || B.previa?.nome_conhecido || `ID ${v.id}`, cidade: r.cidade || v.cidade || B.previa?.cidade_conhecida || "", infracao: todasInfracoes().find((i) => String(i.id) === v.inf)?.nome, responsavel: respDaCidade(r.cidade || v.cidade || B.previa?.cidade_conhecida) };
      // 0.8.1: "o entregador não pode saber ainda" (marcada depois de gravar; se falhar, avisa e a restrição fica sem a marca)
      if ($("#bq-sigilo").checked && r.id) {
        try { await rpc("marcar_sigilo_restricao", { p_bloqueio: r.id, p_marcar: true }); B.resultado.sigilo = true; B.resultado.observacao = v.obs || null; }
        catch (e) { toast("Restrição registrada, mas a marca “não pode saber ainda” não foi salva: " + msgErro(e)); }
      }
      const cidade = v.cidade;
      $("#bq-form").reset(); $("#bq-cidade").value = cidade;
      B.previa = null;
      toast(r.horas == null ? "Encerramento de parceria registrado." : `Restrição registrada: aplique ${horasTxt(r.horas)}.`);
      App.uso?.("envio:restricao");
      renderNovo();
      carregar();
    } catch (e) { $("#bq-erro").textContent = msgErro(e); $("#bq-erro").hidden = false; App.uso?.("erro:restricao"); }
    finally { btn.disabled = false; }
  });

  // ---------- consultar entregador: cadastro, comentários e bloqueios de cada ID ----------
  async function consultar(q) {
    B.consulta = { carregando: true, q };
    renderConsulta();
    try { B.consulta = { q, ...(await rpc("consultar_entregador", { p_busca: q })) }; }
    catch (e) { B.consulta = { q, erro: msgErro(e) }; }
    renderConsulta();
  }
  async function reconsultar() {
    const q = B.consulta?.q;
    if (!q) return;
    try { B.consulta = { q, ...(await rpc("consultar_entregador", { p_busca: q })) }; } catch (e) { toast(msgErro(e)); }
    render();
  }
  $("#bq-cadastrar-entregador").addEventListener("click", () => App.cadastrarEntregador());
  $("#bq-f-consulta").addEventListener("submit", (ev) => {
    ev.preventDefault();
    consultar($("#bq-q-consulta").value.trim());
  });
  function listaComentarios(lista, aoApagar) {
    return el("ul", { class: "comentarios" }, lista.map((c) => el("li", { class: c.tipo === "alteracao" ? "alteracao" : null },
      el("div", { class: "quem" },
        el("span", { text: `${c.por_nome || "—"} · ${dt(c.em)}${c.tipo === "alteracao" ? " · alteração" : ""}` }),
        aoApagar && c.tipo === "comentario" && (mod() || c.por === S.me.id)
          ? el("button", { class: "btn link", type: "button", style: "padding:0;font-size:12px", onclick: (e) => aoApagar(c, e.currentTarget) }, "Apagar") : null),
      el("div", { text: c.texto }))));
  }
  async function apagarComentario(c, btn) {
    btn.disabled = true;
    try { await rpc("excluir_comentario", { p_id: c.id }); toast("Comentário apagado."); await reconsultar(); }
    catch (e) { btn.disabled = false; toast(msgErro(e)); }
  }
  async function comentar(idApp, btn) {
    const txt = String(B.rascunho[idApp] || "").trim();
    if (!txt) return toast("Escreva o comentário.");
    btn.disabled = true;
    const quando = lembrarEm(B.lembrar?.[idApp]);
    try {
      await rpc("comentar_entregador", { p_id_app: idApp, p_texto: txt, p_lembrar_em: quando });
      delete B.rascunho[idApp]; if (B.lembrar) delete B.lembrar[idApp]; document.activeElement?.blur();
      toast(quando ? `Comentário adicionado. Lembrete em ${dt(quando)}, na sua Minha fila.` : "Comentário adicionado."); await reconsultar();
    }
    catch (e) { btn.disabled = false; toast(msgErro(e)); }
  }
  // 009z4 (NF-9): "Lembrar de retornar" no comentário da ficha (horário de Brasília, sem horário de verão)
  const LEMBRAR = [["", "Sem lembrete"], ["1h", "Em 1 hora"], ["3h", "Em 3 horas"], ["amanha", "Amanhã às 9h"], ["2d", "Em 2 dias, às 9h"], ["7d", "Em 1 semana, às 9h"]];
  function lembrarEm(op) {
    if (!op) return null;
    if (op.endsWith("h")) return new Date(Date.now() + Number(op.slice(0, -1)) * 3600000).toISOString();
    const dias = op === "amanha" ? 1 : Number(op.slice(0, -1));
    return new Date(`${App.u.diaChave(Date.now() + dias * 86400000)}T09:00:00-03:00`).toISOString();
  }
  function abrirEdicao(f, qtdBloqueios) {
    const nome = el("input", { maxlength: "120", autocomplete: "off" }); nome.value = f.nome || "";
    const cid = el("select", {}, ...opcoesCidade(f.cidade)); cid.value = f.cidade || "";
    const aplicar = el("input", { type: "checkbox" });
    const mot = el("textarea", { maxlength: "300", rows: "2", placeholder: "Opcional. Ex.: nome completo confirmado pelo documento." });
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const d = janela("Alterar dados do entregador",
      el("p", { class: "meta", style: "margin:0" }, "ID ", el("span", { class: "mono", text: f.id_app })),
      el("label", {}, "Nome do entregador", nome),
      el("label", {}, "Cidade", cid),
      qtdBloqueios ? el("label", { class: "marcar" }, aplicar,
        el("span", { text: `Aplicar também ${qtdBloqueios === 1 ? "à restrição já registrada" : `às ${qtdBloqueios} restrições já registradas`} com este ID. Deixe desmarcado se o ID foi usado por pessoas diferentes (corrija esses registros um por um).` })) : null,
      el("label", {}, "Motivo", mot),
      el("p", { class: "meta", style: "margin:0", text: "Os próximos registros deste ID já vêm com estes dados. A alteração fica registrada nos comentários do entregador." }),
      erro,
      el("div", { class: "actions" },
        el("button", { class: "btn primary", type: "button", onclick: async (e) => {
          erro.hidden = true;
          const btn = e.currentTarget;
          if (!nome.value.trim()) { erro.textContent = "Preencha o nome do entregador."; erro.hidden = false; return; }
          btn.disabled = true;
          try {
            const r = await rpc("salvar_entregador", { p_id_app: f.id_app, p_nome: nome.value.trim(), p_cidade: cid.value || null, p_aplicar: aplicar.checked, p_motivo: mot.value.trim() || null });
            d.close();
            toast(r.bloqueios_alterados ? `Dados salvos e aplicados a ${App.u.plural(r.bloqueios_alterados, "restrição", "restrições")}.` : "Dados do entregador salvos.");
            await reconsultar(); carregar();
          } catch (err) { btn.disabled = false; erro.textContent = msgErro(err); erro.hidden = false; }
        } }, "Salvar"),
        el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
    nome.focus();
  }
  function tabelaBloqueios(bl) {
    return el("div", { class: "tablewrap" }, el("table", {}, ...tabela(
      [["Data"], ["Nome registrado"], ["Infração"], ["Ocorr."], ["Punição"], ["Situação"], ["Registrado por"], ["Tratativa"], [""]],
      bl.map((b) => el("tr", {}, el("td", { text: dt(b.inicio) }),
        el("td", {}, b.nome, b.cidade ? el("div", { class: "meta", text: b.cidade }) : null, alertaRevisar(b, true)),
        el("td", { text: b.infracao + (b.leve ? " (leve)" : "") }), el("td", { text: b.leve ? "—" : ord(b.ocorrencia) }), el("td", { text: punicaoTxt(b) }), el("td", {}, pillSit(b.situacao)),
        el("td", { text: b.registrado_por_nome }), el("td", {}, bulletTratativa(b)),
        el("td", { style: "white-space:nowrap" },
          // pedido do usuário (06/12/2026): gerar a mensagem da restrição direto da ficha
          el("button", { class: "btn quiet small", type: "button", onclick: () => tratativaMinha(b) && b.tarefa.tipo !== "completar_dados" ? mensagemTratativa(b, b.tarefa) : gerarMensagem(b) }, "Gerar mensagem"),
          podeCorrigir(b) ? el("button", { class: "btn quiet small", type: "button", onclick: () => abrirCorrecao(b) }, "Corrigir") : null, botaoAnexos(b)))), "")));
  }
  const MOD_TXT = { ativacao: "ATIVAÇÃO", bloqueios: "RESTRIÇÕES" };
  // 0.10.0 (spec C): da ficha para a ativação, conforme o cadastro do ID
  function botaoCadastroFicha(id, cad) {
    if (!S.me?.papel) return null;
    const esperando = cad.find((x) => x.status === "aguardando_analise"), contato = cad.find((x) => x.status === "aguardando_contato");
    if (cad.some((x) => x.status === "aprovado")) return null;
    const naFila = () => App.irFilaCadastros?.("", false, id);
    if (contato) return el("button", { class: "btn small", type: "button", onclick: naFila }, "Reenviou os dados");
    if (esperando) return el("button", { class: "btn small", type: "button", onclick: naFila }, "Ver o cadastro na fila");
    return el("button", { class: "btn small", type: "button", onclick: () => (location.hash = "#preencher/cadastro?id=" + encodeURIComponent(id)) }, "Enviar para aprovação");
  }

  // 0.10.1: entregador dedicado (combinado fixo toda semana). Monitorador e moderador dedicam, ajustam e encerram;
  // o valor semanal só aparece para eles.
  const DIAS_DED = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const hh = (h) => `${h}h`;
  const turnosTxt = (ts) => (ts || []).map((t) => `${hh(t.de)} às ${hh(t.ate)}`).join(" e ");
  function diasTxt(ds) {
    const l = [...(ds || [])].map(Number).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    if (l.length === 7) return "Todos os dias";
    const seq = l.every((d, i) => !i || (l[i - 1] + 1) % 7 === d);
    return seq && l.length > 2 ? `${cap(DIAS_DED[l[0]])} a ${DIAS_DED[l[l.length - 1]]}` : cap(l.map((d) => DIAS_DED[d]).join(", "));
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const brlDed = (v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  B.ded = B.ded || {};
  function dedicado(id) {
    if (!(id in B.ded)) {
      B.ded[id] = null;
      rpc("dedicado_do_entregador", { p_id_app: id }).then((r) => { B.ded[id] = r || { pode: false }; renderConsulta(); }).catch(() => { B.ded[id] = { pode: false }; });
    }
    return B.ded[id];
  }
  function botaoDedicar(f) {
    const r = dedicado(f.id_app);
    if (!r?.pode || r.dedicado) return null;
    return el("button", { class: "btn small", type: "button", onclick: () => abrirDedicar(f, null) }, App.ic("entregador"), " Dedicar entregador");
  }
  function faixaDedicado(f) {
    const d = dedicado(f.id_app)?.dedicado;
    if (!d) return null;
    const pode = B.ded[f.id_app].pode;
    return el("div", { class: "ded-faixa" }, el("span", { class: "etq etq-verde" }, App.ic("entregador"), "Dedicado"),
      el("div", { class: "tx" }, el("b", { text: `${diasTxt(d.dias)} · ${turnosTxt(d.turnos)}` }),
        el("span", { class: "meta", text: [d.valor_semanal != null ? `${brlDed(d.valor_semanal)} por semana` : null, `desde ${App.u.dia(d.desde).slice(0, 5)}`,
          d.por_nome ? `combinado por ${d.por_nome}` : null, d.observacao].filter(Boolean).join(" · ") })),
      pode ? el("div", { class: "bts" },
        el("button", { class: "btn small", type: "button", onclick: () => abrirDedicar(f, d) }, "Ajustar"),
        el("button", { class: "btn small", type: "button", onclick: () => encerrarDedicado(f) }, "Encerrar")) : null);
  }
  function abrirDedicar(f, d) {
    const nome = f.nome || f.id_app;
    const dias = new Set((d?.dias || [1, 2, 3, 4, 5, 6]).map(Number));
    const botoesDias = el("div", { class: "ded-dias", role: "group", "aria-label": "Dias da semana" }, [1, 2, 3, 4, 5, 6, 0].map((k) => {
      const b = el("button", { type: "button", class: "chip", "aria-pressed": String(dias.has(k)), text: DIAS_DED[k] });
      b.onclick = () => { dias.has(k) ? dias.delete(k) : dias.add(k); b.setAttribute("aria-pressed", String(dias.has(k))); };
      return b;
    }));
    const horas = (v) => { const s = el("select", {}, Array.from({ length: 25 }, (_, h) => el("option", { value: String(h), text: hh(h) }))); s.value = String(v); return s; };
    const linhas = el("div", { class: "ded-turnos" });
    const addTurno = (de, ate) => {
      if (linhas.children.length >= 3) return;
      const a = horas(de), b = horas(ate);
      const ln = el("div", { class: "ded-turno" }, el("span", { class: "meta", text: "Das" }), a, el("span", { class: "meta", text: "às" }), b,
        el("button", { type: "button", class: "btn small link", onclick: () => { if (linhas.children.length > 1) ln.remove(); } }, "Tirar"));
      linhas.append(ln);
    };
    (d?.turnos?.length ? d.turnos : [{ de: 11, ate: 15 }, { de: 18, ate: 22 }]).forEach((t) => addTurno(t.de, t.ate));
    const cid = el("select", {}, ...opcoesCidade(d?.cidade || f.cidade)); cid.value = d?.cidade || f.cidade || "";
    const valor = el("input", { inputmode: "decimal", placeholder: "Ex.: 450,00", autocomplete: "off" }); if (d?.valor_semanal != null) valor.value = String(d.valor_semanal).replace(".", ",");
    const desde = el("input", { type: "date" }); desde.value = d?.desde || App.u.diaChave(new Date());
    const obs = el("input", { maxlength: "200", autocomplete: "off", placeholder: "Opcional" }); obs.value = d?.observacao || "";
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const j = janela(d ? `Ajustar o combinado de ${nome}` : `Dedicar ${nome}`,
      el("p", { class: "meta", style: "margin:0", text: "Combinado fixo toda semana, até alguém encerrar. Aparece sozinho nos calendários, sem precisar planejar." }),
      el("div", { class: "ded-campo" }, el("span", { class: "ded-rot", text: "Dias" }), botoesDias),
      el("div", { class: "ded-campo" }, el("span", { class: "ded-rot", text: "Horários" }), linhas,
        el("button", { type: "button", class: "btn small link", style: "justify-self:start;padding-left:0", onclick: () => addTurno(18, 22) }, "+ Outro horário")),
      el("label", {}, "Cidade", cid),
      el("div", { class: "grid2" }, el("label", {}, "Valor semanal", valor), el("label", {}, "Começa em", desde)),
      el("label", {}, "Observação", obs),
      erro,
      el("div", { class: "actions" },
        el("button", { class: "btn primary", type: "button", onclick: async (e) => {
          erro.hidden = true;
          const turnos = [...linhas.children].map((ln) => { const [a, b] = ln.querySelectorAll("select"); return { de: Number(a.value), ate: Number(b.value) }; });
          const v = valor.value.trim() ? Number(valor.value.replace(/\./g, "").replace(",", ".")) : null;
          if (v != null && !Number.isFinite(v)) { erro.textContent = "Confira o valor semanal."; erro.hidden = false; return; }
          const btn = e.currentTarget; btn.disabled = true;
          try {
            await rpc("dedicar_entregador", { p_id_app: f.id_app, p_cidade: cid.value || null, p_dias: [...dias], p_turnos: turnos, p_valor: v, p_desde: desde.value || null, p_observacao: obs.value.trim() || null });
            j.close(); toast(d ? "Combinado ajustado." : `${nome} agora é dedicado.`);
            delete B.ded[f.id_app]; renderConsulta();
          } catch (err) { btn.disabled = false; erro.textContent = msgErro(err); erro.hidden = false; }
        } }, d ? "Salvar" : "Dedicar"),
        el("button", { class: "btn link", type: "button", onclick: () => j.close() }, "Cancelar")));
  }
  function encerrarDedicado(f) {
    const mot = el("input", { maxlength: "200", autocomplete: "off", placeholder: "Opcional. Ex.: não renovou o combinado." });
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const j = janela(`Encerrar o combinado de ${f.nome || f.id_app}`,
      el("p", { class: "meta", style: "margin:0", text: "Ele deixa de aparecer nos calendários a partir de hoje. Os dias que já passaram continuam no Calendário." }),
      el("label", {}, "Motivo", mot), erro,
      el("div", { class: "actions" },
        el("button", { class: "btn danger", type: "button", onclick: async (e) => {
          const btn = e.currentTarget; btn.disabled = true;
          try { await rpc("encerrar_dedicado", { p_id_app: f.id_app, p_motivo: mot.value.trim() || null }); j.close(); toast("Combinado encerrado."); delete B.ded[f.id_app]; renderConsulta(); }
          catch (err) { btn.disabled = false; erro.textContent = msgErro(err); erro.hidden = false; }
        } }, "Encerrar"),
        el("button", { class: "btn link", type: "button", onclick: () => j.close() }, "Cancelar")));
  }

  function renderConsulta() {
    const box = $("#bq-consulta"), c = B.consulta;
    if (!c) return box.replaceChildren(el("p", { class: "meta", text: "Busque pelo ID do entregador (completo), ou por parte do nome. Em qualquer tela, clicar no nome de um entregador abre esta consulta." }));
    if (c.carregando) return box.replaceChildren(carregandoEl());
    if (c.erro) return box.replaceChildren(el("p", { class: "err", text: c.erro }));
    const fichas = c.entregadores || [], bl = c.bloqueios || [];
    if (!fichas.length && !c.cadastros.length) return box.replaceChildren(vazio("Nenhum entregador encontrado", "Confira o ID ou tente outra parte do nome."),
      el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: () => App.cadastrarEntregador(/^[A-Za-z0-9]{4,40}$/.test(c.q || "") ? c.q : "") }, "Cadastrar este entregador")));
    const cadDe = (id) => c.cadastros.filter((x) => (x.id_app || "").toLowerCase() === id);
    const soltos = c.cadastros.filter((x) => !fichas.some((f) => f.id_app === (x.id_app || "").toLowerCase()));
    const linhaCadastro = (x) => el("li", { text: `${x.situacao} · ${x.cidade} · enviado por ${x.enviado_por_nome} em ${dt(x.enviado_em)}${x.decidido_em ? " · decidido em " + dt(x.decidido_em) : ""}${x.motivo ? " · " + x.motivo : ""}` });
    box.replaceChildren(...[
      fichas.length > 1 ? el("p", { class: "meta", text: `${fichas.length} IDs encontrados.` }) : null,
      ...fichas.map((f) => {
        const seus = bl.filter((b) => b.id_app.toLowerCase() === f.id_app);
        const normais = seus.filter((b) => !b.leve), leves = seus.filter((b) => b.leve);
        const nomes = f.nomes_usados || [];
        const cad = cadDe(f.id_app);
        const txt = el("textarea", { maxlength: "1500", rows: "2", placeholder: "Novo comentário sobre este entregador", "aria-label": "Novo comentário sobre " + (f.nome || f.id_app), oninput: (e) => (B.rascunho[f.id_app] = e.target.value) });
        txt.value = B.rascunho[f.id_app] || "";
        const tempo = f.linha_do_tempo || [];
        return el("div", { class: "panel ficha" },
          el("div", { class: "ficha-topo" },
            el("h3", {}, f.nome || "(sem nome no cadastro)", " ", App.u.copiavel(f.id_app, "ID " + f.id_app)),
            el("div", { class: "actions", style: "margin:0" },
              App.avisos ? App.avisos.botaoOlho(f.id_app) : null,
              botaoCadastroFicha(f.id_app, cad),
              botaoDedicar(f),
              staff() ? el("button", { class: "btn small", type: "button", onclick: () => abrirEdicao(f, seus.filter((b) => !b.dados_pendentes).length) }, "Alterar dados") : null)),
          el("div", { class: "chips", style: "margin-bottom:10px" },
            el("span", { class: "chip", text: f.cidade || "Sem cidade" }),
            el("span", { class: "chip" + (seus.some((b) => b.situacao === "bloqueado") ? " x" : ""), text: seus.some((b) => b.situacao === "bloqueado") ? "Com restrição agora" : "Não está com restrição agora" }),
            seus.some((b) => b.situacao === "encerramento") ? el("span", { class: "chip x", text: "Parceria encerrada" }) : null,
            el("span", { class: "chip", text: App.u.plural(normais.length, "restrição", "restrições") }),
            el("span", { class: "chip", text: App.u.plural(leves.length, "infração leve", "infrações leves") }),
            el("span", { class: "chip", text: cad.length ? "Ativação: " + cad.map((x) => x.situacao).join(", ") : "Sem cadastro na ativação" })),
          nomes.length > 1 ? (seus.some(podeCorrigir)
            ? el("button", { class: "alerta-revisar bloco", type: "button", onclick: () => abrirNomesDiferentes(f, seus) },
                `Este ID aparece com ${nomes.length} nomes nas restrições: ${nomes.join(", ")}. Corrigir os registros ›`)
            : el("p", { class: "alerta-revisar bloco", text: `Este ID aparece com ${nomes.length} nomes nas restrições: ${nomes.join(", ")}. Se forem pessoas diferentes, o monitoramento corrige o ID de cada registro.` })) : null,
          faixaDedicado(f),
          f.atualizado_em ? el("p", { class: "meta", text: `Dados alterados por ${f.atualizado_por_nome} em ${dt(f.atualizado_em)}.` }) : null,
          cad.length ? el("div", {}, el("h4", { style: "margin:12px 0 6px", text: "Cadastro na ativação" }), el("ul", { style: "margin:0;padding-left:18px" }, cad.map(linhaCadastro))) : null,
          el("h4", { style: "margin:12px 0 6px", text: f.comentarios.length ? `Comentários (${f.comentarios.length})` : "Comentários" }),
          f.comentarios.length ? listaComentarios(f.comentarios, apagarComentario) : el("p", { class: "meta", text: "Nenhum comentário ainda." }),
          el("div", { style: "display:grid;gap:6px" }, txt,
            el("div", { class: "actions" },
              el("label", { class: "lembrar-sel" }, "Lembrar de retornar",
                (() => { const sl = el("select", { "data-lembrar": f.id_app, onchange: (e) => { B.lembrar = { ...(B.lembrar || {}), [f.id_app]: e.target.value }; } }, LEMBRAR.map(([v, t]) => el("option", { value: v, text: t }))); sl.value = B.lembrar?.[f.id_app] || ""; return sl; })()),
              el("button", { class: "btn small", type: "button", onclick: (e) => comentar(f.id_app, e.currentTarget) }, "Adicionar comentário"))),
          tempo.length ? el("details", { style: "margin-top:14px", open: B.tempoAberto?.[f.id_app] ? true : null, ontoggle: (e) => { B.tempoAberto = { ...(B.tempoAberto || {}), [f.id_app]: e.target.open }; } },
            el("summary", { style: "cursor:pointer;font-weight:600", text: `Linha do tempo (${tempo.length})` }),
            el("ol", { class: "timeline", style: "margin-top:8px" }, tempo.map((x) => el("li", {},
              el("b", { text: dt(x.em) }), " ", el("span", { class: "tag", text: MOD_TXT[x.modulo] }), ` ${App.u.restricao(x.texto)}${x.por_nome ? " · " + x.por_nome : ""}${x.detalhe ? " · " + App.u.restricao(x.detalhe) : ""}`)))) : null,
          el("h4", { style: "margin:14px 0 6px", text: normais.length ? `Restrições (${normais.length})` : "Nenhuma restrição" }),
          normais.length ? tabelaBloqueios(normais) : null,
          leves.length ? el("h4", { style: "margin:14px 0 6px", text: `Infrações leves (${leves.length})` }) : null,
          leves.length ? tabelaBloqueios(leves) : null);
      }),
      soltos.length ? el("div", { class: "panel" },
        el("h3", { text: "Cadastros na ativação sem restrições" }),
        el("ul", {}, soltos.map((x) => el("li", { text: `${x.id_app || "(sem ID)"} · ${x.situacao} · ${x.cidade} · enviado em ${dt(x.enviado_em)}${x.motivo ? " · " + x.motivo : ""}` })))) : null,
    ].filter(Boolean));
  }

  // ---------- histórico ----------
  // filtros do Histórico: a busca e os filtros rodam no banco, que devolve só a página da tela (100 por vez)
  const POR_PAGINA = 100;
  function argsHist(por = POR_PAGINA, pagina = B.pagina || 1) {
    const inf = $("#bq-hist-inf").value;
    return { p_pagina: pagina, p_por: por, p_busca: $("#bq-q-hist").value.trim() || null, p_situacao: $("#bq-hist-sit").value || null,
      p_cidade: $("#bq-hist-cidade").value || null, p_infracao: inf ? Number(inf) : null, p_quem: $("#bq-hist-quem").value || null, p_tipo: $("#bq-hist-tipo").value || null,
      p_meus: $("#bq-hist-meus").checked };
  }
  const chaveHist = () => { const a = argsHist(); delete a.p_pagina; return JSON.stringify(a); };
  async function carregarHist() {
    const chave = chaveHist();
    if (B.histChave !== chave) { B.histChave = chave; B.pagina = 1; }
    const d = await rpc("listar_bloqueios_pagina", argsHist());
    if (chave === chaveHist()) B.hist = d;
  }
  let histT = null;
  const filtrarHist = () => { clearTimeout(histT); histT = setTimeout(() => App.carregar(), 300); };
  // atalho do cartão "Revisar registros da planilha"
  // 008d: o suporte não vê o Histórico dos outros (RLS); ele revisa por uma lista própria
  async function abrirRevisarSuporte() {
    const lista = el("div", { class: "lista-revisar" }, carregandoEl());
    const d = janela("Revisar registros da planilha",
      el("p", { class: "meta", style: "margin:0", text: "Registros com dados conflitantes. Confira cada um: corrija o que estiver errado (com o motivo) ou marque que os dados estão certos." }),
      lista);
    try {
      const l = await rpc("bloqueios_para_revisar");
      lista.replaceChildren(...(l.length ? l.map((b) => el("div", { class: "item-revisar" },
        el("div", {}, el("b", { text: b.nome }), " ", el("span", { class: "mono meta", text: b.id_app }),
          el("div", { class: "meta", text: `${dt(b.inicio)} · ${b.infracao} · ${b.cidade || "sem cidade"}` }),
          el("div", { class: "alerta-revisar", text: b.revisar })),
        el("button", { class: "btn small", type: "button", onclick: () => { d.close(); abrirCorrecao(b); } }, "Revisar"))) : [vazio("Nada para revisar", "Todos os registros da planilha já foram conferidos.")]));
    } catch (e) { lista.replaceChildren(el("p", { class: "err", text: msgErro(e) })); }
  }
  function abrirRevisar() {
    if (!staff()) return abrirRevisarSuporte();
    ["#bq-q-hist", "#bq-hist-cidade", "#bq-hist-inf", "#bq-hist-quem", "#bq-hist-tipo"].forEach((x) => ($(x).value = ""));
    $("#bq-hist-sit").value = "revisar";
    B.hist = null;
    if (location.hash === "#bloqueios/historico") App.carregar(); else location.hash = "#bloqueios/historico";
  }

  // depois de registrar: o Histórico já filtrado pelo ID (008c: o Histórico junta o antigo "Meus registros")
  function verNoHistorico(id) {
    ["#bq-hist-cidade", "#bq-hist-inf", "#bq-hist-quem", "#bq-hist-tipo", "#bq-hist-sit"].forEach((x) => ($(x).value = ""));
    $("#bq-q-hist").value = id || "";
    B.hist = null; B.pagina = 1;
    if (location.hash === "#bloqueios/historico") App.carregar(); else location.hash = "#bloqueios/historico";
  }
  function renderHist() {
    const h = B.hist, t = $("#bq-t-hist");
    const cols = [["Situação"], ["Entregador"], ["Infração e punição"], ["Registro"], ["Tratativa"], [""]];
    if (!h) { $("#bq-hist-total").textContent = ""; return t.replaceChildren(...tabela(cols, [], "Carregando…")); }
    preencher($("#bq-hist-cidade"), h.cidades.slice().sort().map((c) => [c, c]), "Todas as cidades");
    preencher($("#bq-hist-inf"), opcInfracoes(), "Todas as infrações");
    preencher($("#bq-hist-quem"), h.quem.slice().sort().map((n) => [n, n]), "Registrado por qualquer pessoa");
    const paginas = Math.max(1, Math.ceil(h.total / h.por));
    const ini = (h.pagina - 1) * h.por;
    $("#bq-hist-sub").textContent = "Todas as restrições e infrações leves. Clique numa linha para ver o histórico de cada um.";
    $("#bq-hist-total").textContent = `${h.total} de ${App.u.plural(h.total_geral, "restrição", "restrições")}` + (paginas > 1 ? ` · mostrando ${ini + 1} a ${Math.min(ini + h.por, h.total)}` : "");
    $("#bq-hist-meus-box").hidden = false;  // 009x6: o suporte vê tudo e pode filtrar os seus
    // 008d: quadrinhos como os do Histórico da ativação; clicar filtra pela situação
    const c = h.contagens, sitAtual = $("#bq-hist-sit").value;
    const quadro = (k, v, sit, cls = "") => el("button", { type: "button", class: "tile clicavel " + cls + (sitAtual === sit ? " ativo" : ""), "aria-pressed": String(sitAtual === sit),
      title: sit ? "Filtrar: " + k : "Tirar o filtro de situação", onclick: () => { $("#bq-hist-sit").value = sitAtual === sit ? "" : sit; B.pagina = 1; filtrarHist(); } },
      el("div", { class: "k", text: k }), el("div", { class: "v", text: v ?? "…" }));
    $("#bq-hist-tiles").replaceChildren(...(c ? [quadro(staff() && !$("#bq-hist-meus").checked ? "Registros" : "Registrados por você", c.todos, ""),
      quadro("Com restrição agora", c.bloqueado, "bloqueado", "hl2"), quadro("Tratativa pendente", c.tratativa_pendente, "tratativa_pendente", "hl"),
      quadro("Liberados (prazo cumprido)", c.liberado, "liberado", "good"), quadro("Liberados antes", c.liberado_antes, "liberado_antes"),
      quadro("Parceria encerrada", c.encerramento, "encerramento"), quadro("Para revisar", c.revisar, "revisar", c.revisar ? "hl" : "")] : []));
    const ir = (n) => { B.pagina = n; App.carregar(); $("#bq-t-hist").scrollIntoView({ block: "start" }); };
    $("#bq-hist-paginas").replaceChildren(...(paginas > 1 ? [
      el("button", { class: "btn small", type: "button", disabled: h.pagina === 1, onclick: () => ir(h.pagina - 1) }, "‹ Anterior"),
      el("span", { text: `Página ${h.pagina} de ${paginas}` }),
      el("button", { class: "btn small", type: "button", disabled: h.pagina === paginas, onclick: () => ir(h.pagina + 1) }, "Próxima ›")] : []));
    t.replaceChildren(...tabela(cols, h.itens.map((b) => {
      const acoes = el("td", { class: "acoes-hist" });
      if (podeCorrigir(b) && !B.confirmar[b.id]) acoes.append(el("button", { class: "btn quiet", type: "button", onclick: () => abrirCorrecao(b) }, "Corrigir"));
      acoes.append(botaoAnexos(b));
      if (mod()) {
        if (B.confirmar[b.id]) acoes.append(el("button", { class: "btn danger small", type: "button", onclick: (e) => excluir(b, e.currentTarget) }, "Confirmar exclusão"), el("button", { class: "btn link", type: "button", onclick: () => { delete B.confirmar[b.id]; render(); } }, "Cancelar"));
        else acoes.append(el("button", { class: "btn quiet", type: "button", onclick: () => { B.confirmar[b.id] = true; render(); } }, "Excluir"));
      }
      const aberto = B.abertos.has(b.id);
      acoes.prepend(el("button", { class: "btn link", type: "button", "aria-expanded": String(aberto), onclick: (e) => { e.stopPropagation(); alternarHist(b.id); } }, aberto ? "Ocultar histórico" : "Ver histórico"));
      const linha = el("tr", { class: "clicavel", onclick: (e) => { if (!e.target.closest("button, a")) alternarHist(b.id); } }, el("td", {}, pillSit(b.situacao), b.revisar ? el("div", {}, alertaRevisar(b, true)) : null),
        el("td", { class: "col-entregador" }, linkFicha(b), el("div", { class: "meta" }, el("span", { class: "mono", text: b.id_app }), " · " + (b.cidade || "sem cidade"))),
        el("td", { class: "col-infracao" }, el("div", {}, b.infracao, b.leve ? el("span", { class: "tag", style: "margin-left:6px", text: "LEVE" }) : null),
          el("div", { class: "meta" }, punicaoTxt(b) + (b.leve ? "" : " · " + ord(b.ocorrencia) + " ocorrência" + (b.ocorrencia < b.ocorrencia_total ? ` (${ord(b.ocorrencia_total)} no total)` : "")))),
        el("td", {}, el("span", { class: "nowrap-data", text: dt(b.inicio) }), el("div", { class: "meta", text: "por " + (b.registrado_por_nome || "—") })),
        el("td", {}, tratativaCurta(b)), acoes);
      return aberto ? [linha, el("tr", { class: "detalhe-hist" }, el("td", { colspan: String(cols.length) }, detalheHist(b)))] : [linha];
    }).flat(), "Nenhuma restrição com esse filtro."));
  }
  // histórico de cada registro (como no Histórico da ativação): eventos + dados que não cabem na linha
  async function alternarHist(id) {
    if (B.abertos.has(id)) B.abertos.delete(id); else B.abertos.add(id);
    render();
    if (B.abertos.has(id) && !B.eventos[id]) {
      try { B.eventos[id] = await rpc("eventos_do_bloqueio", { p_bloqueio: id }); } catch (e) { B.eventos[id] = { erro: msgErro(e) }; }
      render();
    }
  }
  // 008d6: histórico aberto em blocos: dados do registro, tratativa e o que aconteceu (data na frente)
  function detalheHist(b) {
    const ev = B.eventos[b.id];
    const sit = b.situacao;
    return el("div", { class: "detalhe-bloqueio" },
      el("div", { class: "det-bloco" }, el("h4", { text: "Dados do registro" }),
        el("dl", { class: "fields" },
          fld(b.leve ? "Infração leve" : "Infração", b.infracao),
          fld("Ocorrência", b.leve ? "Conta para o limite de leves" : b.ocorrencia < b.ocorrencia_total ? `${ord(b.ocorrencia)} para a punição (${ord(b.ocorrencia_total)} no histórico)` : ord(b.ocorrencia)),
          fld("Punição", punicaoTxt(b)),
          fld("Início", dt(b.inicio)),
          fld(sit === "bloqueado" ? "Libera em" : "Fim", b.preventiva && sit === "bloqueado" ? aguardando(b) : b.fim ? dt(b.fim) + (sit === "bloqueado" ? ` (falta ${falta(b.fim)})` : "") : "—"),
          fld("Cidade", b.cidade),
          fld("Registrado por", b.registrado_por === S.me.id ? "Você" : b.registrado_por_nome),
          b.observacao ? fld("Observação", b.observacao) : null,
          b.motivo_liberacao ? fld("Motivo da liberação", b.motivo_liberacao) : null,
          b.importado ? fld("Origem", "Veio da planilha") : null)),
      el("div", { class: "det-bloco" }, el("h4", { text: "Tratativa" }), el("div", { class: "trat-completa" }, bulletTratativa(b))),
      b.dados_pendentes || sit === "revertido" ? null : el("div", { class: "actions" }, botaoMensagem(b), el("span", { class: "meta", text: sit === "liberado_antes" ? "Mensagem de liberação antes do prazo." : b.leve ? "Aviso de infração leve." : b.horas == null ? "Mensagem de encerramento de parceria." : "Mensagem de restrição temporária." })),
      el("div", { class: "det-bloco" }, el("h4", { text: "O que aconteceu" }),
        !ev ? el("p", { class: "meta", text: "Carregando histórico…" }) : ev.erro ? el("p", { class: "err", text: ev.erro })
          : ev.length ? el("ol", { class: "timeline det-linha" }, ev.map((x) => el("li", {},
              el("span", { class: "quando", text: dt(x.em) }),
              el("span", {}, el("b", { text: EVB[x.tipo] || x.tipo }), x.por_nome ? ` por ${x.por_nome}` : "", x.detalhe ? el("div", { class: "meta", text: x.detalhe }) : null))))
          : el("p", { class: "meta", text: "Sem eventos registrados." })));
  }
  async function excluir(b, btn) {
    btn.disabled = true;
    try { await rpc("excluir_bloqueio", { p_bloqueio: b.id }); delete B.confirmar[b.id]; toast("Restrição excluída."); await carregar(); }
    catch (e) { btn.disabled = false; toast(msgErro(e)); }
  }
  $("#bq-export").addEventListener("click", async (ev) => {
    const btn = ev.currentTarget; btn.disabled = true;
    let itens;
    try { itens = (await rpc("listar_bloqueios_pagina", argsHist(5000, 1))).itens; } catch (e) { btn.disabled = false; return toast(msgErro(e)); }
    btn.disabled = false;
    baixarCSV("bloqueios",
    ["id_entregador", "nome", "cidade", "tipo", "infracao", "ocorrencia", "ocorrencia_historico", "horas", "situacao", "inicio", "fim", "registrado_por", "tratativa", "tratativa_responsavel", "tratativa_concluida_em", "tratativa_nota", "liberado_antes_em", "motivo_liberacao", "revisar"],
    itens.map((b) => [b.id_app, b.nome, b.cidade, b.leve ? "leve" : "bloqueio", b.infracao, b.ocorrencia, b.ocorrencia_total, b.horas ?? "encerramento", SIT[b.situacao], b.inicio, b.fim, b.registrado_por_nome,
      b.tarefa ? (b.tarefa.status === "pendente" ? "pendente" : "realizada") : "sem tratativa", b.tarefa?.responsavel_nome, b.tarefa?.concluida_em, b.tarefa?.nota, b.liberado_em, b.motivo_liberacao, b.revisar]));
  });

  // ---------- regras (moderador) ----------
  function renderRegras() {
    const R = B.regras;
    if (!R) return;
    const linhas = R.infracoes.filter((i) => !i.leve).map((i) => linhaInfracao(i));
    linhas.push(linhaInfracao({ id: null, nome: "", horas_1a: null, horas_2a: null, terceira_encerra: false, fator: 1.3, janela_dias: null, ativa: true, previstas: [] }));
    $("#bq-t-regras").replaceChildren(
      el("thead", {}, el("tr", {}, ["Infração", "1ª (h)", "2ª (h)", "3ª encerra?", "Aumento da 3ª em diante", "Zera a contagem após", "Ativa", "Punições previstas (1ª → 5ª)", ""].map((h) => el("th", { text: h })))),
      el("tbody", {}, linhas));
    // infrações leves
    if (document.activeElement?.closest("#bq-f-leves") == null) { $("#bq-leves-limite").value = R.leves.limite; $("#bq-leves-janela").value = R.leves.janela_dias; }
    const normais = R.infracoes.filter((i) => !i.leve);
    $("#bq-t-leves").replaceChildren(
      el("thead", {}, el("tr", {}, ["Motivo", "Duração do aviso", "Ao atingir o limite, vira restrição de", "Ativa", ""].map((h) => el("th", { text: h })))),
      el("tbody", {}, [...R.infracoes.filter((i) => i.leve), { id: null, nome: "", horas_1a: 0.5, escala_para: null, ativa: true }].map((i) => {
        const nova = i.id == null;
        const nome = el("input", { type: "text", "aria-label": "Motivo", placeholder: nova ? "Novo motivo…" : "", maxlength: "150" }); nome.value = i.nome;
        const min = el("input", { type: "number", min: "1", max: "1440", "aria-label": "Duração em minutos" }); min.value = Math.round(Number(i.horas_1a) * 60);
        const esc = el("select", { "aria-label": "Infração normal gerada" }, el("option", { value: "", text: "Não gera restrição" }), ...normais.map((n) => el("option", { value: n.id, text: n.nome })));
        esc.value = i.escala_para ?? "";
        const at = el("input", { type: "checkbox", "aria-label": "Ativa" }); at.checked = i.ativa;
        return el("tr", {}, el("td", {}, nome), el("td", {}, min, " min"), el("td", {}, esc), el("td", {}, at),
          el("td", {}, el("button", { class: nova ? "btn small" : "btn primary small", type: "button", onclick: (e) => salvarLeve(i.id, nome.value, min.value, esc.value, at.checked, e.currentTarget) }, nova ? "Adicionar" : "Salvar")));
      })));
    $("#bq-t-cidades").replaceChildren(
      el("thead", {}, el("tr", {}, ["Cidade", "Gestão", "Recebe as tratativas"].map((h) => el("th", { text: h })))),
      el("tbody", {}, R.cidades.filter((c) => c.ativa).map((c) => el("tr", {}, el("td", { text: c.nome }),
        el("td", {}, el("span", { class: "gestao " + (c.gestao || "quero"), text: c.gestao === "operador" ? "Operador Logístico" : "Quero Delivery" })),
        el("td", {}, c.responsavel_valido ? c.responsavel_nome : "Moderadores",
          c.responsavel_email && !c.responsavel_valido ? el("div", { class: "alerta-revisar", text: `${c.responsavel_nome || c.responsavel_email} não é monitorador nas restrições: vai para os moderadores` }) : null)))));
  }
  function linhaInfracao(i) {
    const nova = i.id == null;
    const num = (v, rot, ph) => { const n = el("input", { type: "number", min: "1", step: "1", "aria-label": rot, placeholder: ph }); n.value = v ?? ""; return n; };
    const nome = el("input", { type: "text", "aria-label": "Nome da infração", placeholder: nova ? "Nova infração…" : "", maxlength: "150" }); nome.value = i.nome;
    const h1 = num(i.horas_1a, "Horas na 1ª ocorrência", "encerra"), h2 = num(i.horas_2a, "Horas na 2ª ocorrência", "encerra");
    const t3 = el("input", { type: "checkbox", "aria-label": "A 3ª ocorrência encerra a parceria" }); t3.checked = i.terceira_encerra;
    const fator = el("input", { type: "number", min: "0", max: "400", step: "5", "aria-label": "Aumento em % a partir da 3ª" }); fator.value = Math.round((Number(i.fator) - 1) * 100);
    const jan = num(i.janela_dias, "Zera a contagem após quantos dias sem ocorrência", "nunca");
    const at = el("input", { type: "checkbox", "aria-label": "Infração ativa" }); at.checked = i.ativa;
    return el("tr", {},
      el("td", {}, nome), el("td", {}, h1), el("td", {}, h2), el("td", {}, el("label", { class: "check" }, t3, "sim")),
      el("td", {}, fator, " %"), el("td", {}, jan, " dias"), el("td", {}, at),
      el("td", {}, el("div", { class: "chips" }, (i.previstas || []).map((h) => el("span", { class: "chip" + (h == null ? " x" : ""), text: h == null ? "encerra" : `${h} h` })))),
      el("td", {}, el("button", { class: nova ? "btn small" : "btn primary small", type: "button", onclick: (e) => salvarInfracao(i.id, {
        nome: nome.value, h1: h1.value, h2: h2.value, t3: t3.checked, fator: 1 + Number(fator.value || 0) / 100, jan: jan.value, ativa: at.checked }, e.currentTarget) }, nova ? "Adicionar" : "Salvar")));
  }
  async function salvarInfracao(id, v, btn) {
    btn.disabled = true;
    try {
      await rpc("salvar_infracao", { p_id: id, p_nome: v.nome, p_horas_1a: v.h1 ? Number(v.h1) : null, p_horas_2a: v.h2 ? Number(v.h2) : null,
        p_terceira_encerra: v.t3, p_fator: v.fator, p_janela_dias: v.jan ? Number(v.jan) : null, p_ativa: v.ativa });
      toast(id ? "Regra atualizada. Vale para as próximas restrições." : "Infração adicionada.");
      B.regras = await rpc("regras_bloqueio"); render();
    } catch (e) { toast(msgErro(e)); }
    finally { btn.disabled = false; }
  }
  async function salvarLeve(id, nome, minutos, escala, ativa, btn) {
    btn.disabled = true;
    try {
      await rpc("salvar_infracao_leve", { p_id: id, p_nome: nome, p_minutos: minutos ? Number(minutos) : null, p_escala_para: escala ? Number(escala) : null, p_ativa: ativa });
      toast(id ? "Infração leve atualizada." : "Motivo de infração leve adicionado.");
      B.regras = await rpc("regras_bloqueio"); render();
    } catch (e) { toast(msgErro(e)); }
    finally { btn.disabled = false; }
  }
  $("#bq-f-leves").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try {
      await rpc("salvar_parametros_leves", { p_limite: Number($("#bq-leves-limite").value), p_janela_dias: Number($("#bq-leves-janela").value) });
      toast("Regra das infrações leves atualizada."); document.activeElement?.blur();
      B.regras = await rpc("regras_bloqueio"); render();
    } catch (e) { toast(msgErro(e)); }
  });
  // 009z37 (pedido do usuário): a tratativa não atrasa mais; o "Prazo da tratativa" saiu da aba Regras

  // ---------- entregadores de atenção ----------
  const MOTIVO_FILTRO = { leve: "leve do limite", reincidente: "reincidente", tipos: "tipos de infração", aprovado: "aprovado há pouco" };
  function renderAtencao() {
    const l = B.atencao, box = $("#bq-atencao-lista");
    if (!l) return box.replaceChildren(carregandoEl());
    const q = $("#bq-q-atencao").value, mt = $("#bq-atencao-motivo").value;
    const lista = l.filter((x) => (!q || norm([x.nome, x.id_app, x.cidade].join(" ")).includes(norm(q))) && (!mt || x.motivos.some((m) => m.includes(MOTIVO_FILTRO[mt]))));
    if (!l.length) return box.replaceChildren(vazio("Ninguém em atenção agora", "Quando um entregador chegar perto de uma punição maior, ele aparece aqui."));
    if (!lista.length) return box.replaceChildren(vazio("Nada com esse filtro", ""));
    box.replaceChildren(el("div", { class: "queue" }, lista.map((x) => el("article", { class: "card" },
      el("div", { class: "head" },
        el("span", { class: "name" }, linkFicha({ id_app: x.id_app, nome: x.nome || "ID " + x.id_app }), el("span", { class: "mono meta", text: x.id_app }),
          x.bloqueado_agora ? pillSit("bloqueado") : null),
        el("span", { class: "espera velho", text: `último registro ${dt(x.ultimo)}` })),
      el("div", { class: "motivos" }, x.motivos.map((m) => el("span", { text: App.u.restricao(m) }))),
      el("div", { class: "meta", text: `${x.cidade || "Sem cidade"} · ${App.u.plural(x.bloqueios, "restrição", "restrições")} e ${App.u.plural(x.leves, "infração leve", "infrações leves")} contando agora` })))));
  }
  ["#bq-q-atencao", "#bq-atencao-motivo"].forEach((s) => $(s).addEventListener("input", () => renderAtencao()));

  // ---------- filtros que só redesenham ----------
  ["#bq-q-trat", "#bq-trat-cidade", "#bq-trat-minhas", "#bq-q-ativos", "#bq-ativos-cidade", "#bq-ativos-inf",
  ].forEach((s) => $(s).addEventListener("input", render));
  ["#bq-q-hist", "#bq-hist-sit", "#bq-hist-cidade", "#bq-hist-inf", "#bq-hist-quem", "#bq-hist-tipo", "#bq-hist-meus"].forEach((s) => $(s).addEventListener("input", filtrarHist));

  // 0.10.0 (spec B6): "Ver todas" do quadro da tela inicial abre Com restrição agora na cidade, com o filtro escolhido
  const abrirAtivos = (cid, filtro) => { B.atCidadeIr = cid && cid !== "*" ? cid : ""; B.atFil = filtro || "todas";
    const s0 = $("#bq-ativos-cidade"); if (s0) s0.value = B.atCidadeIr;
    location.hash = "#bloqueios/novo/ativos"; };
  App.bloqueios = { abrirAtivos, aguardando, fimRestricao, cardBloqueio, concluir, mensagemTratativa, gerarMensagem, avisoSigilo, marcarSigilo, etiquetaSigilo, botaoSigilo, caixaSigilo, aplicarSigilo, horasTxt, ord, termino, varsMensagem, B, TAREFA, realocar, abrirFicha, abrirRevisar, diasDed: diasTxt, turnosDed: turnosTxt };
  App.modulo({
    id: "bloqueios", nome: "Restrições",
    acesso: () => !!papel(),
    // 0.4.0 (prévia aprovada): Restrições = Nova restrição em cima e Com restrição agora embaixo; Tratativas em tabela;
    // a Consultar virou o campo no fim da linha das abas (a tela dela abre como aba oculta); a lista Atenção saiu da tela
    abas: [
      { id: "novo", nome: "Restrições", secao: "v-bq-novo" },
      { id: "tratativas", nome: "Tratativas", secao: "v-bq-tratativas", contador: "c-trat", alerta: true },  // 009x6: todos veem; só leitura para o suporte
      { id: "consultar", nome: "Consultar entregador", secao: "v-bq-consultar", oculta: true, dono: "novo" },
      { id: "historico", nome: "Histórico", secao: "v-bq-historico" },
      { id: "regras", nome: "Regras", secao: "v-bq-regras", pode: mod },
    ],
    extraAbas: campoConsulta,
    padrao: () => "novo",
    async carregar(aba) {
      const t = [];
      // regras e cidades: recarrega na aba Regras e a cada 5 min (alguém pode ter mudado)
      if (!B.regras || aba === "regras" || Date.now() - (B.regrasEm || 0) > 300000)
        t.push(rpc("regras_bloqueio").then((d) => { B.regras = d; B.regrasEm = Date.now(); }));
      if (aba === "tratativas") t.push(B.tratVer === "concluida" ? carregarConcluidas() : rpc("listar_tarefas", { p_status: "pendente" }).then((d) => (B.tarefas.pendente = d)));
      if (aba === "novo") {
        t.push(rpc("listar_bloqueios", { p_escopo: "ativos" }).then((d) => (B.lista.ativos = d)));
        t.push(carregarHoje().catch((e) => { console.error("registrados hoje", e); B.hoje = []; }));
      }
      if (aba === "tratativas" && staff()) t.push(App.minhasCidades?.());
      if (aba === "historico") t.push(carregarHist());
      await Promise.all(t);
    },
    render(aba) {
      if (aba === "novo") { renderAtivos(); renderHoje(); }
      ({ tratativas: renderTratativas, novo: renderNovo, consultar: renderConsulta,
         historico: renderHist, regras: renderRegras })[aba]?.();
    },
    contadores() {
      if (staff()) App.contador("c-trat", S.resumo?.bloqueios?.tratativas_pendentes || 0);
    },
  });
})();
