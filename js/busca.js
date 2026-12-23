// Busca rápida no topo (ID ou nome → ficha do entregador ou cadastro da ativação) e a
// janela "O que há de novo", que aparece uma vez por pessoa a cada versão publicada.
(() => {
  "use strict";
  const App = window.App;
  const { $, el, dt, rpc, msgErro, janela } = App.u;
  const S = App.S;

  // ---------- busca rápida ----------
  const form = $("#busca-topo"), campo = $("#q-topo"), res = $("#busca-res");
  let tempo = null, ultima = "";
  const fechar = () => { res.hidden = true; };
  const ir = (f) => { fechar(); campo.value = ""; ultima = ""; campo.blur(); f(); };
  // 0.12.3: um cartão por entregador, com a situação e o próximo passo da aprovação (pedido e prévia aprovados pelo usuário)
  const decide = () => ["moderador", "monitorador"].includes(S.me?.papel);
  const CAD = { aguardando_analise: "Aguardando análise", aguardando_contato: "Reprovado", aprovado: "Aprovado", encerrado: "Encerrado" };
  // sem a v0.12.2-busca no banco, monta o básico com as listas antigas
  function pessoasDe(r) {
    if (r.pessoas) return r.pessoas;
    const m = new Map();
    for (const x of r.entregadores) m.set(x.id_app, { id_app: x.id_app, nome: x.nome, cidade: x.cidade, tem_ficha: true, entregou: true });
    for (const c of r.cadastros) { const k = c.id_app ? c.id_app.toLowerCase() : c.id; m.set(k, { id_app: k === c.id ? null : k, nome: c.nome, cidade: c.cidade, ...m.get(k), cadastro: c }); }
    return [...m.values()];
  }
  const novo = (p) => !p.cadastro && !p.nome && !p.entregou;     // o mesmo critério da página do entregador
  // etiquetas: restrito, encerrada e dedicado entram no lugar de "Aprovado"
  function situacoes(p) {
    const s = p.cadastro?.status, outras = [p.restrito ? ["bloqueado", "Restrito"] : null, p.encerrada ? ["encerramento", "Parceria encerrada"] : null,
      p.dedicado ? ["liberado_antes", "Entregador dedicado"] : null].filter(Boolean);
    return [...(s && !(s === "aprovado" && outras.length) ? [[s, CAD[s]]] : []), ...outras, ...(novo(p) ? [["encerrado", "Sem cadastro"]] : [])];
  }
  const emAprovacao = (p) => ["aguardando_analise", "aguardando_contato"].includes(p.cadastro?.status);
  // a fila de Pendentes no ID: mostra em que pé está a aprovação e decide; o suporte só tem ali os que enviou
  const verAprovacao = (p) => p.id_app && (decide() || p.cadastro.enviado_por === S.me.id) ? App.irFilaCadastros("", false, p.id_app) : App.abrirCadastro(p.cadastro.id);
  const abrirPessoa = (p) => p.id_app && S.me?.papel_bloqueios ? App.abrirFicha(p.id_app) : p.cadastro ? App.abrirCadastro(p.cadastro.id) : null;
  const enviarCadastro = (p) => (location.hash = "#preencher/cadastro?id=" + encodeURIComponent(p.id_app));
  function detalhe(c) {
    if (c?.status === "aguardando_contato") return [c.motivo, c.detalhe, `reprovado em ${App.u.dia(c.status_desde)}, esperando reenviar`].filter(Boolean).join(" · ");
    if (c?.status === "aguardando_analise") return `Enviado em ${dt(c.enviado_em)}${c.enviado_por_nome ? " por " + (c.enviado_por === S.me.id ? "você" : c.enviado_por_nome) : ""}`;
    return null;
  }
  // depois de decidir, a lista volta com a situação nova
  const reler = async () => { ultima = ""; await buscar(); res.querySelector("button")?.focus(); };
  function cartaoPessoa(p) {
    const c = p.cadastro, det = c?.status_desde ? detalhe(c) : null, abre = !novo(p);
    const bt = (cls, txt, fn) => el("button", { type: "button", class: "btn " + cls, onclick: fn }, txt);
    const nome = p.nome || "Sem nome ainda";
    const ver = c ? bt("link busca-ver", "Ver cadastro", () => ir(() => App.abrirCadastro(c.id)))
      : novo(p) && S.me?.papel_bloqueios && App.cadastrarEntregador ? bt("link busca-ver", "Cadastrar entregador", () => ir(() => App.cadastrarEntregador(p.id_app))) : null;
    const acoes = [
      novo(p) ? bt("small primary", "Enviar para aprovação", () => ir(() => enviarCadastro(p))) : null,
      c?.status === "aguardando_analise" && decide() ? bt("small approve", "Aprovar", (e) => App.decidirCadastro.aprovar(c, e.currentTarget, reler)) : null,
      c?.status === "aguardando_analise" && decide() ? bt("small reject", "Reprovar", () => { fechar(); App.decidirCadastro.reprovar(c, reler); }) : null,
      c?.status === "aguardando_contato" ? bt("small primary", "Reenviou os dados", () => { fechar(); App.reenviouCadastro(c, () => { reler(); App.carregar(); }); }) : null].filter(Boolean);
    return el("article", { class: "busca-pessoa", "data-id-app": p.id_app || null },
      el("div", { class: "busca-linha" },
        abre ? el("button", { type: "button", class: "busca-nome" + (p.nome ? "" : " sem"), onclick: () => ir(() => abrirPessoa(p)) }, nome, el("span", { class: "busca-seta", "aria-hidden": "true", text: "\u00A0›" }))
          : el("b", { class: "busca-nome sem", text: nome }),
        el("span", { class: "busca-sit" }, situacoes(p).map(([cls, txt]) => emAprovacao(p) && txt === CAD[c.status]
          ? el("button", { type: "button", class: "pill " + cls, title: "Ver em que pé está a aprovação", onclick: () => ir(() => verAprovacao(p)) }, txt + " ›")
          : el("span", { class: "pill " + cls, text: txt })))),
      p.id_app ? App.u.copiavel(p.id_app, "ID " + p.id_app, "mono busca-id") : el("span", { class: "meta", text: "Sem ID" }),
      // sem botão de aprovação, o "Ver cadastro" fica na linha da cidade
      p.cidade || (ver && !acoes.length) ? el("div", { class: "busca-cid" }, el("span", { class: "meta", text: p.cidade || "Sem cidade" }), acoes.length ? null : ver) : null,
      det ? el("div", { class: "busca-det", text: det }) : null,
      acoes.length ? el("div", { class: "busca-acoes" }, acoes, ver) : null);
  }
  async function buscar() {
    const q = campo.value.trim();
    if (q === ultima) return;
    ultima = q;
    if (q.length < 3) return fechar();
    let r;
    App.uso?.("busca");
    try { r = await rpc("busca_rapida", { p_q: q }); } catch (e) { res.replaceChildren(el("p", { class: "meta", style: "margin:6px 8px", text: msgErro(e) })); res.hidden = false; return; }
    if (q !== campo.value.trim()) return;
    const linhas = pessoasDe(r).map(cartaoPessoa);
    // lupa: comentários sobre entregadores e os seus avisos
    const corta = (t, n = 90) => (t.length > n ? t.slice(0, n - 1) + "…" : t);
    if (r.comentarios?.length) linhas.push(el("h4", { text: "Comentários" }), ...r.comentarios.map((x) =>
      el("button", { type: "button", onclick: () => ir(() => App.abrirFicha(x.id_app)) },
        el("span", { text: corta(x.texto) }),
        el("span", { class: "meta", text: `${x.nome || x.id_app} · ${x.por_nome || "—"} · ${dt(x.em)}` }))));
    if (r.avisos?.length) linhas.push(el("h4", { text: "Seus avisos" }), ...r.avisos.map((x) =>
      el("button", { type: "button", onclick: () => ir(() => (location.hash = x.link || "#avisos/para-mim")) },
        el("span", { text: corta(x.texto) }), el("span", { class: "meta", text: dt(x.criada_em) }))));
    if (!linhas.length) linhas.push(el("p", { class: "meta", style: "margin:6px 8px", text: "Nada encontrado." }));
    res.replaceChildren(...linhas);
    App.u.grifar("busca-topo", res, q);  // 009l: grifa o termo nos resultados
    res.hidden = false;
  }
  campo.addEventListener("input", () => { clearTimeout(tempo); tempo = setTimeout(buscar, 300); });
  campo.addEventListener("focus", () => { if (res.childElementCount && campo.value.trim().length >= 3) res.hidden = false; });
  form.addEventListener("submit", (e) => { e.preventDefault(); clearTimeout(tempo); ultima = ""; buscar(); });
  form.addEventListener("keydown", (e) => { if (e.key === "Escape") { fechar(); campo.blur(); } });
  document.addEventListener("click", (e) => { if (!form.contains(e.target)) fechar(); });

  // ---------- 009z (A2): Ctrl+K, a paleta de busca e ações de qualquer tela ----------
  // Digite para filtrar as ações (Nova restrição, Registrar adicional…); com 3 letras ou mais, procura também
  // entregadores e cadastros (a mesma busca do topo). Setas escolhem, Enter abre, Esc fecha.
  const sem = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  function acoesPaleta() {
    const bloq = !!S.me?.papel_bloqueios;
    return [
      ["Nova ativação", "#ativacao/novo"], bloq ? ["Nova restrição", "#bloqueios/novo"] : null, bloq ? ["Cadastrar entregador", "#entregadores/cadastrar"] : null,
      ["Registrar adicional", "#financeiro/adicional"], ["Calculadora de bairro", "#ferramentas/calculadora"], ["Ativar parceiro", "#parceiros/novo"],
      ["Nova tarefa", "#atividades/nova"], ["Minha fila", "#atividades/pendencias"], ["Cadastros pendentes", "#ativacao/pendentes"],
      bloq ? ["Tratativas", "#bloqueios/tratativas"] : null, bloq ? ["Ficha do entregador", "#ficha"] : null,
      ["Histórico da ativação", "#ativacao/historico"], bloq ? ["Histórico de restrições", "#bloqueios/historico"] : null,
      ["Lançamentos", "#financeiro/lancamentos"], ["Acordos", "#parceiros/acordos"], ["Mensagens prontas", "#ferramentas/mensagens"],
      bloq ? ["Calendário", "#calendario/mes"] : null, ["Avisos", "#avisos/para-mim"], ["Análises", "#analises/simples"], ["Início", "#inicio"],
      ["Pedir ajuda", () => App.agora?.pedirAjuda()], ["Trocar tema claro/escuro", () => App.trocarTema?.()],
    ].filter(Boolean).map(([nome, alvo]) => ({ nome, tipo: "Ação", ir: typeof alvo === "string" ? () => { location.hash = alvo; } : alvo }));
  }
  let paleta = null;
  function abrirPaleta() {
    if (!S.me || paleta?.open) return;
    App.uso?.("paleta");
    const entrada = el("input", { type: "search", placeholder: "O que você quer fazer? Ou digite um ID ou nome", "aria-label": "Buscar ações, entregadores e cadastros",
      autocomplete: "off", role: "combobox", "aria-expanded": "true", "aria-controls": "paleta-lista" });
    const lista = el("ul", { id: "paleta-lista", class: "paleta-lista", role: "listbox" });
    let itens = [], sel = 0, ultimaQ = "", tq = null;
    const desenhar = () => {
      lista.replaceChildren(...(itens.length ? itens.map((it, i) => el("li", { role: "option", id: "pal-" + i, "aria-selected": String(i === sel), class: i === sel ? "sel" : null,
        onclick: () => escolher(i), onmousemove: () => { if (sel !== i) { sel = i; desenhar(); } } },
        el("span", { text: it.nome }), el("span", { class: "meta", text: it.tipo + (it.extra ? " · " + it.extra : "") })))
        : [el("li", { class: "meta vazio-pal", text: entrada.value.trim().length >= 3 ? "Nada encontrado." : "Nenhuma ação com esse nome." })]));
      entrada.setAttribute("aria-activedescendant", itens.length ? "pal-" + sel : "");
      lista.querySelector("li.sel")?.scrollIntoView({ block: "nearest" });
    };
    const filtrar = async () => {
      const q = entrada.value.trim();
      const acoes = acoesPaleta().filter((a) => !q || sem(a.nome).includes(sem(q)));
      itens = acoes; sel = 0; desenhar();
      if (q.length < 3 || q === ultimaQ) return;
      ultimaQ = q;
      try {
        const r = await rpc("busca_rapida", { p_q: q });
        if (entrada.value.trim() !== q) return;
        const ps = pessoasDe(r), um = ps.length === 1 ? ps[0] : null;
        itens = [...ps.filter((p) => !novo(p)).map((p) => ({ nome: p.nome || (p.id_app ? "ID " + p.id_app : "Sem nome ainda"), tipo: "Entregador",
            extra: [p.cidade, ...situacoes(p).map((x) => x[1])].filter(Boolean).join(" · "), ir: () => abrirPessoa(p) })),
          // com um resultado só, o próximo passo da aprovação vem logo abaixo
          ...(um && emAprovacao(um) ? [{ nome: "Ver a aprovação", tipo: CAD[um.cadastro.status], ir: () => verAprovacao(um) }] : []),
          ...(um && novo(um) ? [{ nome: "Enviar para aprovação", tipo: "ID " + um.id_app, extra: "sem cadastro", ir: () => enviarCadastro(um) }] : []),
          ...acoes];
        sel = 0; desenhar();
      } catch (_) {}
    };
    const escolher = (i) => { const it = itens[i]; if (!it) return; paleta.close(); it.ir(); };
    entrada.addEventListener("input", () => { clearTimeout(tq); tq = setTimeout(filtrar, 200); itens = acoesPaleta().filter((a) => sem(a.nome).includes(sem(entrada.value.trim()))); sel = 0; desenhar(); });
    entrada.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(itens.length - 1, sel + 1); desenhar(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, sel - 1); desenhar(); }
      else if (e.key === "Enter") { e.preventDefault(); escolher(sel); }
      else if (e.key === "Escape") { e.preventDefault(); paleta.close(); }  // o campo de busca limparia o texto em vez de fechar
    });
    paleta = janela("Ir para…", entrada, lista, el("p", { class: "meta paleta-dica", text: "Setas para escolher · Enter para abrir · Esc para fechar · Ctrl+K de qualquer tela" }));
    paleta.classList.add("paleta");
    itens = acoesPaleta(); desenhar(); entrada.focus();
  }
  App.abrirPaleta = abrirPaleta;
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "k" || e.key === "K")) { e.preventDefault(); abrirPaleta(); }
  });
  campo.placeholder = matchMedia("(pointer: coarse)").matches ? "Buscar ID ou nome" : "Buscar ID ou nome (Ctrl+K)";   // 0.12.6: sem o atalho de teclado no celular

  // ---------- o que há de novo ----------
  const VERSAO = "0.12.3";
  // 008, 008b e 008c saem como atualizações ligadas: cada uma no seu bloco, da mais nova para a mais antiga
  // (pedido do usuário: acrescentar as novas sem tirar as anteriores).
  const VERSOES = [
    { versao: "0.12.3", tema: "Busca com aprovação", itens: [
      ["Aprove ou reprove pela busca", "Busque o ID no topo: se o cadastro está aguardando análise, Aprovar e Reprovar ficam ali mesmo. Clicar em Aguardando análise abre o cadastro na fila.", "#q-topo"],
      ["Avise que ele reenviou", "Cadastro reprovado mostra o motivo e o botão Reenviou os dados, que devolve para análise."],
      ["Envie quem ainda não tem cadastro", "ID sem cadastro ganha o botão Enviar para aprovação, já com o ID preenchido."],
      ["Veja a situação na hora", "Um resultado só por entregador, com a etiqueta Aprovado, Restrito ou Entregador dedicado."],
    ] },
    { versao: "0.12.0", tema: "Calendário mais útil", itens: [
      ["Veja quem volta de restrição", "O dia do Calendário mostra quantos voltam. Abra o dia para ver quem e a que horas, gerar a mensagem ou combinar um horário.", 'nav.modulos a[data-mod="calendario"]'],
      ["Convoque para as horas sem gente", "No planejamento do dia, Convocar traz as horas com falta e quem costuma rodar nelas. Copie a mensagem, mande no grupo e marque quem aceitou: todos entram nos combinados de uma vez."],
      ["Confira a chuva por hora", "O dia mostra as horas com chuva prevista, e Marcar atenção nessas horas avisa a equipe."],
      ["Compare com um dia parecido", "Em cada dia que vem, o dia passado mais parecido e como ele foi, com um botão para abrir."],
      ["Imprima o resumo da semana", "Abra uma semana no Calendário e clique em Resumo da semana: números, dias de risco, o que foi planejado e a semana seguinte, para copiar ou imprimir."],
    ] },
    { versao: "0.11.4", tema: "Todas as cidades", itens: [
      ["Veja todas as cidades juntas", "No Monitoramento, a aba Cidade ganhou Todas as cidades. A tabela Por cidade mostra primeiro as mais longe da meta, e um clique abre a cidade.", 'nav.modulos a[data-mod="monitoramento"]'],
      ["Descubra de onde vêm os atrasos", "A parte De onde vem mostra os motivos dos atrasos e em que etapa os pedidos foram cancelados."],
      ["Escolha um horário", "Clique num quadrado do mapa, como sábado 19h, e De onde vem mostra só aquele horário, com os parceiros de onde veio."],
      ["Vá direto resolver", "Cada origem tem um botão para a tela certa, já na cidade: entregadores, parceiros ou tempo até associar."],
    ] },
    { versao: "0.11.3", tema: "Monitoramento que mostra o porquê", itens: [
      ["Veja quem ainda não chamou", "Em Monitoramento › Parceiros, os ativados sem pedido agora são o primeiro grupo. Quem parou ou está chamando menos mostra o motivo: demora para associar e em que horário, pedidos atrasados, cancelados.", 'nav.modulos a[data-mod="monitoramento"]'],
      ["Escolha a cidade uma vez", "A cidade vale para Entregadores, Parceiros e Cidade, até você trocar. No topo da Cidade fica a meta, com Mês ou Semana, também na tela inicial."],
      ["Chame antes de parar", "Em Entregadores, os filtros Rodando menos e Novos. As etiquetas mostram combinado, dedicado, restrição e o que já foi visto ou resolvido hoje."],
      ["Planeje a partir do mapa", "Na Cidade, o horário escolhido diz se já tem aviso planejado e se o último ajudou. Abaixo, os horários com mais falta de entregador, as rotas grandes e de quem a cidade depende."],
      ["Encontre os Acordos em Parceiros", "A tela de Acordos saiu do Financeiro e virou uma aba de Parceiros.", 'nav.modulos a[data-mod="parceiros"]'],
    ] },
    { versao: "0.11.0", tema: "A página do entregador", itens: [
      ["Abra a ficha de qualquer lugar", "A ficha virou a página do entregador: clique em qualquer nome, ou busque pelo ID ou nome no topo (Ctrl+K). A antiga Consultar entregador leva para ela.", "#q-topo"],
      ["Veja o que precisa de atenção", "No começo da ficha, os problemas aparecem numerados, cada um com o botão para resolver: muitas entregas atrasadas, tratativa pendente, combinado não cumprido, parou de entregar e nomes diferentes."],
      ["Confira as entregas", "SLA dele e da cidade, entregas por dia, horários e lojas, em 7 ou 30 dias. Em vermelho, os dias com mais atrasos e as horas em que a cidade precisa e ele quase nunca está."],
      ["Resolva sem sair da ficha", "Gerar mensagem, Restrição preventiva, Criar contato e Combinar horário abrem ali mesmo, pelo botão Ações."],
      ["Filtre a linha do tempo", "Restrições, cadastro e planejamento juntos, com um filtro para cada um. Do lado, os comentários e quem responde pela cidade."],
    ] },
    { versao: "0.10.1e", tema: "Calendário no menu", itens: [
      ["Abra o Calendário direto pelo menu", "O Calendário saiu das abas do Monitoramento e virou um item próprio, logo abaixo dele. No celular, fica em Mais. Os links e avisos antigos continuam abrindo o dia certo.", 'nav.modulos a[data-mod="calendario"]'],
    ] },
    { versao: "0.10.1", tema: "Entregador dedicado", itens: [
      ["Dedique um entregador", "Na ficha do entregador, Dedicar entregador guarda os dias, os horários e o valor semanal de um combinado fixo, até alguém encerrar.", "nav.modulos a[data-grupo=\"entregadores\"]"],
      ["Dedicados nos calendários", "Os dias de risco da tela inicial, A semana do Atendimento e o Calendário mostram quem é dedicado e em que horário, sem precisar planejar."],
      ["Como foram os dedicados", "No Calendário, os dias que passaram mostram as horas com entrega, as horas livres e os pedidos cancelados sem entregador no horário de cada dedicado."],
    ] },
    { versao: "0.10.0", tema: "Tela inicial que leva às telas certas", itens: [
      ["Quadrinhos que levam à tela certa", "Na tela inicial, o quadro Entregadores novos tem 8 quadrinhos: cada um abre a tela com o número, o porquê e o que está relacionado.", "nav.modulos a[data-mod=\"monitoramento\"]"],
      ["Meta do mês mais clara", "No mês e meta lado a lado, com a barra; Ver os cancelamentos abre a Cidade com os cancelados sem entregador em destaque. A conta do que falta fica em Detalhes."],
      ["Restrições em linhas", "Restrições em andamento com os filtros Tratativa pendente, Preventiva e Terminam hoje, um botão principal e Ações em cada linha."],
      ["Tempo até associar no mapa", "Em Monitoramento › Cidade, o mapa tem o modo Até associar, com os entregadores ao mesmo tempo e quantos precisava."],
      ["Da busca para a ativação", "A busca do topo sem resultado e a ficha do entregador oferecem Enviar cadastro para aprovação."],
    ] },
    { versao: "0.9.2", tema: "Previsão e o que aconteceu", itens: [
      ["Compare a previsão com o dia", "No Calendário, abra um dia que já passou: o quadro Previsão × o que aconteceu mostra pedidos, atrasos, entregadores e tempo até associar previstos ao lado do que aconteceu, com o turno que mais fugiu da previsão.", 'nav.modulos a[data-mod="calendario"]'],
      ["Os avisos com todas as horas", "Nos gráficos de convocação e atenção do Como foi o planejamento, aparecem todas as horas do dia; as horas do aviso ficam em destaque."],
      ["Quadros de planejar em linhas", "Ativos, Bons para combinar, Começaram a rodar e Tarefas agendadas mostram cada entregador numa linha com um resumo em cima. Combinar abre os turnos ou Escolher horário, com das e às."],
    ] },
    { versao: "0.9.0", tema: "Como foi o planejamento", itens: [
      ["Veja se os combinados rodaram", "No Calendário, abra um dia que já passou: o quadro Como foi o planejamento mostra cada entregador combinado, as horas em que fez entregas e se rodou no horário, só uma parte, fora do horário ou não rodou.", 'nav.modulos a[data-mod="calendario"]'],
      ["A semana inteira de uma vez", "No botão da semana do Calendário, o mesmo quadro junta os dias que já passaram, com quantos combinados rodaram e quantas horas combinadas tiveram entrega. Copiar resumo leva tudo para a reunião."],
      ["Cadastros na medida certa", "No quadro Entregadores novos de um dia que vem, quando faltam entregadores aparecem três passos: cobrir as horas de mais movimento, chamar de volta quem parou de entregar e quantos cadastros pedir nas próximas 2 semanas, com a conta explicada. Criar tarefa já leva o número."],
    ] },
    { versao: "0.8.1", tema: "O entregador ainda não sabe", itens: [
      ["Segure a mensagem da restrição", "Ao registrar uma restrição, marque “O entregador não pode saber da restrição ainda”. Também dá para marcar depois, na restrição. Com a marca, Gerar mensagem mostra um aviso para falar com o responsável antes, com a observação entre parênteses.", 'nav.modulos a[data-grupo="entregadores"]'],
      ["Quem tira a marca", "Qualquer pessoa que registra restrições pode marcar. Tirar a marca (Entregador já pode saber) fica com monitorador, moderador ou quem marcou."],
      ["Resolva a restrição preventiva", "No Atendimento, em Com restrição agora → Preventiva, cada entregador tem Resolver: escreva o que foi conversado e a restrição sai na hora. Qualquer pessoa da equipe pode resolver."],
    ] },
    { versao: "0.8.0", tema: "Semana de segunda", itens: [
      ["A semana começa na segunda", "Em todas as telas a semana vai de segunda a domingo: Calendário, planejamento da semana, Análises, Resumo semanal, metas e parceiros."],
      ["Ativos com a última semana com dados", "No detalhe do dia, quando a semana ainda não tem entregas (os dados chegam com um dia de atraso), Ativos mostra a última semana com dados e diz quais dias."],
      ["Começaram a rodar com 20 dias", "O quadro mostra quem fez a primeira entrega nos últimos 20 dias; cada entregador sai da lista quando completa 20 dias de entregas."],
      ["Entregadores novos mais claros", "Com o tempo até associar abaixo de 1,5 min, o quadro diz que dá para melhorar, e não que falta gente. O número de aprovações fica como referência."],
    ] },
    { versao: "0.7.0", tema: "A semana planejada", itens: [
      ["Planeje a semana inteira", "No Calendário, clique em Semana ao lado de cada linha do mês: os mesmos quadros do dia com os números da semana, o mapa de 7 dias por hora, a observação da semana e Salvar a semana.", 'nav.modulos a[data-mod="calendario"]'],
      ["Gere os avisos pelo horário", "Clique num horário do mapa (ou num dos piores horários) e escolha Gerar aviso de convocação ou Pedir atenção na cidade. Dá para marcar vários no mesmo dia, e Marcar os piores horários da semana faz tudo de uma vez."],
      ["Repita o que funciona", "Os avisos podem se repetir nas próximas 2, 4 ou 8 semanas, ou até você tirar. Dá para tirar só de uma semana ou parar de repetir."],
      ["Cite qualquer quadro", "Todos os quadros têm Citar no planejamento, inclusive O que já temos. O que foi citado em qualquer dia aparece em Trabalhado nesta semana, também para o suporte."],
      ["Veja os piores horários", "Onde aparecia um pior horário, agora aparecem até três. No Atendimento, Atenção hoje fica no fim da semana, só com as cidades que têm horário grave hoje."],
    ] },
    { versao: "0.6.0", tema: "Detalhes de um entregador", itens: [
      ["Veja os detalhes de um entregador", "Em Tarefas para hoje, digite o nome ou o ID em Detalhes de um entregador: SLA, tempo médio por dia, lojas em que mais entrega, dias da semana em que roda e os horários em que a cidade tem pedidos e ele quase nunca está.", "nav.modulos a.item-inicio"],
      ["Planejamento com os quadros alinhados", "No Calendário, os quadros para planejar o dia ficam da mesma altura e o título do Planejamento do dia voltou ao padrão das outras telas."],
    ] },
    { versao: "0.5.0", tema: "Calendário que planeja", itens: [
      ["Planeje o dia pelo Calendário", "Abra um dia no Calendário: veja a previsão, os entregadores para chamar e monte o planejamento com horário de atenção, convocação e combinados. Gerar planejamento abre direto o dia de atenção que vem pela frente.", 'nav.modulos a[data-mod="calendario"]'],
      ["Receba o aviso do dia de risco", "Em dia de risco sem planejamento, o responsável pela cidade recebe um aviso com o horário de mais problema. A convocação e o horário de atenção viram avisos gerais na hora certa."],
      ["Registre o adicional combinado", "No dia seguinte ao combinado, a Minha fila lembra de registrar o adicional, com Feito e Não foi preciso."],
      ["Veja a semana da cidade no Atendimento", "O suporte vê A semana em [cidade], com o nível de cada dia e o que foi planejado, e quadros mais finos para o ID, os Avisos gerais e o Valor do bairro."],
      ["Comece pelos Pendentes", "Na Ativação, Pendentes é a primeira aba. O Novo cadastro abre pelo botão + Novo cadastro, com os seus últimos envios ao lado."],
    ] },
    { versao: "0.4.0", tema: "Entregadores mais perto", itens: [
      ["Envie o cadastro e veja a fila na mesma tela", "Na Ativação, a aba Cadastros tem o Novo cadastro em cima, ao lado de Você enviou hoje, e os Pendentes logo embaixo.", 'nav.modulos a[data-grupo="entregadores"]'],
      ["Registre a restrição e veja quem está com restrição", "Nas Restrições, a aba Restrições tem a Nova restrição em cima, ao lado de Você registrou hoje, e o Com restrição agora logo embaixo."],
      ["Resolva as tratativas na linha", "As Tratativas viraram uma tabela com pílulas por tipo, e Resolvida e Mensagem ficam na própria linha. Realocar, Ver a ficha e Detalhes ficam em Ações."],
      ["Consulte pelo campo do canto", "A aba Consultar saiu: digite o ID ou o nome no campo Consultar, no fim da linha das abas das Restrições. A lista Atenção saiu por enquanto."],
    ] },
    { versao: "0.3.0", tema: "Atendimento que acompanha", itens: [
      ["Acompanhe um entregador", "No Atendimento, cole o ID e use Acompanhar entregador: você recebe aviso de tudo o que acontecer com ele. Todo ID com nome tem Ver o perfil.", 'nav.modulos a.item-inicio'],
      ["Veja a nova tentativa", "Cadastro reprovado há 7 dias vira Nova tentativa e o responsável pela cidade é avisado: se o entregador reenviou, marque Reenviou; se não, o monitoramento encerra a tentativa."],
      ["Faça avisos de até 24 horas", "O Atendimento ganhou o mural de Avisos gerais, e o aviso geral agora fica na tela de 15 minutos a 24 horas."],
      ["Comemore o primeiro pedido", "Notícias sobre parceiros: quando um parceiro ativado recebe o primeiro pedido, vira notícia e quem ativou e o responsável pela cidade recebem um aviso."],
    ] },
    { versao: "0.2.0", tema: "Tarefas pessoais", itens: [
      ["Aceite ou devolva o que pedem para você", "Tarefa pedida para você espera o seu aceite por 24 horas. Sem aceite, ou se você devolver com o motivo, ela vai para a equipe e quem pediu é avisado.", 'nav.modulos a[data-mod="atividades"]'],
      ["Acompanhe o que você pediu", "A Minha fila separa o que é seu (Esperando seu aceite, Com você, Que você pediu) do que é da equipe."],
      ["Peça para o responsável da cidade", "Na Nova tarefa, Para quem mostra o nome do responsável pela cidade. Aprovar entregadores e parceiros também pode ser pedido para uma pessoa."],
      ["Veja os parceiros que estão subindo", "Em Tarefas para hoje, o quadro Parceiros ganhou o filtro Subindo: os que voltaram a chamar ou estão chamando mais."],
      ["Sugira restrição preventiva por atraso", "As sugestões da restrição preventiva também trazem quem passou de 20% de atrasos nos últimos 7 dias."],
    ] },
    { versao: "0.1.0", tema: "Cole o ID e pronto", itens: [
      ["Atenda só com o ID", "Para o suporte, o Início virou a tela Atendimento: cole o ID e veja o cadastro, as restrições e os atalhos para registrar sem trocar de tela. Resolução com parceiro avisa o responsável da cidade."],
      ["Registre sem saber o nome", "Restrição, adicional e cadastro pedem só o ID e a cidade; o nome chega sozinho com os dados do Tableau."],
      ["Reprove com mais de um motivo", "Marque todos os motivos: a mensagem gerada lista cada um e diz que basta reenviar para voltar à fila de aprovação.", 'nav.modulos a[data-grupo="entregadores"]'],
      ["Veja quem voltou ao suporte", "Nos Pendentes, quem voltou a perguntar sobe para o topo, e o reprovado que reenviou mostra o motivo de antes."],
      ["Escolha o tipo do adicional", "Registrar adicional tem duas opções: Bairro cobrado errado e Adicional combinado. Sem lançar no sistema, o código do pedido é obrigatório."],
    ] },
    { versao: "009z38", tema: "Cidades para todos", itens: [
      ["Peça cidades", "Em Avisos (e em Tarefas para hoje), Pedir cidades mostra todas as cidades. Numa cidade que já tem responsável, você pede para ser sub-responsável e recebe os avisos dela.", 'nav.modulos a[data-mod="avisos"]'],
      ["Veja todas as cidades", "Ainda sem cidade? A tela abre numa cidade e você escolhe qualquer outra no seletor."],
      ["Marque Vi ou Resolvido", "Resolvido conta como tarefa e aparece nas notícias; Vi só tira o caso da lista do dia."],
    ] },
    { versao: "009z37", tema: "Uma fila só", itens: [
      ["Veja tudo na Minha fila", "Minha fila e Da equipe viraram uma tela só: missões da equipe, o que precisa de você, as abertas e o que está em andamento.", 'nav.modulos a[data-mod="atividades"]'],
      ["Filtre pelo que interessa", "Os filtros no topo mostram quantos há de cada tipo; toque em um para ver só ele."],
      ["Abra o histórico quando quiser", "O filtro Histórico, à direita, mostra só as tarefas concluídas nos últimos 30 dias."],
      ["Leia cartões menores", "Cada tarefa vira um cartão curto; Detalhes abre o cartão completo, com comentários e checklist."],
      ["Saiba quando a restrição termina", "As tratativas não atrasam mais: o cartão mostra quando a restrição termina."],
    ] },
    { versao: "009z36", tema: "Nova tarefa", itens: [
      ["Crie tarefas numa aba só", "Tarefas abre em Nova tarefa: escolha o tipo, veja o que ele faz e preencha só o que ele pede.", 'nav.modulos a[data-mod="atividades"]'],
      ["Mande para o responsável da cidade", "A tarefa vai para o responsável pela cidade, para toda a equipe ou para pessoas escolhidas."],
      ["Veja a previsão de resolução", "Cada tipo mostra quanto costuma levar, como referência; as tarefas não têm mais prazo vencido."],
      ["Escolha o motivo da lista", "Contato com entregador e com estabelecimento têm motivos prontos; em Outro, conte nos detalhes."],
      ["Ganhe espaço na tela", "No computador, o título da tela fica na linha da busca, e Tarefas para hoje mostra até 5 parceiros que pararam de chamar."],
    ] },
    { versao: "009z35", tema: "Tela inicial mais direta", itens: [
      ["Encontre as tarefas no menu Tarefas", "O antigo menu Atividades agora se chama Tarefas.", 'nav.modulos a[data-mod="atividades"]'],
      ["Acompanhe as atividades da equipe", "As metas da equipe, como aprovar entregadores numa cidade, aparecem na tela inicial de todos, só com o andamento e quando foram criadas."],
      ["Veja todas as cidades", "O moderador abre Tarefas para hoje em qualquer cidade, pelo seletor Outra cidade."],
      ["Copie o ID direto da tratativa", "O cartão da tratativa na tela inicial tem Copiar ID, junto de Gerar mensagem e Resolvida."],
    ] },
    { versao: "009z34", tema: "Tarefas para hoje", itens: [
      ["Comece o dia pelas tarefas da sua cidade", "Quem é responsável por uma cidade abre o Comunique em Tarefas para hoje: os entregadores e parceiros que mais pesam nos indicadores e o que a equipe pediu, separados por cidade.", "#ola"],
      ["Marque o que já resolveu", "Cada caso tem Feito: ele sai da lista do dia e conta como tarefa concluída por você."],
      ["Veja como a cidade está", "O card da cidade mostra entregas no prazo e cancelamentos contra a meta, o que mais tira do SLA e o que está em atenção, como o próximo dia crítico do Calendário."],
      ["Deixe a tratativa se resolver sozinha", "Quando a restrição termina, a tratativa pendente dela é concluída sozinha; encerramento de parceria continua esperando alguém."],
    ] },
    { versao: "009z24", tema: "Metas no calendário", itens: [
      ["Veja os dias fora da meta do mês", "No Calendário, cada dia ganha um ponto a mais quando fica abaixo da meta de entregas em até 30 min e outro quando os cancelamentos passam da meta.", 'nav.modulos a[data-mod="calendario"]'],
      ["Entenda o dia pelos ícones", "Os dias mostram um ícone para cada coisa que deu ponto (chuva, tempo de entrega, cancelamentos, meta) e um alerta nos dias críticos ou extremos; a cor continua dizendo o nível."],
      ["Veja os feriados no calendário", "Feriados nacionais, do estado e da cidade somam 1 ponto no dia; o detalhe avisa quando a comparação foi com um feriado. Monitorador e moderador cadastram os feriados da cidade no fim do Calendário."],
      ["Olhe todas as cidades juntas", "O seletor de cidade do Calendário tem Todas as cidades, com as cidades da Regras de equipe somadas."],
    ] },
    { versao: "009z18", tema: "Monitoramento novo", itens: [
      ["Veja quem mais pesa e quem mais ajuda no SLA", "O Monitoramento abre em Entregadores: o SLA (entregas em até 30 min), o ranking do impacto de cada entregador e, ao clicar na linha, de onde vêm os atrasos. “Ver os pedidos atrasados” abre os pedidos dele, com Registrar restrição.", 'nav.modulos a[data-mod="monitoramento"]'],
      ["Acompanhe os parceiros em quatro grupos", "A aba Parceiros separa quem parou de chamar, quem está chamando menos, quem voltou e quem está chamando mais, com as barras das últimas 8 semanas."],
      ["Encontre os bairros e horários difíceis", "A aba Cidade mostra os bairros com mais demora para associar, as lojas com mais atrasos e o mapa de atrasos e cancelamentos por dia e hora."],
      ["Planeje os dias de risco", "A aba Calendário pinta cada dia pela chuva prevista, pelo tempo de entrega e pelos cancelamentos, comparando com a semana e o mês passados, e guarda o planejamento do dia."],
      ["Envie também os cancelados", "Em Enviar dados, o arquivo de etapas baixado com Status CANCELADO entra marcado como Cancelados, para todas as cidades de uma vez."],
    ] },
    { versao: "009z14", tema: "A rota, o bairro e quem parou de chamar", itens: [
      ["Veja quem saiu junto no mesmo pedido", "No Monitoramento, o cartão do pedido que saiu em rota tem “Ver a rota”: os outros pedidos, na ordem da entrega, com o bairro e o horário.", 'nav.modulos a[data-mod="monitoramento"]'],
      ["Saiba o bairro de cada entrega", "O cartão do pedido mostra cidade, bairro e loja, e as Análises dos pedidos ganharam o card dos bairros onde a entrega mais demora."],
      ["Descubra quem parou de chamar", "No Monitoramento, a aba Sem chamar mostra as lojas que pararam ou estão chamando menos e os parceiros ativados que ainda não chamaram, com Criar tarefa de contato e Registrar acordo.", 'nav.modulos a[data-mod="monitoramento"]'],
      ["Veja os pedidos acima de 35 minutos", "O Monitoramento agora avisa os pedidos que passam de 35 min do chamado até a entrega (antes eram 45)."],
      ["Veja os parceiros num lugar só", "Em Parceiros, a aba Parceiros ativos juntou o que era Ativações: o resumo da semana e as cidades no topo, a lista embaixo e o histórico por dia no fim."],
    ] },
    { versao: "009z12", tema: "Missão da equipe", itens: [
      ["Crie missões para a equipe toda", "Aprovar entregadores ou parceiros pedida para todos vira missão da equipe: todos participam, contam as aprovações de qualquer pessoa na cidade e ela fecha sozinha ao bater a meta. Pedida para pessoas escolhidas, continua só delas.", 'nav.modulos a[data-mod="atividades"]'],
    ] },
    { versao: "009z11", tema: "Atraso a partir de 30 min", itens: [
      ["Veja os atrasos a partir de 30 minutos", "As Análises dos pedidos agora contam como atraso o pedido com mais de 30 min do chamado até a entrega, como no dia a dia.", 'nav.modulos a[data-mod="analises"]'],
      ["Comece pelos horários mais críticos", "O card Quando o atraso acontece mostra os 5 piores horários, com a cor e o texto do nível (bem acima, acima, na média ou abaixo da média)."],
      ["Saiba o motivo de cada atraso", "A causa agora é a etapa que mais passou do próprio limite. A espera na loja aparece quando pesou mais que a rota."],
    ] },
    { versao: "009z10", tema: "Análises dos pedidos", itens: [
      ["Veja quando e por que os pedidos atrasam", "Nova aba Pedidos nas Análises, com os dados do Tableau: o mapa dos horários de atraso, o efeito das rotas com vários pedidos, os atrasos do entregador e as lojas lentas (preparo, espera e acima de 45 min). Os cards dessa leva têm a marca Tableau.", 'nav.modulos a[data-mod="analises"]'],
      ["Escolha o entregador certo quando o nome se repete", "No Monitoramento, o aviso de nome igual abre os entregadores com esse nome, com ficha e restrições, para escolher o ID de uma vez."],
    ] },
    { versao: "009z6", tema: "Pedidos fora do limite", itens: [
      ["Veja os pedidos que passaram do tempo", "Novo item Monitoramento no menu: os pedidos que demoraram mais de 15 min para chegar na loja ou mais de 45 min no total, com o entregador, o ID e onde o tempo foi gasto.", 'nav.modulos a[data-mod="monitoramento"]'],
      ["Decida pedido por pedido", "Nada vira restrição sozinho: “Confirmar restrição” mostra a punição prevista e registra por atraso; “Não vira restrição” guarda o motivo. Outro pedido do mesmo entregador no dia pode ser juntado à mesma restrição."],
      ["Envie os dados do Tableau", "O moderador escolhe os arquivos baixados do Tableau (etapas, Resumo e Tempo de entrega dos entregadores) e o Comunique junta tudo. Os dados chegam com um dia de atraso."],
    ] },
    { versao: "009z5", tema: "Casa certa", itens: [
      ["Veja a tela inicial mais enxuta", "O bloco “Seus números” saiu (os números estão em “Precisa de você” e nas Análises). As tarefas ganharam a faixa “Atividades em espera”, cada cartão diz quem pediu e com quem está; o moderador vê também as de toda a equipe.", "#precisa-lista"],
      ["Comece a digitar direto", "No computador, os formulários (Nova ativação, Nova restrição, Registrar adicional, Calculadora, Ativar parceiro) já abrem com o cursor no primeiro campo."],
      ["Confira o ajuste de bairro repetido", "Registrar o mesmo ajuste duas vezes (mesmo ID e pedido, ou mesmos bairros no dia) pergunta antes, como no adicional."],
      ["Leia um tempo só na tratativa", "O cartão mostra só “vence em…” ou “venceu há…”. Tarefa aguardando terceiro não aparece mais como vencida."],
      ["Veja tudo o que mudou desde a sua visita", "Quem ficou fora em várias atualizações vê todas aqui, abertas, e não só a última.", "#inicio-novidades button"],
    ] },
    { versao: "009z4", tema: "A mensagem certa na hora certa", itens: [
      ["Mande a mensagem pela tratativa", "O cartão da tratativa tem “Gerar mensagem”. Depois de copiar, um clique em “Contato feito” já conclui a tratativa.", 'nav.modulos a[data-mod="atividades"]'],
      ["Marque quando retornar ao entregador", "Ao comentar na ficha, escolha “Lembrar de retornar”: o lembrete aparece na sua Minha fila e no sino na hora certa."],
      ["Use as mensagens novas", "Adicional lançado e ajuste de bairro (em Lançamentos), prestação de contas pendente (na tela inicial) e confirmação de acordo (em Acordos)."],
      ["Escreva o aviso geral com um toque", "A janela do Aviso geral traz frases prontas, que um moderador ajusta em Mensagens prontas.", "#b-aviso-geral"],
      ["Veja quando o pedido de ajuda foi feito", "Pedir de novo não muda mais a hora do pedido: o cartão mostra quantas vezes ele foi repetido."],
    ] },
    { versao: "009z3", tema: "Mais rápido de achar", itens: [
      ["Aperte Ctrl+K em qualquer tela", "Abre uma busca que leva direto para o que você quer fazer (Nova restrição, Registrar adicional, Pendentes…) e acha entregadores e cadastros pelo nome ou ID.", "#q-topo"],
      ["Veja só o que vence hoje", "Na Minha fila, o botão “Vence hoje” mostra só as suas tarefas e tratativas que vencem até o fim do dia ou já venceram.", 'nav.modulos a[data-mod="atividades"]'],
      ["Abra Toda a equipe mais rápido", "Os registros da equipe carregam mais leves."],
    ] },
    { versao: "009z1", tema: "Base firme", itens: [
      ["Veja quanto falta para cada prazo", "Tratativas, tarefas e previsões dizem “vence em 2 h 10 min” ou “venceu há 40 min”; em âmbar quando falta pouco e em vermelho depois.", 'nav.modulos a[data-mod="atividades"]'],
      ["Leia os erros em português", "Quando algo dá errado no servidor, a mensagem diz em português o que aconteceu e o que fazer, no site e na extensão."],
      ["Continue de onde parou", "A tela não pisca mais a cada 30 segundos quando nada mudou, e o cursor não volta para o começo da página."],
    ] },
    { versao: "009y2b", tema: "Tudo mais claro", itens: [
      ["Leia o que aconteceu sem código", "Em Avisos, Toda a equipe mostra o que cada pessoa fez em palavras (ex.: “resolveu a pendência de”), nunca um código interno.", 'nav.modulos a[data-mod="avisos"]'],
      ["Toque com folga no celular", "Botões e abas ficaram maiores no celular, e as listas sem a faixa colorida ao lado: a situação está na etiqueta."],
      ["Pule o menu com o teclado", "Quem usa o teclado chega ao conteúdo pelo “Ir para o conteúdo”, o primeiro Tab da página."],
      ["Encontre o Painel das tarefas", "Nas Análises, a aba das tarefas agora se chama Painel das tarefas.", 'nav.modulos a[data-mod="analises"]'],
    ] },
    { versao: "009y2a", tema: "Resolva sem trocar de tela", itens: [
      ["Veja e resolva na tela inicial", "Em Precisa de você, “Ver” abre os cartões logo abaixo: aprove ou reprove um cadastro, pegue uma tarefa ou marque um lançamento sem sair da tela.", "#inicio-precisa"],
      ["Decida os cadastros em linhas", "Em Pendentes cada cadastro é uma linha com Aprovar e Reprovar; “Detalhes” abre o resto. A lista vem de 50 em 50."],
      ["Filtre o Histórico pela situação", "Os números do Histórico viraram filtros: clique em Aprovados, Aguardando análise e os outros para ver só eles."],
      ["Use a Minha fila do mesmo jeito", "Em Atividades, na Minha fila, os cadastros aguardando análise abrem como cartões ali mesmo.", 'nav.modulos a[data-mod="atividades"]'],
    ] },
    { versao: "009y1b", tema: "A mesa do dia", itens: [
      ["Comece pelo que precisa de você", "A tela inicial abre com o que está esperando por você, do mais urgente ao resto. Os atalhos ficam embaixo, numa linha.", "#inicio-precisa"],
      ["Acompanhe as atividades da equipe", "As tarefas que o sistema cria sozinho ficam em Atividades da equipe: todos participam, sem precisar aceitar, e elas fecham sozinhas ao bater a meta.", 'nav.modulos a[data-mod="atividades"]'],
      ["Navegue pela barra de baixo no celular", "No celular, Início, Entregadores, Atividades e Avisos ficam numa barra embaixo e o resto em Mais. No computador, o menu fica na lateral."],
      ["Siga seus primeiros passos", "Quem entrou há pouco na equipe vê uma lista curta para começar, na tela inicial."],
    ] },
    // 009y1: até 5 itens começando por verbo; o 3º campo (seletor) dá o "Mostrar onde" e vira o tour da versão
    { versao: "009y1", tema: "Mais rápido no dia a dia", itens: [
      ["Pegue tarefas pela Minha fila", "As 3 tarefas abertas mais urgentes da equipe aparecem na Minha fila, com o botão Eu faço, sem trocar de tela.", 'nav.modulos a[data-mod="atividades"]'],
      ["Mande a mensagem logo depois de decidir", "Ao aprovar ou reprovar um cadastro, o botão Gerar mensagem para o entregador já traz o nome e o que falta reenviar.", 'nav.modulos a[data-grupo="entregadores"]'],
      ["Enxergue melhor os campos", "Campos, botões e textos de exemplo ganharam mais contraste, no tema claro e no escuro."],
      ["Veja só o que mudou", "Esta janela agora mostra só a versão nova. As anteriores ficam em Versões anteriores, logo abaixo."],
    ] },
    { versao: "009x6", tema: "Missões da equipe", itens: [
      ["Tarefas automáticas contam para todos", "A tarefa \"Aprovar entregadores\" que nasce sozinha ao ativar um parceiro agora conta todos os entregadores aprovados na cidade desde que ela foi criada, não importa quem aprovou. As tarefas criadas por alguém continuam contando só as aprovações de quem pegou."],
      ["A meta fecha sozinha", "Quando a equipe bate a meta de uma tarefa automática, ela fecha sozinha e avisa todo mundo que participou."],
      ["Adicional repetido", "Se você registrar um adicional igual a um que já existe (mesmo entregador e mesmo pedido, ou mesmo valor no mesmo dia), o Comunique pergunta antes de gravar."],
      ["Encerramento revertido", "Reverter um encerramento de parceria fecha a tarefa de encerramento que estava pendente."],
      ["Mais segurança", "Quem sai da equipe deixa de ver os avisos do Comunique."],
      ["Restrição no lugar de bloqueio", "O que antes se chamava bloqueio agora se chama restrição em todas as telas, nos avisos e na extensão: Nova restrição, Com restrição agora, Histórico de restrições."],
      ["Avisos que importam", "Moderadores recebem o que é deles, o das suas cidades e o das cidades sem responsável. Quem quiser receber tudo liga a opção em Avisos. Aviso com mais de 7 dias sem ler deixa de contar."],
      ["Cidades sem responsável", "A tela inicial mostra quantas cidades estão sem responsável, com o atalho para pedir uma."],
      ["Suporte vê tudo", "O suporte passa a ver o Histórico da ativação e das restrições de toda a equipe, as tratativas de todas as cidades e quem está com restrição agora, só para acompanhar. Os avisos continuam só do que é dele."],
      ["Notícias rápidas", "As Notícias rápidas da tela inicial agora mostram as tarefas concluídas pela equipe."],
      ["Parceiros da semana", "Os parceiros ganharam um bloco próprio na tela inicial: quantos foram ativados nesta semana, a diferença para a semana passada e os 10 últimos."],
    ] },
    { versao: "009x", tema: "Casa em ordem", itens: [
      ["Listas mais leves", "O Histórico da ativação vem em páginas de 100, com Anterior e Próxima. As tratativas concluídas e as tarefas concluídas mostram as mais recentes, com o botão \"Ver mais\". A busca roda no banco e acha também os antigos."],
      ["Busca sem travar", "No Histórico, a busca espera você parar de digitar e redesenha só a lista."],
      ["Análises com horário", "As Análises dizem de quando são os números (\"Números de 14:32\") e têm o botão \"Atualizar\"."],
      ["Contadores certos", "O número de tarefas em aberto conta só as que você pode ver e pegar. Quem entra junto numa tarefa também passa a contá-la."],
      ["Ninguém fica com trabalho parado", "Quando alguém perde o acesso às restrições ou sai da equipe, as cidades e as tratativas dessa pessoa passam para os moderadores, e as tarefas que ela tinha pegado voltam a ficar abertas."],
      ["Avisos como foram escritos", "Pedidos de ajuda e avisos gerais chegam com o texto exatamente como a pessoa escreveu."],
    ] },
    { versao: "009w", tema: "Tela inicial mais limpa", itens: [
      ["Histórico de atualizações", "A faixa de novidades saiu da tela inicial. No lugar dela fica o botão \"Histórico de atualizações\", que mostra tudo o que mudou em cada versão."],
    ] },
    { versao: "009v", tema: "Tarefas à vista", itens: [
      ["Tarefas em aberto com número", "O menu Atividades e a aba Tarefas mostram quantas tarefas estão em aberto, esperando alguém pegar (as que você mesmo criou não contam)."],
    ] },
    { versao: "009u", tema: "Tudo conferido", itens: [
      ["De quem é esse ID?", "No Registrar adicional, ao digitar o ID aparece o nome e a cidade da ficha. Se o ID não tem ficha, o Comunique pede o nome em vez de adivinhar."],
      ["Menos alarme falso", "Na revisão de um cadastro, o quadrinho de histórico não aparece mais quando o único registro do ID é o próprio cadastro."],
      ["Atividades com número", "O menu Atividades mostra quantas pendências estão com você, como os outros menus."],
      ["Novidades numa linha", "Esta faixa agora ocupa uma linha só, com a última atualização. Clique nela para ver o histórico."],
      ["CPF fora dos textos", "Se alguém escrever um CPF num comentário, observação ou aviso, ele é trocado por \"[CPF removido]\" ao salvar."],
      ["Avisos mais limpos", "Os avisos mostram o nome do entregador, sem o código. A busca da tela de Avisos continua achando pelo ID."],
      ["Sino no celular", "A lista de avisos do sino agora cabe inteira na tela do celular."],
      ["Mais rápido", "A tela inicial carrega mais rápido: a conta dos entregadores de atenção ficou bem mais leve."],
      ["Cores ajustadas", "No tema escuro, a Tratativa, os acordos vencidos e o foco do teclado no topo ficaram fáceis de ler, e os links ganharam cor própria."],
    ] },
    { versao: "009t", tema: "Extensão do Comunique", itens: [
      ["Comunique no Chrome", "Saiu a extensão do Comunique: o número de avisos no ícone, notificação de pedido de ajuda, o Comunique no painel lateral e atalhos para as telas mais usadas."],
      ["Um clique do painel para o Comunique", "Na tela do entregador no Quero Log e no Crisp, a extensão mostra os botões Cadastrar, Nova ativação, Aplicar restrição e Adicional, que abrem o formulário já com o ID, o nome e a cidade. Você confere e salva."],
    ] },
    { versao: "009s", tema: "Sem CPF", itens: [
      ["CPF fora do Comunique", "Para proteger os dados dos entregadores (LGPD), o Comunique não guarda mais CPF: o campo saiu do Novo cadastro, nenhuma tela mostra CPF e os que estavam guardados foram apagados."],
      ["ID obrigatório", "Todo cadastro novo precisa do ID do entregador. É o ID que evita cadastro repetido."],
    ] },
    { versao: "009r", tema: "O Dino em tudo", itens: [
      ["Sem roxo sobrando", "Os últimos pedaços da cor antiga sumiram: o atalho Cadastrar entregador, o gráfico de adicionais do Financeiro, as sombras e a página de Privacidade agora estão nas cores do Dino."],
      ["Sem texto quebrado", "A Calculadora de bairro e o Painel das tarefas mostravam uma palavra solta, sem sentido, em alguns casos. Corrigido."],
    ] },
    { versao: "009q", tema: "Cara nova: o Dino", itens: [
      ["Identidade própria", "O Comunique ganhou a identidade dele: verde-floresta no topo, jade nos destaques, âmbar no que pede atenção e areia no fundo. Saem as cores da Quero Delivery."],
      ["O símbolo", "A cabeça de dino com duas plaquinhas âmbar aparece no topo, na tela de entrada e no ícone do app instalado (se você já instalou, o ícone novo chega na próxima atualização do navegador)."],
      ["Letras mais fáceis de ler", "Títulos e números grandes em Manrope, o resto em Inter, feita para telas: números e tabelas mais legíveis."],
    ] },
    { versao: "009p", tema: "Bairros sem repetição", itens: [
      ["Bairro com nome parecido", "Cadastrou um bairro com o nome quase igual a outro (Aldemar e Ademar, Várzea e VARZEA)? O Comunique entende que é o mesmo: o nome novo vira outro nome dele, com o mesmo valor. Se a dúvida for maior, ele pergunta antes."],
      ["Calculadora mais esperta", "Na Calculadora de bairro, um erro pequeno de digitação no nome do bairro não atrapalha mais: ela mostra qual bairro entendeu."],
      ["Juntar bairros repetidos", "Em Tarifas dos bairros, quem edita vê os pares com nome parecido que já existem e pode juntar (fica o valor escolhido) ou marcar que são diferentes."],
    ] },
    { versao: "009o", tema: "Tudo no lugar", itens: [
      ["Avisos arrumados", "A tela de Avisos ficou mais organizada: as duas caixas de configuração lado a lado e os filtros juntos num painel. “Só os não lidos” voltou a ficar ao lado da caixinha."],
      ["Listas sem buracos", "Avisos, Registros e as listas de cartões não deixam mais um espaço em branco no fim enquanto você rola."],
      ["Celular", "Os cartões de Pendentes e os filtros dos Históricos não passam mais da borda da tela no celular."],
    ] },
    { versao: "009n", tema: "Comunique no seu computador", itens: [
      ["Instalar como app", "Quando o navegador permitir, aparece o botão Instalar no topo: o Comunique ganha ícone próprio e abre numa janela só dele, como um programa."],
      ["Tour das novidades", "Depois desta janela, uns balõezinhos mostram onde ficou o que mudou. Aparecem uma vez só."],
      ["Lançamentos mais leves", "Listas com muitos lançamentos ficaram mais leves para rolar."],
    ] },
    { versao: "009m", tema: "Tudo mais perto", itens: [
      ["Avisos no menu", "Avisos agora é um item do menu de cima, com duas abas: Para mim (os seus avisos) e Toda a equipe (o que antes ficava em Registros). O sino continua levando para lá."],
      ["Minha fila", "Em Atividades, “Pendências” virou Minha fila: as tarefas para você ou com você aparecem com o cartão completo, dá para aceitar e concluir ali mesmo."],
      ["Painel nas Análises", "O Painel das tarefas mudou para Análises → Tarefas, junto com os outros números."],
      ["Cadastrar entregador em janela", "Cadastrar entregador abre numa janela por cima da tela, pelo botão da tela inicial, pelo Consultar entregador ou pela busca. Saiu da barra de Entregadores."],
    ] },
    { versao: "009l", tema: "Com as cores da Quero", itens: [
      ["Cores da Quero Delivery", "O Comunique ganhou as cores da marca: o roxo no topo e nos botões, o amarelo no item do menu em que você está e o rosa nos números de alerta."],
      ["Ordenar as tabelas", "Em Lançamentos, Tarifas dos bairros, Regras de equipe e Operadores, clique no nome da coluna para ordenar (de novo, inverte). A ordem fica mesmo quando a lista atualiza."],
      ["Busca grifada", "O que você digitou aparece grifado nos resultados da busca do topo, nos Avisos e nos Registros."],
      ["Interruptores", "As preferências de avisos e de sons viraram interruptores de liga/desliga."],
      ["Tabelas longas", "Lançamentos e Tarifas rolam por dentro, com o cabeçalho sempre à vista e uma sombrinha avisando que tem mais embaixo."],
    ] },
    { versao: "009k", tema: "Menos telas", itens: [
      ["Menos telas", "As Tarifas dos bairros agora ficam dentro da Calculadora de bairro (é só abrir “Tarifas dos bairros” no fim da tela)."],
      ["Pendentes nos Lançamentos", "Os seus adicionais e ajustes que faltam lançar ficam no topo da aba Lançamentos, com o número na aba. Os links antigos continuam levando para o lugar certo."],
    ] },
    { versao: "009j", tema: "Leve e veloz", itens: [
      ["Troca de tela suave", "Mudar de tela ou de aba agora desliza: o destaque do menu acompanha e nada pisca. (Quem pediu menos movimento no computador continua com a troca na hora.)"],
      ["Tema escuro", "Novo botão de lua no topo: deixa o Comunique escuro (ou claro) só para você. Tocar de novo volta a seguir o computador."],
      ["Copiar o ID", "Ao lado do ID na ficha e nos cartões tem um botãozinho de copiar: um clique e ele está na área de transferência."],
      ["Tarefas mais enxutas", "Os cartões de tarefa ficaram mais curtos: quem pediu, quando, para quem e o prazo numa linha só; o tempo junto do andamento."],
      ["Sem tela piscando", "Enquanto carrega, aparece o formato da lista em vez de “Carregando…”; janelas e avisos entram suavemente; os campos de texto crescem com o que você escreve."],
      ["Avisos sempre à vista", "O aviso de “copiado”, “salvo” etc. aparece por cima das janelas abertas, e a tira do sino fecha com Esc ou clicando fora."],
      ["Horário de Brasília", "Datas e horas aparecem sempre no horário de Brasília, mesmo num computador com outro fuso."],
    ] },
    { versao: "009g", tema: "Tarefas em equipe", itens: [
      ["Parceiro novo puxa entregadores", "Ativou um parceiro? Nasce sozinha a tarefa “Aprovar 5 entregadores” na cidade dele, aberta para a equipe. Se já existe uma na cidade, ela só sobe 5."],
      ["Entrar junto", "Nas tarefas de aprovar entregadores e parceiros, quem aceita não fecha para os outros: dá para “Entrar junto”, e as aprovações de todo mundo contam na mesma meta."],
      ["Tira de avisos", "A tira do sino ficou um pouco mais larga."],
      ["Mensagens prontas", "Agora dá para escolher também restrição temporária, encerramento de parceria, liberação antes do prazo e aviso de infração leve, escolhendo o entregador com restrição (tudo já vem preenchido) ou preenchendo à mão."],
      ["Ficha do entregador automática", "Todo adicional, ajuste de bairro ou cadastro na ativação com o ID e o nome do entregador já cria a ficha dele, se ainda não existe. No próximo lançamento, basta o ID: nome e cidade vêm sozinhos."],
      ["Ativações", "Em Parceiros, a aba Ativações (antes Por cidade) mostra quantos parceiros entraram nesta semana comparado à semana passada, cada cidade e o histórico: “Fulano ativou tal parceiro em tal cidade!”."]] },
    { versao: "009f", tema: "Parceiros completo e Notícias rápidas", itens: [
      ["Parceiros ativos", "A lista de todos os parceiros ativados, com busca, filtro por cidade e “Só os que eu ativei”."],
      ["Por cidade", "Cada cidade com os parceiros ativos, quantos entraram nos últimos 30 dias, o último ativado e quem mais ativou."],
      ["Notícias rápidas", "Na tela inicial: cada parceiro ativado vira uma notícia comemorativa com o nome de quem ativou, por 7 dias."]] },
    { versao: "009e", tema: "Parceiros", itens: [
      ["Ativar parceiro", "Menu Parceiros (e o botão na tela inicial): registre o estabelecimento que você ativou, com a cidade e uma observação. A lista de todos os parceiros tem busca e filtro por cidade."],
      ["Aprovar parceiros e entregadores", "As tarefas “Aprovar parceiros” e “Aprovar entregadores” (quantidade e cidade, para você ou para alguém) contam sozinhas cada aprovação que a pessoa faz na cidade. Dá para concluir à mão quando quiser."],
      ["Contou para…", "Depois de aprovar um entregador ou ativar um parceiro, o aviso mostra em quais tarefas suas a aprovação entrou."],
      ["Metas de aprovação", "Nas suas metas, os tipos de aprovação contam direto as aprovações do dia ou da semana."],
      ["Testar avisos e sons", "Em Equipe → Regras de equipe (para todos), o botão “Testar avisos e sons” toca cada nível e testa a notificação do sistema neste navegador."]] },
    { versao: "009d3", tema: "Painel das tarefas", itens: [
      ["Painel", "Atividades → Painel: o que está aberto agora, o que foi feito no período, no prazo e em quanto tempo, por tipo, por cidade e por dia e hora. Cada um vê a própria linha; a liderança vê a de todos."],
      ["Suas metas (em teste)", "Crie metas só suas (ex.: 5 tarefas por dia). O progresso conta sozinho com as tarefas que você concluir."],
      ["Tarefas que se repetem", "No fim da aba Tarefas: uma tarefa que aparece sozinha todo dia, toda semana ou todo mês, já com o checklist."],
      ["Revisão de qualidade", "Os moderadores sorteiam tarefas concluídas para conferir; quem fez recebe o retorno."]] },
    { versao: "009d2", tema: "Tarefas em cards", itens: [
      ["Tarefas por tipo", "Em Atividades → Tarefas, “Nova tarefa” tem tipos com os campos certos: Ativar entregadores, Ativar parceiro, Fazer contato, Contato com entregador, Pedido com problema, Pagamento ao entregador, Revisar registro, Criar comunicado, Procurar entregador ou texto livre."],
      ["Pedir ou registrar", "Peça para alguém, para a equipe, ou registre o que você já fez (entra direto nos seus números)."],
      ["Prazo e tempos", "Cada tipo tem um prazo padrão (o moderador ajusta). O card mostra quanto esperou até alguém pegar e quanto levou. “Aguardando terceiro” pausa o relógio."],
      ["Progresso", "Ativar entregadores conta sozinho os cadastros aprovados da cidade; nos outros com meta é só tocar em +1."],
      ["Checklist, comentários e ", "Checklist dentro da tarefa, comentários com @ para avisar alguém e “Agradecer” quem fez."],
      ["Pegar a próxima", "O botão escolhe a tarefa mais justa para você: primeiro as pedidas para você, depois a de prazo mais perto."]] },
    { versao: "009d", tema: "Acontecendo agora", itens: [
      ["Pedir ajuda", "Na tela inicial, “Pedir ajuda”: escolha Monitoramento, Suporte (Crisp) ou Suporte (Blip). Toda a equipe vê, com som, por 10 minutos ou até alguém tocar em “Eu ajudo”. Ninguém pegou? Peça de novo ou mande para os moderadores."],
      ["Aviso geral", "“Aviso geral” deixa um recado na tela inicial de todos pelo tempo que você escolher (até 12 h). Quem criou ou um moderador encerra antes."],
      ["Passar o turno", "“Passar o turno”: o panorama do turno, um recado e, tarefa por tarefa, o que você passa para alguém, deixa aberto ou mantém para continuar quando voltar. Perto das 18h o app lembra."],
      ["Acontecendo agora", "Os pedidos de ajuda, os avisos gerais, as passagens de turno e as pendências (como “Aguardando prestação de contas”) ficam juntos no topo da tela inicial."],
      ["Acordos com parceiros", "Em Financeiro → Acordos: estabelecimento, cidade, o que foi acordado e quando vence. No dia do vencimento, um aviso vermelho aparece no topo da tela inicial de todos e só sai quando alguém marcar “Ajuste feito”."],
      ["Sons", "Avisos novos tocam um som conforme a urgência (4 níveis; o pedido de ajuda é o mais forte). Em Atividades → Avisos você ouve cada um, desliga o que quiser e liga a notificação do sistema."]] },
    { versao: "009c", tema: "Mensagens prontas e agravante", itens: [
      ["Gerar mensagem", "Depois de registrar uma restrição ou uma leve (e no Histórico), o botão “Gerar mensagem” traz o texto pronto, já com o nome do entregador, o motivo, a regra explicada e o tempo. É só copiar."],
      ["Restrição temporária", "Nas mensagens ao entregador, a palavra usada é sempre “restrição temporária”."],
      ["Agravante", "Algumas infrações têm agravante na política (ex.: não responder o suporte em 8 horas na retenção). Marque a caixinha no Nova restrição e a punição sobe."],
      ["Avisos rápidos", "Retenção de valores ainda não resolvida? Marque “Não” em “Já foi solucionado?” e ela fica na tela inicial de todos como “Aguardando prestação de contas”, até alguém marcar como resolvido."],
      ["Mensagens prontas", "Em Ferramentas: engajamento de entregadores (3 opções de texto cada) e o primeiro contato com o parceiro, que avisa do PDF e do áudio. Sem o nome do entregador, o “movimento alto” sai para a cidade toda."],
      ["O que diz cada regra", "A explicação de cada infração, tirada da política, fica em Ferramentas → Mensagens prontas."]] },
    { versao: "009b", tema: "Ferramentas do dia a dia e o Financeiro", itens: [
      ["Calculadora de bairro", "Em Ferramentas: o cliente informou um bairro e a entrega terminou em outro? Escolha os dois e veja quanto falta pagar ao entregador. Dá para registrar o ajuste ali mesmo."],
      ["Tarifas dos bairros", "Quanto cada bairro custa e quanto o entregador recebe (valor menos a taxa do log), por cidade."],
      ["Registrar adicional", "No Financeiro: valor da entrega, do pedido e o combinado; o app calcula o adicional. Com botões de adicional rápido (+R$ 2, +R$ 5…)."],
      ["Adicionais pendentes", "Registrou e ainda não lançou no sistema? Fica na sua lista de pendentes, com o número no menu, até alguém lançar."],
      ["Lançamentos e números", "Quanto se paga a mais por cidade, motivo, tamanho do pedido, origem (QD ou outros), mercado e os bairros mais trocados."],
      ["Regras pela política", "As punições seguem a Política de Boas Práticas e Conduta (continuam editáveis em Restrições → Regras)."],
      ["Aviso de adicional", "O responsável da cidade recebe um aviso a cada adicional ou ajuste (dá para silenciar em Avisos)."]] },
    { versao: "008d", tema: "De olho em tudo (e só no que importa)", itens: [
      ["De olho nele", "Na ficha do entregador, “Ficar de olho”: você recebe tudo o que acontecer com ele (restrição, leve, comentário, cadastro), de qualquer cidade."],
      ["Seguir cidade", "Em Avisos, “O que você acompanha e recebe”: siga as cidades que quiser, mesmo sem ser a responsável."],
      ["Silenciar o que não precisa", "Escolha que tipos de aviso receber. O que é para você e o “de olho nele” sempre chegam."],
      ["Leves agrupadas", "As infrações leves viram um aviso só por cidade e dia, que vai somando: “3 infrações leves novas em LAGARTO hoje”."],
      ["Previsão vencida", "Passou a previsão que você deu para um cadastro, tratativa ou atividade? Você recebe um aviso."],
      ["Resumo do dia no sino", "Ao abrir o sino: o que rolou hoje na equipe e quantos registros você fez."],
      ["O suporte revisa a planilha", "O cartão “Revisar registros da planilha” agora abre a lista também para o suporte."],
      ["Operadores logísticos com aba própria", "Em Equipe: a aba Operadores logísticos tem o responsável por eles e a lista com os contatos. A Regras de equipe ficou só com as cidades."],
      ["Histórico de restrições mais completo", "Como o da ativação: quadrinhos com os totais (clique para filtrar), “Só os que eu registrei” e o histórico de cada registro ao clicar na linha."],
    ] },
    { versao: "008c", tema: "Tudo mais à mão", itens: [
      ["Tela inicial com atalhos", "Nova ativação, Nova restrição, Cadastrar entregador, Sugerir atividade e Registros viraram botões grandes, logo no início. Os seus números ficaram embaixo, mais discretos."],
      ["Começa pelo que mais se faz", "Ativação abre no Novo cadastro (Pendentes vem em seguida, com o número na aba) e Restrições abre no Nova restrição (depois, as Tratativas)."],
      ["Menos telas", "“Meus cadastros” e “Meus registros” viraram o Histórico de cada módulo (quem é do suporte vê ali só o que enviou). Os Painéis viraram parte das Análises."],
      ["Análises simples e complexas", "Nas simples: por que não aprovou, quem sai da restrição hoje, com restrição por cidade, quando você registra (e o seu pico), o que você fez no período, gráficos por dia e mais. Nas complexas: qual infração mais se repete, escada da reincidência, cidades, tempo de resposta da ativação, punições desfeitas e por pessoa."],
      ["Mais leve", "O app só recarrega as listas quando algo mudou de verdade: menos espera e menos consumo."],
    ] },
    { versao: "008b", tema: "Espião ou fofoqueiro? Virou rede social?", itens: [
      ["Sino com tira", "Clique no sino: os avisos recentes abrem ali mesmo. Clicar num aviso leva direto para a ficha ou o cadastro."],
      ["Avisos com busca e filtros", "Busque por nome, ID, cidade ou palavra; filtre por tipo, cidade ou só os não lidos."],
      ["Sua cidade, seus avisos", "O responsável da cidade recebe tudo o que acontece nela; os moderadores recebem tudo. Cidade sem responsável? Peça para ser a responsável na tela de Avisos."],
      ["O suporte também revisa", "Registros marcados “revisar” e os que você registrou podem ser corrigidos pelo suporte (com motivo); e “Os dados estão certos” nos cadastros."],
    ] },
    { versao: "008", tema: "Espionagem profissional", itens: [
      ["Cadastrar entregador", "A ficha do entregador (ID, nome e cidade) pode ser criada sem ativar nem aplicar restrição."],
      ["Menu mais enxuto", "Ativação, Restrições e Cadastrar entregador ficam dentro de Entregadores, numa segunda barra."],
      ["Busca do topo mais esperta", "A busca acha também comentários sobre entregadores e os seus avisos."],
      ["Casos suspeitos: em revisão", "A tela de casos saiu por enquanto e vai voltar revisada."],
    ] },
  ];
  const NOVIDADES = { tema: VERSOES[0].tema, versoes: VERSOES, itens: VERSOES.flatMap((v) => v.itens) };

  // grava na hora (o evento "close" chega um instante depois; recarregar logo em seguida perderia a marca)
  const marcarVisto = () => { try { localStorage.setItem("comunique-novidades", VERSAO); } catch (_) {} };
  // 009y1 (A15-06): a janela mostra só a versão nova (escrita em até 5 itens, começando por verbo); as anteriores
  // ficam recolhidas em "Versões anteriores". Item com seletor (3º campo) ganha "Mostrar onde", que aponta na tela.
  function mostrarNovidades() {
    let visto = null;
    try { visto = localStorage.getItem("comunique-novidades"); } catch (_) {}
    if (visto === VERSAO) return setTimeout(iniciarTour, 600);  // 009n: janela já vista: o tour pode aparecer
    // 009z5 (A15-20): todas as versões que a pessoa ainda não viu ficam abertas ("Desde a sua última visita");
    // quem nunca viu nenhuma (ou tem uma marca desconhecida) vê só a última
    const ix = VERSOES.findIndex((v) => v.versao === visto);
    const novas = ix > 0 ? VERSOES.slice(0, ix) : VERSOES.slice(0, 1);
    const [atual, ...antigas] = VERSOES;
    const outrasNovas = novas.slice(1);
    const bloco = (v, i) => el("div", { class: "bloco-versao" + (i ? " antiga" : "") },
      el("h4", { text: i ? v.tema : `Agora: ${v.tema}` }),   // 009u: sem os códigos internos das versões
      el("ol", { class: "novidades" }, v.itens.map(([t, x, sel]) => el("li", {}, el("b", { text: t + ": " }), x,
        !i && sel ? el("button", { class: "btn link small mostrar-onde", type: "button", onclick: () => { marcarVisto(); d.close(); setTimeout(() => iniciarTour([[sel, t, x]]), 250); } }, "Mostrar onde") : null))));
    const resto = antigas.slice(outrasNovas.length);
    const d = janela("O que há de novo",
      bloco(atual, 0),
      outrasNovas.length ? el("div", { class: "desde-visita" }, el("h4", { class: "meta", text: "Desde a sua última visita, também mudou:" }), ...outrasNovas.map((v, i) => bloco(v, i + 1))) : null,
      resto.length ? el("details", { class: "versoes-antigas" }, el("summary", { text: `Versões anteriores (${resto.length})` }), ...resto.map((v, i) => bloco(v, i + 1 + outrasNovas.length))) : null,
      el("div", { class: "actions" }, el("button", { class: "btn primary", type: "button", onclick: () => { marcarVisto(); d.close(); } }, "Entendi")));
    d.addEventListener("close", marcarVisto);  // o e o Esc também contam como visto
    d.addEventListener("close", () => setTimeout(iniciarTour, 300));  // 009n: depois da janela, o tour mostra onde fica o que mudou
  }

  // ---------- 009n: tour das novidades (persistent-app-tours) ----------
  // Balõezinhos que apontam para o que mudou nesta versão, um de cada vez. popover="manual" (não some com um clique
  // fora), role="dialog" com título, e o foco vai para dentro do balão. Sem anchor positioning no navegador, a posição
  // é calculada pelo tamanho do alvo. Aparece uma vez por versão (localStorage "comunique-tour").
  // 009y1 (A15-06): o tour da versão sai dos próprios itens de VERSOES que têm seletor; sem nenhum, fica o último tour (já visto)
  const TOUR_ANTIGO = { versao: "009m", passos: [
    ['nav.modulos a[data-mod="avisos"]', "Avisos agora fica aqui", "Para mim: os seus avisos. Toda a equipe: o que antes ficava em Registros. O sino continua levando para cá."],
    ['nav.modulos a[data-mod="atividades"]', "Minha fila", "Em Atividades, a Minha fila junta tudo o que está com você, com os cartões completos das suas tarefas."],
    ['nav.modulos a[data-mod="analises"]', "O Painel mudou de lugar", "O Painel das tarefas agora fica em Análises → Tarefas."],
  ] };
  const passosDaVersao = VERSOES[0].itens.filter((x) => x[2]).map(([t, x, sel]) => [sel, t, x]);
  const TOUR = passosDaVersao.length ? { versao: VERSAO, passos: passosDaVersao } : TOUR_ANTIGO;
  let tourAtivo = false;
  // avulso = um passo só, pedido pelo "Mostrar onde" (não marca o tour da versão como visto)
  function iniciarTour(avulso) {
    let visto = null;
    try { visto = localStorage.getItem("comunique-tour"); } catch (_) {}
    if (tourAtivo || (!avulso && visto === TOUR.versao) || document.querySelector("dialog:modal") || !App.u.temPopover) return;
    const passos = (avulso || TOUR.passos).map(([sel, t, x]) => [App.alvoVisivel ? App.alvoVisivel(sel) : sel, t, x])
      .filter(([sel]) => { const n = document.querySelector(sel); return n && n.offsetParent; });
    if (!passos.length) return;
    tourAtivo = true;
    const acabar = () => { if (!avulso) try { localStorage.setItem("comunique-tour", TOUR.versao); } catch (_) {} tourAtivo = false; caixa.remove(); };
    const titulo = el("h3", { id: "tour-titulo" }), texto = el("p", { class: "meta" }), contagem = el("span", { class: "meta" });
    const proximo = el("button", { class: "btn primary small", type: "button" }), pular = el("button", { class: "btn link", type: "button", onclick: acabar }, "Pular");
    const caixa = el("div", { class: "tour-passo", id: "tour-passo", popover: "manual", role: "dialog", "aria-labelledby": "tour-titulo" },
      el("span", { class: "tour-seta", "aria-hidden": "true" }), titulo, texto, el("div", { class: "actions" }, contagem, el("span", { class: "spacer" }), pular, proximo));
    document.body.append(caixa);
    let i = 0;
    const mostrar = () => {
      const [sel, t, x] = passos[i], alvo = document.querySelector(sel);
      if (!alvo) return acabar();
      titulo.textContent = t; texto.textContent = x; contagem.textContent = `${i + 1} de ${passos.length}`;
      proximo.textContent = i < passos.length - 1 ? "Próximo" : "Entendi";
      proximo.onclick = () => { if (++i < passos.length) mostrar(); else acabar(); };
      if (!caixa.matches(":popover-open")) caixa.showPopover();
      // 009z5: o alvo fora da tela levava o balão junto; rola até ele e, sem espaço embaixo, põe o balão em cima
      alvo.scrollIntoView({ block: "center", behavior: "instant" });
      const r = alvo.getBoundingClientRect(), w = Math.min(320, innerWidth - 24);
      const left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2));
      Object.assign(caixa.style, { top: `${r.bottom + 12}px`, left: `${left}px`, width: `${w}px` });
      const h = caixa.offsetHeight;
      if (r.bottom + 12 + h > innerHeight - 8) caixa.style.top = `${Math.max(8, r.top - h - 12)}px`;
      caixa.style.setProperty("--seta-x", `${r.left + r.width / 2 - left}px`);
      proximo.focus();  // o foco vai para dentro do balão (teclado e leitor de tela percebem o passo novo)
    };
    mostrar();
  }

  App.aoEntrar.push(() => { form.hidden = false; }, mostrarNovidades);
  App.novidades = { VERSAO, NOVIDADES, TOUR, mostrar: () => { try { localStorage.removeItem("comunique-novidades"); } catch (_) {} mostrarNovidades(); } };
})();
