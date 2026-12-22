// 0.1.0 "Cole o ID e pronto": tela Atendimento (COM-6, COM-9, COM-10, COM-11, COM-12).
// É o Início de quem não é monitorador nem moderador das restrições (o suporte); quem é chega pelo menu.
// Os formulários de restrição, cadastro e adicional são os mesmos das telas deles: abrem aqui dentro (o bloco
// é emprestado) com o ID já preenchido e voltam para a tela de origem quando a pessoa fecha ou sai daqui.
(() => {
  const { S, u } = App;
  const { $, el, rpc, toast, msgErro, dt, plural } = u;
  const A = { id: "", quem: null, seq: 0, em: 0, rest: { aberto: false, cidade: "", q: "", lim: 5, tipo: "" }, form: null, motivos: null };
  const staffBloq = () => ["moderador", "monitorador"].includes(S.me?.papel_bloqueios);
  App.inicioAtendimento = () => !!S.me && !staffBloq();
  const ID = (v) => String(v || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 40);
  const quando = (iso) => !iso ? "" : Date.now() - new Date(iso) < 86400000 ? `há ${u.duracao(iso).txt}` : dt(iso);
  const btn = (txt, fn, cls = "btn small") => el("button", { class: cls, type: "button", onclick: fn }, txt);

  // ---------- formulários emprestados das outras telas ----------
  const FORMS = {
    restricao: { titulo: "Nova restrição", bloco: () => $("#v-bq-novo .two"), mod: "bloqueios", aba: "novo", campo: "#bq-id" },
    cadastro: { titulo: "Enviar cadastro", bloco: () => $("#form"), mod: "ativacao", aba: "pendentes", campo: "#f-idapp", cidade: "#f-cidade" },
    adicional: { titulo: "Registrar adicional", bloco: () => $("#v-fi-adicional .two"), mod: "financeiro", aba: "adicional", campo: "#fi-id", modo: "adicional" },
    calculadora: { titulo: "Bairro cobrado errado", bloco: () => $("#v-fi-adicional .two"), mod: "financeiro", aba: "adicional", campo: "#fi-id", modo: "ajuste" },
  };
  function devolver() {
    const f = A.form; A.form = null;
    if (f?.bloco && f.casa) f.casa.insertBefore(f.bloco, f.depois);
    const box = $("#atd-form"); if (box) { box.hidden = true; box.replaceChildren(); }
  }
  App.atendimento = { hospedado: (k) => A.form?.k === k, fechar: devolver };
  async function abrir(k) {
    devolver();
    const box = $("#atd-form"), id = A.id;
    const cab = el("div", { class: "atd-form-cab" }, el("h3", { text: k === "resolucao" ? "Resolução com parceiro" : k === "preventiva" ? "Restrição preventiva" : FORMS[k].titulo }),
      btn("Fechar", () => { devolver(); $("#atd-id").focus(); }, "btn small link"));
    box.hidden = false;
    if (k === "resolucao") { A.form = { k }; box.replaceChildren(cab, formResolucao()); u.rolar(box, { block: "start" }); return; }
    if (k === "preventiva") { A.form = { k }; box.replaceChildren(cab, formPreventiva()); u.rolar(box, { block: "start" }); $("#atd-prev-obs")?.focus({ preventScroll: true }); return; }
    const F = FORMS[k], mod = App.modulos[F.mod];
    if (!mod || (mod.acesso && !mod.acesso())) { box.hidden = true; return toast("Você não tem acesso a esse registro."); }
    box.replaceChildren(cab, u.carregandoEl());
    try { await mod.carregar?.(F.aba); } catch (e) { toast(msgErro(e)); }
    const bloco = F.bloco(); if (!bloco) return;
    A.form = { k, bloco, casa: bloco.parentNode, depois: bloco.nextSibling };
    box.replaceChildren(cab, bloco);
    mod.render?.(F.aba);
    if (F.modo) document.querySelector(`[data-fi-modo="${F.modo}"]`)?.click();
    const c = $(F.campo);
    if (c && id) { c.value = id; c.dispatchEvent(new Event("input", { bubbles: true })); }
    const cid = A.quem?.cidade;
    if (F.cidade && cid) { const s = $(F.cidade); if ([...s.options].some((o) => o.value === cid)) s.value = cid; }
    u.rolar(box, { block: "start" });
    (id ? bloco.querySelector("select:not([disabled]), textarea") || c : c)?.focus({ preventScroll: true });
  }
  addEventListener("hashchange", () => { if (A.form && App.atual?.mod !== "atendimento") devolver(); });

  // ---------- Resolução com parceiro (COM-10) ----------
  function formResolucao() {
    const cidades = u.CIDADES.slice().sort();
    const cidade = el("select", { id: "atd-res-cidade", required: true },
      el("option", { value: "", text: "Escolha a cidade" }), ...cidades.map((c) => el("option", { value: c, text: c })));
    if (A.quem?.cidade && cidades.includes(A.quem.cidade)) cidade.value = A.quem.cidade;
    const lista = el("datalist", { id: "atd-res-lojas" });
    const est = el("input", { id: "atd-res-est", list: "atd-res-lojas", autocomplete: "off", maxlength: 120, placeholder: "Comece a digitar: aparecem as lojas da cidade" });
    const motivo = el("select", { id: "atd-res-motivo" }, el("option", { value: "", text: "Escolha o motivo" }));
    const pedido = el("input", { id: "atd-res-pedido", autocomplete: "off", maxlength: 60 });
    const det = el("textarea", { id: "atd-res-det", rows: 3, maxlength: 600, placeholder: "O que aconteceu e o que já foi tentado" });
    const erro = el("p", { class: "err", hidden: true, role: "alert" });
    let t = null;
    const lojas = () => { clearTimeout(t); t = setTimeout(async () => {
      if (!cidade.value) return lista.replaceChildren();
      try { const l = await rpc("lojas_da_cidade", { p_cidade: cidade.value, p_busca: est.value.trim() || null });
        lista.replaceChildren(...(l || []).map((x) => el("option", { value: x }))); } catch (_) {}
    }, 250); };
    cidade.addEventListener("change", lojas); est.addEventListener("input", lojas); lojas();
    (A.motivos ? Promise.resolve(A.motivos) : rpc("motivos_resolucao_parceiro").then((m) => (A.motivos = m)))
      .then((m) => motivo.append(...(m || []).map((x) => el("option", { value: x, text: x })))).catch(() => {});
    const enviar = el("button", { class: "btn primary", type: "submit" }, "Enviar para o responsável");
    const f = el("form", { class: "cad", novalidate: true, onsubmit: async (ev) => {
      ev.preventDefault();
      const falta = !est.value.trim() ? "Diga qual é o estabelecimento." : !cidade.value ? "Escolha a cidade." : !motivo.value ? "Escolha o motivo."
        : motivo.value === "Outro" && !det.value.trim() ? "Conte o que aconteceu (motivo “Outro”)." : "";
      if (falta) { erro.textContent = falta; erro.hidden = false; return; }
      enviar.disabled = true;
      try {
        await rpc("registrar_resolucao_parceiro", { p_estabelecimento: est.value.trim(), p_cidade: cidade.value, p_motivo: motivo.value,
          p_pedido: pedido.value.trim() || null, p_id_app: A.id || null, p_detalhe: det.value.trim() || null });
        toast("Enviado para o responsável pela cidade. A resposta aparece em “O que aconteceu”.");
        A.em = 0; devolver(); App.carregar();
      } catch (e) { erro.textContent = msgErro(e); erro.hidden = false; } finally { enviar.disabled = false; }
    } },
      el("p", { class: "sub", style: "margin:0", text: "Um problema com um estabelecimento que não deu para resolver no atendimento. Vai para o responsável pela cidade (sem responsável, para os moderadores), com previsão de 24 h." }),
      el("div", { class: "grid2" },
        el("label", { for: "atd-res-cidade" }, el("span", {}, "Cidade ", el("span", { class: "req", text: "*" })), cidade),
        el("label", { for: "atd-res-est" }, el("span", {}, "Estabelecimento ", el("span", { class: "req", text: "*" })), est, lista)),
      el("div", { class: "grid2" },
        el("label", { for: "atd-res-motivo" }, el("span", {}, "Motivo ", el("span", { class: "req", text: "*" })), motivo),
        el("label", { for: "atd-res-pedido" }, el("span", {}, "Código do pedido ", el("span", { class: "meta", text: "(se houver)" })), pedido)),
      el("label", { for: "atd-res-det" }, el("span", {}, "Detalhes"), det),
      A.id ? el("p", { class: "meta", text: `Entregador ligado ao caso: ID ${A.id}` }) : null,
      erro, el("div", { class: "actions" }, enviar));
    return f;
  }

  // 0.8.2 (pedido do usuário): qualquer pessoa resolve a preventiva; pede o que foi conversado (fica no histórico) e retira a restrição
  function resolverPreventiva(x) {
    const txt = el("textarea", { rows: 3, maxlength: 300, id: "atd-resolver-txt", placeholder: "Ex.: falou com a Jocimara e vai aceitar pedidos mais perto" });
    const erro = el("p", { class: "err", hidden: true, role: "alert" });
    let d;
    const ok = el("button", { class: "btn approve", type: "button", onclick: async () => {
      if (!txt.value.trim()) { erro.textContent = "Escreva o que foi conversado com o entregador."; erro.hidden = false; return; }
      ok.disabled = true;
      try {
        await rpc("liberar_bloqueio", { p_bloqueio: x.id, p_motivo: txt.value.trim() });
        d.close(); toast("Restrição preventiva resolvida: a restrição foi retirada.");
        A.em = 0; carregar().then(render);
      } catch (e) { erro.textContent = msgErro(e); erro.hidden = false; ok.disabled = false; }
    } }, "Resolver e retirar a restrição");
    d = App.u.janela(`Resolver a restrição preventiva de ${x.nome || "ID " + x.id_app}`,
      el("label", { for: "atd-resolver-txt" }, el("span", {}, "O que foi conversado ", el("span", { class: "req", text: "*" })), txt),
      erro, el("div", { class: "actions" }, ok, el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
    requestAnimationFrame(() => txt.focus());
  }

  // ---------- Restrição preventiva (0.1.7: qualquer papel nas restrições registra; a tratativa vai para o responsável) ----------
  function formPreventiva() {
    const cidades = u.CIDADES.slice().sort();
    const cidade = el("select", { id: "atd-prev-cidade", required: true },
      el("option", { value: "", text: "Escolha a cidade" }), ...cidades.map((c) => el("option", { value: c, text: c })));
    if (A.quem?.cidade && cidades.includes(A.quem.cidade)) cidade.value = A.quem.cidade;
    const obs = el("textarea", { id: "atd-prev-obs", rows: 3, maxlength: 600, placeholder: "O que aconteceu (vai junto no registro)" });
    const sem = el("p", { class: "meta" });
    const erro = el("p", { class: "err", hidden: true, role: "alert" });
    const enviar = el("button", { class: "btn primary", type: "submit" }, "Registrar restrição preventiva");
    const sigilo = App.bloqueios?.caixaSigilo ? App.bloqueios.caixaSigilo("atd-prev-sigilo") : null;   // 0.8.1
    let semResp = false;
    const contato = async () => {
      semResp = false; enviar.disabled = false;
      if (!cidade.value) return (sem.textContent = "Sem prazo: termina quando o entregador falar com o responsável pela cidade dele.");
      try {
        const r = await rpc("contato_da_cidade", { p_cidade: cidade.value });
        semResp = !r; enviar.disabled = semResp;
        sem.textContent = r ? `Sem prazo: termina quando o entregador falar com ${r.nome}, responsável por ${cidade.value}. A tratativa vai para ${r.nome}.`
          : `${cidade.value} ainda não tem responsável. A restrição preventiva precisa de alguém para o entregador procurar.`;
      } catch (_) { sem.textContent = "Sem prazo: termina quando o entregador falar com o responsável pela cidade."; }
    };
    cidade.addEventListener("change", contato); contato();
    return el("form", { class: "cad", novalidate: true, onsubmit: async (ev) => {
      ev.preventDefault();
      const falta = !A.id ? "Digite o ID do entregador." : !cidade.value ? "Escolha a cidade." : semResp ? sem.textContent : "";
      if (falta) { erro.textContent = falta; erro.hidden = false; return; }
      enviar.disabled = true;
      try {
        const r = await rpc("registrar_restricao_preventiva", { p_id_app: A.id, p_cidade: cidade.value, p_observacao: obs.value.trim() || null });
        toast(`Restrição preventiva registrada (${r.ocorrencia}ª vez). A tratativa foi para ${r.responsavel?.nome || "o responsável pela cidade"}.`);
        A.em = 0; devolver();
        const b = r.bloqueio && App.bloqueios?.aplicarSigilo ? await App.bloqueios.aplicarSigilo(r.bloqueio, !!sigilo?.querySelector("input").checked) : r.bloqueio;
        if (b && App.bloqueios?.gerarMensagem) App.bloqueios.gerarMensagem({ ...b, nome: b.nome || r.nome });
        carregar().then(render);
      } catch (e) { erro.textContent = msgErro(e); erro.hidden = false; enviar.disabled = false; }
    } },
      el("p", { class: "sub", style: "margin:0", text: "Para quem está passando do tempo nas entregas. Não tem prazo e conta como uma ocorrência de atraso. Quem libera é o responsável pela cidade, depois de conversar com o entregador." }),
      el("label", { for: "atd-prev-cidade" }, el("span", {}, "Cidade ", el("span", { class: "req", text: "*" })), cidade),
      el("label", { for: "atd-prev-obs" }, el("span", {}, "Observação"), obs),
      sigilo, sem, erro, el("div", { class: "actions" }, enviar));
  }

  // ---------- 1. Qual o ID? ----------
  let tId = null;
  function aoDigitar(v) {
    A.id = ID(v); A.quem = null; clearTimeout(tId);
    const seq = ++A.seq;
    if (A.id.length < 4) return renderEntregador();
    renderEntregador(true);
    tId = setTimeout(async () => {
      try { const q = await rpc("quem_e", { p_id_app: A.id }); if (seq === A.seq) { A.quem = q; renderEntregador(); } }
      catch (e) { if (seq === A.seq) { A.quem = { erro: msgErro(e) }; renderEntregador(); } }
    }, 300);
  }
  function usarId(id) { const c = $("#atd-id"); c.value = id; aoDigitar(id); c.focus(); u.rolar(c, { block: "center" }); }

  function situacaoCadastro(c) {
    if (!c) return null;
    const reps = c.reprovacoes_lista || [], ult = reps[0];
    const vezes = reps.length > 1 ? ` · reprovado ${reps.length}×` : "";
    const quem = `enviado por ${c.enviado_por_nome === S.me?.nome ? "você" : c.enviado_por_nome || "—"} em ${u.dia(c.enviado_em)}`;
    if (App.novaTentativa?.(c)) return { chip: "a", txt: `Nova tentativa: 7 dias desde a reprovação${ult ? " em " + u.dia(ult.em) : ""}${vezes}`,
      det: [c.motivo || ult?.motivo, c.detalhe || ult?.detalhe, quem].filter(Boolean).join(" · ") };
    if (c.status === "aguardando_contato") return { chip: "r", txt: `Cadastro reprovado${ult ? " em " + u.dia(ult.em) : ""}${vezes}`,
      det: [c.motivo || ult?.motivo, c.detalhe || ult?.detalhe, quem].filter(Boolean).join(" · ") };
    if (c.status === "aguardando_analise") return { chip: "a", txt: c.voltas ? `Cadastro aguardando análise · voltou ao suporte ${c.voltas}×` : "Cadastro aguardando análise",
      det: [quem, reps.length ? `reprovado antes: ${reps.map((r) => r.motivo).join(", ")}` : ""].filter(Boolean).join(" · ") };
    if (c.status === "aprovado") return { chip: "ok", txt: "Cadastro aprovado", det: quem };
    return { chip: "", txt: `Cadastro: ${c.situacao || "encerrado"}`, det: [c.motivo, quem].filter(Boolean).join(" · ") };
  }
  function pergunta(c) {
    if (!c || !["aguardando_contato", "aguardando_analise"].includes(c.status)) return null;
    const reenvio = c.status === "aguardando_contato";
    if (reenvio && !A.perguntaReenvio) return null;   // 0.3.0: abre pelo botão "Reenviou"
    const campo = el("input", { id: "atd-mudou", maxlength: 300, autocomplete: "off",
      placeholder: reenvio ? "Ex.: mandou a foto do documento legível" : "Ex.: perguntou quando sai a aprovação" });
    const box = el("div", { class: "atd-pergunta" },
      el("b", { text: reenvio ? "O entregador reenviou os dados?" : "O entregador entrou no suporte novamente?" }),
      el("span", { class: "meta", text: reenvio ? "Se ele mandou de novo, o cadastro volta para análise, sem criar outro." : "Conta mais uma volta, avisa o responsável e o cadastro sobe na fila de Pendentes." }),
      el("label", { for: "atd-mudou" }, el("span", { text: reenvio ? "O que mudou (opcional)" : "O que ele disse (opcional)" }), campo),
      el("div", { class: "actions" },
        btn(reenvio ? "Sim, reenviou: mandar para análise" : "Sim, voltou ao suporte", async (e) => {
          e.currentTarget.disabled = true;
          try {
            await rpc(reenvio ? "reenviar_cadastro" : "voltou_ao_suporte", { p_cadastro: c.id, p_texto: campo.value.trim() || null });
            toast(reenvio ? "O cadastro voltou para análise." : "Anotado: o responsável foi avisado.");
            A.perguntaReenvio = false;
            A.em = 0; aoDigitar(A.id); App.carregar();
          } catch (err) { toast(msgErro(err)); e.currentTarget.disabled = false; }
        }, "btn small primary"),
        btn("Ainda não", () => { A.perguntaReenvio = false; box.remove(); })));
    return box;
  }
  function mensagemCadastro(c, acao) {
    const ult = (c.reprovacoes_lista || [])[0] || {};
    App.mensagemDecisao?.({ c, acao, motivo: c.motivo || ult.motivo, detalhe: c.detalhe || ult.detalhe });
  }
  // 0.3.0: "Acompanhar entregador" = o "de olho nele" dos avisos (recebe aviso de tudo o que acontecer com ele)
  function acompanhar() {
    const b = App.avisos?.botaoOlho?.(A.id.toLowerCase());
    if (!b) return null;
    const on = b.getAttribute("aria-pressed") === "true";
    b.replaceChildren(App.ic("olho"), on ? "Acompanhando" : "Acompanhar entregador");
    return b;
  }
  function renderEntregador(carregando) {
    const box = $("#atd-entregador"); if (!box) return;
    if (A.id.length < 4) return box.replaceChildren();
    if (carregando) return box.replaceChildren(el("div", { class: "atd-res" }, u.carregandoEl()));
    const q = A.quem;
    if (q?.erro) return box.replaceChildren(el("p", { class: "err", text: q.erro }));
    const nome = q?.nome, emAprovacao = ["aguardando_analise", "aguardando_contato"].includes(q?.cadastro?.status);
    // 0.1.2 (pedido do usuário): ID que já está na base (ficha, Tableau, registros ou cadastro aprovado) já está rodando:
    // nada de enviar cadastro nem do que é da aprovação; ganha "Ver a ficha" e, com restrição agora, "Gerar mensagem"
    const rest = (A.ativos || []).find((x) => String(x.id_app).toLowerCase() === A.id.toLowerCase());
    const naBase = !emAprovacao && !!(q?.fonte || rest || q?.cadastro?.status === "aprovado");
    const c = naBase ? null : q?.cadastro, sit = situacaoCadastro(c), emEntrega = naBase || !c;
    // 0.3.0 (pedido do usuário): ordem Enviar cadastro (verde) · Nova restrição · Registrar adicional · Resolução com parceiro;
    // restrição preventiva só para quem já entregou; "Ver o perfil" para todo ID com nome; "Acompanhar entregador"
    const staffAtiv = ["moderador", "monitorador"].includes(S.me?.papel);
    const acoes = [
      rest && App.bloqueios?.gerarMensagem ? btn("Gerar mensagem", () => App.bloqueios.gerarMensagem(rest), "btn small primary") : null,
      rest && App.bloqueios?.botaoSigilo ? App.bloqueios.botaoSigilo(rest, () => renderEntregador(), "btn small") : null,   // 0.8.1
      (naBase || nome) && App.abrirFicha ? btn("Ver o perfil", () => App.abrirFicha(A.id), naBase && !rest ? "btn small primary" : "btn small") : null,
      c?.status === "aguardando_contato" ? btn("Reenviou", () => { A.perguntaReenvio = true; renderEntregador(); $("#atd-mudou")?.focus(); }, "btn small verde") : null,
      c?.status === "aguardando_contato" && staffAtiv && App.decidirCadastro?.encerrar
        ? btn(App.novaTentativa?.(c) ? "Encerrar a tentativa" : "Encerrar o cadastro", () => App.decidirCadastro.encerrar(c, () => { A.em = 0; aoDigitar(A.id); App.carregar(); })) : null,
      c?.status === "aguardando_contato" && App.mensagemDecisao ? btn("Mensagem de reprovação", () => mensagemCadastro(c, "reprovar")) : null,
      !c && !naBase && S.me?.papel ? btn("Enviar cadastro", () => abrir("cadastro"), "btn small verde") : null,
      S.me?.papel_bloqueios ? btn("Nova restrição", () => abrir("restricao")) : null,
      // pedido do usuário: quem ainda está no processo de aprovação não entrega, então não tem adicional nem resolução com parceiro
      S.me?.papel && emEntrega ? btn("Registrar adicional", () => abrir("adicional")) : null,
      emEntrega ? btn("Resolução com parceiro", () => abrir("resolucao")) : null,
      S.me?.papel_bloqueios && !rest && emEntrega && q?.tem_entrega ? btn("Restrição preventiva", () => abrir("preventiva")) : null,
      acompanhar(),
    ].filter(Boolean);
    box.replaceChildren(el("div", { class: "atd-res" },
      el("div", { class: "atd-rh" },
        el("span", {}, el("b", { text: nome || (c || naBase ? `ID ${A.id}` : "ID novo: dá para registrar só com ele") }),
          rest ? el("span", { class: "chip r", text: "Com restrição agora" }) : null),
        el("span", { class: "meta mono", text: [nome ? A.id : null, q?.cidade].filter(Boolean).join(" · ") })),
      !nome && !c && !naBase ? el("p", { class: "meta", text: "Nome e cidade chegam sozinhos com os dados do Tableau, depois da primeira entrega." })
        : nome && !c && q?.fonte === "tableau" ? el("p", { class: "meta", text: "Nome e cidade vindos dos pedidos (Tableau)." }) : null,
      sit ? el("p", { class: "atd-sit" }, el("span", { class: "chip " + sit.chip, text: sit.txt }), " ", sit.det) : null,
      pergunta(c),
      el("div", { class: "actions" }, ...acoes)));
  }

  // ---------- Com restrição agora (COM-9) ----------
  function renderRestricoes() {
    const box = $("#atd-rest"), b = $("#atd-b-rest"); if (!box) return;
    const l = A.ativos;
    b.hidden = !S.me?.papel_bloqueios;
    b.textContent = l ? `Com restrição agora · ${l.length}` : "Com restrição agora";
    b.setAttribute("aria-expanded", String(A.rest.aberto));
    box.hidden = !A.rest.aberto;
    if (!A.rest.aberto) return box.replaceChildren();
    if (!l) return box.replaceChildren(u.carregandoEl());
    const R = A.rest, q = u.norm(R.q);
    // 0.1.3: "Com prazo | Preventiva" (a preventiva fica separada: não tem prazo, espera o contato com o responsável)
    const prazo = l.filter((x) => !x.preventiva), prev = l.filter((x) => x.preventiva);
    const tipo = R.tipo || (prazo.length || !prev.length ? "prazo" : "prev");
    const doTipo = tipo === "prev" ? prev : prazo;
    const cidades = [...new Set(doTipo.map((x) => x.cidade).filter(Boolean))].sort();
    const seg = el("div", { class: "seg atd-seg", role: "group", "aria-label": "Tipo de restrição" },
      ...[["prazo", "Com prazo", prazo.length], ["prev", "Preventiva", prev.length]].map(([k, t, n]) =>
        el("button", { type: "button", "aria-pressed": String(tipo === k), onclick: () => { R.tipo = k; R.lim = 5; R.cidade = ""; renderRestricoes(); } }, `${t} `, el("span", { class: "n", text: String(n) }))));
    const lista = doTipo.filter((x) => (!R.cidade || x.cidade === R.cidade) && (!q || u.norm(`${x.nome || ""} ${x.id_app} ${x.cidade || ""}`).includes(q)));
    const busca = el("input", { type: "search", class: "atd-rest-q", placeholder: "Buscar por nome, ID ou cidade", "aria-label": "Buscar entregadores com restrição", value: R.q,
      oninput: (e) => { R.q = e.target.value; R.lim = 5; renderRestricoes(); const n = $(".atd-rest-q"); n?.focus(); n?.setSelectionRange(n.value.length, n.value.length); } });
    const pilula = (c, txt) => el("button", { type: "button", class: "pilula", "aria-pressed": String(R.cidade === c), onclick: () => { R.cidade = c; R.lim = 5; renderRestricoes(); } }, txt);
    const termina = (fim) => { const m = Math.max(0, Math.round((new Date(fim) - Date.now()) / 60000)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : dt(fim); };
    box.replaceChildren(seg,
      el("div", { class: "atd-rest-filtros" }, busca, cidades.length > 1 ? el("div", { class: "pilulas" }, pilula("", "Todas"), ...cidades.map((c) => pilula(c, c))) : null),
      lista.length ? el("ul", { class: "atd-lista" }, ...lista.slice(0, R.lim).map((x) => el("li", {},
        el("div", {}, btn(x.dados_pendentes || !x.nome ? "ID " + x.id_app : x.nome, () => usarId(x.id_app), "link-ficha"),
          App.bloqueios?.etiquetaSigilo ? App.bloqueios.etiquetaSigilo(x) : null,
          el("div", { class: "meta", text: x.preventiva
            ? [x.cidade, App.bloqueios?.aguardando ? App.bloqueios.aguardando(x) : "aguardando contato", "desde " + dt(x.inicio).slice(0, 5)].filter(Boolean).join(" · ")
            : [x.cidade, x.infracao, x.fim ? `termina em ${termina(x.fim)}` : "sem prazo"].filter(Boolean).join(" · ") })),
        el("div", { class: "actions" },
          App.bloqueios?.gerarMensagem ? btn("Gerar mensagem", () => App.bloqueios.gerarMensagem(x)) : null,
          App.copiarId ? App.copiarId(x.id_app) : null,
          App.bloqueios?.botaoSigilo ? App.bloqueios.botaoSigilo(x, () => renderRestricoes(), "btn small") : null,
          x.preventiva ? btn("Resolver", () => resolverPreventiva(x), "btn small approve") : null,   // 0.8.2: todos resolvem a preventiva
          App.abrirFicha ? btn("Ver a ficha", () => App.abrirFicha(x.id_app)) : null))))
        : el("p", { class: "meta", text: doTipo.length ? "Ninguém com esse filtro." : tipo === "prev" ? "Ninguém com restrição preventiva agora." : "Ninguém com restrição com prazo agora." }),
      ...(lista.length > R.lim ? [btn(`Mostrar mais ${Math.min(5, lista.length - R.lim)}`, () => { R.lim += 5; renderRestricoes(); }, "btn small link")] : []));
  }

  // ---------- coluna da direita ----------
  const TIPO_PLURAL = { restricao: "restrições", leve: "infrações leves", cadastro: "cadastros", adicional: "adicionais", ajuste_bairro: "bairros cobrados errado", resolucao: "resoluções com parceiro" };
  const TIPO = { restricao: "Restrição", leve: "Infração leve", cadastro: "Cadastro", adicional: "Adicional", ajuste_bairro: "Bairro cobrado errado", resolucao: "Resolução com parceiro" };
  // 0.5.0 (spec do Calendário, item 10; pedido do usuário): Seus registros mais enxuto: os números numa linha de texto e uma linha por
  // registro (tipo, ID encurtado com copiar, situação em etiqueta, hora); os 3 mais recentes e "Ver todos (N)" abre o resto ali mesmo
  const SIT_CURTA = [[/aprov/i, "Aprovado"], [/novo contato/i, "Novo contato"], [/reprov/i, "Reprovado"], [/encerr/i, "Encerrado"], [/aguardando an/i, "Em análise"], [/an[áa]lise/i, "Em análise"]];
  const idCurto = (id) => { const t = String(id || ""); return t.length > 9 ? `${t.slice(0, 4)}…${t.slice(-4)}` : t; };
  const horaCurta = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: u.FUSO });
  const quandoCurto = (iso) => {
    const d = u.diaChave(new Date(iso)), hoje = u.diaChave(new Date()), ontem = u.diaChave(new Date(Date.now() - 86400000));
    return `${d === hoje ? "hoje" : d === ontem ? "ontem" : u.dia(d)} ${horaCurta(iso)}`;
  };
  const iconeCopiar = () => { const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
    for (const [k, v] of [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "1.8"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"]]) s.setAttribute(k, v);
    const r = document.createElementNS(NS, "rect"); for (const [k, v] of [["x", "8"], ["y", "8"], ["width", "12"], ["height", "12"], ["rx", "2"]]) r.setAttribute(k, v);
    const pth = document.createElementNS(NS, "path"); pth.setAttribute("d", "M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2");
    s.append(r, pth); return s; };
  function renderRegistros() {
    const box = $("#atd-registros"); if (!box) return;
    if (!A.meus) return box.replaceChildren(u.carregandoEl());
    const hojeK = u.diaChave(new Date()), d0 = new Date(hojeK + "T12:00:00");
    d0.setDate(d0.getDate() - ((d0.getDay() + 6) % 7));
    const semanaK = u.diaChave(d0);   // segunda a domingo
    const daSemana = A.meus.filter((r) => u.diaChave(new Date(r.em)) >= semanaK);
    const hoje = daSemana.filter((r) => u.diaChave(new Date(r.em)) === hojeK).length;
    const esp = A.meus.filter((r) => r.esperando_tableau).length;
    const etiqueta = (r) => {
      if (r.esperando_tableau) return ["esp", "nome e cidade amanhã", "Esperando"];
      if (r.tipo === "cadastro") { const t = r.detalhe || "", c = SIT_CURTA.find(([re]) => re.test(t));
        return [/aprov/i.test(t) ? "ok" : /reprov|novo contato|aguard/i.test(t) ? "esp" : "", t, c ? c[1] : t]; }
      if (r.tipo === "resolucao") return r.situacao === "concluida" ? ["ok", "concluída", "Concluída"] : r.situacao === "aceita" ? ["esp", "com o responsável", "Com o responsável"] : ["esp", "esperando o responsável", "Esperando"];
      return ["", r.detalhe || "", r.detalhe || ""];
    };
    // 0.7.1 (pedido do usuário): todos do mesmo tipo = o tipo uma vez só, em cima, e a lista sem a coluna
    const umTipo = A.meus.length > 0 && A.meus.every((r) => r.tipo === A.meus[0].tipo) ? A.meus[0].tipo : null;
    const linha = (r) => { const [c, t, curta] = etiqueta(r), id = r.id_app || "";
      return el("li", {},
        umTipo ? null : el("span", { class: "reg-t", text: TIPO[r.tipo] || "Registro" }),
        el("span", { class: "reg-id" }, el("span", { class: "mono", title: id || null, text: id ? idCurto(id) : r.nome ? String(r.nome).slice(0, 14) : "—" }),
          id ? el("button", { class: "reg-cp", type: "button", "aria-label": `Copiar o ID ${id}`, title: "Copiar o ID", "data-copiar-id": id, onclick: async (e) => {
            const b = e.currentTarget; try { await navigator.clipboard.writeText(id); toast("ID copiado."); } catch (_) { toast("Não deu para copiar."); } b.blur(); } }, iconeCopiar()) : null),
        curta ? el("span", { class: "reg-st " + c, title: t || null, text: curta }) : el("span"),
        el("span", { class: "reg-h", text: quandoCurto(r.em) })); };
    const lista = A.regTodos ? A.meus : A.meus.slice(0, 3);
    box.replaceChildren(
      el("p", { class: "reg-nums", title: "esperando = registros que só se completam com os dados do Tableau de amanhã" },
        el("b", { text: String(hoje) }), " hoje · ", el("b", { text: String(daSemana.length) }), " na semana · ", el("b", { class: "esp", text: String(esp) }), " esperando dados"),
      umTipo ? el("p", { class: "meta reg-tipo", text: `Todos são ${TIPO_PLURAL[umTipo] || "do mesmo tipo"}.` }) : "",
      A.meus.length ? el("ul", { class: "reg-lista" + (umTipo ? " um-tipo" : ""), "aria-label": umTipo ? `Seus registros: ${TIPO_PLURAL[umTipo] || ""}` : "Seus registros" }, lista.map(linha))
        : el("p", { class: "meta", text: "Nada registrado nos últimos 7 dias." }),
      A.meus.length > 3 ? el("button", { class: "btn small reg-mais", type: "button", "aria-expanded": String(!!A.regTodos), onclick: () => { A.regTodos = !A.regTodos; renderRegistros(); } },
        A.regTodos ? "Mostrar só os 3 mais recentes" : `Ver todos (${A.meus.length})`) : null);
  }
  function textoAconteceu(x) {
    const nome = x.nome || (x.id_app ? "ID " + x.id_app : "");
    switch (x.tipo) {
      case "cadastro_aprovado": return [`Cadastro de ${nome} aprovado`, x.por ? `por ${x.por}` : ""];
      case "cadastro_reprovado": return [`Cadastro de ${nome} reprovado: ${[x.motivo, x.detalhe].filter(Boolean).join(" · ")}`, x.por ? `por ${x.por}` : ""];
      case "cadastro_encerrado": return [`Cadastro de ${nome} encerrado`, x.motivo || ""];
      case "restricao_tratada": return [`A restrição de ${nome} foi tratada`, [x.por ? `por ${x.por}` : "", x.detalhe ? `“${x.detalhe}”` : ""].filter(Boolean).join(": ")];
      case "restricao_terminou": return [`A restrição de ${nome} terminou`, x.infracao || ""];
      case "restricao_liberada": return [`A restrição de ${nome} foi encerrada antes do prazo`, [x.por ? `por ${x.por}` : "", x.detalhe].filter(Boolean).join(": ")];
      case "resolucao_concluida": return [`${x.por || "O responsável"} concluiu a resolução com ${x.estabelecimento}`, x.detalhe ? `“${x.detalhe}”` : ""];
      default: return ["Atualização", ""];
    }
  }
  function acaoAconteceu(x) {
    const c = { id: x.cadastro_id, nome: x.nome, cidade: x.cidade, motivo: x.motivo, detalhe: x.detalhe };
    if (x.tipo === "cadastro_aprovado" && App.mensagemDecisao) return btn("Gerar mensagem de aprovação", () => App.mensagemDecisao({ c, acao: "aprovar" }), "btn small link");
    if (x.tipo === "cadastro_reprovado" && App.mensagemDecisao) return btn("Gerar mensagem de reprovação", () => App.mensagemDecisao({ c, acao: "reprovar", motivo: x.motivo, detalhe: x.detalhe }), "btn small link");
    if ((x.tipo === "restricao_terminou" || x.tipo === "restricao_liberada") && App.bloqueios?.gerarMensagem)
      return btn("Gerar mensagem de liberação", () => App.bloqueios.gerarMensagem({ ...x, nome: x.nome, situacao: "liberado_antes" }), "btn small link");
    return null;
  }
  function renderAconteceu() {
    const box = $("#atd-aconteceu"); if (!box) return;
    if (!A.aconteceu) return box.replaceChildren(u.carregandoEl());
    box.replaceChildren(A.aconteceu.length ? el("ul", { class: "atd-lista" }, ...A.aconteceu.slice(0, 3).map((x) => {
      const [t, d] = textoAconteceu(x);
      return el("li", {}, el("div", {}, el("div", { text: t }), el("div", { class: "meta", text: [d, quando(x.em)].filter(Boolean).join(" · ") })), acaoAconteceu(x));
    })) : el("p", { class: "meta", text: "Nada de novo nos últimos 7 dias. Quando alguém decidir um cadastro seu, tratar uma restrição ou responder uma resolução, aparece aqui." }));
  }
  function renderCadastros() {
    const sec = $("#atd-cads-sec"), box = $("#atd-cads"); if (!box) return;
    sec.hidden = !S.me?.papel;
    if (!A.cads) return box.replaceChildren(u.carregandoEl());
    box.replaceChildren(A.cads.length ? el("ul", { class: "atd-lista" }, ...A.cads.slice(0, 8).map((c) => el("li", {},
      el("div", {}, btn(c.nome || "ID " + c.id_app, () => usarId(c.id_app), "link-ficha"),
        el("div", { class: "meta", text: [c.cidade, c.status === "aguardando_contato" ? "reprovado: esperando o entregador reenviar" : `enviado ${quando(c.enviado_em)}`,
          c.voltas ? `voltou ao suporte ${c.voltas}×` : ""].filter(Boolean).join(" · ") })),
      c.status === "aguardando_contato" ? el("div", { class: "actions" }, el("span", { class: App.novaTentativa?.(c) ? "tag a" : "tag r", text: App.novaTentativa?.(c) ? "nova tentativa" : "reprovado" }),
        App.reenviouCadastro ? btn("Reenviou os dados", () => App.reenviouCadastro(c, () => { A.em = 0; A.cads = null; renderCadastros(); carregar().then(render); })) : null) : null)))
      : el("p", { class: "meta", text: "Nenhum cadastro seu esperando." }));
  }

  // ---------- 0.11.1 (pedido do usuário): Notícias sobre parceiros, as mesmas da tela inicial (parceiros_semana) ----------
  const NOT_MIN = 5;
  function renderNoticias() {
    const sec = $("#atd-noticias"), box = $("#atd-not"), p = A.parceiros; if (!sec) return;
    const prim = p?.primeiros || [], ja = new Set(prim.map((n) => n.id));
    // quem já recebeu o primeiro pedido aparece uma vez só (não repete como parceiro novo)
    const l = [...prim.map((n) => [n, true]), ...(p?.ultimos || []).filter((n) => !ja.has(n.id)).map((n) => [n, false])];
    sec.hidden = !l.length;
    if (!l.length) return box.replaceChildren();
    const cidade = (c) => App.semana?.curta(c) || c;
    const haDias = (dia) => { const n = Math.round((new Date(u.diaChave(new Date())) - new Date(dia)) / 864e5); return n <= 0 ? "hoje" : n === 1 ? "ontem" : `há ${n} dias`; };
    const ha = (iso) => { const t = u.duracao(iso).txt; return t === "0 min" ? "agora" : `há ${t}`; };
    const mais = l.length > NOT_MIN ? btn(A.notMais ? "Ver menos" : `Ver mais (${l.length - NOT_MIN})`, () => { A.notMais = !A.notMais; renderNoticias(); $("#atd-not button")?.focus({ preventScroll: true }); }) : null;
    mais?.setAttribute("aria-expanded", String(!!A.notMais));
    box.replaceChildren(...[
      el("p", { class: "atd-not-sem", text: `Ativados na semana: ${p.esta_semana} (na semana passada: ${p.semana_passada})` }),
      el("ul", { class: "atd-not-lista" }, ...(A.notMais ? l : l.slice(0, NOT_MIN)).map(([n, primeiro]) => el("li", {},
        el("b", { text: n.estabelecimento }), el("span", { class: "meta", text: primeiro ? haDias(n.dia) : ha(n.quando) }),
        el("span", { class: "atd-not-det" }, primeiro ? el("b", { text: "Primeiro pedido" }) : "Parceiro novo",
          ` · ${cidade(n.cidade)} · ativado por ${n.eu ? "você" : String(n.quem || "alguém").split(" ")[0]}`)))),
      mais].filter(Boolean));
  }

  // ---------- Avisos gerais (0.3.0, pedido do usuário; 0.5.0: mais fino, item 10 da spec do Calendário) ----------
  const DUR = [[0.25, "15 min"], [0.5, "30 min"], [1, "1 h"], [2, "2 h"], [4, "4 h"], [8, "8 h"], [12, "12 h"], [24, "24 h"]];
  const ateHora = (iso) => { const t = new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: u.FUSO }), [hh, mm] = t.split(":");
    return mm === "00" ? `${+hh}h` : `${+hh}h${mm}`; };
  const souModeradorQualquer = () => S.me?.papel === "moderador" || S.me?.papel_bloqueios === "moderador";
  function renderMural() {
    const box = $("#atd-mural"); if (!box) return;
    if (A.mural?.aberto && document.activeElement?.closest?.(".atd-mural-form")) return;   // não apaga o que a pessoa está escrevendo
    const M = (A.mural ||= { aberto: false, horas: 2, texto: "" });
    const avisos = (S.resumo?.avisos_rapidos || []).filter((a) => a.tipo === "aviso" && new Date(a.expira_em) > Date.now());
    const form = () => {
      const txt = el("textarea", { id: "atd-mural-texto", class: "atd-campo", rows: 2, maxlength: 500, placeholder: "Ex.: o app dos entregadores está fora do ar em Lagarto",
        oninput: (e) => (M.texto = e.target.value) }, M.texto);
      txt.value = M.texto;
      const chips = el("div", { class: "mu-dur", role: "group", "aria-label": "Fica na tela por" }, el("span", { class: "atd-rot", text: "Fica na tela por" }),
        ...DUR.map(([h, t]) => el("button", { type: "button", class: "mu-c", "aria-pressed": String(h === M.horas),
          onclick: (e) => { M.horas = h; chips.querySelectorAll(".mu-c").forEach((c) => c.setAttribute("aria-pressed", String(c === e.currentTarget))); } }, t)));
      return el("div", { class: "mu-form atd-mural-form" }, el("label", {}, el("span", { class: "atd-rot", text: "Aviso" }), txt), chips,
        el("div", { class: "mu-acoes" },
          btn("Publicar aviso", async (e) => {
            if (!M.texto.trim()) return toast("Escreva o aviso.");
            e.currentTarget.disabled = true;
            try { await rpc("criar_aviso_geral", { p_texto: M.texto.trim(), p_horas: M.horas }); toast("Aviso publicado para a equipe."); A.mural = null; App.carregar(); }
            catch (err) { toast(msgErro(err)); e.currentTarget.disabled = false; }
          }, "btn small primary"),
          btn("Cancelar", () => { M.aberto = false; M.texto = ""; renderMural(); }, "vb-cmp")));
    };
    const encerrar = (a) => (a.meu || souModeradorQualquer())
      ? [" · ", el("button", { type: "button", class: "vb-cmp", onclick: async (e) => { e.currentTarget.disabled = true;
          try { await rpc("encerrar_aviso_rapido", { p_id: a.id }); toast("Aviso encerrado."); App.carregar(); } catch (err) { toast(msgErro(err)); e.currentTarget.disabled = false; } } }, "Encerrar")] : [];
    box.replaceChildren(
      el("div", { class: "mu-cab" }, el("h3", { id: "atd-mural-t", text: "Avisos gerais" }),
        el("button", { type: "button", class: "vb-cmp", id: "atd-mural-novo", "aria-expanded": String(M.aberto), onclick: () => { M.aberto = true; renderMural(); $("#atd-mural-texto")?.focus(); } }, "+ Fazer um aviso")),
      avisos.length ? el("ul", { class: "mu-lista" }, avisos.map((a) => el("li", {}, el("span", { class: "mu-h", text: `até ${ateHora(a.expira_em)}` }),
        el("span", { class: "mu-t" }, a.texto, el("small", {}, `${a.meu ? "você" : a.criado_por_nome || "—"} · ${quando(a.criado_em)}`, ...encerrar(a))))))
        : el("p", { class: "mu-vazio atd-mural-vazio", text: "Nenhum aviso agora." }),
      ...(M.aberto ? [form()] : []));
  }

  function render() {
    renderMural(); App.semana?.render();
    if (!$("#atd-bairro").childElementCount && App.ferramentas?.consultaRapida) $("#atd-bairro").replaceChildren(App.ferramentas.consultaRapida());   // 0.1.0
    const volta = $("#atd-voltar"); if (volta) volta.hidden = App.inicioAtendimento?.() !== false;
    renderRestricoes(); renderRegistros(); renderAconteceu(); renderCadastros(); renderNoticias();
    const ag = $("#atd-acoes");
    if (ag) { const quer = !u.telaLarga?.(); if (quer && !ag.childElementCount) ag.replaceChildren(...(App.agora?.botoes() || [])); if (!quer) ag.replaceChildren(); }
    App.inicioRapidos?.($("#atd-agora"));
    if (A.id.length >= 4 && !$("#atd-entregador").childElementCount) renderEntregador();
  }
  // a cidade em que a pessoa mais registrou nos últimos 7 dias (para a semana da cidade, na 1ª vez)
  function cidadeMaisRegistrada() {
    const n = {}; for (const r of A.meus || []) if (r.cidade) n[r.cidade] = (n[r.cidade] || 0) + 1;
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  }
  async function carregar() {
    if (Date.now() - A.em < 60000) return;
    A.em = Date.now();
    const t = [
      rpc("registros_da_pessoa", { p_dias: 7 }).then((l) => (A.meus = l || [])),
      rpc("o_que_aconteceu", { p_dias: 7, p_limite: 3 }).then((l) => (A.aconteceu = l || [])),
    ];
    if (S.me?.papel) t.push(rpc("listar_cadastros", { p_escopo: "pendentes" }).then((l) => (A.cads = (l || []).filter((c) => c.enviado_por === S.me.id)
      .sort((a, b) => (b.status === "aguardando_contato") - (a.status === "aguardando_contato") || String(b.enviado_em).localeCompare(String(a.enviado_em))))));
    if (S.me?.papel) t.push(rpc("parceiros_semana").then((p) => (A.parceiros = p)));
    if (S.me?.papel_bloqueios) t.push(rpc("listar_bloqueios", { p_escopo: "ativos" }).then((l) => (A.ativos = (l || []).filter((b) => b.situacao === "bloqueado" && !b.leve)
      .sort((a, b) => String(a.fim || "9").localeCompare(String(b.fim || "9"))))));
    const r = await Promise.allSettled(t);
    App.semana?.iniciar(cidadeMaisRegistrada); App.semana?.render();   // 0.5.0: a semana da cidade (a que a pessoa mais registrou, na 1ª vez)
    if (A.id.length >= 4 && A.quem) renderEntregador();
    if (r.some((x) => x.status === "rejected")) { A.em = 0; console.error(r.filter((x) => x.status === "rejected").map((x) => x.reason)); }
  }

  $("#atd-id").addEventListener("input", (e) => { const v = ID(e.target.value); if (v !== e.target.value) e.target.value = v; aoDigitar(v); });
  $("#atd-voltar").addEventListener("click", () => { location.hash = "#inicio"; });
  $("#atd-b-rest").addEventListener("click", () => { A.rest.aberto = !A.rest.aberto; renderRestricoes(); });

  App.modulo({
    id: "atendimento", nome: "Atendimento",
    acesso: () => !!(S.me?.papel || S.me?.papel_bloqueios),
    abas: [{ id: "inicio", nome: "Atendimento", secao: "v-atendimento" }],
    carregar, render,
  });
})();
