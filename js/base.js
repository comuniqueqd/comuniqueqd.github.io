// Base do app: utilidades, login, rotas entre módulos e carregamento comum.
// Cada módulo (js/inicio.js, js/ativacao.js, js/bloqueios.js, js/atividades.js, js/equipe.js)
// se registra com App.modulo({...}); este arquivo decide qual tela mostrar e quando recarregar.
(() => {
  "use strict";
  const App = (window.App = { modulos: {}, ordem: [], aoEntrar: [] });

  // ---------- utilidades ----------
  const $ = (s) => document.querySelector(s);
  // 009u: nenhuma tela mostra emoji (regra do usuário). Textos que vêm do banco ou que a equipe escreveu passam por aqui;
  // as mensagens prontas de WhatsApp ficam com os emojis porque vão para o .value das caixas de texto, que não passa por aqui.
  const EMOJI = /\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*[\u{1F3FB}-\u{1F3FF}]?/gu;
  const semEmoji = (t) => {
    const s = String(t);
    if (!EMOJI.test(s)) return s;
    EMOJI.lastIndex = 0;
    return s.replace(EMOJI, "").replace(/[ \t]{2,}/g, " ").replace(/^[ \t]+/, "");
  };
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "icone") { if (App.ic) n.append(App.ic(v)); continue; }   // 009u: ícone próprio antes do texto
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = semEmoji(v);
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) n.append(k.nodeType ? k : document.createTextNode(semEmoji(k)));
    return n;
  };
  const onlyDigits = (s) => String(s || "").replace(/\D/g, "");
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // 009j: datas e horas sempre no horário de Brasília (o mesmo do banco), mesmo num computador com outro fuso
  const FUSO = "America/Sao_Paulo";
  const diaChave = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: FUSO });  // AAAA-MM-DD em Brasília
  const dt = (iso) => iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: FUSO }) : "";
  const dia = (iso) => new Date(iso + (String(iso).length === 10 ? "T12:00:00" : "")).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: FUSO });
  function duracao(iso) {
    const min = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
    if (min < 60) return { txt: `${min} min`, velho: false };
    const h = Math.round(min / 60);
    if (h < 24) return { txt: `${h} h`, velho: h >= 12 };
    const d = Math.round(h / 24);
    return { txt: `${d} dia${d > 1 ? "s" : ""}`, velho: true };
  }
  const num = (v) => (v == null ? "—" : String(v));
  const horas = (h) => h == null ? "—" : h < 1 ? Math.round(h * 60) + " min" : String(h).replace(".", ",") + " h";
  // 009i (Modern Web Guidance): avisos flutuantes em popover="manual", na camada de cima da página. Assim o
  // aviso aparece por cima de uma janela aberta (antes ficava atrás do fundo escuro). Sem popover no
  // navegador, continua como antes (hidden).
  const temPopover = Object.hasOwn(HTMLElement.prototype, "popover");
  function flutuar(n, mostrar = true) {
    if (!temPopover) { n.hidden = !mostrar; return; }
    if (!n.hasAttribute("popover")) n.setAttribute("popover", "manual");
    n.hidden = false;
    if (n.matches(":popover-open")) n.hidePopover();  // fechar e abrir de novo põe o aviso por cima do que abriu depois
    if (mostrar && n.isConnected) n.showPopover();
  }
  // aviso com botões (versão nova, lembrete do turno): com uma janela aberta, a página atrás fica inerte e os
  // botões não responderiam; então espera a janela fechar para aparecer
  function flutuarLivre(n) {
    const janelaAberta = document.querySelector("dialog:modal");
    if (janelaAberta) { n.hidden = true; janelaAberta.addEventListener("close", () => setTimeout(() => flutuarLivre(n), 0), { once: true }); return; }
    flutuar(n);
  }
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg;
    // leitor de tela: ariaNotify lê o texto mesmo com uma janela aberta; sem ele, o role="status" do elemento
    if (typeof document.ariaNotify === "function") { t.removeAttribute("role"); try { document.ariaNotify(msg); } catch (_) {} }
    flutuar(t); clearTimeout(toast._t); toast._t = setTimeout(() => flutuar(t, false), 4000);
  }
  // rolagem suave só para quem não pediu "reduzir movimento" no sistema (o CSS não alcança o scrollIntoView)
  const rolar = (n, opc = {}) => n?.scrollIntoView({ ...opc, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  function notice(msg) { const n = $("#notice"); n.textContent = msg || ""; n.hidden = !msg; }

  const CIDADES = ["ITABAIANA - SE","LAGARTO - SE","SERRINHA - BA","PAULO AFONSO - BA","TOBIAS BARRETO - SE","SALGADO - SE","SIMÃO DIAS - SE","CÍCERO DANTAS - BA","ITABERABA - BA","ALAGOINHAS - BA","ARCOVERDE - PE","CARPINA - PE","SANTA CRUZ DO CAPIBARIBE - PE","POJUCA - BA","CANDEIAS - BA","ESCADA - PE","BELO JARDIM - PE","VITÓRIA DE SANTO ANTÃO - PE","GRAVATÁ - PE","RECIFE - PE","RIACHÃO DO DANTAS - SE","SÃO LOURENÇO DA MATA - PE","PAULISTA - PE","RIBEIRA DO POMBAL - BA","POÇO VERDE - SE","PALMEIRA DOS ÍNDIOS - AL","ESTÂNCIA - SE","CABO DE SANTO AGOSTINHO - PE","BUÍQUE - PE","CAPELA - SE"];
  const ST = {
    aguardando_analise: "Aguardando análise",
    aguardando_contato: "Aguardando novo contato e documentação",
    aprovado: "Aprovado",
    encerrado: "Encerrado",
  };
  const PAPEL = { moderador: "Moderador", monitorador: "Monitorador", suporte: "Suporte" };
  const EVENTO = { enviado: "Enviado", aprovado: "Aprovado", reprovado: "Reprovado", encerrado: "Encerrado", desfeito: "Decisão desfeita", editado: "Dados alterados", revisado: "Dados conferidos" };
  const pill = (s, curto) => el("span", { class: "pill " + s, text: curto && s === "aguardando_contato" ? "Aguardando novo contato" : ST[s] });
  const titulo = (c) => c.id_app ? "ID " + c.id_app : (c.nome || "Sem ID");
  // 009j: "Carregando…" vira um esqueleto com o formato da lista (as coisas não pulam quando chegam);
  // o texto continua lá para o leitor de tela
  const esqueleto = (linhas = 3) => el("div", { class: "esqueleto", role: "status" }, el("span", { class: "so-leitor", text: "Carregando…" }),
    Array.from({ length: linhas }, (_, i) => el("div", { class: "esq-linha", style: `--w:${[92, 74, 58, 83][i % 4]}%` })));
  const vazio = (t, d) => t === "Carregando…" && !d ? esqueleto() : el("div", { class: "empty" }, el("strong", { text: t }), d);
  const carregandoEl = () => esqueleto();

  // ---------- estado comum ----------
  const S = (App.S = {
    sb: null, me: null, motivos: { reprovacao: [], encerramento: [] }, pessoas: [],
    resumo: null, notif: null, equipe: null, confirmar: {},
  });
  const papelAtiv = () => S.me?.papel;
  const papelBloq = () => S.me?.papel_bloqueios;

  async function rpc(fn, args) {
    const { data, error } = await S.sb.rpc(fn, args);
    if (error) throw error;
    return data;
  }
  // 009x4: "bloqueio" se chama "restrição" em tudo o que a equipe lê. Mesmas regras de public.texto_restricao()
  // (supabase/009x4-restricao.sql; o test:casa confere que as duas listas são iguais). Usado nas mensagens de erro e
  // nos textos que o banco monta (Registros, linha do tempo, Atenção, Análises).
  const REGRAS_RESTRICAO = [["este bloqueio não está ativo", "esta restrição não está ativa"], ["bloqueio não está ativo", "restrição não está ativa"], ["bloqueio não encontrado", "restrição não encontrada"], ["nenhum bloqueio", "nenhuma restrição"], ["todos os bloqueios", "todas as restrições"], ["quantos bloqueios", "quantas restrições"], ["próximos bloqueios", "próximas restrições"], ["bloqueio excluído", "restrição excluída"], ["bloqueio curto", "restrição curta"], ["bloqueio definitivo", "restrição definitiva"], ["bloqueios liberados", "restrições liberadas"], ["bloqueio normal gerado", "restrição normal gerada"], ["voltaram a ser bloqueados", "voltaram a receber restrição"], ["os bloqueados", "os entregadores com restrição"], ["seus bloqueados", "seus entregadores com restrição"], ["bloqueio temporário", "restrição temporária"], ["um bloqueio e o seguinte", "uma restrição e a seguinte"], ["bloqueio(s) já registrados", "restrição(ões) já registradas"], ["bloqueio(s)", "restrição(ões)"], ["bloqueado(s)", "com restrição"], ["Bloqueado(s)", "Com restrição"], ["novo bloqueio", "nova restrição"], ["um bloqueio", "uma restrição"], ["o bloqueio", "a restrição"], ["os bloqueios", "as restrições"], ["do bloqueio", "da restrição"], ["dos bloqueios", "das restrições"], ["no bloqueio", "na restrição"], ["nos bloqueios", "nas restrições"], ["ao bloqueio", "à restrição"], ["aos bloqueios", "às restrições"], ["pelo bloqueio", "pela restrição"], ["pelos bloqueios", "pelas restrições"], ["este bloqueio", "esta restrição"], ["esse bloqueio", "essa restrição"], ["deste bloqueio", "desta restrição"], ["desse bloqueio", "dessa restrição"], ["neste bloqueio", "nesta restrição"], ["seu bloqueio", "sua restrição"], ["seus bloqueios", "suas restrições"], ["outro bloqueio", "outra restrição"], ["mesmo bloqueio", "mesma restrição"], ["primeiro bloqueio", "primeira restrição"], ["último bloqueio", "última restrição"], ["1º bloqueio", "1ª restrição"], ["bloqueio gerado", "restrição gerada"], ["bloqueios gerados", "restrições geradas"], ["bloqueio registrado", "restrição registrada"], ["bloqueios registrados", "restrições registradas"], ["bloqueio ativo", "restrição ativa"], ["bloqueios ativos", "restrições ativas"], ["bloqueio novo", "restrição nova"], ["bloqueio corrigido", "restrição corrigida"], ["bloqueio normal", "restrição normal"], ["bloqueios normais", "restrições normais"], ["bloqueio apagado", "restrição apagada"], ["foi bloqueado", "recebeu restrição"], ["foram bloqueados", "receberam restrição"], ["já bloqueado", "já com restrição"], ["está bloqueado", "está com restrição"], ["estão bloqueados", "estão com restrição"], ["ficou bloqueado", "ficou com restrição"], ["bloqueados", "com restrição"], ["bloqueado", "com restrição"], ["bloqueadas", "com restrição"], ["bloqueada", "com restrição"], ["bloqueios", "restrições"], ["bloqueio", "restrição"], ["bloquear", "aplicar restrição"]];
  const regrasRestricao = REGRAS_RESTRICAO.flatMap(([a, b]) => [[a, b], [a[0].toUpperCase() + a.slice(1), b[0].toUpperCase() + b.slice(1)]])
    .map(([a, b]) => [new RegExp(`(?<![\\p{L}])${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`, "gu"), b]);
  const restricao = (t) => typeof t !== "string" || !/bloque/i.test(t) ? t : regrasRestricao.reduce((r, [re, b]) => r.replace(re, b), t);
  // 009z (A12-04): erro técnico do servidor vira frase em português com o que fazer; a mensagem em português
  // que o próprio banco escreve (raise exception) passa como está. MESMA função em js/base.js e extensao/api.js.
  const ERROS_TECNICOS = [
    [/failed to fetch|networkerror|network request|load failed|fetch/i, "Não foi possível falar com o servidor. Confira a internet e tente de novo em instantes."],
    [/jwt|token.*(expired|invalid)|refresh token|sess(ion|ão) (expired|expirada)/i, "Sua sessão venceu. Saia e entre de novo."],
    [/pgrst202|schema cache|could not find the function/i, "O Comunique foi atualizado e o banco ainda não. Avise um moderador."],
    [/42501|permission denied|row-level security/i, "Seu acesso não permite esta ação."],
    [/23505|duplicate key|already exists/i, "Isso já foi registrado."],
    [/23502|not-null/i, "Falta preencher um campo obrigatório."],
    [/23503|foreign key/i, "Esse registro está ligado a outro e não pode ser mudado assim."],
    [/23514|check constraint|invalid input/i, "Algum dado não foi aceito. Confira os campos e tente de novo."],
    [/57014|timeout|canceling statement/i, "O servidor demorou para responder. Tente de novo."],
  ];
  const PARECE_INGLES = /\b(the|of|is|not|does|violates|function|relation|column|could|failed|invalid|error|unexpected|null|undefined)\b/i;
  function traduzirErro(msg, codigo) {
    const m = String(msg || "").trim(), tudo = `${codigo || ""} ${m}`;
    if (m && !PARECE_INGLES.test(m) && /[a-záéíóúãõâêôç]/i.test(m) && !/^[A-Z0-9]{5}$/.test(m)) return m;  // português do banco
    for (const [re, frase] of ERROS_TECNICOS) if (re.test(tudo)) return frase;
    if (m || codigo) console.warn("Erro do servidor:", codigo || "", m);
    return "Algo deu errado. Tente de novo; se repetir, avise um moderador.";
  }
  const msgErro = (e) => restricao(traduzirErro(e?.message, e?.code));

  // tabela simples: cols = [[título, numérico?]], linhas = <tr>s
  const tabela = (cols, linhas, vazioTxt) => [
    el("thead", {}, el("tr", {}, cols.map(([t, n]) => el("th", { class: n ? "num" : null, text: t })))),
    el("tbody", {}, linhas.length ? linhas : vazioTxt === "Carregando…" ? linhasEsqueleto(cols.length)
      : el("tr", {}, el("td", { colspan: cols.length, class: "meta", text: vazioTxt })))];
  const linhasEsqueleto = (n) => [0, 1, 2].map((i) => el("tr", { class: "esq-tr", "aria-hidden": i ? "true" : null },
    el("td", { colspan: n }, i ? null : el("span", { class: "so-leitor", text: "Carregando…" }), el("div", { class: "esq-linha", style: `--w:${[88, 70, 80][i]}%` }))));
  // barras horizontais: lista de { rotulo, qtd, extra }
  const barras = (lista, cor, vazioTxt) => {
    const mx = Math.max(1, ...lista.map((x) => x.qtd));
    return lista.length ? lista.map((x) => el("div", { style: "display:grid;gap:4px;margin-bottom:10px" },
      el("div", { style: "display:flex;justify-content:space-between;gap:8px;font-size:14px" }, el("span", { text: x.rotulo }), el("strong", { style: "font-variant-numeric:tabular-nums", text: x.extra ?? x.qtd })),
      el("div", { class: "bar" }, el("span", { style: `width:${(x.qtd / mx) * 100}%;background:${cor}` }))))
      : [el("p", { class: "meta", text: vazioTxt })];
  };
  // gráfico de barras empilhadas por dia. series = [[chave, cor, nome]]; pontos = [chave, cor, nome] opcional
  function grafico(data, series, pontos, rotuloAria) {
    const max = Math.max(1, ...data.map((x) => Math.max(series.reduce((s, [k]) => s + (x[k] || 0), 0), pontos ? x[pontos[0]] || 0 : 0)));
    const step = max <= 4 ? 1 : max <= 10 ? 2 : Math.ceil(max / 5);
    const top = Math.ceil(max / step) * step;
    const W = 700, H = 230, Lm = 30, B = 26, T = 22, cw = (W - Lm - 6) / data.length, bw = Math.min(26, cw * 0.58);
    const y = (v) => T + (H - T - B) * (1 - v / top);
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("class", "chart"); svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", rotuloAria);
    const add = (tag, at, txt) => { const n = document.createElementNS(ns, tag); for (const k in at) n.setAttribute(k, at[k]); if (txt != null) n.textContent = txt; svg.append(n); return n; };
    const tip = (n, t) => n.append(Object.assign(document.createElementNS(ns, "title"), { textContent: t }));
    for (let v = 0; v <= top; v += step) { add("line", { x1: Lm, x2: W - 4, y1: y(v), y2: y(v), class: "grid" }); add("text", { x: Lm - 6, y: y(v) + 4, "text-anchor": "end" }, v); }
    const cada = Math.max(1, Math.ceil(data.length / 8));
    data.forEach((x, i) => {
      const cx = Lm + cw * i + cw / 2; let base = 0;
      for (const [k, cor, nome] of series) {
        if (!x[k]) continue;
        tip(add("rect", { x: cx - bw / 2, y: y(base + x[k]), width: bw, height: y(base) - y(base + x[k]), fill: cor }), `${dia(x.dia)}: ${x[k]} ${nome}`);
        base += x[k];
      }
      if (pontos && x[pontos[0]]) tip(add("circle", { cx, cy: y(x[pontos[0]]), r: 4, fill: pontos[1], stroke: "var(--surface)", "stroke-width": 1.5 }), `${dia(x.dia)}: ${x[pontos[0]]} ${pontos[2]}`);
      if ((data.length - 1 - i) % cada === 0) add("text", { x: cx, y: H - 8, "text-anchor": "middle" }, dia(x.dia));
    });
    return svg;
  }
  function baixarCSV(nome, cols, linhas) {
    const esc = (x) => { x = x == null ? "" : String(x); return /[";\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
    const url = URL.createObjectURL(new Blob(["\uFEFF" + [cols.join(";"), ...linhas.map((l) => l.map(esc).join(";"))].join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = el("a", { href: url, download: `${nome}-${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // 009j (copy-button): ID/CPF com um botãozinho de copiar ao lado. O balão "Copiado" é o mesmo para quem vê e
  // para o leitor de tela (role=status); some com opacidade, e o botão nunca fica desabilitado.
  const timersCopia = new WeakMap();
  let ultimaMsgCopia = "";
  function copiavel(texto, rotulo, classe = "mono meta", mostrar = texto) {
    const balao = el("span", { class: "copia-balao", role: "status" });
    const b = el("button", { class: "btn-copiar", type: "button", "aria-label": `Copiar ${rotulo || texto}`, title: "Copiar",
      onclick: async (e) => {
        e.stopPropagation();
        let ok = true;
        try { await navigator.clipboard.writeText(texto); } catch (_) { ok = false; }
        clearTimeout(timersCopia.get(b));
        b.removeAttribute("data-copiado"); b.removeAttribute("data-falhou"); balao.textContent = "";
        void b.offsetWidth;
        b.setAttribute(ok ? "data-copiado" : "data-falhou", "");
        let msg = ok ? "Copiado" : "Não deu para copiar";
        if (msg === ultimaMsgCopia) msg += "\u00A0";  // o VoiceOver não repete a mesma frase
        ultimaMsgCopia = msg;
        requestAnimationFrame(() => (balao.textContent = msg));
        timersCopia.set(b, setTimeout(() => { b.removeAttribute("data-copiado"); b.removeAttribute("data-falhou"); balao.textContent = ""; }, 1800));
      } }, el("span", { "aria-hidden": "true", class: "ic-copiar" }));
    return el("span", { class: "copiavel" }, el("span", { class: classe, text: mostrar }), el("span", { class: "copia" }, b, balao));
  }

  // ---------- 009l (Modern Web Guidance) ----------
  // barra de progresso nativa (<progress>): o leitor de tela anuncia "3 de 5" sozinho (progress)
  const progresso = (valor, max, rotulo) => el("progress", { class: "barra-prog" + (max && valor >= max ? " cheia" : ""), max: String(Math.max(1, max || 1)),
    value: String(Math.min(Number(valor) || 0, Math.max(1, max || 1))), "aria-label": rotulo });

  // tabela que ordena clicando no cabeçalho (sortable-table): um botão em cada <th> com texto, aria-sort só na coluna
  // ordenada, e as linhas existentes são movidas (não redesenhadas). A escolha fica guardada por tabela, então o
  // redesenho a cada 30 s mantém a ordem. Números e datas comparam como número; texto com Intl.Collator.
  const comparaTexto = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });
  const ordemTabela = {};
  const valorCelula = (td, tipo) => {
    const t = (td?.dataset.valor ?? td?.textContent ?? "").trim();
    if (tipo === "num") { const n = Number(t.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".")); return Number.isFinite(n) ? n : -Infinity; }
    if (tipo === "data") { const m = t.match(/(\d{2})\/(\d{2})\/(\d{4})(?:\D+(\d{2}):(\d{2}))?/); return m ? Number(m[3] + m[2] + m[1] + (m[4] || "00") + (m[5] || "00")) : -Infinity; }
    return t;
  };
  let avisoOrdem = null;
  function ordenavel(tabela) {
    if (!tabela?.id || !tabela.tHead) return;
    if (!avisoOrdem) document.body.append(avisoOrdem = el("span", { class: "so-leitor", role: "status", id: "aviso-ordem" }));
    const ths = [...tabela.tHead.rows[0].cells];
    ths.forEach((th, i) => {
      const nome = th.textContent.trim();
      if (!nome || th.querySelector("button")) return;
      th.dataset.tipo = th.classList.contains("num") ? "num" : /^(data|quando|criad|registrad)/i.test(nome) ? "data" : "texto";
      th.scope = "col";
      th.replaceChildren(el("button", { type: "button", class: "ordena", onclick: () => {
        const ant = ordemTabela[tabela.id];
        ordemTabela[tabela.id] = { col: i, dir: ant?.col === i && ant.dir === "ascending" ? "descending" : "ascending" };
        aplicarOrdem(tabela);
        const o = ordemTabela[tabela.id];
        avisoOrdem.textContent = `Ordenado por ${nome}, ${o.dir === "ascending" ? "crescente" : "decrescente"}`;
      } }, nome, el("span", { class: "seta-ordem", "aria-hidden": "true" })));
    });
    aplicarOrdem(tabela);
  }
  function aplicarOrdem(tabela) {
    const o = ordemTabela[tabela.id], ths = [...tabela.tHead.rows[0].cells];
    ths.forEach((th, i) => { if (o && i === o.col) th.setAttribute("aria-sort", o.dir); else th.removeAttribute("aria-sort"); });
    if (!o || !tabela.tBodies[0]) return;
    const corpo = tabela.tBodies[0], tipo = ths[o.col]?.dataset.tipo || "texto", f = o.dir === "ascending" ? 1 : -1;
    // linhas de detalhe (abertas logo abaixo de uma linha) andam junto com a linha delas
    const grupos = [];
    for (const tr of corpo.rows) { if (tr.classList.contains("detalhe-hist") && grupos.length) grupos[grupos.length - 1].push(tr); else grupos.push([tr]); }
    if (grupos.length < 2 || grupos.some((g) => g[0].cells.length < ths.length)) return;  // "nada encontrado"/esqueleto: não ordena
    const v = new Map(grupos.map((g) => [g, valorCelula(g[0].cells[o.col], tipo)]));
    grupos.sort((a, b) => f * (tipo === "texto" ? comparaTexto.compare(v.get(a), v.get(b)) : v.get(a) - v.get(b)));
    for (const g of grupos) for (const tr of g) (corpo.moveBefore ? corpo.moveBefore(tr, null) : corpo.append(tr));
  }

  // grifa o termo buscado sem mexer no HTML (highlight-text-ranges): só visual; sem o recurso, nada muda.
  // Ignora acentos e maiúsculas ("joao" grifa "João").
  function grifar(nome, raiz, termo) {
    if (!window.CSS?.highlights || typeof Highlight !== "function") return;
    CSS.highlights.delete(nome);
    const q = norm(String(termo || "").trim());
    if (!raiz || q.length < 2) return;
    const faixas = [], w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = norm(n.textContent);
      if (t.length !== n.textContent.length) continue;  // texto já decomposto: os índices não bateriam
      for (let i = t.indexOf(q); i !== -1; i = t.indexOf(q, i + q.length)) { const r = new Range(); r.setStart(n, i); r.setEnd(n, i + q.length); faixas.push(r); }
    }
    if (faixas.length) CSS.highlights.set(nome, new Highlight(...faixas));
  }

  // janela por cima da tela (correções, edição). Fecha com Esc, com o ✕ ou com d.close().
  function janela(titulo, ...conteudo) {
    const d = el("dialog", { class: "janela", "aria-label": titulo },
      el("div", { class: "janela-topo" }, el("h3", { text: titulo }),
        el("button", { class: "btn link fechar", type: "button", "aria-label": "Fechar", onclick: () => d.close() }, App.ic("fechar"))),
      ...conteudo);
    d.addEventListener("close", () => d.remove());
    document.body.append(d);
    d.showModal();
    return d;
  }

  // previsão de término de uma tarefa (cadastro, tratativa, atividade): linha + botão que abre a janela.
  // item: { previsao, previsao_por_nome }; tipo: 'cadastro' | 'tarefa' | 'atividade'; pode: quem está com a tarefa
  const paraCampo = (d) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 16); };
  // 009z (M2): prazo em contagem regressiva ("vence em 2 h 10 min", "venceu há 40 min"); âmbar quando falta pouco
  // (menos de 2 h ou menos de 25% do prazo), vermelho depois de vencer. data-fim deixa o tique atualizar só o texto.
  function tempoCurto(ms) {
    const m = Math.max(1, Math.round(ms / 60000));
    if (m < 60) return `${m} min`;
    if (m < 1440) { const h = Math.floor(m / 60), r = m % 60; return r ? `${h} h ${r} min` : `${h} h`; }
    const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return h ? `${d} d ${h} h` : `${d} d`;
  }
  // 009z5 (A5-4): o mesmo texto da contagem, para frases montadas como texto ("vence em 2 h"/"venceu há 1 d 4 h")
  const textoPrazo = (fim) => { const falta = new Date(fim).getTime() - Date.now(); return falta >= 0 ? `vence em ${tempoCurto(falta)}` : `venceu há ${tempoCurto(-falta)}`; };
  function pintarPrazo(span) {
    const fim = new Date(span.dataset.fim).getTime(), ini = span.dataset.inicio ? new Date(span.dataset.inicio).getTime() : null, falta = fim - Date.now();
    const perto = falta >= 0 && (falta < 2 * 3600000 || (ini && falta < 0.25 * (fim - ini)));
    span.textContent = falta >= 0 ? `vence em ${tempoCurto(falta)}` : `venceu há ${tempoCurto(-falta)}`;
    span.classList.toggle("perto", perto); span.classList.toggle("vencido", falta < 0);
  }
  function prazo(fim, inicio) {
    if (!fim) return null;
    const span = el("span", { class: "prazo", "data-fim": new Date(fim).toISOString(), "data-inicio": inicio || null, title: "Prazo: " + dt(new Date(fim).toISOString()) });
    pintarPrazo(span);
    return span;
  }
  // 0.2.0: relógio do aceite de uma tarefa pedida para a pessoa (24 horas). Longe do fim, a hora limite
  // ("Aceite até amanhã, 14:41"); nas últimas 2 horas, a contagem em vermelho ("Aceite em até 1 h 30 min").
  function pintarAceite(span) {
    const fim = new Date(span.dataset.aceite), falta = fim.getTime() - Date.now();
    const perto = falta < 2 * 3600000;
    const hora = fim.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO });
    const dias = Math.round((new Date(diaChave(fim) + "T12:00:00Z") - new Date(diaChave(Date.now()) + "T12:00:00Z")) / 864e5);
    const dia = dias === 0 ? "hoje" : dias === 1 ? "amanhã" : dt(fim.toISOString()).slice(0, 5);
    const txt = falta <= 0 ? "Indo para a equipe" : perto ? `Aceite em até ${tempoCurto(falta)}` : `Aceite até ${dia}, ${hora}`;
    span.replaceChildren(el("span", { class: "aceite-ic", "aria-hidden": "true" }), (span.dataset.prefixo || "") + (span.dataset.prefixo ? txt.charAt(0).toLowerCase() + txt.slice(1) : txt));
    span.classList.toggle("perto", perto);
  }
  function aceite(fim, prefixo) {
    if (!fim) return null;
    const span = el("span", { class: "aceite", "data-aceite": new Date(fim).toISOString(), "data-prefixo": prefixo || null, title: "Depois disso, vai para a equipe." });
    pintarAceite(span);
    return span;
  }
  const atualizarPrazos = () => { document.querySelectorAll(".prazo[data-fim]").forEach(pintarPrazo); document.querySelectorAll(".aceite[data-aceite]").forEach(pintarAceite); };
  function previsao(item, tipo, id, pode) {
    const p = item?.previsao ? new Date(item.previsao) : null;
    const passou = p && p < Date.now();
    if (!p && !pode) return null;
    const hoje = p && diaChave(p) === diaChave(Date.now());
    const quando = p ? (hoje ? "hoje às " + p.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO }) : dt(p.toISOString())) : null;
    return el("div", { class: "previsao" + (passou ? " passou" : "") },
      p ? el("span", {}, el("b", { text: passou ? `Previsão passou (${quando})` : `Previsão: até ${quando}` }), " · ", prazo(item.previsao), item.previsao_por_nome ? ` · por ${item.previsao_por_nome}` : "") : null,
      pode ? el("button", { class: "btn link", type: "button", onclick: (e) => { e.stopPropagation(); abrirPrevisao(item, tipo, id); } }, p ? "Alterar previsão" : "Informar previsão de término") : null);
  }
  function abrirPrevisao(item, tipo, id) {
    const campo = el("input", { type: "datetime-local" });
    const base = item?.previsao ? new Date(item.previsao) : new Date(Date.now() + 2 * 3600000);
    campo.value = paraCampo(base);
    const erro = el("p", { class: "warn-msg", role: "alert", hidden: true });
    const atalho = (rot, f) => el("button", { class: "chip", type: "button", onclick: () => { campo.value = paraCampo(f()); } }, rot);
    const em = (h) => () => new Date(Date.now() + h * 3600000);
    const as = (dias, hora) => () => { const d = new Date(); d.setDate(d.getDate() + dias); d.setHours(hora, 0, 0, 0); return d; };
    async function salvar(btn, valor) {
      erro.hidden = true; btn.disabled = true;
      try { await rpc("definir_previsao", { p_tipo: tipo, p_id: id, p_previsao: valor }); d.close(); toast(valor ? "Previsão informada." : "Previsão removida."); App.carregar(); }
      catch (e) { btn.disabled = false; erro.textContent = msgErro(e); erro.hidden = false; }
    }
    const d = janela("Previsão de término",
      el("p", { class: "meta", style: "margin:0", text: "Até quando você termina esta tarefa? Quem acompanha vê a previsão. É só informativa: não muda prazos nem avisos." }),
      el("div", { class: "chips" }, atalho("+1 h", em(1)), atalho("+2 h", em(2)), atalho("+4 h", em(4)), atalho("Hoje 18:00", as(0, 18)), atalho("Amanhã 12:00", as(1, 12))),
      el("label", {}, "Termina até", campo),
      erro,
      el("div", { class: "actions" },
        el("button", { class: "btn primary", type: "button", onclick: (e) => { if (!campo.value) { erro.textContent = "Escolha o dia e a hora."; erro.hidden = false; return; } salvar(e.currentTarget, new Date(campo.value).toISOString()); } }, "Salvar"),
        item?.previsao ? el("button", { class: "btn", type: "button", onclick: (e) => salvar(e.currentTarget, null) }, "Remover previsão") : null,
        el("button", { class: "btn link", type: "button", onclick: () => d.close() }, "Cancelar")));
  }

  // 009y2 (A12-08): "1 aviso novo" / "3 avisos novos", no lugar de "aviso(s) novo(s)"
  const plural = (n, um, varios) => `${n} ${Number(n) === 1 ? um : varios}`;
  App.u = { plural, traduzirErro, prazo, aceite, textoPrazo, atualizarPrazos, restricao, REGRAS_RESTRICAO, semEmoji, progresso, ordenavel, grifar, FUSO, diaChave, copiavel, esqueleto, linhasEsqueleto, $, el, janela, flutuar, flutuarLivre, rolar, temPopover, previsao, onlyDigits, norm, dt, dia, duracao, num, horas, toast, notice, CIDADES, ST, PAPEL, EVENTO, pill, titulo,
            vazio, carregandoEl, rpc, msgErro, tabela, barras, grafico, baixarCSV, papelAtiv, papelBloq };

  // ---------- módulos e rotas ----------
  // Rotas: #modulo/aba (ex.: #bloqueios/novo). As antigas (#pendentes, #novo...) continuam valendo para a ativação.
  App.modulo = (def) => { App.modulos[def.id] = def; App.ordem.push(def.id); };
  const ANTIGAS = { pendentes: 1, novo: 1, meus: 1, painel: 1, historico: 1 };
  const APELIDOS = { "ativacao/meus": "ativacao/historico", "ativacao/painel": "analises/simples",
                     "atividades/sugeridas": "atividades/pendencias",   // 009z37: Da equipe entrou na Minha fila
                     "bloqueios/meus": "bloqueios/historico", "bloqueios/painel": "analises/simples",
                     // 009k: telas que viraram parte de outra; o 3º pedaço é o [data-alvo] que abre/rola até a parte certa
                     "ferramentas/tarifas": "ferramentas/calculadora/tarifas", "financeiro/pendentes": "financeiro/lancamentos/pendentes",
                     "financeiro/acordos": "parceiros/acordos",   // 0.11.3: os Acordos foram para Parceiros
                     // 009m: Avisos virou item do menu (Para mim + Toda a equipe = os Registros); o Painel das tarefas foi para as Análises
                     "atividades/avisos": "avisos/para-mim", "registros": "avisos/equipe", "registros/feed": "avisos/equipe",
                     "atividades/painel": "analises/tarefas",
                     // 009z6b: os Pedidos fora do limite saíram das Restrições para o item próprio Monitoramento
                     "bloqueios/pedidos": "monitoramento/atrasados", "monitoramento/pedidos": "monitoramento/atrasados",
                     // 009z18: Sem chamar virou a aba Parceiros do Monitoramento
                     "monitoramento/sem-chamar": "monitoramento/parceiros",
                     // 0.10.1e: o Calendário virou item próprio do menu
                     "monitoramento/calendario": "calendario/mes",
                     // 009z13b: Ativações entrou em Parceiros ativos; Sem chamar foi para o Monitoramento
                     "parceiros/cidades": "parceiros/lista", "parceiros/sem-chamar": "monitoramento/parceiros",
                     // 0.4.0: o Novo cadastro entrou em Cadastros (com os Pendentes embaixo); a Nova restrição e o
                     // Com restrição agora viraram a aba Restrições; a lista Atenção saiu da tela
                     "bloqueios/ativos": "bloqueios/novo/ativos", "bloqueios/atencao": "bloqueios/novo" };
  const abasPermitidas = (m) => m.abas.filter((a) => !a.pode || a.pode());
  App.atual = { mod: null, aba: null };
  // Grupos: módulos que aparecem juntos sob um item só do menu, com uma segunda barra para escolher entre eles.
  // As rotas continuam as de cada módulo (#ativacao/..., #bloqueios/...), então links antigos e avisos seguem valendo.
  App.grupos = {
    entregadores: { nome: "Entregadores", membros: [
      { mod: "ativacao", nome: "Ativação", contador: "c-pend" },
      { mod: "bloqueios", nome: "Restrições", contador: "c-trat", alerta: true }],  // 009m: Cadastrar entregador virou janela
      // 009z5 (pedido do usuário): sem número no item do menu; o total já está em Atividades
    },
  };
  const grupoDe = (id) => Object.keys(App.grupos).find((g) => App.grupos[g].membros.some((m) => m.mod === id));
  const podeMod = (id) => { const d = App.modulos[id]; return !!d && (!d.acesso || d.acesso()); };
  const ultimoDoGrupo = {};
  function lerRota() {
    let [m, a] = location.hash.replace("#", "").split("/");
    if (ANTIGAS[m] && !a) { a = m; m = "ativacao"; }
    return { m: m || "inicio", a };
  }
  // 009t: a extensão do Comunique (e qualquer link) abre um formulário com o ID e o nome já preenchidos.
  // Só preenche: nada é salvo sem a pessoa conferir e clicar no botão do formulário.
  const PREENCHER = {
    cadastro: { rota: "#ativacao/novo", campos: { id: "#f-idapp", nome: "#f-nome", cidade: "#f-cidade" }, foco: "#f-obs" },
    bloqueio: { rota: "#bloqueios/novo", campos: { id: "#bq-id", nome: "#bq-nome", cidade: "#bq-cidade" }, foco: "#bq-infracao" },
    entregador: { rota: "#ficha", janela: (id) => App.cadastrarEntregador?.(id), campos: { id: "#en-id", nome: "#en-nome", cidade: "#en-cidade" }, foco: "#en-comentario" },
    adicional: { rota: "#financeiro/adicional", campos: { id: "#fi-id", nome: "#fi-nome", cidade: "#fi-cidade" }, foco: "#fi-entrega" },
  };
  function preencher(a) {
    const [acao, qs] = a.split("?");
    const p = new URLSearchParams(qs || "");
    const id = (p.get("id") || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 40), nome = (p.get("nome") || "").trim().slice(0, 120);
    // cidade no formato do Comunique: "SERRINHA - BA" (o painel escreve "Serrinha - BA" ou "Serrinha/BA")
    const cidade = (p.get("cidade") || "").trim().toUpperCase().replace(/\s*[-/]\s*([A-Z]{2})$/, " - $1").slice(0, 80);
    if (acao === "ajuda") { history.replaceState(null, "", "#inicio"); route(); App.agora?.pedirAjuda(); return; }
    const alvo = PREENCHER[acao];
    history.replaceState(null, "", alvo ? alvo.rota : "#inicio");
    route();
    if (!alvo) return;
    alvo.janela?.(id);
    const val = { id, nome, cidade };
    // as listas de cidades chegam do banco um pouco depois: tenta de novo por até ~3 s
    const encher = (tentativa = 0) => {
      let falta = false;
      for (const [k, sel] of Object.entries(alvo.campos)) {
        const c = $(sel);
        if (!c || !val[k] || c.dataset.preenchido === val[k]) continue;
        if (c.tagName === "SELECT") {
          const op = [...c.options].find((o) => o.value.toUpperCase() === val[k] || o.textContent.trim().toUpperCase() === val[k]);
          if (!op) { falta = true; continue; }
          c.value = op.value;
        } else c.value = val[k];
        c.dataset.preenchido = val[k];
        c.dispatchEvent(new Event("input", { bubbles: true }));
        c.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (falta && tentativa < 10) return setTimeout(() => encher(tentativa + 1), 300);
      Object.values(alvo.campos).forEach((sel) => { const c = $(sel); if (c) delete c.dataset.preenchido; });
    };
    setTimeout(() => {
      encher();
      if (id || nome || cidade) toast("Dados trazidos da tela do painel: confira e complete antes de salvar.");
      $(alvo.foco || Object.values(alvo.campos)[0])?.focus();
    }, alvo.janela ? 80 : 0);
  }
  function route() {
    if (!S.me) return;
    let { m, a } = lerRota();
    // 009m: Cadastrar entregador virou janela: #entregadores/cadastrar abre a janela por cima da ficha
    if (m === "entregadores") {
      history.replaceState(null, "", "#ficha");
      route();
      App.cadastrarEntregador?.();
      return;
    }
    // 009t (extensão): #preencher/<ação>?id=…&nome=… abre o formulário já preenchido; quem confirma é a pessoa
    if (m === "preencher" && a) { preencher(a); return; }
    // links dos avisos: #cadastro/<id> abre o cadastro por cima da tela atual
    if (m === "cadastro" && a) {
      const alvo = decodeURIComponent(a);
      history.replaceState(null, "", App.atual.mod === "ficha" ? App.ficha.endereco() : App.atual.mod ? `#${App.atual.mod}/${App.atual.aba}` : "#inicio");
      route();
      App.abrirCadastro?.(alvo);
      return;
    }
    // 0.11.0: #ficha/<ID ou nome> é uma página própria (o endereço fica); a antiga Consultar entregador leva para ela
    if (m === "bloqueios" && a === "consultar") { m = "ficha"; a = ""; history.replaceState(null, "", "#ficha"); }
    if (m === "ficha") { let q = a || ""; try { q = decodeURIComponent(q); } catch { /* endereço escrito à mão */ } App.ficha?.escolher(q); }
    // 0.5.0: o aviso do calendário abre o dia da cidade (#monitoramento/calendario/<cidade>/<dia>, o link que o banco grava;
    // 0.10.1e: vale também #calendario/mes/<cidade>/<dia>)
    const resto = location.hash.split("/");
    if (((m === "monitoramento" && a === "calendario") || (m === "calendario" && a === "mes")) && resto.length >= 4 && App.monitoramento?.abrirCalendario) {
      App.monitoramento.abrirCalendario(decodeURIComponent(resto[2]), decodeURIComponent(resto[3]));
      history.replaceState(null, "", "#calendario/mes");
      m = "calendario"; a = "mes";
    }
    // 008c: telas que foram juntadas a outras continuam abrindo (links antigos, favoritos)
    const ap = APELIDOS[`${m}/${a}`] ?? (a ? null : APELIDOS[m]);
    let alvo = null;
    if (ap) { [m, a, alvo] = ap.split("/"); history.replaceState(null, "", `#${m}/${a}`); }
    // 0.1.0 (COM-6): o Início de quem não é monitorador nem moderador das restrições é o Atendimento
    if (m === "inicio" && App.inicioAtendimento?.() && podeMod("atendimento")) m = "atendimento";
    let mod = App.modulos[m];
    if (!mod || (mod.acesso && !mod.acesso())) mod = App.modulos.inicio;
    const abas = abasPermitidas(mod);
    let aba = abas.find((x) => x.id === a) || abas.find((x) => x.id === mod.padrao?.()) || abas[0];
    const antes = App.atual.aba && $("#" + (App.modulos[App.atual.mod]?.abas.find((x) => x.id === App.atual.aba)?.secao));
    if (App.atual.mod !== mod.id || App.atual.aba !== aba.id) App.uso?.(`aba:${mod.id}/${aba.id}`);  // 009z4 (A16-07)
    App.atual = { mod: mod.id, aba: aba.id };
    const nova = $("#" + aba.secao);
    // 009j (same-document-transitions): troca de tela com um fade curto e o destaque do menu/aba deslizando.
    // Sem o recurso, ou com "reduzir movimento" no sistema, a troca é na hora, como antes.
    const trocar = () => {
      document.querySelectorAll("section.view").forEach((s) => (s.hidden = s.id !== aba.secao));
      montarMenus(mod, aba, abas);
      App.render();
      // o link clicado é recriado na troca e o foco se perderia: leva o foco para o título da tela nova
      if (antes !== nova && (document.activeElement === document.body || !document.activeElement?.isConnected)) {
        // 009z5 (A1): nas telas de formulário, o cursor já vai para o 1º campo (só com mouse/teclado: no celular abriria o teclado sozinho)
        const campo = matchMedia("(pointer: fine)").matches && primeiroCampo(nova?.querySelector("form[data-foco-inicial]"));
        if (campo) campo.focus({ preventScroll: true });
        else { const t = nova?.querySelector("h2"); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
      }
    };
    // parte da tela pedida por um link antigo: abre (details) e rola até ela, depois de desenhar
    if (alvo) setTimeout(() => { const n = nova?.querySelector(`[data-alvo="${alvo}"]`); if (!n) return; if (n.tagName === "DETAILS") n.open = true; rolar(n, { block: "start" }); }, 0);
    if (antes && antes !== nova && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // 0.1.4: uma troca de tela atropelada pela seguinte aborta a anterior; sem o catch, o navegador acusa erro não tratado
      const vt = document.startViewTransition(trocar); vt.ready?.catch(() => {}); vt.finished?.catch(() => {}); vt.updateCallbackDone?.catch(() => {});
    }
    else trocar();
    App.carregar();
  }
  function montarMenus(mod, aba, abas) {
    // menu de módulos (um item de grupo vale para todos os módulos dele)
    const grupo = grupoDe(mod.id);
    if (grupo) ultimoDoGrupo[grupo] = `#${mod.id}/${aba.id}`;
    document.querySelectorAll("nav.modulos a").forEach((x) => {
      const g = x.dataset.grupo;
      if (g) {
        const membros = App.grupos[g].membros.filter((m) => podeMod(m.mod));
        x.hidden = !membros.length;
        x.href = ultimoDoGrupo[g] || (membros[0] ? "#" + membros[0].mod : "#inicio");
      } else x.hidden = !podeMod(x.dataset.mod) || x.dataset.mod === "atendimento";
      // 0.1.0: para o suporte, o Atendimento é o Início; 0.3.0 (pedido do usuário): o item Atendimento saiu da barra
      // para todos (monitoramento e moderador entram pelo botão "Visão de atendimento" da tela inicial), e o Início fica marcado
      const daVez = mod.id === "atendimento" ? "inicio" : mod.id === "ficha" ? "entregadores" : grupo || mod.id;   // 0.11.0: a ficha é do Entregadores
      if ((g || x.dataset.mod) === daVez) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current");
    });
    // segunda barra do grupo
    const ng = $("nav.grupo");
    ng.hidden = !grupo;
    ng.replaceChildren(...(grupo ? App.grupos[grupo].membros.filter((m) => podeMod(m.mod)).map((m) =>
      el("a", { href: "#" + m.mod, "data-grupo-mod": m.mod, "aria-current": m.mod === mod.id ? "page" : null }, m.nome,
        m.contador ? el("span", { class: "count" + (m.alerta ? " alert" : ""), "data-espelho": m.contador, hidden: true, text: "0" }) : null)) : []));
    // abas do módulo
    const nav = $("nav.tabs");
    // 009z18: aba "oculta" (abre por um link de outra tela) não aparece na barra; o destaque fica na aba "dono"
    const visiveis = abas.filter((x) => !x.oculta), daVez = aba.oculta ? aba.dono : aba.id;
    nav.hidden = visiveis.length < 2;
    nav.setAttribute("aria-label", "Telas de " + mod.nome);
    nav.replaceChildren(...visiveis.map((x) => el("a", { href: `#${mod.id}/${x.id}`, "data-view": x.id, "aria-current": x.id === daVez ? "page" : null },
      x.nome, x.contador ? el("span", { class: "count" + (x.alerta ? " alert" : ""), id: x.contador, hidden: true, text: "0" }) : null)));
    // 0.4.0: um campo no fim da linha das abas (Restrições: "Consultar por ID ou nome")
    const extra = mod.extraAbas?.();
    if (extra) { nav.append(extra); nav.hidden = false; }
    // contadores voltam a aparecer na hora (os spans das abas foram recriados)
    for (const [id, n] of Object.entries(App.valores)) App.contador(id, n);
  }
  // primeiro campo visível e editável de um formulário (009z5)
  function primeiroCampo(f) {
    if (!f) return null;
    return [...f.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea")]
      .find((x) => !x.disabled && !x.readOnly && x.offsetParent !== null) || null;
  }
  App.u.primeiroCampo = primeiroCampo;
  App.u.telaLarga = () => matchMedia("(min-width: 1024px)").matches;   // 009z36c: mesma quebra da barra lateral
  App.route = route;
  addEventListener("hashchange", route);

  // ---------- 009z4 (A16-07): uso sem saber quem (só somas por dia; enviadas com a rotina de 5 min) ----------
  const usoFila = {};
  App.uso = (recurso) => {
    const k = String(recurso || "").toLowerCase().replace(/[^a-z0-9_:/-]/g, "_").slice(0, 80);
    if (k) usoFila[k] = (usoFila[k] || 0) + 1;
  };
  function enviarUso() {
    const itens = { ...usoFila };
    if (!Object.keys(itens).length) return;
    for (const k of Object.keys(itens)) delete usoFila[k];
    rpc("contar_uso", { p_itens: itens }).catch(() => {});
  }
  App.enviarUso = enviarUso;

  // ---------- carregar e desenhar ----------
  let carregando = null, deNovo = false;
  App.carregar = async function carregar() {
    if (!S.me) return;
    if (carregando) { deNovo = true; return carregando; }
    carregando = (async () => {
      // tarefas periódicas (sem serviço agendado: quem abre o app dispara)
      if (Date.now() - ultimaRotina > 300000) {
        ultimaRotina = Date.now();
        if (papelBloq()) rpc("verificar_atrasos").catch((e) => console.error("verificar_atrasos", e));
        if (papelBloq()) rpc("fechar_tratativas_vencidas").catch((e) => console.error("fechar_tratativas_vencidas", e));  // 009z34: restrição que terminou resolve a tratativa
        rpc("verificar_previsoes").catch((e) => console.error("verificar_previsoes", e));
        rpc("verificar_lembretes").catch((e) => console.error("verificar_lembretes", e));  // 009z4 (NF-9)
        enviarUso();
        rpc("verificar_tarefas").catch((e) => console.error("verificar_tarefas", e));
        rpc("verificar_novas_tentativas").catch((e) => console.error("verificar_novas_tentativas", e));  // 0.3.0: reprovado há 7 dias
        if (papelBloq()) rpc("verificar_avisos_calendario").catch((e) => console.error("verificar_avisos_calendario", e));  // 0.5.0: avisos do calendário (itens 11 e 12)
        rpc("verificar_primeiros_pedidos").catch((e) => console.error("verificar_primeiros_pedidos", e));  // 0.3.0: primeiro pedido do parceiro
        rpc("gerar_recorrentes").catch((e) => console.error("gerar_recorrentes", e));  // 009d3: tarefas que se repetem  // 009d2: sem dono na metade do prazo / atrasadas  // 008d: só olha as previsões de quem chamou
        rpc("pessoas").then((d) => (S.pessoas = d)).catch(() => {});
      }
      const mod = App.modulos[App.atual.mod];
      // cada consulta independente: uma falha não apaga as outras, e o aviso diz qual falhou
      // resumo + avisos numa chamada só; a lista da equipe só na tela Equipe (menos tráfego)
      const r = await Promise.allSettled([
        mod?.carregar?.(App.atual.aba),
        rpc("resumo_e_avisos").then((d) => { S.resumo = d.resumo; S.notif = d.notif; if (d.resumo?.versao != null) versao = Number(d.resumo.versao); }),
        papelAtiv() === "moderador" && App.atual.mod === "equipe" ? rpc("listar_equipe").then((d) => (S.equipe = d)) : null,
      ]);
      ultimaCompleta = Date.now();
      const nomes = ["tela atual", "resumo_e_avisos", "listar_equipe"];
      const falhas = r.map((x, i) => (x.status === "rejected" ? [nomes[i], x.reason] : null)).filter(Boolean);
      falhas.forEach(([n, e]) => console.error("Falha em", n, e));
      if (!falhas.length) notice("");
      else if (falhas.some(([, e]) => e?.code === "42501")) notice("Seu acesso mudou. Recarregue a página.");
      else if (falhas.every(([, e]) => /fetch|network/i.test(e?.message || ""))) notice("Não foi possível atualizar os dados. Verifique a internet; a página tenta de novo sozinha.");
      else notice("Erro ao carregar dados (" + falhas.map(([n, e]) => `${n}: ${e?.message || e}`).join(" · ") + "). Mande um print desta mensagem para o suporte do sistema.");
      // o acesso da pessoa mudou (Equipe): atualiza papéis, abas e telas sem precisar recarregar
      const R = S.resumo;
      if (R && "papel" in R && (R.papel !== S.me.papel || R.papel_bloqueios !== S.me.papel_bloqueios)) {
        try { const me = await rpc("entrar"); if (me.membro) { S.me = me; mostrarPapel(); toast("Seu acesso foi atualizado."); route(); } } catch (_) {}
      }
      App.render();
    })();
    await carregando;
    carregando = null;
    if (deNovo) { deNovo = false; App.carregar(); }
  };
  let ultimaRotina = 0;
  // Menos tráfego: a cada ciclo o app só pergunta o número da última mudança (barato) e recarrega as
  // listas quando ele mudou. Coisas que mudam só com o tempo (prazo que venceu, tratativa que atrasou)
  // não mudam o número: por isso recarrega tudo a cada 5 min. Sem mexer no mouse/teclado por 5 min,
  // o ciclo passa de 30 s para 2 min; com a aba escondida, não atualiza.
  let versao = null, ultimaCompleta = 0, ultimoTique = 0, mexeuEm = Date.now();
  for (const ev of ["pointermove", "keydown", "touchstart", "scroll", "focusin"]) addEventListener(ev, () => (mexeuEm = Date.now()), { passive: true, capture: true });
  // Versão nova publicada: quem está com o app aberto há muito tempo continua com os arquivos antigos
  // (a página não recarrega sozinha). Ao voltar para a aba (no máximo uma vez a cada 5 min) e, com a aba aberta, a cada 30 min, o app confere o versao.txt
  // do site e, se mudou, mostra um aviso com "Atualizar agora". VERSAO_APP = o conteúdo do versao.txt
  // desta publicação (trocar os dois juntos, com o ?v= do index.html).
  const VERSAO_APP = "0.12.5";
  let versaoConferida = 0;
  async function conferirVersao(forcar = false) {
    if (!forcar && Date.now() - versaoConferida < 300000) return;
    versaoConferida = Date.now();
    try {
      const r = await fetch("versao.txt?t=" + Date.now(), { cache: "no-store" });
      // 009z5 (decisão do usuário): correção urgente sai "silenciosa" (2ª linha do versao.txt): sem o aviso; ela entra
      // quando a pessoa abrir o app de novo. O aviso fica para a versão de terça.
      const [v, modo] = r.ok ? (await r.text()).trim().split(/\s*\n\s*/) : [""];
      if (v && v !== VERSAO_APP && modo !== "silenciosa" && !document.getElementById("aviso-versao")) {
        const aviso = el("div", { class: "aviso-versao", id: "aviso-versao", role: "status" },
          el("span", { text: "Saiu uma versão nova do Comunique." }),
          el("button", { class: "btn primary small", type: "button", onclick: () => location.reload() }, "Atualizar agora"),
          el("button", { class: "btn link", type: "button", onclick: (e) => e.currentTarget.parentElement.remove() }, "Depois"));
        document.body.append(aviso);
        flutuarLivre(aviso);
      }
    } catch (_) {}
  }
  App.conferirVersao = conferirVersao;
  async function tique() {
    if (Date.now() - versaoConferida > 1800000) conferirVersao();  // aba aberta o tempo todo: confere a cada 30 min
    if (document.hidden || !S.me) return;
    if (Date.now() - mexeuEm > 300000 && Date.now() - ultimoTique < 120000) return;
    ultimoTique = Date.now();
    if (versao != null && Date.now() - ultimaCompleta < 300000) {
      // 009z (A3-01): nada mudou no banco = não redesenha a tela; só os prazos em contagem regressiva andam
      try { const v = await rpc("ultima_mudanca"); if (v != null && Number(v) === versao) { App.semRedesenho = (App.semRedesenho || 0) + 1; atualizarPrazos(); return; } } catch (_) {}
    }
    App.carregar();
  }
  App.tique = tique;
  let agendado = null;
  const agendar = () => { clearTimeout(agendado); agendado = setTimeout(App.carregar, 400); };

  let adiado = false;
  App.render = function render() {
    if (!S.me) return;
    const mod = App.modulos[App.atual.mod];
    const sec = $("#" + mod.abas.find((x) => x.id === App.atual.aba)?.secao);
    // não redesenha enquanto a pessoa digita dentro de listas que se redesenham (perderia o foco)
    const ativo = document.activeElement;
    if (ativo && sec?.contains(ativo) && /^(INPUT|TEXTAREA|SELECT)$/.test(ativo.tagName) && ativo.closest(".protege-foco")) { adiado = true; return; }
    adiado = false;
    // contadores de todos os módulos
    for (const id of App.ordem) App.modulos[id].contadores?.();
    for (const [g, def] of Object.entries(App.grupos)) if (def.aviso) App.contador("c-grupo-" + g, def.aviso());
    const nPed = S.resumo?.pedidos_acesso ?? S.equipe?.pedidos?.length ?? 0;
    $("#c-pedidos").textContent = nPed; $("#c-pedidos").hidden = !nPed;
    const nAv = S.notif?.nao_lidas || 0;
    $("#c-avisos").replaceChildren(App.ic("sino"), ...(nAv ? [el("b", { class: "num", text: String(nAv) })] : []));
    $("#b-avisos").dataset.novas = String(nAv > 0);
    $("#b-avisos").setAttribute("aria-label", nAv ? `${nAv} aviso(s) novo(s)` : "Avisos");
    // 009z (A3-02): o foco do teclado volta para o mesmo botão/link depois do redesenho (antes ia para o começo da página)
    const marca = ativo && sec?.contains(ativo) && ativo !== document.body ? {
      id: ativo.id || null, chave: ativo.closest("[data-id],[data-chave]")?.getAttribute("data-id") || ativo.closest("[data-chave]")?.getAttribute("data-chave") || null,
      tag: ativo.tagName, texto: (ativo.textContent || "").trim().slice(0, 60) } : null;
    mod.render?.(App.atual.aba);
    if (marca && !sec.contains(document.activeElement)) {
      let alvo = marca.id ? document.getElementById(marca.id) : null;
      if (!alvo) {
        const raiz = marca.chave ? sec.querySelector(`[data-id="${CSS.escape(marca.chave)}"],[data-chave="${CSS.escape(marca.chave)}"]`) : sec;
        alvo = raiz ? [...raiz.querySelectorAll(marca.tag)].find((x) => (x.textContent || "").trim().slice(0, 60) === marca.texto) : null;
      }
      alvo?.focus({ preventScroll: true });
    }
    sec?.querySelectorAll("table[data-ordenavel]").forEach(ordenavel);  // 009l: tabelas que ordenam pelo cabeçalho
    montarBarraBaixo();
    App.tituloTopo();
  };
  // 009z36 (pedido do usuário): a partir de 1024 px o título da tela sobe para a linha da busca. O título da tela
  // continua no lugar (para o leitor de tela e o foco ao trocar de tela), só fica invisível (.titulo-no-topo).
  App.tituloTopo = () => {
    const alvo = $("#topo-titulo"); if (!alvo) return;
    document.querySelectorAll(".titulo-no-topo").forEach((x) => x.classList.remove("titulo-no-topo"));
    const mod = App.modulos[App.atual?.mod];
    const sec = mod && $("#" + mod.abas.find((x) => x.id === App.atual.aba)?.secao);
    if (!sec || sec.hidden) { alvo.textContent = ""; const ta = $("#topo-acoes"); if (ta) { ta.replaceChildren(); ta.hidden = true; } return; }
    const h = sec.id === "v-inicio" ? sec.querySelector("#inicio-hoje:not([hidden]) .hoje-titulo") : sec.querySelector(":scope > h2, :scope > .inicio-topo > h2, :scope > .fila-topo > .inicio-topo > h2, :scope > .atd-topo > h2");
    if (h) h.classList.add("titulo-no-topo");
    alvo.textContent = h ? h.textContent : sec.id === "v-inicio" ? "Início" : "";
    // 009z36c (pedido do usuário): na tela Tarefas para hoje, Pedir ajuda e Aviso geral ficam no topo, antes da busca
    const ta = $("#topo-acoes"); if (!ta) return;
    const quer = ((sec.id === "v-inicio" && sec.classList.contains("modo-hoje")) || sec.id === "v-atendimento") && App.u.telaLarga();
    if (quer && !ta.childElementCount) ta.replaceChildren(...(App.agora?.botoes() || []));
    if (!quer && ta.childElementCount) ta.replaceChildren();
    ta.hidden = !quer;
  };
  // 009y1 parte 2 (AP-01): no celular, Início · Entregadores · Atividades · Avisos numa barra embaixo e o resto em
  // "Mais" (copiados do menu de cima: mesmo endereço, mesmo número, mesma tela atual). No computador a barra some.
  // 009z5 (A15-21): no celular o menu de cima some; um seletor dele aponta para o item da barra de baixo (ou para "Mais")
  App.alvoVisivel = (sel) => {
    const n = document.querySelector(sel);
    if (n && n.offsetParent) return sel;
    if (!sel.startsWith("nav.modulos ")) return sel;
    const resto = sel.slice("nav.modulos ".length);
    const k = Object.keys(NA_BARRA).find((x) => NA_BARRA[x] === resto);
    return `#barra-baixo [data-bb="${k || "mais"}"]`;
  };
  const NA_BARRA = { inicio: 'a[data-mod="inicio"]', entregadores: 'a[data-grupo="entregadores"]', atividades: 'a[data-mod="atividades"]', avisos: 'a[data-mod="avisos"]' };
  // 009y2 (A12-06): "Ir para o conteúdo" pula o menu sem trocar o endereço (o # é das rotas)
  document.querySelector(".pular")?.addEventListener("click", (e) => {
    e.preventDefault();
    const alvo = document.querySelector("section.view:not([hidden]) h2") || document.getElementById("conteudo");
    if (!alvo.hasAttribute("tabindex")) alvo.setAttribute("tabindex", "-1");
    alvo.focus();
  });
  function montarBarraBaixo() {
    const barra = $("#barra-baixo"), mais = $("#bb-mais");
    if (!barra || !mais) return;
    for (const [k, sel] of Object.entries(NA_BARRA)) {
      const orig = document.querySelector("nav.modulos " + sel), b = barra.querySelector(`[data-bb="${k}"]`);
      if (!orig || !b) continue;
      b.href = orig.getAttribute("href"); b.hidden = orig.hidden;
      if (orig.hasAttribute("aria-current")) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    }
    barra.querySelectorAll("[data-bb-count]").forEach((x) => { const o = document.getElementById(x.dataset.bbCount); if (o) { x.textContent = o.textContent; x.hidden = o.hidden; } });
    const resto = [...document.querySelectorAll("nav.modulos a")].filter((a) => !Object.values(NA_BARRA).some((s) => a.matches(s)) && !a.hidden);
    const atual = resto.some((a) => a.hasAttribute("aria-current"));
    const bm = barra.querySelector('[data-bb="mais"]');
    if (atual) bm.setAttribute("aria-current", "page"); else bm.removeAttribute("aria-current");
    const nMais = resto.reduce((t, a) => { const c = a.querySelector(".count"); return t + (c && !c.hidden ? Number(c.textContent) || 0 : 0); }, 0);
    const cm = barra.querySelector('[data-bb-count="mais"]'); cm.textContent = nMais; cm.hidden = !nMais;
    const sig = resto.map((a) => a.getAttribute("href") + (a.querySelector(".count:not([hidden])")?.textContent || "") + (a.hasAttribute("aria-current") ? "*" : "")).join("|");
    if (mais.dataset.sig === sig) return;
    mais.dataset.sig = sig;
    const fechar = () => { try { mais.hidePopover(); } catch (_) {} };
    mais.replaceChildren(...resto.map((a) => {
      const c = a.querySelector(".count");
      return el("a", { href: a.getAttribute("href"), "aria-current": a.hasAttribute("aria-current") ? "page" : null, onclick: fechar },
        a.firstChild.textContent.trim(), c && !c.hidden ? el("span", { class: "count alert", text: c.textContent }) : null);
    }), el("hr"),
      el("button", { type: "button", class: "bb-item", onclick: () => { fechar(); $("#b-tema")?.click(); } }, "Trocar tema claro/escuro"),
      el("button", { type: "button", class: "bb-item", onclick: () => { fechar(); $("#b-sair")?.click(); } }, "Sair"));
  }
  document.addEventListener("focusout", () => setTimeout(() => { if (adiado) App.render(); }, 0));
  const carregar = () => App.carregar();
  App.valores = {};
  App.contador = (id, n) => {
    App.valores[id] = n;
    const c = document.getElementById(id);
    if (c) { c.textContent = n; c.hidden = !n; }
    document.querySelectorAll(`[data-espelho="${id}"]`).forEach((x) => { x.textContent = n; x.hidden = !n; });
  };

  // ---------- login ----------
  function gate(estado, extra = "") {
    const g = $("#gate");
    g.hidden = !estado;
    if (!estado) return;
    const txt = {
      config: "O app ainda não está ligado ao banco de dados. Preencha o arquivo supabase-config.js (veja SUPABASE.md).",
      carregando: "Carregando…",
      entrar: "Entre com sua conta Google para usar o sistema.",
      sem: `A conta ${extra} ainda não tem acesso. Peça acesso: um moderador vai liberar e escolher o seu tipo de acesso.`,
      pedido: `Pedido de acesso enviado para ${extra}. Assim que um moderador liberar, recarregue esta página.`,
    }[estado];
    $("#gate-txt").textContent = txt;
    $("#g-entrar").hidden = true;   // quem decide entre o botão do Google e o de reserva é botaoGoogle()
    $("#g-google").hidden = estado !== "entrar";
    $("#g-pedir").hidden = estado !== "sem";
    $("#g-trocar").hidden = !["sem", "pedido"].includes(estado);
  }
  function gateErro(m) { $("#gate-erro").textContent = m || ""; $("#gate-erro").hidden = !m; }

  // Login com o botão oficial do Google (Google Identity Services): a janela do Google mostra o
  // endereço do site, não o do Supabase. O Google devolve um token, que o Supabase confere.
  // Se o botão não carregar (ou faltar o GOOGLE_CLIENT_ID), usa o login por redirecionamento do Supabase.
  const GOOGLE_ID = window.GOOGLE_CLIENT_ID && !/COLE/.test(window.GOOGLE_CLIENT_ID) ? window.GOOGLE_CLIENT_ID : null;
  async function esperarGIS(ms = 6000) {
    const fim = Date.now() + ms;
    while (Date.now() < fim) { if (window.google?.accounts?.id) return true; await new Promise((r) => setTimeout(r, 100)); }
    return false;
  }
  function pedirLogin() { gate("entrar"); botaoGoogle(); }
  async function botaoGoogle() {
    const alvo = $("#g-google");
    if (!GOOGLE_ID || !(await esperarGIS())) { alvo.hidden = true; $("#g-entrar").hidden = false; return; }
    // nonce: o Google recebe o hash; o Supabase recebe o valor original e confere que batem
    const bruto = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(bruto)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    google.accounts.id.initialize({
      client_id: GOOGLE_ID, nonce: hash, ux_mode: "popup", context: "signin", use_fedcm_for_prompt: true,
      callback: async (resp) => {
        gateErro(""); gate("carregando");
        const { error } = await S.sb.auth.signInWithIdToken({ provider: "google", token: resp.credential, nonce: bruto });
        if (error) { pedirLogin(); return gateErro("Não foi possível entrar: " + error.message); }
        posLogin();
      },
    });
    alvo.replaceChildren();
    google.accounts.id.renderButton(alvo, { theme: "outline", size: "large", text: "signin_with", shape: "rectangular", locale: "pt-BR" });
    alvo.hidden = false;
  }
  const sair = () => { try { window.google?.accounts?.id?.disableAutoSelect(); } catch (_) {} S.sb.auth.signOut(); };

  async function iniciar() {
    if (!window.supabase || !window.SUPABASE_URL || /COLE/.test(window.SUPABASE_URL)) return gate("config");
    S.sb = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY, { auth: { flowType: "pkce" } });
    S.sb.auth.onAuthStateChange((evento) => { if (evento === "SIGNED_OUT") location.replace(location.pathname); });
    $("#g-entrar").addEventListener("click", async () => {
      gateErro("");
      const { error } = await S.sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
      if (error) gateErro("Não foi possível abrir o login do Google: " + error.message);
    });
    $("#g-trocar").addEventListener("click", sair);
    $("#b-sair").addEventListener("click", sair);
    $("#g-pedir").addEventListener("click", async (e) => {
      const bt = e.currentTarget; bt.disabled = true;
      try { await rpc("pedir_acesso"); gate("pedido", S.email); } catch (err) { gateErro(msgErro(err)); bt.disabled = false; }
    });

    const { data: { session } } = await S.sb.auth.getSession();
    if (!session) return pedirLogin();
    posLogin();
  }

  // papel no topo: um só quando é igual nos dois módulos; senão, os dois
  function mostrarPapel() {
    const a = S.me.papel, b = S.me.papel_bloqueios;
    $("#papel").textContent = !b || a === b ? PAPEL[a] + (b ? "" : " (ativação)") : `Ativação: ${PAPEL[a]} · Restrições: ${PAPEL[b]}`;
    $("#papel").hidden = false;
  }

  async function posLogin() {
    let r;
    try { r = await rpc("entrar"); }
    catch (e) { pedirLogin(); return gateErro(msgErro(e)); }
    S.email = r.email;
    if (!r.membro) return gate(r.pedido ? "pedido" : "sem", r.email);

    S.me = r;
    $("#who").textContent = r.nome;
    // 009z35 (pedido do usuário): o "Olá" e o dia ficam logo abaixo da logo, na barra lateral
    $("#ola-lat").textContent = `Olá, ${String(r.nome || "").split(" ")[0]}!`;
    $("#dia-lat").textContent = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "long" }).format(new Date()).replace(/^./, (x) => x.toUpperCase());
    mostrarPapel();
    $("#b-sair").hidden = false; $("#b-avisos").hidden = false;
    gate(null);
    try { [S.motivos, S.pessoas] = await Promise.all([rpc("listar_motivos"), rpc("pessoas")]); } catch (_) {}
    for (const m of App.ordem) { try { App.modulos[m].iniciar?.(); } catch (e) { console.error(e); } }
    route();
    for (const f of App.aoEntrar) { try { f(); } catch (e) { console.error(e); } }

    // tempo real (008c): só os avisos da própria pessoa (o RLS manda só os dela), para o sino acender na hora.
    // O resto chega pelo tique (a cada 30 s pergunta só o número da última mudança): antes, cada mudança em
    // 8 tabelas fazia todo mundo recarregar tudo na hora, por cima do tique.
    try {
      S.sb.channel("avisos").on("postgres_changes", { event: "INSERT", schema: "public", table: "notificacoes", filter: `para=eq.${S.me.id}` }, (payload) => {
        try { App.som?.aviso(payload?.new); } catch (_) {}  // 009d: som conforme a urgência
        agendar();
      }).subscribe();
    } catch (_) {}
    setInterval(tique, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { ultimoTique = 0; conferirVersao(); tique(); } });
  }
  // ---------- tema claro/escuro (009j, dark-mode-toggle) ----------
  // Dois estados: "como o sistema" (nada guardado) e o contrário do que está na tela, guardado ao pé da letra.
  // Voltar ao que o sistema já usa apaga a escolha (não prende o tema contra mudanças futuras do sistema).
  const sistemaEscuro = () => matchMedia("(prefers-color-scheme: dark)").matches;
  const temaNaTela = () => document.documentElement.dataset.theme || (sistemaEscuro() ? "dark" : "light");
  function aplicarTema(t) {
    if (t === "light" || t === "dark") document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
    const meta = document.querySelector('meta[name="color-scheme"]'); if (meta) meta.content = t === "light" || t === "dark" ? t : "light dark";
    const b = $("#b-tema"); if (b) b.setAttribute("aria-label", temaNaTela() === "dark" ? "Usar tema claro" : "Usar tema escuro");
  }
  function trocarTema() {
    const alvo = temaNaTela() === "dark" ? "light" : "dark";
    const guardar = alvo !== (sistemaEscuro() ? "dark" : "light");
    try { if (guardar) localStorage.setItem("comunique-tema", alvo); else localStorage.removeItem("comunique-tema"); } catch (_) {}
    aplicarTema(guardar ? alvo : null);
  }
  addEventListener("storage", (e) => { if (e.key === "comunique-tema") aplicarTema(e.newValue); });  // outra aba trocou
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => aplicarTema(document.documentElement.dataset.theme || null));
  App.trocarTema = trocarTema;

  // ---------- instalar como app (009n, install-web-app) ----------
  // O botão só aparece quando o navegador pode instalar: navigator.install() (quando existir) ou o evento
  // beforeinstallprompt (Chrome/Edge). O evento serve uma vez só; depois de usado, o botão some até vir outro.
  const temInstall = typeof Navigator !== "undefined" && typeof Navigator.prototype.install === "function";
  let pedidoInstalar = null;
  const botaoInstalar = () => $("#b-instalar");
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); pedidoInstalar = e; if (botaoInstalar()) botaoInstalar().hidden = false; });
  addEventListener("appinstalled", () => { pedidoInstalar = null; if (botaoInstalar()) botaoInstalar().hidden = true; toast("Comunique instalado. Ele abre numa janela própria."); });
  async function instalar(e) {
    const b = e.currentTarget;
    if (b.getAttribute("aria-disabled") === "true") return;
    b.setAttribute("aria-disabled", "true");  // aria-disabled (e não disabled) para não perder o foco
    try {
      if (temInstall) { await navigator.install(); b.hidden = true; toast("Comunique instalado (ou aberto)."); }
      else if (pedidoInstalar) {
        const p = pedidoInstalar; pedidoInstalar = null;
        await p.prompt();
        const { outcome } = await p.userChoice;
        toast(outcome === "accepted" ? "Comunique instalado." : "Instalação cancelada.");
        if (!pedidoInstalar) b.hidden = true;
      }
    } catch (err) {
      toast(err?.name === "AbortError" ? "Instalação cancelada." : "Não deu para instalar agora.");
      if (err?.name !== "AbortError") console.error(err);
    } finally { b.removeAttribute("aria-disabled"); }
  }
  addEventListener("DOMContentLoaded", () => { const b = botaoInstalar(); if (!b) return; b.addEventListener("click", instalar);
    if (matchMedia("(display-mode: standalone)").matches) { b.remove(); return; }  // já está aberto como app
    if (temInstall) b.hidden = false; });
  addEventListener("DOMContentLoaded", () => { $("#b-tema")?.addEventListener("click", trocarTema); aplicarTema(document.documentElement.dataset.theme || null); });

  gate("carregando");
  addEventListener("DOMContentLoaded", iniciar);
})();
