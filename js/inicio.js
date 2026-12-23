// Tela inicial (008c): em cima, as funções do dia a dia como botões grandes (Nova ativação, Cadastrar
// entregador, Sugerir atividade, Registros); embaixo, os números da pessoa e da equipe, mais discretos
// (o resto dos números fica nas Análises simples).
(() => {
  "use strict";
  const App = window.App;
  const { $, el } = App.u;
  const S = App.S;
  const staffAtiv = () => ["moderador", "monitorador"].includes(S.me?.papel);
  const staffBloq = () => ["moderador", "monitorador"].includes(S.me?.papel_bloqueios);

  // ---------- 009y1f: tira de prévia das linhas de "Precisa de você" (pedido do usuário) ----------
  let tiraAberta = null;
  const tiras = {};   // chave -> { itens, erro, carregando }
  const tempo = (iso) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} d`; };
  const real = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  async function acaoTira(fn, args, botao, msg, chave) {
    botao.disabled = true;
    try { await App.u.rpc(fn, args); App.u.toast(msg); await buscarTira(chave); App.carregar(); }
    catch (e) { botao.disabled = false; App.u.toast(App.u.msgErro(e)); }
  }
  // 009z4b (pedido do usuário): copiar só o ID do entregador direto do cartão, para agilizar
  const copiarId = (id) => !id ? null : el("button", { class: "btn small", type: "button", "data-copiar-id": id, onclick: async (e) => {
    const bt = e.currentTarget;
    try { await navigator.clipboard.writeText(String(id)); bt.textContent = "ID copiado"; App.uso?.("botao:copiar_id"); }
    catch (_) { bt.textContent = "Não deu para copiar"; }
    setTimeout(() => { if (bt.isConnected) bt.textContent = "Copiar ID"; }, 1600);
  } }, "Copiar ID");
  App.copiarId = copiarId; // 0.1.5: também nas linhas de Com restrição agora (Atendimento)
  const souModerador = () => S.me?.papel === "moderador" || S.me?.papel_bloqueios === "moderador";
  async function buscarTira(chave) {
    tiras[chave] = { ...(tiras[chave] || {}), carregando: true, erro: null };
    try {
      let itens = [];
      if (chave === "atrasadas" || chave === "tratativas") {
        const l = await App.u.rpc("listar_tarefas", { p_status: "pendente", p_minhas: true });
        itens = l.filter((t) => t.minha && t.tipo !== "completar_dados" && (chave === "tratativas" || t.atrasada))
          .sort((a, b) => (b.atrasada - a.atrasada) || String(a.criada_em).localeCompare(String(b.criada_em)))
          .map((t) => {
            // 009z5 (pedido do usuário): cartão curto: prazo · infração · ocorrência · cidade; resolver e mensagem ali mesmo
            const b = t.bloqueio || {};
            return { titulo: b.nome || b.nome_entregador || (b.id_app ? "ID " + b.id_app : "Sem nome"),
              // 009z5 (pedido do usuário): só o motivo, quantas vezes e a cidade; o resto em "Detalhes"
              detalhe: [b.infracao, b.ocorrencia ? `${App.bloqueios?.ord ? App.bloqueios.ord(b.ocorrencia) : b.ocorrencia + "ª"} vez` : null, t.cidade || b.cidade].filter(Boolean).join(" · "),
              mais: [`Pendente há ${tempo(t.criada_em)}`, App.bloqueios?.fimRestricao?.(b) || null,
                b.horas != null && App.bloqueios?.horasTxt ? `restrição de ${App.bloqueios.horasTxt(b.horas)}` : null,
                t.responsavel_nome ? `com ${t.responsavel_nome}` : null, b.registrado_por_nome ? `registrada por ${b.registrado_por_nome}` : null].filter(Boolean).join(" · "),
              alerta: t.atrasada,
              acoes: [App.bloqueios?.concluir ? el("button", { class: "btn small primary", type: "button",
                  onclick: async (e) => { if (await App.bloqueios.concluir(t.id, "", e.currentTarget)) { buscarTira(chave); App.carregar?.(); } } }, "Marcar como resolvida") : null,
                App.bloqueios?.mensagemTratativa && b.id ? el("button", { class: "btn small", type: "button", onclick: () => App.bloqueios.mensagemTratativa(b, t) }, "Gerar mensagem") : null,
                copiarId(b.id_app),
                S.me.papel_bloqueios === "moderador" && App.bloqueios?.realocar ? el("button", { class: "btn link", type: "button", onclick: () => App.bloqueios.realocar(t, b) }, "Realocar") : null].filter(Boolean) };
          });
      } else if (chave === "pedidas" || chave === "comigo" || chave === "abertas") {
        const l = await (App.listarAtividades ? App.listarAtividades(0) : App.u.rpc("listar_atividades"));
        const filtro = { pedidas: (a) => a.status === "aberta" && a.esperando_aceite && a.para_mim && a.pode_aceitar,
          comigo: (a) => a.status === "aceita" && a.sou_participante && !a.automatica,
          abertas: (a) => a.status === "aberta" && !a.automatica && !a.esperando_aceite && a.pode_aceitar && a.criada_por !== S.me.id }[chave];
        const paraMim = (a) => a.para_mim && !a.opcional_para_mim;
        itens = l.filter(filtro).sort((a, b) => (paraMim(b) - paraMim(a)) || String(a.prazo || "9").localeCompare(String(b.prazo || "9")) || String(a.criada_em).localeCompare(String(b.criada_em)))
          .map((a) => ({ titulo: (paraMim(a) && chave === "abertas" ? "Para você: " : "") + a.titulo, paraMim: chave === "abertas" && paraMim(a),
            detalhe: [a.cidade, a.prazo ? `prazo ${App.u.dt(a.prazo)}` : "sem prazo"].filter(Boolean).join(" · "), pedidoPor: pedidaPor(a),
            alerta: !!a.atrasada,
            acoes: chave === "comigo" ? [el("a", { class: "btn small", href: "#atividades/pendencias" }, "Abrir")]
              : [el("button", { class: "btn small primary", type: "button", onclick: (e) => acaoTira("aceitar_atividade", { p_id: a.id }, e.currentTarget, "Tarefa aceita. Ela está com você.", chave) }, "Eu faço")] }));
      } else if (chave === "equipe_agora") {
        // 009z5 (pedido do usuário): o moderador vê as tarefas da equipe agora; as que estão com ele vêm primeiro, com cor
        const l = await (App.listarAtividades ? App.listarAtividades(0) : App.u.rpc("listar_atividades"));
        const comigo = (a) => !!a.sou_participante;
        itens = l.filter((a) => ["aberta", "aceita"].includes(a.status))
          .sort((a, b) => (comigo(b) - comigo(a)) || (!!b.atrasada - !!a.atrasada) || String(a.prazo || "9").localeCompare(String(b.prazo || "9")) || String(a.criada_em).localeCompare(String(b.criada_em)))
          .map((a) => {
            const com = (a.participantes?.length ? a.participantes.map((x) => x.nome || x) : [a.aceita_por_nome]).filter(Boolean).join(", ");
            return { titulo: (comigo(a) ? "Com você: " : "") + a.titulo, paraMim: comigo(a), alerta: !!a.atrasada,
              detalhe: [a.automatica ? "atividade da equipe" : a.status === "aceita" ? `com ${com || "alguém"}` : "aguardando aceite",
                a.cidade, a.prazo ? App.u.textoPrazo(a.prazo) : null].filter(Boolean).join(" · "), pedidoPor: pedidaPor(a),
              acoes: [el("a", { class: "btn small", href: comigo(a) ? "#atividades/pendencias" : "#atividades/pendencias" }, "Abrir")] };
          });
      } else if (chave === "cadastros") {
        // 0.2.1 (pedido do usuário): os da cidade em que a pessoa é responsável (ou sub) primeiro, com outra cor
        const [r, minhas] = await Promise.all([App.u.rpc("listar_cadastros_pagina", { p_pagina: 1, p_por: 200, p_status: "aguardando_analise" }),
          App.minhasCidades ? App.minhasCidades() : new Set()]);
        const minha = (c) => minhas.has(c.cidade);
        itens = (r.itens || []).sort((a, b) => (minha(b) - minha(a)) || String(a.enviado_em).localeCompare(String(b.enviado_em)))
          .map((c) => ({ titulo: (minha(c) ? "Sua cidade: " : "") + (c.nome || (c.id_app ? "ID " + c.id_app : "Sem ID")), paraMim: minha(c),
            detalhe: [c.cidade, `esperando há ${tempo(c.enviado_em)}`, c.enviado_por_nome ? `enviado por ${c.enviado_por_nome}` : null].filter(Boolean).join(" · "),
            acoes: [
              App.decidirCadastro ? el("button", { class: "btn approve small", type: "button", onclick: (e) => App.decidirCadastro.aprovar(c, e.currentTarget, () => buscarTira(chave)) }, "Aprovar") : null,
              App.decidirCadastro ? el("button", { class: "btn reject small", type: "button", onclick: () => App.decidirCadastro.reprovar(c, () => buscarTira(chave)) }, "Reprovar") : null,
              el("button", { class: "btn small", type: "button", onclick: () => App.abrirCadastro?.(c.id) }, "Revisar"),
              copiarId(c.id_app)].filter(Boolean) }));
      } else if (chave === "lancamentos") {
        const r = await App.u.rpc("listar_lancamentos", { p_pendentes: true, p_meus: true, p_limite: 50 });
        itens = (r.itens || []).map((l) => ({ titulo: `${l.tipo === "adicional" ? "Adicional" : "Ajuste de bairro"} de ${real(l.valor)}`,
          detalhe: [l.nome_entregador, l.cidade, l.pedido ? "pedido " + l.pedido : null, `há ${tempo(l.criado_em)}`].filter(Boolean).join(" · "),
          acoes: [el("button", { class: "btn small primary", type: "button", onclick: (e) => acaoTira("marcar_lancado", { p_id: l.id, p_lancado: true }, e.currentTarget, "Marcado como lançado.", chave) }, "Já lancei"), copiarId(l.id_app)].filter(Boolean) }));
      }
      tiras[chave] = { itens };
    } catch (e) { tiras[chave] = { itens: [], erro: App.u.msgErro(e) }; }
    if (tiraAberta === chave || Object.values(abertaEm).includes(chave)) App.render();
  }
  // 009z5 (pedido do usuário): linha no cartão dizendo quem pediu a tarefa
  const pedidaPor = (a) => a.automatica || !a.criada_por_nome ? null : a.criada_por === S.me.id ? "Pedida por você" : `Pedida por ${a.criada_por_nome}`;
  function tira(x) {
    const t = tiras[x.chave] || { carregando: true };
    const MAX = 5, itens = t.itens || [];
    return el("div", { class: "precisa-tira", role: "region", "aria-label": "Prévia: " + x.txt },
      t.carregando && !t.itens ? App.u.vazio("Carregando…")
        : t.erro ? el("p", { class: "err", text: t.erro })
        : !itens.length ? el("p", { class: "meta", text: "Nada aqui agora. O número se atualiza em instantes." })
        : el("ul", { class: "tira-cards" }, itens.slice(0, MAX).map((i) => el("li", { class: "tira-card" + (i.alerta ? " alerta" : "") + (i.paraMim ? " para-mim" : "") },
            el("div", { class: "tira-txt" }, el("b", { text: i.titulo }), el("span", { class: "meta", text: i.detalhe }), i.pedidoPor ? el("span", { class: "meta tira-pedido", text: i.pedidoPor }) : null,
              i.mais ? el("details", { class: "tira-mais" }, el("summary", {}, "Detalhes"), el("span", { class: "meta", text: i.mais })) : null),
            i.acoes?.length ? el("div", { class: "tira-acoes" }, ...i.acoes) : null))),
      el("a", { class: "btn link", href: x.href }, itens.length > MAX ? `Ver todos os ${itens.length} na tela completa` : "Abrir a tela completa"));
  }  // 009y2 (pedido do usuário): a mesma prévia em outras telas (Minha fila); host = onde está aberta
  const abertaEm = {};
  App.previa = {
    tira, aberta: (host) => abertaEm[host] || null,
    alternar(host, chave) { abertaEm[host] = abertaEm[host] === chave ? null : chave; if (abertaEm[host]) buscarTira(chave); App.render(); },
  };



  // "Nova tarefa" abre a tela de criar (009z36) com o foco no tipo escolhido
  function abrirSugerir() {
    setTimeout(() => document.querySelector('#at-tipos .nt-tipo[aria-pressed="true"]')?.focus(), 120);
  }

  // botão de função: ícone, nome, para que serve e uma linha viva (o que está acontecendo agora)
  const funcao = ({ id, href, icone, titulo, texto, vivo, cor, onclick }) =>
    el("a", { class: "funcao " + cor, href, id, onclick },
      el("span", { class: "funcao-icone" }, App.ic(icone)),
      el("span", { class: "funcao-corpo" },
        el("b", { text: titulo }),
        el("span", { class: "funcao-texto", text: texto }),
        vivo ? el("span", { class: "funcao-vivo", text: vivo }) : null),
      el("span", { class: "funcao-seta", "aria-hidden": "true", text: "→" }));

  // 009c: avisos rápidos (pendências que esperam alguém resolver, ex.: aguardando prestação de contas)
  function resolverRapido(a) {
    const nota = el("input", { maxlength: 300, placeholder: "Ex.: prestou contas na loja às 15h" });
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const d = App.u.janela(a.titulo,
      el("p", { style: "margin:0", text: `${a.nome || "ID " + a.id_app}${a.cidade ? " · " + a.cidade : ""}` }),
      el("label", {}, "O que foi resolvido (opcional)", nota), erro,
      el("div", { class: "actions" },
        el("button", { class: "btn primary", type: "button", onclick: async (e) => {
          const bt = e.currentTarget; bt.disabled = true;
          try { await App.u.rpc("resolver_aviso_rapido", { p_id: a.id, p_nota: nota.value.trim() || null }); d.close(); App.u.toast("Marcado como resolvido."); App.carregar(); }
          catch (err) { bt.disabled = false; erro.textContent = App.u.msgErro(err); erro.hidden = false; }
        } }, "Marcar como resolvido"),
        el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
  }
  // 009d: "Acontecendo agora" = pedidos de ajuda, avisos gerais, passagens de turno (js/agora.js) e as pendências
  // 0.1.0: o Atendimento mostra o mesmo "Acontecendo agora" e os acordos vencidos (os blocos vão para lá e voltam)
  App.inicioRapidos = (onde) => {
    if (!onde) return;
    const ac = $("#inicio-acordos"), ra = $("#inicio-rapidos");
    if (ac.parentNode !== onde) onde.append(ac, ra);
    renderAcordos(); renderRapidos();
  };
  function renderRapidos() {
    const box = $("#inicio-rapidos"), lista = (S.resumo?.avisos_rapidos || []).filter((a) => a.tipo === "pendencia");
    const ag = App.agora?.cartoes() || { ajudas: [], avisos: [] };   // 0.2.0: sem as passagens de turno por enquanto
    const noAtd = !!box.closest("#atd-agora");   // 0.3.0: no Atendimento os avisos gerais ficam no mural
    const todos = [...ag.ajudas, ...(noAtd ? [] : ag.avisos), ...lista.map(cartaoPendencia)];
    box.hidden = !todos.length;
    box.replaceChildren(...(todos.length ? [el("h2", { class: "rapidos-titulo" }, "Acontecendo agora ", el("span", { class: "count alert", text: todos.length })),
      el("div", { class: "rapidos-lista" }, todos)] : []));
  }
  function cartaoPendencia(a) {
    return el("article", { class: "rapido", "data-tipo": "pendencia" },
        el("div", { class: "rapido-tipo", text: a.titulo }),
        el("div", { class: "rapido-quem" }, App.abrirFicha ? el("button", { class: "link-ficha", type: "button", onclick: () => App.abrirFicha(a.id_app) }, a.nome || "ID " + a.id_app) : (a.nome || "ID " + a.id_app),
          a.nome ? el("span", { class: "mono meta", text: " " + a.id_app }) : null),
        el("div", { class: "meta", text: `${a.cidade ? a.cidade + " · " : ""}há ${App.u.duracao(a.criado_em).txt} · por ${a.criado_por_nome || "—"}` }),
        el("div", { class: "actions" },
          App.mensagens ? el("button", { class: "btn small", type: "button", onclick: () => App.mensagens.abrir("retencao_prazo",
            { nome: App.mensagens.primeiroNome(a.nome) || "[nome]", cidade: a.cidade || "" }) }, "Gerar mensagem") : null,
          el("button", { class: "btn small", type: "button", onclick: () => resolverRapido(a) }, "Marcar como resolvido")));
  }

  // 009d: acordos com parceiros que venceram: bem chamativo, no topo, até alguém fazer o ajuste
  function renderAcordos() {
    const lista = S.resumo?.acordos_vencidos || [];
    $("#inicio-acordos").replaceChildren(...lista.map((a) => el("div", { class: "acordo-vencido", role: "alert" },
      el("span", { class: "acordo-icone" }, App.ic("alerta")),
      el("div", { class: "acordo-corpo" },
        el("b", { text: a.dias === 0 ? `Acordo vence hoje: fazer o ajuste · ${a.estabelecimento} (${a.cidade})` : `Acordo vencido há ${-a.dias} dia(s): fazer o ajuste · ${a.estabelecimento} (${a.cidade})` }),
        el("span", { class: "rapido-texto", text: a.acordo })),
      el("button", { class: "btn", type: "button", onclick: () => App.ajustarAcordo?.(a) }, "Ajuste feito"))));
  }

  function render() {
    // 0.1.0: os blocos emprestados ao Atendimento voltam para o lugar deles
    if ($("#inicio-acordos").parentNode.id !== "v-inicio") { $("#inicio-passos").after($("#inicio-acordos")); $("#inicio-atividades").after($("#inicio-rapidos")); }
    renderAcordos();
    renderHoje();
    App.noticias?.render();
    renderRapidos();
    const r = S.resumo, a = r?.ativacao, b = r?.bloqueios, at = r?.atividades;
    $("#ola").textContent = `Olá, ${S.me.nome.split(" ")[0]}!`;
    $("#inicio-dia").textContent = new Intl.DateTimeFormat("pt-BR", { timeZone: App.u.FUSO, weekday: "long", day: "numeric", month: "long" }).format(new Date()).replace(/^./, (x) => x.toUpperCase());

    // ---------- 009y1 parte 2 (AP-10): o que precisa de você agora, em linhas, do mais urgente ao resto ----------
    const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
    const precisa = [
      staffBloq() && b?.tratativas_pendentes && !modoHoje() ? { n: b.tratativas_pendentes, txt: plural(b.tratativas_pendentes, S.me.papel_bloqueios === "moderador" ? "tratativa pendente" : "tratativa com você", S.me.papel_bloqueios === "moderador" ? "tratativas pendentes" : "tratativas com você"), href: "#bloqueios/tratativas", chave: "tratativas" } : null,  // 009z37: tratativas não atrasam mais
      staffAtiv() && a?.equipe_aguardando_analise ? { n: a.equipe_aguardando_analise, txt: plural(a.equipe_aguardando_analise, "cadastro aguardando análise", "cadastros aguardando análise"), href: "#ativacao/pendentes", chave: "cadastros" } : null,
      r?.financeiro_pendentes ? { n: r.financeiro_pendentes, txt: plural(r.financeiro_pendentes, "lançamento seu ainda não lançado no sistema", "lançamentos seus ainda não lançados no sistema"), href: "#financeiro/lancamentos/pendentes", chave: "lancamentos" } : null,
    ].filter(Boolean);
    // 009z5 (pedido do usuário): as tarefas têm faixa própria, "Atividades em espera"; o moderador vê também as de toda a equipe
    const atividadesEspera = [
      at?.minhas_em_andamento ? { n: at.minhas_em_andamento, txt: plural(at.minhas_em_andamento, "tarefa com você em andamento", "tarefas com você em andamento"), href: "#atividades/pendencias", chave: "comigo" } : null,
      // 009z4b (pedido do usuário): uma linha só para as tarefas abertas; as pedidas para você aparecem primeiro, com outra cor
      souModerador() && at?.equipe_abertas ? { n: at.equipe_abertas, txt: plural(at.equipe_abertas, "tarefa da equipe agora", "tarefas da equipe agora"), href: "#atividades/pendencias", leve: true, chave: "equipe_agora" } : null,  // 009z5 (pedido do usuário)
      (at?.abertas_para_pegar || at?.para_aceitar) ? { n: Math.max(at.abertas_para_pegar || 0, at.para_aceitar || 0), txt: plural(Math.max(at.abertas_para_pegar || 0, at.para_aceitar || 0), "tarefa aberta", "tarefas abertas"), href: "#atividades/pendencias", chave: "abertas" } : null,
    ].filter(Boolean);
    // 009y1f (pedido do usuário): "Ver" abre uma tira logo abaixo com a prévia do que é preciso fazer (até 5), sem sair da tela
    const linha = (x) => {
      const aberta = tiraAberta === x.chave;
      return el("li", { class: [x.urgente ? "urgente" : x.leve ? "leve" : null, aberta ? "aberta" : null].filter(Boolean).join(" ") || null, "data-chave": x.chave },
        el("b", { class: "precisa-n", text: String(x.n) }),
        el("span", {}, x.txt.replace(/^\d+ /, "")),
        el("button", { class: "btn small" + (x.leve || aberta ? "" : " primary"), type: "button", "aria-expanded": aberta ? "true" : "false",
          onclick: () => { tiraAberta = aberta ? null : x.chave; if (!aberta) buscarTira(x.chave); App.render(); } }, aberta ? "Fechar" : "Ver"),
        aberta ? tira(x) : null);
    };
    // 009y1f (pedido do usuário): "Ver" abre uma tira logo abaixo com a prévia do que é preciso fazer (até 5), sem sair da tela
    $("#inicio-precisa").hidden = modoHoje() || esperandoHoje();   // 009z36c (pedido do usuário): na tela Tarefas para hoje, "Precisa de você" sai
    $("#precisa-lista").replaceChildren(...(precisa.length ? precisa.map(linha)
       : !r ? [el("li", { class: "nada carregando" }, App.u.esqueleto(3))]  // 009z5 (A3-20): enquanto o resumo não chega, esqueleto (não "Nada esperando")
       : [el("li", { class: "nada" }, el("span", { text: "Nada esperando por você agora." }))]));
    // sem nenhuma atividade, a faixa some (o moderador com a equipe parada também não a vê)
    $("#inicio-atividades").hidden = !atividadesEspera.length || modoHoje() || esperandoHoje();   // 009z34: na tela nova, as tarefas estão em "Da equipe"
    $("#atividades-lista").replaceChildren(...atividadesEspera.map(linha));
    renderPassos();
    // 009z35 (pedido do usuário): na tela nova, os botões ficam abaixo das tarefas e os Atalhos saem
    const novo = modoHoje() || esperandoHoje();
    $("#inicio-acoes").replaceChildren(...(novo ? [] : App.agora?.botoes() || []));
    $("#v-inicio").classList.toggle("modo-hoje", novo);
    const eq = novo ? [] : (I.equipe || []);
    $("#inicio-equipe").hidden = !eq.length;
    $("#equipe-lista").replaceChildren(...eq.map(cartaoEquipe));

    // ---------- funções ----------
    const fn = [
      funcao({ id: "fn-ativacao", href: "#ativacao/novo", icone: "ativacao", cor: "f-ativ", titulo: "Nova ativação",
        texto: "Enviar o cadastro de um entregador para aprovação.",
        vivo: a ? (staffAtiv() ? `${a.equipe_aguardando_analise ?? a.aguardando_analise} aguardando análise` : `${a.meus_aguardando_analise} ${a.meus_aguardando_analise === 1 ? "seu" : "seus"} em análise`) : null }),
      S.me.papel_bloqueios ? funcao({ id: "fn-bloqueio", href: "#bloqueios/novo", icone: "bloqueio", cor: "f-bloq", titulo: "Nova restrição",
        texto: "Registrar uma restrição ou uma infração leve, com a punição calculada.",
        vivo: b ? `${b.equipe_bloqueados_agora ?? b.meus_bloqueados_agora ?? 0} com restrição agora` : null }) : null,
      S.me.papel_bloqueios ? funcao({ id: "card-entregadores", href: "#entregadores/cadastrar", icone: "entregador", cor: "f-ent", titulo: "Cadastrar entregador",
        texto: "Criar a ficha com ID, nome e cidade, sem ativar nem aplicar restrição." }) : null,
      funcao({ id: "fn-parceiro", href: "#parceiros/novo", icone: "parceiro", cor: "f-par", titulo: "Ativar parceiro",
        texto: "Registrar um estabelecimento que você ativou." }),
      funcao({ id: "fn-calculadora", href: "#ferramentas/calculadora", icone: "calculadora", cor: "f-fer", titulo: "Calculadora de bairro",
        texto: "Bairro cobrado errado? Veja quanto falta pagar ao entregador." }),
      funcao({ id: "fn-adicional", href: "#financeiro/adicional", icone: "adicional", cor: "f-fin", titulo: "Registrar adicional",
        texto: "Valor combinado com o entregador além da entrega.",
        vivo: r?.financeiro_pendentes ? `${r.financeiro_pendentes} seu(s) ainda não lançado(s)` : null }),
      funcao({ id: "fn-sugerir", href: "#atividades/nova", icone: "tarefa", cor: "f-sug", titulo: "Nova tarefa", onclick: abrirSugerir,
        texto: "Pedir algo para alguém ou registrar o que você já fez.",
        vivo: at ? `${at.equipe_abertas} abertas na equipe` : null }),
      funcao({ id: "card-registros", href: "#avisos/equipe", icone: "registros", cor: "f-reg", titulo: "Registros",
        texto: "Tudo o que a equipe fez, em ordem: quem, o quê e quando." }),
    ].filter(Boolean);
    $("#inicio-funcoes").replaceChildren(...fn);

    // 009z5 (pedido do usuário): o bloco "Seus números" saiu (repetia o que está em "Precisa de você" e nas Análises)

    // 009w (pedido do usuário): no lugar da faixa, só um botão discreto que abre o histórico ("O que há de novo")
    const nv = App.novidades;
    $("#inicio-novidades").replaceChildren(nv ? el("button", { class: "btn small historico-versoes", type: "button", onclick: () => nv.mostrar(),
      title: `Última: ${nv.NOVIDADES.tema}` }, App.ic("tempo"), "Histórico de atualizações") : "");

    // 009x5: um lembrete discreto das cidades sem responsável (os avisos delas vão para todos os moderadores)
    const sr = I.semResp?.cidades?.length || 0;
    $("#inicio-cidades").replaceChildren(sr ? el("p", { class: "meta lembrete-cidades" }, `${sr} ${sr === 1 ? "cidade está" : "cidades estão"} sem responsável: os avisos delas vão para todos os moderadores. `,
      el("a", { href: "#avisos/para-mim", onclick: () => { const b = document.querySelector("#av-cidades"); if (b) b.dataset.aberto = "1"; } }, "Ver e pedir uma")) : "");
  }
  // ---------- 009y1 parte 2 (A15-03): primeiros passos de quem entrou na equipe há menos de 14 dias ----------
  // Marcados à mão (clicar no passo marca como feito); somem quando todos estão feitos, em 14 dias ou em "Não preciso".
  const PASSOS = [
    ["cadastro", "Enviar um cadastro de entregador", "#ativacao/novo", () => true],
    ["busca", "Abrir a ficha de um entregador pela busca do topo", null, () => !!S.me.papel_bloqueios],
    ["adicional", "Registrar um adicional", "#financeiro/adicional", () => true],
    ["tarefa", "Pegar uma tarefa na Minha fila", "#atividades/pendencias", () => true],
    ["avisos", "Escolher o que você recebe em Avisos", "#avisos/para-mim", () => true],
    ["analisar", "Analisar um cadastro pendente", "#ativacao/pendentes", () => staffAtiv()],
    ["tratativa", "Concluir uma tratativa", "#bloqueios/tratativas", () => staffBloq()],
  ];
  const lerPassos = () => { try { return JSON.parse(localStorage.getItem("comunique-passos") || "{}"); } catch (_) { return {}; } };
  const gravarPassos = (v) => { try { localStorage.setItem("comunique-passos", JSON.stringify(v)); } catch (_) {} };
  // 009z36b (pedido do usuário): guardado por enquanto; para religar, tirar a linha PASSOS_LIGADO = false
  const PASSOS_LIGADO = false;
  function renderPassos() {
    if (!PASSOS_LIGADO) return $("#inicio-passos")?.replaceChildren();
    const box = $("#inicio-passos"), desde = S.me?.liberado_em ? new Date(S.me.liberado_em) : null;
    const st = lerPassos(), meus = PASSOS.filter((p) => p[3]());
    const feitos = meus.filter(([k]) => st[k]).length;
    if (!desde || Date.now() - desde > 14 * 86400000 || st.dispensado || feitos === meus.length) return box.replaceChildren();
    const marcar = (k) => { const v = lerPassos(); v[k] = true; gravarPassos(v); renderPassos(); };
    box.replaceChildren(el("details", { class: "passos panel" },
      el("summary", {}, el("b", { text: `Seus primeiros passos: ${feitos} de ${meus.length}` }), el("span", { class: "meta", text: " · Continuar" })),
      el("ol", { class: "passos-lista" }, meus.map(([k, txt, href]) => el("li", { class: st[k] ? "feito" : null },
        href ? el("a", { href, onclick: () => marcar(k) }, txt) : el("button", { type: "button", class: "btn link", onclick: () => { marcar(k); $("#q-topo")?.focus(); } }, txt),
        st[k] ? el("span", { class: "meta", text: " · feito" }) : null))),
      el("button", { type: "button", class: "btn link", onclick: () => { const v = lerPassos(); v.dispensado = true; gravarPassos(v); renderPassos(); } }, "Não preciso")));
  }

  // ---------- 009z34 "Tarefas para hoje" (proposta aprovada pelo usuário em 03/12/2026) ----------
  // Para o monitoramento (monitorador ou moderador das restrições) que é responsável por alguma cidade: os casos que mais
  // pesam nos indicadores da cidade (Tableau) e o que veio da equipe. "Feito" tira o item do dia e conta como tarefa.
  const H = { cidade: null, dados: null, rest: null, ent: null, par: null, cal: null, ativ: null, trat: null, em: 0, chave: null, erro: null,
    restAba: null, prev: null, liberando: null, contatos: {} };   // 0.1.3: abas do quadro de restrições e a preventiva
  const modoHoje = () => staffBloq() && !!H.dados?.cidade;
  // 0.1.0 (pedido do usuário): enquanto "tarefas_hoje" não responde, a tela antiga (Precisa de você, Atalhos) não aparece por baixo
  const esperandoHoje = () => staffBloq() && !H.dados && !H.erro;   // 009z35: o moderador entra mesmo sem cidade própria (todas as cidades)
  const n1h = (v, c = 1) => (v == null ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c }));
  const DIAS_H = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const CAUSA_H = { loja: "Espera na loja", entregador: "Atraso do entregador", aceite: "Demora para associar", rota: "Rota com vários pedidos", outras: "Soma de pequenas demoras" };
  const NIVEL_H = ["tranquilo", "atenção", "alto", "crítico", "extremo"];
  const nomeCidade = (c) => c === "*" ? "todas as cidades" : String(c || "").replace(/\s+-\s+[A-Z]{2}$/, "").toLowerCase().replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase()).replace(/\s(D[aeo]s?)\s/g, (m) => m.toLowerCase());
  async function carregarHoje(forcar) {
    if (!staffBloq()) return;
    if (!forcar && Date.now() - H.em < 300000 && H.dados) return;
    H.em = Date.now();
    try {
      const d = await App.u.rpc("tarefas_hoje", { p_cidade: H.cidade });
      H.dados = d; H.cidade = d.cidade; H.erro = null;
      if (!d.cidade) return;
      const hoje = App.u.diaChave ? App.u.diaChave(new Date()) : new Date().toISOString().slice(0, 10);
      const [ent, par, cal, ativ, trat, rest, cads] = await Promise.allSettled([
        App.u.rpc("monitor_entregadores", { p_dias: 7, p_cidade: d.cidade === "*" ? null : d.cidade, p_min: 10, p_modo: "pesa", p_limite: 60 }),
        App.u.rpc("monitor_parceiros", { p_cidade: d.cidade === "*" ? null : d.cidade }),
        App.u.rpc("monitor_calendario", { p_cidade: d.cidade, p_mes: hoje.slice(0, 8) + "01" }),
        App.listarAtividades ? App.listarAtividades(0) : App.u.rpc("listar_atividades"),
        App.u.rpc("listar_tarefas", { p_status: "pendente", p_minhas: true }),
        App.u.rpc("listar_bloqueios", { p_escopo: "ativos" }),
        // 0.1.4 (pedido do usuário): cadastros aguardando aprovação nas cidades da pessoa
        staffAtiv() ? App.u.rpc("listar_cadastros_pagina", { p_pagina: 1, p_por: 1000, p_status: "aguardando_analise" }) : Promise.resolve(null)]);
      // 0.5.0 (spec do calendário, item 9): "Hoje tem planejamento em [cidade]"
      H.plano = d.cidade === "*" ? null : await App.u.rpc("planejamento_do_dia", { p_cidade: d.cidade, p_dia: hoje }).then((x) => x?.plano || null).catch(() => null);
      const v = (r) => (r.status === "fulfilled" ? r.value : null);
      // 009z39: perto do fim do mês, o mês seguinte também (009z41: o quadro mostra esta semana e resume a próxima)
      const dHoje = new Date(hoje + "T12:00:00"), fimMes = new Date(dHoje.getFullYear(), dHoje.getMonth() + 1, 0).getDate();
      H.calProx = null;
      if (fimMes - dHoje.getDate() < 14) {
        const prox = new Date(dHoje.getFullYear(), dHoje.getMonth() + 1, 1, 12);
        H.calProx = await App.u.rpc("monitor_calendario", { p_cidade: d.cidade, p_mes: App.u.diaChave(prox).slice(0, 8) + "01" }).catch(() => null);
      }
      // 0.10.0: o quadro Entregadores novos da tela inicial
      H.novos = d.cidade === "*" ? null : await App.u.rpc("inicio_entregadores", { p_cidade: d.cidade }).catch(() => null);
      // 0.10.1: entregadores dedicados nos 7 dias do quadro "Próximos dias de risco"
      const fim7 = new Date(hoje + "T12:00:00"); fim7.setDate(fim7.getDate() + 6);
      H.ded = await App.u.rpc("dedicados_dias", { p_cidade: d.cidade, p_de: hoje, p_ate: App.u.diaChave(fim7) }).catch(() => null);
      H.ent = v(ent); H.rest = v(rest); H.cads = v(cads)?.itens || null; H.par = v(par); H.cal = v(cal); H.ativ = v(ativ); H.trat = v(trat);
    } catch (e) { H.erro = App.u.msgErro(e); H.em = 0; }
  }
  const feito = (grupo, chave) => (H.dados?.feitos || []).some((f) => f.grupo === grupo && f.chave === String(chave));
  // 009z38 (pedido do usuário): "Vi" só tira do dia (não conta e não gera aviso nem notícia); "Resolvido" conta como tarefa
  async function marcarFeito(grupo, chave, titulo, btn, resultado) {
    const caixa = btn.parentElement; caixa.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      await App.u.rpc("marcar_feito_hoje", { p_cidade: H.cidade, p_grupo: grupo, p_chave: String(chave), p_titulo: titulo, p_resultado: resultado });
      (H.dados.feitos ||= []).push({ grupo, chave: String(chave), resultado });
      App.u.toast(resultado === "vi" ? "Marcado como visto. Não conta como tarefa." : "Resolvido. Contou como tarefa concluída por você e aparece nas notícias.");
      App.render();
    } catch (e) { caixa.querySelectorAll("button").forEach((b) => (b.disabled = false)); App.u.toast(App.u.msgErro(e)); }
  }
  const caixaFeito = (grupo, chave, titulo) => el("span", { class: "hoje-feito", role: "group", "aria-label": "Marcar" },
    el("button", { type: "button", class: "btn small", title: "Só tira do dia: não conta como tarefa", onclick: (e) => marcarFeito(grupo, chave, titulo, e.currentTarget, "vi") }, "Vi"),
    el("button", { type: "button", class: "btn small approve", title: "Conta como tarefa concluída e aparece nas notícias", onclick: (e) => marcarFeito(grupo, chave, titulo, e.currentTarget, "resolvido") }, "Resolvido"));
  const itemHoje = (i, pos) => el("li", { class: "hoje-it" },
    el("span", { class: "hoje-pos", text: String(pos) }),
    el("div", { class: "hoje-corpo" }, el("b", { class: "hoje-nm", text: i.nome }), el("span", { class: "meta hoje-det", text: i.det }),
      el("div", { class: "hoje-acoes" }, ...(i.acoes || []).filter(Boolean), caixaFeito(i.grupo, i.chave, i.titulo))),
    el("span", { class: "hoje-imp" + (i.bom ? " bom" : "") + (i.cinza ? " cinza" : ""), text: i.imp }));
  // 009z37 (pedido do usuário): bloco sem nada na cidade some (no lugar do "Nenhum…")
  // 009z41: "larga" = a largura toda, com a lista em duas colunas
  function blocoHoje(titulo, sub, itens, vazio, extra, max = 3, larga) {
    if (!itens.length) return null;
    return el("section", { class: "hoje-bloco" + (larga ? " larga" : "") }, el("h4", { text: titulo }), el("p", { class: "meta hoje-sub", text: sub }),
      itens.length ? el("ol", { class: "hoje-lista" }, itens.slice(0, max).map((x, k) => itemHoje(x, k + 1))) : el("p", { class: "meta hoje-vazio", text: vazio }),
      extra || null);
  }
  // 0.1.9 (proposta A aprovada pelo usuário): tabelas no estilo do Quero Log, com o botão "Ações" que abre a lista
  const LIM_ATRASO_ENT = 0.2;
  const LIM_ATRASO_PREV = 0.2;   // sugeridos da restrição preventiva: acima de 20% de atrasos por culpa do entregador
  const tabelaHoje = (cab, linhas) => el("div", { class: "tablewrap hoje-tabwrap" }, el("table", { class: "hoje-tab" },
    el("thead", {}, el("tr", {}, cab.map((c) => (c ? el("th", { scope: "col", class: c[1] || "", text: c[0] }) : el("th", { scope: "col" }, el("span", { class: "so-leitor", text: "Ações" })))))),
    el("tbody", {}, linhas)));
  function posicionarMenu(btn, pop) {
    const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    const cima = r.bottom + 6 + h > innerHeight && r.top - 6 - h > 0;
    pop.style.top = `${Math.round(cima ? r.top - 6 - h : Math.max(8, Math.min(r.bottom + 6, innerHeight - h - 8)))}px`;
    pop.style.left = `${Math.round(Math.max(8, Math.min(r.right - w, innerWidth - w - 8)))}px`;
  }
  // itens: [texto, função] (ou nulo; "-" = linha que separa); feitoDe = [grupo, chave, título] para o Vi e o Resolvido no fim
  App.menuAcoes = (rotulo, itens, feitoDe) => menuAcoes(rotulo, itens, feitoDe);   // 0.4.0: também na tabela de Tratativas
  // 0.11.3: feitoDe também pode ser uma função (resultado, botão), para marcar a partir das abas do Monitoramento
  function menuAcoes(rotulo, itens, feitoDe) {
    const marcar = typeof feitoDe === "function" ? feitoDe : (res, b) => marcarFeito(feitoDe[0], feitoDe[1], feitoDe[2], b, res);
    const pop = el("div", { class: "acoes-pop", role: "menu", "aria-label": `Ações: ${rotulo}` });
    const temPop = typeof pop.showPopover === "function";
    const btn = el("button", { type: "button", class: "btn small acoes-btn", "aria-haspopup": "menu", "aria-expanded": "false", "aria-label": `Ações: ${rotulo}` }, "Ações");
    const fechar = () => { if (temPop) { try { pop.hidePopover(); } catch {} } else { pop.classList.remove("aberto"); btn.setAttribute("aria-expanded", "false"); } };
    pop.append(...itens.filter(Boolean).map((it) => it === "-" ? el("hr") : el("button", { type: "button", role: "menuitem", class: "acoes-it", onclick: (e) => { fechar(); it[1](e); } }, it[0])));
    if (feitoDe) pop.append(el("hr"), el("span", { class: "hoje-feito acoes-feito", role: "group", "aria-label": "Marcar" },
      el("button", { type: "button", role: "menuitem", class: "acoes-it", title: "Só tira do dia: não conta como tarefa", onclick: (e) => { const b = e.currentTarget; fechar(); marcar("vi", b); } }, "Vi"),
      el("button", { type: "button", role: "menuitem", class: "acoes-it ok", title: "Conta como tarefa concluída e aparece nas notícias", onclick: (e) => { const b = e.currentTarget; fechar(); marcar("resolvido", b); } }, "Resolvido")));
    if (temPop) {
      pop.setAttribute("popover", "auto");
      pop.addEventListener("toggle", (e) => { const aberto = e.newState === "open"; btn.setAttribute("aria-expanded", String(aberto)); if (aberto) { posicionarMenu(btn, pop); pop.querySelector("button")?.focus({ preventScroll: true }); } });
      btn.addEventListener("click", () => { pop.togglePopover(); btn.setAttribute("aria-expanded", String(pop.matches(":popover-open"))); });
    } else btn.addEventListener("click", () => { const ab = !pop.classList.contains("aberto"); pop.classList.toggle("aberto", ab); btn.setAttribute("aria-expanded", String(ab)); });
    pop.addEventListener("keydown", (e) => {
      const l = [...pop.querySelectorAll("button")], i = l.indexOf(document.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); l[(i + (e.key === "ArrowDown" ? 1 : l.length - 1)) % l.length]?.focus(); }
      else if (e.key === "Escape" && !temPop) { fechar(); btn.focus(); }
    });
    return el("span", { class: "acoes-caixa" }, btn, pop);
  }
  function linhaEntregador(x, pos, cid) {
    const nome = x.nome || "ID " + x.id, com = comRestricao(x.id);
    return el("tr", { class: "hoje-tr" },
      el("td", { class: "hoje-pos", text: String(pos) }),
      el("td", { class: "hoje-tab-nome" }, x.id && App.abrirFicha ? el("button", { type: "button", class: "link-ficha hoje-nm", onclick: () => App.abrirFicha(x.id) }, nome) : el("b", { class: "hoje-nm", text: nome }),
        cid === "*" && x.cidade ? el("span", { class: "meta hoje-tab-cid", text: nomeCidade(x.cidade) }) : null),
      el("td", { class: "num", text: String(x.at_entregador) }), el("td", { class: "num", text: String(x.pedidos) }),
      el("td", { class: "num", text: `${Math.round((100 * Number(x.at_entregador)) / Number(x.pedidos))}%` }),
      el("td", { class: "num hoje-imp", text: `−${n1h(x.impacto_cidade, 1)} pt` }),
      el("td", {}, el("span", { class: "tag hoje-sit " + (com ? "com" : "sem"), text: com ? "Com restrição" : "Sem restrição" })),
      el("td", { class: "hoje-tab-acoes" }, menuAcoes(nome, [
        ["Ver os pedidos atrasados", () => App.pedidos?.doEntregador(x)],
        x.id && App.abrirFicha ? ["Ver a ficha", () => App.abrirFicha(x.id)] : null,
        staffBloq() && x.id && !com ? ["Restrição preventiva", () => escolherPreventiva(x)] : null],
      ["sla", x.chave, `Entregador que mais tira do SLA: ${nome}`])));
  }
  function linhaParceiro(x, pos, cid) {
    const cc = cid === "*" ? (x.cidade || "") : cid, sobe = x.grupo === "subindo";
    return el("tr", { class: "hoje-tr" },
      el("td", { class: "hoje-pos", text: String(pos) }),
      el("td", { class: "hoje-tab-nome" }, el("b", { class: "hoje-nm", text: x.loja }), cid === "*" && x.cidade ? el("span", { class: "meta hoje-tab-cid", text: nomeCidade(x.cidade) }) : null),
      el("td", { class: "num", text: String(Math.round(x.media)) }),
      el("td", { class: "num " + (sobe ? "hoje-ganho" : "hoje-imp"), text: sobe ? (x.ganho ? `+${x.ganho}` : "0") : x.perda ? `−${x.perda}` : "0" }),
      el("td", {}, el("span", { class: "tag hoje-sit " + (sobe ? "sobe" : x.grupo === "menos" ? "menos" : "parou"), text: x.sit })),
      el("td", { class: "hoje-tab-acoes" }, menuAcoes(x.loja, sobe ? [
        ["Mensagem de agradecimento", () => App.mensagens?.abrir("parceiro_agradecimento", { estabelecimento: x.loja })],
        ["Registrar acordo", () => App.parceiroAcoes?.registrarAcordo(x.loja, cc)],
        ["Ver no Monitoramento", () => { location.hash = "#monitoramento/parceiros"; }]] : [
        ["Criar tarefa de contato", () => App.parceiroAcoes?.tarefaContato(x.loja, cc, x.motivo)],
        ["Registrar acordo", () => App.parceiroAcoes?.registrarAcordo(x.loja, cc)],
        ["Ver no Monitoramento", () => { location.hash = "#monitoramento/parceiros"; }]],
      [x.grupo, x.loja, x.titulo])));
  }
  // o menu aberto acompanha o botão ao rolar a página; se o botão sai da tela, fecha
  addEventListener("scroll", () => { try { document.querySelectorAll(".acoes-pop:popover-open").forEach((p) => {
    const b = p.previousElementSibling, r = b?.getBoundingClientRect();
    if (!r || r.bottom < 0 || r.top > innerHeight) p.hidePopover(); else posicionarMenu(b, p); }); } catch {} }, { passive: true, capture: true });
  const btnH = (txt, fn, prim) => el("button", { class: "btn small" + (prim ? " primary" : ""), type: "button", onclick: fn }, txt);
  // 0.10.0 (spec docs/specs/inicio-ficha-calendario.md, A1): o quadro "Entregadores novos" da tela inicial é um resumo.
  // Cada quadrado é um botão que leva à tela que explica aquele número, com a faixa "Você veio da tela inicial" (js/veio.js).
  const minH = (v) => (v == null ? "—" : `${n1h(v, 1)} min`);
  function irCidadeAssoc(cid, horas) { const n = H.novos || {}; App.monitoramento?.abrirCidade(cid, { modo: "associar", horas, dias: 7, de: n.de, ate: n.ate }); }
  function quadroNovosInicio() {
    const n = H.novos, cid = H.cidade, par = H.par || {}, d = H.dados;
    if (cid === "*" || !n || n.sem_dados) return null;
    const hoje = App.u.diaChave(new Date());
    const ent20 = (H.ent?.lista || []).filter((x) => Number(x.pedidos) > 0 && Number(x.at_entregador) / Number(x.pedidos) > LIM_ATRASO_ENT);
    const impacto = ent20.reduce((s2, x) => s2 + Number(x.impacto_cidade || 0), 0);
    const nParou = (par.parou || []).length + (d.parados || []).filter((x) => !(par.parou || []).some((y) => y.loja === x.loja)).length;
    const nMenos = (par.menos || []).length;
    const perdidos = Math.round((par.menos || []).reduce((s2, x) => s2 + Math.max(0, Number(x.media_semana) - Number(x.semana)), 0)
      + (par.parou || []).reduce((s2, x) => s2 + Number(x.media_dia) * 7, 0));
    const conv = n.conversao || {}, apr = Math.round(Number(conv.aprovados || 0)), com = Number(conv.comecaram || 0);
    // 0.11.5 (pedido do usuário): conta os horários do dia que passaram do alvo em 3 dias ou mais da semana, e não cada hora de cada dia.
    // Enquanto o banco não tiver a v0.11.5, `horarios` não vem e fica a conta antiga.
    const hs = n.horarios || null, tresMais = hs?.length ? hs.slice(0, 3).map((h) => h.hora).sort((a, b) => a - b) : n.horas || [];
    const horasTxt = tresMais.map((h) => `${h}h`).join(", ").replace(/, (?=[^,]*$)/, " e ");
    const nHorarios = hs ? App.u.plural(hs.length, "horário", "horários") : App.u.plural(n.horas_acima, "hora", "horas");
    const vazio1 = hs ? !hs.length : !Number(n.horas_acima);
    const pior = (n.piores || [])[0];
    const varAt = n.ativos != null && n.ativos_antes != null ? n.ativos - n.ativos_antes : null;
    const pctAt = varAt != null && n.ativos_antes ? Math.round((varAt * 100) / n.ativos_antes) : null;
    const missao = (H.ativ || []).find((a) => a.automatica && a.status !== "concluida" && a.cidade === cid && a.tipo === "ativar_entregadores");
    const dataTxt = `últimos 7 dias, até ${App.u.dia(n.ate)}`;
    const cad = () => App.irFilaCadastros?.(cid);
    // a faixa de cada quadrado
    const vAssoc = (de) => App.veio({ hash: "#monitoramento/cidade", de, numero: de === "Horários sem gente" ? nHorarios : minH(n.assoc),
      sub: `tempo até associar acima de ${minH(n.alvo)}${hs && de === "Horários sem gente" ? " em 3 dias ou mais" : ""} · ${dataTxt}`,
      porque: hs && de === "Horários sem gente" ? hs.slice(0, 5).map((h) => [`${h.hora}h`, `${App.u.plural(h.dias, "dia", "dias")} · ${minH(h.assoc)}`, true]) : (n.piores || []).map((p) => [`${p.hora}h`, minH(p.assoc), Number(p.assoc) > Number(n.alvo)]),
      rel: [horasTxt ? { txt: `Combinar com quem costuma rodar às ${horasTxt}`, btn: "Ver no Calendário", fn: () => App.monitoramento?.abrirCalendario(cid, hoje) } : null,
        Number(n.cancel_sem) ? { txt: `${App.u.plural(n.cancel_sem, "pedido cancelado", "pedidos cancelados")} sem entregador`, btn: "Ver os cancelados", fn: () => App.monitoramento?.abrirCidade(cid, { modo: "cancelamentos", dias: 7 }) } : null,
        n.aguardando ? { txt: `${App.u.plural(n.aguardando, "cadastro aguardando", "cadastros aguardando")} em ${nomeCidade(cid)}`, btn: "Ver a fila", fn: cad } : null],
      antes: () => irCidadeAssoc(cid, hs?.length ? hs.map((h) => h.hora) : n.horas) });
    const vPararam = () => {
      if (n.pararam === 1 && n.pararam_lista?.[0]?.id) return App.abrirFicha?.(n.pararam_lista[0].id);
      App.veio({ hash: "#monitoramento/entregadores", de: "Pararam de entregar", numero: `${n.pararam} | ${n.comecaram ?? 0}`, sub: "pararam | começaram · últimas 2 semanas",
        porque: [["parou depois de uma restrição", String(n.pararam_restricao || 0), !!n.pararam_restricao], ["parou sem restrição", String(Math.max(0, n.pararam - (n.pararam_restricao || 0)))]],
        rel: [n.aguardando ? { txt: `${App.u.plural(n.aguardando, "cadastro aguardando", "cadastros aguardando")}`, btn: "Ver a fila", fn: cad } : null],
        antes: () => App.monitoramento?.abrirEntregadores(cid, "pararam") });
    };
    const vComecam = () => App.veio({ hash: "#ativacao/pendentes", de: "Começam a rodar", numero: apr ? `${com} de ${apr}` : "—", sub: "aprovados que começaram a rodar em até 14 dias",
      porque: [["aprove", String(n.aprove || 0)], ["aguardando análise", String(n.aguardando || 0)], n.pedir ? ["cadastros a pedir", String(n.pedir)] : null],
      rel: [missao ? { txt: `Missão da equipe: ${missao.titulo} (${missao.progresso ?? 0} de ${missao.meta ?? "?"})`, btn: "Ver a missão", fn: () => { location.hash = "#atividades/pendencias"; } } : null],
      meta: n.aprove ? { cidade: cid, faltam: n.aprove, missao } : null, antes: () => App.irFilaCadastros?.(cid, true) });
    const vAtivos = () => App.veio({ hash: "#monitoramento/entregadores", de: "Ativos", numero: String(n.ativos ?? "—"), sub: `entregaram nos últimos 7 dias · 7 dias antes: ${n.ativos_antes ?? "—"}`,
      porque: [["variação", varAt == null ? "—" : `${varAt > 0 ? "+" : varAt < 0 ? "−" : ""}${Math.abs(varAt)}${pctAt != null ? ` (${pctAt > 0 ? "+" : ""}${pctAt}%)` : ""}`, varAt < 0],
        ["pedidos por ativo", `${n1h(n.por_ativo, 1)} (antes ${n1h(n.por_ativo_antes, 1)})`], ["começaram", String(n.comecaram ?? 0)], ["pararam", String(n.pararam ?? 0), n.pararam > (n.comecaram ?? 0)]],
      antes: () => App.monitoramento?.abrirEntregadores(cid, "ativos") });
    const vImpacto = () => App.veio({ hash: "#monitoramento/entregadores", de: "Impacto no SLA dos entregadores", numero: `−${n1h(impacto, 1)} pt`,
      sub: `${App.u.plural(ent20.length, "entregador", "entregadores")} acima de 20% de atrasos por culpa dele · ${dataTxt}`,
      porque: ent20.slice(0, 3).map((x) => [x.nome || x.id || "Sem nome", `−${n1h(x.impacto_cidade, 1)} pt`, true]),
      rel: [(() => { const r = ent20.filter((x) => (H.rest || []).some((b) => b.id_app?.toLowerCase() === String(x.id || "").toLowerCase())).length;
        return r ? { txt: `${App.u.plural(r, "deles já está", "deles já estão")} com restrição`, btn: "Ver as restrições", fn: () => { location.hash = "#bloqueios/novo/ativos"; } } : null; })()],
      antes: () => App.monitoramento?.abrirEntregadores(cid, "pesa") });
    const vParceiros = () => App.veio({ hash: "#monitoramento/parceiros", de: "Parceiros", numero: `${nParou} | ${nMenos}`, sub: "pararam | chamando menos",
      porque: [["pedidos perdidos na semana", `uns ${perdidos}`, perdidos > 0]],
      antes: () => App.semChamar?.abrir?.(cid) });
    const q = (num, titulo, corpo, botao, fn, cls) => el("button", { type: "button", class: "hq" + (cls ? " " + cls : ""), onclick: fn },
      el("span", { class: "hq-t" }, num ? el("span", { class: "hq-n", text: String(num) }) : null, titulo), ...corpo, el("span", { class: "hq-ir", text: botao + " ›" }));
    const duo = (a, ra, b, rb, clsA) => el("span", { class: "hq-duo" }, el("span", {}, el("small", { text: ra }), el("b", { class: clsA || "", text: a })), el("span", {}, el("small", { text: rb }), el("b", { text: b })));
    const aceite = [
      () => q(null, "Pedidos em horas acima do alvo", [el("b", { class: "hq-v", text: `${n1h(n.pct_acima || 0, 1)}%` }), el("span", { class: "meta", text: `associar acima de ${minH(n.alvo)}` })], "Ver o mapa", () => vAssoc("Até associar"), "aceite"),
      () => q(null, "Cancelados sem entregador", [el("b", { class: "hq-v", text: String(n.cancel_sem || 0) }), el("span", { class: "meta", text: "antes de associar" })], "Ver os cancelados",
        () => App.monitoramento?.abrirCidade(cid, { modo: "cancelamentos", dias: 7 }), "aceite"),
      () => q(null, "Atrasos por demora para associar", [el("b", { class: "hq-v", text: String(n.at_aceite || 0) }), el("span", { class: "meta", text: "mais de 10 min até associar" })], "Ver os motivos",
        () => App.monitoramento?.abrirCidade(cid, { modo: "atrasos", dias: 7, motivo: "aceite" }), "aceite")];
    const vazio2 = !Number(n.pararam) && !Number(n.comecaram), vazio3 = !apr && !Number(n.aprove);
    const quads = [
      vazio1 ? aceite[0]() : q(1, "Horários sem gente", [el("b", { class: "hq-v", text: nHorarios }), hs ? el("span", { class: "meta", text: "em 3 dias ou mais na semana" }) : "",
        el("span", { class: "meta", text: horasTxt ? `mais vezes às ${horasTxt}` : "associar acima do alvo" })], "Ver os horários", () => vAssoc("Horários sem gente"), "foco"),
      vazio2 ? aceite[1]() : q(2, "Pararam de entregar", [duo(String(n.pararam || 0), "pararam", String(n.comecaram ?? 0), "começaram"), el("span", { class: "meta", text: "nas últimas 2 semanas" })],
        n.pararam === 1 ? "Ver a ficha" : "Ver quem parou", vPararam),
      vazio3 ? aceite[2]() : q(3, "Começam a rodar", [duo(apr ? `${com} de ${apr}` : "—", "rodando", String(n.aprove || 0), "aprove"),
        el("span", { class: "meta", text: App.u.plural(n.aguardando || 0, "cadastro aguardando", "cadastros aguardando") })], "Ver os cadastros", vComecam),
      q(null, "Até associar · média", [duo(minH(n.assoc), "últimos 7 dias", minH(n.assoc_antes), "7 dias antes", Number(n.assoc) > Number(n.alvo) ? "ruim" : "")],
        "Ver o mapa", () => vAssoc("Até associar")),
      q(null, "Até associar · piores horários", [el("span", { class: "hq-horas" }, ...(n.piores || []).flatMap((p, k) => [el("span", { text: `${p.hora}h` }),
        el("b", { class: k === 0 && Number(p.assoc) > Number(n.alvo) ? "ruim" : "", text: minH(p.assoc) })]))], "Ver no mapa", () => vAssoc(vazio1 ? "Até associar" : "Horários sem gente")),
      q(null, "Ativos", [duo(String(n.ativos ?? "—"), "últimos 7 dias", String(n.ativos_antes ?? "—"), "7 dias antes"),
        el("span", { class: "meta" }, varAt != null ? el("b", { class: varAt > 0 ? "bom" : varAt < 0 ? "ruim" : "", text: `${varAt > 0 ? "+" : varAt < 0 ? "−" : ""}${Math.abs(varAt)}${pctAt != null ? ` (${pctAt > 0 ? "+" : ""}${pctAt}%)` : ""}` }) : null,
          n.por_ativo != null ? ` · ${n1h(n.por_ativo, 1)} pedidos por ativo (antes ${n1h(n.por_ativo_antes, 1)})` : "")], "Ver os entregadores", vAtivos),
      q(null, "Impacto no SLA dos entregadores", [duo(`−${n1h(impacto, 1)} pt`, "no SLA", String(ent20.length), "acima de 20%", impacto > 0 ? "ruim" : "")], "Ver no Monitoramento", vImpacto),
      q(null, "Parceiros", [duo(String(nParou), "pararam", String(nMenos), "chamando menos"), el("span", { class: "meta", text: perdidos ? `uns ${perdidos} pedidos a menos na semana` : "sem pedidos perdidos" })],
        "Ver no Monitoramento", vParceiros)];
    // o que fazer, numerado, atrás de "Detalhes"
    const passos = [
      !vazio1 && horasTxt ? [`Combinar com quem costuma rodar às ${horasTxt}.`, `Faltaram cerca de ${n1h(n.falta_simult || 1, 0)} entregadores ao mesmo tempo nesses horários.`, "Ver no Calendário", () => App.monitoramento?.abrirCalendario(cid, hoje)] : null,
      Number(n.pararam) ? [`Falar com ${n.pararam === 1 ? "quem parou" : `os ${n.pararam} que pararam`} de entregar.`, n.pararam_restricao ? `${App.u.plural(n.pararam_restricao, "parou", "pararam")} depois de uma restrição.` : "Pararam nas últimas 2 semanas.", "Ver quem parou", vPararam] : null,
      Number(n.aprove) ? [`Aprovar ${App.u.plural(n.aprove, "cadastro", "cadastros")}.`, `${App.u.plural(n.aguardando || 0, "cadastro aguardando", "cadastros aguardando")} análise${n.pedir ? `; peça uns ${n.pedir} cadastros nas próximas 2 semanas` : ""}.`, "Ver a fila", cad] : null].filter(Boolean);
    const ok = !Number(n.faltam) && !Number(n.horas_acima);
    return el("section", { class: "hoje-bloco larga hoje-entnovos" },
      el("div", { class: "hoje-cab-l" }, el("h4", { text: "Entregadores novos" }), ok ? el("span", { class: "pill ok", text: "Os entregadores dão conta" }) : null),
      el("p", { class: "meta hoje-sub", text: `${nomeCidade(cid)} · ${dataTxt}` }),
      el("div", { class: "hq-grade" }, ...quads),
      passos.length ? el("details", { class: "hoje-detalhes" }, el("summary", { text: "Detalhes" }),
        el("ol", { class: "hoje-passos" }, ...passos.map(([t, sub, b, fn], k) => el("li", {}, el("span", { class: "hq-n", text: String(k + 1) }),
          el("div", {}, el("b", { text: t }), el("small", { text: sub })), btnH(b, fn))))) : null);
  }
  function pelosNumeros() {
    const d = H.dados, cid = H.cidade, par = H.par || {};
    // 0.1.9 (pedido do usuário): só é risco quem passou de 20% das entregas atrasadas por culpa dele
    const ent = (H.ent?.lista || []).filter((x) => !feito("sla", x.chave) && Number(x.pedidos) > 0 && Number(x.at_entregador) / Number(x.pedidos) > LIM_ATRASO_ENT);
    const contato = (loja, motivo, c) => { const cc = cid === "*" ? (c || "") : cid;
      return [btnH("Criar contato", () => App.parceiroAcoes?.tarefaContato(loja, cc, motivo), true), btnH("Registrar acordo", () => App.parceiroAcoes?.registrarAcordo(loja, cc))]; };
    const ondeC = (c) => (cid === "*" && c ? `${nomeCidade(c)} · ` : "");
    // 0.1.9 (proposta A aprovada pelo usuário): parceiros numa tabela só, os que mais perderam pedidos primeiro, com filtro
    const nomesGrandes = new Set((par.parou || []).map((x) => x.cidade + "|" + x.loja));
    const diasTxt = (n) => `${n} ${Number(n) === 1 ? "dia" : "dias"}`;
    const parcs = [
      ...(par.menos || []).filter((x) => !feito("menos", x.loja)).map((x) => ({ grupo: "menos", loja: x.loja, cidade: x.cidade, media: Number(x.media_semana),
        perda: Math.max(0, Math.round(Number(x.media_semana) - Number(x.semana))), titulo: `Parceiro chamando menos: ${x.loja}`, motivo: "Verificar baixa de pedidos",
        sit: `Chamando menos · ${x.semana} na última semana${x.variacao != null ? ` (${x.variacao}%)` : ""}` })),
      ...(par.parou || []).filter((x) => !feito("grandes", x.loja)).map((x) => ({ grupo: "grandes", loja: x.loja, cidade: x.cidade, media: Number(x.media_dia) * 7,
        perda: Math.round(Number(x.media_dia) * Number(x.dias)), titulo: `Parceiro grande que parou de chamar: ${x.loja}`, motivo: "Parou de chamar", sit: `Parou há ${diasTxt(x.dias)}` })),
      ...(d.parados || []).filter((x) => !nomesGrandes.has(x.cidade + "|" + x.loja) && !feito("parados", x.loja)).map((x) => ({ grupo: "parados", loja: x.loja, cidade: x.cidade,
        media: Number(x.n28) / 4, perda: Math.round((Number(x.n28) / 28) * Number(x.dias)), titulo: `Parceiro que parou de chamar: ${x.loja}`, motivo: "Parou de chamar",
        sit: `Parou há ${diasTxt(x.dias)}` }))]
      .sort((a, b) => b.perda - a.perda || a.loja.localeCompare(b.loja));
    // 0.2.0 (pedido do usuário): os que estão subindo (voltaram a chamar ou chamando mais), os que mais ganharam primeiro
    const subindo = [
      ...(par.voltou || []).map((x) => ({ grupo: "subindo", loja: x.loja, cidade: x.cidade, media: Number(x.media_semana) || 0,
        ganho: Math.max(0, Math.round(Number(x.semana) - (Number(x.media_semana) || 0))), titulo: `Parceiro voltou a chamar: ${x.loja}`,
        sit: `Voltou depois de ${diasTxt(x.parado_dias)} parado` })),
      ...(par.mais || []).map((x) => ({ grupo: "subindo", loja: x.loja, cidade: x.cidade, media: Number(x.media_semana) || 0,
        ganho: Math.max(0, Math.round(Number(x.semana) - (Number(x.media_semana) || 0))), titulo: `Parceiro chamando mais: ${x.loja}`,
        sit: `Chamando mais · ${x.semana} na última semana${x.variacao != null ? ` (+${Math.abs(x.variacao)}%)` : ""}` }))]
      .filter((x) => !feito("subindo", x.loja)).sort((a, b) => b.ganho - a.ganho || a.loja.localeCompare(b.loja));
    // 0.10.0 (spec A1/A2): no lugar das tabelas de entregadores e de parceiros, o quadro Entregadores novos (resumo);
    // as listas ficam no Monitoramento, abertas pelos quadrados
    const linha1 = [];
    const novos = quadroNovosInicio();
    if (novos) linha1.push(novos);
    // 009z43 (pedido do usuário): as restrições em andamento da cidade
    const rest = restricoesAndamento();
    if (rest) { rest.classList.add("larga"); linha1.push(rest); }
    const parceiros = null;
    const como = comoEsta(), risco = diasRisco();
    if (risco) como.classList.add("esq"); else como.classList.add("larga");
    // 009z36 (pedido do usuário): sem a faixa de título "Pelos números"; o nome fica só para o leitor de tela
    return el("section", { class: "hoje-frente", "aria-labelledby": "hoje-num-t" },
      el("h3", { id: "hoje-num-t", class: "so-leitor", text: `Pelos números: os casos que mais pesam nos indicadores de ${nomeCidade(cid)}, com os dados do Tableau${d.ate ? " até " + App.u.dia(d.ate) : ""}` }),
      el("div", { class: "hoje-blocos" }, ...[
        novos || H.cidade === "*" ? null
          : el("section", { class: "hoje-bloco larga" }, el("p", { class: "meta hoje-vazio", text: `Ainda sem dados do Tableau para os entregadores de ${nomeCidade(cid)}.` })),
        ...linha1, parceiros, como, risco].filter(Boolean)));
  }
  // 0.1.8 (prévia aprovada pelo usuário): o tempo médio de um estabelecimento num dia escolhido (Tableau, 1 dia de atraso).
  // Fechado = uma linha com o campo; aberto = os números do dia contra o mesmo dia da semana nas 4 semanas antes e a cidade.
  const TL = { vista: undefined, cidade: undefined, pedindo: null, lojas: null, mapa: new Map(), escolha: null, dados: null, carregando: false, erro: null };
  function lojasTL() {
    if (TL.cidade === H.cidade && TL.pedindo) return TL.pedindo;
    const cid = TL.cidade = H.cidade;
    TL.pedindo = App.u.rpc("lojas_estabelecimento", { p_cidade: cid }).then((l) => {
      if (TL.cidade !== cid) return;
      TL.lojas = l; TL.mapa = new Map(l.map((x) => [cid === "*" ? `${x.loja} · ${nomeCidade(x.cidade)}` : x.loja, x]));
      const dl = $("#tl-lojas");
      if (dl) dl.replaceChildren(...[...TL.mapa.keys()].map((v) => el("option", { value: v })));
    }).catch(() => { if (TL.cidade === cid) TL.pedindo = null; });
    return TL.pedindo;
  }
  async function abrirTL(texto, dia) {
    await lojasTL();
    const x = TL.mapa.get(String(texto || "").trim())
      || [...TL.mapa.entries()].find(([k]) => k.toLowerCase() === String(texto || "").trim().toLowerCase())?.[1];
    if (!x) { TL.erro = "Escolha um estabelecimento da lista."; TL.dados = null; App.render(); return; }
    TL.escolha = x; TL.carregando = true; TL.erro = null; App.render();
    try { TL.dados = await App.u.rpc("tempo_estabelecimento", { p_cidade: x.cidade, p_loja: x.loja, p_dia: dia || null }); }
    catch (e) { TL.erro = App.u.msgErro(e); TL.dados = null; }
    TL.carregando = false; App.render();
  }
  // 0.11.3: aberto a partir de uma loja do Monitoramento
  App.tempoEstabelecimento = async (loja, cid) => {
    const mudou = H.cidade !== cid;
    Object.assign(H, { cidade: cid }); TL.vista = cid; TL.dados = null; TL.erro = null; TL.carregando = true; TL.escolha = { loja, cidade: cid };
    if (mudou) { H.ent = H.par = H.cal = null; H.em = 0; }
    location.hash = "#inicio";
    await abrirTL(loja);
    setTimeout(() => App.u.rolar?.(document.querySelector(".hoje-tl")), 300);
  };
  // Destaque do quadro (pedido do usuário): borda âmbar sempre; o selo "Novo" até 22/12/2026
  const CLS_TL = "hoje-bloco larga hoje-tl protege-foco";
  // 0.7.1 (opção B aprovada pelo usuário): as duas buscas novas juntas num cartão próprio, solto do quadro de cima, com o selo "Novo"
  function buscasNovas() {
    const novo = Date.now() < Date.parse("2026-12-28T03:00:00Z");
    return el("section", { class: "hoje-novos" + (novo ? " novo" : ""), "aria-label": "Buscas: tempo de um estabelecimento e detalhes de um entregador" },
      tempoLoja(), detalhesEntregador());
  }
  function tempoLoja() {
    if (TL.vista !== H.cidade) { TL.vista = H.cidade; TL.dados = null; TL.escolha = null; TL.erro = null; }
    const titulo = el("h4", {}, "Tempo de um estabelecimento");
    const campo = el("input", { type: "search", class: "tl-busca", list: "tl-lojas", "aria-label": "Estabelecimento",
      placeholder: "Digite o nome do estabelecimento", value: TL.escolha ? (H.cidade === "*" ? `${TL.escolha.loja} · ${nomeCidade(TL.escolha.cidade)}` : TL.escolha.loja) : "",
      onfocus: () => lojasTL(), onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); abrirTL(e.target.value); } },
      onchange: (e) => { if (TL.mapa.has(e.target.value)) abrirTL(e.target.value); } });
    const lista = el("datalist", { id: "tl-lojas" }, ...[...TL.mapa.keys()].map((v) => el("option", { value: v })));
    const erro = TL.erro ? el("p", { class: "warn-msg", role: "alert", text: TL.erro }) : null;
    const d = TL.dados;
    if (!d && !TL.carregando) return el("section", { class: CLS_TL },
      el("div", { class: "tl-fechado" },
        el("div", {}, titulo, el("p", { class: "meta hoje-sub", text: "Veja o tempo médio de uma loja num dia" })),
        el("div", { class: "tl-linha" }, campo, lista, btnH("Ver", () => abrirTL(campo.value), true))), erro);
    const fechar = btnH("Fechar", () => { TL.dados = null; TL.escolha = null; TL.erro = null; App.render(); });
    if (TL.carregando || !d) return el("section", { class: CLS_TL }, titulo,
      el("div", { class: "tl-linha" }, campo, lista, fechar), App.u.esqueleto(3));
    const cab = [titulo, el("p", { class: "meta hoje-sub", text: `${d.loja} · ${nomeCidade(d.cidade)} · os dados chegam com 1 dia de atraso: o mais recente é ontem` })];
    if (d.vazio) return el("section", { class: CLS_TL }, ...cab,
      el("div", { class: "tl-linha" }, campo, lista, fechar), el("p", { class: "meta", text: "Sem pedidos deste estabelecimento nos dados enviados." }));
    const ontem = App.u.diaChave ? App.u.diaChave(new Date(Date.now() - 864e5)) : null;
    const rotDia = (x) => { const dd = new Date(x + "T12:00:00"); const t = `${DIAS_H[dd.getDay()].slice(0, 3)} ${x.slice(8, 10)}/${x.slice(5, 7)}`; return x === ontem ? `Ontem · ${t}` : t; };
    const dias = d.dias || [], perto = dias.slice(0, 3), longe = dias.slice(3);
    const seg = el("div", { class: "seg tl-dias", role: "group", "aria-label": "Dia" },
      ...perto.map((x) => el("button", { type: "button", "aria-pressed": String(x === d.dia), onclick: () => abrirTL(campo.value, x) }, rotDia(x))),
      longe.length ? el("select", { "aria-label": "Outro dia", onchange: (e) => e.target.value && abrirTL(campo.value, e.target.value) },
        el("option", { value: "", text: "Outro dia" }), ...longe.map((x) => el("option", { value: x, selected: x === d.dia, text: rotDia(x) }))) : null);
    const min = (v) => (v == null ? "—" : `${n1h(v, 0)} min`);
    const a = d.antes || {}, semana = DIAS_H[new Date(d.dia + "T12:00:00").getDay()];
    const plural4 = semana.endsWith("o") ? `últimos ${a.dias || 4} ${semana}s` : `últimas ${a.dias || 4} ${semana}s`;
    const dif = (v, ant) => { if (v == null || ant == null || !a.dias) return null; const x = Math.round(Number(v) - Number(ant));
      return x === 0 ? el("span", { text: " · igual" }) : el("span", { class: x > 0 ? "tl-pior" : "tl-melhor", text: ` · ${x > 0 ? "+" : "−"}${Math.abs(x)} min` }); };
    const lim = d.limite || 30, pct = d.pedidos ? Math.round((d.atraso * 100) / d.pedidos) : 0;
    const pctCid = d.cidade_dia?.pedidos ? Math.round((d.cidade_dia.atraso * 100) / d.cidade_dia.pedidos) : null;
    const num = (rot, v, sub, ant, alto) => el("div", { class: "tl-n" + (alto ? " alto" : "") }, el("span", { class: "tl-r", text: rot }),
      el("b", { text: v }), el("span", { class: "tl-c" }, sub, dif(...ant)));
    const nums = el("div", { class: "tl-nums" },
      num("Tempo médio do pedido", min(d.total), "chamado até a entrega", [d.total, a.total], Number(d.total) > lim),
      num("Preparo na loja", min(d.preparo), "pedido até chamar", [d.preparo, a.preparo], a.dias && Number(d.preparo) - Number(a.preparo) >= 3),
      num("Espera na loja", min(d.espera), "entregador chegou até sair", [d.espera, a.espera], Number(d.espera) > 10),
      num("Pedidos", String(d.pedidos), `${d.atraso} acima de ${lim} min (${pct}%)${pctCid != null ? ` · cidade: ${pctCid}%` : ""}`, [], pct > (pctCid ?? 100)));
    const maxT = Math.max(lim, ...(d.horas || []).map((h) => Number(h.total) || 0));
    const horas = el("div", { class: "tl-horas" }, el("h5", { text: "Tempo médio por hora" }),
      ...(d.horas || []).map((h) => { const alto = Number(h.total) > lim;
        return el("div", { class: "tl-bar" + (alto ? " alto" : "") }, el("span", { class: "tl-h", text: `${h.hora}h` }),
          el("span", { class: "tl-t", style: `width:${Math.max(2, Math.round((Number(h.total) || 0) * 100 / maxT))}%` }),
          el("span", { class: "tl-v", text: `${min(h.total)} · ${App.u.plural ? App.u.plural(h.pedidos, "pedido", "pedidos") : h.pedidos}` })); }),
      el("p", { class: "meta", text: `Em vermelho: hora com o tempo médio acima de ${lim} min.` }));
    const piores = (d.horas || []).filter((h) => Number(h.pedidos) >= 3).sort((a, b) => Number(b.total) - Number(a.total)).slice(0, 3);
    const causa = Object.entries(d.causas || {}).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1])[0];
    const linhaDl = (k, v, cls) => [el("dt", { text: k }), el("dd", { class: cls || null, text: v })];
    const comp = el("dl", { class: "tl-comp" },
      ...linhaDl("Este dia", min(d.total)),
      ...(a.dias ? linhaDl(`Nas ${plural4.replace(/^últim[ao]s /, "")}`, min(a.total)) : linhaDl("Semanas antes", "sem dados")),
      ...linhaDl(`${nomeCidade(d.cidade)} no dia`, min(d.cidade_dia?.total)),
      ...(piores.length ? linhaDl(piores.length === 1 ? "Pior hora" : "Piores horas", piores.map((h) => `${h.hora}h · ${min(h.total)}`).join(", "), Number(piores[0].total) > lim ? "tl-pior" : null) : []),
      ...(causa ? linhaDl("De onde veio o atraso", CAUSA_H[causa[0]].toLowerCase()) : []),
      ...linhaDl("Tempo até associar", min(d.associar)));
    const resumo = `Verificar tempo de entrega: ${min(d.total)} em ${App.u.dia(d.dia)}${a.dias ? ` (${min(a.total)} nas ${plural4})` : ""}`;
    return el("section", { class: CLS_TL + " aberto" }, ...cab,
      el("div", { class: "tl-linha" }, campo, lista, seg, fechar), erro, nums,
      el("div", { class: "tl-lado" }, horas, comp),
      el("div", { class: "tl-acoes" },
        btnH("Criar tarefa de contato", () => App.parceiroAcoes?.tarefaContato(d.loja, d.cidade, resumo), true),
        btnH("Registrar acordo", () => App.parceiroAcoes?.registrarAcordo(d.loja, d.cidade)),
        btnH("Ver no Monitoramento", () => App.monitoramento?.abrirCidade ? App.monitoramento.abrirCidade(d.cidade) : (location.hash = "#monitoramento/cidade"))));
  }
  // 0.6.0 (pedido do usuário): os detalhes de um entregador, no mesmo formato do "Tempo de um estabelecimento":
  // SLA, tempo médio (no período e por dia), lojas em que mais entrega, dias da semana e horários em que roda e
  // os horários em que a cidade tem pedidos e ele quase nunca está. Tableau, 7 ou 30 dias até o último dia enviado.
  const DE = { vista: undefined, cidade: undefined, pedindo: null, mapa: new Map(), escolha: null, dados: null, dias: 30, carregando: false, erro: null };
  const rotEnt = (x, todas) => `${x.nome || "Sem nome"}${x.id ? " · " + x.id : ""}${todas ? " · " + nomeCidade(x.cidade) : ""}`;
  function entregadoresDE() {
    if (DE.cidade === H.cidade && DE.pedindo) return DE.pedindo;
    const cid = DE.cidade = H.cidade;
    DE.pedindo = App.u.rpc("lista_entregadores_tableau", { p_cidade: cid }).then((l) => {
      if (DE.cidade !== cid) return;
      DE.mapa = new Map(l.map((x) => [rotEnt(x, cid === "*"), x]));
      const dl = $("#de-entregadores");
      if (dl) dl.replaceChildren(...[...DE.mapa.keys()].map((v) => el("option", { value: v })));
    }).catch(() => { if (DE.cidade === cid) DE.pedindo = null; });
    return DE.pedindo;
  }
  async function abrirDE(texto, dias) {
    await entregadoresDE();
    const t = String(texto || "").trim().toLowerCase();
    const x = DE.mapa.get(String(texto || "").trim())
      || [...DE.mapa.entries()].find(([k, v]) => k.toLowerCase() === t || (v.id && v.id.toLowerCase() === t))?.[1]
      || (t.length >= 3 ? [...DE.mapa.entries()].filter(([k]) => k.toLowerCase().includes(t)) : []).reduce((m, [, v], i, a) => (a.length === 1 ? v : m), null);
    if (!x) { DE.erro = "Escolha um entregador da lista (nome ou ID)."; DE.dados = null; App.render(); return; }
    if (dias) DE.dias = dias;
    DE.escolha = x; DE.carregando = true; DE.erro = null; App.render();
    try { DE.dados = await App.u.rpc("detalhes_entregador", { p_cidade: x.cidade, p_chave: x.chave, p_dias: DE.dias }); }
    catch (e) { DE.erro = App.u.msgErro(e); DE.dados = null; }
    DE.carregando = false; App.render();
  }
  // junta horas seguidas: [19, 20, 21, 23] → "19h às 21h e 23h"
  function faixasHoras(hs) {
    const f = [];
    for (const h of [...hs].sort((a, b) => a - b)) { const u = f[f.length - 1]; if (u && h === u[1] + 1) u[1] = h; else f.push([h, h]); }
    const t = f.map(([a, b]) => (a === b ? `${a}h` : `${a}h às ${b}h`));
    return t.length > 1 ? `${t.slice(0, -1).join(", ")} e ${t[t.length - 1]}` : t[0] || "";
  }
  const CLS_DE = "hoje-bloco larga hoje-de protege-foco";
  function detalhesEntregador() {
    if (DE.vista !== H.cidade) { DE.vista = H.cidade; DE.dados = null; DE.escolha = null; DE.erro = null; }
    const titulo = el("h4", {}, "Detalhes de um entregador");
    const campo = el("input", { type: "search", class: "tl-busca", list: "de-entregadores", "aria-label": "Entregador",
      placeholder: "Digite o nome ou o ID do entregador", value: DE.escolha ? rotEnt(DE.escolha, H.cidade === "*") : "",
      onfocus: () => entregadoresDE(), onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); abrirDE(e.target.value); } },
      onchange: (e) => { if (DE.mapa.has(e.target.value)) abrirDE(e.target.value); } });
    const lista = el("datalist", { id: "de-entregadores" }, ...[...DE.mapa.keys()].map((v) => el("option", { value: v })));
    const erro = DE.erro ? el("p", { class: "warn-msg", role: "alert", text: DE.erro }) : null;
    const d = DE.dados;
    if (!d && !DE.carregando) return el("section", { class: CLS_DE },
      el("div", { class: "tl-fechado" },
        el("div", {}, titulo, el("p", { class: "meta hoje-sub", text: "SLA, lojas, dias e horários em que um entregador roda" })),
        el("div", { class: "tl-linha" }, campo, lista, btnH("Ver", () => abrirDE(campo.value), true))), erro);
    const fechar = btnH("Fechar", () => { DE.dados = null; DE.escolha = null; DE.erro = null; App.render(); });
    if (DE.carregando || !d) return el("section", { class: CLS_DE }, titulo,
      el("div", { class: "tl-linha" }, campo, lista, fechar), App.u.esqueleto(3));
    const ddmm = (x) => `${x.slice(8, 10)}/${x.slice(5, 7)}`;
    const cab = [titulo, el("p", { class: "meta hoje-sub", text: `${d.nome || "Sem nome"}${d.id ? " · ID " + d.id : ""} · ${nomeCidade(d.cidade)}${d.de ? ` · de ${ddmm(d.de)} a ${ddmm(d.ate)}` : ""} · os dados chegam com 1 dia de atraso` })];
    const seg = el("div", { class: "seg tl-dias", role: "group", "aria-label": "Período" },
      ...[[7, "7 dias"], [30, "30 dias"]].map(([n, t]) => el("button", { type: "button", "aria-pressed": String(DE.dias === n), onclick: () => abrirDE(campo.value, n) }, t)));
    if (d.vazio || !d.pedidos) return el("section", { class: CLS_DE }, ...cab,
      el("div", { class: "tl-linha" }, campo, lista, seg, fechar), erro,
      el("p", { class: "meta", text: `Sem entregas deste entregador nos últimos ${DE.dias} dias dos dados enviados.` }));
    const lim = d.limite || 30, min = (v) => (v == null ? "—" : `${n1h(v, 0)} min`);
    const sla = (p, a) => (p ? Math.round(1000 - (a * 1000) / p) / 10 : null);
    const s = sla(d.pedidos, d.atraso), sCid = sla(d.cidade_periodo?.pedidos, d.cidade_periodo?.atraso), sAnt = sla(d.antes?.pedidos, d.antes?.atraso);
    const pct = (v) => (v == null ? "—" : `${n1h(v, 1)}%`);
    const num = (rot, v, sub, alto) => el("div", { class: "tl-n" + (alto ? " alto" : "") }, el("span", { class: "tl-r", text: rot }), el("b", { text: v }), el("span", { class: "tl-c", text: sub }));
    const mediaDia = d.dias ? Math.round(d.pedidos / d.dias) : 0;
    const nums = el("div", { class: "tl-nums" },
      num("SLA", pct(s), `entregas em até ${lim} min · cidade: ${pct(sCid)}${sAnt != null ? ` · antes: ${pct(sAnt)}` : ""}`, sCid != null && s < sCid),
      num("Tempo médio", min(d.total), `chamado até a entrega · cidade: ${min(d.cidade_periodo?.total)}`, Number(d.total) > lim),
      num("Entregas", String(d.pedidos), `em ${App.u.plural(d.dias, "dia", "dias")} · cerca de ${mediaDia} por dia que rodou`),
      num("Atrasos por culpa dele", String(d.at_entregador), `${d.pedidos ? Math.round((d.at_entregador * 100) / d.pedidos) : 0}% das entregas · ${d.atraso} acima de ${lim} min no total`, d.pedidos && d.at_entregador / d.pedidos > 0.2));
    // Horários: as horas em que a cidade tem pedidos; "quase nunca" = hora com 4% ou mais dos pedidos da cidade em que ele rodou
    // em menos de 1 a cada 10 dias que trabalhou
    const H2 = d.horas || [], maxP = Math.max(1, ...H2.map((h) => h.pedidos));
    const forte = H2.filter((h) => h.pedidos >= maxP * 0.5).map((h) => h.hora);
    const ausente = H2.filter((h) => Number(h.cidade_pct) >= 4 && h.dias < Math.max(1, d.dias * 0.1)).map((h) => h.hora);
    const horas = el("div", { class: "tl-horas" }, el("h5", { text: "Entregas por hora" }),
      ...H2.map((h) => { const aus = ausente.includes(h.hora);
        return el("div", { class: "tl-bar" + (aus ? " de-aus" : "") }, el("span", { class: "tl-h", text: `${h.hora}h` }),
          el("span", { class: "tl-t", style: `width:${h.pedidos ? Math.max(2, Math.round((h.pedidos * 100) / maxP)) : 0}%` }),
          el("span", { class: "tl-v", text: h.pedidos ? `${App.u.plural(h.pedidos, "entrega", "entregas")} · ${App.u.plural(h.dias, "dia", "dias")}` : (aus ? `não roda · cidade ${n1h(h.cidade_pct, 0)}%` : "—") })); }),
      el("p", { class: "meta", text: "Marcado: hora em que a cidade tem pedidos (4% ou mais do dia) e ele quase nunca está." }));
    const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
    const sem = d.semana || [], fds = sem.filter((x) => x.dow === 0 || x.dow === 6);
    const fdsRod = fds.reduce((a, x) => a + x.rodou, 0), fdsPos = fds.reduce((a, x) => a + x.possiveis, 0);
    const fdsTxt = !fdsPos ? null : fdsRod === 0 ? "Não roda no fim de semana" : fdsRod >= fdsPos * 0.6 ? "Roda no fim de semana" : "Roda às vezes no fim de semana";
    const dl = (k, v, cls) => [el("dt", { text: k }), el("dd", { class: cls || null, text: v })];
    const dias = el("div", { class: "de-col" }, el("h5", { text: "Dias da semana" }),
      el("dl", { class: "tl-comp" }, ...sem.flatMap((x) => dl(SEMANA[x.dow], x.possiveis ? `${x.rodou} de ${x.possiveis}${x.pedidos ? ` · ${x.pedidos} entr.` : ""}` : "—", x.rodou ? null : "de-zero"))),
      el("dl", { class: "tl-comp" },
        ...(fdsTxt ? dl("Fim de semana", fdsTxt) : []),
        ...(forte.length ? dl("Mais entrega", faixasHoras(forte)) : []),
        ...dl("Quase nunca está", ausente.length ? faixasHoras(ausente) : "nenhum horário forte da cidade", ausente.length ? "tl-pior" : null)));
    const lojas = el("div", { class: "de-col" }, el("h5", { text: "Lojas em que mais entrega" }),
      (d.lojas || []).length ? el("dl", { class: "tl-comp" }, ...d.lojas.flatMap((l) => dl(l.loja, `${l.pedidos} · ${min(l.total)}`, Number(l.total) > lim ? "tl-pior" : null)))
        : el("p", { class: "meta", text: "As lojas aparecem a partir dos próximos envios do Tableau." }));
    const pd = (d.por_dia || []).slice(0, 14), maxT = Math.max(lim, ...pd.map((x) => Number(x.total) || 0));
    const porDia = el("div", { class: "tl-horas" }, el("h5", { text: "Tempo médio por dia" }),
      ...pd.map((x) => { const alto = Number(x.total) > lim, dd = new Date(x.dia + "T12:00:00");
        return el("div", { class: "tl-bar de-dia" + (alto ? " alto" : "") }, el("span", { class: "tl-h", text: `${SEMANA[dd.getDay()]} ${ddmm(x.dia)}` }),
          el("span", { class: "tl-t", style: `width:${Math.max(2, Math.round(((Number(x.total) || 0) * 100) / maxT))}%` }),
          el("span", { class: "tl-v", text: `${min(x.total)} · ${App.u.plural(x.pedidos, "entrega", "entregas")}` })); }),
      el("p", { class: "meta", text: `Em vermelho: dia com o tempo médio acima de ${lim} min.` }));
    return el("section", { class: CLS_DE + " aberto" }, ...cab,
      el("div", { class: "tl-linha" }, campo, lista, seg, fechar), erro, nums,
      el("div", { class: "de-grade" }, horas, dias, porDia, lojas),
      el("div", { class: "tl-acoes" },
        d.id ? btnH("Ver a ficha", () => App.abrirFicha?.(d.id), true) : null,
        copiarId(d.id),
        btnH("Ver no Monitoramento", () => { location.hash = "#monitoramento/entregadores"; })));
  }
  // 009z43 (pedido do usuário): restrições em andamento na cidade (Todas = todas), até 5; primeiro as com tratativa pendente,
  // depois as que terminam antes. Gerar mensagem e Copiar ID em todas; Resolver só com tratativa pendente
  // (marca a tratativa como resolvida; a restrição continua até o fim do prazo)
  // 0.1.3 (proposta C aprovada pelo usuário): abas "Em andamento | Preventiva". A preventiva não tem prazo: fica até o entregador
  // falar com o responsável da cidade, que libera ("O que foi conversado"). Sugeridos = piores tempos sem restrição agora.
  const ativasH = () => (H.rest || []).filter((b) => b.situacao === "bloqueado" && !b.leve && (H.cidade === "*" || b.cidade === H.cidade));
  const comRestricao = (id) => !!id && (H.rest || []).some((b) => (b.situacao === "bloqueado" || b.situacao === "encerramento") && String(b.id_app).toLowerCase() === String(id).toLowerCase());
  const obsSla = (x) => `${x.at_entregador} ${x.at_entregador === 1 ? "atraso" : "atrasos"} por culpa do entregador em ${x.pedidos} entregas nos últimos 7 dias (−${n1h(x.impacto_cidade, 1)} pt no SLA).`;
  function escolherPreventiva(x) {
    H.prev = { id: x.id || "", obs: obsSla(x), cidade: x.cidade || (H.cidade !== "*" ? H.cidade : null), chave: x.chave };
    H.restAba = "prev"; App.render();
    contatoDe(H.prev.cidade);
    requestAnimationFrame(() => document.querySelector(".hoje-rest")?.scrollIntoView?.({ block: "nearest" }));
  }
  // 0.10.0: o Monitoramento › Entregadores manda para a restrição preventiva da tela inicial
  App.preventivaNoInicio = (x) => { H.prev = { id: x.id || "", obs: x.pedidos ? obsSla(x) : "", cidade: x.cidade || null, chave: x.chave || x.id };
    H.restAba = "prev"; if (x.cidade && x.cidade !== H.cidade) { H.cidade = x.cidade; H.em = 0; } location.hash = "#inicio";
    contatoDe(H.prev.cidade); setTimeout(() => document.querySelector(".hoje-rest")?.scrollIntoView?.({ block: "nearest" }), 400); };
  function botaoPreventiva(x) {
    if (!staffBloq() || !x.id) return null;
    if (comRestricao(x.id)) return el("span", { class: "tag hoje-com-rest", text: "Com restrição" });
    return el("button", { class: "btn small", type: "button", "aria-pressed": String(H.prev?.chave === x.chave), onclick: () => escolherPreventiva(x) }, "Restrição preventiva");
  }
  async function contatoDe(cid) {
    if (!cid || cid === "*" || cid in H.contatos) return;
    H.contatos[cid] = undefined;
    // null = a cidade não tem responsável; false = não deu para saber (o banco confere de novo ao registrar)
    try { H.contatos[cid] = await App.u.rpc("contato_da_cidade", { p_cidade: cid }); } catch { H.contatos[cid] = false; }
    App.render();
  }
  async function registrarPreventiva(btn) {
    const P = H.prev; if (!P?.id?.trim()) return App.u.toast("Preencha o ID do entregador.");
    btn.disabled = true;
    try {
      const r = await App.u.rpc("registrar_restricao_preventiva", { p_id_app: P.id.trim(), p_cidade: P.cidade || null, p_observacao: P.obs || null });
      App.u.toast(`Restrição preventiva registrada (${r.ocorrencia}ª vez). Termina quando o entregador falar com ${r.responsavel?.nome || "o responsável"}, que recebe a tratativa.`);
      H.prev = null; H.em = 0;
      const b = r.bloqueio && App.bloqueios?.aplicarSigilo ? await App.bloqueios.aplicarSigilo(r.bloqueio, !!P.sigilo) : r.bloqueio;   // 0.8.1
      if (b && App.bloqueios?.gerarMensagem) App.bloqueios.gerarMensagem(b);
      App.carregar();
    } catch (e) { btn.disabled = false; App.u.toast(App.u.msgErro(e)); }
  }
  async function liberarPreventiva(b, txt, btn) {
    if (!txt.trim()) return App.u.toast("Escreva o que foi conversado com o entregador.");
    btn.disabled = true;
    try { await App.u.rpc("liberar_bloqueio", { p_bloqueio: b.id, p_motivo: txt.trim() }); H.liberando = null; H.em = 0; App.u.toast("Restrição preventiva liberada."); App.carregar(); }
    catch (e) { btn.disabled = false; App.u.toast(App.u.msgErro(e)); }
  }
  // 0.10.0 (spec A4): filtros com o número (Tratativa pendente · Preventiva · Terminam hoje · Todas), uma linha por
  // restrição com a situação, um botão principal e Ações; os sugeridos para preventiva e o "o que fazer" atrás de Detalhes.
  function restricoesAndamento() {
    const cid = H.cidade, todas = cid === "*", staff = staffBloq();
    const pend = (b) => !!(b.tarefa && b.tarefa.status === "pendente" && b.tarefa.tipo !== "completar_dados");
    const ativas = ativasH();
    const hojeK = App.u.diaChave(new Date());
    const diasDe = (iso) => Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
    const FIL = { tratativa: ["Tratativa pendente", (b) => !b.preventiva && pend(b)], prev: ["Preventiva", (b) => !!b.preventiva],
      hoje: ["Terminam hoje", (b) => !b.preventiva && b.fim && App.u.diaChave(b.fim) === hojeK], todas: ["Todas", () => true] };
    const conta = Object.fromEntries(Object.entries(FIL).map(([k, [, fn]]) => [k, ativas.filter(fn).length]));
    if (!ativas.length && !staff) return null;
    if (H.restAba === "andamento") H.restAba = null;
    const aba = H.restAba && FIL[H.restAba] ? H.restAba : conta.tratativa ? "tratativa" : conta.prev ? "prev" : "todas";
    const l = ativas.filter(FIL[aba][1]).sort((x, y) => (pend(y) - pend(x)) || String(x.fim || "9").localeCompare(String(y.fim || "9")) || String(x.inicio).localeCompare(String(y.inicio)));
    const quando = (iso) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: App.u.FUSO });
    const linha = (b) => {
      const p = pend(b), lib = H.liberando === b.id;
      const parada = b.preventiva ? diasDe(b.inicio) : 0;
      const pill = b.preventiva ? (parada >= 2 ? ["bad", `parada há ${parada} dias`] : ["warn", "preventiva"])
        : p ? ["warn", "tratativa pendente"] : b.fim && App.u.diaChave(b.fim) === hojeK ? ["ok", "termina hoje"] : null;
      const det = b.preventiva
        ? [todas ? b.cidade : null, `${App.bloqueios?.aguardando ? App.bloqueios.aguardando(b) : "aguardando contato"} · desde ${quando(b.inicio)}`].filter(Boolean).join(" · ")
        : [todas ? b.cidade : null, (b.infracao || "").replace(/\s*\(aviso\)\s*$/i, ""), b.ocorrencia ? `${b.ocorrencia}ª vez` : null, b.fim ? "termina " + quando(b.fim) : null].filter(Boolean).join(" · ");
      const msg = () => (p && !b.preventiva ? App.bloqueios.mensagemTratativa(b, b.tarefa) : App.bloqueios.gerarMensagem(b));
      const principal = b.preventiva
        ? (staff && !lib ? btnH("Liberar", () => { H.liberando = b.id; App.render(); requestAnimationFrame(() => document.querySelector(".hoje-lib-txt")?.focus()); }, true) : null)
        : p && App.bloqueios?.concluir ? el("span", { class: "hoje-feito" }, btnH("Resolver", async (e) => { if (await App.bloqueios.concluir(b.tarefa.id, "", e.currentTarget)) { H.em = 0; App.carregar(); } }, true))
        : App.bloqueios ? btnH("Gerar mensagem", msg, true) : null;
      const campo = lib ? el("input", { type: "text", class: "hoje-lib-txt", maxlength: "300", "aria-label": "O que foi conversado", placeholder: "Ex.: falou comigo e vai aceitar pedidos mais perto" }) : null;
      return el("li", { class: "hoje-rl" + (lib ? " aberta" : "") },
        el("div", { class: "hoje-rl-corpo" }, el("b", { class: "hoje-nm", text: b.nome || "ID " + b.id_app }), App.bloqueios?.etiquetaSigilo?.(b) || null,
          el("span", { class: "meta hoje-det", text: det })),
        pill ? el("span", { class: "pill " + pill[0], text: pill[1] }) : el("span"),
        el("span", { class: "hoje-rl-acoes" }, principal,
          menuAcoes(b.nome || b.id_app, [
            App.bloqueios && (b.preventiva || p) ? ["Gerar mensagem", msg] : null,
            ["Copiar ID", () => App.copiarId?.(b.id_app)],
            ["Ver a ficha", () => App.abrirFicha?.(b.id_app)],
            App.bloqueios?.marcarSigilo && !b.leve && (!b.sigilo || b.pode_tirar_sigilo) ? [b.sigilo ? "Entregador já pode saber" : "Entregador não pode saber ainda", (e) => App.bloqueios.marcarSigilo(b, !b.sigilo, e?.currentTarget, () => { H.em = 0; App.carregar(); })] : null,
            ["Ver no Histórico", () => App.bloqueios?.abrirAtivos?.(b.cidade, aba)]])),
        lib ? el("div", { class: "hoje-lib protege-foco" }, el("label", {}, "O que foi conversado", campo),
          el("div", { class: "hoje-acoes" }, btnH("Cancelar", () => { H.liberando = null; App.render(); }), btnH("Confirmar", (e) => liberarPreventiva(b, campo.value, e.currentTarget), true))) : null);
    };
    const fils = el("div", { class: "hoje-fils hoje-seg", role: "group", "aria-label": "Mostrar" },
      ...Object.entries(FIL).filter(([k]) => k === "todas" || k === "prev" || conta[k]).map(([k, [t]]) =>
        el("button", { type: "button", class: "hoje-fil", "aria-pressed": String(aba === k), onclick: () => { H.restAba = k; App.render(); } }, t, el("span", { class: "hoje-fil-n n", text: String(conta[k]) }))));
    const corpo = [l.length ? el("ul", { class: "hoje-rls" }, l.slice(0, 5).map(linha))
      : el("p", { class: "meta hoje-vazio", text: aba === "prev" ? "Nenhuma restrição preventiva ativa." : `Nenhuma restrição neste filtro em ${nomeCidade(cid)} agora.` })];
    if (aba === "prev" && staff) corpo.push(...formPreventiva());
    // o que fazer, numerado
    const nPend = conta.tratativa, paradas = ativas.filter((b) => b.preventiva && diasDe(b.inicio) >= 2);
    const maisAntiga = ativas.filter((b) => !b.preventiva && pend(b)).sort((x, y) => String(x.inicio).localeCompare(String(y.inicio)))[0];
    const passos = [
      nPend ? [`Resolver ${App.u.plural(nPend, "tratativa pendente", "tratativas pendentes")}.`, maisAntiga ? `A mais antiga é de ${quando(maisAntiga.inicio)}.` : ""] : null,
      paradas.length ? [`Falar com ${paradas[0].nome || "ID " + paradas[0].id_app}${paradas.length > 1 ? ` e mais ${paradas.length - 1}` : ""}: preventiva aguardando contato há ${diasDe(paradas[0].inicio)} dias.`, "Depois da conversa, use Liberar e escreva o que foi conversado."] : null,
      conta.hoje ? [`${App.u.plural(conta.hoje, "restrição termina", "restrições terminam")} hoje.`, "Gere a mensagem de liberação quando o prazo acabar."] : null].filter(Boolean);
    return el("section", { class: "hoje-bloco hoje-rest" },
      el("div", { class: "hoje-cab-l hoje-cab-sp" }, el("h4", { text: "Restrições em andamento" }),
        el("button", { type: "button", class: "btn small link", onclick: () => App.bloqueios?.abrirAtivos?.(todas ? "" : cid, aba === "prev" ? "preventiva" : aba === "tratativa" ? "tratativa" : aba === "hoje" ? "hoje" : "todas") },
          `Ver todas (${todas ? "todas as cidades" : nomeCidade(cid)}) ›`)),
      el("p", { class: "meta hoje-sub", text: `${todas ? "todas as cidades" : nomeCidade(cid)} · ${App.u.plural(ativas.length, "restrição ativa", "restrições ativas")}` }),
      fils, ...corpo,
      passos.length ? el("details", { class: "hoje-detalhes" }, el("summary", { text: "Detalhes" }),
        el("ol", { class: "hoje-passos" }, ...passos.map(([t, sub], k) => el("li", {}, el("span", { class: "hq-n", text: String(k + 1) }),
          el("div", {}, el("b", { text: t }), sub ? el("small", { text: sub }) : null), el("span"))))) : null);
  }
  function formPreventiva() {
    // os 3 piores tempos + quem passa de 30% das entregas atrasadas por culpa dele (pedido do usuário), sem restrição agora
    const pct = (x) => Number(x.pedidos) > 0 ? Number(x.at_entregador) / Number(x.pedidos) : 0;
    const livres = (H.ent?.lista || []).filter((x) => x.id && !comRestricao(x.id));
    const sug = [...new Set([...livres.slice(0, 3), ...livres.filter((x) => pct(x) > LIM_ATRASO_PREV)])].slice(0, 8);
    const P = H.prev, cidF = P?.cidade || (H.cidade !== "*" ? H.cidade : null);
    if (cidF) contatoDe(cidF);
    const resp = cidF ? H.contatos[cidF] : undefined;
    const out = [el("p", { class: "hoje-sub-h", text: "Sugeridos: piores tempos e acima de 20% de atrasos nos últimos 7 dias, sem restrição agora" }),
      sug.length ? el("div", { class: "hoje-chips" }, sug.map((x) => el("button", { type: "button", class: "chip", "aria-pressed": String(P?.chave === x.chave),
        onclick: () => escolherPreventiva(x) }, x.nome || "ID " + x.id, " ", el("span", { class: "hoje-imp", text: pct(x) > LIM_ATRASO_PREV
          ? `${Math.round(pct(x) * 100)}% atrasos · −${n1h(x.impacto_cidade, 1)} pt` : `−${n1h(x.impacto_cidade, 1)} pt` }))))
        : el("p", { class: "meta", text: "Ninguém nos piores tempos sem restrição agora." })];
    if (cidF && resp === null) {
      out.push(el("div", { class: "hoje-aviso-resp" }, el("p", { text: `${nomeCidade(cidF)} ainda não tem responsável. A restrição preventiva precisa de alguém para o entregador procurar.` }),
        App.pedirCidades ? btnH("Pedir para ser responsável", () => App.pedirCidades(), true) : null));
      return out;
    }
    if (!P) { out.push(el("p", { class: "meta", text: "Escolha um entregador (aqui ou na lista do SLA) para abrir o formulário." }),
      btnH("Digitar um ID", () => { H.prev = { id: "", obs: "", cidade: H.cidade !== "*" ? H.cidade : null }; App.render(); requestAnimationFrame(() => document.querySelector(".hoje-prev-id")?.focus()); })); return out; }
    const id = el("input", { class: "hoje-prev-id", value: P.id, autocomplete: "off", oninput: (e) => (P.id = e.target.value) });
    const obs = el("textarea", { rows: "2", maxlength: "600", oninput: (e) => (P.obs = e.target.value) }); obs.value = P.obs || "";
    const nomeResp = resp?.nome;
    out.push(el("div", { class: "hoje-prev-form protege-foco" },
      el("label", {}, "ID do entregador", id), el("label", {}, "Observação (vai junto no registro)", obs),
      App.bloqueios?.caixaSigilo ? App.bloqueios.caixaSigilo("hoje-prev-sigilo", !!H.prev?.sigilo, (e) => { if (H.prev) H.prev.sigilo = e.target.checked; }) : null,
      el("p", { class: "hoje-prev-sem" }, cidF
        ? `Sem prazo: termina quando o entregador falar com ${nomeResp || "o responsável"}, responsável por ${nomeCidade(cidF)}.`
        : "Sem prazo: termina quando o entregador falar com o responsável da cidade dele."),
      el("div", { class: "hoje-acoes hoje-prev-bts" }, btnH("Cancelar", () => { H.prev = null; App.render(); }),
        btnH("Registrar restrição preventiva", (e) => registrarPreventiva(e.currentTarget), true))));
    return out;
  }
  // 009z39 (pedido do usuário): os próximos dias do Calendário da cidade; vem por último, depois de Como a cidade está
  // 009z41 (pedido do usuário): só a semana (7 dias, com o nível escrito e os ícones dentro de cada dia), o porquê de cada dia
  // de risco e uma linha com a semana que vem, para o quadro ficar da altura de Como a cidade está
  const NIVEL_SEM = { 1: ["de atenção", "de atenção"], 2: ["alto", "altos"], 3: ["crítico", "críticos"], 4: ["extremo", "extremos"] };
  // 0.10.1: entregadores dedicados (combinado fixo toda semana), como o planejamento: quem e em que horário
  const nDed = (dia) => (H.ded?.dias || []).find((d) => d.dia === dia)?.ids?.length || 0;
  const plDed = (n) => (n ? App.u.plural(n, "entregador dedicado", "entregadores dedicados") : "sem dedicado");
  function dedicadosSemana(dias) {
    const l = H.ded?.dedicados || [];
    if (!l.length) return null;
    const DS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
    const sem = dias.filter((x) => !nDed(x.dia)).map((x) => DS[new Date(x.dia + "T12:00:00").getDay()]);
    return el("div", { class: "pd-ded" }, el("div", { class: "pd-ded-cab" }, App.ic("entregador"), "Dedicados nesta semana"),
      el("ul", { class: "wk-comb" }, l.map((d) => el("li", {},
        el("span", {}, el("b", { text: d.nome || d.id_app }), H.cidade === "*" ? el("span", { class: "meta", text: " · " + nomeCidade(d.cidade) }) : null,
          el("br"), el("span", { class: "meta", text: App.bloqueios?.diasDed ? App.bloqueios.diasDed(d.dias) : "" })),
        el("span", { class: "wk-comb-h", text: App.bloqueios?.turnosDed ? App.bloqueios.turnosDed(d.turnos) : "" }),
        el("span", { class: "etq etq-verde" }, App.ic("entregador"), "dedicado")))),
      sem.length ? el("p", { class: "meta", style: "margin:6px 0 0", text: `${cap1(sem.join(", ").replace(/, ([^,]*)$/, " e $1"))} sem dedicado.` }) : null);
  }
  const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function diasRisco() {
    const hoje = App.u.diaChave(new Date()), vistos = new Set();
    const todos = [...(H.cal?.dias || []), ...(H.calProx?.dias || [])].filter((x) => x.dia >= hoje && !vistos.has(x.dia) && vistos.add(x.dia))
      .sort((a, b) => (a.dia < b.dia ? -1 : 1));
    const dias = todos.slice(0, 7), prox = todos.slice(7, 14);
    if (!dias.length) return null;
    const marcas = (x) => App.monitoramento?.marcasDia ? App.monitoramento.marcasDia(x).filter(([k]) => k !== "tarefa") : [];
    const abrir = (dia) => App.monitoramento?.abrirCalendario ? App.monitoramento.abrirCalendario(H.cidade, dia) : (location.hash = "#calendario/mes");
    const nomeDia = (x) => { const t = new Date(x.dia + "T12:00:00"); return `${DIAS_H[t.getDay()].slice(0, 3)} ${App.u.dia(x.dia).slice(0, 5)}`; };
    const maiusc = (s) => s.replace(/^./, (c) => c.toUpperCase());
    const porque = (x) => { const mk = marcas(x).filter(([k]) => k !== "alerta").map(([, t]) => t);
      return mk.length ? maiusc(mk.join(", ")) + (x.feriado ? ` (${x.feriado})` : "") + "." : "Vários pontos pequenos somados."; };
    const risco = dias.filter((x) => x.nivel >= 1);
    let semana = null;
    if (prox.length) {
      const grupos = [4, 3, 2, 1].map((nv) => [nv, prox.filter((x) => (x.nivel || 0) === nv)]).filter(([, l]) => l.length);
      semana = el("p", { class: "pd-prox" }, el("b", { text: "Semana que vem: " }), grupos.length
        ? grupos.map(([nv, l]) => `${l.length} ${l.length === 1 ? "dia" : "dias"} ${NIVEL_SEM[nv][l.length === 1 ? 0 : 1]} (${l.map(nomeDia).join(", ")})`).join(" e ") + "."
        : "nenhum dia de risco por enquanto.");
    }
    return el("section", { class: "hoje-bloco hoje-risco" }, el("h4", { text: "Próximos dias de risco" }),
      el("p", { class: "meta hoje-sub", text: H.cidade === "*" ? "esta semana no Calendário de todas as cidades" : `esta semana no Calendário de ${nomeCidade(H.cidade)}` }),
      el("div", { class: "prox-dias" }, dias.map((x) => {
        const t = new Date(x.dia + "T12:00:00"), mk = marcas(x), nv = x.nivel || 0;
        return el("button", { type: "button", class: `pd f${nv}${x.dia === hoje ? " hoje" : ""}`, onclick: () => abrir(x.dia),
          title: `${nomeDia(x)}: ${NIVEL_H[nv]}${mk.length ? " · " + mk.map(([, t2]) => t2).join(", ") : ""}`,
          "aria-label": `${DIAS_H[t.getDay()]} ${App.u.dia(x.dia).slice(0, 5)}: ${NIVEL_H[nv]}${mk.length ? ", " + mk.map(([, t2]) => t2).join(", ") : ""}` },
          el("span", { class: "sem", text: x.dia === hoje ? "hoje" : DIAS_H[t.getDay()].slice(0, 3) }), el("span", { class: "num", text: String(t.getDate()) }),
          el("span", { class: "niv", text: NIVEL_H[nv] }),
          el("span", { class: "ics", "aria-hidden": "true" }, ...mk.slice(0, 3).map(([k]) => App.ic(k)), mk.length > 3 ? el("small", { text: "+" + (mk.length - 3) }) : null),
          H.ded?.dedicados?.length ? el("span", { class: "ded", title: plDed(nDed(x.dia)) }, nDed(x.dia) ? [App.ic("entregador"), String(nDed(x.dia))] : []) : null);
      })),
      risco.length ? el("ul", { class: "pd-lista" }, risco.map((x) => el("li", {},
        el("span", { class: `pd-tag t${x.nivel}`, text: maiusc(NIVEL_H[x.nivel]) }),
        el("span", {}, el("b", { text: maiusc(nomeDia(x)) }), el("span", { class: "pd-porque", text: porque(x) })))))
        : el("p", { class: "meta hoje-vazio", text: "Nenhum dia de risco nesta semana." }),
      semana,
      dedicadosSemana(dias),
      el("div", { class: "pd-pe" },
        el("span", { class: "pd-leg" }, NIVEL_H.map((n, i) => el("span", {}, el("i", { class: "f" + i }), n)),
          H.ded?.dedicados?.length ? el("span", {}, App.ic("entregador"), "dedicados no dia") : null),
        el("button", { type: "button", class: "btn link small", onclick: () => abrir(null) }, "Ver no Calendário")));
  }
  // 009z36c (pedido do usuário): distância da meta do mês, logo abaixo das cidades
  const MESES_H = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  // soma dias que já têm dados inteiros (a conta do banco: sla = 100 − atrasos/entregas, canc = cancelados/(entregas + cancelados))
  function somaDias(ds) {
    if (!ds.length) return null;
    let ent = 0, atr = 0, canc = 0, ass = 0, assN = 0;
    for (const d of ds) { const p = Number(d.pedidos); ent += p; atr += (100 - Number(d.sla ?? 100)) / 100 * p;
      const c = Number(d.canc_pct || 0); canc += c >= 100 ? 0 : (c * p) / (100 - c);
      if (d.assoc != null) { ass += Number(d.assoc) * p; assN += p; } }
    return { dias: ds.length, ent, atr, canc, sla: 100 - (atr * 100) / ent, cpct: (canc * 100) / (ent + canc), assoc: assN ? ass / assN : null, ate: ds[ds.length - 1].dia, de: ds[0].dia };
  }
  const comDados = (d) => !d.futuro && Number(d.pedidos) > 0;
  const diasDoMes = (cal) => (cal?.dias || []).filter((d) => String(d.dia).slice(0, 7) === String(cal.mes).slice(0, 7));
  const isoMais = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return App.u.diaChave(d); };
  const segundaDe = (iso) => isoMais(iso, -((new Date(iso + "T12:00:00").getDay() + 6) % 7));
  const nDiasMes = (iso) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), 0).getDate();

  // 0.11.3 (pedido do usuário): a meta pode ser vista por mês ou por semana (segunda a domingo). A semana usa as mesmas
  // porcentagens do mês; a meta de entregas é a parte dos 7 dias. Sem nenhum dia com dados na semana (segunda-feira, porque
  // os dados chegam com 1 dia de atraso), mostra a semana que acabou de fechar. A escolha fica guardada no navegador.
  const MT = { periodo: localStorage.getItem("comunique-meta-periodo") === "semana" ? "semana" : "mes", cals: {} };
  // os dias do mês do calendário + os do mês vizinho, buscado só quando a semana passa de um mês para o outro
  function semanaMeta(cal, cid) {
    const hoje = App.u.diaChave(new Date()), dias = diasDoMes(cal);
    let ini = segundaDe(hoje);
    if (!dias.some((d) => comDados(d) && d.dia >= ini) && !(ini.slice(0, 7) < hoje.slice(0, 7))) ini = isoMais(ini, -7);
    const montar = (de) => { const fim = isoMais(de, 6), falta = [de, fim].map((x) => x.slice(0, 7)).find((m) => m !== String(cal.mes).slice(0, 7));
      if (!falta) return { de, fim, dias: dias.filter((d) => d.dia >= de && d.dia <= fim) };
      const viz = MT.cals[cid + "|" + falta];
      return { de, fim, falta, viz, dias: [...diasDoMes(viz), ...dias].filter((d) => d.dia >= de && d.dia <= fim).sort((x, y) => (x.dia < y.dia ? -1 : 1)) }; };
    let r = montar(ini);
    // a semana começou no mês passado e ainda não tem dados: volta uma
    if (!r.dias.some(comDados) && !(r.falta && !r.viz) && ini === segundaDe(hoje)) r = montar(isoMais(ini, -7));
    return r;
  }
  async function buscarVizinho(cid, mes) {
    const k = cid + "|" + mes;
    if (k in MT.cals) return;
    MT.cals[k] = null;
    try { MT.cals[k] = await App.u.rpc("monitor_calendario", { p_cidade: cid, p_mes: mes + "-01" }); } catch (e) { console.warn("Meta da semana:", e); MT.cals[k] = { mes: mes + "-01", dias: [] }; }
    App.render();
  }
  // os números e as metas do período: { m (soma), metas, de, fim, dias com dados, total de dias, vizinho a buscar }
  function periodoMeta(cal, cid) {
    const doMes = diasDoMes(cal), semana = MT.periodo === "semana";
    const w = semana ? semanaMeta(cal, cid) : null;
    const todos = semana ? w.dias : doMes;
    const ds = todos.filter(comDados), m = somaDias(ds);
    const metaDe = (campo) => { const l = todos.map((d) => d[campo]).filter((v) => v != null).map(Number); return l.length ? l.reduce((x, y) => x + y, 0) / l.length : null; };
    // num mês todos os dias têm a mesma meta; na semana que passa de um mês para o outro, a média dos dias
    let ent = null;
    if (semana) { const porMes = {}; for (const d of [...todos]) if (d.meta_entregas != null) porMes[d.dia.slice(0, 7)] = Number(d.meta_entregas);
      const l = Array.from({ length: 7 }, (_, i) => isoMais(w.de, i)).map((x) => (porMes[x.slice(0, 7)] ?? Object.values(porMes)[0] ?? null)).map((v, i) => (v == null ? null : v / nDiasMes(isoMais(w.de, i))));
      ent = l.some((v) => v == null) ? null : Math.round(l.reduce((x, y) => x + y, 0)); }
    else { const x = doMes.find((d) => d.meta_entregas != null); ent = x ? Number(x.meta_entregas) : null; }
    const de = semana ? w.de : String(cal.mes).slice(0, 7) + "-01", total = semana ? 7 : nDiasMes(de);
    return { semana, ds, m, meta_tempo: metaDe("meta_tempo"), meta_canc: metaDe("meta_canc"), meta_entregas: ent, meta_cidade: todos.some((d) => d.meta_cidade), de, fim: isoMais(de, total - 1), total,
      buscar: w?.falta && !w.viz ? w.falta : null, espera: !!w?.falta && !w.viz };
  }
  // 0.10.0 (spec A3): Meta do mês no estilo dos quadros novos: no mês | meta separados, a barra com a marca da meta,
  // pílula só quando a meta está batida, botões para as telas certas e a conta do que falta atrás de "Detalhes".
  // 0.11.3: o mesmo quadro no topo da aba Cidade. o = { cal, cid, alvoAssoc (mostra o tempo até associar),
  //   ir: { calendario(piores, m), motivos(m), cancelamentos(m), parceiros() } }
  function quadroMeta(o) {
    const { cal, cid } = o;
    if (!cal || !diasDoMes(cal).length) return null;
    const p = periodoMeta(cal, cid), m = p.m;
    if (p.buscar) buscarVizinho(cid, p.buscar);
    const mesDados = somaDias(diasDoMes(cal).filter(comDados));
    // sem dados no mês e olhando o mês: some, como antes; na semana continua (a semana pode ter dias do mês passado)
    if (!p.semana && (!m || (p.meta_tempo == null && p.meta_canc == null))) { if (!o.semMes) return null; }
    const noP = p.semana ? "na semana" : "no mês", doP = p.semana ? "da semana" : "do mês", fechar = p.semana ? "a semana" : "o mês";
    const refMes = m ? new Date(m.ate + "T12:00:00") : new Date(String(cal.mes).slice(0, 10) + "T12:00:00"), mes = MESES_H[refMes.getMonth()];
    const curto = (iso) => App.u.dia(iso).slice(0, 5);
    const seg = el("div", { class: "seg mm-seg", role: "group", "aria-label": "Ver a meta por" }, [["mes", "Mês"], ["semana", "Semana"]].map(([k, t]) =>
      el("button", { type: "button", "aria-pressed": String(MT.periodo === k), "data-meta-periodo": k, onclick: () => { MT.periodo = k; localStorage.setItem("comunique-meta-periodo", k); App.render(); } }, t)));
    const fechada = p.semana && p.fim < App.u.diaChave(new Date());
    const titulo = p.semana ? `Meta da semana · ${curto(p.de)} a ${curto(p.fim)}` : `Meta do mês · ${mes}`;
    const moldura = (...c) => el("section", { class: "hoje-bloco hoje-meta-n", "aria-label": titulo },
      el("div", { class: "hoje-cab-l hoje-cab-sp" }, el("div", { class: "mm-tit" }, el("h4", { text: titulo }), seg),
        el("span", { class: "meta", text: `${cid === "*" ? "todas as cidades" : nomeCidade(cid)}${m ? ` · ${m.dias} de ${p.total} dias${fechada ? " · semana fechada" : ""}` : ""}${p.meta_cidade ? "" : " · meta geral"}` })), ...c);
    if (p.espera) return moldura(App.u.esqueleto(2));
    if (!m || (p.meta_tempo == null && p.meta_canc == null)) return moldura(el("p", { class: "meta mm-pouco", text: !m ? `Ainda sem dados ${doP}.` : `Sem meta cadastrada para ${mes}.` }));
    const resta = Math.round((new Date(p.fim + "T12:00:00") - new Date(m.ate + "T12:00:00")) / 864e5), porDia = (x) => x / m.dias;
    const minimo = p.semana ? 2 : 3, contaOk = m.dias >= minimo && resta > 0;
    const n0 = (v) => Math.round(v).toLocaleString("pt-BR");
    const s7 = somaDias(p.ds.slice(-7));
    // 0.11.5: a frase embaixo da barra, igual nos três cartões de porcentagem e tempo (antes Cancelamentos ficava com um vazio)
    const recente = (campo, suf, folga) => { const v = (p.semana ? mesDados : s7)?.[campo]; if (v == null) return "";
      if (p.semana) return `no mês: ${n1h(v)}${suf}`;
      return `últimos 7 dias: ${n1h(v)}${suf}${v < m[campo] - folga ? " (caindo)" : v > m[campo] + folga ? " (subindo)" : ""}`; };
    const piores = [...p.ds].sort((x, y) => (100 - Number(y.sla ?? 100)) * Number(y.pedidos) - (100 - Number(x.sla ?? 100)) * Number(x.pedidos)).slice(0, 3);
    const barra = (val, meta, max, ruim, pct = true) => el("div", { class: "mm-barra", role: "img", "aria-label": pct ? `${n1h(val)}% para a meta de ${n1h(meta)}%` : `${n0(val)} para a meta de ${n0(meta)}` },
      el("i", { class: ruim ? "mal" : "", style: `width:${Math.max(0, Math.min(100, (val / max) * 100))}%` }), el("u", { style: `left:${Math.min(100, (meta / max) * 100)}%` }));
    const duo = (a, b, ruim, rotA = noP, rotB = "meta") => el("span", { class: "hq-duo" }, el("span", {}, el("small", { text: rotA }), el("b", { class: ruim == null ? "" : ruim ? "ruim" : "bom", text: a })),
      el("span", {}, el("small", { text: rotB }), el("b", { text: b })));
    const ir = (t, fn) => el("button", { type: "button", class: "btn link small mm-ir", onclick: fn }, t + " ›");
    const R = { ...m, meta_tempo: p.meta_tempo, meta_canc: p.meta_canc, rot: p.semana ? `semana de ${curto(p.de)} a ${curto(p.fim)}` : mes, titulo: p.semana ? "Meta da semana" : "Meta do mês", noP };
    const cards = [], passos = [];
    if (p.meta_tempo != null) {
      const ruim = m.sla < p.meta_tempo;
      cards.push(el("div", { class: "hq mm-c" }, el("span", { class: "hq-t", text: "Entregas em até 30 min" }), duo(`${n1h(m.sla)}%`, `${n1h(p.meta_tempo)}%`, ruim),
        barra(m.sla, p.meta_tempo, 100, ruim), el("span", { class: "meta", text: recente("sla", "%", 0.3) }),
        ruim ? null : el("span", { class: "pill ok", text: "dentro da meta" }), ir("Ver no Calendário", () => o.ir.calendario(piores, R))));
      if (contaOk) {
        const entR = porDia(m.ent) * resta, permit = (1 - p.meta_tempo / 100) * (m.ent + entR) - m.atr, precisa = 100 - (permit * 100) / entR;
        passos.push(permit < 0 ? [`Entregas em até 30 min: não dá mais para fechar ${fechar} na meta.`, "Cada entrega no prazo ainda sobe o número.", "Ver o que mais atrasa", () => o.ir.motivos(R)]
          : [`Entregas em até 30 min: ${resta === 1 ? "o próximo dia precisa" : `os próximos ${resta} dias precisam`} de ${n1h(Math.max(0, precisa))}% no prazo.`,
            `Cabem até ${n0(permit)} ${Math.round(permit) === 1 ? "atraso" : "atrasos"} no resto ${doP}, cerca de ${n0(permit / resta)} por dia (a média ${doP} é ${n0(porDia(m.atr))}).`,
            "Ver o que mais atrasa", () => o.ir.motivos(R)]);
      }
    }
    if (p.meta_canc != null) {
      const ruim = m.cpct > p.meta_canc, max = Math.max(1, Math.ceil(Math.max(m.cpct, p.meta_canc) * 2)), canc = () => o.ir.cancelamentos(R);
      cards.push(el("div", { class: "hq mm-c" }, el("span", { class: "hq-t", text: "Cancelamentos" }), duo(`${n1h(m.cpct)}%`, `${n1h(p.meta_canc)}%`, ruim),
        barra(m.cpct, p.meta_canc, max, ruim), el("span", { class: "meta", text: recente("cpct", "%", 0.1) }), ruim ? null : el("span", { class: "pill ok", text: "dentro da meta" }), ir("Ver os cancelamentos", canc)));
      if (contaOk) {
        const totR = porDia(m.ent + m.canc) * resta, permit = (p.meta_canc / 100) * (m.ent + m.canc + totR) - m.canc;
        passos.push(permit < 0 ? [`Cancelamentos: não dá mais para fechar ${fechar} na meta.`, "", null, null]
          : [`Cancelamentos: ${ruim ? "para voltar à meta" : "dentro da meta"}; ${Math.round(permit) === 1 ? "cabe" : "cabem"} até ${n0(permit)} no resto ${doP}.`, ruim ? `Cerca de ${n0(permit / resta)} por dia (a média ${doP} é ${n0(porDia(m.canc))}).` : "Nada a fazer por agora.",
            ruim ? "Ver os cancelamentos" : null, ruim ? canc : null]);
      }
    }
    // a meta de entregas (009z39) volta para a tela inicial (decisão do usuário na spec da 0.10.0)
    if (p.meta_entregas) {
      const proj = (m.ent / m.dias) * p.total, ruim = proj < p.meta_entregas;
      cards.push(el("div", { class: "hq mm-c" }, el("span", { class: "hq-t", text: `Entregas ${noP}` }), duo(n0(m.ent), n0(p.meta_entregas), null, "até agora"),
        barra(m.ent, p.meta_entregas, Math.max(p.meta_entregas, m.ent) * 1.05, false, false),
        el("span", { class: "meta", text: resta > 0 ? `no ritmo de hoje, fecha em uns ${n0(proj)}` : `${p.semana ? "semana fechada" : "mês fechado"}` }), ruim ? null : el("span", { class: "pill ok", text: resta > 0 ? "no ritmo da meta" : "meta batida" }),
        ir("Ver no Calendário", () => App.monitoramento?.abrirCalendario(cid, null, { mes: m.ate }))));
      if (contaOk && ruim) passos.push([`Entregas: faltam ${n0(p.meta_entregas - m.ent)} para a meta, cerca de ${n0((p.meta_entregas - m.ent) / resta)} por dia.`,
        "Os parceiros que pararam ou estão chamando menos podem ajudar a recuperar.", "Ver os parceiros", () => o.ir.parceiros()]);
    }
    if (o.alvoAssoc && m.assoc != null) {
      const alvo = Number(o.alvoAssoc), ruim = m.assoc > alvo;
      cards.push(el("div", { class: "hq mm-c" }, el("span", { class: "hq-t", text: "Tempo até associar" }), duo(`${n1h(m.assoc)} min`, `${n1h(alvo)} min`, ruim, noP, "alvo"),
        el("div", { class: "mm-barra", role: "img", "aria-label": `${n1h(m.assoc)} min para o alvo de ${n1h(alvo)} min` },
          el("i", { class: ruim ? "mal" : "", style: `width:${Math.min(100, (m.assoc / (Math.max(m.assoc, alvo) * 1.5)) * 100)}%` }), el("u", { style: `left:${(alvo / (Math.max(m.assoc, alvo) * 1.5)) * 100}%` })),
        el("span", { class: "meta", text: recente("assoc", " min", 0.1) }), ruim ? null : el("span", { class: "pill ok", text: "dentro do alvo" }), ir("Ver os horários", () => o.ir.associar(R))));
    }
    if (!cards.length) return null;
    return moldura(el("div", { class: "hq-grade mm-grade" + (cards.length === 2 ? " dois" : cards.length === 4 ? " quatro" : "") }, ...cards),
      contaOk && passos.length ? el("details", { class: "hoje-detalhes" }, el("summary", { text: "Detalhes" }),
        el("ol", { class: "hoje-passos" }, ...passos.map(([t, sub, b, fn], k) => el("li", {}, el("span", { class: "hq-n", text: String(k + 1) }),
          el("div", {}, el("b", { text: t }), sub ? el("small", { text: sub }) : null), b ? btnH(b, fn) : el("span")))))
        : resta > 0 ? null : el("p", { class: "meta mm-pouco", text: p.semana ? "Semana fechada: a próxima aparece com o primeiro dia de dados." : "Mês fechado." }));
  }
  App.quadroMeta = quadroMeta;
  // na tela inicial, os botões levam à tela certa com a faixa "Você veio da tela inicial"
  function metaMes() {
    const cid = H.cidade;
    return quadroMeta({ cal: H.cal, cid, ir: {
      calendario: (piores, m) => App.veio({ hash: "#calendario/mes", de: `${m.titulo} · entregas em até 30 min`, numero: `${n1h(m.sla)}%`, sub: `meta ${n1h(m.meta_tempo)}% · ${m.rot}`,
        porque: piores.map((d) => [App.u.dia(d.dia).slice(0, 5), `${n1h(d.sla)}%`, Number(d.sla) < m.meta_tempo]),
        rel: [{ txt: `Maiores motivos dos atrasos ${m.noP}`, btn: "Ver os motivos", fn: () => App.monitoramento?.abrirCidade(cid, { modo: "atrasos", de: m.de, ate: m.ate }) }],
        antes: () => App.monitoramento?.abrirCalendario(cid, null, { mes: m.ate, piores: piores.map((d) => d.dia) }) }),
      motivos: (m) => App.monitoramento?.abrirCidade(cid, { modo: "atrasos", de: m.de, ate: m.ate }),
      cancelamentos: (m) => App.veio({ hash: "#monitoramento/cidade", de: `${m.titulo} · cancelamentos`, numero: `${n1h(m.cpct)}%`, sub: `meta ${n1h(m.meta_canc)}% · ${m.rot}`,
        antes: () => App.monitoramento?.abrirCidade(cid, { modo: "cancelamentos", de: m.de, ate: m.ate }) }),
      parceiros: () => App.semChamar?.abrir?.(cid) } });
  }
  function comoEsta() {
    const i = H.dados.indicadores, cid = H.cidade;
    const box = el("section", { class: "hoje-bloco hoje-ind" }, el("h4", { text: cid === "*" ? "Como todas as cidades estão" : `Como ${nomeCidade(cid)} está` }),
      el("p", { class: "meta hoje-sub", text: "últimos 7 dias, contra os 7 anteriores e a meta do mês" }));
    if (!i) { box.append(el("p", { class: "meta hoje-vazio", text: "Ainda sem dados do Tableau para esta cidade." })); return box; }
    const kpi = (rot, val, txt, ruim) => el("div", { class: "hoje-kpi " + (ruim == null ? "" : ruim ? "mal" : "bem") },
      el("span", { class: "kr", text: rot }), el("b", { text: val }), el("span", { class: "kd" }, ...txt));
    const dif = (a, b) => (a == null || b == null ? null : Math.round((a - b) * 10) / 10);
    const ds = dif(i.sla, i.sla_antes), dc = dif(i.canc, i.canc_antes), da = dif(i.assoc, i.assoc_antes);
    const pe = i.entregas_antes ? Math.round((i.entregas - i.entregas_antes) * 100 / i.entregas_antes) : null;
    const sinal = (v, suf) => (v == null ? "" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${n1h(Math.abs(v), 1)}${suf}`);
    const em = (v, suf, bomSobe) => v == null ? null : el("em", { class: v === 0 ? "" : (v > 0) === bomSobe ? "bom" : "ruim", text: sinal(v, suf) });
    box.append(el("div", { class: "hoje-kpis" },
      kpi("Entregas no prazo", `${n1h(i.sla)}%`, [i.meta_tempo != null ? `meta ${n1h(i.meta_tempo)}%` : "", ds != null && i.meta_tempo != null ? " · " : "", em(ds, " pt", true), ds != null ? " na semana" : ""],
        i.meta_tempo != null ? i.sla < i.meta_tempo : ds != null ? ds < 0 : null),
      kpi("Cancelamentos", `${n1h(i.canc)}%`, [i.meta_canc != null ? `meta ${n1h(i.meta_canc)}%` : "", dc != null && i.meta_canc != null ? " · " : "", em(dc, " pt", false), dc != null ? " na semana" : ""],
        i.meta_canc != null ? i.canc > i.meta_canc : dc != null ? dc > 0 : null),
      kpi("Entregas", Number(i.entregas || 0).toLocaleString("pt-BR"), [pe != null ? el("em", { class: pe >= 0 ? "bom" : "ruim", text: `${pe > 0 ? "+" : pe < 0 ? "−" : ""}${Math.abs(pe)}%` }) : "", pe != null ? " na semana" : ""], pe == null ? null : pe < 0),
      kpi("Tempo até associar", `${n1h(i.assoc)} min`, [em(da, " min", false), da != null ? " na semana" : ""], da == null ? null : da > 0)));
    const causas = (i.causas || []).slice(0, 3), maxP = Math.max(...causas.map((c) => Number(c.pontos)), 0.01);
    if (causas.length) box.append(el("h5", { class: "hoje-ih", text: "O que mais está tirando do SLA" }),
      ...causas.map((c) => el("div", { class: "hoje-causa" }, el("span", { text: CAUSA_H[c.causa] || c.causa }),
        el("span", { class: "hoje-cb", "aria-hidden": "true" }, el("i", { style: `width:${Math.max(4, Math.round(Number(c.pontos) * 100 / maxP))}%` })),
        el("b", { text: `−${n1h(c.pontos, 1)} pt` }))));
    const aten = [];
    const ps = (i.piores && i.piores.length ? i.piores : i.pior_hora ? [i.pior_hora] : []);
    if (ps.length) aten.push(["r", `${ps.length === 1 ? "Pior horário" : "Piores horários"} da semana:`, ` ${ps.map((z) => `${DIAS_H[z.dow]} ${z.hora}h (${n1h(z.pct)}%)`).join(", ")} das entregas acima de 30 min.`]);
    if (i.pior_bairro && i.assoc && i.pior_bairro.assoc > i.assoc * 1.3) aten.push(["r", `${i.pior_bairro.bairro.toLowerCase().replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase())}:`, ` ${n1h(i.pior_bairro.assoc)} min até associar (a cidade: ${n1h(i.assoc)} min).`]);
    const hoje = App.u.diaChave ? App.u.diaChave(new Date()) : new Date().toISOString().slice(0, 10);
    const prox = (H.cal?.dias || []).find((x) => x.dia > hoje && x.nivel >= 3);
    if (prox) {
      const mot = [prox.p_clima ? "chuva prevista" : null, prox.p_tempo ? "tempo de entrega" : null, prox.p_canc ? "cancelamentos" : null,
        prox.p_meta_tempo || prox.p_meta_canc ? "meta" : null, prox.p_feriado ? "feriado" : null].filter(Boolean).join(", ");
      const dt = new Date(prox.dia + "T12:00:00");
      aten.push([prox.nivel >= 4 ? "r" : "a", `${DIAS_H[dt.getDay()].slice(0, 3).replace(/^./, (x) => x.toUpperCase())} ${App.u.dia(prox.dia).slice(0, 5)}`, ` no Calendário: ${NIVEL_H[prox.nivel]}${mot ? ` (${mot})` : ""}.`]);
    }
    if (aten.length) box.append(el("h5", { class: "hoje-ih", text: "Em atenção" }),
      el("ul", { class: "hoje-aten" }, aten.map(([c, b, t]) => el("li", {}, el("span", { class: "pt " + c, "aria-hidden": "true" }), el("b", { text: b }), t))));
    box.append(el("div", { class: "hoje-acoes", style: "margin-top:12px" }, btnH("Abrir a cidade no Monitoramento", () => App.monitoramento?.abrirCidade(cid))));
    return box;
  }
  // 0.1.4 (pedido do usuário): quantos cadastros esperam aprovação nas cidades da pessoa, com o atalho para a fila
  function cadastrosAguardando() {
    if (!staffAtiv() || !H.cads) return null;
    const d = H.dados || {}, cid = H.cidade;
    const cidades = d.cidades?.length ? d.cidades : cid && cid !== "*" ? [cid] : null;
    const lista = H.cads.filter((c) => !cidades || cidades.includes(c.cidade));
    const por = cidades ? cidades.map((c) => [c, lista.filter((x) => x.cidade === c).length])
      : [...lista.reduce((m, x) => m.set(x.cidade, (m.get(x.cidade) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
    const ir = (c) => App.irFilaCadastros?.(c);
    const onde = d.cidades?.length ? (d.cidades.length === 1 ? "na sua cidade" : "nas suas cidades") : cidades ? `em ${nomeCidade(cidades[0])}` : "em todas as cidades";
    const velho = lista.reduce((m, x) => (!m || String(x.enviado_em) < m ? String(x.enviado_em) : m), null);
    // 0.3.0 (pedido do usuário): sem nada esperando, uma linha só; com cadastros, só as cidades que têm algum
    if (!lista.length) return el("div", { class: "hoje-cads vazio" },
      el("span", { class: "hoje-cads-txt", text: `Nenhum cadastro aguardando aprovação ${onde}.` }),
      el("button", { type: "button", class: "btn small", onclick: () => ir(null) }, "Ver a fila"));
    const comAlgum = por.filter(([, n]) => n);
    return el("div", { class: "hoje-cads" },
      el("div", { class: "hoje-cads-n" }, el("b", { text: String(lista.length) }),
        el("span", { class: "hoje-cads-txt" }, `${lista.length === 1 ? "cadastro aguardando aprovação" : "cadastros aguardando aprovação"} ${onde}`,
          velho ? el("span", { class: "meta", text: ` · o mais antigo espera há ${tempo(velho)}` }) : null)),
      comAlgum.length > 1 ? el("ul", { class: "hoje-cads-cid" }, comAlgum.map(([c, n]) => el("li", {},
        el("button", { type: "button", class: "btn small" + (n ? "" : " zero"), onclick: () => ir(c), "aria-label": `${n} em ${nomeCidade(c)}: abrir a fila desta cidade` },
          nomeCidade(c), el("span", { class: "n", text: String(n) }))))) : null,
      el("button", { type: "button", class: "btn small primary", onclick: () => ir(comAlgum.length === 1 ? comAlgum[0][0] : null) }, "Ir para a fila"));
  }
  function daEquipe() {
    // 009z36c (pedido do usuário): tarefas e missões da equipe aparecem para todos, de qualquer cidade; só as tratativas
    // (que vão para o responsável da cidade) seguem a cidade escolhida
    const cid = H.cidade;
    const at = H.ativ || [], tr = (H.trat || []).filter((t) => t.minha && t.tipo !== "completar_dados" && (cid === "*" || (t.cidade || t.bloqueio?.cidade) === cid));
    const prazo = (a) => a.prazo ? el("span", { class: "hoje-prazo" + (a.atrasada ? " v" : "") }, App.u.prazo ? App.u.prazo(a.prazo, a.criada_em) : App.u.dt(a.prazo)) : el("span", { class: "hoje-prazo", text: "sem prazo" });
    const cartao = (titulo, meta, baixo, botoes) => el("li", { class: "hoje-eq" }, el("b", { text: titulo }), meta ? el("span", { class: "meta", text: meta }) : null,
      el("div", { class: "hoje-eq-pe" }, baixo, el("span", { class: "hoje-acoes" }, ...botoes.filter(Boolean))));
    const eufaco = (a) => btnH("Eu faço", async (e) => { const b = e.currentTarget; b.disabled = true;
      try { await App.u.rpc("aceitar_atividade", { p_id: a.id }); App.u.toast("Tarefa aceita. Ela está com você."); H.em = 0; App.carregar(); } catch (err) { b.disabled = false; App.u.toast(App.u.msgErro(err)); } }, true);
    // 0.2.0 (opção A aprovada): Esperando seu aceite (com o relógio das 24 horas), Missões e as 3 abertas mais antigas;
    // o que está com a pessoa fica na Minha fila ("Ver a fila")
    const aceitar = (a) => btnH("Aceitar", async (e) => { const b = e.currentTarget; b.disabled = true;
      try { await App.u.rpc("aceitar_atividade", { p_id: a.id }); App.u.toast("Tarefa aceita. Ela está com você."); H.em = 0; App.carregar(); } catch (err) { b.disabled = false; App.u.toast(App.u.msgErro(err)); } }, true);
    const feitaPor = (a) => btnH("Feita por alguém", () => App.tarefaFeitaPor(a, () => { H.em = 0; }));
    const pedidas = at.filter((a) => a.status === "aberta" && a.esperando_aceite && a.para_mim && a.pode_aceitar && a.criada_por !== S.me.id);
    const abertasT = at.filter((a) => a.status === "aberta" && !a.automatica && !a.esperando_aceite && a.pode_aceitar && !a.opcional_para_mim)
      .sort((x, y) => String(x.criada_em).localeCompare(String(y.criada_em)));
    const equipe = at.filter((a) => a.automatica && ["aberta", "aceita"].includes(a.status))
      .sort((x, y) => (x.cidade === cid ? 0 : 1) - (y.cidade === cid ? 0 : 1) || String(x.criada_em).localeCompare(String(y.criada_em)));
    void tr; void prazo;
    const grupos = [
      ["Esperando seu aceite", pedidas.map((a) => cartao(a.titulo, a.criada_por_nome ? `Pedida por ${a.criada_por_nome}` : null, App.u.aceite(a.pessoal_ate),
        // 0.12.6 (pedido do usuário): Feita por alguém no lugar do Devolver, como na Minha fila; as de aprovar contam sozinhas e continuam com Devolver
        [a.compartilhavel ? btnH("Devolver", () => App.devolverTarefa(a)) : feitaPor(a), aceitar(a)]))],
      ["Missões da equipe", equipe.map((a) => el("li", { class: "hoje-eq hoje-eq-simples" }, cartaoEquipe(a)))],
      [abertasT.length > 3 ? `Abertas para a equipe (as 3 mais antigas de ${abertasT.length})` : "Abertas para a equipe",
        abertasT.slice(0, 3).map((a) => cartao(a.titulo, a.criada_por_nome ? `Criada por ${a.criada_por_nome}` : null,
          el("span", { class: "hoje-prazo", text: `criada há ${App.u.duracao(a.criada_em).txt}` }),
          // 0.10.1c (pedido do usuário): marcar a tarefa aberta como feita por outra pessoa
          [a.compartilhavel ? null : feitaPor(a), eufaco(a)]))],
    ];
    const nFila = App.modulos?.atividades?.totalPendencias?.() || 0;
    return el("section", { class: "hoje-frente hoje-equipe", "aria-labelledby": "hoje-eq-t" },
      el("div", { class: "hoje-cab" }, el("div", {}, el("h3", { id: "hoje-eq-t", text: "Da equipe" }), el("p", { class: "meta", text: "Pedidos e tarefas que não vêm do Tableau." })),
        el("span", { class: "hoje-acoes" }, el("a", { class: "btn small", href: "#atividades/pendencias" }, nFila ? `Ver a fila (${nFila})` : "Ver a fila"),
          el("a", { class: "btn small", href: "#atividades/nova", onclick: abrirSugerir }, "+ Nova tarefa"))),
      cadastrosAguardando(),
      ...grupos.filter(([, l]) => l.length).flatMap(([t, l]) => [el("div", { class: "hoje-sub-t", text: t.includes("(") ? t : `${t} · ${l.length}` }), el("ul", { class: "hoje-eq-lista" }, l)]),
      grupos.every(([, l]) => !l.length) ? el("p", { class: "meta hoje-vazio", style: "padding:16px 20px", text: "Nada da equipe agora." }) : null);
  }
  // 009z35 (pedido do usuário): atividade da equipe em cartão simples: o que é, a cidade, o andamento e quando foi criada (sem prazo)
  function cartaoEquipe(a) {
    const m = Number(a.meta || 0), p = Math.min(m || Infinity, Number(a.progresso || 0));
    const oque = String(a.tipo || "").includes("parceiro") ? (m === 1 ? "parceiro" : "parceiros") : (m === 1 ? "aprovado" : "aprovados");
    // 0.3.0 (pedido do usuário): sempre na mesma ordem: título, cidade · criada há, barra, andamento e Concluir na mesma linha
    return el("article", { class: "equipe-card" },
      el("div", { class: "equipe-card-t" }, el("b", { text: String(a.titulo || "").replace(/\s+·\s+.*$/, "") }),
        (() => { const t = [a.cidade ? nomeCidade(a.cidade) : null, `criada há ${App.u.duracao ? App.u.duracao(a.criada_em).txt : tempo(a.criada_em)}`].filter(Boolean).join(" · ");
          return el("span", { class: "meta equipe-card-sub", title: t, text: t }); })()),
      m ? el("progress", { class: "hoje-barra", max: m, value: p, "aria-label": `${p} de ${m} ${oque}` }) : null,
      el("div", { class: "equipe-card-pe" }, el("span", { class: "meta" }, el("b", { text: m ? `${p} de ${m}` : "em andamento" }), m ? ` ${oque}` : ""),
        // 009z36 (pedido do usuário): só o moderador conclui antes da meta, com o motivo (o banco confere)
        a.pode_concluir ? el("button", { class: "btn small equipe-concluir", type: "button", onclick: () => concluirEquipe(a) }, "Concluir") : null));
  }
  function concluirEquipe(a) {
    const antes = Number(a.progresso || 0) < Number(a.meta || 0);
    const nota = el("textarea", { rows: "3", maxlength: "600", "aria-label": "Motivo" });
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const d = App.u.janela("Concluir a atividade da equipe", el("p", { style: "margin-top:0", text: a.titulo }),
      el("label", {}, antes ? "Por que concluir antes de bater a meta?" : "Como ficou? (opcional)", nota), erro,
      el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: async (e) => {
        if (antes && !nota.value.trim()) { erro.textContent = "Conte o motivo para concluir antes da meta."; erro.hidden = false; return nota.focus(); }
        const bt = e.currentTarget; bt.disabled = true;
        try { await App.u.rpc("concluir_atividade", { p_id: a.id, p_nota: nota.value.trim() || null }); d.close(); App.u.toast("Atividade concluída."); await App.carregar(); }
        catch (err) { erro.textContent = App.u.msgErro(err); erro.hidden = false; bt.disabled = false; }
      } }, "Concluir"), el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
    d.id = "janela-concluir-equipe";
    setTimeout(() => nota.focus(), 30);
  }
  App.cartaoEquipe = cartaoEquipe;
  function contaCidade(c) {
    // 0.8.7: tarefa sem cidade não entra no número de nenhuma cidade (antes contava em todas)
    const at = (H.ativ || []).filter((a) => a.cidade === c && ["aberta", "aceita"].includes(a.status) && (a.sou_participante || a.pode_aceitar));
    const tr = (H.trat || []).filter((t) => t.minha && t.tipo !== "completar_dados" && (t.cidade || t.bloqueio?.cidade) === c);
    return at.length + tr.length;
  }
  function renderHoje() {
    const box = $("#inicio-hoje");
    if (!box) return;
    if (esperandoHoje()) { box.hidden = false; box.replaceChildren(el("h2", { class: "hoje-titulo", text: "Tarefas para hoje" }), App.u.esqueleto(4)); return; }
    if (!modoHoje()) { box.hidden = true; box.replaceChildren(); return; }
    box.hidden = false;
    const d = H.dados, outras = (d.todas || []).filter((c) => !d.cidades.includes(c)), subs = d.subs || [];
    box.replaceChildren(
      el("h2", { class: "hoje-titulo", text: "Tarefas para hoje" }),
      el("div", { class: "hoje-cidades", role: "group", "aria-label": "Cidades" },
        d.cidades.length ? el("span", { class: "meta", text: d.cidades.length === 1 ? "Sua cidade" : "Suas cidades" })
          : el("span", { class: "meta", text: "Você ainda não tem cidade." }),
        // 009z38 (pedido do usuário): pedir cidades (com responsável, o pedido é de sub-responsável)
        el("button", { type: "button", class: "btn link small hoje-pedir", onclick: () => App.pedirCidades?.() }, d.cidades.length ? "Pedir mais cidades" : "Pedir cidades"),
        ...d.cidades.map((c) => { const n = contaCidade(c);
          return el("button", { type: "button", class: "hoje-pil", "aria-pressed": String(c === H.cidade), onclick: () => trocarCidade(c) },
            nomeCidade(c), subs.includes(c) ? el("span", { class: "sub", title: "Você é sub-responsável", text: "sub" }) : null,
            n ? el("span", { class: "n", text: String(n) }) : null); }),
        // 009z35 (pedido do usuário): o moderador escolhe qualquer cidade da Regras de equipe
        // 009z40 (pedido do usuário): "Todas as cidades" = as da Regras de equipe somadas
        el("select", { class: "hoje-outra", "aria-label": "Outra cidade", onchange: (e) => e.target.value && trocarCidade(e.target.value) },
          el("option", { value: "", text: d.cidades.length ? "Outra cidade" : "Escolher cidade" }),
          el("option", { value: "*", selected: H.cidade === "*", text: "Todas as cidades" }),
          ...outras.map((c) => el("option", { value: c, selected: c === H.cidade && !d.cidades.includes(c), text: nomeCidade(c) }))),
        // 0.1.2 (pedido do usuário): quem abre em Tarefas para hoje troca para a visão do suporte
        el("button", { type: "button", class: "btn small hoje-atd", onclick: () => { location.hash = "#atendimento"; } }, "Visão de atendimento")),
      H.erro ? el("p", { class: "err", text: H.erro }) : "",
      metaMes() || "",
      planoHoje() || "",
      // 009z41 (pedido do usuário): os números na largura toda e Da equipe no fim da tela
      el("div", { class: "hoje-grade" }, pelosNumeros(), buscasNovas(), daEquipe()),
      // 009z35: Pedir ajuda e Aviso geral logo abaixo das tarefas; 009z36c: no computador sobem para o topo, antes da busca (App.tituloTopo)
      App.u.telaLarga() ? "" : el("div", { class: "acoes-agora hoje-acoes-agora" }, ...(App.agora?.botoes() || [])));
    App.tituloTopo?.();
  }
  // 0.5.0: a faixa do planejamento de hoje (sem o "faltam", que é só de quem planeja)
  function planoHoje() {
    const p = H.plano;
    if (!p || p.cidade !== H.cidade) return null;
    const n = p.combinados?.length || 0;
    const partes = [p.atencao_de != null ? `atenção das ${p.atencao_de}h às ${p.atencao_ate}h` : null,
      n ? App.u.plural(n, "entregador combinado", "entregadores combinados") : null,
      p.convocacao ? `convocação às ${p.convocacao_hora}h, no grupo` : null].filter(Boolean);
    return el("section", { class: "hoje-plano", "aria-label": "Planejamento de hoje" },
      App.ic("tarefa"),
      el("span", {}, el("b", { text: `Hoje tem planejamento em ${nomeCidade(p.cidade)}` }),
        partes.length ? ` · ${partes.join(" · ")}` : "",
        el("span", { class: "meta", text: ` · por ${p.por_nome || "alguém"}` })),
      el("button", { type: "button", class: "btn small link", onclick: () => App.monitoramento?.abrirCalendario(p.cidade, p.dia) }, "Ver o planejamento"));
  }
  async function trocarCidade(c) {
    if (c === H.cidade) return;
    H.cidade = c; H.ent = H.par = H.cal = null; H.em = 0; App.render(); await carregarHoje(true); App.render();
  }

  // 009x5: cidades sem responsável, no máximo a cada 5 min
  const I = { semResp: null, em: 0 };
  // 009z35: atividades da equipe na tela inicial de todos (no modo novo elas já vêm em "Da equipe")
  async function carregarEquipe() {
    if (modoHoje() || Date.now() - (I.equipeEm || 0) < 300000) return;
    I.equipeEm = Date.now();
    try { const l = await (App.listarAtividades ? App.listarAtividades(0) : App.u.rpc("listar_atividades"));
      I.equipe = l.filter((a) => a.automatica && ["aberta", "aceita"].includes(a.status)); } catch (_) { I.equipeEm = 0; }
  }
  async function carregarCidades() {
    if (Date.now() - I.em < 300000) return;
    I.em = Date.now();
    try { I.semResp = await App.u.rpc("cidades_sem_responsavel"); } catch (_) { I.em = 0; }
  }

  App.modulo({
    id: "inicio", nome: "Início",
    abas: [{ id: "inicio", nome: "Início", secao: "v-inicio" }],
    carregar: () => Promise.all([App.noticias?.carregar(), carregarCidades(), carregarHoje().then(carregarEquipe)]),   // 009f: notícias rápidas só quando a tela inicial está aberta
    render,
  });
})();
