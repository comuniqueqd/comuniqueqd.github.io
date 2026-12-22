// 0.11.0 "A página do entregador" (spec docs/specs/inicio-ficha-calendario.md, parte E, aprovada em 21/12/2026).
// #ficha/<ID ou parte do nome>: tudo sobre um entregador num lugar só. Os dados vêm de consultar_entregador (cadastro,
// restrições, comentários, linha do tempo), ficha_entregador (situação, combinados, financeiro, responsável) e
// entregas_entregador (Tableau, 7 ou 30 dias). As restrições usam os mesmos pedaços do Histórico (App.bloqueios).
(() => {
  "use strict";
  const App = window.App;
  const { $, el, janela, dt, dia, toast, vazio, rpc, msgErro, plural, diaChave } = App.u;
  const S = App.S;
  const BQ = App.bloqueios;
  const F = { q: "", dados: null, extra: null, erro: null, erroExtra: null, ent: {}, dias: 30, seq: 0,
    rascunho: {}, lembrar: {}, linha: "tudo", limLinha: 8, limRest: 5 };
  const papel = () => S.me?.papel_bloqueios;
  const planeja = () => ["moderador", "monitorador"].includes(papel());

  // ---------- utilidades ----------
  const n1 = (v, c = 1) => (v == null ? "—" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: c }));
  const brl = (v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const diaCurto = (iso) => `${SEM[new Date(iso + "T12:00:00").getDay()]} ${ddmm(iso)}`;
  const somaDias = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const entre = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 86400000);
  const hoje = () => diaChave(new Date());
  const haDias = (iso) => { const n = entre(iso, hoje()); return n <= 0 ? "hoje" : n === 1 ? "ontem" : `há ${n} dias`; };
  const nomeCidade = (c) => { const [n, uf] = String(c || "").split(" - "); return n ? n.toLowerCase().replace(/(^|[\s'])(\p{L})/gu, (m) => m.toUpperCase()).replace(/ (D[aeo]s?|E) /g, (m) => m.toLowerCase()) + (uf ? " - " + uf : "") : ""; };
  const faixas = (hs) => { const r = []; for (const h of [...hs].sort((a, b) => a - b)) { const u = r[r.length - 1]; if (u && u[1] === h - 1) u[1] = h; else r.push([h, h]); }
    const t = r.map(([a, b]) => (a === b ? `${a}h` : `${a}h às ${b}h`)); return t.length > 1 ? `${t.slice(0, -1).join(", ")} e ${t[t.length - 1]}` : t[0] || ""; };
  const sla = (p, a) => (p ? Math.round(1000 - (a * 1000) / p) / 10 : null);
  const btn = (t, fn, cls = "btn small") => el("button", { class: cls, type: "button", onclick: fn }, t);
  const iguais = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();

  // ---------- dados ----------
  const endereco = () => (F.q ? "#ficha/" + encodeURIComponent(F.q) : "#ficha");
  function escolher(q) {
    q = String(q || "").trim();
    if (q === F.q) return;
    Object.assign(F, { q, dados: null, extra: null, erro: null, erroExtra: null, ent: {}, dias: 30, linha: "tudo", limLinha: 8, limRest: 5 });
  }
  const oMeu = () => (F.dados?.entregadores || []).find((f) => iguais(f.id_app, F.q));
  async function carregar() {
    const seq = ++F.seq, q = F.q, t = [];
    const meu = () => seq === F.seq && q === F.q;
    if (!BQ.B.regras) t.push(rpc("regras_bloqueio").then((d) => { BQ.B.regras = d; BQ.B.regrasEm = Date.now(); }).catch((e) => console.error(e)));
    if (q) t.push((async () => {
      try {
        const d = await rpc("consultar_entregador", { p_busca: q });
        if (!meu()) return;
        F.dados = d; F.erro = null;
        // busca por nome com um resultado só: a página dele, com o ID no endereço
        if (!oMeu() && d.entregadores?.length === 1) {
          F.q = d.entregadores[0].id_app;
          history.replaceState(null, "", endereco());
        } else if (!oMeu() && d.entregadores?.length > 1) return;
      } catch (e) { if (meu()) F.erro = msgErro(e); return; }
      const id = F.q;
      if (!/^[A-Za-z0-9_-]+$/.test(id)) return;
      try {
        const x = await rpc("ficha_entregador", { p_id_app: id });
        if (id !== F.q) return;
        F.extra = x; F.erroExtra = null;
        if (x?.dedicado) BQ.B.ded[x.id_app] = x.dedicado; else if (x) delete BQ.B.ded[x.id_app];
        if (x?.tableau) carregarEntregas();
      } catch (e) { if (id === F.q) F.erroExtra = msgErro(e); }
    })());
    await Promise.all(t);
  }
  // o bloco Entregas chega depois (é o mais pesado); guardado por 5 min
  async function carregarEntregas() {
    const id = F.q, d = F.dias, g = F.ent[d];
    if (g?.indo || (g?.em && Date.now() - g.em < 300000)) return;
    F.ent[d] = { ...(g || {}), indo: true };
    try { const r = await rpc("entregas_entregador", { p_id_app: id, p_dias: d }); if (id === F.q) F.ent[d] = { em: Date.now(), r }; }
    catch (e) { if (id === F.q) F.ent[d] = { em: Date.now(), erro: msgErro(e) }; }
    if (id === F.q && App.atual.mod === "ficha") App.render();
  }
  async function reler() {
    if (App.atual?.mod !== "ficha") return;
    await carregar(); App.render();
  }

  // ---------- comentários ----------
  const LEMBRAR = [["", "Sem lembrete"], ["1h", "Em 1 hora"], ["3h", "Em 3 horas"], ["amanha", "Amanhã às 9h"], ["2d", "Em 2 dias, às 9h"], ["7d", "Em 1 semana, às 9h"]];
  function lembrarEm(op) {   // horário de Brasília, sem horário de verão
    if (!op) return null;
    if (op.endsWith("h")) return new Date(Date.now() + Number(op.slice(0, -1)) * 3600000).toISOString();
    const dias = op === "amanha" ? 1 : Number(op.slice(0, -1));
    return new Date(`${diaChave(Date.now() + dias * 86400000)}T09:00:00-03:00`).toISOString();
  }
  async function comentar(id, b) {
    const txt = String(F.rascunho[id] || "").trim();
    if (!txt) return toast("Escreva o comentário.");
    b.disabled = true;
    const quando = lembrarEm(F.lembrar[id]);
    try {
      await rpc("comentar_entregador", { p_id_app: id, p_texto: txt, p_lembrar_em: quando });
      delete F.rascunho[id]; delete F.lembrar[id]; document.activeElement?.blur();
      toast(quando ? `Comentário adicionado. Lembrete em ${dt(quando)}, na sua Minha fila.` : "Comentário adicionado."); await reler();
    } catch (e) { b.disabled = false; toast(msgErro(e)); }
  }
  async function apagarComentario(c, b) {
    b.disabled = true;
    try { await rpc("excluir_comentario", { p_id: c.id }); toast("Comentário apagado."); await reler(); }
    catch (e) { b.disabled = false; toast(msgErro(e)); }
  }

  // ---------- janelas das ações ----------
  // janela com um formulário curto: enviar(botão) devolve verdadeiro quando deu certo (fecha)
  function janelaForm(titulo, campos, rotulo, enviar, cls = "btn primary") {
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const falha = (t) => { erro.textContent = t; erro.hidden = false; return false; };
    const ok = el("button", { class: cls, type: "button", onclick: async () => {
      erro.hidden = true; ok.disabled = true;
      try { if (await enviar(falha)) { d.close(); App.carregar(); return; } } catch (e) { falha(msgErro(e)); }
      ok.disabled = false;
    } }, rotulo);
    const d = janela(titulo, ...campos, erro, el("div", { class: "actions" }, ok, el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
    return { d, ok, falha };
  }
  const seletorCidade = (c) => { const s = el("select", {}, ...BQ.opcoesCidade(c)); s.value = c || ""; return s; };

  function abrirPreventiva(f) {
    const cid = seletorCidade(f.cidade), s = F.extra?.semana;
    const obs = el("textarea", { rows: 3, maxlength: 600, placeholder: "O que aconteceu (vai junto no registro)" });
    if (atrasaMuito(s)) obs.value = `${plural(s.at_entregador, "atraso", "atrasos")} por culpa do entregador em ${s.pedidos} entregas nos últimos 7 dias.`;
    const sigilo = BQ.caixaSigilo("fic-prev-sigilo"), linha = el("p", { class: "meta", style: "margin:0" });
    const j = janelaForm(`Restrição preventiva: ${f.nome || "ID " + f.id_app}`, [
      el("p", { class: "meta", style: "margin:0", text: "Para quem está passando do tempo nas entregas. Não tem prazo e conta como uma ocorrência de atraso. Termina quando o entregador falar com o responsável pela cidade." }),
      el("label", {}, "Cidade", cid), el("label", {}, "Observação", obs), sigilo, linha],
    "Registrar restrição preventiva", async (falha) => {
      if (!cid.value) return falha("Escolha a cidade.");
      const r = await rpc("registrar_restricao_preventiva", { p_id_app: f.id_app, p_cidade: cid.value, p_observacao: obs.value.trim() || null });
      toast(`Restrição preventiva registrada (${r.ocorrencia}ª vez). A tratativa foi para ${r.responsavel?.nome || "o responsável pela cidade"}.`);
      const b = r.bloqueio ? await BQ.aplicarSigilo(r.bloqueio, sigilo.querySelector("input").checked) : null;
      if (b) BQ.gerarMensagem({ ...b, nome: b.nome || r.nome || f.nome });
      return true;
    });
    const contato = async () => {
      linha.textContent = ""; j.ok.disabled = false;
      if (!cid.value) return;
      try {
        const r = await rpc("contato_da_cidade", { p_cidade: cid.value });
        j.ok.disabled = !r;
        linha.textContent = r ? `A tratativa vai para ${r.nome}, responsável por ${nomeCidade(cid.value)}.` : `${nomeCidade(cid.value)} ainda não tem responsável. A restrição preventiva precisa de alguém para o entregador procurar.`;
      } catch { /* o banco confere de novo ao registrar */ }
    };
    cid.addEventListener("change", contato); contato();
  }

  function abrirContato(f, motivo) {
    const cid = seletorCidade(f.cidade), resp = F.extra?.responsavel;
    const mot = el("select", {}, ["Dificuldades para entregar", "Má conduta no suporte", "Outro"].map((m) => el("option", { value: m, text: m })));
    const det = el("textarea", { rows: 2, maxlength: 600, placeholder: "O que falar com o entregador" });
    if (motivo) { mot.value = "Outro"; det.value = motivo; }
    const para = el("select", {}, resp ? el("option", { value: "resp", text: `Responsável pela cidade: ${resp.nome_completo || resp.nome}` }) : null, el("option", { value: "equipe", text: "Toda a equipe" }));
    janelaForm(`Criar contato: ${f.nome || "ID " + f.id_app}`, [
      el("p", { class: "meta", style: "margin:0", text: "Vira uma tarefa de contato com o entregador, na Minha fila de quem for fazer." }),
      el("label", {}, "Cidade", cid), el("label", {}, "Motivo", mot), el("label", {}, "Detalhes", det), el("label", {}, "Para quem", para)],
    "Criar contato", async (falha) => {
      if (!cid.value) return falha("Escolha a cidade.");
      if (mot.value === "Outro" && !det.value.trim()) return falha("Escreva os detalhes do contato.");
      // o responsável é o da cidade escolhida (o banco confere)
      await rpc("criar_tarefa", { p_tipo: "contato_entregador", p_campos: { id_app: f.id_app, cidade: cid.value, motivo: mot.value, detalhe: det.value.trim() || null }, p_para: [], p_responsavel: para.value === "resp" });
      toast("Contato criado. Aparece em Tarefas.");
      return true;
    });
  }

  const TURNOS = [["manha", "Manhã", 10, 14], ["tarde", "Tarde", 14, 18], ["noite", "Noite", 18, 23], ["dia", "Dia todo", 10, 23]];
  const FORMAS = [["turno", "por turno"], ["hora", "por hora"], ["entrega", "por entrega"], ["garantia", "garantia"]];
  // ja = combinado que já existe (Ajustar): o dia não muda
  function abrirCombinar(f, ja) {
    const cid = seletorCidade(ja?.cidade || f.cidade), quando = el("input", { type: "date", min: hoje() }); quando.value = ja?.dia || somaDias(hoje(), 1);
    if (ja) { cid.disabled = true; quando.disabled = true; }
    let turno = ja?.turno || "noite";
    const horas = (v, a, b) => { const s = el("select", {}, Array.from({ length: b - a + 1 }, (_, i) => el("option", { value: String(a + i), text: `${a + i}h` }))); s.value = String(v); return s; };
    const de = horas(ja?.de ?? 18, 0, 23), ate = horas(ja?.ate ?? 23, 1, 24);
    const bts = TURNOS.map(([k, t, a, b]) => { const x = btn(`${t} ${a}h às ${b}h`, () => { turno = k; de.value = String(a); ate.value = String(b); marcar(); }, "chip"); x.dataset.t = k; return x; });
    const marcar = () => bts.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.t === turno)));
    [de, ate].forEach((s) => s.addEventListener("change", () => { turno = "outro"; marcar(); })); marcar();
    const valor = el("input", { inputmode: "decimal", autocomplete: "off", placeholder: "Opcional. Ex.: 60,00" }); if (ja?.valor != null) valor.value = String(ja.valor).replace(".", ",");
    const forma = el("select", {}, FORMAS.map(([k, t]) => el("option", { value: k, text: t }))); forma.value = ja?.forma || "turno";
    janelaForm(`${ja ? "Ajustar o horário de" : "Combinar horário com"} ${f.nome || "ID " + f.id_app}`, [
      el("div", { class: "grid2" }, el("label", {}, "Cidade", cid), el("label", {}, "Dia", quando)),
      el("div", { class: "ded-campo" }, el("span", { class: "ded-rot", text: "Turno" }), el("div", { class: "ded-dias", role: "group", "aria-label": "Turno" }, bts)),
      el("div", { class: "grid2" }, el("label", {}, "Das", de), el("label", {}, "Até", ate)),
      el("div", { class: "grid2" }, el("label", {}, "Valor combinado", valor), el("label", {}, "Forma", forma)),
      el("p", { class: "meta", style: "margin:0", text: "Aparece no planejamento do dia, no Calendário e no Atendimento (sem o valor)." })],
    ja ? "Salvar o horário" : "Confirmar combinado", async (falha) => {
      const v = valor.value.trim() ? Number(valor.value.replace(/\./g, "").replace(",", ".")) : null;
      if (!cid.value) return falha("Escolha a cidade.");
      if (!quando.value) return falha("Escolha o dia.");
      if (v != null && !(v > 0)) return falha("Confira o valor combinado.");
      if (Number(ate.value) <= Number(de.value)) return falha("O fim precisa ser depois do início.");
      await rpc("combinar_entregador", { p_cidade: cid.value, p_dia: quando.value, p_id_app: f.id_app, p_turno: turno, p_de: Number(de.value), p_ate: Number(ate.value), p_valor: v, p_forma: v != null ? forma.value : null });
      toast(ja ? "Horário ajustado." : "Combinado salvo.");
      return true;
    });
  }
  function tirarCombinado(c) {
    janelaForm("Tirar o combinado", [el("p", { style: "margin:0", text: `${diaCurto(c.dia)}, das ${c.de}h às ${c.ate}h. Ele sai do planejamento do dia.` })], "Tirar", async () => {
      await rpc("tirar_combinado", { p_id: c.id }); toast("Combinado tirado."); return true;
    }, "btn danger");
  }

  // ---------- partes da página ----------
  const atrasaMuito = (s) => !!s && s.pedidos >= 10 && s.at_entregador / s.pedidos > 0.2;

  // 0.11.2 (pedido do usuário): o cadastro só interessa enquanto o entregador não tem nome ou primeira entrega, ou espera a análise
  const entregou = ({ x, seus }) => !!x?.tableau || seus.length > 0;
  const naAnalise = ({ x, cad }) => x?.cadastro?.status === "aguardando_analise" || cad.some((c) => c.status === "aguardando_analise");
  const mostraCadastro = (p) => !p.f.nome || !entregou(p) || naAnalise(p);
  // o próximo passo do cadastro: [texto, função] ou nulo; com nome, nada de enviar para aprovação
  function acaoCadastro(p) {
    const { f, x, cad } = p, id = f.id_app;
    if (!x || !S.me?.papel || !mostraCadastro(p) || cad.some((c) => c.status === "aprovado")) return null;
    const naFila = () => App.irFilaCadastros?.("", false, id);
    if (naAnalise(p)) return ["Ver o cadastro na fila", naFila];
    if (cad.some((c) => c.status === "aguardando_contato")) return ["Reenviou os dados", naFila];
    return f.nome || entregou(p) ? null : ["Enviar para aprovação", () => (location.hash = "#preencher/cadastro?id=" + encodeURIComponent(id))];
  }
  function acompanhar(id) {
    const b = App.avisos?.botaoOlho?.(id);
    if (!b) return null;
    b.replaceChildren(App.ic("olho"), b.getAttribute("aria-pressed") === "true" ? "Acompanhando" : "Acompanhar");
    return b;
  }

  function topo(p) {
    const { f, x, seus, ativa, encerrada, semFicha } = p, t = x?.tableau, c = x?.cadastro;
    const roda = !x ? null : !t?.primeira ? "sem entregas nos dados do Tableau"
      : `roda há ${t.antes ? "mais de " : ""}${plural(Math.max(1, entre(t.primeira, hoje())), "dia", "dias")}${t.antes ? "" : ` (1ª entrega em ${ddmm(t.primeira)})`}`;
    const linha = [f.cidade ? nomeCidade(f.cidade) : "Sem cidade", c?.aprovado_em ? `aprovado em ${dia(c.aprovado_em)} (${haDias(diaChave(new Date(c.aprovado_em)))})` : null, roda].filter(Boolean).join(" · ");
    const trat = seus.find((b) => b.tarefa?.status === "pendente" && b.tarefa.tipo !== "completar_dados"), prox = x?.proximos?.[0];
    const pil = (cls, txt) => el("span", { class: "pill " + cls, text: txt });
    const pils = el("div", { class: "fic-pils" }, ...[
      encerrada ? pil("encerramento", "Parceria encerrada") : null,
      ativa ? pil("bad", ativa.preventiva ? `Restrição preventiva: ${BQ.aguardando(ativa)}` : `Com restrição até ${dt(ativa.fim)}`) : null,
      !ativa && !encerrada ? pil("ok", "Sem restrição agora") : null,
      ativa?.sigilo ? BQ.etiquetaSigilo(ativa) : null,
      trat ? pil("warn", `Tratativa pendente com ${trat.tarefa.responsavel_nome || "os moderadores"}`) : null,
      prox ? pil("ok", `Combinado ${diaCurto(prox.dia)}, ${prox.de}h às ${prox.ate}h`) : null].filter(Boolean));
    const podePrev = entregou(p) && !ativa && !encerrada;
    const nomes = { id: f.id_app, nome: f.nome || "", cidade: f.cidade || "" };
    // 0.11.2 (pedido do usuário): tudo num botão só; primeiro o que fazer, depois da linha onde ver mais
    const fazer = (semFicha ? [["Cadastrar este entregador", () => App.cadastrarEntregador(f.id_app)]] : [
      ativa ? ["Gerar mensagem", () => BQ.tratativaMinha(ativa) ? BQ.mensagemTratativa(ativa, ativa.tarefa) : BQ.gerarMensagem(ativa)] : null,
      acaoCadastro(p),
      ["Nova restrição", () => (location.hash = "#preencher/bloqueio?" + new URLSearchParams(nomes))],
      podePrev ? ["Restrição preventiva", () => abrirPreventiva(f)] : null,
      S.me?.papel && App.financeiro?.abrirAdicional ? ["Registrar adicional", () => App.financeiro.abrirAdicional("adicional", { id: f.id_app, cidade: f.cidade })] : null,
      ["Criar contato", () => abrirContato(f)],
      planeja() ? ["Combinar horário", () => abrirCombinar(f)] : null,
      BQ.acaoDedicar(f),
      planeja() ? ["Alterar dados", () => BQ.abrirEdicao(f, seus.filter((b) => !b.dados_pendentes).length)] : null]).filter(Boolean);
    const ver = [
      c && S.me?.papel && !acaoCadastro(p) ? ["Ver o cadastro na ativação", () => App.abrirCadastro?.(c.id)] : null,
      t ? ["Ver os pedidos atrasados", () => App.pedidos?.doEntregador({ id: f.id_app, nome: f.nome })] : null,
      t ? ["Ver no Monitoramento", noMonitoramento] : null,
      seus.length ? ["Ver no Histórico de restrições", () => BQ.verNoHistorico(f.id_app)] : null].filter(Boolean);
    return el("section", { class: "panel fic-topo", "aria-label": "Entregador" },
      el("div", { class: "fic-nome" },
        el("div", {}, el("h3", {}, f.nome || "(sem nome no cadastro)", " ", App.u.copiavel(f.id_app, "ID " + f.id_app, "mono meta", "ID " + f.id_app)), el("p", { class: "meta", text: linha })),
        el("div", { class: "fic-acoes" }, semFicha ? null : acompanhar(f.id_app), App.menuAcoes(f.nome || f.id_app, [...fazer, ver.length ? "-" : null, ...ver]))),
      pils, BQ.faixaDedicado(f));
  }
  function noMonitoramento() {
    const t = F.extra?.tableau; if (!t) return;
    App.monitoramento?.abrirEntregadores(t.cidade, "pesa");
    if (App.monitoramento?.E) App.monitoramento.E.filtros.busca = F.q;
  }

  // Precisa de atenção: os problemas numerados, cada um com o botão para resolver; some quando não há nada
  function atencao(p) {
    const { f, x, seus, ativa, encerrada, semFicha } = p, s = x?.semana, t = x?.tableau, itens = [];
    const add = (titulo, sub, ...bts) => itens.push([titulo, sub, bts.filter(Boolean)]);
    if (atrasaMuito(s) && !encerrada) {
      const pct = Math.round((s.at_entregador * 100) / s.pedidos);
      const etapas = [s.chegada ? `${s.chegada} por chegar tarde na loja` : null, s.tela ? `${s.tela} por demorar com o pedido em tela` : null].filter(Boolean).join(" e ");
      const pedidos = btn("Ver os pedidos", () => App.pedidos?.doEntregador({ id: f.id_app, nome: f.nome }));
      const texto = `${s.at_entregador} de ${s.pedidos} entregas nos últimos 7 dias com dados${etapas ? ": " + etapas : ""}.`;
      if (ativa || semFicha) add(`${pct}% das entregas atrasadas por culpa dele`, texto, pedidos);
      else add(`Sugerido para restrição preventiva: ${pct}% das entregas atrasadas por culpa dele`, texto, btn("Restrição preventiva", () => abrirPreventiva(f), "btn small primary"), pedidos);
    }
    for (const b of seus.filter((y) => y.tarefa?.status === "pendente" && y.tarefa.tipo !== "completar_dados")) {
      const minha = BQ.tratativaMinha(b);
      add(`Tratativa pendente com ${b.tarefa.responsavel_nome || "os moderadores"}`, [b.infracao, BQ.fimRestricao(b)].filter(Boolean).join(" · "),
        minha ? btn("Resolver", () => BQ.resolverTratativa({ ...b.tarefa, bloqueio: b }), "btn small primary") : null,
        btn("Gerar mensagem", () => minha ? BQ.mensagemTratativa(b, b.tarefa) : BQ.gerarMensagem(b)));
    }
    const nc = x?.nao_cumpridos || [];
    if (nc.length) add(nc.length === 1 ? `Não cumpriu o combinado de ${diaCurto(nc[0].dia)}` : `Não cumpriu ${nc.length} combinados nos últimos 7 dias`,
      nc.slice(0, 3).map((c) => `${diaCurto(c.dia)}, ${c.de}h às ${c.ate}h: ${c.situacao === "fora" ? "rodou fora do horário" : "não rodou"}`).join(" · "),
      planeja() ? btn("Combinar de novo", () => abrirCombinar(f)) : null, contatoOuAviso(p, `Não cumpriu o combinado de ${diaCurto(nc[0].dia)}.`));
    if (t && !encerrada && !ativa && entre(t.ultima, t.ate) >= 14) {
      const n = entre(t.ultima, t.ate);
      add(`Parou de entregar há ${n} dias`, `Última entrega em ${ddmm(t.ultima)}, em ${nomeCidade(t.cidade)}.`, contatoOuAviso(p, `Parou de entregar há ${n} dias: chamar de volta.`, true));
    }
    const nomes = f.nomes_usados || [];
    if (nomes.length > 1) add(`Este ID aparece com ${nomes.length} nomes nas restrições`, nomes.join(", ") + (seus.some(BQ.podeCorrigir) ? "" : ". Se forem pessoas diferentes, o monitoramento corrige o ID de cada registro."),
      seus.some(BQ.podeCorrigir) ? btn("Corrigir os registros", () => BQ.abrirNomesDiferentes(f, seus)) : null);
    if (!itens.length) return null;
    return el("section", { class: "fic-atencao", "aria-labelledby": "fic-at-t" }, el("h4", { id: "fic-at-t", text: "Precisa de atenção" }),
      el("ol", { class: "hoje-passos" }, itens.map(([titulo, sub, bts], i) => el("li", {}, el("span", { class: "hq-n", text: String(i + 1) }),
        el("div", {}, el("b", { text: titulo }), sub ? el("small", { text: sub }) : null), el("div", { class: "fic-at-bts" }, bts)))));
  }
  const contatoOuAviso = ({ f, x, semFicha }, motivo, forte) => semFicha ? null : x?.contato ? el("span", { class: "tag", text: `contato já criado por ${String(x.contato.por || "alguém").split(" ")[0]}` })
    : btn("Criar contato", () => abrirContato(f, motivo), forte ? "btn small primary" : "btn small");

  // colunas verticais: [{ rot, v, ruim, dica }]; o resumo vai no aria-label
  function colunas(itens, resumo, cadaRot) {
    const max = Math.max(1, ...itens.map((i) => i.v));
    return el("div", { class: "fic-graf", role: "img", "aria-label": resumo }, itens.map((i, k) => el("div", { class: "fic-col" + (i.ruim ? " ruim" : ""), title: i.dica },
      el("span", { class: "fic-barra", style: `height:${i.v ? Math.max(4, Math.round((i.v * 112) / max)) : i.ruim ? 3 : 0}px` }),
      el("span", { class: "fic-rot", text: k % cadaRot === 0 ? i.rot : "" }))));
  }
  function entregas({ x }) {
    const caixa = (...c) => el("section", { class: "panel fic-ent", "aria-label": "Entregas" }, ...c);
    if (!x) return caixa(el("h4", { text: "Entregas" }), F.erroExtra ? el("p", { class: "err", text: F.erroExtra }) : App.u.esqueleto(3));
    if (!x.tableau) return caixa(el("div", { class: "fic-cab" }, el("h4", { text: "Entregas" }), el("span", { class: "meta", text: "Ainda sem entregas nos dados" })));
    const seg = el("div", { class: "seg", role: "group", "aria-label": "Período" }, [7, 30].map((n) => el("button", { type: "button", "aria-pressed": String(F.dias === n),
      onclick: () => { F.dias = n; carregarEntregas(); App.render(); } }, `${n} dias`)));
    const g = F.ent[F.dias], d = g?.r;
    const cab = el("div", { class: "fic-cab" }, el("h4", {}, "Entregas ", el("span", { class: "tag-tableau", title: "Feito com os dados do Tableau" }, el("i", { "aria-hidden": "true" }), "Tableau")), seg);
    if (g?.erro) return caixa(cab, el("p", { class: "err", text: g.erro }));
    if (!g || (g.indo && !d)) return caixa(cab, App.u.esqueleto(3));
    if (!d || d.vazio || !d.pedidos) return caixa(cab, el("p", { class: "meta", text: `Sem entregas nos últimos ${F.dias} dias dos dados. Última entrega em ${ddmm(x.tableau.ultima)}.` }));
    const lim = d.limite || 30, pct = (v) => (v == null ? "—" : `${n1(v)}%`), min = (v) => (v == null ? "—" : `${n1(v, 0)} min`);
    const s = sla(d.pedidos, d.atraso), sc = sla(d.cidade_periodo?.pedidos, d.cidade_periodo?.atraso), sa = sla(d.antes?.pedidos, d.antes?.atraso);
    const num = (rot, v, sub, alto) => el("div", { class: "tl-n" + (alto ? " alto" : "") }, el("span", { class: "tl-r", text: rot }), el("b", { text: v }), el("span", { class: "tl-c", text: sub }));
    const nums = el("div", { class: "tl-nums" },
      num("SLA dele", pct(s), `cidade: ${pct(sc)}${sa != null ? ` · ${F.dias} dias antes: ${pct(sa)}` : ""}`, sc != null && s < sc),
      num("Entregas", String(d.pedidos), `em ${plural(d.dias, "dia", "dias")} · cerca de ${d.dias ? Math.round(d.pedidos / d.dias) : 0} por dia`),
      num("Tempo médio", min(d.total), `cidade: ${min(d.cidade_periodo?.total)}`, Number(d.total) > lim),
      num("Impacto no SLA da cidade", Number(d.impacto) > 0 ? `−${n1(d.impacto, 2)} pt` : "0 pt", d.posicao ? `${d.posicao}º que mais tira · ${plural(d.at_entregador, "atraso", "atrasos")} por culpa dele` : "nenhum atraso por culpa dele", d.posicao && d.posicao <= 5));
    // por dia: todos os dias do período; vermelho = 2 ou mais atrasos e 20% ou mais das entregas do dia
    const porDia = new Map((d.por_dia || []).map((z) => [z.dia, z])), dias = [];
    for (let k = d.de; k <= d.ate; k = somaDias(k, 1)) dias.push(porDia.get(k) || { dia: k, pedidos: 0, atraso: 0 });
    const ruim = (z) => z.atraso >= 2 && z.atraso / z.pedidos >= 0.2, ruins = dias.filter(ruim).sort((a, b) => b.atraso - a.atraso);
    const gDias = el("div", { class: "fic-bloco" }, el("h5", { text: "Entregas por dia" }),
      colunas(dias.map((z) => ({ rot: F.dias === 7 ? diaCurto(z.dia) : ddmm(z.dia), v: z.pedidos, ruim: ruim(z), dica: `${diaCurto(z.dia)}: ${plural(z.pedidos, "entrega", "entregas")}${z.atraso ? `, ${z.atraso} acima de ${lim} min` : ""}` })),
        `Entregas por dia de ${ddmm(d.de)} a ${ddmm(d.ate)}: ${d.pedidos} no total`, F.dias === 7 ? 1 : 5),
      el("p", { class: "meta", text: ruins.length ? `Dias de mais atrasos: ${ruins.slice(0, 3).map((z) => `${diaCurto(z.dia)} (${z.atraso} de ${z.pedidos})`).join(", ")}.` : "Nenhum dia com muitos atrasos." }));
    // horas: vermelho = a cidade demora para achar entregador nessa hora e ele rodou nela em menos de 1 a cada 10 dias
    const precisa = new Set((d.precisa || []).map((z) => z.hora)), hs = new Map((d.horas || []).map((h) => [h.hora, h]));
    const lista = [...new Set([...hs.keys(), ...precisa])].sort((a, b) => a - b), horas = [];
    if (lista.length) for (let h = lista[0]; h <= lista[lista.length - 1]; h++) horas.push(hs.get(h) || { hora: h, pedidos: 0, dias: 0 });
    const ausente = (h) => precisa.has(h.hora) && h.dias < Math.max(1, d.dias * 0.1), faltas = horas.filter(ausente).map((h) => h.hora);
    const gHoras = el("div", { class: "fic-bloco" }, el("h5", { text: "Horas em que roda" }),
      colunas(horas.map((h) => ({ rot: `${h.hora}h`, v: h.pedidos, ruim: ausente(h), dica: `${h.hora}h: ${plural(h.pedidos, "entrega", "entregas")} em ${plural(h.dias, "dia", "dias")}${ausente(h) ? ". A cidade precisa e ele quase nunca está" : ""}` })),
        `Entregas por hora do dia${faltas.length ? `; a cidade precisa e ele quase nunca está: ${faixas(faltas)}` : ""}`, 1),
      el("p", { class: "meta" }, faltas.length ? el("span", { class: "tl-pior", text: `A cidade precisa e ele quase nunca está: ${faixas(faltas)}.` })
        : precisa.size ? "Ele roda nas horas em que a cidade demora para achar entregador." : "A cidade não tem hora com falta de entregador nas últimas 2 semanas."));
    const lojas = (d.lojas || []).length ? el("div", { class: "fic-bloco" }, el("h5", { text: "Lojas onde mais entrega" }),
      el("dl", { class: "tl-comp" }, d.lojas.flatMap((l) => [el("dt", { text: l.loja }), el("dd", { text: `${plural(l.pedidos, "entrega", "entregas")} · ${min(l.total)}` })]))) : null;
    return caixa(cab, el("p", { class: "meta fic-per", text: `${nomeCidade(d.cidade)}, de ${ddmm(d.de)} a ${ddmm(d.ate)}. SLA = entregas em até ${lim} min.` }),
      nums, el("div", { class: "fic-duas" }, gDias, gHoras), lojas, el("div", { class: "actions" }, btn("Ver no Monitoramento", noMonitoramento)));
  }

  function restricoes({ seus }) {
    const normais = seus.filter((b) => !b.leve).length, leves = seus.length - normais;
    const titulo = !seus.length ? "Restrições" : [normais ? plural(normais, "restrição", "restrições") : null, leves ? plural(leves, "infração leve", "infrações leves") : null].filter(Boolean).join(" e ");
    if (!seus.length) return el("section", { class: "panel fic-rest", "aria-label": "Restrições" }, el("div", { class: "fic-cab" }, el("h4", { text: titulo }), el("span", { class: "meta", text: "Nenhuma restrição" })));
    return el("section", { class: "panel fic-rest", "aria-label": "Restrições" }, el("h4", { text: titulo }),
      el("ul", { class: "fic-lista" }, seus.slice(0, F.limRest).map((b) => {
        const aberto = BQ.B.abertos.has(b.id);
        return el("li", { "data-id": b.id },
          el("div", { class: "fic-lin" },
            el("div", {}, el("b", { text: b.infracao }), b.leve ? el("span", { class: "tag", text: "leve" }) : el("span", { class: "meta", text: ` ${BQ.ord(b.ocorrencia)} vez` }),
              el("div", { class: "meta", text: `${dt(b.inicio)} · ${BQ.punicaoTxt(b)} · por ${b.registrado_por === S.me.id ? "você" : b.registrado_por_nome || "—"}` })),
            el("div", { class: "fic-lin-d" }, BQ.pillSit(b.situacao), BQ.alertaRevisar(b, true),
              el("button", { class: "btn small", type: "button", "aria-expanded": String(aberto), "aria-label": `${aberto ? "Fechar os detalhes" : "Detalhes"}: ${b.infracao}, ${dt(b.inicio)}`, onclick: () => BQ.alternarHist(b.id) }, aberto ? "Fechar" : "Detalhes"))),
          aberto ? el("div", { class: "fic-det" }, BQ.detalheHist(b), el("div", { class: "actions" },
            BQ.podeCorrigir(b) ? btn("Corrigir", () => BQ.abrirCorrecao(b)) : null, BQ.botaoAnexos(b))) : null);
      })),
      seus.length > F.limRest ? btn(`Ver mais (${seus.length - F.limRest})`, () => { F.limRest += 20; App.render(); }, "btn link") : null);
  }

  function planejamento({ f, x }) {
    if (!x) return null;
    const m = x.mes || {}, prox = x.proximos || [];
    const mes = m.combinados ? `Cumpriu ${m.cumpridos} de ${plural(m.combinados, "combinado", "combinados")} neste mês${m.aguardando ? ` · ${plural(m.aguardando, "espera", "esperam")} os dados` : ""}` : m.aguardando ? `${plural(m.aguardando, "combinado do mês espera", "combinados do mês esperam")} os dados` : "Nenhum combinado que já passou neste mês";
    if (!prox.length && !m.combinados && !m.aguardando) return el("section", { class: "panel fic-plan", "aria-label": "Planejamento" }, el("div", { class: "fic-cab" }, el("h4", { text: "Planejamento" }), el("span", { class: "meta", text: "Nenhum combinado de dia" })));
    return el("section", { class: "panel fic-plan", "aria-label": "Planejamento" }, el("div", { class: "fic-cab" }, el("h4", { text: "Planejamento" }), el("span", { class: "meta", text: mes })),
      prox.length ? el("ul", { class: "fic-lista" }, prox.map((c) => el("li", {}, el("div", { class: "fic-lin" },
        el("div", {}, el("b", { text: `${diaCurto(c.dia)}, ${c.de}h às ${c.ate}h` }),
          el("div", { class: "meta", text: [nomeCidade(c.cidade), c.valor != null ? `${brl(c.valor)} ${(FORMAS.find((z) => z[0] === c.forma) || ["", ""])[1]}` : null, c.por_nome ? "por " + c.por_nome : null].filter(Boolean).join(" · ") })),
        planeja() ? el("div", { class: "fic-lin-d" }, btn("Ajustar", () => abrirCombinar(f, c)), btn("Tirar", () => tirarCombinado(c), "btn small link")) : null))))
        : el("p", { class: "meta", text: "Nenhum combinado nos próximos dias." }));
  }

  function cadastroFinanceiro(p) {
    const { f, x, cad } = p;
    if (!x) return null;
    const c = x.cadastro, fi = x.financeiro, cd = [], din = [], comCad = mostraCadastro(p), passo = comCad ? acaoCadastro(p) : null;
    const add = (k, v, l = cd) => v && l.push(el("dt", { text: k }), el("dd", {}, v));
    const ult = cad[0];
    if (comCad && c) {
      add("Situação", c.situacao + (ult?.motivo && c.status !== "aprovado" ? `: ${ult.motivo}` : ""));
      if (c.aprovado_em) add("Aprovado", `${dia(c.aprovado_em)}${c.aprovado_por_nome ? " por " + c.aprovado_por_nome : ""}`);
      add("Enviado", `${dia(c.enviado_em)}${c.enviado_por_nome ? " por " + c.enviado_por_nome : ""}`);
      add("Reprovado", c.reprovacoes ? plural(c.reprovacoes, "vez", "vezes") : "nenhuma vez");
    } else if (comCad) add("Ativação", "Sem cadastro na ativação");
    if (comCad && f.atualizado_em) add("Dados alterados", `${dia(f.atualizado_em)} por ${f.atualizado_por_nome}`);
    if (fi) add("Adicionais e ajustes do mês", fi.n ? `${brl(fi.total)} em ${plural(fi.n, "lançamento", "lançamentos")}` : "nenhum", din);
    if (fi?.pendentes) add("Falta lançar", el("span", { class: "tl-pior", text: `${brl(fi.total_pendente)} em ${plural(fi.pendentes, "lançamento", "lançamentos")}` }), din);
    if (!cd.length && !din.length) return null;
    const titulo = !comCad ? "Financeiro" : fi ? "Cadastro e financeiro" : "Cadastro";
    return el("section", { class: "panel fic-cad", "aria-label": titulo }, el("h4", { text: titulo }),
      cd.length ? el("dl", { class: "fic-dl" }, cd) : null, passo ? el("div", { class: "actions" }, btn(...passo)) : null,
      din.length ? el("dl", { class: "fic-dl" }, din) : null);
  }

  function comentarios({ f, semFicha }) {
    if (semFicha) return null;
    const id = f.id_app, l = f.comentarios || [];
    const txt = el("textarea", { maxlength: "1500", rows: "2", placeholder: "Novo comentário sobre este entregador", "aria-label": "Novo comentário sobre " + (f.nome || id), oninput: (e) => (F.rascunho[id] = e.target.value) });
    txt.value = F.rascunho[id] || "";
    const sel = el("select", { "data-lembrar": id, onchange: (e) => { F.lembrar[id] = e.target.value; } }, LEMBRAR.map(([v, t]) => el("option", { value: v, text: t })));
    sel.value = F.lembrar[id] || "";
    return el("section", { class: "panel fic-com", "aria-label": "Comentários" }, el("h4", { text: l.length ? `Comentários (${l.length})` : "Comentários" }),
      el("div", { class: "fic-novo-com" }, txt, el("label", { class: "lembrar-sel" }, "Lembrar de retornar", sel),
        el("div", { class: "actions" }, btn("Adicionar comentário", (e) => comentar(id, e.currentTarget)))),
      l.length ? BQ.listaComentarios(l, apagarComentario) : el("p", { class: "meta", text: "Nenhum comentário ainda." }));
  }

  const FILTROS = [["tudo", "Tudo"], ["bloqueios", "Restrições"], ["ativacao", "Cadastro"], ["planejamento", "Planejamento"]];
  const MOD = { bloqueios: "Restrições", ativacao: "Cadastro", planejamento: "Planejamento" };
  function linhaDoTempo({ f, x }) {
    const tudo = [...(f.linha_do_tempo || []), ...(x?.linha || [])].sort((a, b) => new Date(b.em) - new Date(a.em));
    if (!tudo.length) return el("section", { class: "panel fic-tempo", "aria-label": "Linha do tempo" }, el("div", { class: "fic-cab" }, el("h4", { text: "Linha do tempo" }), el("span", { class: "meta", text: "Nada registrado ainda" })));
    const l = F.linha === "tudo" ? tudo : tudo.filter((z) => z.modulo === F.linha);
    return el("section", { class: "panel fic-tempo", "aria-label": "Linha do tempo" }, el("h4", { text: "Linha do tempo" }),
      el("div", { class: "hoje-fils", role: "group", "aria-label": "Filtrar a linha do tempo" }, FILTROS.map(([k, t]) =>
        el("button", { type: "button", class: "hoje-fil", "aria-pressed": String(F.linha === k), onclick: () => { F.linha = k; F.limLinha = 8; App.render(); } }, t))),
      l.length ? el("ol", { class: "timeline" }, l.slice(0, F.limLinha).map((z) => el("li", {}, el("b", { text: dt(z.em) }), F.linha === "tudo" ? ` · ${MOD[z.modulo] || ""}` : "",
        el("div", { text: App.u.restricao(BQ.EVB[z.texto] || z.texto) }),
        z.por_nome || z.detalhe ? el("div", { class: "meta", text: [z.por_nome, z.detalhe ? App.u.restricao(z.detalhe) : null].filter(Boolean).join(" · ") }) : null)))
        : el("p", { class: "meta", text: "Nada deste tipo." }),
      l.length > F.limLinha ? btn(`Ver mais (${l.length - F.limLinha})`, () => { F.limLinha += 20; App.render(); }, "btn link") : null);
  }

  function quemCuida({ f, x }) {
    if (!x) return null;
    const r = x.responsavel, n = x.acompanham || 0;
    return el("section", { class: "panel fic-quem", "aria-label": "Quem cuida" }, el("h4", { text: f.cidade ? `Responsável por ${nomeCidade(f.cidade)}` : "Responsável pela cidade" }),
      r ? el("p", {}, el("b", { text: r.sou_eu ? "Você" : r.nome_completo || r.nome }), r.telefone && !r.sou_eu ? ` · ${r.telefone}` : "")
        : el("p", { class: "meta", text: f.cidade ? "A cidade ainda não tem responsável." : "Entregador sem cidade." }),
      el("p", { class: "meta", text: n ? `${plural(n, "pessoa acompanha", "pessoas acompanham")} este entregador` : "Ninguém acompanha este entregador" }));
  }

  // ---------- desenho ----------
  function render() {
    const box = $("#ficha-corpo"), d = F.dados, por = (...n) => box.replaceChildren(...n.filter(Boolean));
    // com o menu Ações aberto, os dados que chegam esperam ele fechar (redesenhar fecharia o menu na mão da pessoa)
    const menu = F.desenhado === F.q ? box.querySelector('.acoes-btn[aria-expanded="true"] + .acoes-pop[popover]') : null;
    if (menu) { if (!menu.espera) { menu.espera = true; menu.addEventListener("toggle", (e) => { if (e.newState === "closed" && App.atual?.mod === "ficha") App.render(); }); } return; }
    F.desenhado = F.q;
    if (!F.q) return por(vazio("Busque um entregador", "Digite o ID ou parte do nome na busca do topo (Ctrl+K). Em qualquer tela, clicar no nome de um entregador abre a ficha dele."),
      el("div", { class: "actions fic-vazio" }, btn("Buscar entregador", () => App.abrirPaleta?.(), "btn primary"), btn("Cadastrar entregador", () => App.cadastrarEntregador(), "btn")));
    if (F.erro) return por(el("p", { class: "err", role: "alert", text: F.erro }), el("div", { class: "actions" }, btn("Buscar entregador", () => App.abrirPaleta?.(), "btn")));
    if (!d) return por(App.u.esqueleto(5));
    let f = oMeu(), semFicha = false;
    const x = F.extra;
    if (!f && d.entregadores?.length > 1) return por(el("p", { class: "meta", text: `${d.entregadores.length} entregadores com “${F.q}”. Escolha um:` }),
      el("ul", { class: "fic-lista fic-res" }, d.entregadores.map((e) => el("li", {}, el("div", { class: "fic-lin" },
        el("div", {}, el("button", { class: "link-ficha", type: "button", onclick: () => App.abrirFicha(e.id_app) }, el("b", { text: e.nome || "(sem nome)" })),
          el("div", { class: "meta", text: [`ID ${e.id_app}`, nomeCidade(e.cidade) || "sem cidade", e.bloqueios ? plural(e.bloqueios, "restrição", "restrições") : null].filter(Boolean).join(" · ") })),
        btn("Ver a ficha", () => App.abrirFicha(e.id_app)))))));
    if (!f && x && (x.tableau || x.cadastro)) {   // só nas entregas do Tableau, ou só o cadastro na ativação
      semFicha = true; f = { id_app: x.id_app, nome: x.nome, cidade: x.cidade, comentarios: [], linha_do_tempo: [] };
    }
    if (!f) return por(x || F.erroExtra || !/^[A-Za-z0-9_-]+$/.test(F.q) ? vazio("Nenhum entregador encontrado", "Confira o ID ou tente outra parte do nome.") : App.u.esqueleto(5),
      el("div", { class: "actions fic-vazio" }, btn("Cadastrar este entregador", () => App.cadastrarEntregador(/^[A-Za-z0-9]{4,40}$/.test(F.q) ? F.q : ""), "btn primary"), btn("Buscar outro", () => App.abrirPaleta?.(), "btn")));
    if (!f.nome && x?.nome) f = { ...f, nome: x.nome };
    if (!f.cidade && x?.cidade) f = { ...f, cidade: x.cidade };
    const seus = (d.bloqueios || []).filter((b) => iguais(b.id_app, f.id_app));
    const p = { f, x, semFicha, seus, cad: (d.cadastros || []).filter((c) => iguais(c.id_app, f.id_app)),
      ativa: seus.find((b) => b.situacao === "bloqueado" && !b.leve) || seus.find((b) => b.situacao === "bloqueado"), encerrada: seus.some((b) => b.situacao === "encerramento") };
    por(topo(p), F.erroExtra ? el("p", { class: "err", role: "alert", text: F.erroExtra }) : null, atencao(p),
      el("div", { class: "fic-grade" },
        el("div", { class: "fic-main" }, ...[entregas(p), restricoes(p), planejamento(p), cadastroFinanceiro(p)].filter(Boolean)),
        el("div", { class: "fic-lado" }, ...[comentarios(p), linhaDoTempo(p), quemCuida(p)].filter(Boolean))));
  }

  App.ficha = { F, escolher, endereco, reler, combinar: (f) => abrirCombinar(f) };
  App.modulo({
    id: "ficha", nome: "Ficha do entregador",
    acesso: () => !!papel(),
    abas: [{ id: "entregador", nome: "Ficha do entregador", secao: "v-ficha" }],
    padrao: () => "entregador",
    carregar, render,
  });
})();
