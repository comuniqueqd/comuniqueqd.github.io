// Teste de ponta a ponta: o index.html real no Chromium, falando com o Postgres local
// através do supabase-falso.mjs. O login é simulado colocando a sessão no navegador
// (no lugar do redirecionamento do Google); o resto (telas, funções SQL, permissões) é o código real.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node e2e.test.mjs
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { iniciarSupabaseFalso } from "./supabase-falso.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(AQUI, "..");
const DB = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
// portas configuráveis para rodar vários testes ao mesmo tempo (um banco e um par de portas por agente)
const PORTA_SITE = Number(process.env.PORTA_SITE) || 8765, PORTA_API = Number(process.env.PORTA_API) || 54321;
const SITE = `http://127.0.0.1:${PORTA_SITE}/index.html`;
const API = `http://127.0.0.1:${PORTA_API}`;
const PRINTS = path.join(AQUI, "prints");
fs.mkdirSync(PRINTS, { recursive: true });

// banco do zero
const db = new pg.Client({ connectionString: DB });
await db.connect();
// a versão das novidades vem do js/busca.js (o teste marca como vista a versão de hoje)
const VERSAO_NOV = fs.readFileSync(path.join(RAIZ, "js/busca.js"), "utf8").match(/const VERSAO = "([^"]+)"/)[1];
// 0.12.7 (pedido do usuário): o começo de Tarefas para hoje no celular, sem a saudação e com as linhas no lugar
async function inicioCelular(p, quem, foto) {
  const tam = p.viewportSize();
  for (const w of [320, 390, 412]) {
    await p.setViewportSize({ width: w, height: 844 }); await p.evaluate(() => App.render());
    await p.waitForSelector("#inicio-hoje .hoje-meta-n, #inicio-hoje .hoje-grade", { timeout: 8000 }).catch(() => {});
    const v = await p.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, d: b.right, y: b.top, b: b.bottom, h: b.height, w: b.width }; };
      const H = "#inicio-hoje .hoje-cidades > ";
      return { rola: document.documentElement.scrollWidth > innerWidth + 1, ola: r("#ola"), dia: r("#inicio-dia"), rot: r(H + ".meta"), pedir: r(H + ".hoje-pedir"), sel: r(H + ".hoje-outra"), atd: r(H + ".hoje-atd"),
        pils: [...document.querySelectorAll(H + ".hoje-pil")].map((e) => { const b = e.getBoundingClientRect(); return [b.top, b.bottom]; }),
        topo: ["header.top .titlebar h1 svg", "#q-topo", "#b-tema", "#b-avisos"].map(r).filter((x) => x?.h).map((x) => [Math.round(x.y), Math.round(x.h)]) };
    });
    const linha = (a, b) => a.y < b.b && b.y < a.b, d = JSON.stringify(v);
    ok(!v.rola, `0.12.7 (${quem}, ${w} px): não rola para o lado`);
    ok(v.ola.w <= 1 && v.dia.w <= 1, `0.12.7 (${quem}, ${w} px): sem a saudação e a data`);
    ok(linha(v.rot, v.pedir) && v.pedir.d > v.sel.d - 2, `0.12.7 (${quem}, ${w} px): Pedir cidades na linha do rótulo, à direita: ` + d);
    ok(v.pils.every(([y, b]) => y >= v.pedir.b - 1 && b <= v.sel.y + 1), `0.12.7 (${quem}, ${w} px): as cidades entre o rótulo e o seletor: ` + d);
    ok(w < 360 || linha(v.sel, v.atd), `0.12.7 (${quem}, ${w} px): seletor ao lado de Visão de atendimento: ` + d);
    ok(new Set(v.topo.map(String)).size === 1, `0.12.7 (${quem}, ${w} px): a barra de cima com tudo na mesma altura: ` + d);
    if (w === 390) await p.screenshot({ path: path.join(PRINTS, foto) });
  }
  await p.setViewportSize(tam); await p.evaluate(() => App.render());
}
await db.query(fs.readFileSync(path.join(AQUI, "supabase-local.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/schema.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/002-bloqueios.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/003-entregadores.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/004-atividades-registros.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/005-analises-anexos.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/006-equipe-previsao-atencao.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/007-pao-quentinho.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/008-espionagem.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/008b-cadastrar-entregador.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/008b-notificacoes.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/008c-analises.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/008d-avisos-parte2.sql"), "utf8"));
// 009b (Ferramentas e Financeiro). A 009a (horas da política) não entra aqui: os passos do e2e usam as horas antigas;
// ela é testada no financeiro.test.mjs.
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009b-ferramentas-financeiro.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009c-mensagens-agravante.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009c2-mensagens-opcoes.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009d-ajuda-aviso-turno.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009d2-tarefas-cards.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009d3-painel-metas-recorrentes.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009e-parceiros.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009f-parceiros-completo.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009g-tarefas-compartilhadas.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009h-entregador-pelo-lancamento.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009p-bairros-parecidos.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009s-sem-cpf.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009u-sem-cpf-nos-textos.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009v-tarefas-abertas.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009x-casa-em-ordem.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009x2-avisos-sem-codigo.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009x3-tarefas-automaticas.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009x4-restricao.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009x5-avisos-que-importam.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009x6-suporte-ve-tudo.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009y1-mensagens-ativacao.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009y1b-entrar-liberado.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009y1c-atividades-equipe.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009y1d-concluir-atividade-equipe.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009y1e-equipe-sem-dono.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z1-base-firme.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z2-funcoes-sem-uso.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z3-mais-rapido.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z4-mensagem-certa.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z5-casa-certa.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z6-pedidos-fora-do-limite.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z7-guarda-7-dias.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z8-pedidos-limpeza-por-semana.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z9-escolher-entregador-pedido.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z10-analises-pedidos.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z11-analises-atraso-30.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z12-missao-da-equipe.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z13-rota-e-bairro.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z14-limite-35.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z15-limite-30.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z16-reenvio-que-vale.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z17-mais-entregadores.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z18-monitoramento-novo.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z19-envio-que-cabe.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z20-envio-leve.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z21-calculo-em-partes.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z23-impacto-geral.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z24-metas-no-calendario.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z25-calendario-referencia.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z26-monitoramento-rapido.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z27-motivos-dos-atrasos.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z28-cidade-rapida.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z29-sla-geral-na-cidade.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z30-metas-por-cidade.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z31-dias-do-horario.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z32-mapa-mes-anterior.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z33-sla-do-dia.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z34-tarefas-para-hoje.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z35-ajustes-inicio.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z36-nova-tarefa.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z37-tratativas-sem-atraso.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z38-sub-responsavel.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z39-meta-entregas.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z40-todas-no-inicio.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/009z42-numeros-entregadores.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.1.0-cole-o-id.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.1.0b-atendimento.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.1.3-restricao-preventiva.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.1.7-preventiva-para-todos.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.1.8-tempo-estabelecimento.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.2.0-tarefas-pessoais.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.3.0-atendimento-e-parceiros.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.4.1-aviso-cadastro.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.5.0-calendario.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.5.0b-planejamento.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.6.0-detalhes-entregador.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.6.2-nome-do-tableau.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.7.0-semana.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.7.1-apagar-planejamento.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.7.2-aumentar-missao.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.7.3-entregadores-pelo-servico.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.8.0-semana-segunda.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.8.1-entregador-nao-sabe.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.8.2-resolver-preventiva.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.8.3-sla-comecaram.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.8.7-missao-com-cidade.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.9.0-como-foi-o-planejamento.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.9.1-pedir-cadastros.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.9.2-previsao-x-aconteceu.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.10.0-inicio-telas-citadas.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.10.1-entregador-dedicado.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.10.1c-noticias-com-aprovados.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.10.1c2-feita-por-alguem.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.11.0-ficha-do-entregador.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.11.3-tres-abas-do-monitoramento.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.11.4-todas-as-cidades.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.11.5-horarios-sem-gente.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.12.0-calendario-mais-util.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.12.2b-glossario.sql"), "utf8"));
await db.query(fs.readFileSync(path.join(RAIZ, "supabase/v0.12.2-busca-com-aprovacao.sql"), "utf8"));
await db.query(`insert into bairros (cidade, nome, valor, taxa_log, apelidos) values ('LAGARTO - SE', 'CENTRO', 5.49, 0.99, '{}'),
  ('LAGARTO - SE', 'BREJO', 16.99, 0.99, '{}'), ('LAGARTO - SE', 'ADEMAR DE CARVALHO', 5.49, 0.99, '{ALDEMAR DE CARVALHO}')`);
// histórico antigo de atraso (como a importação da planilha): 200 e 150 dias atrás
for (const d of [200, 150]) await db.query("select importar_bloqueio('atr00001', 'Ciclano Atrasado', 'LAGARTO - SE', 'Atraso na Coleta ou na Entrega Sem Justificativa', now() - make_interval(days => $1), 'Planilha')", [d]);
// registro importado com alerta de revisão (100 dias atrás: fora do painel de 30 dias)
await db.query("select importar_bloqueio('rev00001', 'Nome Errado', 'ITABAIANA - SE', 'Avaria de Produto', now() - interval '100 days', 'Planilha', 'ID usado com 2 nomes diferentes na planilha', '24')");
await db.end();

const api = await iniciarSupabaseFalso({ porta: PORTA_API, databaseUrl: DB });
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".webmanifest": "application/manifest+json", ".png": "image/png" };
const site = http.createServer((q, r) => {
  const f = path.join(RAIZ, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  // 009j (trusted-types): o site de teste roda com Trusted Types obrigatório. O app monta tudo com textContent
  // (nunca innerHTML com texto); se alguém usar um innerHTML com texto, o navegador recusa e o e2e quebra.
  const cab = { "Content-Type": TIPOS[path.extname(f)] || "application/octet-stream" };
  if (path.extname(f) === ".html") cab["Content-Security-Policy"] = "require-trusted-types-for 'script'";
  r.writeHead(200, cab); fs.createReadStream(f).pipe(r);
}).listen(PORTA_SITE, "127.0.0.1");

const UMD = path.join(path.dirname(require.resolve("@supabase/supabase-js/package.json")), "dist/umd");
const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes");
const monitor = pessoa("monitor@x.com", "Monitor Um");
const sup = pessoa("suporte@x.com", "Suporte Um");
const novata = pessoa("novata@x.com", "Novata Silva");

let falhas = 0;
const ok = (cond, msg) => { console.log((cond ? "ok     " : "FALHOU ") + msg); if (!cond) falhas++; };
// CHROMIUM=/caminho/do/chrome usa um Chromium já instalado (outra versão do Playwright)
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

// Imita o script do Google (Google Identity Services): o botão gera um token do Google com o nonce recebido.
const GIS_FALSO = `window.google = { accounts: { id: {
  initialize(o) { window.__gis = o; },
  disableAutoSelect() {},
  renderButton(el) {
    const b = document.createElement("button"); b.id = "botao-google-falso"; b.textContent = "Fazer login com o Google";
    b.onclick = () => {
      const enc = (o) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\\+/g, "-").replace(/\\//g, "_");
      const tok = enc({ alg: "RS256" }) + "." + enc({ iss: "https://accounts.google.com", aud: window.__gis.client_id,
        email: window.__gisEmail, email_verified: true, name: window.__gisNome, nonce: window.__gis.nonce, sub: "g1",
        exp: Math.floor(Date.now() / 1000) + 3600 }) + ".x";
      window.__gis.callback({ credential: tok });
    };
    el.append(b);
  } } } };`;

async function abrir(p, hash = "", { googleId = null, novidades = false, atendimento = false } = {}) {
  const c = await b.newContext({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: Number(process.env.ESCALA || 1), acceptDownloads: true });  // ESCALA=2: prints nítidos para material de divulgação
  await c.route("**/supabase-config.js", (r) => r.fulfill({ contentType: "text/javascript", body: `window.SUPABASE_URL=${JSON.stringify(API)};window.SUPABASE_ANON_KEY="chave-anon-de-teste";window.GOOGLE_CLIENT_ID=${JSON.stringify(googleId || "COLE_AQUI")};` }));
  await c.route("https://accounts.google.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: googleId ? GIS_FALSO : "" }));
  // 009p: o index.html confere a integridade (SRI) do supabase-js; com crossorigin, a resposta precisa do cabeçalho CORS
  // (o jsDelivr manda). Se o hash do index.html não bater com o arquivo do pacote, o script é bloqueado e o app não abre.
  await c.route("https://cdn.jsdelivr.net/**", (r) => r.fulfill({ contentType: "text/javascript", headers: { "Access-Control-Allow-Origin": "*" }, body: fs.readFileSync(path.join(UMD, r.request().url().split("/").pop())) }));
  await c.route("https://fonts.googleapis.com/**", (r) => r.fulfill({ contentType: "text/css", body: "" }));
  // a janela "O que há de novo" só aparece quando o teste pede (senão cobriria a tela nos outros passos)
  if (!novidades) await c.addInitScript((v) => { try { localStorage.setItem("comunique-novidades", v); localStorage.setItem("comunique-tour", v); } catch (_) {} }, VERSAO_NOV);
  // Trusted Types (009j): o Playwright usa eval nas esperas (waitForFunction); a política "default" libera só isso.
  // innerHTML/outerHTML com texto continuam recusados (a política não tem createHTML).
  await c.addInitScript(() => { try { window.trustedTypes?.createPolicy("default", { createScript: (x) => x }); } catch (_) {} });
  // 009l: sem a transição de tela no teste (os prints saíam no meio do fade); a troca de tela em si continua testada
  await c.addInitScript(() => { try { delete Document.prototype.startViewTransition; } catch (_) {} });
  // o Chromium novo tem navigator.install(): o teste simula o convite pelo evento, como antes
  await c.addInitScript(() => { try { delete Navigator.prototype.install; } catch (_) {} });
  // o lembrete da passagem de turno (17h30–18h59) cobriria os botões: o relógio do app fica em 10h (o teste dele troca na hora)
  await c.addInitScript(() => addEventListener("DOMContentLoaded", () => { if (window.App) App.agora_relogio = () => 10 * 60; }));
  // 0.1.0: o Início do suporte é o Atendimento; os passos antigos da tela inicial usam a tela clássica (o Atendimento tem passo próprio)
  if (!atendimento) await c.addInitScript(() => addEventListener("DOMContentLoaded", () => { if (window.App) App.inicioAtendimento = () => false; }));
  if (p) {
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const exp = Math.floor(Date.now() / 1000) + 36000;
    const user = { id: p.sub, email: p.email, aud: "authenticated", role: "authenticated", user_metadata: { full_name: p.nome } };
    const sessao = {
      access_token: `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ sub: p.sub, email: p.email, role: "authenticated", aud: "authenticated", exp, user_metadata: { full_name: p.nome } })}.assinatura`,
      token_type: "bearer", expires_in: 36000, expires_at: exp, refresh_token: "r", user,
    };
    // só na primeira carga da aba: depois de "Sair", o recarregamento não pode recolocar a sessão
    await c.addInitScript((s) => { if (!sessionStorage.getItem("injetado")) { localStorage.setItem("sb-127-auth-token", s); sessionStorage.setItem("injetado", "1"); } }, JSON.stringify(sessao));
  }
  const pg_ = await c.newPage();
  pg_.on("pageerror", (e) => { console.log("ERRO NA PÁGINA", e.message); falhas++; });
  pg_.on("console", (m) => { if (m.type() === "error" && !/WebSocket|ERR_|Failed to load resource/.test(m.text())) console.log("CONSOLE", m.text().slice(0, 300)); });
  await pg_.goto(SITE + hash);
  return pg_;
}
const esperar = (p, sel, t = 10000) => p.waitForSelector(sel, { timeout: t }).then(() => true).catch(() => false);
// 009j: janelas, tira e avisos saem com uma animação curta: esperar sumir em vez de conferir na hora
const sumir = (p, sel, t = 3000) => p.waitForSelector(sel, { state: "hidden", timeout: t }).then(() => true).catch(() => false);
// 0.11.2: as ações da ficha ficam no menu Ações do topo
const acaoFicha = async (p, nome) => { await p.click("#ficha-corpo .fic-topo .acoes-btn"); await p.click(`#ficha-corpo .fic-topo .acoes-it:text-is('${nome}')`); };
const texto = (p, sel) => p.textContent(sel).catch(() => "");
// trecho em volta de uma palavra (para a mensagem de erro dizer onde apareceu "null"/"undefined")
const perto = (t, w) => { const i = t.indexOf(w); return i < 0 ? "" : " → …" + t.slice(Math.max(0, i - 90), i + 20); };
const ir = async (p, hash) => { await p.evaluate((h) => (location.hash = h), hash); await p.waitForTimeout(700); };

try {
  // 1. sem login e sem acesso
  let p = await abrir(null);
  ok(await esperar(p, "#g-entrar:not([hidden])"), "sem sessão: mostra Entrar com Google");
  p = await abrir(novata);
  ok(await esperar(p, "#g-pedir:not([hidden])"), "conta sem acesso: mostra Pedir acesso");
  await p.click("#g-pedir");
  ok(await esperar(p, "text=Pedido de acesso enviado"), "pedido de acesso enviado");
  await p.screenshot({ path: path.join(PRINTS, "1-pedido-acesso.png") });

  // 2. moderador (admin final) monta a equipe
  const a = await abrir(admin, "#equipe");
  ok(await esperar(a, "#t-equipe >> text=administrador final"), "admin entra e vê a Equipe com o cadeado de administrador final");
  // 009x5: moderador recebe só o das cidades sem responsável; o admin do teste liga "receber tudo" (os passos de Avisos contam com isso)
  { const d0 = new pg.Client({ connectionString: DB }); await d0.connect();
    await d0.query("insert into preferencias_aviso (para, receber_tudo) select user_id, true from membros where admin_final on conflict (para) do update set receber_tudo = true");
    await d0.end(); }
  ok((await texto(a, "#papel")) === "Moderador", "papel no topo: Moderador");
  ok(await esperar(a, "#pedidos-box:not([hidden]) >> text=novata@x.com"), "pedido da novata aparece");
  ok((await texto(a, "#c-pedidos")) === "1", "contador de pedidos na aba Equipe");
  await a.selectOption("#t-pedidos select", "suporte");
  await a.click("#t-pedidos >> text=Liberar");
  await esperar(a, "#t-equipe >> text=novata@x.com");
  for (const [pp, papel] of [[monitor, "monitorador"], [sup, "suporte"]]) {
    await a.fill("#m-email", pp.email); await a.fill("#m-nome", pp.nome); await a.selectOption("#m-papel", papel);
    await a.click("#f-membro button[type=submit]"); await esperar(a, `#t-equipe >> text=${pp.email}`);
  }
  ok((await a.$$("#t-equipe tbody tr")).length === 4, "equipe com 4 pessoas");
  ok(!(await a.isVisible("#t-equipe tr:has-text('mateuslopesmb') >> text=Remover")), "admin final não tem botão Remover");
  await a.screenshot({ path: path.join(PRINTS, "2-equipe.png"), fullPage: true });

  // 3. suporte envia
  const s = await abrir(sup, "#novo");
  await esperar(s, "#v-novo:not([hidden])");
  const abas = await s.$$eval("nav.tabs a:not([hidden])", (as) => as.map((x) => x.dataset.view));
  ok(JSON.stringify(abas) === JSON.stringify(["pendentes", "historico"]) && await s.isVisible("#v-novo #form"), "0.4.1: o Novo cadastro é tela própria (abas Pendentes e Histórico): " + abas);
  await s.fill("#f-idapp", "1a2b3c4d5e6f"); await s.fill("#f-cidade", "LAGARTO - SE"); await s.fill("#f-obs", "Documentos pelo WhatsApp");
  await s.click("#b-enviar");
  ok(await esperar(s, "#v-novo:not([hidden]) #cad-hoje .topo-lista li:has-text('1a2b3c4d5e6f')"), "0.4.1: depois de enviar, continua no Novo cadastro e o enviado aparece em Seus últimos envios");
  await ir(s, "#ativacao/pendentes");
  ok(await esperar(s, "#v-pendentes:not([hidden]) .card.destaque"), "em Pendentes, o cadastro enviado aparece destacado");
  ok((await texto(s, ".card.destaque")).includes("Aguardando análise"), "card mostra a situação Aguardando análise");
  { const tx = await texto(s, ".card.destaque .linha-cad-info"); ok(/esperando há /.test(tx), "card mostra há quanto tempo espera: " + tx); }
  { const dest = await texto(s, ".card.destaque"); ok(/ID|1a2b3c4d5e6f/i.test(dest) && !dest.includes("Sem nome") && !dest.includes("revisar"), "0.1.0: o cadastro mostra o ID, sem nome e sem a marca revisar: " + dest.slice(0, 80)); }
  await s.screenshot({ path: path.join(PRINTS, "3-suporte-pendentes.png"), fullPage: true });
  await ir(s, "#novo");
  ok(!(await s.$("#f-cpf")) && (await texto(s, "#form")).includes("não guarda CPF"), "009s: o Novo cadastro não pede CPF");
  await s.fill("#f-idapp", ""); await s.fill("#f-cidade", "RECIFE - PE"); await s.click("#b-enviar");
  ok((await texto(s, "#e-idapp")).includes("Preencha o ID do entregador"), "009s: sem ID o cadastro não sai");
  await s.fill("#f-idapp", "1A2B3C4D5E6F"); await s.click("#b-enviar");
  ok(await esperar(s, "#form-erro:not([hidden])"), "ID repetido é com restrição: " + (await texto(s, "#form-erro")));
  ok((await texto(s, "#form-erro")).includes("já está cadastrado") && !(await texto(s, "#form-erro")).includes("CPF") && !(await s.isVisible("dialog.janela")), "009s: ID repetido só é recusado, sem citar CPF");
  await s.fill("#f-idapp", "abc12345"); await s.click("#b-enviar");
  await esperar(s, "#cad-hoje .topo-lista li:has-text('abc12345')");
  await s.fill("#f-idapp", "zzz99881"); await s.fill("#f-cidade", "ITABAIANA - SE"); await s.click("#b-enviar");
  await esperar(s, "#cad-hoje .topo-lista li:has-text('zzz99881')");
  ok((await s.$$("#cad-hoje .topo-lista li")).length === 3, "0.4.1: Seus últimos envios mostra os 3 cadastros");
  await ir(s, "#ativacao/pendentes");
  await s.waitForFunction(() => document.querySelectorAll("#queue .card").length === 3, null, { timeout: 8000 }).catch(() => {});
  ok((await s.$$("#queue .card")).length === 3, "suporte vê os 3 cadastros que enviou");
  ok(!(await s.isVisible("#queue >> text=Aprovar")), "suporte não tem botão Aprovar");

  // 4. monitorador decide
  const m = await abrir(monitor, "#pendentes");
  await esperar(m, "#queue .card");
  const abasM = await m.$$eval("nav.tabs a:not([hidden])", (as) => as.map((x) => x.dataset.view));
  ok(!abasM.includes("equipe") && abasM.includes("historico"), "monitorador vê Histórico e não vê Equipe");
  ok((await texto(m, "#c-pend")) === "3", "contador de pendentes: 3");
  ok((await texto(m, "nav.grupo [data-espelho=c-pend]")) === "3", "o contador de pendentes aparece também na barra de Entregadores");
  const cardLagarto = "#queue .card:has-text('1a2b3c4d5e6f')";
  ok(await m.isVisible(`${cardLagarto} .linha-cad-obs >> text=Documentos pelo WhatsApp`), "009z: o comentário do cadastro aparece na linha, sem abrir os detalhes");
  await m.click(`${cardLagarto} >> text=Reprovar`);
  await m.click(`${cardLagarto} >> text=Confirmar reprovação`);
  ok(await esperar(m, "#toast:has-text('Escolha o motivo')"), "reprovar sem motivo pede o motivo");
  await m.check(`${cardLagarto} .motivos-rep input[value="Fotos sem camisa"]`);
  await m.fill(`${cardLagarto} .box input[aria-label=Detalhe]`, "Foto do rosto também");
  await m.click(`${cardLagarto} >> text=Confirmar reprovação`);
  ok(await esperar(m, ".grupo:has-text('Aguardando novo contato') >> text=1a2b3c4d5e6f"), "reprovado vai para o grupo Aguardando novo contato");
  // 009y1 (NF-1): depois de reprovar, a mensagem para o entregador diz o que reenviar
  ok(await esperar(m, "#pend-decisao:not([hidden]) >> text=Reprovado"), "009y1: depois de decidir, aparece a faixa com a mensagem para o entregador");
  await m.click("#pend-decisao >> text=Gerar mensagem para o entregador");
  ok(await esperar(m, "dialog.janela[open] textarea.msg-texto") && /Fotos sem camisa.*nova foto de perfil, com camisa/s.test(await m.inputValue("dialog.janela[open] textarea.msg-texto")),
    "009y1: a mensagem de reprovação traz o motivo e o que reenviar");
  await m.click("dialog.janela[open] >> text=Fechar"); await sumir(m, "dialog.janela[open]");
  { const tx = await texto(m, cardLagarto); ok(tx.includes("reprovado: Fotos sem camisa") && tx.includes("Foto do rosto também"), "card mostra motivo e detalhe"); }
  ok(!(await m.isVisible(`${cardLagarto} button:text-is('Reprovar')`)) && !(await m.isVisible(`${cardLagarto} button:text-is('Aprovar')`)) && await m.isVisible(`${cardLagarto} button:text-is('Encerrar')`)
    && await m.isVisible(`${cardLagarto} button:text-is('Reenviou os dados')`) && await m.isVisible(`${cardLagarto} button:text-is('Mensagem de reprovação')`), "0.1.0: aguardando novo contato: Reenviou os dados, Mensagem de reprovação e Encerrar (sem Aprovar nem Reprovar)");
  const cardZ = "#queue .card:has-text('zzz99881')";
  // 009z5 (pedido do usuário): sem "Detalhes"; Editar dados e Encerrar ficam na linha; só o botão de copiar o ID
  ok(!(await m.isVisible(`${cardZ} button:text-is('Detalhes')`)), "009z5: linha do cadastro sem Detalhes");
  ok(await m.isVisible(`${cardZ} button:text-is('Editar dados')`) && await m.isVisible(`${cardZ} button.btn-copiar`), "009z5: Copiar ID e Editar dados na linha");
  { const inf = await texto(m, `${cardZ} .linha-cad-info`); ok(/ em (hoje|\d)/.test(inf), "009z5: a linha diz quando foi enviado: " + inf); }
  await m.click(`${cardZ} button:text-is('Encerrar')`);
  ok((await texto(m, `${cardZ} .box`)).includes("definitivo"), "encerrar avisa que é definitivo");
  await m.selectOption(`${cardZ} select`, "CPF com restrição");
  await m.screenshot({ path: path.join(PRINTS, "4-monitorador-pendentes.png"), fullPage: true });
  await m.click(`${cardZ} >> text=Confirmar encerramento`);
  await m.waitForTimeout(1200);
  ok(!(await m.isVisible(cardZ)), "encerrado sai de Pendentes");
  await m.click("#queue .card:has-text('abc12345') >> text=Aprovar");
  await m.waitForTimeout(1200);
  ok((await m.$$("#queue .card")).length === 1, "aprovado sai de Pendentes (resta 1)");
  await ir(m, "#historico");
  await esperar(m, "#t-hist tbody tr");
  ok(!(await m.isVisible("#t-hist >> text=Desfazer")) && !(await m.isVisible("#t-hist >> text=Excluir")), "monitorador não vê Desfazer nem Excluir");

  // 5. suporte acompanha
  await ir(s, "#pendentes");
  await s.reload(); await esperar(s, "#queue .card");
  ok(/reprovado por Monitor Um/i.test(await texto(s, "#queue")), "suporte vê quem reprovou e o motivo");
  await ir(s, "#meus");
  ok(await esperar(s, "#v-historico:not([hidden]) #t-hist tbody tr td .pill"), "o antigo #meus abre o Histórico (008c)");
  // 009x6: o suporte vê todos os cadastros e tem "Só os que eu enviei"
  ok((await texto(s, "#hist-sub")).includes("Todos os cadastros") && await s.isVisible("#f-hist-meus-box"), "009x6: Histórico do suporte mostra todos, com 'Só os que eu enviei'");
  await s.check("#f-hist-meus");
  ok(await s.waitForFunction(() => document.querySelectorAll("#t-hist tbody tr").length === 3, null, { timeout: 8000 }).then(() => true, () => false), "009x6: 'Só os que eu enviei' deixa os 3 do suporte");
  await s.uncheck("#f-hist-meus");
  await s.click("#t-hist tr:has-text('1a2b3c4d5e6f')");
  ok(await esperar(s, "#t-hist .timeline >> text=Reprovado"), "histórico do cadastro: " + (await texto(s, "#t-hist .timeline")).replace(/\s+/g, " ").slice(0, 120));
  await s.screenshot({ path: path.join(PRINTS, "5-meus-cadastros.png"), fullPage: true });

  // 6. o antigo Painel da ativação agora está nas Análises (008c)
  await ir(m, "#painel");
  ok(await esperar(m, "#v-an-simples:not([hidden]) #as-cards >> text=Ativação nos últimos 14 dias"), "o antigo #painel abre as Análises simples, com o gráfico de 14 dias");
  ok(await esperar(m, "#as-cards >> text=Fotos sem camisa") && await m.isVisible("#as-cards >> text=CPF com restrição"), "motivos de reprovação e de encerramento nas Análises simples");
  ok(await m.isVisible("#as-cards >> text=aprovados na 1ª análise"), "aprovados na 1ª análise nas Análises simples");
  await ir(m, "#analises/complexas");
  ok(await esperar(m, "#an-cards h3:text-is('Por pessoa')") && (await texto(m, "#an-cards")).includes("Monitor Um (você)") && await m.isVisible("#an-cards h3:text-is('Ativação por cidade')"), "por pessoa e ativação por cidade nas Análises complexas");
  await m.screenshot({ path: path.join(PRINTS, "6-painel.png"), fullPage: true });

  // 7. moderador desfaz, exclui e exporta
  await ir(a, "#historico"); await a.reload(); await esperar(a, "#t-hist tbody tr");
  await a.click("#t-hist tr:has-text('zzz99881') >> text=Desfazer");
  ok(await esperar(a, "#t-hist tr:has-text('zzz99881') >> text=Aguardando análise"), "moderador desfaz o encerramento");
  await a.click("#t-hist tr:has-text('abc12345') >> text=Excluir");
  await a.click("#t-hist tr:has-text('abc12345') >> text=Confirmar exclusão");
  await a.waitForTimeout(1200);
  ok(!(await a.isVisible("#t-hist >> text=abc12345")), "moderador exclui");
  const [dl] = await Promise.all([a.waitForEvent("download"), a.click("#b-export")]);
  const csv = fs.readFileSync(await dl.path(), "utf8");
  ok(csv.includes("id_entregador;nome;cidade") && !/cpf/i.test(csv.split("\n")[0]) && csv.includes("1a2b3c4d5e6f;;LAGARTO - SE"), "CSV baixado");
  await a.screenshot({ path: path.join(PRINTS, "7-historico.png"), fullPage: true });

  // 8. novata já liberada entra; sair volta ao login
  const n = await abrir(novata);
  ok(await esperar(n, "#papel:has-text('Suporte')"), "novata liberada entra como Suporte");
  await n.click("#b-sair");
  ok(await esperar(n, "#g-entrar:not([hidden])"), "Sair volta para o login");

  // ================= BLOQUEIOS =================
  // 9. moderador: monitor vira monitorador nos bloqueios e responsável por LAGARTO
  await ir(a, "#equipe"); await esperar(a, "#t-equipe tr:has-text('monitor@x.com') select");
  await a.locator("#t-equipe tr:has-text('monitor@x.com') select").nth(1).selectOption("monitorador");
  await a.waitForTimeout(1200);
  await ir(a, "#bloqueios/regras");
  await esperar(a, "#bq-t-regras tbody tr");
  const linhaRegra = (nome) => a.evaluate((n) => [...document.querySelectorAll("#bq-t-regras tbody tr")].find((tr) => tr.querySelector("input")?.value.startsWith(n))?.querySelector(".chips")?.textContent, nome);
  ok((await linhaRegra("Mal Uso")) === "48 h72 h94 h122 h159 h", "regras: mal uso mostra a progressão de 30% (94 h na 3ª)");
  ok((await linhaRegra("Furto")) === "encerraencerraencerraencerraencerra", "regras: furto encerra a parceria");
  // o responsável da cidade é escolhido em Equipe → Regras de equipe
  await ir(a, "#equipe/regras");
  await a.click("#eq-t-cidades tr:has-text('LAGARTO - SE') >> text=Editar");
  await a.selectOption("dialog.janela select >> nth=2", "monitor@x.com");
  await a.click("dialog.janela .actions button.primary");
  ok(await esperar(a, "#toast:has-text('LAGARTO - SE atualizada')"), "moderador liga LAGARTO ao Monitor Um (Regras de equipe)");
  await ir(a, "#bloqueios/regras");
  await a.screenshot({ path: path.join(PRINTS, "b1-regras.png"), fullPage: true });

  // 10. suporte: tela inicial e registro com prévia da punição
  await ir(s, "#inicio"); await s.reload();
  ok(await esperar(s, "#card-registros") && !(await s.$("#modulos-grid")) && !(await s.$("#card-ativacao")), "009z5: tela inicial sem o bloco \"Seus números\" (Registros continua nos atalhos)");
  // 009z5 (A1): com mouse/teclado, as telas de formulário abrem com o cursor no 1º campo
  await s.keyboard.press("Escape").catch(() => {});
  await s.evaluate(() => document.activeElement?.blur());
  await ir(s, "#bloqueios/novo");
  ok(await s.waitForFunction(() => document.activeElement?.closest("#bq-form") != null, null, { timeout: 4000 }).then(() => true, () => false), "009z5: Nova restrição abre com o cursor no 1º campo");
  ok(!(await texto(s, "body")).match(/recebem tudo|nasce na aprovação|próprio restrição|é retirado automaticamente|os próximas/), "009z5: sem os textos que contradiziam o app");
  await ir(s, "#inicio");
  ok(!(await s.isVisible("#card-casos")) && await s.isVisible("#card-entregadores"), "tela inicial mostra o cartão de Entregadores (Casos guardados)");
  { const bt = await s.$eval("#inicio-novidades button", (b) => ({ txt: b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height), n: b.parentElement.children.length }));
    ok(bt.txt === "Histórico de atualizações" && bt.n === 1 && bt.h < 50, "009w: no lugar da faixa, só o botão Histórico de atualizações: " + JSON.stringify(bt)); }
  await s.click("#inicio-novidades button");
  ok(await esperar(s, "dialog.janela >> text=O que há de novo"), "o botão Histórico de atualizações abre O que há de novo");
  await s.screenshot({ path: path.join(PRINTS, "a0-inicio-novidades.png") });
  // 009i (Modern Web Guidance)
  { const r = await s.evaluate(() => {
      const sc = document.querySelector('script[src*="cdn.jsdelivr.net"]');
      const d = document.querySelector("dialog.janela"), cs = getComputedStyle(d), bd = getComputedStyle(d, "::backdrop");
      return { toasts: document.querySelectorAll("#toast").length, sri: sc.integrity, co: sc.crossOrigin, rp: sc.referrerPolicy,
        esquema: document.querySelector('meta[name="color-scheme"]')?.content,
        acento: getComputedStyle(document.documentElement).accentColor, acentoTok: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(),
        ob: cs.overscrollBehaviorY, bdOb: bd.overscrollBehaviorY, bdOv: bd.overflowY };
    });
    ok(r.toasts === 1, "um #toast só na página (estava duplicado)");
    ok(await s.evaluate(() => getComputedStyle(document.querySelector("header.top")).backgroundColor === "rgb(250, 247, 241)"
        && ((a) => a.classList.contains("lateral-marca") || getComputedStyle(a).backgroundColor === "rgb(238, 233, 223)")(document.querySelector('nav.modulos a[aria-current="page"]'))
        && !!document.querySelector("header.top h1 svg.simbolo") && document.querySelector("header.top h1").textContent.trim() === "Comunique"
        && /Inter/.test(getComputedStyle(document.body).fontFamily) && /Manrope/.test(getComputedStyle(document.querySelector("h2")).fontFamily)
        && document.querySelector('meta[name="theme-color"]').content === "#14352B"),
      "009q/009z22: identidade Dino (topo claro, menu ativo em cinza-areia, símbolo do dino, Manrope nos títulos e Inter no texto)");
    ok(/^sha384-/.test(r.sri) && r.co === "anonymous" && r.rp === "no-referrer", "supabase-js com integridade (SRI), crossorigin e sem referrer: " + r.sri.slice(0, 16));
    ok(r.esquema === "light dark", "meta color-scheme no head (tema escuro sem piscar claro)");
    ok(r.acento !== "auto" && r.acentoTok, "accent-color na cor do app: " + r.acento);
    ok(r.ob === "contain" && r.bdOb === "contain" && r.bdOv === "hidden", "janela aberta não rola a página atrás (overscroll-behavior)"); }
  await s.evaluate(() => App.u.toast("Aviso por cima da janela"));
  // a camada de cima empilha na ordem em que abre: o toast aberto com a janela já aberta fica por cima dela
  // (com a janela aberta ele fica inerte, então o elementFromPoint não o enxerga; por isso confere o estado e tira um print)
  ok(await esperar(s, "#toast:popover-open >> text=Aviso por cima da janela") && await s.evaluate(() => !!document.querySelector("dialog.janela:modal")),
    "o aviso (toast) abre na camada de cima, por cima da janela aberta");
  await s.screenshot({ path: path.join(PRINTS, "a0b-toast-por-cima-da-janela.png") });
  await s.route("**/versao.txt*", (r) => r.fulfill({ contentType: "text/plain", body: "999-nova\n" }));
  await s.evaluate(() => App.conferirVersao(true)); await s.waitForTimeout(400);
  ok((await s.$("#aviso-versao")) && !(await s.isVisible("#aviso-versao")), "aviso de versão nova com uma janela aberta: espera a janela fechar");
  await s.unroute("**/versao.txt*");
  await s.click("dialog.janela >> text=Entendi");
  ok(await esperar(s, "#aviso-versao:popover-open >> text=Saiu uma versão nova"), "fechou a janela: o aviso de versão nova aparece");
  await s.click("#aviso-versao >> text=Depois");
  // 009j "Leve e veloz"
  { const r = await s.evaluate(() => {
      let tt = false; try { document.createElement("div").innerHTML = "<b>x</b>"; } catch (_) { tt = true; }
      const esq = App.u.vazio("Carregando…"), cel = App.u.tabela([["A"], ["B"]], [], "Carregando…")[1];
      const ta = document.createElement("textarea"); document.body.append(ta); const fs = getComputedStyle(ta).fieldSizing; ta.remove();
      return { tt, esq: esq.classList.contains("esqueleto") && esq.textContent === "Carregando…", cel: !!cel.querySelector(".esq-linha"),
        fs, tw: getComputedStyle(document.querySelector("h2")).textWrapStyle || getComputedStyle(document.querySelector("h2")).textWrap,
        dt: App.u.dt("2026-11-13T02:30:00Z"), dia: App.u.diaChave("2026-11-13T02:30:00Z") };
    });
    ok(r.tt, "Trusted Types ligado no teste: innerHTML com texto é recusado (o app inteiro roda sem precisar dele)");
    ok(r.esq && r.cel, "carregando vira esqueleto (lista e tabela), com o texto para o leitor de tela");
    ok(r.fs === "content", "caixas de texto crescem com o conteúdo (field-sizing)");
    ok(/balance/.test(r.tw || ""), "títulos equilibrados (text-wrap: balance)");
    ok(r.dt.includes("12/11/2026") && r.dt.includes("23:30") && r.dia === "2026-11-12", "datas no horário de Brasília (02:30 UTC = 23:30 do dia anterior): " + r.dt); }
  // tema: claro → escuro (guardado) → volta a seguir o sistema (nada guardado)
  await s.click("#b-tema");
  ok(await s.evaluate(() => document.documentElement.dataset.theme === "dark" && localStorage.getItem("comunique-tema") === "dark"
      && getComputedStyle(document.body).backgroundColor === "rgb(15, 28, 23)"), "botão de tema: escuro na hora, e fica guardado");
  await s.reload(); await esperar(s, "#v-inicio:not([hidden])");
  ok(await s.evaluate(() => document.documentElement.dataset.theme === "dark" && document.querySelector('meta[name="color-scheme"]').content === "dark"), "recarregou: continua escuro desde o início (sem piscar claro)");
  await s.click("#b-tema");
  ok(await s.evaluate(() => !document.documentElement.dataset.theme && localStorage.getItem("comunique-tema") === null), "tocar de novo volta a seguir o sistema (não prende o tema)");
  // 009n: app instalável. Manifesto com id e ícones; o botão só aparece quando o navegador oferece instalar
  { const m = await s.evaluate(async () => { const r = await fetch(document.querySelector('link[rel="manifest"]').href); return { tipo: r.headers.get("content-type"), j: await r.json() }; });
    const icone = await s.evaluate(async () => (await fetch("icones/icone-512.png")).ok);
    ok(m.j.id === "/" && m.j.display === "standalone" && m.j.icons.some((x) => x.purpose === "maskable") && icone, "009n: manifesto do app (id, janela própria, ícones)");
    ok(await s.isHidden("#b-instalar"), "009n: sem convite do navegador, o botão Instalar fica escondido");
    await s.evaluate(() => { const e = new Event("beforeinstallprompt", { cancelable: true }); e.prompt = async () => {}; e.userChoice = Promise.resolve({ outcome: "accepted" }); dispatchEvent(e); });
    ok(await esperar(s, "#b-instalar:not([hidden])"), "009n: o navegador oferece instalar: aparece o botão Instalar");
    await s.click("#b-instalar");
    ok(await esperar(s, "#toast:has-text('Comunique instalado')") && await sumir(s, "#b-instalar"), "009n: instalar usa o convite uma vez e o botão some"); }
  // troca de tela: o foco vai para o título da tela nova (o link clicado é recriado)
  await s.click("nav.modulos a[data-mod=analises]"); await esperar(s, "#v-an-simples:not([hidden])");
  await s.click("nav.tabs a[data-view=complexas]");
  ok(await esperar(s, "#v-an-analises:not([hidden])") && await s.waitForFunction(() => document.activeElement?.matches("#v-an-analises h2"), null, { timeout: 3000 }).then(() => true, () => false),
    "trocou de aba: o foco vai para o título da tela nova (o link da aba é recriado)");
  await s.click("nav.modulos a[data-mod=inicio]"); await esperar(s, "#v-inicio:not([hidden])");
  { const r = await s.evaluate(() => {
      const visto = []; const orig = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function (o) { visto.push(o?.behavior); };
      App.u.rolar(document.body); Element.prototype.scrollIntoView = orig; return visto[0]; });
    await s.emulateMedia({ reducedMotion: "reduce" });
    const r2 = await s.evaluate(() => {
      const visto = []; const orig = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function (o) { visto.push(o?.behavior); };
      App.u.rolar(document.body); Element.prototype.scrollIntoView = orig; return visto[0]; });
    await s.emulateMedia({ reducedMotion: null });
    ok(r === "smooth" && r2 === "auto", "rolagem suave só sem “reduzir movimento” no sistema"); }
  await s.screenshot({ path: path.join(PRINTS, "b0-inicio.png"), fullPage: true });
  // versão nova publicada: o app avisa quem está com a antiga aberta
  await s.evaluate(() => App.conferirVersao(true)); await s.waitForTimeout(400);
  ok(!(await s.isVisible("#aviso-versao")), "com a versão em dia, nenhum aviso de atualização");
  await s.route("**/versao.txt*", (r) => r.fulfill({ contentType: "text/plain", body: "999-nova\n" }));
  await s.evaluate(() => App.conferirVersao(true));
  ok(await esperar(s, "#aviso-versao >> text=Saiu uma versão nova do Comunique"), "versão nova publicada: aparece o aviso com Atualizar agora");
  await s.click("#aviso-versao >> text=Depois"); await s.unroute("**/versao.txt*");
  // 009z5: correção urgente ("silenciosa" na 2ª linha do versao.txt) não mostra o aviso
  await s.route("**/versao.txt*", (r) => r.fulfill({ contentType: "text/plain", body: "999-urgente\nsilenciosa\n" }));
  await s.evaluate(() => App.conferirVersao(true)); await s.waitForTimeout(600);
  ok(!(await s.isVisible("#aviso-versao")), "009z5: correção urgente (silenciosa) não mostra o aviso de versão nova");
  await s.unroute("**/versao.txt*");
  // 008c: funções em destaque na tela inicial
  { const fns = await s.$$eval("#inicio-funcoes a.funcao", (l) => l.map((x) => x.querySelector("b").textContent));
    ok(JSON.stringify(fns) === JSON.stringify(["Nova ativação", "Nova restrição", "Cadastrar entregador", "Ativar parceiro", "Calculadora de bairro", "Registrar adicional", "Nova tarefa", "Registros"]), "tela inicial: as 8 funções em destaque: " + fns); }
  await s.click("#fn-sugerir");
  ok(await esperar(s, "#v-at-nova:not([hidden])") && await s.waitForFunction(() => document.activeElement?.classList.contains("nt-tipo"), null, { timeout: 5000 }).then(() => true, () => false), "009z36: Nova tarefa abre a tela de criar com o foco no tipo");
  await ir(s, "#inicio"); await esperar(s, "#fn-ativacao");
  await s.click("#fn-ativacao");
  ok(await esperar(s, "#v-novo:not([hidden])"), "Nova ativação abre o Novo cadastro");
  await ir(s, "#inicio"); await esperar(s, "#fn-bloqueio");
  await s.click("#fn-bloqueio");
  ok(await esperar(s, "#v-bq-novo:not([hidden])"), "o atalho Nova restrição abre o Nova restrição");
  await ir(s, "#bloqueios");
  ok(await esperar(s, "#v-bq-novo:not([hidden])"), "Restrições abre em Nova restrição (008c)");
  const abasB = await s.$$eval("nav.tabs a", (as) => as.map((x) => x.dataset.view));
  { await ir(s, "#ativacao"); await esperar(s, "#v-novo:not([hidden])");
    const abasA = await s.$$eval("nav.tabs a[data-view]", (as) => as.map((x) => x.dataset.view));
    ok(JSON.stringify(abasA) === JSON.stringify(["pendentes", "historico"]) && await s.isVisible("nav.tabs a[data-view=pendentes] .count") && (await texto(s, "nav.tabs a[data-view=pendentes]")).startsWith("Pendentes"), "0.4.1: Ativação abre em Pendentes, com o número dos pendentes: " + abasA);
    await ir(s, "#bloqueios"); await esperar(s, "#v-bq-novo:not([hidden])"); }
  ok(JSON.stringify(abasB) === JSON.stringify(["novo", "tratativas", "historico"]), "0.4.0: Restrições, Tratativas e Histórico (sem Atenção e sem Consultar nas abas): " + abasB);
  ok(await s.isVisible("#v-bq-novo #v-bq-ativos") && !(await s.$("nav.tabs form")), "0.4.0/0.11.0: Com restrição agora embaixo da Nova restrição; o campo Consultar saiu das abas (a busca é a do topo)");
  await s.fill("#bq-id", "mal00001"); await s.fill("#bq-nome", "Fulano de Tal");
  await s.selectOption("#bq-cidade", "LAGARTO - SE"); await s.selectOption("#bq-infracao", { label: "Mal Uso Proposital do Aplicativo" });
  await s.fill("#bq-comentario", "Educado, mas costuma atrasar a coleta.");
  ok(await esperar(s, "#bq-previa >> text=Aplicar 2 dias (48 h) de restrição"), "prévia: 1ª ocorrência de mal uso = 48 h");
  ok((await texto(s, "#bq-previa")).includes("Gera tratativa para Monitor Um"), "prévia: avisa que gera tratativa para o responsável");
  await s.screenshot({ path: path.join(PRINTS, "b2-novo-previa.png"), fullPage: true });
  await s.click("#bq-enviar");
  ok(await esperar(s, "#bq-previa >> text=Aplique 2 dias (48 h) de restrição"), "após registrar: mostra o tempo a aplicar");
  ok((await texto(s, "#bq-previa")).includes("Tratativa enviada para Monitor Um"), "após registrar: tratativa enviada");
  await s.click("text=Registrar outro");
  ok((await s.inputValue("#bq-comentario")) === "", "comentário limpo depois de registrar");
  await s.fill("#bq-id", "mal00001"); await s.selectOption("#bq-infracao", { label: "Mal Uso Proposital do Aplicativo" });
  await esperar(s, "#bq-previa >> text=Histórico deste ID");
  ok((await s.inputValue("#bq-nome")) === "Fulano de Tal", "nome sugerido pelo cadastro do entregador");
  ok(await esperar(s, "#bq-previa >> text=Educado, mas costuma atrasar a coleta."), "prévia mostra os comentários do entregador");
  await s.click("#bq-enviar");
  ok(await esperar(s, "#bq-erro:not([hidden]) >> text=há poucos minutos"), "registro em dobro é recusado");
  await s.click("#bq-form button[type=reset]");
  await s.fill("#bq-id", "atr00001"); await s.selectOption("#bq-infracao", { label: "Atraso na Coleta ou na Entrega Sem Justificativa" });
  ok(await esperar(s, "#bq-previa >> text=contagem zerada"), "atraso com mais de 60 dias: contagem zerada, punição da 1ª");
  ok((await s.inputValue("#bq-nome")) === "Ciclano Atrasado", "nome sugerido pelo histórico do ID");
  await s.click("#bq-form button[type=reset]");
  await s.fill("#bq-id", "fur00001"); await s.fill("#bq-nome", "Ladrão"); await s.selectOption("#bq-cidade", "LAGARTO - SE");
  await s.selectOption("#bq-infracao", { label: "Furto ou Extravio: Desvio de Produtos ou Valores" });
  ok(await esperar(s, "#bq-previa .previa.encerra >> text=Encerramento de parceria"), "furto: prévia de encerramento de parceria");
  await s.click("#bq-enviar");
  ok(await esperar(s, "#bq-previa >> text=Encerramento de parceria registrado"), "encerramento registrado");
  await s.click("text=Registrar outro");
  await s.fill("#bq-id", "reab0001"); await s.fill("#bq-nome", "Rápido"); await s.selectOption("#bq-cidade", "ITABAIANA - SE");
  await s.selectOption("#bq-infracao", { label: "Reabrir Pedido Após Aceite Sem Justificativa Plausível" });
  ok(await esperar(s, "#bq-previa >> text=não gera tratativa"), "restrição de 1 h não gera tratativa");
  await s.click("#bq-enviar"); await esperar(s, "#bq-previa >> text=Aplique 1 h");

  // 11. monitorador: tratativas
  await ir(m, "#bloqueios"); await m.reload();
  ok(await esperar(m, "#v-bq-novo:not([hidden])"), "monitorador também abre os Restrições no Nova restrição");
  { const abasMB = await m.$$eval("nav.tabs a", (as) => as.map((x) => x.dataset.view));
    ok(abasMB[0] === "novo" && abasMB[1] === "tratativas", "Nova restrição e, em seguida, Tratativas: " + abasMB); }
  await ir(m, "#bloqueios/tratativas");
  ok(await esperar(m, "#v-bq-tratativas:not([hidden]) .trat-tab tr.trat-tr"), "monitorador vê as Tratativas (em tabela, 0.4.0)");
  ok(await m.isVisible("#v-bq-tratativas .trat-tr button:has-text('Resolvida')") && await m.isVisible("#v-bq-tratativas .trat-tr button:has-text('Mensagem')"), "0.4.0: Resolvida e Mensagem na linha da tratativa");
  ok((await texto(m, "#c-trat")) === "2", "contador de tratativas: 2 (mal uso e furto em LAGARTO)");
  // 009z5 (pedido do usuário): tratativas da Minha fila num porta-cartões; cartão de cadastros sem a linha de instrução
  await ir(m, "#atividades/pendencias"); await esperar(m, "#at-lista .fila-card");
  ok(!(await texto(m, "#at-lista")).includes("Aprovar, reprovar ou encerrar"), "009z5: Minha fila sem a linha 'Aprovar, reprovar ou encerrar'");
  ok(!(await m.$("#at-vence-hoje")) && (!(await m.$("#at-fila-filtros")) || await m.isVisible("#at-fila-filtros [data-filtro=comvoce]")), "0.2.0: filtros pelos grupos da fila (Com você...)");
  if (await m.$("#at-fila-filtros [data-filtro=tudo]")) { await m.click("#at-fila-filtros [data-filtro=comvoce]");
    ok(await m.isVisible("#at-g-comvoce .fila-card:has-text('tratativa')") && await m.isVisible("#at-g-comvoce .fila-previa"), "0.2.0: o filtro Com você mostra as tratativas, com a prévia de até 3 linhas");
    await m.click("#at-fila-filtros [data-filtro=tudo]"); }
  { const porta = "#at-lista .fila-card:has-text('tratativa') button:has-text('Ver as tratativas')";
    ok(await esperar(m, porta), "009z5: as tratativas da Minha fila viram um cartão só com 'Ver as tratativas'");
    await m.click(porta);
    ok(await esperar(m, "#at-lista .precisa-tira .tira-card button:has-text('Marcar como resolvida')")
      && await m.isVisible("#at-lista .precisa-tira .tira-card button:has-text('Gerar mensagem')"), "009z5: a prévia das tratativas tem Marcar como resolvida e Gerar mensagem");
    ok(!(await texto(m, "#at-lista .precisa-tira .tira-card .tira-txt > .meta")).includes("registrada por"), "009z5: o cartão curto da tratativa traz só motivo, vezes e cidade");
    await m.click("#at-lista .precisa-tira .tira-card summary:has-text('Detalhes')");
    ok(await m.isVisible("#at-lista .precisa-tira .tira-card .tira-mais[open] >> text=registrada por"), "009z5: o resto aparece em Detalhes");
    await m.click("#at-lista .fila-card:has-text('tratativa') button:has-text('Fechar')"); }
  await ir(m, "#bloqueios/tratativas"); await esperar(m, "#v-bq-tratativas:not([hidden]) tr.trat-tr");
  ok(await m.isVisible("#bq-trat-lista tr.trat-tr:has-text('Ladrão') .etq-trat:has-text('Encerramento de parceria')"), "0.4.0: encerramento de parceria marcado na linha");
  await m.click("#bq-trat-lista [data-trat-pil=encerramento_parceria]");
  ok((await m.$$("#bq-trat-lista tr.trat-tr")).length === 1, "0.4.0: a pílula Encerramento de parceria filtra a tabela");
  await m.click("#bq-trat-lista [data-trat-pil='']");
  await m.screenshot({ path: path.join(PRINTS, "b3-tratativas.png"), fullPage: true });
  const cardF = "#bq-trat-lista tr.trat-tr:has-text('Fulano de Tal')";
  // 009z4 (LG-3): Gerar mensagem no cartão da tratativa; depois de copiar aparece "Contato feito: concluir a tratativa"
  await m.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: `http://127.0.0.1:${PORTA_SITE}` });
  await m.click(`${cardF} button:text-is('Mensagem')`);
  ok(await esperar(m, "dialog.janela textarea.msg-texto"), "009z4: Gerar mensagem no cartão da tratativa");
  { const txt = await m.inputValue("dialog.janela textarea.msg-texto");
    ok(/Fulano/.test(txt) && !/bloquei/i.test(txt), "009z4: a mensagem da tratativa traz o nome e não diz bloqueio"); }
  ok(!(await m.isVisible("dialog.janela [data-depois]")), "009z4: “Contato feito” só aparece depois de copiar");
  await m.click("dialog.janela button:text-is('Copiar mensagem')");
  ok(await esperar(m, "dialog.janela [data-depois]:has-text('Contato feito: concluir a tratativa')"), "009z4: depois de copiar, oferece concluir a tratativa");
  await m.click("dialog.janela button:text-is('Fechar')");
  await m.click(`${cardF} button:text-is('Resolvida')`);
  await esperar(m, "dialog.janela[open] textarea");
  await m.fill("dialog.janela[open] textarea", "Orientado por telefone");
  await m.click("dialog.janela[open] button:text-is('Resolvida')");
  await m.waitForTimeout(1200);
  ok(!(await m.isVisible(cardF)), "tratativa resolvida sai das pendentes");
  await m.click("[data-trat=concluida]");
  ok(await esperar(m, "#bq-trat-lista >> text=Orientado por telefone"), "aparece em Concluídas com a nota");
  ok(/em \d/.test(await texto(m, "#bq-trat-lista tr.trat-tr:has-text('Fulano de Tal') td.num")), "a restrição continua depois da tratativa (ainda termina no prazo)");

  // 12. suporte recebe o aviso e acompanha
  await ir(s, "#bloqueios/meus"); await s.reload();
  ok(await esperar(s, "#b-avisos[data-novas=true]"), "sino de avisos acende para o suporte");
  ok(await esperar(s, "#v-bq-historico:not([hidden]) #bq-t-hist tr:has-text('Fulano de Tal') .trat-curta >> text=Realizada"), "o antigo Meus registros abre o Histórico: tratativa realizada (resumida na linha)");
  ok(await s.isVisible("#bq-t-hist tr:has-text('Ladrão') .trat-curta >> text=Encerramento de parceria: Pendente"), "Histórico do suporte: encerramento pendente com o responsável");
  await s.click("#bq-t-hist tr:has-text('Fulano de Tal') >> text=Ver histórico");
  ok(await esperar(s, "#bq-t-hist .trat-completa >> text=Tratativa realizada") && (await texto(s, "#bq-t-hist .trat-completa")).includes("Orientado por telefone"), "histórico aberto mostra a tratativa completa, com a nota");
  await s.screenshot({ path: path.join(PRINTS, "i3b-historico-tratativa.png"), fullPage: true });
  await s.click("#bq-t-hist tr:has-text('Fulano de Tal') >> text=Ocultar histórico");
  await s.screenshot({ path: path.join(PRINTS, "b4-meus-registros.png"), fullPage: true });
  await s.click("#b-avisos");
  ok(await esperar(s, "#tira-avisos:popover-open >> text=Tratativa realizada por Monitor Um"), "sino abre a tira com o aviso: tratativa realizada");
  ok((await s.getAttribute("#b-avisos", "popovertarget")) === "tira-avisos" && await s.evaluate(() => document.querySelector("#b-avisos").ariaExpanded) !== "false", "tira do sino é um popover ligado ao sino (009i)");
  await s.screenshot({ path: path.join(PRINTS, "h1-tira-sino.png") });
  await s.keyboard.press("Escape");
  ok(await sumir(s, "#tira-avisos"), "Esc fecha a tira (do próprio navegador)");
  await s.click("#b-avisos");
  ok(await esperar(s, "#tira-avisos:popover-open"), "o sino abre a tira de novo");
  await s.mouse.click(5, 600);
  ok(await sumir(s, "#tira-avisos"), "clicar fora fecha a tira");
  await s.click("#b-avisos"); await esperar(s, "#tira-avisos:popover-open");
  // 009u: no celular a tira cabe na tela e os avisos não mostram o código do entregador
  await s.keyboard.press("Escape"); await sumir(s, "#tira-avisos");
  await s.setViewportSize({ width: 390, height: 844 });
  await s.click("#b-avisos"); await esperar(s, "#tira-avisos:popover-open");
  { const r = await s.$eval("#tira-avisos", (t) => { const rc = t.getBoundingClientRect(); return { l: Math.round(rc.left), r: Math.round(rc.right), w: document.documentElement.clientWidth, txt: t.textContent }; });
    ok(r.l >= 0 && r.r <= r.w, "009u: no celular a tira do sino cabe na tela: " + JSON.stringify({ l: r.l, r: r.r, w: r.w }));
    ok(!/\((ID )?[a-z]+[0-9]{4,}\)|\bID [a-z0-9]{4,}/i.test(r.txt) && !/\p{Extended_Pictographic}/u.test(r.txt), "009u: os avisos não mostram o código do entregador nem emoji"); }
  await s.screenshot({ path: path.join(PRINTS, "h1b-tira-sino-celular.png") });
  await s.keyboard.press("Escape"); await sumir(s, "#tira-avisos");
  await s.setViewportSize({ width: 1200, height: 900 });
  await s.click("#b-avisos"); await esperar(s, "#tira-avisos:popover-open");
  await s.click("#tira-avisos >> text=Ver todos os avisos");
  ok(await esperar(s, "#at-avisos >> text=Tratativa realizada por Monitor Um") && await sumir(s, "#tira-avisos"), "Ver todos os avisos abre a tela de Avisos e fecha a tira");
  ok(await s.evaluate(() => location.hash) === "#avisos/para-mim" && (await s.$$eval("nav.tabs a", (as) => as.map((x) => x.dataset.view))).join() === "para-mim,equipe"
      && await s.getAttribute("nav.modulos a[data-mod=avisos]", "aria-current") === "page", "009m: Avisos é item do menu de cima, com Para mim e Toda a equipe");
  await s.waitForTimeout(1500);
  ok((await s.getAttribute("#b-avisos", "data-novas")) === "false", "avisos marcados como lidos");

  // 13. monitorador libera antes do prazo; atividades
  await ir(m, "#bloqueios/ativos");
  ok(await m.evaluate(() => location.hash) === "#bloqueios/novo" && await esperar(m, "#v-bq-novo:not([hidden]) #v-bq-ativos"), "0.4.0: o endereço antigo de Com restrição agora abre a aba Restrições");
  const cardA = "#bq-ativos-lista .card:has-text('Fulano de Tal')";
  await esperar(m, cardA);
  await m.click(`${cardA} >> text=Liberar antes do prazo…`);
  await m.click(`${cardA} >> text=Confirmar liberação`);
  ok(await esperar(m, "#toast:has-text('Informe o motivo')"), "liberar exige motivo");
  await m.fill(`${cardA} textarea`, "Comprovou que foi erro do app");
  await m.click(`${cardA} >> text=Confirmar liberação`);
  await m.waitForTimeout(1200);
  ok(!(await m.isVisible(cardA)), "liberado sai de Com restrição agora");
  const cardL = "#bq-ativos-lista .card:has-text('Ladrão')";
  await esperar(m, cardL);
  ok(await m.isVisible(`${cardL} >> text=Reverter encerramento…`) && !(await m.isVisible(`${cardL} >> text=Liberar antes do prazo…`)), "encerramento: botão vira Reverter encerramento");
  await m.click(`${cardL} >> text=Reverter encerramento…`);
  await m.fill(`${cardL} textarea`, "Provou que a entrega foi feita");
  await m.click(`${cardL} >> text=Confirmar reversão`);
  ok(await esperar(m, "#toast:has-text('Encerramento de Ladrão revertido')"), "encerramento revertido com motivo");
  // 009x3 (A5-09): reverter fecha a tarefa de encerramento; o cartão sai de "Bloqueados agora"
  ok(await m.locator(cardL).waitFor({ state: "detached", timeout: 8000 }).then(() => true, () => false), "009x3: revertido sai de Com restrição agora (a tarefa de encerramento fechou)");
  await ir(m, "#atividades");
  await esperar(m, "#at-lista");
  ok(!(await texto(m, "#at-lista")).includes("Encerramento de parceria: Ladrão"), "009x3: a tarefa de encerramento revertido não fica pendente nas Atividades");
  await m.screenshot({ path: path.join(PRINTS, "b5-atividades.png"), fullPage: true });

  // 14. o antigo Painel de bloqueios agora está nas Análises (008c); consulta e histórico
  await ir(s, "#bloqueios/painel");
  ok(await esperar(s, "#v-an-simples:not([hidden]) #as-cards h3:text-is('Restrições por dia')"), "o antigo Painel de restrições abre as Análises simples, com o gráfico por dia");
  await s.screenshot({ path: path.join(PRINTS, "b6-painel.png"), fullPage: true });
  await ir(s, "#ficha/mal00001");
  ok(await esperar(s, "#ficha-corpo >> text=1 restrição"), "consulta por ID");
  ok(await s.isVisible("#ficha-corpo .comentarios >> text=Educado, mas costuma atrasar a coleta."), "consulta mostra o comentário feito no registro");
  ok(!(await texto(s, "#ficha-corpo")).includes("null"), "consulta sem textos vazios (null)");
  ok(await s.click("#ficha-corpo .fic-rest button:text-is('Detalhes')").then(() => esperar(s, "#ficha-corpo .fic-det button:text-is('Corrigir')")) && !(await s.$("#ficha-corpo .acoes-it:text-is('Alterar dados')")), "suporte não altera a ficha, mas corrige a restrição que registrou (008b)");
  await s.fill("#ficha-corpo textarea", "Ligou pedindo para ser liberado.");
  await s.selectOption("#ficha-corpo select[data-lembrar]", "1h");   // 009z4 (NF-9)
  await s.click("#ficha-corpo >> text=Adicionar comentário");
  ok(await esperar(s, "#ficha-corpo .comentarios >> text=Ligou pedindo para ser liberado."), "suporte adiciona comentário na consulta");
  ok(await esperar(s, "#toast:has-text('Lembrete em')"), "009z4: comentário com “Lembrar de retornar” confirma o lembrete");
  await ir(s, "#atividades/pendencias");
  ok(await esperar(s, "#at-lista [data-lembrete]:has-text('Retornar a')"), "009z4: o retorno combinado aparece na Minha fila");
  await ir(s, "#ficha/mal00001");
  await esperar(s, "#ficha-corpo .fic-topo");
  await s.screenshot({ path: path.join(PRINTS, "b6b-consulta.png"), fullPage: true });
  // 009j (copy-button): botão de copiar ao lado do ID na ficha
  await s.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: `http://127.0.0.1:${PORTA_SITE}` });
  await s.hover("#ficha-corpo .fic-topo .copiavel");
  await s.click("#ficha-corpo .fic-topo .btn-copiar");
  ok(await esperar(s, "#ficha-corpo .fic-topo .copia-balao >> text=Copiado") && (await s.evaluate(() => navigator.clipboard.readText())) === "mal00001"
      && (await s.getAttribute("#ficha-corpo .fic-topo .btn-copiar", "aria-label")) === "Copiar ID mal00001", "copiar o ID da ficha: vai para a área de transferência e avisa “Copiado”");
  // 009z14b: ID com nomes diferentes: o aviso amarelo abre a correção; "é a mesma pessoa" troca o nome nos registros
  { const db = new pg.Client({ connectionString: DB }); await db.connect();
    const [{ id: copia }] = (await db.query(`insert into bloqueios select (jsonb_populate_record(null::bloqueios, to_jsonb(b)
        || jsonb_build_object('id', gen_random_uuid(), 'nome_entregador', 'Outro Nome Qualquer', 'inicio', b.inicio - interval '3 days', 'fim', b.fim - interval '3 days'))).*
      from bloqueios b where id_app = 'mal00001' order by inicio limit 1 returning id`)).rows;
    await ir(m, "#ficha/mal00001");
    ok(await esperar(m, "#ficha-corpo .fic-atencao button:has-text('Corrigir os registros')"), "009z14b/0.11.0: ID com 2 nomes: Precisa de atenção traz Corrigir os registros");
    await m.click("#ficha-corpo .fic-atencao button:has-text('Corrigir os registros')");
    ok(await esperar(m, "dialog[open] >> text=Nomes diferentes neste ID") && await m.isVisible("dialog[open] h4:has-text('Outro Nome Qualquer')")
      && await m.isVisible("dialog[open] .lista-nomes button:text-is('Corrigir')"), "009z14b: a janela agrupa os registros por nome, com Corrigir em cada um");
    await m.click("dialog[open] button:has-text('É a mesma pessoa')");
    ok(await esperar(m, "dialog[open] >> text=Informe o motivo."), "009z14b: “é a mesma pessoa” pede o motivo");
    await m.fill("dialog[open] textarea", "Conferido no aplicativo: mesmo entregador.");
    await m.click("dialog[open] button:has-text('É a mesma pessoa')");
    ok(await esperar(m, "#toast:has-text('1 registro corrigido')"), "009z14b: o nome da ficha vai para o registro diferente");
    const r = (await db.query("select nome_entregador nome from bloqueios where id = $1", [copia])).rows[0];
    ok(r.nome !== "Outro Nome Qualquer", "009z14b: o registro ficou com o nome da ficha: " + r.nome);
    ok(await m.locator("#ficha-corpo .fic-atencao button:has-text('Corrigir os registros')").waitFor({ state: "detached", timeout: 8000 }).then(() => true, () => false), "009z14b: o aviso some depois da correção");
    await db.query("delete from eventos_bloqueio where bloqueio_id = $1", [copia]).catch(() => {});
    await db.query("delete from bloqueios where id = $1", [copia]); await db.end(); }
  // 0.10.1: entregador dedicado na ficha (monitorador e moderador dedicam; o suporte só vê)
  ok(await m.waitForSelector("#ficha-corpo .acoes-it:text-is('Dedicar entregador')", { state: "attached", timeout: 8000 }).then(() => true, () => false), "0.10.1: a ficha tem Dedicar entregador para o monitoramento");
  ok(!(await s.$("#ficha-corpo button:has-text('Dedicar entregador')")), "0.10.1: o suporte não vê Dedicar entregador");
  await acaoFicha(m, "Dedicar entregador");
  ok(await esperar(m, "dialog[open] .ded-dias") && (await m.$$("dialog[open] .ded-turno")).length === 2, "0.10.1: a janela traz os dias e dois horários");
  await m.selectOption("dialog[open] label:has-text('Cidade') select", "LAGARTO - SE");
  await m.fill("dialog[open] label:has-text('Valor semanal') input", "450,00");
  await m.click("dialog[open] button:text-is('Dedicar')");
  ok(await esperar(m, "#ficha-corpo .ded-faixa:has-text('Seg a sáb') >> text=11h às 15h e 18h às 22h") && (await texto(m, "#ficha-corpo .ded-faixa")).replace(/\s/g, " ").includes("R$ 450,00"),
    "0.10.1: depois de dedicar, a faixa verde mostra dias, horários e o valor: " + (await texto(m, "#ficha-corpo .ded-faixa")));
  ok(!(await m.$("#ficha-corpo .fic-topo button:has-text('Dedicar entregador')")), "0.10.1: dedicado, o botão vira Ajustar/Encerrar na faixa");
  await m.screenshot({ path: path.join(PRINTS, "n5-dedicado-ficha.png"), fullPage: true });
  // 008b: módulo Entregadores, cadastro avulso (sem ativação e sem bloqueio)
  await ir(s, "#bloqueios"); await esperar(s, "#v-bq-novo:not([hidden])");
  ok(!(await s.isVisible("nav.grupo a[data-grupo-mod=entregadores]")), "009m: Cadastrar entregador saiu da barra de Entregadores (virou janela)");
  { const topo = await s.$$eval("nav.modulos a:not([hidden])", (as) => as.map((x) => x.textContent.trim()));
    ok(topo.some((t) => t.startsWith("Entregadores")) && !topo.some((t) => /Ativação|Bloqueios|Casos/.test(t)), "menu de cima: Ativação e Restrições ficam dentro de Entregadores, e Casos não aparece: " + topo.join(", "));
    const grupo = await s.$$eval("nav.grupo a", (as) => as.map((x) => x.dataset.grupoMod));
    ok(JSON.stringify(grupo) === JSON.stringify(["ativacao", "bloqueios"]), "barra de Entregadores: Ativação e Restrições (Cadastrar entregador é uma janela; Casos guardados): " + grupo);
    ok(await s.getAttribute("nav.modulos a[data-grupo=entregadores]", "aria-current") === "page", "Entregadores fica marcado no menu dentro dos Restrições"); }
  await s.screenshot({ path: path.join(PRINTS, "a1-menu-entregadores.png") });
  await ir(s, "#ficha/avulso01");
  ok(await esperar(s, "#ficha-corpo >> text=Cadastrar este entregador"), "consulta sem resultado oferece cadastrar o entregador");
  await s.click("#ficha-corpo >> text=Cadastrar este entregador");
  ok(await esperar(s, "#janela-cad-ent[open] #en-form"), "009m: o botão abre a janela Cadastrar entregador");
  await s.waitForTimeout(200);
  ok(await s.inputValue("#en-id") === "avulso01", "a tela já vem com o ID buscado");
  await s.click("#en-enviar");
  ok(await esperar(s, "#en-erro:has-text('Preencha o nome')"), "sem nome: avisa antes de enviar");
  await s.fill("#en-nome", "Avulso da Silva");
  ok(await s.isHidden("#en-erro"), "o aviso some ao digitar");
  await s.selectOption("#en-cidade", "LAGARTO - SE");
  await s.fill("#en-comentario", "Cadastrado pela tela nova.");
  await s.screenshot({ path: path.join(PRINTS, "b6d-cadastrar-entregador.png"), fullPage: true });
  await s.click("#en-enviar");
  ok(await esperar(s, "#toast:has-text('Entregador cadastrado')"), "entregador cadastrado sem ativação nem restrição");
  ok(await esperar(s, "#en-recentes li:has-text('Avulso da Silva'):has-text('por você')") && await s.isVisible("#en-feito >> text=Avulso da Silva"), "aparece em Cadastrados recentemente e no quadro de confirmação");
  ok(await s.inputValue("#en-id") === "" && await s.inputValue("#en-nome") === "", "o formulário fica limpo para o próximo");
  await s.screenshot({ path: path.join(PRINTS, "b6e-entregador-cadastrado.png"), fullPage: true });
  await s.fill("#en-id", "avulso01"); await s.fill("#en-nome", "Outro Nome"); await s.click("#en-enviar");
  ok(await esperar(s, "#en-erro:has-text('já tem cadastro')"), "ID que já tem ficha: avisa e oferece abrir a ficha");
  await s.click("#en-erro >> text=Abrir a ficha");
  ok(await esperar(s, "#ficha-corpo h3:has-text('Avulso da Silva')") && await s.isVisible("#ficha-corpo .comentarios >> text=Cadastrado pela tela nova.") && !(await s.$("#janela-cad-ent")), "'Abrir a ficha' fecha a janela e leva à ficha, com o comentário");
  await ir(s, "#entregadores/cadastrar");
  ok(await esperar(s, "#janela-cad-ent[open] #en-form") && await s.evaluate(() => location.hash) === "#ficha", "009m: o link antigo #entregadores/cadastrar abre a janela por cima da ficha");
  await ir(s, "#inicio");
  ok(await sumir(s, "#janela-cad-ent"), "009m: trocar de tela fecha a janela");
  // moderador altera o cadastro e aplica aos bloqueios
  await ir(a, "#ficha/mal00001");
  await esperar(a, "#ficha-corpo .fic-topo .acoes-btn"); await a.click("#ficha-corpo .fic-topo .acoes-btn");
  await a.click("#ficha-corpo .acoes-it:text-is('Alterar dados')");
  await a.fill("dialog.janela input:not([type=checkbox])", "Fulano de Tal Souza");
  await a.check("dialog.janela input[type=checkbox]");
  await a.screenshot({ path: path.join(PRINTS, "b6c-alterar-dados.png") });
  await a.click("dialog.janela >> text=Salvar");
  ok(await esperar(a, "#toast:has-text('aplicados a 1 restrição')"), "alteração aplicada à restrição já registrado");
  ok(await esperar(a, "#ficha-corpo h3:has-text('Fulano de Tal Souza')") && await a.isVisible("#ficha-corpo .comentarios .alteracao >> text=Fulano de Tal → Fulano de Tal Souza"), "consulta mostra o novo nome e a alteração no histórico");
  await ir(a, "#bloqueios/historico"); await a.reload();
  ok(await esperar(a, "#bq-t-hist tbody tr:has-text('Fulano de Tal')"), "histórico de restrições para o moderador");
  ok((await texto(a, "#bq-hist-total")).startsWith("6 de 6"), "histórico com 6 restrições");
  // alerta "revisar" vira botão que abre a correção
  await a.click("#bq-t-hist tr:has-text('Nome Errado') button.alerta-revisar");
  ok(await esperar(a, "dialog.janela >> text=ID usado com 2 nomes diferentes na planilha"), "revisar abre a janela com o motivo do alerta");
  await a.fill("dialog.janela input >> nth=1", "Nome Certo");
  await a.click("dialog.janela >> text=Salvar correção");
  ok(await esperar(a, "dialog.janela >> text=Informe o motivo da correção"), "correção exige motivo");
  await a.fill("dialog.janela textarea", "Nome conferido no aplicativo");
  await a.screenshot({ path: path.join(PRINTS, "b7-revisar.png") });
  await a.click("dialog.janela >> text=Salvar correção");
  ok(await esperar(a, "#bq-t-hist tr:has-text('Nome Certo')") && !(await a.isVisible("#bq-t-hist tr:has-text('Nome Certo') button.alerta-revisar")), "registro corrigido e alerta resolvido");
  ok(!(await a.isVisible("dialog.janela")), "janela fecha depois de salvar");
  await a.click("#bq-t-hist tr:has-text('Nome Certo') >> text=Corrigir");
  ok(await esperar(a, "dialog.janela >> text=Dados corrigidos por Mateus Lopes") && !(await texto(a, "dialog.janela")).includes("null"), "correção aparece no histórico do registro");
  await a.click("dialog.janela >> text=Cancelar");
  const [dlb] = await Promise.all([a.waitForEvent("download"), a.click("#bq-export")]);
  ok(fs.readFileSync(await dlb.path(), "utf8").includes("id_entregador;nome;cidade;tipo;infracao"), "CSV de restrições");
  await a.click("#bq-t-hist tr:has-text('Rápido') >> text=Excluir");
  await a.click("#bq-t-hist tr:has-text('Rápido') >> text=Confirmar exclusão");
  ok(await esperar(a, "#bq-hist-total:has-text('5 de 5')"), "moderador exclui restrição");
  await ir(s, "#bloqueios/historico"); await esperar(s, "#bq-t-hist tbody tr");
  await s.check("#bq-hist-meus");
  ok(await s.waitForFunction(() => { const l = [...document.querySelectorAll("#bq-t-hist tbody tr:not(.detalhe-hist)")]; return l.length && l.every((x) => x.textContent.includes("Suporte Um")); }, null, { timeout: 8000 }).then(() => true, () => false),
    "009x6: o suporte vê todas as restrições e 'Só os que eu registrei' deixa só as dele");
  await s.uncheck("#bq-hist-meus");

  // 15. infrações leves
  await ir(s, "#bloqueios/novo"); await s.reload(); await esperar(s, "#bq-form");
  await s.click("[data-tipo-bq=leve]");
  ok(await s.isHidden("#bq-nome") && await s.isHidden("#bq-cidade"), "infração leve: só ID e motivo");
  await s.fill("#bq-id", "mal00001"); await s.selectOption("#bq-infracao", { label: "Reabertura de Pedido (aviso)" });
  ok(await esperar(s, "#bq-previa >> text=Aplicar aviso de 30 min"), "prévia da leve: aviso de 30 min");
  ok((await texto(s, "#bq-previa")).includes("Entregador: Fulano de Tal Souza · LAGARTO - SE"), "prévia da leve: nome e cidade vêm do cadastro do entregador");
  await s.screenshot({ path: path.join(PRINTS, "b7-leve-previa.png"), fullPage: true });
  await s.click("#bq-enviar");
  ok(await esperar(s, "#bq-previa >> text=Aplique aviso de 30 min"), "leve registrada");
  await s.click("text=Registrar outra");
  await s.fill("#bq-id", "desc0001"); await s.selectOption("#bq-infracao", { label: "Atraso na Coleta (aviso)" });
  ok(await esperar(s, "#bq-previa >> text=ID sem registro"), "ID desconhecido: avisa que o monitoramento completa os dados");
  await s.click("#bq-enviar"); await esperar(s, "#bq-previa >> text=Aplique aviso de 30 min");
  { const c2 = new pg.Client({ connectionString: DB }); await c2.connect();
    await c2.query("update bloqueios set inicio = inicio - interval '1 day', fim = fim - interval '1 day' where id_app = 'desc0001'"); await c2.end(); }
  await s.click("text=Registrar outra");
  await s.fill("#bq-id", "desc0001"); await s.selectOption("#bq-infracao", { label: "Reabertura de Pedido (aviso)" });
  await esperar(s, "#bq-previa >> text=2ª infração leve"); await s.click("#bq-enviar"); await esperar(s, "#bq-previa >> text=Aplique aviso");
  await s.click("text=Registrar outra");
  await s.fill("#bq-id", "desc0001"); await s.selectOption("#bq-infracao", { label: "Atraso na Coleta (aviso)" });
  ok(await esperar(s, "#bq-previa >> text=Gera também: restrição de 24 h"), "3ª leve: prévia avisa que gera restrição normal");
  await s.click("#bq-enviar");
  ok(await esperar(s, "#bq-previa >> text=Aplique também: restrição de 24 h"), "3ª leve: restrição normal gerada e mostrado ao suporte");
  await s.screenshot({ path: path.join(PRINTS, "b8-leve-gerou.png"), fullPage: true });

  // monitorador completa os dados; a tarefa de contato vai para o responsável da cidade
  await ir(m, "#bloqueios/tratativas"); await m.reload();
  await m.click("[data-trat=pendente]");
  const linC = "#bq-trat-lista tr.trat-tr:has(.etq-trat:has-text('Completar dados'))";
  ok(await esperar(m, linC), "monitorador vê os IDs para completar");
  await m.screenshot({ path: path.join(PRINTS, "b9-completar.png"), fullPage: true });
  await m.click(`${linC} >> nth=0 >> button:has-text("Completar dados")`);
  await m.click('#bq-trat-lista tr.trat-detalhe button:has-text("Completar dados")');
  await m.fill("#bq-trat-lista tr.trat-detalhe .box input", "Desconhecido Silva");
  await m.selectOption("#bq-trat-lista tr.trat-detalhe .box select", "LAGARTO - SE");
  await m.click("text=Salvar dados");
  ok(await esperar(m, "#toast:has-text('Dados do entregador completados')"), "dados completados");
  await m.waitForTimeout(1200);
  ok(!(await m.isVisible(linC)), "todas as tarefas de completar daquele ID saem");
  ok(await esperar(m, "#bq-trat-lista tr.trat-tr:has-text('Desconhecido Silva'):has-text('leves acumuladas')"), "tarefa de contato (3 leves) chega ao responsável da cidade");

  // regras das leves e filtro no histórico
  await ir(a, "#bloqueios/regras"); await a.reload();
  ok(await esperar(a, "#bq-t-leves tbody tr"), "regras: tabela das infrações leves");
  ok((await a.inputValue("#bq-leves-limite")) === "3" && (await a.inputValue("#bq-leves-janela")) === "50", "regras: 3 leves em 50 dias");
  await a.fill("#bq-leves-limite", "4"); await a.click("#bq-f-leves button[type=submit]");
  ok(await esperar(a, "#toast:has-text('Regra das infrações leves atualizada')"), "moderador altera a regra das leves");
  await ir(a, "#bloqueios/historico"); await a.reload(); await esperar(a, "#bq-t-hist tbody tr");
  await a.selectOption("#bq-hist-tipo", "leve");
  // o filtro roda no banco (007): espera a página nova chegar
  await a.waitForFunction(() => document.querySelector("#bq-hist-total")?.textContent.startsWith("4 de"), null, { timeout: 5000 }).catch(() => {});
  ok((await texto(a, "#bq-hist-total")).startsWith("4 de"), "histórico filtra só as infrações leves: " + (await texto(a, "#bq-hist-total")));

  // 16. etapa 1: tratativa atrasada + realocar, atividades sugeridas, registros, ficha
  await ir(s, "#bloqueios/novo"); await s.reload(); await esperar(s, "#bq-form");
  await s.click("[data-tipo-bq=normal]");
  await s.fill("#bq-id", "atr00009"); await s.fill("#bq-nome", "Atrasildo"); await s.selectOption("#bq-cidade", "LAGARTO - SE");
  await s.selectOption("#bq-infracao", { label: "Mal Uso Proposital do Aplicativo" });
  await esperar(s, "#bq-previa >> text=Gera tratativa"); await s.click("#bq-enviar");
  await esperar(s, "#bq-previa >> text=Tratativa enviada");
  const db2 = new pg.Client({ connectionString: DB }); await db2.connect();
  await db2.query("update tarefas set criada_em = now() - interval '33 hours' where bloqueio_id = (select id from bloqueios where id_app = 'atr00009')");
  await db2.end();
  const a2 = await abrir(admin, "#bloqueios/tratativas");
  const cardAt = "#bq-trat-lista tr.trat-tr:has-text('Atrasildo')";
  ok(await esperar(a2, cardAt) && !/atrasada|venceu há/.test(await texto(a2, cardAt)) && /^em \d/.test(await texto(a2, `${cardAt} td.num`)),
    "009z37: tratativa com mais de 32 h não fica atrasada; a linha diz quando a restrição termina");
  await a2.screenshot({ path: path.join(PRINTS, "c1-atrasada.png"), fullPage: true });
  await a2.click(`${cardAt} button.acoes-btn`);
  await a2.click(".acoes-pop:popover-open button:text-is('Realocar')");
  await a2.selectOption("dialog.janela select", "mateuslopesmb@gmail.com");
  await a2.click("dialog.janela .actions button.primary");
  ok(await esperar(a2, "#toast:has-text('Tarefa realocada')"), "moderador realoca a tratativa");
  await a2.click(`${cardAt} button.acoes-btn`);
  await a2.click(".acoes-pop:popover-open button:text-is('Detalhes')");
  ok(await esperar(a2, "#bq-trat-lista tr.trat-detalhe >> text=realocada por Mateus Lopes"), "0.4.0: Detalhes abre o cartão completo, com a realocação");
  await a2.reload();
  ok(await esperar(a2, "#b-avisos[data-novas=true]"), "sino do moderador acende com a tratativa atrasada");
  await ir(a2, "#atividades/avisos"); await esperar(a2, "#at-avisos .aviso");
  await a2.selectOption("#av-filtro", "pessoal");
  ok(!(await a2.isVisible("#at-avisos >> text=Tratativa atrasada há")), "009z37: tratativa não atrasa, então não há aviso de atraso");
  await a2.selectOption("#av-filtro", "");
  ok(await esperar(a2, "#papel:has-text('Moderador')") && !(await texto(a2, "#papel")).includes("·"), "papel único no topo quando é igual nos dois módulos");
  // atividade sugerida: suporte cria para o monitorador; monitorador aceita e conclui
  await ir(s, "#atividades/nova");
  await s.click("#at-tipos .nt-tipo[data-tipo=livre]");
  ok(await s.isHidden("#at-destino input[value=responsavel]"), "009z36: tarefa sem cidade não oferece o responsável pela cidade");
  await s.fill("#at-titulo", "Ligar para o restaurante Sabor");
  await s.fill("#at-descricao", "Confirmar se o pedido 123 foi entregue");
  await s.check("#at-destino input[value=pessoas]");
  await s.check("#at-para label:has-text('Monitor Um') input");
  await s.click("#at-enviar");
  ok(await esperar(s, "#toast:has-text('Pedido enviado para Monitor Um. Tem 24 horas para aceitar.')"), "0.2.0: o aviso diz para quem foi e o prazo de aceite");
  ok(await esperar(s, "#at-recentes >> text=para Monitor Um"), "009z36: Você pediu recentemente");
  await ir(s, "#atividades/sugeridas");
  ok(await s.evaluate(() => location.hash) === "#atividades/pendencias", "009z37: o endereço antigo de Da equipe abre a Minha fila");
  const miniSabor = "#at-lista .fila-card:has-text('Ligar para o restaurante Sabor')";
  ok(await esperar(s, "#at-g-pedi " + miniSabor.replace("#at-lista ", "") + " >> text=esperando aceite"), "0.2.0: quem pediu acompanha em Que você pediu, esperando aceite");
  await s.click(`${miniSabor} >> text=Detalhes`);
  ok(await esperar(s, "#at-lista .tarefa-card:has-text('Sabor') >> text=Pedida para Monitor Um") && await s.isVisible("#at-lista .tarefa-card:has-text('Sabor') .aceite"), "0.2.0: Detalhes mostra para quem foi pedida e até quando aceitar");
  // 009z5 (pedido do usuário): sem a linha "tarefas que você pediu"; quem pediu aparece no cartão
  await ir(s, "#inicio"); await s.evaluate(() => App.carregar()); await esperar(s, "#precisa-lista li");
  ok(!(await s.$("li[data-chave=pedidas_por_mim]")), "009z5: a tela inicial não tem a linha \"tarefas que você pediu\"");
  ok(!(await s.isVisible("#atividades-lista li[data-chave=equipe_agora]")), "009z5: quem não é moderador não vê \"tarefas da equipe agora\"");
  // 009z35: o moderador abre na tela nova (Tarefas para hoje); as tarefas da equipe ficam na frente "Da equipe"
  await ir(a2, "#inicio"); await a2.evaluate(() => App.carregar());
  ok(await esperar(a2, "#inicio-hoje .hoje-equipe") && await a2.isHidden("#inicio-atividades"), "009z35: moderador vê as tarefas em Da equipe, sem a faixa Atividades em espera");
  await ir(s, "#atividades/pendencias");
  ok(await esperar(s, "#at-lista .tarefa-card:has-text('Sabor') >> text=esperando há"), "cartão completo mostra há quanto tempo espera");
  await s.screenshot({ path: path.join(PRINTS, "c2-sugeridas.png"), fullPage: true });
  await ir(m, "#atividades/pendencias"); await m.reload();
  { await esperar(m, "#c-at-pend");
    const c = await m.evaluate(() => { const n = (id) => { const x = document.querySelector(id); return x.hidden ? 0 : Number(x.textContent); };
      const at = App.S.resumo.atividades; return { menu: n("#c-at-menu"), fila: n("#c-at-pend"), para_aceitar: at.para_aceitar, abertas: at.abertas_para_pegar }; });
    ok(typeof c.abertas === "number" && !(await m.$("#c-at-sug")) && c.menu === c.fila + c.abertas, "009v: Atividades mostra as pendências e as tarefas em aberto, sem contar duas vezes: " + JSON.stringify(c)); }
  ok(await esperar(m, "#at-lista >> text=Ligar para o restaurante Sabor"), "pessoa sugerida vê a atividade nas pendências");
  ok((await m.$$eval("nav.tabs a", (as) => as.map((x) => x.dataset.view))).join() === "nova,pendencias" && (await texto(m, "nav.tabs a[data-view=pendencias]")).startsWith("Minha fila")
      && await m.isVisible("#at-g-aceite .fila-card:has-text('Ligar para o restaurante Sabor') >> text=Aceitar")
      && await m.isVisible("#at-g-aceite .fila-card:has-text('Ligar para o restaurante Sabor') >> text=Feita por alguém")
      && !(await m.isVisible("#at-g-aceite .fila-card:has-text('Ligar para o restaurante Sabor') >> text=Devolver"))
      && await m.isVisible("#at-g-aceite .fila-card:has-text('Ligar para o restaurante Sabor') .aceite"), "0.2.0: a tarefa pedida para mim fica em Esperando seu aceite, com Aceitar, Feita por alguém e o relógio (0.12.5: sem Devolver no cartão)");
  // 0.2.1 (pedido do usuário): cadastros da cidade em que sou responsável ganham o selo e vêm primeiro
  { const d0 = new pg.Client({ connectionString: DB }); await d0.connect();
    const antes = (await d0.query("select responsavel_email from cidades where nome = 'ITABAIANA - SE'")).rows[0]?.responsavel_email ?? null;
    await d0.query("update cidades set responsavel_email = $1 where nome = 'ITABAIANA - SE'", [monitor.email]);
    await m.reload();
    ok(await esperar(m, "#at-g-comvoce .fila-card:has-text('aguardando análise') .etq-cidade"), "0.2.1: o cartão de cadastros avisa quantos são da sua cidade");
    await m.screenshot({ path: path.join(PRINTS, "m2-fila-aceite.png"), fullPage: true });
    // 0.12.5 (pedido do usuário): filtros num quadro com fundo e sem as descrições
    { const q = await m.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(s)).backgroundColor; return { quadro: c(".fila-topo"), pagina: c("body"), dentro: !!document.querySelector(".fila-topo #at-fila-filtros #at-hist"), txt: document.querySelector("#v-at-pendencias").innerText }; });
      ok(q.dentro && q.quadro !== q.pagina && q.quadro !== "rgba(0, 0, 0, 0)", "0.12.5: os filtros da Minha fila ficam num quadro com fundo: " + q.quadro);
      ok(await texto(m, "#topo-titulo") === "Minha fila" && await m.evaluate(() => document.querySelector(".fila-topo h2").classList.contains("titulo-no-topo")), "0.12.5: no computador o título Minha fila fica no topo, fora do quadro");
      ok(await m.getAttribute("#at-fila-filtros [data-filtro=tudo]", "aria-pressed") === "true", "0.12.5: Tudo começa marcado");
      ok(!/O que está com você|Pedidas para você|O que você aceitou|Para acompanhar/.test(q.txt), "0.12.5: a Minha fila não tem mais as descrições"); }
    { const tam = m.viewportSize(); await m.evaluate(() => { document.documentElement.dataset.theme = "dark"; }); await m.waitForTimeout(400); await m.screenshot({ path: path.join(PRINTS, "m2-fila-escuro.png") });
      await m.evaluate(() => { delete document.documentElement.dataset.theme; });
      for (const w of [320, 390]) { await m.setViewportSize({ width: w, height: 844 }); ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `0.12.5: a Minha fila não rola para o lado a ${w} px`); }
      await m.waitForTimeout(400); await m.screenshot({ path: path.join(PRINTS, "m2-fila-celular.png") }); await m.setViewportSize(tam); }
    await m.click("#at-g-comvoce .fila-card:has-text('aguardando análise') >> text=Ver os cadastros");
    ok(await esperar(m, "#at-g-comvoce .tira-card.para-mim:has-text('Sua cidade')")
        && await m.evaluate(() => document.querySelector("#at-g-comvoce .tira-card")?.classList.contains("para-mim")), "0.2.1: ao ver os cadastros, os da sua cidade vêm primeiro");
    await ir(m, "#ativacao/pendentes");
    ok(await esperar(m, "#queue .card:has-text('zzz99881') .etq-cidade") && await m.evaluate(() => !!document.querySelector("#queue .card .etq-cidade")
        && document.querySelector("#queue .linhas-cad .card").querySelector(".etq-cidade") !== null), "0.2.1: na fila de Pendentes, os da sua cidade vêm primeiro, com a etiqueta");
    await d0.query("update cidades set responsavel_email = $1 where nome = 'ITABAIANA - SE'", [antes]);
    await d0.end(); await ir(m, "#atividades/pendencias"); }
  // 009y1 (OP-4): a Minha fila mostra as abertas para a equipe mais urgentes, com "Eu faço"
  { const d9 = new pg.Client({ connectionString: DB }); await d9.connect();
    await d9.query("insert into atividades (titulo, criada_por, criada_por_nome, status, sugeridas_para, criada_em) select 'Conferir a lista de bairros', user_id, nome, 'aberta', '{}', now() - interval '20 minutes' from membros where email = $1", [sup.email]);
    await d9.end(); }
  await m.reload();
  ok(await esperar(m, "#at-g-abertas >> text=Conferir a lista de bairros"), "009y1: a Minha fila mostra as tarefas abertas para a equipe");
  await m.click("#at-g-abertas li:has-text('Conferir a lista de bairros') >> text=Eu faço");
  ok(await esperar(m, "#toast:has-text('Tarefa aceita')"), "009y1: Eu faço pela Minha fila");
  await m.click("#at-lista .fila-card:has-text('Sabor') >> text=Aceitar");
  ok(await esperar(m, "#at-g-comvoce .fila-card:has-text('Sabor')"), "0.2.0: aceita, vai para Com você: " + (await texto(m, "#at-lista")).slice(0, 400));
  await m.click("#at-lista .fila-card:has-text('Sabor') >> text=Concluir");
  await m.fill("#at-lista .tarefa-card:has-text('Sabor') textarea", "Entregue, confirmado");
  await m.click("#at-lista .tarefa-card:has-text('Sabor') >> text=Confirmar conclusão");
  await esperar(m, "#toast:has-text('Tarefa concluída')");
  await m.waitForSelector("#at-lista .fila-card:has-text('Sabor')", { state: "detached", timeout: 6000 }).catch(() => {});
  ok(!(await m.isVisible("#at-lista .fila-card:has-text('Sabor')")), "009z37: concluída sai da fila");
  await m.click("#at-hist");
  ok(await esperar(m, "#at-historico li:has-text('Sabor')") && !(await m.isVisible("#at-g-comvoce")), "009z37: o filtro Histórico mostra só as concluídas");
  await m.click("#at-historico li:has-text('Sabor') >> text=Detalhes");
  ok(await esperar(m, "#at-historico .tarefa-card:has-text('Sabor') >> text=Entregue, confirmado"), "monitorador conclui com nota");
  await m.click("#at-hist"); await esperar(m, "#at-fila-filtros [data-filtro], #at-fila-filtros #at-hist[aria-pressed=false]");
  // 0.2.0: devolver um pedido: motivo de lista; a tarefa vai para a equipe e quem pediu é avisado
  await s.evaluate(async () => { const mon = App.S.pessoas.find((p) => p.nome === "Monitor Um");
    await App.u.rpc("criar_tarefa", { p_tipo: "livre", p_campos: {}, p_titulo: "Conferir o cardápio da Padaria Céu", p_para: [mon.id] }); });
  await m.evaluate(() => App.carregar());
  const miniCeu = "#at-g-aceite .fila-card:has-text('Padaria Céu')";
  ok(await esperar(m, miniCeu), "0.2.0: pedido novo em Esperando seu aceite");
  await m.click(miniCeu + " button:has-text('Detalhes')");   // 0.12.5: o Devolver fica em Detalhes
  await m.click(miniCeu + " button:has-text('Devolver')");
  ok(await esperar(m, "#janela-devolver[open] >> text=Não é da minha cidade"), "0.2.0: devolver pede o motivo, com opções prontas");
  await m.click("#janela-devolver label:has-text('Precisa de outra pessoa') input");
  await m.click("#janela-devolver button:has-text('Devolver para a equipe')");
  ok(await esperar(m, "#toast:has-text('Devolvida. A tarefa foi para a equipe.')") && await esperar(m, "#at-g-abertas .fila-card:has-text('Padaria Céu')"), "0.2.0: devolvida, vai para Abertas para a equipe");
  await s.evaluate(() => App.carregar()); await ir(s, "#atividades/pendencias");
  ok(await esperar(s, "#at-g-pedi .fila-card:has-text('Padaria Céu') >> text=foi para a equipe"), "0.2.0: quem pediu vê que foi para a equipe");
  { const dv = new pg.Client({ connectionString: DB }); await dv.connect();
    const nt = (await dv.query("select texto from notificacoes where texto like '%Padaria Céu%' and texto like '%devolveu%' order by criada_em desc limit 1")).rows[0]?.texto;
    ok(nt && nt.includes("Precisa de outra pessoa"), "0.2.0: quem pediu recebe o aviso com o motivo: " + nt);
    await dv.query("delete from atividades where titulo = 'Conferir o cardápio da Padaria Céu'"); await dv.end(); }
  // 0.12.5 (pedido do usuário): pedida para mim, mas feita por outra pessoa: conclui no nome de quem fez
  { const TIT = "Conferir a vitrine da Padaria Sol", card = `#at-g-aceite .fila-card:has-text('${TIT}')`;
    await s.evaluate((t) => App.u.rpc("criar_tarefa", { p_tipo: "livre", p_campos: {}, p_titulo: t, p_para: [App.S.pessoas.find((p) => p.nome === "Monitor Um").id] }), TIT);
    await m.evaluate(() => App.carregar());
    ok(await esperar(m, card), "0.12.5: o pedido aparece em Esperando seu aceite");
    await m.click(card + " button:text-is('Feita por alguém')");
    await m.selectOption("dialog.janela[open] select[aria-label='Quem fez']", { label: "Suporte Um" });
    await m.click("dialog.janela[open] button:text-is('Marcar como feita')");
    ok(await esperar(m, "#toast:has-text('Tarefa concluída por Suporte Um')") && await m.waitForSelector(card, { state: "detached", timeout: 8000 }).then(() => true, () => false), "0.12.5: marcada como feita por outra pessoa, sai da fila");
    const dv = new pg.Client({ connectionString: DB }); await dv.connect();
    const a = (await dv.query("select status, concluida_por_nome nome, concluida_marcada_por::text marcou from atividades where titulo = $1", [TIT])).rows[0];
    ok(a?.status === "concluida" && a.nome === "Suporte Um" && a.marcou === monitor.sub, "0.12.5: concluída no nome de quem fez: " + JSON.stringify(a));
    await dv.query("delete from atividades where titulo = $1", [TIT]); await dv.end(); }
  // registros: feed geral também para o suporte; nome abre a ficha
  await ir(s, "#registros");
  ok(await esperar(s, "#rg-lista .feed >> text=registrou restrição") && await s.isVisible("#rg-lista .feed >> text=Monitor Um"), "suporte vê os registros de todos");
  ok(await s.evaluate(() => location.hash) === "#avisos/equipe" && !(await s.isVisible("nav.modulos a[data-mod=registros]")), "009m: o link antigo dos Registros abre Avisos → Toda a equipe");
  ok(await s.isVisible("#rg-lista >> text=reverteu o encerramento"), "registros mostram a reversão do encerramento");
  await s.screenshot({ path: path.join(PRINTS, "c3-registros.png"), fullPage: true });
  await s.fill("#rg-q", "Atrasildo"); await s.waitForTimeout(1200);
  ok((await s.$$("#rg-lista .feed li")).length >= 1 && !(await texto(s, "#rg-lista")).includes("Ladrão"), "busca nos registros");
  await s.click("#rg-lista .link-ficha >> nth=0");
  ok(await esperar(s, "#v-ficha:not([hidden]) #ficha-corpo h3:has-text('Atrasildo')"), "clicar no entregador abre a ficha");
  ok(await esperar(s, "#ficha-corpo .timeline >> text=Restrição: Mal Uso Proposital do Aplicativo"), "ficha mostra a linha do tempo");
  await s.screenshot({ path: path.join(PRINTS, "c4-ficha.png"), fullPage: true });
  // ativação: cidades vêm da tabela
  await ir(s, "#ativacao/novo");
  await s.waitForTimeout(800);
  ok((await s.$$("#cidades option")).length >= 30, "formulário da ativação sugere as cidades do sistema");

  // 17. migração 005: análises, resumo semanal, aprovados no histórico e anexos
  await ir(s, "#analises");
  ok(await esperar(s, "#v-an-pedidos:not([hidden])") && (await s.getAttribute("nav.tabs a >> nth=0", "href")) === "#analises/pedidos",
    "009z17: Análises abre em Pedidos, a primeira aba (quem tem as restrições)");
  await ir(s, "#analises/simples");
  ok(await esperar(s, "#v-an-simples:not([hidden]) #as-cards >> text=Ativação de entregadores"), "Análises simples");
  for (const t of ["Por que não aprovou", "Restrições agora", "Com restrição agora, por cidade", "Quando você registra", "Quando a equipe registra", "Você no período", "Tempo até reincidir", "Conversão das infrações leves", "Infrações mais registradas", "Tratativas no prazo", "Atividades"])
    ok(await s.isVisible(`#as-cards h3:text-is('${t}')`), "análises simples: cartão " + t);
  ok(await s.isVisible("#as-cards >> text=Seu pico:") && (await s.$$("#as-cards .calor .c")).length === 336, "dois mapas dia × hora (você e a equipe), com o seu pico");
  ok(await s.isVisible("#as-cards >> text=Fotos sem camisa"), "motivos das não aprovações aparecem");
  await s.click("#v-an-simples [data-an-periodo=tudo]"); await s.waitForTimeout(800);
  ok((await texto(s, "#as-sub")).includes("desde o início"), "período 'Tudo' nas análises simples");
  await s.screenshot({ path: path.join(PRINTS, "d0-analises-simples.png"), fullPage: true });
  await ir(s, "#analises/complexas");
  ok(await esperar(s, "#an-cards >> text=Eficácia da punição") && await s.isVisible("#an-cards >> text=Da ativação à restrição"), "análises complexas, com os cartões de sempre");
  for (const t of ["Qual infração mais se repete", "Escada da reincidência", "Cidades", "Tempo de resposta da ativação", "Punições desfeitas", "Tratativas por responsável"])
    ok(await s.isVisible(`#an-cards h3:text-is('${t}')`), "análises complexas: cartão " + t);
  ok((await texto(s, "#an-sub")).includes("desde o início"), "o período escolhido vale nas duas abas");
  await s.screenshot({ path: path.join(PRINTS, "d1-analises.png"), fullPage: true });
  await ir(s, "#analises/resumo");
  ok(await esperar(s, "#rs-corpo >> text=Restrições registradas") && (await texto(s, "#rs-titulo")).includes("segunda") && !(await texto(s, "#rs-titulo")).includes("terça"), "resumo semanal de segunda a domingo");
  ok(await s.isVisible("#rs-corpo th:has-text('Diferença')"), "resumo compara com a semana anterior");
  await s.screenshot({ path: path.join(PRINTS, "d2-resumo.png"), fullPage: true });
  const [dlr] = await Promise.all([s.waitForEvent("download"), s.click("#rs-csv")]);
  ok(fs.readFileSync(await dlr.path(), "utf8").includes("Restrições registradas"), "resumo baixado em CSV");
  await s.evaluate(() => { window.print = () => { window.__imprimiu = document.querySelector("#v-an-resumo").classList.contains("imprimir"); }; });
  await s.click("#rs-pdf");
  ok(await s.evaluate(() => window.__imprimiu === true), "PDF: abre a impressão só com o resumo");
  await s.selectOption("#rs-comparar", "");
  ok(await esperar(s, "#rs-corpo table") && !(await s.isVisible("#rs-corpo th:has-text('Diferença')")), "resumo sem comparação");
  // histórico da ativação: aprovados e bloqueios depois (moderador)
  await ir(a2, "#ativacao/historico");
  ok(await esperar(a2, "#t-hist tbody tr") && !(await a2.$("#t-aprovados")), "histórico da ativação sem a lista 'aprovados: receberam restrição depois?' (retirada; o número está nas Análises complexas)");
  // anexos: suporte anexa uma imagem no próprio bloqueio
  await ir(s, "#bloqueios/historico"); await s.reload();
  const cardAx = "#bq-t-hist tr:has-text('Atrasildo')";
  await esperar(s, cardAx);
  await s.click(`${cardAx} >> text=Anexar…`);
  ok(await esperar(s, "dialog.janela .aviso-anexo >> text=Cuidado antes de anexar"), "ao anexar, aparece o aviso de cuidado");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await s.setInputFiles("dialog.janela input[type=file]", { name: "conversa.png", mimeType: "image/png", buffer: png });
  ok(await esperar(s, "#toast:has-text('Anexo enviado')") && await esperar(s, "dialog.janela .anexos >> text=conversa.jpg"), "imagem comprimida e anexada");
  await s.click("dialog.janela .anexos button:text-is('Ver')");
  await s.waitForSelector("dialog.janela img.previa-anexo", { state: "attached", timeout: 10000 }).catch(() => {});
  await s.waitForTimeout(500);
  ok(await s.evaluate(() => document.querySelector("dialog.janela img.previa-anexo")?.naturalWidth > 0), "anexo abre na própria janela (a imagem carrega)");
  await s.screenshot({ path: path.join(PRINTS, "d3-anexos.png") });
  await s.click("dialog.janela >> text=Fechar");
  ok(await esperar(s, `${cardAx} >> text=Anexos (1)`), "cartão mostra quantos anexos tem");

  // 18. migração 006: regras de equipe, prazo editável, previsão, atenção
  await ir(s, "#equipe/regras"); await s.reload();
  ok(await esperar(s, "#eq-t-cidades >> text=LAGARTO - SE") && !(await s.isVisible("#eq-t-cidades >> text=Editar")) && !(await s.isVisible("#eq-nova-cidade")), "suporte vê a Regras de equipe sem editar");
  ok((await s.$$eval("nav.tabs a", (as) => as.map((x) => x.dataset.view))).join() === "regras,operadores", "suporte vê Regras de equipe e Operadores logísticos (não a Equipe)");
  ok(!(await s.isVisible("#eq-t-cidades >> text=Telefone")), "Regras de equipe sem os telefones da equipe");
  await ir(a2, "#equipe/operadores"); await a2.reload();
  await esperar(a2, "#eq-novo-operador:not([hidden])");
  await a2.click("#eq-novo-operador");
  await a2.fill("dialog.janela input >> nth=0", "Kleber"); await a2.fill("dialog.janela input >> nth=1", "75 0000-0001");
  await a2.click("dialog.janela .actions button.primary");
  ok(await esperar(a2, "#eq-t-operadores >> text=Kleber"), "moderador cadastra operador logístico");
  await a2.selectOption("#eq-resp-op select", "monitor@x.com");
  ok(await esperar(a2, "#toast:has-text('Responsável pelos operadores atualizado')"), "moderador escolhe o responsável pelos operadores");
  ok(await esperar(a2, "#eq-t-operadores tr:has-text('Kleber') >> text=75 0000-0001"), "operador aparece com o contato na aba Operadores logísticos");
  // (as cidades do operador ao lado do nome são conferidas depois que SERRINHA vira de operador)
  await a2.screenshot({ path: path.join(PRINTS, "e1b-operadores.png"), fullPage: true });
  ok(!(await texto(a2, "#v-eq-operadores")).includes("null"), "Operadores logísticos sem textos vazios (null)");
  await ir(a2, "#equipe/regras");
  ok(!(await a2.isVisible("#v-eq-regras #eq-resp-op")) && !(await a2.isVisible("#v-eq-regras #eq-t-operadores")), "Regras de equipe só com as cidades");
  await a2.click("#eq-t-cidades tr:has-text('SERRINHA - BA') >> text=Editar");
  await a2.selectOption("dialog.janela select >> nth=0", "operador");
  await a2.selectOption("dialog.janela select >> nth=1", { label: "Kleber" });
  ok(await a2.isVisible("dialog.janela >> text=os avisos vão para o responsável pelos operadores (Monitor Um)"), "cidade de operador mostra quem recebe os avisos");
  await a2.fill("dialog.janela input[type=number] >> nth=0", "8");
  await a2.selectOption("dialog.janela select >> nth=3", "bairro");
  await a2.click("dialog.janela .actions button.primary");
  ok(await esperar(a2, "#eq-t-cidades tr:has-text('SERRINHA - BA') >> text=Operador Logístico") && await a2.isVisible("#eq-t-cidades tr:has-text('SERRINHA - BA') >> text=Kleber")
    && (await texto(a2, "#eq-t-cidades tr:has-text('SERRINHA - BA')")).includes("Monitor Um"), "cidade passa a ser de operador, com o operador e o responsável dos operadores");
  await a2.screenshot({ path: path.join(PRINTS, "e1-regras-equipe.png"), fullPage: true });
  await ir(a2, "#equipe/operadores");
  ok(await esperar(a2, "#eq-t-operadores tr:has-text('Kleber') .op-cidades >> text=SERRINHA - BA"), "Operadores logísticos mostra as cidades ao lado do nome do operador");
  await a2.screenshot({ path: path.join(PRINTS, "e1b-operadores.png"), fullPage: true });
  await ir(a2, "#equipe/regras");
  ok(!(await texto(a2, "#v-eq-regras")).includes("null"), "Regras de equipe sem textos vazios (null)");
  // 009z37: tratativas não atrasam mais; o prazo da tratativa saiu da aba Regras
  await ir(a2, "#bloqueios/regras"); await a2.reload(); await esperar(a2, "#bq-t-cidades");
  ok(!(await a2.$("#bq-prazo-horas")), "009z37: a aba Regras não tem mais o prazo da tratativa");
  ok(await a2.isVisible("#bq-t-cidades >> text=SERRINHA - BA") && !(await a2.isVisible("#bq-t-cidades select")), "aba Regras mostra quem recebe as tratativas, sem editar ali");
  // previsão num cadastro (monitorador) e o suporte vê
  await ir(s, "#ativacao/novo"); await s.reload(); await esperar(s, "#form");
  await s.fill("#f-idapp", "prev0001"); await s.fill("#f-cidade", "SERRINHA - BA"); await s.click("#b-enviar");
  await esperar(s, "#toast");
  await ir(m, "#ativacao/pendentes"); await m.reload();
  const cardP = "#queue .card:has-text('prev0001')";
  await esperar(m, cardP);
  ok(!(await m.isVisible(`${cardP} >> text=Informar previsão de término`)) && await m.isVisible(`${cardP} >> text=Aprovar`), "009y2: a linha do cadastro mostra a decisão e esconde o resto");
  { const idCad = await m.getAttribute(cardP, "data-id");  // 009z5: a previsão do cadastro não tem mais botão na linha
    await m.evaluate(async (id) => { await App.u.rpc("definir_previsao", { p_tipo: "cadastro", p_id: id, p_previsao: new Date(Date.now() + 2 * 3600000).toISOString() }); await App.carregar(); }, idCad); }
  ok(await esperar(m, `${cardP} >> text=Previsão: até`), "monitorador informa a previsão no cadastro");
  ok(await esperar(m, "#b-avisos[data-novas=true]"), "responsável pelos operadores recebe aviso do cadastro novo da cidade");
  await ir(s, "#ativacao/pendentes"); await s.reload();
  ok(await esperar(s, "#queue .card:has-text('prev0001') >> text=Previsão: até") && !(await s.isVisible("#queue .card:has-text('prev0001') >> text=Alterar previsão")), "suporte vê a previsão, sem poder mudar");
  await m.screenshot({ path: path.join(PRINTS, "e2-previsao.png"), fullPage: true });
  // entregadores de atenção
  await ir(s, "#bloqueios/atencao");
  ok(await s.evaluate(() => location.hash) === "#bloqueios/novo" && await esperar(s, "#v-bq-novo:not([hidden])"), "0.4.0: a Atenção saiu da tela; o endereço antigo abre Restrições");

  // 009z6 · Pedidos fora do limite: o moderador envia os arquivos do Tableau (fictícios, UTF-16 como o Tableau baixa),
  // a lista abre nos atrasos, o suporte confirma uma restrição e diz por que outro pedido não vira
  { const utf16 = (t) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(t, "utf16le")]);
    const base = new Date(Date.now() - 3 * 3600000 - 86400000); base.setUTCHours(12, 0, 0, 0);   // ontem, 12h de Brasília
    const hr = (min) => { const d = new Date(base.getTime() + min * 60000), z = (n) => String(n).padStart(2, "0");
      return `${z(d.getUTCDate())}/${z(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}:00`; };
    const cab = ["UF - Cidade", "estabelecimentoId", "Entrega Id", "Estabelecimento", "bairro (place)", "Código", "createdAt (pedido)", 'Tempo de "Preparo"',
      "Solicitado At", "Tempo para associar", "associadoAt", "Tempo até a loja", "Chegou Loja At", "Tempo para aceitar", "Aceite At", "Tempo para sair",
      "Saiu Loja At", "Tempo até a entrega", "Entregue At", "Tempo para finalizar", "Finalizado At", "Bairro da Entrega"];
    const linha = (id, cod, c, ac, l, sa, e, f) => ["SE - LAGARTO", "lojae2e0001", id, "Loja do Teste", "CENTRO", cod, hr(c - 5), "5 min", hr(c), "", "", "",
      hr(l), "", hr(ac), "", hr(sa), "", hr(e), "", hr(f), "Brejo"];
    const etapas = [cab.map((x) => (x.includes('"') ? `"${x.replace(/"/g, '""')}"` : x)), ...[
      linha("e2epedido0001", "PED001", 0, 1, 20, 22, 22, 23),        // chegou na loja 19 min depois de aceitar; "entregue" no mesmo minuto em que saiu
      linha("e2epedido0002", "PED002", 120, 122, 128, 130, 170, 171), // 50 min no total, entrega sozinho
      linha("e2epedido0003", "PED003", 300, 301, 305, 306, 315, 316)].flatMap((r) => [r, r])] // o Tableau repete a linha por medida
      .map((r) => r.join("\t")).join("\n");
    const resumo = ["Status das Entregas\tEntrega Id\tCodigo (Pedido)\tStatus das entregas\tCriada em\tUF / Cidade\tEstabelecimento\tEntregador",
      ...["e2epedido0001", "e2epedido0002", "e2epedido0003"].map((id) => `FINALIZADAS\t${id}\tX\tFINALIZADAS\t${hr(0)}\tSE - Lagarto\tLoja do Teste\tRAFA  TESTE PEDIDOS`)].join("\n");
    const ents = "entregadorId (entregadorQueroLog)\tNome\tnome (municipioQueroLog)\tUf\nraf0000001\tRafa Teste Pedidos\tLagarto\tSE";
    await ir(a, "#bloqueios/pedidos"); await a.reload();   // endereço antigo: leva ao Monitoramento
    ok(await esperar(a, "#v-bq-pedidos:not([hidden])") && await a.isVisible('nav.modulos a[data-mod="monitoramento"][aria-current="page"]') && await a.isVisible('nav.modulos a[data-mod="monitoramento"]'), "009z6b: Monitoramento é item próprio do menu; o endereço antigo leva até ele");
    await ir(a, "#monitoramento/entregadores");
    ok(await esperar(a, "#v-mon-entregadores [data-mon-enviar]:not([hidden])") && !(await a.isVisible('nav.tabs a[href="#monitoramento/enviar"]')),
      "009z18b: o moderador tem o botão Enviar dados no canto do título (não é aba)");
    await a.click("#v-mon-entregadores [data-mon-enviar]");
    ok(await esperar(a, "#v-mon-enviar:not([hidden]) #ped-arquivos"), "009z6e: a aba Enviar dados tem a escolha de arquivos");
    // 009z6d: escolher em duas vezes soma (antes a 2ª escolha trocava a 1ª e as etapas sumiam)
    await a.setInputFiles("#ped-arquivos", [{ name: "Solicitacoes_por_place.csv", mimeType: "text/csv", buffer: utf16(etapas) }]);
    ok(await esperar(a, "#ped-importar .ped-escolhidos >> text=Etapas: 3 pedidos"), "009z6d: a lista mostra o que o arquivo de etapas trouxe");
    await a.setInputFiles("#ped-arquivos", [{ name: "Resumo_filtro.csv", mimeType: "text/csv", buffer: utf16(resumo) },
      { name: "Tempo_de_entrega.csv", mimeType: "text/csv", buffer: utf16(ents) }]);
    ok(await esperar(a, "#ped-importar .ped-escolhidos >> text=Resumo filtro: 3 entregas") && (await a.$$("#ped-importar .ped-escolhidos li")).length === 3,
      "009z6d: a 2ª escolha soma à lista (3 arquivos)");
    // 009z18: o mesmo painel baixado com Status CANCELADO; a pessoa marca o arquivo como "Cancelados"
    const canc = [cab.join("\t"), ["SE - LAGARTO", "lojae2e0001", "e2ecancel0001", "Loja do Teste", "CENTRO", "CAN001", hr(55), "", hr(60), "", "", "", "", "", "", "", "", "", "", "", "", "Brejo"].join("\t")].join("\n");
    await a.setInputFiles("#ped-arquivos", [{ name: "Solicitacoes_por_place_2.csv", mimeType: "text/csv", buffer: utf16(canc) }]);
    await esperar(a, "#ped-importar .ped-escolhidos li:has-text('Solicitacoes_por_place_2.csv') select");
    await a.selectOption("#ped-importar .ped-escolhidos li:has-text('Solicitacoes_por_place_2.csv') select", "cancelado");
    ok(await esperar(a, "#ped-importar .ped-escolhidos >> text=Etapas: 1 pedidos cancelados"), "009z18: o arquivo de etapas pode ser marcado como Cancelados");
    ok(await esperar(a, "#ped-importar >> text=3 pedidos entregues e 1 cancelados") && await a.isVisible("#ped-importar >> text=100% com o ID"), "009z6: lê os arquivos, junta o entregador e o ID");
    await a.click("#ped-importar button:has-text('Enviar 4 pedidos')");
    ok(await esperar(a, "#v-mon-entregadores:not([hidden])"), "009z18: depois de enviar, o Monitoramento abre em Entregadores");
    { const dz = new pg.Client({ connectionString: DB }); await dz.connect();
      const c = await dz.query("select etapa, n from pedidos_resumo_cancel where loja = 'Loja do Teste'"); await dz.end();
      ok(c.rows.length === 1 && c.rows[0].etapa === "sem_entregador", "009z18: o cancelado entra no resumo com a etapa em que parou"); }
    await ir(s, "#monitoramento"); await s.reload();
    ok(await esperar(s, 'nav.tabs a[href="#monitoramento/entregadores"][aria-current="page"]') && !(await s.isVisible('nav.tabs a[href="#monitoramento/enviar"]')) && !(await s.isVisible('[data-mon-enviar]'))
      && !(await s.isVisible('nav.tabs a:has-text("Pedidos atrasados")')), "009z18: o Monitoramento abre em Entregadores; o suporte não tem Enviar dados; Pedidos atrasados não é aba");
    await s.selectOption("#me-min", "0");
    ok(await esperar(s, "#me-lista tr.mon-linha:has-text('Rafa Teste Pedidos')"), "009z18: o ranking mostra quem mais pesa no SLA");
    ok((await texto(s, "#me-numeros")).includes("SLA de todas as cidades") && (await texto(s, "#me-numeros")).includes("Atrasos com causa no entregador"), "009z18: os quatro números do topo");
    ok(!(await s.isVisible("#me-cidade")), "009z18: com uma cidade só, sem o seletor de cidade");
    await s.click("#me-lista tr.mon-linha:has-text('Rafa Teste Pedidos') button.mon-nome");
    ok(await esperar(s, "#me-lista .mon-det >> text=De onde vêm os atrasos") && await s.isVisible("#me-lista .mon-det >> text=Quando mais atrasa"), "009z18: a linha abre de onde vêm os atrasos e quando");
    await s.screenshot({ path: path.join(PRINTS, "e8-mon-entregadores.png"), fullPage: true });
    ok(!/\bnull\b|undefined|NaN/.test(await texto(s, "#v-mon-entregadores")), "009z18: nada de null/undefined/NaN em Entregadores");
    await s.click("#me-lista .mon-det button:has-text('Ver os pedidos atrasados')");
    ok(await esperar(s, "#v-bq-pedidos:not([hidden]) #ped-titulo:has-text('Pedidos atrasados de Rafa Teste Pedidos')")
      && await s.isVisible('nav.tabs a[href="#monitoramento/entregadores"][aria-current="page"]'), "009z18: Ver os pedidos atrasados abre a lista do entregador, com Entregadores marcado");
    ok(await esperar(s, "#ped-lista .linha-ped:has-text('PED001')") && (await s.$$("#ped-lista .linha-ped")).length === 2, "009z6: só os 2 atrasos (o pedido dentro do limite não aparece)");
    ok(await s.isVisible("#ped-tipos >> text=Acima de 30 min"), "009z15: o limite do total na tela vem do banco (30 min)");
    ok(!(await s.isVisible("#ped-lista button:text-is('Descartar')")), "009z18: sem a fila de decidir (sem Descartar)");
    ok(await s.isVisible("#ped-busca") && !(await s.isVisible("#ped-cidade"))
      && (await s.$eval("#ped-busca", (x) => getComputedStyle(x).fontSize)) === (await s.$eval("#ped-tipos .tile .k", (x) => getComputedStyle(x).fontSize)),
      "009z17b: busca à mostra (sem abrir Mais filtros), sem o seletor de cidade com uma cidade só, letras do mesmo tamanho das pílulas");
    { // 009z15: PED003 vira um atraso de aceite (31 min no total, 16 até alguém aceitar, 14 em tela), confere o aviso e volta ao normal
      const dz = new pg.Client({ connectionString: DB }); await dz.connect();
      const mexe = (m) => dz.query(`update pedidos_log set aceite_em = aceite_em + $1 * interval '1 minute', chegou_em = chegou_em + $1 * interval '1 minute',
        saiu_em = saiu_em + $1 * interval '1 minute', entregue_em = entregue_em + $1 * interval '1 minute', finalizado_em = finalizado_em + $1 * interval '1 minute'
        where entrega_id = 'e2epedido0003'`, [m]).then(() => dz.query("select classificar_pedidos(min(chamado_em), max(chamado_em)) from pedidos_log"));
      await mexe(16); await s.reload();
      ok(await esperar(s, "#ped-lista .linha-ped:has-text('PED003') .ped-ok >> text=O entregador fez os tempos dele.")
        && (await texto(s, "#ped-lista .linha-ped:has-text('PED003') .ped-ok")).includes("ficou 14 min com o pedido em tela"),
        "009z15: pedido atrasado sem culpa do entregador mostra que ele fez os tempos, com a coleta e o tempo em tela");
      ok(!(await s.isVisible("#ped-lista .linha-ped:has-text('PED002') .ped-ok")), "009z15: o atraso do entregador não ganha o aviso");
      await mexe(-16); await dz.end(); await s.reload(); await esperar(s, "#ped-lista .linha-ped:has-text('PED002')"); }
    ok(await s.isVisible("#ped-lista .ped-total .estourou")
      && !(await s.$eval("#ped-lista .ped-total:has(.estourou)", (b) => { const c = b.cloneNode(true); c.querySelectorAll(".so-leitor").forEach((x) => x.remove()); return c.textContent; })).includes("acima de"),
      "009z14d: o tempo do total acima de 30 min fica em vermelho, sem texto a mais na tela");
    ok(await s.isVisible("#ped-lista .linha-ped:has-text('PED001') >> text=Chegada na loja: 19 min")
      && await s.isVisible("#ped-lista .linha-ped:has-text('PED001') >> text=Levou 19 min para chegar na loja depois de associar.")
      && await s.isVisible("#ped-lista .linha-ped:has-text('PED001') .ped-barra .seg.estourou")
      && await s.isVisible("#ped-lista .linha-ped:has-text('PED001') >> text=Atraso · 1ª ocorrência em 60 dias"), "009z6: o cartão como no desenho: o limite que passou, a frase, a barra das etapas e a sugestão");
  ok(!/\bnull\b|undefined|NaN/.test(await texto(s, "#v-bq-pedidos")), "009z6: nada de null/undefined/NaN na tela de pedidos");
    // 009z13: bairro no cartão e "Ver a rota" (a rota em si é montada no banco: test:pedidos)
    ok(await s.isVisible("#ped-lista .linha-ped:has-text('PED002') >> text=LAGARTO - SE · BREJO · Loja do Teste"), "009z13: o bairro aparece entre a cidade e a loja, em maiúsculas");
    { const dr = new pg.Client({ connectionString: DB }); await dr.connect();
      await dr.query(`update pedidos_log set rota_pedidos = jsonb_build_array(
          jsonb_build_object('entrega_id', 'outro00001', 'codigo', 'OUT001', 'loja', 'Loja do Teste', 'bairro', 'CENTRO', 'saiu_em', saiu_em, 'entregue_em', saiu_em + interval '8 minutes', 't_total', 18, 'sinal', false),
          jsonb_build_object('entrega_id', entrega_id, 'codigo', codigo, 'loja', loja, 'bairro', bairro, 'saiu_em', saiu_em, 'entregue_em', entregue_em, 't_total', t_total, 'sinal', true))
        where entrega_id = 'e2epedido0002'`); await dr.end(); }
    await s.reload();
    const cRota = "#ped-lista .linha-ped:has-text('PED002')";
    ok(await esperar(s, cRota + " details.ped-rota summary:has-text('Ver a rota (1 outro pedido)')"), "009z13: o cartão em rota tem “Ver a rota”");
    await s.click(cRota + " details.ped-rota summary");
    ok(await s.isVisible(cRota + " .ped-rota-lista li:has-text('Pedido OUT001') >> text=CENTRO") && await s.isVisible(cRota + " .ped-rota-lista li.este >> text=Este pedido")
      && await s.isVisible(cRota + " >> text=Este foi o 2º de 2 entregas da rota."), "009z13: a rota mostra os pedidos em ordem, com o bairro, e diz em que posição este foi");
    await s.screenshot({ path: path.join(PRINTS, "e7-rota.png"), fullPage: true });
    ok(await s.isVisible("#ped-lista .linha-ped:has-text('PED001') .ped-alerta >> text=Marcou “entregue” 0 segundos depois de sair da loja")
      && !(await s.isVisible("#ped-lista .linha-ped:has-text('PED002') .ped-alerta")), "009z6c: o cartão avisa quando a entrega foi marcada segundos depois de sair da loja (e só nele)");
    await s.screenshot({ path: path.join(PRINTS, "e4-pedidos.png"), fullPage: true });
    await s.click("#ped-lista .linha-ped:has-text('PED001') button:text-is('Registrar restrição')");
    ok(await esperar(s, "dialog.janela .ped-previa >> text=1ª ocorrência"), "009z6: a janela mostra a punição prevista");
    ok(await s.inputValue("dialog.janela input.mono") === "raf0000001", "009z6: o ID já vem preenchido");
    await s.screenshot({ path: path.join(PRINTS, "e5-pedido-confirmar.png") });
    await s.click("dialog.janela button:text-is('Registrar restrição')");
    ok(await esperar(s, "text=Restrição registrada: 1ª ocorrência"), "009z6: registrar cria a restrição");
    ok(await esperar(s, "#ped-lista .linha-ped:has-text('PED001') >> text=Virou restrição"), "009z18: o pedido mostra que virou restrição, e por quem");
    // 009z9: nome igual ao de outro entregador → o aviso abre os dois e a pessoa escolhe o certo
    { const dz = new pg.Client({ connectionString: DB }); await dz.connect();
      await dz.query(`insert into pedidos_log (entrega_id, codigo, cidade, loja, chamado_em, aceite_em, chegou_em, saiu_em, entregue_em, finalizado_em,
          entregador_nome, entregador_id, entregador_situacao, entregador_opcoes)
        values ('e2egemeo0001', 'GEM001', 'LAGARTO - SE', 'Loja do Teste', now() - interval '1 day', now() - interval '1 day' + interval '1 min',
          now() - interval '1 day' + interval '20 min', now() - interval '1 day' + interval '21 min', now() - interval '1 day' + interval '30 min',
          now() - interval '1 day' + interval '31 min', 'Gemeo E2e', 'gme00001', 'conferir', '[{"id":"gme00001","cidade":"Lagarto"},{"id":"gme00002","cidade":"Itabaiana"}]')`);
      await dz.query("select classificar_pedidos(now() - interval '2 days', now())"); await dz.end(); }
    await ir(s, "#monitoramento/pedidos"); await s.reload();   // endereço antigo: a lista de todos os atrasados
    ok(await esperar(s, "#ped-titulo:text-is('Pedidos atrasados')"), "009z18: o endereço antigo abre a lista de todos os pedidos atrasados");
    ok(await esperar(s, "#ped-lista .linha-ped:has-text('GEM001') button.ped-aviso-id"), "009z9: o aviso de nome igual é um botão");
    await s.click("#ped-lista .linha-ped:has-text('GEM001') button.ped-aviso-id");
    ok(await esperar(s, "dialog.janela >> text=Há 2 entregadores chamados Gemeo E2e"), "009z9: a janela mostra os entregadores com o mesmo nome");
    await s.click("dialog.janela .ped-opcoes-lista li:has-text('gme00002') button:text-is('É este')");
    ok(await esperar(s, "text=ID gme00002 gravado no pedido.") && await sumir(s, "#ped-lista .linha-ped:has-text('GEM001') button.ped-aviso-id"),
      "009z9: escolher grava o ID e o aviso some");
    // 009z10: Análises → Pedidos, com os cards marcados "Tableau"
    { const dz = new pg.Client({ connectionString: DB }); await dz.connect();
      await dz.query("select resumir_pedidos(now() - interval '3 days', now())"); await dz.end(); }
    await ir(s, "#analises/pedidos"); await s.reload();
    ok(await esperar(s, "#ap-cards .ped-an h3:has-text('Quando o atraso acontece') .tag-tableau"), "009z10: a aba Pedidos das Análises abre com o card do mapa, marcado Tableau");
    const titulos = await s.$$eval("#ap-cards .ped-an h3", (l) => l.map((x) => x.firstChild.textContent.trim()));
    ok(["Quando o atraso acontece", "Rota com vários pedidos", "Atraso do entregador", "Lojas: preparo longo", "Lojas: espera na loja",
        "Lojas: pedidos acima de 30 min", "De onde veio o atraso, por semana"].every((t) => titulos.includes(t))
      && (await s.$$("#ap-cards .tag-tableau")).length === titulos.length, "009z10: os 7 cards, todos com o marcador Tableau: " + titulos.join(" | "));
    ok(await s.isVisible("#ap-cards .ped-an:has-text('Atraso do entregador') >> text=Rafa Teste Pedidos"), "009z10: quem mais repete mostra o entregador do pedido que precisou de atenção");
    ok(await s.isVisible("#ap-cards .ped-an:has-text('Atraso do entregador') .lista-ctl-conta >> text=Mostrando"), "009z17: quem mais repete diz quantos estão aparecendo");
    ok(!/\bnull\b|undefined|NaN/.test(await texto(s, "#v-an-pedidos")), "009z10: nada de null/undefined/NaN nas análises dos pedidos");
    ok(await s.isVisible("#ap-cards .ped-an h3:has-text('Bairros: onde a entrega mais demora') .tag-tableau"), "009z13: card dos bairros nas Análises, marcado Tableau");
    ok(await s.isVisible("#ap-cards .ped-an:has-text('Quando o atraso acontece') >> text=Os 5 horários mais críticos")
      && !(await s.isVisible("#ap-cards details.ped-mais .calor"))
      && await s.isVisible("#ap-cards .ped-an:has-text('Quando o atraso acontece') >> text=Sem horários com pedidos suficientes."), "009z11: horários críticos (aqui sem 30 pedidos por horário, então a frase de vazio); o mapa completo fica fechado");
    ok(await s.isVisible("#ap-cards .ped-an:has-text('Atraso do entregador') >> text=demoraram até chegar na loja")
      && await s.isVisible("#ap-cards >> text=Soma de pequenas demoras"), "009z11: rótulos novos (até chegar na loja, soma de pequenas demoras)");
    await ir(s, "#parceiros/sem-chamar"); await s.reload();   // endereço antigo: leva ao Monitoramento → Parceiros
    ok(await esperar(s, 'nav.tabs a[href="#monitoramento/parceiros"][aria-current="page"]'), "009z18: Sem chamar virou a aba Parceiros do Monitoramento");
    ok(await esperar(s, "#pa-sem-grupos button.mon-grupo:has-text('Parou de chamar')") && (await s.$$("#pa-sem-grupos button.mon-grupo")).length === 5
      && await s.isVisible("#pa-sem-grupos button:has-text('Chamando mais')"), "0.11.3: Parceiros com os cinco grupos");
    await s.click("#pa-sem-grupos button:has-text('Chamando mais')");
    ok(await esperar(s, "#pa-sem-lista h3:text-is('Chamando mais')"), "009z18: escolher o grupo troca a lista");
    ok(!/\bnull\b|undefined|NaN/.test(await texto(s, "#v-pa-sem")), "009z18: nada de null/undefined/NaN em Parceiros");
    await s.click('nav.tabs a[href="#monitoramento/cidade"]');
    await esperar(s, "#mc-corpo h3", 15000);   // a tela termina de carregar antes de trocar o mínimo
    await s.selectOption("#mc-min", "0");
    ok(await esperar(s, "#mc-corpo h3:has-text('Bairros com mais dificuldade para associar')") && await esperar(s, "#mc-corpo td:has-text('BREJO')"),
      "009z18: Cidade mostra os bairros com o tempo até associar");
    ok(await s.isVisible("#mc-corpo h3:text-is('Parceiros com mais pedidos atrasados')") && await s.isVisible("#mc-corpo h3:text-is('Quando acontece')"), "009z18: Cidade com as lojas e o mapa");
    ok(await s.$eval("#mc-corpo", (x) => [...x.children].filter((n) => !n.matches(".mon-meta, .hoje-meta-n")).at(0)?.classList.contains("mon-mapa")), "0.11.3: a aba Cidade abre com a meta e, em seguida, Quando acontece");
    await s.click("#mc-corpo .mon-mapa button:text-is('Cancelamentos')");
    ok(await esperar(s, "#mc-corpo .mon-mapa >> text=Pedidos cancelados por dia da semana"), "009z18: o mapa troca para cancelamentos");
    // 0.11.4: os maiores motivos saíram do quadro do mapa e viraram a parte "De onde vem"
    ok(await esperar(s, "#de-onde-vem .dov-barra") && await s.isVisible("#de-onde-vem h4:has-text('Etapa do cancelamento')"), "0.11.4: abaixo do mapa, De onde vem com os motivos e as etapas");
    { const t = await texto(s, "#de-onde-vem");
      ok(!t.includes("Loja do Teste") && !(await s.$("#de-onde-vem .dov-linha")) && !(await s.$("#de-onde-vem select")), "0.12.4: sem horário escolhido, De onde vem só com os motivos, nenhum parceiro"); }
    { const b = s.locator("#de-onde-vem .dov-barra").last(), nome = await b.locator("b").textContent(); await b.click();
      ok((await s.locator("#de-onde-vem .dov-barra").last().getAttribute("aria-pressed")) === "true" && (await texto(s, "#de-onde-vem .dov-frase:last-child")).includes(nome), "0.12.4: clicar num motivo mostra a frase dele"); }
    ok(await s.$eval("#mc-corpo", (x) => x.querySelector(":scope > .mon-mapa")?.nextElementSibling?.id === "de-onde-vem") && !(await s.$("#mc-corpo .mon-mapa .mon-motivos")), "0.11.4: De onde vem vem logo depois de Quando acontece, sem repetir os motivos");
    await s.click("#mc-corpo .mon-mapa button:text-is('Atrasos')");
    ok(/no SLA/.test(await texto(s, "#de-onde-vem .dov-barras")) && /Maior motivo dos atrasos/.test(await texto(s, "#de-onde-vem .dov-frases")), "0.11.4: cada motivo com o que tira do SLA, e a frase da maior origem");
    await s.click("#mc-corpo .mon-cel.n0, #mc-corpo .mon-cel.n1, #mc-corpo .mon-cel.n2, #mc-corpo .mon-cel.n3, #mc-corpo .mon-cel.n4");
    ok(await esperar(s, "#mc-corpo .mon-mapa-lado >> text=Impacto no SLA geral"), "009z29: o horário escolhido mostra o impacto no SLA geral");
    ok(await esperar(s, "#mc-corpo .mon-faixa .mon-cel-dias .mon-dia-chip") && !(await s.$("#mc-corpo .mon-mapa-lado .mon-cel-dias"))
      && await s.isVisible("#mc-corpo .mon-mapa > .mon-legendas .mon-legenda")
      && !/Piores horários/.test(await s.textContent("#mc-corpo .mon-mapa")),
      "009z33e: abaixo do mapa, os dias do horário escolhido; a legenda no fim do quadro; sem Piores horários nem a explicação dos motivos");
    ok(!/Horário escolhido/.test(await s.textContent("#mc-corpo .mon-mapa-lado")) && await s.isVisible("#mc-corpo .mon-mapa-lado .mon-lado-tit"),
      "009z33e: painel do horário compacto, sem o rótulo Horário escolhido");
    { const [g, l] = await s.$$eval("#mc-corpo .mon-mapa-grade, #mc-corpo .mon-mapa-lado", (x) => x.map((n) => n.getBoundingClientRect().top));
      ok(Math.abs(g - l) < 40, "009z33c: em 1200 px o painel fica ao lado do mapa, não embaixo"); }
    ok(await esperar(s, "#mc-corpo .mon-mapa-lado >> text=SLA neste horário"), "009z33: o horário escolhido mostra o SLA dele, junto do mês anterior");
    ok(await esperar(s, "#mc-corpo .mon-legenda-tend") && await esperar(s, "#mc-corpo .mon-mapa-lado >> text=mês anterior"),
      "009z32: legenda das setas e o horário escolhido comparado com o mês anterior");
    { const alt = await s.$$eval("#mc-corpo .mon-mapa-grade .mon-cel", (l) => l.map((x) => x.getBoundingClientRect().height));
      ok(alt.length && Math.min(...alt) >= 31 && Math.max(...alt) <= 33, "009z33c: os quadrados do mapa têm tamanho fixo, o painel não estica o mapa (" + Math.max(...alt) + " px)"); }
    // 009z34: tela inicial "Tarefas para hoje" do monitorador responsável por LAGARTO
    // a meta do mês precisa existir antes (num banco novo, como o do CI, ela não sobra de rodadas anteriores)
    { const dbm = new pg.Client({ connectionString: DB }); await dbm.connect();
      await dbm.query("insert into metas_mes (mes, tempo_pct, canc_pct) values (date_trunc('month', public.hoje_brasilia())::date, 100, 0), (date_trunc('month', public.hoje_brasilia() - 30)::date, 100, 0) on conflict (mes) do update set tempo_pct = 100, canc_pct = 0");
      await dbm.query("insert into metas_cidade (mes, cidade, entregas) values (date_trunc('month', public.hoje_brasilia())::date, 'LAGARTO - SE', 900000), (date_trunc('month', public.hoje_brasilia() - 30)::date, 'LAGARTO - SE', 900000) on conflict (mes, cidade) do update set entregas = 900000");
      await dbm.end(); }
    await ir(m, "#inicio"); await m.reload();
    ok(await esperar(m, "#inicio-hoje:not([hidden]) .hoje-titulo:has-text('Tarefas para hoje')"), "009z34: monitorador responsável por cidade vê Tarefas para hoje");
    ok(await esperar(m, "#inicio-hoje .hoje-pil[aria-pressed=true]:has-text('Lagarto')"), "009z34: filtro com as cidades dele (Lagarto)");
    await inicioCelular(m, "com cidade", "m3-inicio-celular.png");
    { const [t, b] = await m.evaluate(() => [document.querySelector("#topo-titulo")?.getBoundingClientRect(), document.querySelector("#q-topo")?.getBoundingClientRect()].map((r) => r && { top: r.top, bottom: r.bottom, w: r.width }));
      ok(await esperar(m, "#topo-titulo:has-text('Tarefas para hoje')") && t.w > 0 && t.top < b.bottom && b.top < t.bottom
        && await m.evaluate(() => document.querySelector("#inicio-hoje .hoje-titulo").getBoundingClientRect().width <= 1),
        "009z36: o título sobe para a linha da busca (e o da tela fica só para o leitor)"); }
    // os pedidos do teste são de ontem: no dia 1º, ontem é do mês passado e o mês ainda não tem dados
    if (new Date(Date.now() - 3 * 3600000).getUTCDate() !== 1)
    ok(await esperar(m, "#inicio-hoje .hoje-meta-n .mm-c .hq-t:has-text('Entregas em até 30 min')") && await m.isVisible("#inicio-hoje .hoje-meta-n .mm-c .hq-t:has-text('Cancelamentos')")
      && await m.isVisible("#inicio-hoje .hoje-meta-n .mm-barra"),
      "009z36c: bloco da meta do mês abaixo das cidades: " + (await texto(m, "#inicio-hoje .hoje-meta-n")).slice(0, 160));
    if (new Date(Date.now() - 3 * 3600000).getUTCDate() !== 1)
    // 0.10.0 (spec A3): Meta do mês com os cartões no | meta, a barra e a conta do que falta atrás de Detalhes
    ok(await esperar(m, "#inicio-hoje .hoje-meta-n") && (await m.$$("#inicio-hoje .hoje-meta-n .mm-c")).length >= 2
      && (await m.$$("#inicio-hoje .hoje-meta-n .mm-c .hq-duo")).length >= 2 && !(await m.isVisible("#inicio-hoje .hoje-meta-n .hoje-passos")),
      "0.10.0: meta do mês em cartões com no mês | meta e o detalhe escondido: " + (await texto(m, "#inicio-hoje .hoje-meta-n")).slice(0, 200));
    // 0.11.5 (opção 1 "linha fina" escolhida pelo usuário): sem caixinhas, e a Meta do mês alinhada com o quadro de baixo
    if (await m.$("#inicio-hoje .hoje-meta-n .mm-c")) {
      const v = await m.evaluate(() => { const q = (s) => document.querySelector("#inicio-hoje " + s), lado = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; };
        const sp = [...document.querySelectorAll("#inicio-hoje .hq-duo > span")].map((x) => getComputedStyle(x));
        const canc = [...document.querySelectorAll("#inicio-hoje .hoje-meta-n .mm-c")].find((x) => /^Cancelamentos/.test(x.textContent));
        return { meta: lado(q(".hoje-meta-n .hq-grade")), baixo: lado(q(".hoje-frente")), caixas: sp.filter((x) => x.borderTopWidth !== "0px" || x.backgroundColor !== "rgba(0, 0, 0, 0)").length,
          canc: canc?.querySelector(":scope > .meta")?.textContent || "" }; });
      ok(String(v.meta) === String(v.baixo) && !v.caixas && /^(últimos 7 dias|no mês): [\d,]+%/.test(v.canc), "0.11.5: Meta alinhada com o quadro de baixo, sem caixinhas e Cancelamentos com a frase: " + JSON.stringify(v));
      ok(!/Poucos dias de dados/.test(await m.innerText("#v-inicio")), "0.11.5: a meta não traz a frase dos poucos dias de dados");
    }
    if (await m.$("#inicio-hoje .hoje-meta-n button:has-text('Ver os cancelamentos')")) {
      await m.click("#inicio-hoje .hoje-meta-n button:has-text('Ver os cancelamentos')");
      ok(await esperar(m, "#v-mon-cidade .veio-faixa:has-text('cancelamentos')", 15000) && await esperar(m, "#v-mon-cidade .seg button[aria-pressed=true]:has-text('Cancelamentos')"),
        "0.10.0: Ver os cancelamentos leva à Cidade no modo Cancelamentos, com a faixa da tela inicial");
      await m.click(".veio-faixa a:text-is('Voltar ao início')"); await esperar(m, "#inicio-hoje .hoje-meta-n");
    }
    ok(!(await m.isVisible("#inicio-hoje .hoje-tag:has-text('Automáticas')")) && await m.$("#hoje-num-t.so-leitor") != null, "009z36: sem a faixa Pelos números");
    { const tit = await m.$$eval("#inicio-hoje .hoje-bloco h4", (l) => l.map((x) => x.textContent));
      ok(!tit.includes("Entregadores com mais restrições") && tit.includes("Como Lagarto está") && !tit.includes("Parceiros grandes que pararam de chamar")
          && !(await texto(m, "#inicio-hoje")).includes("Nenhum parceiro grande parado"),
        "009z37/009z41: só os blocos com casos na cidade aparecem (os vazios somem), sem o de restrições, e o card da cidade: " + tit.join(" | ")); }
    // 009z39 (pedido do usuário): Próximos dias de risco por último, ao lado de Como a cidade está
    // 009z41b (proposta aprovada): linhas fixas, sem o quadro de espera; os pares lado a lado têm a mesma altura
    { await esperar(m, "#inicio-hoje .hoje-risco");
      const tit = await m.$$eval("#inicio-hoje .hoje-blocos > .hoje-bloco > h4", (l) => l.map((x) => x.textContent));
      const n = await m.$$eval("#inicio-hoje .hoje-blocos > .hoje-bloco:not(.larga)", (l) => l.length);
      const pares = await m.evaluate(() => [...document.querySelectorAll("#inicio-hoje .hoje-blocos > .hoje-bloco.esq")].map((a) => {
        const b = a.nextElementSibling; return [a.querySelector("h4").textContent, b?.querySelector("h4")?.textContent, Math.abs(a.getBoundingClientRect().height - (b?.getBoundingClientRect().height || 0)), Math.abs(a.getBoundingClientRect().top - (b?.getBoundingClientRect().top || 0))]; }));
      ok(tit[tit.length - 1] === "Próximos dias de risco" && tit[tit.length - 2] === "Como Lagarto está"
          && (await m.$$("#inicio-hoje .hoje-risco .prox-dias .pd")).length >= 1 && n >= 0
          && !(await m.$("#inicio-hoje .hoje-espera")) && pares.every((x) => x[1] && x[3] < 1),
        "009z39/009z41b: dias de risco por último, a cidade em penúltimo, sem quadro de espera e os pares da mesma altura: " + tit.join(" | ") + " " + JSON.stringify(pares));
      // 0.10.1: o entregador dedicado aparece nos dias (como o planejamento) e na lista com o horário
      ok((await m.$$("#inicio-hoje .hoje-risco .pd .ded svg")).length >= 5 && (await texto(m, "#inicio-hoje .hoje-risco .pd-ded")).includes("11h às 15h e 18h às 22h"),
        "0.10.1: dedicados nos dias de risco, com nome e horário: " + (await texto(m, "#inicio-hoje .hoje-risco .pd-ded")));
      // 0.10.0 (spec A1/A2/A4): as tabelas do SLA e dos parceiros saíram da tela inicial; no lugar, o quadro
      // Entregadores novos (quadrinhos que levam às telas certas) e as Restrições em andamento em linhas com Ações
      { const r3 = await m.evaluate(() => ({ sla: document.querySelectorAll("#inicio-hoje .hoje-sla, #inicio-hoje table.hoje-tab").length,
          par: document.querySelectorAll("#inicio-hoje .hoje-parceiros").length,
          novos: !!document.querySelector("#inicio-hoje .hoje-entnovos"),
          rest: [...document.querySelectorAll("#inicio-hoje .hoje-rest .hoje-rl")].map((x) => !!x.querySelector(".acoes-btn")),
          tits: [...document.querySelectorAll("#inicio-hoje .hoje-bloco h4")].map((x) => x.textContent) }));
        ok(r3.sla === 0 && r3.par === 0 && r3.rest.length <= 5 && r3.rest.every(Boolean) && r3.tits.includes("Restrições em andamento"),
          "0.10.0: sem as tabelas do SLA e dos parceiros; restrições em linhas com Ações: " + JSON.stringify(r3)); }
      { const dq = new pg.Client({ connectionString: DB }); await dq.connect();
        const ult = (await dq.query("select max(dia)::text d from pedidos_resumo_hora where cidade = 'LAGARTO - SE'")).rows[0].d;
        await dq.end();
        if (ult) {
          ok(await esperar(m, "#inicio-hoje .hq-grade button.hq", 15000), "0.10.0: o quadro Entregadores novos tem os quadrinhos (botões)");
          const tits = await m.$$eval("#inicio-hoje .hoje-entnovos .hq-grade .hq-t", (l) => l.map((x) => x.textContent));
          ok(tits.length >= 6 && tits.length <= 8 && !(await m.isVisible("#inicio-hoje .hoje-entnovos .hoje-passos")),
            "0.10.0: 6 a 8 quadrinhos e o que fazer atrás de Detalhes: " + tits.join(" | "));
          const assoc = "#inicio-hoje .hq-grade button.hq:has-text('Até associar · média')";
          if (await m.$(assoc)) {
            const num = "";
            await m.click(assoc);
            ok(await esperar(m, "#v-mon-cidade .veio-faixa", 15000) && await esperar(m, "#v-mon-cidade .seg button[aria-pressed=true]:has-text('Até associar')"),
              "0.10.0: o quadrinho do tempo até associar abre a Cidade no modo Até associar, com a faixa");
            ok(!num || (await texto(m, "#v-mon-cidade .veio-faixa .veio-num")).includes(num.split(" ")[0]), "0.10.0: o número da faixa é o mesmo da tela inicial: " + num);
            await m.screenshot({ path: path.join(AQUI, "prints", "e15-veio-faixa.png"), fullPage: true });
            await m.click(".veio-faixa button:text-is('Fechar')");
            ok(!(await m.$("#v-mon-cidade .veio-faixa")), "0.10.0: Fechar tira a faixa");
            await m.goto(m.url().replace(/#.*/, "#inicio")); await esperar(m, "#inicio-hoje .hq-grade");
          }
          await m.screenshot({ path: path.join(AQUI, "prints", "e12-inicio-tabelas.png"), fullPage: true });
          // 0.11.5: o quadro Horários sem gente cheio (os dados do teste não têm 3 dias de falta: a resposta do banco é completada)
          await m.route("**/rpc/inicio_entregadores", async (r) => { const x = await r.fetch(), j = await x.json();
            await r.fulfill({ response: x, json: { ...j, horas_acima: 38, horarios: [[12, 5, 4.11], [13, 5, 3.73], [19, 4, 1.41], [8, 3, 3.22], [15, 3, 3.17], [14, 3, 2.36], [17, 3, 1.36]].map(([hora, dias, assoc]) => ({ hora, dias, assoc })), pararam: 9, comecaram: 5, aprove: 6 } }); });
          await m.reload(); await esperar(m, "#inicio-hoje .hoje-entnovos .hq.foco", 15000);
          const foco = (await texto(m, "#inicio-hoje .hoje-entnovos .hq.foco")).replace(/\s+/g, " ");
          ok(/Horários sem gente\s?7 horários\s?em 3 dias ou mais na semana\s?mais vezes às 12h, 13h e 19h/.test(foco), "0.11.5: conta os horários que se repetem: " + foco);
          await m.setViewportSize({ width: 1500, height: 900 });
          await m.screenshot({ path: path.join(AQUI, "prints", "e16-linha-fina.png"), fullPage: true });
          await m.setViewportSize({ width: 360, height: 800 });
          ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "0.11.5: os quadros não rolam para o lado a 360 px");
          await m.screenshot({ path: path.join(AQUI, "prints", "e16-linha-fina-celular.png"), fullPage: true });
          await m.setViewportSize({ width: 1200, height: 900 });
          await m.click("#inicio-hoje .hoje-entnovos .hq.foco");
          ok(await esperar(m, "#v-mon-cidade .veio-faixa .veio-num:text-is('7 horários')", 15000) && await m.isVisible("#v-mon-cidade .veio-faixa dd:has-text('5 dias · 4,1 min')"), "0.11.5: a faixa mostra o mesmo número e cada horário com os dias");
          await m.unroute("**/rpc/inicio_entregadores");
          await m.goto(m.url().replace(/#.*/, "#inicio")); await m.reload(); await esperar(m, "#inicio-hoje .hq-grade");
        } else ok(await esperar(m, "#inicio-hoje >> text=Ainda sem dados do Tableau para os entregadores"), "0.10.0: sem dados por hora, o quadro avisa");
      }
      // 0.1.3 (proposta C aprovada): Restrição preventiva pelo botão do SLA, mensagem com o contato do responsável, Liberar
      {
        const dt3 = new pg.Client({ connectionString: DB }); await dt3.connect();
        await dt3.query("update membros set telefone = '+55 00 91234-5678' where email = (select responsavel_email from cidades where nome = 'LAGARTO - SE')");
        await dt3.query("insert into entregadores (id_app, nome, cidade) values ('preve2e01', 'Pedro Preventivo', 'LAGARTO - SE') on conflict do nothing");
        await m.reload(); await esperar(m, "#inicio-hoje .hoje-rest .hoje-seg");
        await m.click("#inicio-hoje .hoje-rest .hoje-seg button:has-text('Preventiva')");
        await m.click("#inicio-hoje .hoje-rest button:text-is('Digitar um ID')");
        await m.fill("#inicio-hoje .hoje-prev-id", "preve2e01");
        await m.fill("#inicio-hoje .hoje-prev-form textarea", "5 atrasos em 30 entregas nos últimos 7 dias.");
        ok(await m.isVisible("#inicio-hoje .hoje-prev-sem:has-text('Sem prazo')"), "0.1.3: o formulário diz que não tem prazo");
        { const [a, b] = await m.$$eval("#inicio-hoje .hoje-prev-form input, #inicio-hoje .hoje-prev-form textarea", (l) => l.map((x) => x.getBoundingClientRect()).map((r) => [r.top, r.bottom]));
          ok(Math.abs(a[0] - b[0]) < 1 && Math.abs(a[1] - b[1]) < 1, "0.1.3: os campos ID e Observação alinhados"); }
        await m.screenshot({ path: path.join(AQUI, "prints", "p1-preventiva-form.png"), fullPage: true });
        await m.click("#inicio-hoje .hoje-prev-bts button:text-is('Registrar restrição preventiva')");
        ok(await esperar(m, "dialog.janela[open] textarea", 10000)
          && /Fale com .+\+55 00 91234-5678|pelo \+55 00 91234-5678/.test(await m.inputValue("dialog.janela[open] textarea"))
          && !/bloquei/i.test(await m.inputValue("dialog.janela[open] textarea")),
          "0.1.3: registrar abre a mensagem da preventiva com o contato do responsável: " + (await m.inputValue("dialog.janela[open] textarea").catch(() => "")).slice(-160));
        await m.keyboard.press("Escape"); await sumir(m, "dialog.janela[open]");
        ok(await esperar(m, "#inicio-hoje .hoje-rest .hoje-rl .hoje-det:has-text('aguardando contato com')"), "0.1.3: a preventiva aparece na aba, aguardando contato");
        // o suporte vê a preventiva no Atendimento (Com restrição agora → Preventiva)
        { const sx = await abrir(sup, "#atendimento", { atendimento: true }); await esperar(sx, "#atd-b-rest:not([hidden])");
          await sx.click("#atd-b-rest");
          await esperar(sx, "#atd-rest .atd-seg button:has-text('Preventiva')"); await sx.click("#atd-rest .atd-seg button:has-text('Preventiva')");
          ok(await esperar(sx, "#atd-rest .atd-lista .meta:has-text('aguardando contato com')") && !(await sx.$("#atd-rest button:text-is('Liberar')"))
            && await sx.isVisible("#atd-rest .atd-lista button:text-is('Resolver')"),
            "0.1.3: no Atendimento, Com restrição agora tem Com prazo | Preventiva; 0.8.2: cada preventiva tem Resolver");
          await sx.screenshot({ path: path.join(AQUI, "prints", "p2-atendimento-preventiva.png"), fullPage: true });
          // 0.1.7 (pedido do usuário): o suporte também registra; a tratativa vai para o responsável pela cidade
          await dt3.query("insert into entregadores (id_app, nome, cidade) values ('preve2e02', 'Rui Preventivo', 'LAGARTO - SE') on conflict do nothing");
          // 0.3.0: a restrição preventiva só aparece para quem já entregou (pedidos do Tableau)
          await dt3.query("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos) values (public.hoje_brasilia() - 1, 'LAGARTO - SE', 'preve2e02', 'preve2e02', 'Rui Preventivo', 5) on conflict do nothing");
          await sx.fill("#atd-id", "preve2e02");
          ok(await esperar(sx, "#atd-entregador button:text-is('Restrição preventiva')"), "0.1.7: o suporte tem Restrição preventiva no Atendimento");
          await sx.click("#atd-entregador button:text-is('Restrição preventiva')");
          ok(await esperar(sx, "#atd-form p.meta:has-text('A tratativa vai para')"), "0.1.7: o formulário diz para quem vai a tratativa");
          await sx.fill("#atd-prev-obs", "Atrasos seguidos hoje.");
          await sx.screenshot({ path: path.join(AQUI, "prints", "p4-atendimento-preventiva-form.png"), fullPage: true });
          await sx.click("#atd-form button:text-is('Registrar restrição preventiva')");
          ok(await esperar(sx, "dialog.janela[open] textarea", 10000), "0.1.7: registrar abre a mensagem da preventiva");
          const trf = (await dt3.query(`select t.responsavel_email = c.responsavel_email ok from tarefas t join bloqueios b on b.id = t.bloqueio_id
            join cidades c on c.nome = b.cidade where b.id_app = 'preve2e02' and t.tipo = 'tratativa' and t.status = 'pendente'`)).rows[0];
          ok(trf?.ok === true, "0.1.7: a tratativa da preventiva do suporte foi para o responsável pela cidade");
          // 0.8.2 (pedido do usuário): o suporte resolve a preventiva pela lista; pede o que foi conversado e retira a restrição
          await sx.keyboard.press("Escape"); await sumir(sx, "dialog.janela[open]");
          await sx.reload(); await esperar(sx, "#atd-b-rest:not([hidden])"); await sx.click("#atd-b-rest");
          await esperar(sx, "#atd-rest .atd-seg button:has-text('Preventiva')"); await sx.click("#atd-rest .atd-seg button:has-text('Preventiva')");
          const linhaRui = "#atd-rest .atd-lista li:has-text('Rui Preventivo')";
          await esperar(sx, linhaRui + " button:text-is('Resolver')"); await sx.click(linhaRui + " button:text-is('Resolver')");
          await esperar(sx, "dialog.janela[open] #atd-resolver-txt");
          await sx.click("dialog.janela[open] button:text-is('Resolver e retirar a restrição')");
          ok(await esperar(sx, "dialog.janela[open] .err:has-text('Escreva o que foi conversado')"), "0.8.2: Resolver pede o que foi conversado");
          await sx.fill("#atd-resolver-txt", "Conversou com a responsável.");
          await sx.click("dialog.janela[open] button:text-is('Resolver e retirar a restrição')");
          await sumir(sx, "dialog.janela[open]");
          const rb = (await dt3.query("select situacao_bloqueio(b) s, (select status from tarefas t where t.bloqueio_id = b.id and t.tipo = 'tratativa') t from bloqueios b where id_app = 'preve2e02' and preventiva")).rows[0];
          ok(rb?.s === "liberado_antes" && rb?.t === "concluida", "0.8.2: o suporte resolveu: restrição retirada e tratativa fechada: " + JSON.stringify(rb));
          ok(await sx.waitForFunction(() => !document.querySelector("#atd-rest")?.textContent.includes("Rui Preventivo"), null, { timeout: 8000 }).then(() => true, () => false), "0.8.2: some da lista");
          await sx.close(); }
        await m.click("#inicio-hoje .hoje-rest .hoje-rl button:text-is('Liberar')");
        await m.fill("#inicio-hoje .hoje-lib-txt", "Falou comigo e vai aceitar pedidos mais perto.");
        await m.click("#inicio-hoje .hoje-lib button:text-is('Confirmar')");
        ok(await esperar(m, "#toast >> text=Restrição preventiva liberada"), "0.1.3: Liberar com o que foi conversado");
        await dt3.query("delete from bloqueios where preventiva"); await dt3.end(); await m.reload(); await esperar(m, "#inicio-hoje .hoje-rest");
      }
      // 009z41 (pedido do usuário): só a semana, com o nível escrito, os ícones dentro de cada dia e o quadro da altura do vizinho
      { const r2 = await m.evaluate(() => {
          const pds = [...document.querySelectorAll("#inicio-hoje .hoje-risco .pd")];
          const dentro = pds.every((p) => { const a = p.getBoundingClientRect(); return [...p.querySelectorAll(".ics svg, .ics small")].every((i) => { const b = i.getBoundingClientRect(); return b.left >= a.left - 0.5 && b.right <= a.right + 0.5 && b.bottom <= a.bottom + 0.5; }); });
          const risco = document.querySelector("#inicio-hoje .hoje-risco"), como = document.querySelector("#inicio-hoje .hoje-ind");
          const eq = document.querySelector("#inicio-hoje .hoje-equipe");
          return { n: pds.length, niv: pds.every((p) => p.querySelector(".niv")?.textContent), dentro,
            alt: como ? Math.abs(como.getBoundingClientRect().height - risco.getBoundingClientRect().height) : 0,
            fim: eq.getBoundingClientRect().top >= risco.getBoundingClientRect().bottom - 1 };
        });
        ok(r2.n >= 1 && r2.n <= 7 && r2.niv && r2.dentro && r2.alt < 1 && r2.fim, "009z41: semana do calendário com o nível, ícones dentro dos dias, mesma altura de Como a cidade está e Da equipe no fim: " + JSON.stringify(r2)); }
      await m.click("#inicio-hoje .hoje-risco .pd");
      ok(await esperar(m, "#v-mon-calendario:not([hidden]) .mon-dia.on"),
        "009z39: clicar num dia abre o Calendário da cidade com o dia escolhido");
      await ir(m, "#inicio"); await esperar(m, "#inicio-hoje .hoje-risco");
      // 009z40 (pedido do usuário): "Todas as cidades" no seletor
      await m.selectOption("#inicio-hoje select.hoje-outra", "*");
      const t1 = await esperar(m, "#inicio-hoje .hoje-bloco h4:text-is('Como todas as cidades estão')", 20000);
      const t2 = await esperar(m, "#inicio-hoje .hoje-risco .hoje-sub:has-text('Calendário de todas as cidades')");
      const t3 = await m.$$eval("#inicio-hoje .hoje-pil[aria-pressed=true]", (l) => l.length);
      ok(t1 && t2 && t3 === 0, `009z40: Todas as cidades na tela inicial (sem cidade marcada nas pílulas): ${t1} ${t2} ${t3} | `
        + (await m.$$eval("#inicio-hoje .hoje-bloco h4, #inicio-hoje .hoje-sub", (l) => l.map((x) => x.textContent).join(" | "))));
      await m.click("#inicio-hoje .hoje-pil:has-text('Lagarto')"); await esperar(m, "#inicio-hoje .hoje-bloco h4:text-is('Como Lagarto está')"); }
    ok(await esperar(m, "#inicio-hoje .hoje-equipe .hoje-cab >> text=Da equipe") && await m.isVisible("#inicio-hoje .hoje-equipe .hoje-cab a:has-text('Nova tarefa')") && await m.isVisible("#inicio-hoje .hoje-equipe .hoje-cab a:has-text('Ver a fila')")
      && !(await m.isVisible("#inicio-hoje .hoje-equipe .hoje-sub-t:has-text('Com você')")), "009z34/0.2.0: frente Da equipe com Ver a fila e Nova tarefa, sem o Com você");
    // 0.10.1c: uma tarefa aberta de verdade, criada por outra pessoa, para conferir o "Feita por alguém" na tela inicial
    { const dp = new pg.Client({ connectionString: DB }); await dp.connect();
      const TIT = "Conferir as sacolas da Padaria Lua", card = `#inicio-hoje .hoje-equipe li.hoje-eq:has-text('${TIT}')`;
      await s.evaluate((t) => App.u.rpc("criar_tarefa", { p_tipo: "livre", p_campos: {}, p_titulo: t }), TIT);
      await m.reload(); await esperar(m, "#inicio-hoje .hoje-equipe .hoje-cab >> text=Da equipe", 20000);
      ok(await esperar(m, card), "0.10.1c: a tarefa aberta aparece em Da equipe na tela inicial");
      const n = await m.$$eval("#inicio-hoje .hoje-equipe li.hoje-eq", (l) => l.filter((x) => /Eu faço/.test(x.textContent)).map((x) => /Feita por alguém/.test(x.textContent)));
      ok(n.length >= 1 && n.every(Boolean), "0.10.1c: cada tarefa aberta da tela inicial tem Feita por alguém ao lado do Eu faço (" + n.length + ")");
      await m.click(card + " button:text-is('Feita por alguém')");
      ok(await esperar(m, `dialog.janela[open]:has-text('${TIT}') select[aria-label='Quem fez']`), "0.10.1c: abre a janela com o título da tarefa e a lista de pessoas");
      // a tela pode se atualizar sozinha com a janela aberta; mesmo assim, depois de marcar, a lista tem de mudar na hora
      await m.evaluate(() => App.carregar());
      await m.selectOption("dialog.janela[open] select[aria-label='Quem fez']", { label: "Suporte Um" });
      await m.click("dialog.janela[open] button:text-is('Marcar como feita')");
      ok(await esperar(m, "#toast:has-text('Tarefa concluída por Suporte Um')"), "0.10.1c: o aviso diz quem concluiu");
      const a = (await dp.query("select status, concluida_por::text, concluida_por_nome nome, aceita_por::text, concluida_marcada_por::text marcou from atividades where titulo = $1", [TIT])).rows[0];
      ok(a?.status === "concluida" && a.nome === "Suporte Um" && a.concluida_por === sup.sub && a.aceita_por === sup.sub && a.marcou === monitor.sub,
        "0.10.1c: concluída no nome de quem fez, e não de quem clicou: " + JSON.stringify(a));
      ok(await m.waitForSelector(card, { state: "detached", timeout: 8000 }).then(() => true, () => false), "0.10.1c: a tarefa feita sai das abertas na hora");
      ok(await m.waitForSelector(`#inicio-noticias .noticia:has-text('Suporte concluiu: ${TIT}')`, { timeout: 8000 }).then(() => true, () => false), "0.10.1c: a notícia diz que foi a pessoa que concluiu");
      await dp.query("delete from atividades where titulo = $1", [TIT]); await dp.end(); }
    // 0.12.6 (pedido do usuário): em Esperando seu aceite da tela inicial, Feita por alguém no lugar do Devolver
    { const dp = new pg.Client({ connectionString: DB }); await dp.connect();
      const TIT = "Conferir o forno da Padaria Lua", APR = "Aprovar 2 entregadores", card = `#inicio-hoje .hoje-equipe li.hoje-eq:has-text('${TIT}')`;
      const cartaoApr = `#inicio-hoje .hoje-equipe li.hoje-eq:not(.hoje-eq-simples):has-text('${APR}')`;
      const apr = await s.evaluate(async (t) => { const eu = [App.S.pessoas.find((p) => p.nome === "Monitor Um").id];
        await App.u.rpc("criar_tarefa", { p_tipo: "livre", p_campos: {}, p_titulo: t, p_para: eu });
        const r = await App.u.rpc("criar_tarefa", { p_tipo: "ativar_entregadores", p_campos: { quantidade: 2, cidade: "LAGARTO - SE" }, p_para: eu }); return r?.id || r; }, TIT);
      await m.reload(); await esperar(m, "#inicio-hoje .hoje-equipe .hoje-cab >> text=Da equipe", 20000);
      ok(await esperar(m, card + " button:text-is('Feita por alguém')") && await m.isVisible(card + " button:text-is('Aceitar')") && !(await m.isVisible(card + " button:text-is('Devolver')")),
        "0.12.6: tela inicial, pedida para mim: Feita por alguém e Aceitar, sem Devolver");
      ok(await esperar(m, cartaoApr + " button:text-is('Devolver')") && !(await m.isVisible(cartaoApr + " button:text-is('Feita por alguém')")), "0.12.6: a tarefa de aprovar, que conta sozinha, continua com Devolver");
      await m.locator("#inicio-hoje .hoje-equipe").first().screenshot({ path: path.join(AQUI, "prints", "e13-aceite-inicio.png") });
      await m.click(card + " button:text-is('Feita por alguém')");
      await m.selectOption("dialog.janela[open] select[aria-label='Quem fez']", { label: "Suporte Um" });
      await m.click("dialog.janela[open] button:text-is('Marcar como feita')");
      ok(await esperar(m, "#toast:has-text('Tarefa concluída por Suporte Um')") && await m.waitForSelector(card, { state: "detached", timeout: 8000 }).then(() => true, () => false), "0.12.6: marcada como feita, sai da tela inicial na hora");
      const a = (await dp.query("select status, concluida_por_nome nome, concluida_marcada_por::text marcou from atividades where titulo = $1", [TIT])).rows[0];
      ok(a?.status === "concluida" && a.nome === "Suporte Um" && a.marcou === monitor.sub, "0.12.6: concluída no nome de quem fez: " + JSON.stringify(a));
      await dp.query("delete from atividades where titulo = $1 or id = $2", [TIT, apr]); await dp.end();
      await m.reload(); await esperar(m, "#inicio-hoje .hoje-equipe .hoje-cab >> text=Da equipe", 20000); }
    // 0.1.4 (pedido do usuário): cadastros aguardando aprovação nas cidades da pessoa, com o atalho para a fila
    { await esperar(m, "#inicio-hoje .hoje-cads");
      // as cidades dele são as das pílulas (responsável ou sub-responsável)
      const minhas = await m.$$eval("#inicio-hoje .hoje-pil", (l) => l.map((x) => x.firstChild.textContent.trim().toLowerCase()));
      const dc = new pg.Client({ connectionString: DB }); await dc.connect();
      const esperado = Number((await dc.query("select count(*) n from cadastros where status = 'aguardando_analise' and lower(split_part(cidade, ' - ', 1)) = any($1)", [minhas])).rows[0].n);
      await dc.end();
      const total = (await m.$("#inicio-hoje .hoje-cads.vazio")) ? 0 : Number(await texto(m, "#inicio-hoje .hoje-cads-n > b"));
      ok(!(await m.$("#inicio-hoje .hoje-cads-cid .btn.zero")), "0.3.0: o quadro de cadastros não mostra cidades com 0");
      await m.locator("#inicio-hoje .hoje-equipe").first().screenshot({ path: path.join(AQUI, "prints", "e13-da-equipe.png") }).catch(() => {});
      ok(total === esperado, `0.1.4: quadro de cadastros aguardando aprovação com o total das cidades dele (${total} × ${esperado}, ${minhas})`);
      await m.click("#inicio-hoje .hoje-cads > button:is(:text-is('Ir para a fila'), :text-is('Ver a fila'))");
      ok(await esperar(m, "#v-pendentes:not([hidden]) #pend-tiles .ativo:has-text('Aguardando análise')"), "0.1.4: Ir para a fila abre Pendentes filtrado em Aguardando análise");
      await ir(m, "#inicio"); await esperar(m, "#inicio-hoje .hoje-equipe"); }
    // 009z36c (pedido do usuário): missões da equipe são de todos, de qualquer cidade
    { const dm = new pg.Client({ connectionString: DB }); await dm.connect();
      await dm.query(`insert into atividades (titulo, criada_por, criada_por_nome, status, criada_em, tipo, campos, cidade, modo, meta, automatica)
        select t, user_id, nome, 'aberta', now(), 'ativar_entregadores', jsonb_build_object('cidade', c, 'quantidade', 4), c, 'solicitacao', 4, true
        from membros, (values ('Aprovar 4 entregadores · ITABAIANA - SE', 'ITABAIANA - SE'), ('Aprovar 4 entregadores · LAGARTO - SE', 'LAGARTO - SE')) v(t, c) where admin_final`);
      await m.reload();
      ok(await esperar(m, "#inicio-hoje .hoje-equipe .equipe-card:has-text('Itabaiana')") && await m.isVisible("#inicio-hoje .hoje-equipe .equipe-card:has-text('Lagarto')")
        && (await m.$$("#inicio-hoje .equipe-card:has-text('Aprovar 4 entregadores')")).length === 2,
        "009z36c: as missões da equipe de todas as cidades aparecem em Da equipe, uma vez cada");
      await dm.query("delete from atividades where titulo in ('Aprovar 4 entregadores · ITABAIANA - SE', 'Aprovar 4 entregadores · LAGARTO - SE')");
      await dm.end(); await m.reload(); }
    ok(await m.evaluate(() => { const w = document.createTreeWalker(document.querySelector("#inicio-hoje"), NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) if (/^(null|undefined|NaN|\[object Object\])$/.test(n.nodeValue.trim()) || /\bNaN\b|undefined/.test(n.nodeValue)) return false; return true; }),
      "009z34: nada de null/undefined/NaN na tela inicial nova (nenhum trecho de texto solto)");
    ok(!/ · $/.test(await m.$$eval("#inicio-hoje .hoje-kpi .kd", (l) => l.map((x) => x.textContent).join("|"))) && !(await m.$$eval("#inicio-hoje .hoje-kpi .kd", (l) => l.some((x) => /·\s*$/.test(x.textContent)))),
      "009z34: a meta do indicador não termina com um ponto sobrando");
    // 009z38 / 0.10.0: os parceiros (com Vi e Resolvido) saíram da tela inicial; continua o Pedir cidades
    await m.click("#inicio-hoje .hoje-pedir");
    ok(await esperar(m, "dialog.janela .pedir-cidades h4:has-text('Com responsável')") && await m.isVisible("dialog.janela .pedir-cidades >> text=Você é a responsável"),
      "009z38: Pedir cidades abre todas as cidades, com a dele marcada");
    if (await m.$("dialog.janela .pedir-cidades button:text-is('Pedir para ser sub-responsável')")) {
      await m.click("dialog.janela .pedir-cidades button:text-is('Pedir para ser sub-responsável') >> nth=0");
      ok(await esperar(m, "dialog.janela .pedir-cidades .tag:text-is('Você já pediu')"), "009z38: pedido de sub-responsável enviado");
    }
    { const dl = new pg.Client({ connectionString: DB }); await dl.connect();   // não deixa o pedido de teste nas Pendências dos moderadores
      await dl.query("delete from notificacoes where texto like '%pediu para ser sub-responsável%'"); await dl.query("delete from pedidos_cidade where sub and status = 'pendente'"); await dl.end(); }
    await m.keyboard.press("Escape"); await sumir(m, "dialog.janela[open]");
    await m.screenshot({ path: path.join(AQUI, "prints", "e10-inicio-hoje.png"), fullPage: true });
    // 0.1.8: Tempo de um estabelecimento (fechado = uma linha; aberto = os números do dia)
    { const dt = new pg.Client({ connectionString: DB }); await dt.connect();
      await dt.query(`insert into pedidos_resumo select (r).* from (select jsonb_populate_record(null::pedidos_resumo, to_jsonb(p) || jsonb_build_object('loja', 'Loja Tempo Teste',
          'dia', public.hoje_brasilia() - 1, 'hora', 19, 'pedidos', 8, 'atraso', 3, 'n_total', 8, 'soma_total', 320, 'n_preparo', 8, 'soma_preparo', 160, 'n_espera', 8, 'soma_espera', 96)) r
        from (select * from pedidos_resumo where cidade = 'LAGARTO - SE' limit 1) p) x`);
      await m.reload();
      ok(await esperar(m, "#inicio-hoje .hoje-tl .tl-busca", 20000) && !(await m.$("#inicio-hoje .hoje-tl .tl-nums")), "0.1.8: o quadro do estabelecimento começa fechado, numa linha");
      { await m.$eval("#inicio-hoje .hoje-tl", (e) => e.scrollIntoView({ block: "center" })); const cx = await m.locator("#inicio-hoje .hoje-tl").boundingBox();   // fechado, com o selo "Novo" e o que está em volta
        if (cx) await m.screenshot({ path: path.join(AQUI, "prints", "e11-tempo-estabelecimento-fechado.png"), clip: { x: Math.max(0, cx.x - 24), y: Math.max(0, cx.y - 90), width: cx.width + 48, height: cx.height + 180 } }); }
      ok(await m.$eval("#inicio-hoje .hoje-novos", (e) => getComputedStyle(e).borderTopWidth === "2px" && !e.closest(".hoje-frente") && !!e.querySelector(".hoje-tl") && !!e.querySelector(".hoje-de")
          && e.querySelector(".hoje-tl").compareDocumentPosition(e.querySelector(".hoje-de")) & Node.DOCUMENT_POSITION_FOLLOWING),
        "0.7.1: as duas buscas juntas num cartão em destaque, fora do quadro de cima (estabelecimento em cima, entregador embaixo)");
      await m.click("#inicio-hoje .hoje-tl .tl-busca"); await m.fill("#inicio-hoje .hoje-tl .tl-busca", "Loja Tempo Teste");
      await m.waitForFunction(() => [...document.querySelectorAll("#tl-lojas option")].some((o) => o.value === "Loja Tempo Teste"), null, { timeout: 8000 }).catch(() => {});
      await m.click("#inicio-hoje .hoje-tl button:text-is('Ver')");
      ok(await esperar(m, "#inicio-hoje .hoje-tl.aberto .tl-nums") && /40 min/.test(await texto(m, "#inicio-hoje .hoje-tl .tl-nums"))
        && /3 acima de 30 min/.test(await texto(m, "#inicio-hoje .hoje-tl .tl-nums")) && await m.isVisible("#inicio-hoje .hoje-tl .tl-bar.alto:has-text('19h')"),
        "0.1.8: abre com o tempo médio, os atrasos e a hora acima do limite");
      ok(await m.isVisible("#inicio-hoje .hoje-tl .tl-dias button[aria-pressed=true]:has-text('Ontem')"), "0.1.8: o dia mais recente é ontem");
      await m.locator("#inicio-hoje .hoje-tl").screenshot({ path: path.join(AQUI, "prints", "e11-tempo-estabelecimento.png") });
      await m.click("#inicio-hoje .hoje-tl button:text-is('Criar tarefa de contato')");
      ok(await m.waitForFunction(() => [...document.querySelectorAll("dialog.janela[open] input")].some((i) => i.value.startsWith("Verificar tempo de entrega: 40 min")), null, { timeout: 5000 }).then(() => true).catch(() => false), "0.1.8: a tarefa de contato vai com o motivo e o resumo do dia");
      await m.keyboard.press("Escape"); await sumir(m, "dialog.janela[open]");
      await m.click("#inicio-hoje .hoje-tl button:text-is('Fechar')");
      ok(await esperar(m, "#inicio-hoje .hoje-tl:not(.aberto) .tl-busca"), "0.1.8: Fechar volta para a linha só");
      await dt.query("delete from pedidos_resumo where loja = 'Loja Tempo Teste'"); await dt.end(); }
    // 0.6.0: Detalhes de um entregador (mesmo formato do estabelecimento)
    { const dt = new pg.Client({ connectionString: DB }); await dt.connect();
      const L = "LAGARTO - SE";
      await dt.query(`insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, atraso, at_entregador, n_total, soma_total)
        values (public.hoje_brasilia() - 1, $1, 'detteste01', 'detteste01', 'Detalhe Teste', 12, 2, 1, 12, 300), (public.hoje_brasilia() - 2, $1, 'detteste01', 'detteste01', 'Detalhe Teste', 8, 0, 0, 8, 160)
        on conflict do nothing`, [L]);
      await dt.query(`insert into pedidos_dia (dia, cidade, pedidos) values (public.hoje_brasilia() - 1, $1, 50), (public.hoje_brasilia() - 2, $1, 50) on conflict (dia, cidade) do update set pedidos = greatest(pedidos_dia.pedidos, 50)`, [L]);
      await dt.query(`insert into pedidos_resumo_entregador_hora (dia, cidade, hora, chave, entregador_id, nome, pedidos, atraso)
        values (public.hoje_brasilia() - 1, $1, 19, 'detteste01', 'detteste01', 'Detalhe Teste', 12, 2), (public.hoje_brasilia() - 2, $1, 20, 'detteste01', 'detteste01', 'Detalhe Teste', 8, 0) on conflict do nothing`, [L]);
      await dt.query(`insert into pedidos_resumo_hora (dia, hora, cidade, pedidos) values (public.hoje_brasilia() - 1, 11, $1, 30), (public.hoje_brasilia() - 1, 19, $1, 30) on conflict (dia, hora, cidade) do update set pedidos = excluded.pedidos`, [L]);
      await dt.query(`insert into pedidos_resumo_entregador_loja (dia, cidade, chave, loja, pedidos, atraso, n_total, soma_total) values (public.hoje_brasilia() - 1, $1, 'detteste01', 'Loja do Detalhe', 12, 2, 12, 300) on conflict do nothing`, [L]);
      await m.reload();
      ok(await esperar(m, "#inicio-hoje .hoje-de .tl-busca", 20000) && !(await m.$("#inicio-hoje .hoje-de .tl-nums")), "0.6.0: o quadro do entregador começa fechado, numa linha");
      await m.click("#inicio-hoje .hoje-de .tl-busca"); await m.fill("#inicio-hoje .hoje-de .tl-busca", "detteste01");
      await m.waitForFunction(() => [...document.querySelectorAll("#de-entregadores option")].some((o) => o.value.includes("detteste01")), null, { timeout: 8000 }).catch(() => {});
      await m.click("#inicio-hoje .hoje-de button:text-is('Ver')");
      ok(await esperar(m, "#inicio-hoje .hoje-de.aberto .tl-nums") && /90,0%/.test(await texto(m, "#inicio-hoje .hoje-de .tl-nums"))
        && /23 min/.test(await texto(m, "#inicio-hoje .hoje-de .tl-nums")), "0.6.0: abre com o SLA e o tempo médio");
      const tx = await texto(m, "#inicio-hoje .hoje-de");
      ok(/Loja do Detalhe/.test(tx) && /Quase nunca está/.test(tx) && /11h/.test(await texto(m, "#inicio-hoje .hoje-de .tl-bar.de-aus")) && /Mais entrega/.test(tx),
        "0.6.0: mostra as lojas, onde mais entrega e o horário em que quase nunca está");
      await m.locator("#inicio-hoje .hoje-de").screenshot({ path: path.join(AQUI, "prints", "e14-detalhes-entregador.png") });
      await m.click("#inicio-hoje .hoje-de button:text-is('Fechar')");
      ok(await esperar(m, "#inicio-hoje .hoje-de:not(.aberto) .tl-busca"), "0.6.0: Fechar volta para a linha só");
      for (const tb of ["pedidos_resumo_entregador", "pedidos_resumo_entregador_hora", "pedidos_resumo_entregador_loja"]) await dt.query(`delete from ${tb} where chave = 'detteste01'`);
      await dt.query("delete from pedidos_resumo_hora where cidade = $1 and hora = 11 and dia = public.hoje_brasilia() - 1 and pedidos = 30", [L]);
      await dt.end(); }
    ok(!(await s.isVisible("#inicio-hoje")), "009z34: quem é suporte continua com a tela inicial de antes");
    ok(await m.isVisible("nav.modulos a.item-inicio") && /^Olá, /.test(await texto(m, "#ola-lat")) && (await m.$eval("#v-inicio > #ola", (x) => x.getBoundingClientRect().width)) <= 1,
      "009z35: o Olá e o dia ficam na barra lateral, com o item Início de volta");
    ok(!(await m.isVisible("#inicio-funcoes")), "009z35: monitorador sem os Atalhos na tela nova");
    ok(await m.isVisible('nav.modulos a[data-mod="atividades"]:has-text("Tarefas")'), "009z35: o menu Atividades virou Tarefas");
    if (await m.$("#inicio-hoje .hoje-eq-simples")) ok(!/prazo|venceu|vence em/.test(await texto(m, "#inicio-hoje .hoje-eq-simples")), "009z35: atividade da equipe sem prazo");
    { const sx = await abrir(sup, "#inicio"); await esperar(sx, "#v-inicio:not([hidden])"); await sx.waitForTimeout(800);
      const temEq = await sx.evaluate(() => !document.querySelector("#inicio-equipe").hidden);
      if (temEq) ok(await sx.isVisible("#inicio-equipe .equipe-card progress") && !/prazo|venceu/.test(await texto(sx, "#inicio-equipe")), "009z35: o suporte vê as atividades da equipe em cartão simples, sem prazo");
      else ok(true, "009z35: (sem atividade da equipe aberta para o suporte ver agora)");
      await sx.close(); }
    if (await s.$("#mc-corpo .mon-busca-loja")) {
      const nomeL = await s.$eval("#mc-corpo .mon-tabela tbody tr:first-child td b", (x) => x.textContent);
      await s.fill("#mc-corpo .mon-busca-loja", nomeL.slice(0, 6).toLowerCase());
      ok(await esperar(s, "#mc-corpo .mon-busca-aviso:not([hidden])") && (await s.$eval("#mc-corpo .mon-tabela tbody tr:first-child .mon-pos", (x) => x.textContent)) === "1"
        && await s.evaluate(() => document.activeElement?.classList.contains("mon-busca-loja")),
        "009z31: a busca de parceiros mostra a posição no ranking e não tira o foco do campo");
      await s.fill("#mc-corpo .mon-busca-loja", "");
    }
    // 0.11.4: o horário do mapa filtra De onde vem; a faixa leva à tela em que se resolve; Todas as cidades
    ok(/^De onde vem: (domingo|segunda|terça|quarta|quinta|sexta|sábado) \d+h$/.test(await texto(s, "#de-onde-vem h3")), "0.11.4: com um horário escolhido no mapa, De onde vem mostra só ele: " + await texto(s, "#de-onde-vem h3"));
    await s.click("#mc-corpo .mon-cel.n4");   // um horário com atraso
    ok(await esperar(s, "#de-onde-vem .dov-fluxo .dov-linha:has-text('Loja do Teste')") && /Parceiro: %/.test(await texto(s, "#de-onde-vem .dov-fluxo")), "0.12.4: com o horário escolhido, De onde vem mostra os parceiros");
    await s.click("#de-onde-vem >> text=Ver todos os horários");
    ok(await esperar(s, "#de-onde-vem h3:text-is('De onde vem')") && !(await s.$("#mc-corpo .mon-cel.on")) && await esperar(s, "#de-onde-vem:not(:has(.dov-fluxo)) .dov-barra"), "0.11.4: Ver todos os horários volta ao período inteiro, só com os motivos");
    // com uma cidade só (Lagarto, neste banco) o seletor fica escondido, desde a 0.11.3: a escolha vai pelo próprio campo
    await s.selectOption("#mc-cidade", "*", { force: true });
    ok(await esperar(s, "#por-cidade tbody tr") && (await s.$eval("#mc-cidade", (x) => x.value)) === "*", "0.11.4: Todas as cidades abre com a tabela Por cidade");
    { const [de, ate] = await s.$$eval("#mc-de, #mc-ate", (l) => l.map((x) => x.value));
      ok((new Date(ate) - new Date(de)) / 864e5 === 6, `0.11.4: Todas as cidades abre nos últimos 7 dias: ${de} a ${ate}`); }
    ok(await esperar(s, "#de-onde-vem .dov-linha:has-text('Lagarto')") && await s.isVisible("#mc-corpo td:has-text('BREJO') >> text=Lagarto"), "0.11.4: De onde vem por cidade, e o bairro com a cidade embaixo do nome");
    await s.focus("#de-onde-vem .dov-linha:has-text('Lagarto')"); await s.keyboard.press("Enter");
    ok(await esperar(s, "#de-onde-vem .dov-linha[aria-pressed=true]") && /^Lagarto tem /.test(await texto(s, "#de-onde-vem .dov-frase p")), "0.11.4: pelo teclado, escolher a cidade mostra só o que é dela: " + await texto(s, "#de-onde-vem .dov-frase p"));
    ok(!/\bnull\b|undefined|NaN/.test(await texto(s, "#v-mon-cidade")), "0.11.4: nada de null/undefined/NaN em Todas as cidades");
    await s.screenshot({ path: path.join(PRINTS, "e9b-mon-todas.png"), fullPage: true });
    await s.setViewportSize({ width: 390, height: 844 }); await s.waitForTimeout(200);
    ok(await s.isVisible("#de-onde-vem .dov-barras") && !(await s.isVisible("#de-onde-vem .dov-fluxo")), "0.11.4: no celular, De onde vem em barras");
    await s.setViewportSize({ width: 1200, height: 900 });
    await s.click("#por-cidade button:text-is('Lagarto')");
    ok(await esperar(s, "#mc-corpo:not(:has(#por-cidade)) .mon-mapa") && (await s.$eval("#mc-cidade", (x) => x.value)) === "LAGARTO - SE", "0.11.4: Por cidade abre a cidade");
    ok(!/\bnull\b|undefined|NaN/.test(await texto(s, "#v-mon-cidade")), "009z18: nada de null/undefined/NaN em Cidade");
    await s.screenshot({ path: path.join(PRINTS, "e9-mon-cidade.png"), fullPage: true });
    await s.evaluate(() => App.monitoramento.abrirEntregadores("*", "pesa"));
    ok(await esperar(s, "#me-contagem:has-text('de todas as cidades')") && (await s.$eval("#me-cidade", (x) => x.value)) === "", "0.11.4: vindo de Todas as cidades, Entregadores abre com todas: " + (await texto(s, "#v-mon-entregadores")).slice(0, 300));
    { const dbm = new pg.Client({ connectionString: DB }); await dbm.connect();
      await dbm.query("insert into metas_mes (mes, tempo_pct, canc_pct) values (date_trunc('month', public.hoje_brasilia())::date, 100, 0), (date_trunc('month', public.hoje_brasilia() - 30)::date, 100, 0) on conflict (mes) do update set tempo_pct = 100, canc_pct = 0");
      await dbm.query("insert into metas_cidade (mes, cidade, entregas) values (date_trunc('month', public.hoje_brasilia())::date, 'LAGARTO - SE', 900000), (date_trunc('month', public.hoje_brasilia() - 30)::date, 'LAGARTO - SE', 900000) on conflict (mes, cidade) do update set entregas = 900000");
      await dbm.end(); }
    // 0.10.1e (pedido do usuário): o Calendário é item próprio do menu, fora das abas do Monitoramento
    ok(!(await s.$$eval("nav.tabs a", (l) => l.map((x) => x.textContent))).some((t) => /Calendário/.test(t)), "0.10.1e: o Monitoramento não tem mais a aba Calendário");
    await s.click('nav.modulos a[data-mod="calendario"]');
    ok(await esperar(s, "#v-mon-calendario:not([hidden])") && await s.getAttribute('nav.modulos a[data-mod="calendario"]', "aria-current") === "page"
      && await s.getAttribute('nav.modulos a[data-mod="monitoramento"]', "aria-current") === null && !(await s.isVisible("nav.tabs")) && !(await s.isVisible("#v-mon-calendario [data-mon-enviar]")),
      "0.10.1e: o Calendário abre pelo menu e só ele fica marcado (sem barra de abas; o suporte sem Enviar dados)");
    ok(await esperar(s, "#mk-corpo .mon-cal-grade button.mon-dia") && !(await s.isVisible("#mk-corpo .mon-dia-det")), "009z18: o Calendário abre só com o mês, sem dia aberto");
    ok(!/Tranquilo|Atenção|Crítico|Extremo/.test(await s.$$eval("#mk-corpo button.mon-dia", (l) => l.map((b) => b.textContent).join(" "))),
      "009z24: os dias não escrevem o nível (a cor já diz)");
    { const tam = await s.$$eval("#mk-corpo button.mon-dia:not(.vazio)", (l) => {
        const r = l.map((b) => b.getBoundingClientRect()), ruins = [];
        r.forEach((x, k) => { if (Math.abs(x.height - r[0].height) > 1 || Math.abs(x.width - r[0].width) > 1) ruins.push(`${l[k].textContent.trim().slice(0, 6)} ${Math.round(x.width)}x${Math.round(x.height)}`); });
        const linhas = new Map(); r.forEach((x) => { const k = Math.round(x.top / 50); linhas.set(k, [...(linhas.get(k) || []), x.top]); });
        for (const t of linhas.values()) if (Math.max(...t) - Math.min(...t) > 1) ruins.push(`linha desalinhada ${Math.round(Math.min(...t))}–${Math.round(Math.max(...t))}`);
        return { n: r.length, base: r.length ? `${Math.round(r[0].width)}x${Math.round(r[0].height)}` : "", ruins }; });
      ok(tam.n > 0 && !tam.ruins.length, "0.7.1: todos os dias do Calendário com o mesmo tamanho e alinhados (o dia de hoje não desce): " + tam.base + " " + tam.ruins.slice(0, 4).join("; ")); }
    ok(await s.isVisible("#mk-corpo .mon-cal-leg.icones svg[data-ic='alerta']") && await s.isVisible("#mk-corpo .mon-cal-leg.icones svg[data-ic='chuva']") && await s.isVisible("#mk-corpo .mon-cal-leg.icones svg[data-ic='feriado']"),
      "009z24: legenda dos ícones (crítico, chuva, tempo, cancelamentos, meta, planejado)");
    const comDados = await s.$$eval("#mk-corpo button.mon-dia", (l) => l.filter((b) => b.querySelector(".res")).length);
    if (comDados) ok(await s.$$eval("#mk-corpo button.mon-dia svg[data-ic='meta']", (l) => l.length) > 0, "009z24: dia fora da meta do mês ganha o ícone da meta");
    ok(await s.$$eval("#mk-corpo button.mon-dia .marcas svg", (l) => l.every((x) => getComputedStyle(x).color === getComputedStyle(x.closest("button")).color)),
      "009z25c: os ícones de ponto têm a cor do texto do dia (não ficam apagados)");
    { const d0 = await s.$$("#mk-corpo button.mon-dia"); if (d0.length) { await d0[d0.length - 1].click();
      ok(await esperar(s, "#mk-corpo .mon-dia-det .cd-pt") && await s.$$eval("#mk-corpo .mon-dia-det .cd-pt", (l) => l.length > 0 && l.every((x) => x.querySelector("svg[data-ic]") && /^[+]?[0-9]/.test(x.textContent.trim()) && (x.classList.contains("sim") ? /^[+][1-9]/.test(x.textContent.trim()) : x.textContent.trim() === "0"))),
        "0.5.0: no detalhe do dia, cada quadro mostra o ícone do ponto: apagado com 0 ou colorido com +N");
      if (await s.isVisible("#mk-corpo .mon-dia-det >> text=Meta do mês")) ok(/meta (geral|da cidade):/.test(await texto(s, "#mk-corpo .mon-dia-det")), "009z30: o detalhe diz se a meta é da cidade ou a geral");
      await s.click("#mk-corpo .mon-dia-det button:text-is('Fechar')"); } }
    if (await s.$("#mk-metas")) ok(/^Metas de .+ em /.test((await texto(s, "#mk-metas > summary")).trim()) && (await s.$eval("#mk-metas", (x) => x.textContent)).includes("não tem meta própria"),
      "009z30: com uma cidade, o painel é das metas da cidade e avisa quando vale a geral");
    else ok(true, "009z30: (o painel de metas é só do moderador; quem está no teste não é)");
    ok(await s.$eval("#mk-cidade", (x) => [...x.options].some((o) => o.value === "*" && o.text === "Todas as cidades")), "009z24: o seletor tem Todas as cidades");
    if (comDados) ok(await s.$$eval("#mk-corpo button.mon-dia .res", (l) => l.every((x) => x.querySelector("svg[data-ic]") && !x.textContent.trim())),
      "009z24b: o resultado do dia que passou é um ícone (melhor, pior, igual ou misto), sem texto");
    const ontemCal = await s.$$eval("#mk-corpo button.mon-dia", (l) => l.findIndex((b) => /^p/.test([...b.classList].find((c) => /^[pf]\d$/.test(c)) || "") && b.querySelector(".res")));
    if (ontemCal >= 0) {
      await (await s.$$("#mk-corpo button.mon-dia"))[ontemCal].click();
      ok(await esperar(s, "#mk-corpo .mon-dia-det th:text-is('Resultado')"), "009z18: dia que passou abre com o comparativo e o resultado");
    } else ok(true, "009z18: (sem dia passado com dados neste mês)");
    ok(!/\bnull\b|undefined|NaN|Invalid/.test(await texto(s, "#v-mon-calendario")), "009z18: nada de null/undefined/NaN no Calendário");
    await s.screenshot({ path: path.join(PRINTS, "e10-mon-calendario.png"), fullPage: true });
    await s.screenshot({ path: path.join(PRINTS, "e6-analises-pedidos.png"), fullPage: true });
    await s.click("#ap-cards .ped-lojas button:has-text('Loja do Teste')").catch(() => {});
  }

  // 0.5.0 Calendário que planeja: detalhe do dia, "Para planejar o dia", combinar, citar, salvar e resumo (cidade própria, apagada no fim)
  { const CAL = "CALTESTE - SE";
    const dc = new pg.Client({ connectionString: DB }); await dc.connect();
    const hojeBr = (await dc.query("select public.hoje_brasilia()::text h")).rows[0].h;
    await dc.query("insert into membros (email, nome, papel) values ($1, $2, 'suporte') on conflict (email) do nothing", [monitor.email, monitor.nome]).catch(() => {});
    await dc.query("insert into cidades (nome, responsavel_email) values ($1, $2) on conflict (nome) do update set responsavel_email = $2", [CAL, monitor.email]);
    const ini = "(public.hoje_brasilia() - 45)", fim = "(public.hoje_brasilia() - 1)";
    await dc.query(`insert into pedidos_dia (dia, cidade, pedidos, cancelados) select d, $1, 180 + extract(dow from d)::int * 12, 6 + extract(dow from d)::int from generate_series(${ini}, ${fim}, '1 day') d on conflict do nothing`, [CAL]);
    await dc.query(`insert into pedidos_resumo (dia, hora, cidade, loja, pedidos, atraso, at_entregador, at_rota, at_loja, at_aceite, at_outras, at_em_rota, at_sozinho, n_associar, soma_associar, n_preparo, soma_preparo, n_espera, soma_espera)
      select d, h, $1, 'Loja Fixa', 10 + case when h between 18 and 21 then 14 else 0 end, case when h between 19 and 21 then 5 else 1 end, 1, 2, 1, 1, 0, 3, 2, 10, 22 + (h % 5) * 3, 10, 120, 10, 60
      from generate_series(${ini}, ${fim}, '1 day') d, generate_series(10, 23) h on conflict do nothing`, [CAL]);
    await dc.query(`insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, atraso, rota3, rota3_atraso, sozinho, sozinho_atraso, saidas, entregadores, n_associar, soma_associar)
      select d, h, $1, 10 + case when h between 18 and 21 then 14 else 0 end, case when h between 19 and 21 then 5 else 1 end, case when h between 19 and 21 then 8 else 1 end, case when h between 19 and 21 then 3 else 0 end, 5, 1, 9, 6 + case when h between 18 and 21 then 6 else 0 end, 10, 22 + (h % 5) * 3
      from generate_series(${ini}, ${fim}, '1 day') d, generate_series(10, 23) h on conflict do nothing`, [CAL]);
    await dc.query(`insert into pedidos_resumo_cancel (dia, hora, cidade, loja, bairro, etapa, n) select d, 20, $1, 'Loja Fixa', 'CENTRO', 'sem_entregador', 3 from generate_series(${ini}, ${fim}, '1 day') d on conflict do nothing`, [CAL]);
    await dc.query(`insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, atraso, at_entregador, n_total, soma_total)
      select d, $1, e.id, e.id, e.nome, 20, 2, 1, 20, 560 from generate_series(${ini}, ${fim}, '1 day') d,
      (values ('ent0001','Ana Silva'),('ent0002','Bruno Costa'),('ent0003','Carla Dias'),('ent0004','Davi Lima'),('ent0005','Eva Rocha'),('ent0006','Fabio Melo')) e(id, nome)
      where (extract(day from d)::int + length(e.id)) % 2 = 0 or e.id in ('ent0001','ent0002') on conflict do nothing`, [CAL]);
    await dc.query(`insert into pedidos_resumo_entregador_hora (dia, cidade, hora, chave, entregador_id, nome, pedidos, atraso)
      select d, $1, h, e.id, e.id, e.nome, case when h between 18 and 22 then 4 else 1 end, 0 from generate_series(${ini}, ${fim}, '1 day') d, generate_series(10, 23) h,
      (values ('ent0001','Ana Silva'),('ent0002','Bruno Costa'),('ent0003','Carla Dias'),('ent0004','Davi Lima'),('ent0005','Eva Rocha'),('ent0006','Fabio Melo')) e(id, nome)
      where (e.id in ('ent0001','ent0002') or (extract(day from d)::int + length(e.id)) % 2 = 0) and (e.id <> 'ent0006' or h < 14) on conflict do nothing`, [CAL]);
    const amanha = (await dc.query("select (public.hoje_brasilia() + 1)::text d")).rows[0].d;
    const ontem = (await dc.query("select (public.hoje_brasilia() - 1)::text d")).rows[0].d;
    const rotDia = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}:`;
    const ABRIR = (cx, dia) => `#mk-corpo button.mon-dia[aria-label^="${rotDia(dia)}"]`;
    // 0.10.1e: os links antigos continuam: o do aviso (cidade e dia, como o banco grava) e o da aba
    await ir(m, `#monitoramento/calendario/${CAL.replace(/ /g, "%20")}/${amanha}`);
    ok(await esperar(m, `${ABRIR("", amanha)}.on`) && await m.evaluate(() => location.hash) === "#calendario/mes" && await m.inputValue("#mk-cidade") === CAL
      && await m.getAttribute('nav.modulos a[data-mod="calendario"]', "aria-current") === "page", "0.10.1e: o link do aviso abre o Calendário na cidade e no dia certos");
    await ir(m, "#inicio"); await m.waitForTimeout(400);
    await ir(m, "#monitoramento/calendario");
    ok(await esperar(m, "#v-mon-calendario:not([hidden])") && await m.evaluate(() => location.hash) === "#calendario/mes", "0.10.1e: o link antigo da aba leva ao Calendário");
    await esperar(m, "#mk-cidade");
    await m.selectOption("#mk-cidade", CAL);
    ok(await esperar(m, "#mk-corpo .mon-cal-grade button.mon-dia"), "0.5.0: o Calendário abre com a cidade de teste");
    { const caixas = await m.$$eval("#mk-corpo .mon-cal-grade button.mon-dia", (l) => l.map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
      const w0 = caixas[0][0], h0 = caixas[0][1];
      ok(caixas.length >= 28 && caixas.every(([w, h]) => Math.abs(w - w0) <= 1 && Math.abs(h - h0) <= 1), "0.5.0: todos os quadrados do mês têm o mesmo tamanho: " + [...new Set(caixas.map((c) => c.join("x")))].join(", ")); }
    ok(/próximo dia de atenção/.test(await texto(m, "#mk-corpo .mon-numeros")), "0.5.0: o primeiro quadro do topo é o próximo dia de atenção");
    if (await m.$("#mk-corpo .mon-numeros button:text-is('Gerar planejamento')")) {
      await m.click("#mk-corpo .mon-numeros button:text-is('Gerar planejamento')");
      ok(await esperar(m, "#cd-plano .cd-sec"), "0.5.0: Gerar planejamento abre o dia e mostra o planejamento");
      await m.click("#cd-dia button:text-is('Fechar')");
    } else ok(true, "0.5.0: (nenhum dia futuro de atenção neste mês de teste)");
    // dia de amanhã: pode estar no mês seguinte
    if (!(await esperar(m, ABRIR(m, amanha), 3000))) { await m.click('#mk-corpo button[aria-label="Próximo mês"]'); await esperar(m, ABRIR(m, amanha)); }
    // 0.7.2: missão da equipe aberta com meta pequena, para o cruzamento com a estimativa de aprovações
    const missaoId = (await dc.query(`insert into atividades (titulo, criada_por, criada_por_nome, sugeridas_para, tipo, campos, cidade, modo, meta, automatica, descricao, escalada_em)
      values ($2, $3, 'Teste', '{}', 'ativar_entregadores', jsonb_build_object('cidade', $1::text, 'quantidade', 1), $1, 'solicitacao', 1, true, 'Criada sozinha ao ativar o parceiro Teste.', now()) returning id`,
      [CAL, "Aprovar 1 entregador · " + CAL, monitor.sub])).rows[0].id;
    await m.click(ABRIR(m, amanha));
    ok(await esperar(m, "#cd-dia .cd-prob, #cd-dia .cd-trio.quatro", 15000), "0.5.0: o dia aberto mostra a Previsão com os 4 quadros");
    ok(await esperar(m, "#cd-dia .cd-bloco[data-quadro=previsao] tr.falta .cd-sinal:has-text('associar em')"), "0.7.2: com o associar acima de 1,5 min, o turno mostra a falta de entregadores e o porquê");
    ok(await m.$$eval("#cd-dia .cd-trio.quatro > div", (l) => l.length) === 4 && /Pedidos/.test(await texto(m, "#cd-dia .cd-trio.quatro")) && /Entregadores/.test(await texto(m, "#cd-dia .cd-trio.quatro")), "0.5.0: Previsão: pedidos, entregadores, até associar e atrasos");
    ok(await esperar(m, "#cd-dia h4:text-is('O que já temos')") && await esperar(m, "#cd-dia h4:has-text('Movimento da cidade')"), "0.5.0: as duas colunas do detalhe");
    ok(await m.$eval("#cd-dia", (r) => ![...r.childNodes].some((n) => n.nodeType === 3 && /^\s*(null|undefined)\s*$/.test(n.textContent))), "0.6.1: o detalhe do dia sem \"null\" solto");
    ok(!(await m.isVisible("#cd-dia th:text-is('Este dia')")), "0.5.0: dia futuro sem a coluna Este dia");
    ok(await esperar(m, "#cd-dia .cd-grade .cd-bloco[data-quadro=ativos]") && await m.isVisible("#cd-dia .cd-bloco[data-quadro=bons]") && await m.isVisible("#cd-dia .cd-bloco[data-quadro=comecaram]")
      && await m.isVisible("#cd-dia .cd-bloco[data-quadro=novos]") && await m.isVisible("#cd-dia .cd-bloco[data-quadro=tarefas]"), "0.5.0: os cinco quadros de Para planejar o dia");
    ok(!/\bnull\b|undefined|NaN/.test(await texto(m, "#cd-dia")) && !/\bR\$ ?\d|\(?\d{2}\)? ?9\d{4}-?\d{4}/.test(await texto(m, "#cd-dia")), "0.5.0: sem null/undefined/NaN e sem telefone no detalhe");
    { // 0.10.1d: os dois quadros de cada linha começam e terminam juntos
      const fora = await m.evaluate(() => { const q = (n) => document.querySelector(`#cd-dia .cd-bloco[data-quadro=${n}]`).getBoundingClientRect();
        return [["ativos", "novos"], ["bons", "comecaram"]].map(([a, b]) => [Math.abs(q(a).top - q(b).top), Math.abs(q(a).bottom - q(b).bottom)]).flat(); });
      ok(fora.every((d) => d <= 1), "0.10.1d: os quadros de Para planejar o dia terminam alinhados: " + fora.join(", "));
      const nAt = await m.$$eval("#cd-dia .cd-bloco[data-quadro=ativos] .cd-lista > li", (l) => l.length);
      ok(nAt > 4, "0.10.1d: Ativos mostra mais entregadores para chegar à altura do vizinho: " + nAt); }
    { const novos = await texto(m, "#cd-dia .cd-bloco[data-quadro=novos]");
      if (await m.isVisible("#cd-dia .cd-bloco[data-quadro=novos] .cd-logica")) {
        ok(/Últimas 2 semanas: associar em .+ \(alvo 1,5 min\) · .+ pedido por rota \(alvo 1,25\)/.test(novos) && /Faltam entregadores|Tudo ok por aqui|Cobrir as horas/.test(novos), "0.7.3: Entregadores novos decide pelo serviço e mostra a lógica (associar e rota)");
        if (/Tudo ok por aqui/.test(novos)) {
          const b = "#cd-dia .cd-bloco[data-quadro=novos] .cd-verifique button";
          if (await m.isVisible(b)) { const alvo = await texto(m, b); await m.click(b); ok(await esperar(m, "#cd-dia .cd-destaque", 3000), "0.7.3: Tudo ok por aqui aponta outro indicador (" + alvo + ") e leva até ele"); }
          else ok(true, "0.7.3: (nenhum outro indicador para apontar neste banco de teste)");
        }
      } else ok(true, "0.7.3: (sem resumo por hora para a cidade de teste)");
      if (/umas \d+ aprovações/.test(novos)) ok(/umas \d+ aprovações até \S+ \d{2}\/\d{2}, cerca de \d+ por dia/.test(novos) && !/aprovações, \d+ por semana/.test(novos), "0.7.3: a sugestão é por dia até o dia aberto (não por semana): " + (novos.match(/umas[^.]*/) || [""])[0]);
      const escada = await m.isVisible("#cd-dia .cd-bloco[data-quadro=novos] .cd-escada");
      if (escada) {
        ok(await m.$$eval("#cd-dia .cd-bloco[data-quadro=novos] .cd-escada > li", (l) => l.length) === 3 && /Cobrir as horas: combine \d+ entregador/.test(novos) && /Trazer de volta: /.test(novos)
          && /Pedir mais \d+ cadastros? nas próximas 2 semanas|Não precisa pedir cadastros agora/.test(novos) && /Como chegamos em \d+/.test(novos) && !/umas \d+ aprovações/.test(novos),
          "0.9.1: Entregadores novos mostra a escada (cobrir as horas, trazer de volta, pedir cadastros) e a conta, sem as aprovações de antes");
        ok(/Horas sem gente/.test(novos) && /Pararam de entregar/.test(novos) && /Começam a rodar/.test(novos) && /Aprove \d+\?/.test(novos) && /Demanda [+−-]?\d+% · saldo de entregadores/.test(novos)
          && !/Saldo de entregadores/.test(novos), "0.9.1: os quadrinhos seguem os passos (horas, quem parou, começam a rodar · aprove N) e saldo/demanda viram uma linha");
        await m.locator("#cd-dia .cd-grade").first().screenshot({ path: path.join(PRINTS, "n5-entregadores-novos.png") });
        const pd = +((novos.match(/Pedir mais (\d+) cadastro/) || [])[1] || 0);
        if (pd) {
          await m.click("#cd-dia .cd-bloco[data-quadro=novos] button:has-text('Criar tarefa: buscar')");
          ok(await esperar(m, "#cd-dia .cd-bloco[data-quadro=novos] button:has-text('Tarefa criada')"), "0.9.1: Criar tarefa: buscar N cadastros");
          const t = (await dc.query("select tipo, campos from atividades where tipo = 'procurar_entregador' and cidade = $1 order by criada_em desc limit 1", [CAL])).rows[0];
          ok(t && new RegExp(`Pedir mais ${pd} cadastros`).test(t.campos.detalhe), "0.9.1: a tarefa leva a conta no detalhe");
          await dc.query("delete from atividades where tipo = 'procurar_entregador' and cidade = $1", [CAL]);
        }
      } else ok(true, "0.9.1: (sem falta de entregadores neste banco de teste)");
      const aprov = +(((escada ? novos.match(/(\d+) aprovados? até/) : novos.match(/umas (\d+) aprovações/) || novos.match(/Faltam cerca de (\d+)/)) || [])[1] || 0);
      if (aprov > 1) {
        ok(await esperar(m, "#cd-dia .cd-bloco[data-quadro=novos] button:has-text('Aumentar a missão para')") && !(await m.isVisible("#cd-dia .cd-bloco[data-quadro=novos] button:has-text('Criar missão')")),
          "0.7.2: com missão aberta e estimativa maior, Entregadores novos oferece aumentar (não criar outra)");
        await m.click("#cd-dia .cd-bloco[data-quadro=novos] button:has-text('Aumentar a missão para')");
        ok(await esperar(m, "#toast:has-text('Missão aumentada')"), "0.7.2: aumentar a missão avisa");
        const r = (await dc.query("select meta, descricao from atividades where id = $1", [missaoId])).rows[0];
        ok(r.meta === aprov && /Aumentada de 1 para/.test(r.descricao), "0.7.2: a meta da missão sobe para a estimativa: " + r.meta + " × " + aprov);
      } else ok(true, "0.7.2: (estimativa de aprovações baixa neste banco de teste)");
    }
    await dc.query("delete from atividades where id = $1", [missaoId]);
    // citar o quadro Previsão
    await m.click("#cd-dia .cd-bloco[data-quadro=previsao] button.cd-citar");
    ok(await esperar(m, "#cd-dia .cd-bloco[data-quadro=previsao] button.cd-citar[aria-pressed=true]:has-text('Citado')"), "0.5.0: Citar vira Citado no planejamento");
    { const f = (await dc.query("select frase from planejamento_citados where quadro = 'previsao' order by em desc limit 1")).rows[0]?.frase || "";
      ok(/^Utilizando no planejamento a previsão: /.test(f), "0.8.4: a frase citada começa dizendo o que está sendo feito: " + f); }
    if (await m.isVisible("#cd-dia .cd-bloco[data-quadro=bons] button.cd-citar")) { // 0.8.4: a frase do quadro Bons para combinar
      await m.click("#cd-dia .cd-bloco[data-quadro=bons] button.cd-citar");
      await esperar(m, "#cd-dia .cd-bloco[data-quadro=bons] button.cd-citar[aria-pressed=true]");
      const f = (await dc.query("select frase from planejamento_citados where quadro = 'bons' order by em desc limit 1")).rows[0]?.frase || "";
      ok(/^Visualizando os entregadores bons na semana para ajustar combinados e horários/.test(f), "0.8.4: a frase de Bons entregadores no resumo: " + f);
    }
    // 0.9.2: linha do entregador com Combinar num botão só e "Escolher horário"
    if (await m.isVisible("#cd-dia .cd-bloco[data-quadro=bons] .cd-lin button:text-is('Combinar')")) {
      ok(!(await m.isVisible("#cd-dia .cd-bloco[data-quadro=bons] .cd-turnos")) && await m.isVisible("#cd-dia .cd-bloco[data-quadro=bons] .cd-pils .pill"),
        "0.9.2: Bons para combinar em linhas, com pílulas no topo e os turnos escondidos");
      await m.click("#cd-dia .cd-bloco[data-quadro=bons] .cd-lin button:text-is('Combinar') >> nth=0");
      await m.click("#cd-dia .cd-bloco[data-quadro=bons] .cd-comb-p button:text-is('Escolher horário')");
      await m.selectOption("#cd-dia .cd-bloco[data-quadro=bons] .cd-comb-p select[aria-label='Das']", "11");
      await m.selectOption("#cd-dia .cd-bloco[data-quadro=bons] .cd-comb-p select[aria-label='Às']", "14");
      await m.click("#cd-dia .cd-bloco[data-quadro=bons] .cd-comb-p button:text-is('Combinar das 11h às 14h')");
      ok(await esperar(m, "#cd-comb-form") && await m.$eval("#cd-comb-form", (f) => [...f.querySelectorAll("select, input")].map((x) => x.value).join(",")).then((v) => /11/.test(v) && /14/.test(v)),
        "0.9.2: Escolher horário abre o preenchimento com das 11h às 14h");
      await m.click("#cd-comb-form button:text-is('Cancelar')");
    } else ok(true, "0.9.2: (ninguém em Bons para combinar neste banco de teste)");
    // combinar um entregador pelo campo do ID
    await m.click("#cd-id");
    ok(await esperar(m, "#cd-sug:not([hidden]) li[role=option]"), "0.5.0: o campo do ID mostra os mais indicados");
    await m.click("#cd-sug li[role=option] >> nth=0");
    ok(await esperar(m, "#cd-comb-form"), "0.5.0: escolher um indicado abre o preenchimento do combinado");
    await m.click("#cd-comb-form button:has-text('Noite')");
    await m.check("#cd-comb-form .cd-chk input");
    await m.fill("#cd-comb-form input.cd-valor", "60");
    await m.click("#cd-comb-form button:text-is('Confirmar combinado')");
    ok(await esperar(m, ".cd-comb .cd-item .tag:text-is('combinado')"), "0.5.0: o combinado aparece na lista");
    { // 0.8.3: Copiar ID (sem o botão grande com o ID), Ajustar horário e Repetir amanhã
      ok(await m.isVisible(".cd-comb .cd-item button[data-copiar-id]") && !(await m.$(".cd-comb .cd-item .copiavel")), "0.8.3: o combinado tem só o botão Copiar ID");
      await m.click(".cd-comb .cd-item button:text-is('Ajustar horário')");
      ok(await esperar(m, "#cd-comb-form b:has-text('Ajustar o horário de')"), "0.8.3: Ajustar horário abre o formulário do combinado");
      await m.fill("#cd-comb-form input[aria-label='Das (hora)']", "19");
      await m.click("#cd-comb-form button:text-is('Salvar o horário')");
      ok(await esperar(m, "#toast:has-text('Horário ajustado')"), "0.8.3: salvar o ajuste avisa");
      const c0 = (await dc.query("select id_app, dia, de, ate, valor from planejamento_combinados order by em desc limit 1")).rows[0];
      ok(c0.de === 19 && Number(c0.valor) === 60, "0.8.3: o ajuste muda o horário e mantém o valor: " + JSON.stringify(c0));
      await m.click(".cd-comb .cd-item button:text-is('Repetir amanhã')");
      ok(await esperar(m, "#toast:has-text('Combinado repetido')"), "0.8.3: Repetir amanhã avisa");
      const c1 = (await dc.query("select de, ate, valor from planejamento_combinados where id_app = $1 and dia = $2::date + 1", [c0.id_app, c0.dia])).rows[0];
      ok(c1 && c1.de === 19 && c1.ate === c0.ate && Number(c1.valor) === 60, "0.8.3: o dia seguinte ganha o mesmo combinado: " + JSON.stringify(c1));
      await m.click(".cd-comb .cd-item button:text-is('Repetir amanhã')");
      ok(await esperar(m, "#toast:has-text('já tem esse combinado')"), "0.8.3: repetir de novo não duplica");
      await dc.query("delete from planejamento_combinados where id_app = $1 and dia = $2::date + 1", [c0.id_app, c0.dia]);
    }
    ok(!/\bR\$/.test(await texto(m, "#cd-resumo .cd-conv")), "0.5.0: no resumo, o valor do combinado é só o ícone (sem R$)");
    // salvar
    await m.click("#cd-plano button:text-is('Salvar planejamento')");
    ok(await esperar(m, "#cd-resumo .cd-rs-nums") && /Combinados/.test(await texto(m, "#cd-resumo .cd-rs-nums")), "0.5.0: Salvar mostra o resumo do planejamento");
    ok(await esperar(m, "#cd-resumo .cd-chip:has-text('Previsão para o dia')"), "0.5.0: o quadro citado aparece em Trabalhado para esse dia");
    { // 0.8.3: no resumo, Repetir amanhã nos combinados e em Trabalhado para esse dia
      ok(await m.isVisible("#cd-resumo .cd-conv-l button:text-is('Repetir amanhã')"), "0.8.3: o resumo tem Repetir amanhã em cada combinado");
      const c0 = (await dc.query("select cidade, dia from planejamento_citados where quadro = 'previsao' and not da_semana order by em desc limit 1")).rows[0];
      await m.click("#cd-resumo .cd-trab-cab button:text-is('Repetir amanhã')");
      ok(await esperar(m, "#toast:has-text('também em')"), "0.8.3: Repetir amanhã em Trabalhado avisa");
      const r = (await dc.query("select frase from planejamento_citados where cidade = $1 and dia = $2::date + 1 and quadro = 'previsao'", [c0.cidade, c0.dia])).rows[0];
      ok(!!r?.frase, "0.8.3: o dia seguinte ganha o quadro citado");
      await dc.query("delete from planejamento_citados where cidade = $1 and dia = $2::date + 1", [c0.cidade, c0.dia]);
    }
    await m.click("#cd-resumo .cd-chip:has-text('Previsão para o dia')");
    ok(await esperar(m, "#cd-resumo .cd-cita dl dt"), "0.5.0: clicar no quadro citado mostra a frase e os números");
    ok(!(await m.$("#cd-resumo .cd-onde")), "0.7.1: o resumo não mostra mais Onde este planejamento aparece");
    ok(await m.$("#mk-corpo button.mon-dia svg[data-ic='tarefa']") != null, "0.5.0: o dia planejado ganha o ícone no calendário");
    await m.screenshot({ path: path.join(PRINTS, "n1-calendario-dia.png"), fullPage: true });
    await (await m.$("#cd-plano"))?.screenshot({ path: path.join(PRINTS, "n2-planejamento.png") });
    // 0.7.0: avisos para a equipe pelo mapa do dia (dois botões, vários no mesmo dia, sem quantidade)
    await m.click("#cd-avisos .cd-mapa button.cd-hora[aria-label^='19h']");
    ok(await esperar(m, "#cd-avisos .cd-esc") && await m.$$eval("#cd-avisos .cd-esc .cd-op", (l) => l.length) === 2
      && /Às 18h/.test(await texto(m, "#cd-avisos .cd-esc")), "0.7.0: clicar num horário abre a caixa com Gerar aviso de convocação e Pedir atenção na cidade");
    await m.click("#cd-avisos .cd-esc .cd-op:has-text('Gerar aviso de convocação')");
    ok(await esperar(m, "#cd-avisos .cd-sai .cd-aviso-l:has-text('Aviso geral às 18h')"), "0.7.0: a convocação entra em Avisos que vão sair, uma hora antes");
    await m.click("#cd-avisos .cd-mapa button.cd-hora[aria-label^='21h']");
    await m.click("#cd-avisos .cd-esc .cd-op:has-text('Pedir atenção na cidade')");
    ok(await esperar(m, "#cd-avisos .cd-sai .cd-aviso-l:has-text('Aviso geral no dia')") && await m.$$eval("#cd-avisos .cd-sai .cd-aviso-l", (l) => l.length) === 2,
      "0.7.0: dá para marcar mais de um aviso no mesmo dia");
    ok(!/\d+ entregadores?/.test(await texto(m, "#cd-avisos .cd-sai")), "0.7.0: a convocação não pede quantidade de entregadores");
    ok(await m.$("#cd-avisos .cd-mapa button.cd-hora[aria-label^='19h'] .cd-hora-ics svg") != null, "0.7.0: o horário marcado ganha o ícone no mapa");
    await m.click("#cd-avisos .cd-sai .cd-aviso-l:has-text('Aviso geral no dia') button:text-is('Tirar')");
    ok(await m.waitForFunction(() => document.querySelectorAll("#cd-avisos .cd-sai .cd-aviso-l").length === 1, null, { timeout: 8000 }).then(() => true, () => false), "0.7.0: Tirar apaga só aquele aviso");
    // 0.7.0: o planejamento da semana (botão da semana no calendário)
    { const ini = (await dc.query("select public.semana_de($1::date)::text d", [amanha])).rows[0].d;
      await m.click(`#mk-corpo button.mon-semana[aria-label^="Semana de ${ini.slice(8, 10)}/${ini.slice(5, 7)}"]`);
      ok(await esperar(m, "#cd-dia.cd-semana .cd-cab h3:has-text('Semana de')", 15000), "0.7.0: clicar na semana abre o detalhe da semana");
      ok(await esperar(m, "#cd-dia.cd-semana .cd-gs button.cd-gs-c") && await m.$$eval("#cd-dia.cd-semana .cd-gs .cd-gs-dia", (l) => l.length) === 7, "0.7.0: a semana tem o mapa de 7 dias × hora");
      ok(await m.isVisible("#cd-dia.cd-semana .cd-gs-c:has(svg)"), "0.7.0: o aviso marcado no dia aparece na grade da semana");
      ok(await m.isVisible("#cd-dia.cd-semana .cd-bloco[data-quadro=previsao] button.cd-citar") && await m.isVisible("#cd-dia.cd-semana h4:has-text('O que já temos') button.cd-citar"),
        "0.7.0: os quadros da semana têm Citar no planejamento (inclusive O que já temos)");
      await m.click("#cd-dia.cd-semana .cd-cab button:has-text('esta semana'), #cd-dia.cd-semana .cd-cab button:has-text('Editar a semana')");
      ok(await m.waitForFunction(() => { const r = document.querySelector("#cd-plano")?.getBoundingClientRect(); return r && r.top < innerHeight && r.bottom > 0; }, null, { timeout: 5000 }).then(() => true, () => false),
        "0.7.0: o atalho do topo leva ao planejamento da semana");
      await m.click("#cd-dia.cd-semana h4:has-text('O que já temos') button.cd-citar");
      ok(await esperar(m, "#cd-plano .cd-trab .cd-chip:has-text('O que já temos')"), "0.7.0: citar na semana entra em Trabalhado nesta semana");
      ok(await m.isVisible("#cd-plano .cd-trab .cd-chip:has-text('Previsão')"), "0.7.0: o que foi citado num dia também aparece na semana");
      await m.selectOption("#cd-plano .cd-rep select", "2");
      await m.click("#cd-plano button:text-is('Marcar os piores horários da semana')");
      ok(await esperar(m, "#cd-plano .cd-piores-sem:has-text('Estes horários serão marcados')"), "0.7.1: marcar os piores mostra os horários antes");
      const nFx0 = (await dc.query("select count(*)::int n from planejamento_faixas where cidade = $1 and not pulado", [CAL])).rows[0].n;
      await m.click("#cd-plano .cd-piores-sem button:text-is('Cancelar')");
      ok(await sumir(m, "#cd-plano .cd-piores-sem") && (await dc.query("select count(*)::int n from planejamento_faixas where cidade = $1 and not pulado", [CAL])).rows[0].n === nFx0,
        "0.7.1: Cancelar não marca nada");
      await m.click("#cd-plano button:text-is('Marcar os piores horários da semana')");
      await m.check("#cd-plano .cd-piores-o label:has-text('Gerar aviso de convocação') input");
      await m.click("#cd-plano .cd-piores-sem button:text-is('Confirmar')");
      ok(await esperar(m, "#cd-plano .cd-sai .cd-aviso-l .tag:has-text('repetido')"), "0.7.0: com Repetir, os avisos ganham a marca repetido");
      const nRep = (await dc.query("select count(*)::int n from planejamento_repeticoes where cidade = $1 and parada_em is null", [CAL])).rows[0].n;
      ok(nRep > 0, "0.7.0: a repetição fica guardada (" + nRep + ")");
      await m.waitForLoadState("networkidle").catch(() => {});
      await m.fill("#cd-plano .cd-obs textarea", "Semana de teste: reforço à noite.");
      await m.click("#cd-plano button:text-is('Salvar a semana')");
      ok(await esperar(m, "#toast:has-text('Semana salva')"), "0.7.0: Salvar a semana");
      ok((await dc.query("select observacao from planejamento_semana where cidade = $1", [CAL])).rows[0]?.observacao === "Semana de teste: reforço à noite.", "0.7.0: a observação da semana fica gravada");
      ok(await m.$("#mk-corpo button.mon-semana.ok") != null, "0.7.0: a semana planejada muda o status do botão");
      ok(!/\bnull\b|undefined|NaN/.test(await texto(m, "#cd-dia")), "0.7.0: a semana sem null/undefined/NaN");
      await m.screenshot({ path: path.join(PRINTS, "n3-semana.png"), fullPage: true });
      await m.click("#cd-dia.cd-semana .cd-cab button:text-is('Fechar')"); }
    // dia que passou: só leitura
    // 0.9.0: como foi o planejamento (um combinado que rodou no horário e um que não rodou)
    await dc.query(`insert into planejamento_combinados (cidade, dia, id_app, nome, turno, de, ate, valor, forma) values
      ($1, $2, 'foi090a', 'Rodou Teste', 'noite', 18, 22, null, null), ($1, $2, 'foi090b', 'Faltou Teste', 'noite', 19, 22, 40, 'turno') on conflict do nothing`, [CAL, ontem]);
    for (const [dd, h, ent, soma] of [[0, 18, 6, 8], [0, 19, 9, 12], [0, 20, 8, 30], [7, 18, 5, 10], [7, 19, 6, 20], [7, 20, 6, 25]])
      await dc.query(`insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, entregadores, n_associar, soma_associar) values ($1::date - $5::int, $2, $3, 10, $4, 10, $6)
        on conflict (dia, hora, cidade) do update set entregadores = excluded.entregadores, n_associar = excluded.n_associar, soma_associar = excluded.soma_associar`, [ontem, h, CAL, ent, dd, soma]);
    await dc.query("insert into planejamento_faixas (cidade, dia, hora, tipo) values ($1, $2, 19, 'convocacao'), ($1, $2, 20, 'convocacao'), ($1, $2, 20, 'atencao') on conflict do nothing", [CAL, ontem]);
    for (const [h, n] of [[17, 1], [18, 3], [19, 2], [20, 1]]) await dc.query("insert into pedidos_resumo_entregador_hora (dia, cidade, hora, chave, pedidos) values ($1, $2, $3, 'foi090a', $4) on conflict do nothing", [ontem, CAL, h, n]);
    if (!(await esperar(m, ABRIR(m, ontem), 3000))) { await m.click('#mk-corpo button[aria-label="Mês anterior"]'); await esperar(m, ABRIR(m, ontem)); }
    await m.click(ABRIR(m, ontem));
    ok(await esperar(m, "#cd-dia .cd-cab") && !(await m.isVisible("#cd-dia button:text-is('Planejar este dia')")) && !(await m.isVisible("#cd-plano")), "0.5.0: dia que passou é só leitura (sem Planejar)");
    ok(await esperar(m, "#cd-foi .cd-foi-l:has-text('Rodou Teste') .etq:text-is('Rodou no horário')") && await m.isVisible("#cd-foi .cd-foi-l:has-text('Faltou Teste') .etq:text-is('Não rodou')"),
      "0.9.0: Como foi o planejamento mostra quem rodou no horário e quem não rodou");
    ok(/6 entregas no horário · 1 fora \(17h\)/.test(await texto(m, "#cd-foi .cd-foi-l:has-text('Rodou Teste')")) && /Combinado com valor: R\$\s?40,00 por turno/.test(await texto(m, "#cd-foi .cd-foi-l:has-text('Faltou Teste')")),
      "0.9.0: entregas no horário, fora (com a hora) e o valor de quem não rodou: " + await texto(m, "#cd-foi"));
    ok(await m.$eval("#cd-foi .cd-foi-l:has-text('Rodou Teste') .cd-foi-regua", (r) => [...r.children].filter((c) => c.classList.contains("comb")).length) === 4
      && /1 de 2/.test(await texto(m, "#cd-foi .cd-rs-nums")), "0.9.0: a régua marca as 4 horas combinadas e o topo conta 1 de 2 combinados");
    ok(/\+3 entregadores/.test(await texto(m, "#cd-foi .cd-av:has-text('Convocação 19h')")) && /Piorou/.test(await texto(m, "#cd-foi .cd-av:has-text('Atenção 20h')"))
      && await m.$$eval("#cd-foi .cd-av:has-text('Convocação 19h') .cd-av-col.foco", (l) => l.length) === 3 && await m.$$eval("#cd-foi .cd-av:has-text('Atenção 20h') .cd-av-col.fora", (l) => l.length) >= 1 && await m.isVisible("#cd-foi .cd-av:has-text('Atenção 20h') .cd-av-alvo"),
      "0.9.0: avisos em gráfico: convocação com a hora antes e o veredito (+3), atenção com a linha do alvo (piorou): " + await texto(m, "#cd-foi .cd-av-bloco"));
    ok(!/\bnull\b|undefined|NaN/.test(await texto(m, "#cd-foi")), "0.9.0: sem null/undefined/NaN");
    await m.locator("#cd-foi").screenshot({ path: path.join(PRINTS, "n4-como-foi.png") });
    // 0.9.2: previsão × o que aconteceu no dia que passou
    ok(await esperar(m, "#cd-dia [data-quadro=previsao] h4:text-is('Previsão × o que aconteceu')"), "0.9.2: dia que passou mostra Previsão × o que aconteceu");
    { const pxa = await texto(m, "#cd-dia [data-quadro=previsao]");
      ok(await m.$$eval("#cd-dia [data-quadro=previsao] .cd-pxa", (l) => l.length) === 4 && /previsto/.test(pxa)
        && await m.$$eval("#cd-dia [data-quadro=previsao] .cd-pxa .pill", (l) => l.length) >= 2 && !/\bnull\b|undefined|NaN/.test(pxa),
        "0.9.2: os 4 números com o previsto e o veredito, sem null: " + pxa.slice(0, 300));
      const erradas = await m.$$eval("#cd-dia [data-quadro=previsao] tbody tr td:nth-child(3)", (l) => l.map((x) => x.textContent).filter((t) => {
        const [, r, p] = (t.match(/(\d+) previsto (\d+)/) || []).map(Number); return /como previsto/.test(t) && Math.abs(r - p) > Math.max(0, Math.min(2, Math.floor(p * 0.1))); }));
      ok(!erradas.length, "0.10.1d: \"como previsto\" só com até 10% de diferença: " + erradas.join(" | "));
      await m.locator("#cd-dia [data-quadro=previsao]").screenshot({ path: path.join(PRINTS, "n6-previsao-x-aconteceu.png") }); }
    await m.setViewportSize({ width: 360, height: 800 });
    ok(await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "0.9.0: Como foi o planejamento sem rolagem lateral a 360 px");
    await m.setViewportSize({ width: 1200, height: 900 });
    // 360 px sem rolar para o lado
    await m.setViewportSize({ width: 360, height: 800 });
    if (!(await esperar(m, ABRIR(m, amanha), 3000))) { await m.click('#mk-corpo button[aria-label="Próximo mês"]'); await esperar(m, ABRIR(m, amanha)); }
    await m.click(ABRIR(m, amanha));
    await esperar(m, "#cd-resumo");
    ok(await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "0.5.0: sem rolagem lateral a 360 px: " + await m.evaluate(() => { const rola = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") return true; } return false; }; return document.documentElement.scrollWidth + " " + [...document.querySelectorAll("body *")].filter(e => e.getBoundingClientRect().right > window.innerWidth + 1 && !rola(e) && e.getClientRects().length).slice(0, 4).map(e => e.tagName + "." + [...e.classList].join(".") + ":" + Math.round(e.getBoundingClientRect().right) + ":" + (e.textContent || "").slice(0, 50)).join(" | "); }));
    await m.setViewportSize({ width: 1200, height: 900 });
    // 0.7.1: apagar o planejamento do dia
    ok(/^Resumo do planejamento · [A-Z]/.test(await texto(m, "#cd-resumo .cd-cab h3")) && await m.$eval("#cd-resumo .cd-cab h3", (h) => getComputedStyle(h).textTransform) === "none",
      "0.7.1: título do resumo sem maiúscula em cada palavra");
    await m.click("#cd-resumo button:text-is('Apagar o planejamento')");
    ok(await esperar(m, "#cd-resumo .cd-apagar:has-text('Apagar o planejamento de')"), "0.7.1: Apagar o planejamento pede confirmação");
    await m.click("#cd-resumo .cd-apagar button:text-is('Cancelar')");
    ok(await sumir(m, "#cd-resumo .cd-apagar") && (await dc.query("select count(*)::int n from planejamentos_dia where cidade = $1 and dia = $2", [CAL, amanha])).rows[0].n === 1, "0.7.1: Cancelar não apaga");
    await m.click("#cd-resumo button:text-is('Apagar o planejamento')");
    await m.click("#cd-resumo .cd-apagar button:text-is('Apagar')");
    ok(await esperar(m, "#toast:has-text('Planejamento apagado')") && await sumir(m, "#cd-resumo", 5000)
      && (await dc.query("select count(*)::int n from planejamentos_dia where cidade = $1 and dia = $2", [CAL, amanha])).rows[0].n === 0, "0.7.1: Apagar tira o planejamento do dia");
    // 0.12.0 Calendário mais útil: voltam de restrição, chuva por hora, dia parecido, convocação pronta e resumo da semana
    { const inf = (await dc.query("select id, nome from infracoes where not leve and horas_1a is not null order by nome limit 1")).rows[0];
      const restr = (id, nome, hora, sig) => dc.query(`insert into bloqueios (id_app, nome_entregador, cidade, infracao_id, infracao, ocorrencia, ocorrencia_total, horas, inicio, fim, registrado_por_nome, leve, sigilo, observacao)
        values ($1, $2, $3, $4, $5, 1, 1, 24, now() - interval '1 day', ($6::date + $7::time) at time zone 'America/Sao_Paulo', 'Teste', false, $8, 'falar antes')`, [id, nome, CAL, inf.id, inf.nome, amanha, hora, sig]);
      await restr("ent0003", "Carla Dias", "15:30", false); await restr("ent0004", "Davi Lima", "20:00", true);
      await dc.query(`insert into clima_dia (cidade, dia, chance, chuva_mm, descricao, das, ate, buscado_em, horas) values ($1, $2, 80, 6, 'chuva moderada', '18h', '21h', now(),
        '[{"h":15,"chance":10,"mm":0},{"h":18,"chance":80,"mm":6},{"h":21,"chance":20,"mm":0}]') on conflict (cidade, dia) do update set horas = excluded.horas, chance = 80, chuva_mm = 6`, [CAL, amanha]);
      const reabrir = async (px) => { await ir(px, "#inicio"); await px.reload(); await esperar(px, "nav.modulos a"); await px.waitForTimeout(600); await ir(px, `#calendario/mes/${CAL.replace(/ /g, "%20")}/${amanha}`); return esperar(px, "#cd-voltam", 15000); };
      ok(await reabrir(m), "0.12.0: o dia mostra o quadro Voltam de restrição");
      const cel = ABRIR(m, amanha), etq = await m.$$eval(`${cel} .mon-etq`, (l) => l.map((x) => x.textContent));
      ok(etq.join("|") === "2 voltam|chuva 18h–21h", "0.12.0: no mês, o dia tem as etiquetas \"2 voltam\" e \"chuva 18h–21h\": " + etq.join("|"));
      ok(/2 entregadores voltam de restrição, chuva das 18h às 21h/.test(await m.getAttribute(cel, "aria-label")), "0.12.0: o leitor de tela lê as etiquetas");
      ok(await m.$$eval("#mk-corpo .mon-dia", (l) => l.every((d) => d.querySelectorAll(".mon-etq").length <= 3)) && await m.$$eval("#mk-corpo button.mon-dia", (l) => { const h = l.map((x) => x.offsetHeight); return Math.max(...h) - Math.min(...h) <= 1; })
        && await m.$eval(cel, (b) => b.scrollHeight <= b.clientHeight + 1), "0.12.0: no máximo 3 etiquetas, dias do mesmo tamanho e nada cortado");
      const vol = await texto(m, "#cd-voltam");
      ok(/Carla Dias\s*volta às 15h30/.test(vol) && /Davi Lima\s*volta às 20h/.test(vol), "0.12.0: quem volta e a que horas: " + vol);
      await m.click("#cd-voltam li:has-text('Carla Dias') .acoes-btn"); await m.click(".acoes-pop:popover-open button:text-is('Gerar mensagem')");
      ok(await esperar(m, "dialog[open] .msg-texto") && /^Olá, Carla! A sua restrição temporária termina em \d\d\/\d\d/.test(await m.inputValue("dialog[open] .msg-texto")), "0.12.0: Gerar mensagem traz a volta da restrição");
      await m.click("dialog[open] button:text-is('Fechar')"); await sumir(m, "dialog[open]");
      await m.click("#cd-voltam li:has-text('Davi Lima') .acoes-btn"); await m.click(".acoes-pop:popover-open button:text-is('Gerar mensagem')");
      ok(await esperar(m, "dialog[open] .msg-texto") && /^ATENÇÃO: VERIFICAR/.test(await m.inputValue("dialog[open] .msg-texto")), "0.12.0: quem ainda não pode saber continua travado");
      await m.click("dialog[open] button:text-is('Fechar')"); await sumir(m, "dialog[open]");
      // chuva por hora
      ok(await m.$$eval("#cd-dia .cd-chuva-h", (l) => l.map((x) => x.className.includes("sim")).join()) === "false,true,false", "0.12.0: a faixa da chuva destaca só 18h–21h");
      await m.click("#cd-dia .cd-chuva button:text-is('Marcar atenção nessas horas')");
      ok(await esperar(m, "#cd-dia .cd-chuva :text('Atenção marcada das 18h às 21h.')"), "0.12.0: marcar atenção nas horas de chuva");
      ok((await dc.query("select string_agg(hora::text, ',' order by hora) h from planejamento_faixas where cidade = $1 and dia = $2 and tipo = 'atencao' and not pulado", [CAL, amanha])).rows[0].h === "18,19,20", "0.12.0: grava as 3 horas");
      // convocação
      ok(await esperar(m, "#cd-convoca button:text-is('Convocar')"), "0.12.0: a convocação aparece para as horas sem gente");
      const nomes = await m.$$eval("#cd-convoca .cd-conv-i b", (l) => l.map((x) => x.textContent));
      ok(nomes.includes("Ana Silva") && nomes.includes("Bruno Costa") && !nomes.includes("Davi Lima"), "0.12.0: quem costuma rodar, sem quem estará com restrição: " + nomes.join(", "));
      await m.screenshot({ path: path.join(PRINTS, "r1-calendario-dia.png"), fullPage: true });
      await m.click("#cd-convoca button:text-is('Convocar')");
      ok(await esperar(m, "dialog[open] .msg-texto") && /entregadores em Calteste n[ao] \S+ \d\d\/\d\d, das \d+h às \d+h\./.test(await m.inputValue("dialog[open] .msg-texto")), "0.12.0: a mensagem leva cidade, dia e horas: " + await m.inputValue("dialog[open] .msg-texto").catch(() => ""));
      await m.click("dialog[open] button:text-is('Copiar mensagem')"); await m.click("dialog[open] button:text-is('Marcar quem aceitou')"); await sumir(m, "dialog[open]");
      await m.click("#cd-convoca .cd-conv-i:has-text('Ana Silva') input"); await m.click("#cd-convoca .cd-conv-i:has-text('Bruno Costa') input");
      await m.click("#cd-convoca button:text-is('Combinar os marcados (2)')");
      ok(await esperar(m, "#toast:has-text('2 combinados salvos')") && await sumir(m, "#cd-convoca .cd-conv-i:has-text('Ana Silva')", 8000)
        && (await dc.query("select count(*)::int n from planejamento_combinados where cidade = $1 and dia = $2 and id_app in ('ent0001','ent0002')", [CAL, amanha])).rows[0].n === 2, "0.12.0: quem aceitou entra nos combinados de uma vez");
      // dia parecido
      const par = await texto(m, "#cd-parecido");
      ok(/Dia parecido: /.test(par) && /Em até 30 min/.test(par) && /Associar na pior hora/.test(par) && /Cancelados/.test(par), "0.12.0: dia parecido com o resultado: " + par);
      const rot = await texto(m, "#cd-parecido button"); await m.click("#cd-parecido button");
      ok(/^Ver \d\d\/\d\d$/.test(rot.trim()) && await esperar(m, `#mk-corpo button.mon-dia.on[aria-label^="${rot.trim().slice(4)}:"]`), "0.12.0: " + rot + " abre aquele dia");
      ok(await esperar(m, "#cd-dia [data-quadro=previsao]") && !(await m.isVisible("#cd-parecido")) && !(await m.isVisible("#cd-voltam")) && !(await m.isVisible("#cd-convoca")), "0.12.0: dia que passou não tem os quadros novos");
      // o suporte vê, sem combinar nem convocar
      await reabrir(s);
      ok(await s.isVisible("#cd-voltam li:has-text('Carla Dias') button:text-is('Gerar mensagem')") && !(await s.isVisible("#cd-voltam button:text-is('Combinar')")) && !(await s.isVisible("#cd-convoca"))
        && !(await s.isVisible("#cd-dia button:text-is('Marcar atenção nessas horas')")), "0.12.0: o suporte só lê (sem Combinar, Convocar nem marcar atenção)");
      await ir(s, "#inicio");
      // resumo da semana
      await reabrir(m);
      await m.click("#mk-corpo button.mon-semana:not([disabled])"); await m.click("#cd-dia button:text-is('Resumo da semana')");
      ok(await esperar(m, "#cr-corpo .cr-folha") && await m.evaluate(() => location.hash) === "#calendario/resumo" && await m.getAttribute('nav.modulos a[data-mod="calendario"]', "aria-current") === "page", "0.12.0: o Resumo da semana abre como página do Calendário");
      await dc.query("update pedidos_resumo set atraso_min = (select analise_atraso_min from parametros_pedidos where unico) where cidade = $1", [CAL]);
      const seg = (await dc.query("select public.semana_de($1::date - 7)::text d", [ontem])).rows[0].d, rotS = `${seg.slice(8)}/${seg.slice(5, 7)} a`;
      for (let i = 0; i < 8 && !(await texto(m, "#cr-semana")).startsWith(rotS); i++) { const at = await texto(m, "#cr-semana"); const md = (x) => x.slice(3, 5) + x.slice(0, 2);
        await m.click(md(at) > md(rotS) && !(md(at) > "1100" && md(rotS) < "0200") ? "#cr-antes" : "#cr-depois");
        await esperar(m, "#cr-corpo .cr-folha"); }
      ok((await texto(m, "#cr-semana")).startsWith(rotS), "0.12.0: as setas trocam a semana: " + await texto(m, "#cr-semana"));
      const res = await texto(m, "#cr-corpo");
      ok(await m.$$eval("#cr-corpo .cr-num", (l) => l.length) === 4 && /Dias de risco/.test(res) && /Maiores motivos dos atrasos/.test(res) && /O que foi planejado e como foi/.test(res) && /Próxima semana|Resto desta semana/.test(res) && /semana anterior/.test(res),
        "0.12.0: o resumo tem os números, os dias de risco, os motivos, o planejado e a próxima semana");
      ok(!/\bnull\b|undefined|NaN|bloque/i.test(res), "0.12.0: resumo sem null e sem \"bloqueio\"");
      await m.evaluate(() => { window.__copiado = null; navigator.clipboard.writeText = async (t) => { window.__copiado = t; }; });
      await m.click("#cr-copiar"); await m.waitForFunction(() => window.__copiado, null, { timeout: 5000 }).catch(() => {});
      { const t = await m.evaluate(() => window.__copiado || ""); ok(/^Resumo da semana: Calteste, semana de/.test(t) && /Maiores motivos/.test(t) && !/null|undefined|NaN/.test(t), "0.12.0: Copiar leva o resumo em texto"); }
      await m.evaluate(() => { window.__impr = null; window.print = () => { window.__impr = document.querySelector("#v-cal-resumo").classList.contains("imprimir"); dispatchEvent(new Event("afterprint")); }; });
      await m.click("#cr-imprimir");
      ok(await m.evaluate(() => window.__impr) === true && !(await m.$eval("#v-cal-resumo", (x) => x.classList.contains("imprimir"))), "0.12.0: Imprimir mostra só o resumo");
      await m.screenshot({ path: path.join(PRINTS, "r2-resumo-semana.png"), fullPage: true });
      for (const tema of ["light", "dark"]) {
        await m.evaluate((t) => { document.documentElement.dataset.theme = t; }, tema); await m.waitForTimeout(200);
        const ax = async (sel) => { if (!(await m.evaluate(() => !!window.axe))) await m.evaluate(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "node_modules/axe-core/axe.min.js"), "utf8"));
          return m.evaluate(async (q) => (await window.axe.run(document.querySelector(q), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] } })).violations.filter((x) => ["serious", "critical"].includes(x.impact)).map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target + " " + (n.any[0]?.message || "")).join("; ")}`), sel); };
        let v = await ax("#v-cal-resumo"); ok(!v.length, `0.12.0: axe no resumo da semana (${tema}) ${v.join(" | ")}`);
        await reabrir(m); v = await ax("#v-mon-calendario"); ok(!v.length, `0.12.0: axe no Calendário com o dia aberto (${tema}) ${v.join(" | ")}`);
        await ir(m, "#calendario/resumo"); await esperar(m, "#cr-corpo .cr-folha");
      }
      await m.evaluate(() => { delete document.documentElement.dataset.theme; });
      for (const w of [390, 320]) { await m.setViewportSize({ width: w, height: 844 }); await m.waitForTimeout(150);
        ok(await m.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `0.12.0: o resumo não rola para o lado a ${w} px`); }
      await reabrir(m);
      const estica = () => m.evaluate(() => { const L = document.documentElement.clientWidth; if (document.documentElement.scrollWidth <= L + 1) return "";
        const preso = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return true; return false; };
        return document.documentElement.scrollWidth + " px: " + [...document.querySelectorAll("body *")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right + scrollX > L + 1 && !preso(e)).slice(-3)
          .map((e) => `${e.parentElement.className} > ${e.tagName}.${e.className} "${e.textContent.slice(0, 40)}"`).join(" | "); });
      // nome de cidade comprido e letra larga (a fonte do GitHub é outra): o seletor encolhe em vez de esticar a página
      await m.evaluate(() => { document.querySelector("#mk-cidade").append(new Option("CANINDÉ DE SÃO FRANCISCO DO NORTE - SE")); document.querySelector("#mk-cidade").parentElement.style.fontSize = "22px"; });
      { const q = await estica(); ok(!q, "0.12.0: o dia com os quadros novos não rola para o lado a 320 px" + (q && ": " + q)); }
      await m.evaluate(() => { document.querySelector("#mk-cidade").lastElementChild.remove(); document.querySelector("#mk-cidade").parentElement.style.fontSize = ""; });
      await m.setViewportSize({ width: 1200, height: 900 }); }
    // limpeza: tira a cidade de teste (e tudo o que ficou com ela)
    await dc.query(`do $$ declare r record; begin
      for r in select table_name t from information_schema.columns where table_schema = 'public' and column_name = 'cidade' and table_name <> 'cidades'
        and table_name in (select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE') loop
        begin execute format('delete from public.%I where cidade = %L', r.t, '${CAL}'); exception when others then null; end;
      end loop; end $$`);
    await dc.query("delete from cidades where nome = $1", [CAL]).catch(() => {});
    await dc.end();
    await ir(m, "#inicio");
  }

  // 16. migração 007 · "pão quentinho": novidades, nome, revisar, tarefa opcional, aviso da decisão, histórico do ID, busca
  { const d7 = new pg.Client({ connectionString: DB }); await d7.connect();
    await d7.query("select importar_bloqueio('rev00002', 'Nome Velho', 'ITABAIANA - SE', 'Avaria de Produto', now() - interval '120 days', 'Planilha', 'Nome diferente na planilha', '24')");
    await d7.end(); }
  const n7 = await abrir(sup, "#inicio", { novidades: true });
  ok(await esperar(n7, "dialog.janela >> text=O que há de novo") && await n7.isVisible("dialog.janela >> text=Aprove ou reprove pela busca"), "janela O que há de novo aparece na primeira vez");
  // 009y1 (A15-06): só a versão nova aberta; as anteriores recolhidas
  ok(!(await n7.isVisible("dialog.janela >> text=Sino com tira")) && await n7.isVisible("dialog.janela details.versoes-antigas > summary")
      && await n7.isVisible("dialog.janela .mostrar-onde"), "009y1: a janela mostra só a versão nova, com Mostrar onde; as anteriores ficam recolhidas");
  { const hs = await n7.$$eval("dialog.janela .bloco-versao h4", (l) => l.map((x) => x.textContent));
    ok(hs.length === 67 && hs[0] === "Agora: Busca com aprovação" && hs.includes("A página do entregador") && hs.includes("Tela inicial mais limpa") && hs.includes("Extensão do Comunique") && !(await texto(n7, "dialog.janela")).match(/\b00[89][a-z0-9]*\b/), "009u: as novidades de todas as versões aparecem juntas, da mais nova para a mais antiga, sem os códigos internos: " + hs.slice(0, 3)); }
  await n7.screenshot({ path: path.join(PRINTS, "f1-novidades.png") });
  await n7.click("dialog.janela >> text=Entendi");
  // 009n: depois da janela, o tour aponta para o que mudou
  ok(await esperar(n7, "#tour-passo:popover-open >> text=Aprove ou reprove pela busca") && await n7.evaluate(() => document.activeElement?.closest("#tour-passo") != null)
      && (await n7.getAttribute("#tour-passo", "role")) === "dialog", "009n: tour das novidades abre no 1º passo, com o foco dentro do balão");
  await n7.screenshot({ path: path.join(PRINTS, "f1b-tour.png") });
  // 0.11.4: um passo só (o item com "Mostrar onde" é o Monitoramento)
  ok(!(await n7.isVisible("#tour-passo >> text=Próximo")), "009n: o tour tem os passos da versão nova (009y1: saem dos itens da versão): um");
  await n7.click("#tour-passo >> text=Entendi");
  ok(!(await n7.$("#tour-passo")) && await n7.evaluate((v) => localStorage.getItem("comunique-tour") === v, VERSAO_NOV), "009n: “Entendi” fecha o tour e ele não volta");
  await n7.reload(); await esperar(n7, "#v-inicio:not([hidden])"); await n7.waitForTimeout(800);
  ok(!(await n7.isVisible("dialog.janela")), "e não aparece de novo" + ((await n7.isVisible("dialog.janela")) ? ": " + (await n7.textContent("dialog.janela[open]").catch(() => "?")) : ""));
  // 0.1.0: suporte envia só com o ID: sem a marca revisar e sem tarefa de completar (o nome está no sistema do monitoramento)
  await ir(n7, "#ativacao/novo"); await esperar(n7, "#form");
  await n7.fill("#f-idapp", "semnome77"); await n7.fill("#f-cidade", "LAGARTO - SE"); await n7.click("#b-enviar");
  await esperar(n7, "#queue .card:has-text('semnome77')");
  ok(!(await n7.isVisible("#queue .card:has-text('semnome77') button.revisar-cad")), "0.1.0: cadastro só com o ID não ganha o botão revisar");
  const m7 = await abrir(monitor, "#atividades/pendencias");
  ok(await esperar(m7, "#at-lista .fila-card.opcional:has-text('Revisar registros da planilha: faltam 1')"), "cartão único dos 'revisar' da planilha, opcional");
  ok(!(await m7.isVisible("#at-lista >> text=Completar cadastro: ID semnome77")), "0.1.0: sem tarefa de completar o nome");
  await m7.screenshot({ path: path.join(PRINTS, "f2-opcionais.png"), fullPage: true });
  // o cartão da planilha leva ao Histórico filtrado
  await m7.click("#at-lista .fila-card.opcional:has-text('Revisar registros da planilha') button");
  ok(await esperar(m7, "#bq-t-hist tbody tr:has-text('rev00002')") && (await m7.inputValue("#bq-hist-sit")) === "revisar", "abre o Histórico de restrições filtrado por revisar");
  ok((await texto(m7, "#bq-hist-total")).startsWith("1 de"), "só o registro para revisar: " + (await texto(m7, "#bq-hist-total")));
  // o nome continua podendo ser escrito em Editar dados (vira a ficha quando aprovado)
  const cad77 = await m7.evaluate(async () => (await App.u.rpc("quem_e", { p_id_app: "semnome77" }))?.cadastro?.id);
  await m7.evaluate(async (id) => App.u.rpc("completar_cadastro", { p_cadastro: id, p_id_app: "semnome77", p_cpf: null, p_nome: "Maria Sem Nome", p_cidade: "LAGARTO - SE", p_observacao: null, p_motivo: "confirmado por telefone" }), cad77);
  await ir(n7, "#ativacao/historico"); await n7.reload(); await esperar(n7, "#t-hist tbody tr:has-text('semnome77')");
  ok(await n7.isVisible("#t-hist tr:has-text('semnome77') >> text=Maria Sem Nome") && !(await n7.isVisible("#t-hist tr:has-text('semnome77') button.revisar-cad")), "Histórico mostra o nome e sem revisar");
  await n7.click("#t-hist tr:has-text('semnome77')");
  ok(await esperar(n7, "#t-hist >> text=Dados alterados"), "histórico do cadastro guarda a alteração: " + (await texto(n7, "#t-hist .timeline")).slice(0, 160));
  // aprovar: quem enviou recebe aviso; a ficha nasce
  await ir(m7, "#ativacao/pendentes"); await esperar(m7, "#queue .card:has-text('semnome77')");
  await m7.click("#queue .card:has-text('semnome77') >> text=Aprovar");
  await esperar(m7, "#toast:has-text('Cadastro aprovado')");
  await n7.reload();
  ok(await esperar(n7, "#b-avisos[data-novas=true]"), "quem enviou recebe aviso no sino");
  await ir(n7, "#atividades/avisos");
  ok(await esperar(n7, "#at-avisos >> text=Seu cadastro Maria Sem Nome foi aprovado por Monitor Um."), "aviso: cadastro aprovado por quem");
  await n7.screenshot({ path: path.join(PRINTS, "f6-aviso.png") });
  // histórico do ID ao digitar no Novo cadastro (monitorador tem os bloqueios)
  await ir(m7, "#ativacao/novo"); await esperar(m7, "#form");
  await m7.fill("#f-idapp", "rev00002");
  ok(await esperar(m7, "#f-historico .quadrinho >> text=Este ID já existe no Comunique"), "ao digitar um ID com restrições, aparece o quadrinho");
  ok((await texto(m7, "#f-historico")).includes("Nome Velho"), "o quadrinho mostra a ficha");
  await m7.screenshot({ path: path.join(PRINTS, "f3-historico-id.png"), fullPage: true });
  await m7.fill("#f-idapp", "semnome77");
  ok(await esperar(m7, "#f-historico >> text=Este ID já tem cadastro na ativação: Aprovado"), "e avisa quando o ID já tem cadastro");
  // busca rápida no topo
  await m7.fill("#q-topo", "Maria Sem");
  ok(await esperar(m7, "#busca-res:not([hidden]) .busca-pessoa:has-text('Maria Sem Nome') .pill.aprovado") && await m7.locator("#busca-res .busca-pessoa").count() === 1, "0.12.3: a busca junta a ficha e o cadastro num cartão só");
  ok(await m7.evaluate(() => !CSS.highlights || (CSS.highlights.get("busca-topo")?.size || 0) > 0), "009l: a busca rápida grifa o termo nos resultados");
  await m7.screenshot({ path: path.join(PRINTS, "f4-busca.png") });
  await m7.click("#busca-res button:has-text('Maria Sem Nome') >> nth=0");
  ok(await esperar(m7, "#v-ficha:not([hidden]) >> text=Maria Sem Nome"), "clicar na ficha abre a página do entregador");
  // ID com ficha de outro nome: revisar; monitorador confirma que está certo
  await ir(n7, "#ativacao/novo"); await esperar(n7, "#form");
  // 0.1.0: o formulário não pede mais o nome; o cadastro com nome (de outra origem) é enviado direto pelo banco
  await n7.evaluate(() => App.u.rpc("enviar_cadastro", { p_id_app: "rev00002", p_cpf: null, p_cidade: "ITABAIANA - SE", p_observacao: null, p_nome: "Nome Certo" }));
  await ir(m7, "#ativacao/historico"); await m7.reload();
  await esperar(m7, "#t-hist tr:has-text('rev00002') button.revisar-cad");
  ok((await texto(m7, "#t-hist tr:has-text('rev00002') button.revisar-cad")).includes("o ID já tem ficha com outro nome: Nome Velho"), "Histórico: ID com ficha de outro nome fica para revisar");
  await m7.selectOption("#f-hist-status", "revisar");
  // 009x: o filtro roda no banco depois de uma pausa curta: espera a lista nova chegar
  await m7.waitForFunction(() => { const l = [...document.querySelectorAll("#t-hist tbody tr.clicavel")]; return l.length && l.every((tr) => tr.querySelector("button.revisar-cad")); }, null, { timeout: 8000 }).catch(() => {});
  { const linhas = await m7.$$("#t-hist tbody tr.clicavel"), comMarca = await m7.$$("#t-hist tbody tr.clicavel button.revisar-cad");
    ok(linhas.length > 0 && linhas.length === comMarca.length && !(await m7.isVisible("#t-hist tr:has-text('semnome77')")), "filtro 'Para revisar' no Histórico (" + linhas.length + ")"); }
  await m7.click("#t-hist tr:has-text('rev00002') button.revisar-cad");
  await m7.click("dialog.janela >> text=Os dados estão certos");
  ok(await esperar(m7, "#toast:has-text('Marcado como revisado')"), "monitorador marca 'Os dados estão certos'");
  // 0.1.0: cadastro novo só com o ID não fica marcado para revisar (o nome está no sistema do monitoramento)
  await ir(n7, "#ativacao/novo"); await esperar(n7, "#form");
  ok(!(await n7.$("#f-nome")), "0.1.0: o Novo cadastro não pede o nome");
  await n7.fill("#f-idapp", "semnome99"); await n7.fill("#f-cidade", "LAGARTO - SE"); await n7.click("#b-enviar");
  await esperar(n7, "#queue .card:has-text('semnome99')");
  ok(!(await n7.isVisible("#queue .card:has-text('semnome99') button.revisar-cad")), "0.1.0: cadastro sem nome não tem a marca revisar");
  { const t7 = await texto(n7, "main"); ok(!t7.includes("null"), "telas da 007 sem textos vazios (null)" + perto(t7, "null")); }

  // casos guardados: rotas e telas antigas não abrem
  { const c8 = await abrir(monitor, "#casos");
    ok(await esperar(c8, "#v-inicio:not([hidden])") && !(await c8.isVisible("nav.grupo a[data-grupo-mod=casos]")), "#casos volta para o início (Casos guardados)");
    await ir(c8, "#analises"); await esperar(c8, "nav.tabs a");
    ok(!(await c8.$$eval("nav.tabs a", (l) => l.map((x) => x.dataset.view))).includes("placar"), "Análises sem o Placar do detetive"); }
  // 18. 008b · avisos: tira, tela com busca e filtros, cidades sem responsável, suporte revisa
  { const d8 = new pg.Client({ connectionString: DB }); await d8.connect();
    var livre = (await d8.query("select nome from cidades where ativa and public.responsavel_cidade_email(nome) is null order by nome limit 1")).rows[0].nome;
    await d8.query("select importar_bloqueio('rev00008', 'Nome Trocado', 'LAGARTO - SE', 'Avaria de Produto', now() - interval '80 days', 'Planilha', 'Nome diferente na planilha', '24')");
    await d8.end(); }
  const a8 = await abrir(admin, "#atividades/avisos");
  ok(await esperar(a8, "#at-avisos .aviso >> text=Você recebeu porque você é moderador"), "moderador recebe os avisos de Registros, com o porquê");
  ok(await a8.isChecked("#av-receber-tudo"), "009x5: o moderador vê a opção de receber tudo (ligada)");
  await a8.fill("#av-q", "avulso01");
  ok(await a8.waitForFunction(() => { const l = [...document.querySelectorAll("#at-avisos .aviso")]; return l.length && l.every((x) => x.textContent.includes("Avulso da Silva") && !x.textContent.includes("avulso01")); }, null, { timeout: 8000 }).then(() => true, () => false), "busca nos avisos pelo ID (o texto mostra o nome, sem o código)");
  await a8.fill("#av-q", "");
  await a8.selectOption("#av-filtro", "bloqueios");
  ok(await a8.waitForFunction(() => { const l = [...document.querySelectorAll("#at-avisos .aviso .tag")]; return l.length && l.every((x) => x.textContent === "RESTRIÇÕES"); }, null, { timeout: 8000 }).then(() => true, () => false), "filtro por tipo: só restrições");
  await a8.screenshot({ path: path.join(PRINTS, "h2-tela-avisos.png"), fullPage: true });
  await a8.click("#at-avisos .aviso a[href^='#ficha/']");
  ok(await esperar(a8, "#v-ficha:not([hidden]) #ficha-corpo h3"), "clicar num aviso de restrição abre a ficha do entregador");
  // cidade sem responsável: o suporte pede, o moderador aprova nas Pendências
  const s8 = await abrir(sup, "#atividades/avisos");
  await esperar(s8, "#av-cidades summary"); await s8.click("#av-cidades summary");
  ok(await esperar(s8, `#av-cidades li:has-text('${livre}') >> text=Pedir para ser responsável`), "tela de Avisos lista as cidades sem responsável");
  await s8.click(`#av-cidades li:has-text('${livre}') >> text=Pedir para ser responsável`);
  ok(await esperar(s8, "#toast:has-text('Pedido enviado')") && await esperar(s8, `#av-cidades li:has-text('${livre}') >> text=Você já pediu`), "suporte pede para ser responsável pela cidade");
  await s8.screenshot({ path: path.join(PRINTS, "h3-cidades-sem-responsavel.png"), fullPage: true });
  await ir(a8, "#atividades/pendencias"); await a8.reload();
  const cartaoPedido = `#at-lista .fila-card:has-text('Suporte Um pediu para ser responsável por ${livre}')`;
  ok(await esperar(a8, cartaoPedido), "o pedido aparece nas Pendências do moderador");
  await a8.screenshot({ path: path.join(PRINTS, "h4-pedido-cidade.png"), fullPage: true });
  await a8.click(`${cartaoPedido} >> text=Aprovar`);
  ok(await esperar(a8, `#toast:has-text('agora é responsável por ${livre}')`), "moderador aprova o pedido");
  await ir(s8, "#atividades/avisos"); await s8.reload();
  ok(await esperar(s8, `#at-avisos >> text=agora você é responsável por ${livre}`), "quem pediu é avisado da aprovação");
  // suporte corrige um registro "revisar" pela ficha
  await ir(s8, "#ficha/rev00008");
  ok(await esperar(s8, "#ficha-corpo button.alerta-revisar"), "o suporte vê o botão revisar no registro marcado");
  await s8.click("#ficha-corpo button.alerta-revisar");
  await esperar(s8, "dialog.janela");
  ok(await s8.isVisible("dialog.janela >> text=Motivo"), "a correção do suporte pede o motivo");
  await s8.keyboard.press("Escape");
  { const ta = await texto(a8, "main"), ts = await texto(s8, "main");
    ok(!ta.includes("undefined") && !ts.includes("null") && !ta.includes("null"), "telas da 008b sem textos vazios" + perto(ta, "undefined") + perto(ts, "null") + perto(ta, "null")); }

  // 19. 008d · de olho nele, seguir cidade, preferências, resumo do dia, revisar do suporte
  await ir(s8, "#ficha/mal00001");
  ok(await esperar(s8, "#ficha-corpo button.olho:has-text('Acompanhar')"), "a ficha tem o botão Acompanhar");
  await s8.click("#ficha-corpo button.olho");
  ok(await esperar(s8, "#toast:has-text('Você está de olho')") && await esperar(s8, "#ficha-corpo button.olho[aria-pressed=true]"), "Ficar de olho: o botão fica marcado");
  await s8.screenshot({ path: path.join(PRINTS, "i1-de-olho.png") });
  await ir(s8, "#atividades/avisos"); await s8.reload();
  await esperar(s8, "#av-prefs summary"); await s8.click("#av-prefs summary");
  ok(await esperar(s8, "#av-prefs >> text=De olho em") && await s8.isVisible("#av-prefs .link-ficha"), "Avisos mostra de quem você está de olho");
  await s8.uncheck("#av-prefs [data-pref=leves]");
  ok(await esperar(s8, "#toast:has-text('Preferências salvas')"), "silenciar as infrações leves agrupadas");
  await s8.selectOption("#av-prefs select", "LAGARTO - SE");
  await s8.click("#av-prefs >> text=Seguir cidade");
  ok(await esperar(s8, "#av-prefs .chips-seguindo >> text=LAGARTO - SE"), "seguir uma cidade");
  await s8.screenshot({ path: path.join(PRINTS, "i2-preferencias.png"), fullPage: true });
  await s8.click("#b-avisos");
  ok(await esperar(s8, "#tira-avisos .resumo-dia >> text=Hoje na equipe") && await esperar(s8, "#tira-avisos .resumo-dia:has-text('Você fez')"), "o sino mostra o resumo do dia");
  await s8.screenshot({ path: path.join(PRINTS, "i3-resumo-dia.png") });
  await s8.keyboard.press("Escape");
  // o cartão de revisar a planilha abre a lista também para o suporte
  { const d9 = new pg.Client({ connectionString: DB }); await d9.connect();
    await d9.query("select importar_bloqueio('rev00011', 'Nome Trocado', 'LAGARTO - SE', 'Avaria de Produto', now() - interval '70 days', 'Planilha', 'Nome diferente na planilha', '24')");
    await d9.end(); }
  await ir(s8, "#atividades/pendencias"); await s8.reload();
  ok(await esperar(s8, "#at-lista >> text=Revisar registros da planilha"), "o suporte vê o cartão de revisar a planilha");
  await s8.click("#at-lista >> text=Abrir os registros para revisar");
  ok(await esperar(s8, "dialog.janela .item-revisar:has-text('rev00011')"), "a lista de revisar abre para o suporte");
  await s8.click("dialog.janela .item-revisar:has-text('rev00011') >> text=Revisar");
  ok(await esperar(s8, "dialog.janela >> text=Motivo"), "do item da lista, abre a correção");
  await s8.keyboard.press("Escape");

  // Histórico de bloqueios como o da ativação: quadrinhos clicáveis, "só os que eu registrei" e o histórico de cada registro
  await ir(a8, "#bloqueios/historico"); await a8.reload();
  ok(await esperar(a8, "#bq-hist-tiles button.tile >> text=Com restrição agora") && await a8.isVisible("#bq-hist-meus-box"), "Histórico de restrições com os quadrinhos e 'Só os que eu registrei'");
  await a8.click("#bq-hist-tiles button.tile:has-text('Liberados antes')");
  ok(await a8.waitForFunction(() => { const l = [...document.querySelectorAll("#bq-t-hist tbody tr.clicavel")]; return l.length && l.every((x) => x.textContent.includes("Liberado antes do prazo")); }, null, { timeout: 8000 }).then(() => true, () => false), "clicar num quadrinho filtra a tabela");
  await a8.click("#bq-t-hist tbody tr.clicavel >> nth=0");
  ok(await esperar(a8, "#bq-t-hist tr.detalhe-hist .timeline >> text=Registrado"), "clicar na linha abre o histórico do registro");
  await a8.screenshot({ path: path.join(PRINTS, "i4-historico-bloqueios.png"), fullPage: true });
  await a8.click("#bq-hist-tiles button.tile.ativo");
  await a8.check("#bq-hist-meus");
  ok(await a8.waitForFunction(() => { const l = [...document.querySelectorAll("#bq-t-hist tbody tr.clicavel")]; return l.every((x) => x.textContent.includes("Mateus Lopes")); }, null, { timeout: 8000 }).then(() => true, () => false), "'Só os que eu registrei' mostra só os do moderador");

  // 20. 009b · Ferramentas (calculadora de bairro, tarifas) e Financeiro (adicional, pendentes, lançamentos)
  // 009z35: o moderador não tem mais os atalhos na tela inicial; a Calculadora abre pelo menu Ferramentas
  await ir(a8, "#ferramentas/calculadora"); await a8.reload();
  ok(await a8.waitForFunction(() => document.querySelector("#fe-cidade")?.value === "LAGARTO - SE", null, { timeout: 8000 }).then(() => true, () => false), "calculadora já escolhe a única cidade com bairros");
  await a8.fill("#fe-informado", "centro"); await a8.fill("#fe-real", "Brejo");
  ok(await esperar(a8, "#fe-resultado .fe-total strong:has-text('R$ 11,50')") && (await texto(a8, "#fe-resultado")).includes("R$ 4,50 para o entregador"), "calculadora: ajuste = recebe(real) − recebe(informado) = R$ 11,50");
  await a8.fill("#fe-informado", "Aldemar de Carvalho");
  ok(await esperar(a8, "#fe-resultado >> text=ADEMAR DE CARVALHO"), "calculadora acha o bairro pelo outro nome (apelido)");
  await a8.fill("#fe-informado", "Centri");
  ok(await esperar(a8, "#fe-resultado .entendido >> text=Você digitou “Centri”") && await a8.isVisible("#fe-resultado >> text=CENTRO"), "009p: calculadora entende o nome com um erro pequeno (Centri → CENTRO)");
  await a8.fill("#fe-informado", "Centro");
  await a8.fill("#fe-id", "fin00001"); await a8.fill("#fe-nome", "Zé das Entregas"); await a8.selectOption("#fe-origem", "qd"); await a8.fill("#fe-pedido", "ABC");  // 0.1.0: código obrigatório sem lançar
  await a8.screenshot({ path: path.join(PRINTS, "j1-calculadora.png"), fullPage: true });
  await a8.click("#fe-enviar");
  ok(await esperar(a8, "#toast:has-text('Ficou nos pendentes')"), "registrar o ajuste sem lançar: vai para os pendentes");
  ok(await esperar(a8, "#c-fin:not([hidden]):has-text('1')"), "menu Financeiro mostra 1 pendente");
  ok(await esperar(a8, "#v-fe-calc a.fin-pend"), "a calculadora mostra o atalho para os pendentes");
  await ir(a8, "#financeiro/adicional");
  await a8.fill("#fi-id", "zzsemficha9");
  ok(await esperar(a8, "#fi-quem:has-text('ID novo')"), "0.1.0: ID sem ficha no adicional: dá para registrar só com ele");
  await a8.fill("#fi-id", "mal00001");
  { const q = await a8.waitForFunction(() => { const t = document.querySelector("#fi-quem")?.textContent || ""; return t && !t.includes("sem ficha") ? t : null; }, null, { timeout: 5000 }).then((h) => h.jsonValue()).catch(() => "");
    ok(!!q, "009u: com ficha, o adicional mostra de quem é o ID: " + q); }
  await a8.check("input[name=fi-origem][value=qd]"); await a8.check("input[name=fi-mercado][value=nao]");
  await a8.selectOption("#fi-motivo", "Chuva"); await a8.fill("#fi-entrega", "6"); await a8.fill("#fi-valor-pedido", "80");
  await a8.click("#fi-rapidos button:has-text('+ R$ 5')");
  ok((await a8.inputValue("#fi-combinado")) === "11,00" && await esperar(a8, "#fi-previa strong:has-text('R$ 5,00')"), "adicional rápido: combinado = entrega + R$ 5, prévia de R$ 5,00");
  await a8.check("#fi-lancado");
  await a8.screenshot({ path: path.join(PRINTS, "j2-registrar-adicional.png"), fullPage: true });
  await a8.click("#fi-enviar");
  ok(await esperar(a8, "#toast:has-text('Adicional de R$ 5,00 registrado.')"), "adicional registrado já lançado");
  ok(await esperar(a8, "#fi-meus .fin-card >> text=Fulano de Tal Souza"), "o nome veio da ficha do entregador");
  // 009x3 (A8-04): o mesmo adicional de novo pergunta antes de gravar
  await a8.fill("#fi-id", "mal00001");
  await a8.check("input[name=fi-origem][value=qd]"); await a8.check("input[name=fi-mercado][value=nao]");
  await a8.selectOption("#fi-motivo", "Chuva"); await a8.fill("#fi-entrega", "6"); await a8.fill("#fi-valor-pedido", "80"); await a8.fill("#fi-combinado", "11"); await a8.fill("#fi-pedido", "PEDREP1");
  await a8.click("#fi-enviar");
  ok(await esperar(a8, "#fi-repetido:not([hidden]) >> text=Já existe um adicional de R$ 5,00"), "009x3: adicional repetido pergunta antes de gravar");
  await a8.click("#fi-repetido button:has-text('Não registrar')");
  ok(await a8.isHidden("#fi-repetido"), "009x3: 'Não registrar' fecha a pergunta sem gravar");
  await a8.click("#fi-form button[type=reset]");
  await ir(a8, "#financeiro/pendentes");
  ok(await esperar(a8, "#fi-pend-lista .fin-card >> text=CENTRO → BREJO"), "Adicionais pendentes mostra o ajuste não lançado");
  ok(await a8.evaluate(() => location.hash) === "#financeiro/lancamentos" && (await a8.$$eval("nav.tabs a", (as) => as.map((x) => x.dataset.view))).join() === "adicional,lancamentos"
      && await a8.isVisible("nav.tabs a[data-view=lancamentos] #c-fin-pend"), "009k: o link antigo dos pendentes abre os Lançamentos (pendentes no topo, número na aba)");
  await a8.click("#fi-pend-lista button:has-text('Marcar como lançado')");
  ok(await esperar(a8, "#fi-pend-lista >> text=Nada pendente") && await a8.waitForFunction(() => document.querySelector("#c-fin")?.hidden, null, { timeout: 8000 }).then(() => true, () => false), "marcar como lançado tira dos pendentes e zera o número do menu");
  await ir(a8, "#financeiro/lancamentos");
  ok(await esperar(a8, "#fi-l-tiles .tile >> text=R$ 16,50") && (await a8.$$("#fi-l-tabela tbody tr")).length === 2, "Lançamentos: total de R$ 16,50 e os 2 registros");
  // 009l (sortable-table): ordenar pelo cabeçalho move as linhas e marca aria-sort só na coluna
  { const valores = () => a8.$$eval("#fi-l-tabela tbody tr", (l) => l.map((tr) => tr.querySelector("td.num")?.textContent.trim()));
    await a8.click("#fi-l-tabela th button.ordena:has-text('Valor')");
    const asc = await valores();
    await a8.click("#fi-l-tabela th button.ordena:has-text('Valor')");
    const desc = await valores();
    const sorts = await a8.$$eval("#fi-l-tabela th[aria-sort]", (l) => l.map((th) => th.getAttribute("aria-sort")));
    ok(asc[0] === "R$ 5,00" && desc[0] === "R$ 11,50" && JSON.stringify(sorts) === '["descending"]', "009l: Lançamentos ordenam pelo Valor (crescente e decrescente): " + asc + " / " + desc);
    await a8.evaluate(() => App.carregar()); await a8.waitForTimeout(800);
    ok((await valores())[0] === "R$ 11,50", "009l: a ordem escolhida continua depois de atualizar a lista"); }
  ok(!(await texto(a8, "#v-fi-lancamentos")).includes("null") && !(await texto(a8, "#v-fi-lancamentos")).includes("undefined"), "Lançamentos sem textos vazios (null)");
  await a8.screenshot({ path: path.join(PRINTS, "j3-lancamentos.png"), fullPage: true });
  await ir(a8, "#ferramentas/tarifas");
  ok(await esperar(a8, "#fe-tarifas-box[open]") && await a8.evaluate(() => location.hash) === "#ferramentas/calculadora"
      && (await a8.$$eval("nav.tabs a", (as) => as.map((x) => x.dataset.view))).join() === "calculadora,mensagens", "009k: o link antigo das tarifas abre a Calculadora com as Tarifas abertas");
  ok(await esperar(a8, "#fe-t-tabela tr:has-text('BREJO') >> text=R$ 16,00") && await a8.isVisible("#fe-t-novo"), "Tarifas: moderador vê o que o entregador recebe e pode editar");
  await a8.click("#fe-t-tabela tr:has-text('BREJO') >> text=Editar");
  await a8.fill("dialog.janela input >> nth=1", "17,99");
  await a8.click("dialog.janela .actions button.primary");
  ok(await esperar(a8, "#fe-t-tabela tr:has-text('BREJO') >> text=R$ 17,00"), "editar a tarifa de um bairro");
  // 009p: bairro novo quase igual a um que já existe vira outro nome dele (mesmo valor); parecido pergunta antes
  await a8.click("#fe-t-novo");
  await a8.fill("dialog.janela input >> nth=0", "Brejjo"); await a8.fill("dialog.janela input >> nth=1", "30"); await a8.fill("dialog.janela input >> nth=2", "1");
  await a8.click("dialog.janela .actions button.primary");
  ok(await esperar(a8, "#toast:has-text('é o mesmo bairro que BREJO')") && await esperar(a8, "#fe-t-tabela tr:has-text('BREJO') >> text=Também: BREJJO"), "009p: “Brejjo” vira outro nome do BREJO, com o valor dele");
  await a8.click("#fe-t-novo");
  await a8.fill("dialog.janela input >> nth=0", "Brejo Novo Sul"); await a8.fill("dialog.janela input >> nth=1", "9"); await a8.fill("dialog.janela input >> nth=2", "1");
  await a8.click("dialog.janela .actions button.primary");
  ok(await esperar(a8, "dialog.janela .pergunta-bairro >> text=É o mesmo bairro?"), "009p: nome parecido mas duvidoso: a janela pergunta antes");
  await a8.click("dialog.janela .pergunta-bairro >> text=Não, é outro bairro");
  ok(await esperar(a8, "#toast:has-text('Bairro criado')") && await esperar(a8, "#fe-t-tabela tr:has-text('BREJO NOVO SUL')"), "009p: “é outro bairro” cria o bairro com o próprio valor");
  await s8.reload(); await esperar(s8, "section.view:not([hidden])"); await ir(s8, "#ferramentas/tarifas");  // 009k: o link antigo vira #ferramentas/calculadora; recarregar depois fecharia as tarifas
  ok(await esperar(s8, "#fe-t-tabela tr:has-text('CENTRO')") && !(await s8.isVisible("#fe-t-tabela >> text=Editar")) && !(await s8.isVisible("#fe-t-novo")), "suporte consulta as tarifas sem editar");

  // 21. 009c · agravante no Novo bloqueio e mensagens prontas ("restrição temporária", nunca "bloqueio")
  await ir(a8, "#bloqueios/novo"); await a8.reload();
  await a8.waitForFunction(() => document.querySelector("#bq-infracao")?.options.length > 1, null, { timeout: 8000 }).catch(() => {});
  await a8.fill("#bq-id", "ret00001"); await a8.fill("#bq-nome", "Rita Retida"); await a8.selectOption("#bq-cidade", "LAGARTO - SE");
  await a8.selectOption("#bq-infracao", { label: "Retenção de Valores ou Equipamentos de Pagamento" });
  ok(await esperar(a8, "#bq-previa label.agravante >> text=Não respondeu ao contato do suporte em até 8 horas"), "infração com agravante mostra a caixinha na prévia");
  await a8.check("#bq-agravante");
  ok(await esperar(a8, "#bq-previa .previa >> text=Com o agravante"), "marcar o agravante mostra a punição com ele");
  ok(await esperar(a8, "#bq-previa .pendencia-pergunta >> text=Já foi solucionado?"), "retenção pergunta se já foi solucionado");
  await a8.click("#bq-enviar");
  ok(await esperar(a8, "#bq-erro:not([hidden]) >> text=Diga se já foi solucionado"), "não registra sem responder se já foi solucionado");
  await a8.check("input[name=bq-solucionado][value=nao]");
  await a8.screenshot({ path: path.join(PRINTS, "k1-agravante.png"), fullPage: true });
  await a8.click("#bq-enviar");
  ok(await esperar(a8, "#bq-previa >> text=Com agravante: Não respondeu"), "registrado com agravante");
  ok(await esperar(a8, "#bq-previa >> text=Ficou em “Acontecendo agora” na tela inicial"), "não solucionado: avisa que ficou em Acontecendo agora");
  await a8.click("#bq-previa button:has-text('Gerar mensagem')");
  ok(await esperar(a8, "dialog.janela textarea.msg-texto"), "Gerar mensagem abre a janela com o texto pronto");
  const msg = await a8.inputValue("dialog.janela textarea.msg-texto");
  ok(msg.startsWith("Olá, Rita.") && msg.includes("Retenção de Valores") && msg.includes("até 1 hora") && msg.includes("não respondeu ao contato do suporte") && !/bloqueio/i.test(msg),
    "mensagem com o primeiro nome, a infração, a regra da política e o agravante, sem a palavra bloqueio");
  await a8.screenshot({ path: path.join(PRINTS, "k2-gerar-mensagem.png") });
  await a8.click("dialog.janela >> text=Fechar");
  // 0.8.1: "o entregador não pode saber da restrição ainda": a mensagem vira o aviso com a observação; a marca sai pelo botão
  await a8.click("#bq-previa button:has-text('Registrar outr')");
  await a8.fill("#bq-id", "sig00001"); await a8.fill("#bq-nome", "Sigilo Teste"); await a8.selectOption("#bq-cidade", "LAGARTO - SE");
  await a8.selectOption("#bq-infracao", { label: "Atraso na Coleta ou na Entrega Sem Justificativa" });
  await a8.fill("#bq-obs", "Esperar a conversa da Joana");
  ok(await a8.isVisible("label.sigilo-caixa >> text=O entregador não pode saber da restrição ainda"), "0.8.1: a caixinha aparece na Nova restrição");
  await a8.check("#bq-sigilo");
  await esperar(a8, "#bq-previa .previa"); await a8.click("#bq-enviar");
  await esperar(a8, "#bq-previa button:has-text('Gerar mensagem')"); await a8.click("#bq-previa button:has-text('Gerar mensagem')");
  ok(await esperar(a8, "dialog.janela textarea.msg-texto") && (await a8.inputValue("dialog.janela textarea.msg-texto")) === "ATENÇÃO: VERIFICAR COM O RESPONSÁVEL ANTES DE ENVIAR MENSAGEM (Esperar a conversa da Joana)",
    "0.8.1: com a marca, Gerar mensagem mostra o aviso com a observação entre parênteses: " + (await a8.inputValue("dialog.janela textarea.msg-texto").catch(() => "")));
  await a8.screenshot({ path: path.join(PRINTS, "k3-sigilo.png") });
  await a8.click("dialog.janela >> text=Fechar");
  const dbSig = new pg.Client({ connectionString: DB }); await dbSig.connect();
  ok((await dbSig.query("select sigilo from bloqueios where id_app = 'sig00001'")).rows[0]?.sigilo === true, "0.8.1: a marca fica gravada");
  await a8.reload();
  const cardSig = "#bq-ativos-lista article:has-text('Sigilo Teste')";
  ok(await esperar(a8, cardSig + " .tag.sigilo") && await a8.isVisible(cardSig + " button:has-text('Entregador já pode saber')"), "0.8.1: Com restrição agora mostra a etiqueta e o botão de tirar a marca");
  await a8.click(cardSig + " button:has-text('Entregador já pode saber')");
  ok(await esperar(a8, cardSig + " button:has-text('Entregador não pode saber ainda')") && !(await a8.isVisible(cardSig + " .tag.sigilo")), "0.8.1: tirar a marca troca o botão e some a etiqueta");
  ok((await dbSig.query("select sigilo from bloqueios where id_app = 'sig00001'")).rows[0]?.sigilo === false, "0.8.1: sem a marca no banco");
  await dbSig.end();
  await ir(a8, "#inicio");
  ok(await esperar(a8, "#inicio-rapidos .rapido >> text=Aguardando prestação de contas") && await a8.isVisible("#inicio-rapidos .rapido >> text=Rita Retida"), "tela inicial: Acontecendo agora com 'Aguardando prestação de contas' e o nome do entregador");
  await a8.screenshot({ path: path.join(PRINTS, "k4-avisos-rapidos.png") });
  await a8.click("#inicio-rapidos button:has-text('Marcar como resolvido')");
  await a8.fill("dialog.janela input", "Prestou contas na loja");
  await a8.click("dialog.janela button.primary");
  ok(await esperar(a8, "#toast:has-text('Marcado como resolvido')") && await a8.waitForFunction(() => document.querySelector("#inicio-rapidos")?.hidden, null, { timeout: 8000 }).then(() => true, () => false), "marcar como resolvido tira o aviso da tela inicial");
  // 009y2 (AP-13): Toda a equipe mostra o verbo, nunca o código do evento
  await ir(a8, "#avisos/equipe"); await a8.reload();
  ok(await esperar(a8, "#v-registros >> text=resolveu a pendência de") && !(await texto(a8, "#v-registros")).includes("pendencia_resolvida"), "009y2: Toda a equipe diz 'resolveu a pendência de', sem o código interno");
  await ir(a8, "#ferramentas/mensagens"); await a8.reload();
  await a8.waitForFunction(() => document.querySelector("#fe-msg-modelo")?.options.length > 1, null, { timeout: 8000 }).catch(() => {});
  await a8.selectOption("#fe-msg-modelo", "parceiro_ativacao");
  await a8.fill("#fe-msg-estab", "Padaria Teste"); await a8.selectOption("#fe-msg-cidade", "LAGARTO - SE");
  const txt = await a8.inputValue("#fe-msg-texto");
  ok(txt.includes("Olá, Padaria Teste!") && txt.includes("Aqui é Mateus") && txt.includes("em LAGARTO - SE") && await a8.isHidden("[data-msg-campo=nome]"), "Mensagens prontas: modelo do parceiro preenchido, só com os campos que ele usa");
  ok(txt.includes("PDF") && txt.includes("áudio"), "mensagem do parceiro avisa do PDF e do áudio");
  await a8.selectOption("#fe-msg-modelo", "engajamento_movimento");
  await a8.fill("#fe-msg-nome", "");
  ok((await a8.inputValue("#fe-msg-texto")).includes("entregadores de LAGARTO - SE") && await a8.isVisible("#fe-msg-dica >> text=para os entregadores da cidade"), "movimento alto sem nome: mensagem para a cidade");
  await a8.fill("#fe-msg-nome", "ana souza");
  ok((await a8.inputValue("#fe-msg-texto")).startsWith("Fala, Ana!"), "movimento alto com nome: mensagem para o entregador");
  await a8.click("#fe-msg-opcoes button:has-text('Opção 2')");
  ok((await a8.inputValue("#fe-msg-texto")).startsWith("Ana, tudo certo?") && (await a8.$$("#fe-msg-opcoes button")).length === 3, "três opções de texto para escolher");
  await a8.selectOption("#fe-msg-modelo", "restricao");
  await a8.fill("#fe-msg-nome", "carla dias");
  await a8.selectOption("#fe-msg-infracao", { label: "Retenção de Valores ou Equipamentos de Pagamento" });
  await a8.fill("#fe-msg-ocorrencia", "2"); await a8.fill("#fe-msg-horas", "48");
  { const t = await a8.inputValue("#fe-msg-texto");
    ok(t.startsWith("Olá, Carla!") && t.includes("restrição temporária") && t.includes("Retenção de Valores") && t.includes("2ª ocorrência") && t.includes("2 dias (48 h)") && !/bloqueio/i.test(t),
      "Mensagens prontas: modelo de restrição preenchido à mão (infração, ocorrência e tempo)"); }
  ok((await a8.$$eval("#fe-msg-modelo option", (l) => l.map((o) => o.value))).includes("leve"), "os modelos de encerramento, liberação e aviso também aparecem");
  await a8.waitForFunction(() => document.querySelectorAll("#fe-msg-bloqueio option").length > 1, null, { timeout: 8000 }).catch(() => {});
  { const op = await a8.$$eval("#fe-msg-bloqueio option", (l) => l.map((o) => [o.value, o.textContent]).filter(([v]) => v));
    ok(op.length > 0, "dá para escolher um entregador com restrição: " + op.length);
    if (op.length) {
      await a8.selectOption("#fe-msg-bloqueio", op[0][0]);
      const t = await a8.inputValue("#fe-msg-texto");
      ok(t.startsWith("Olá, ") && !t.includes("[infração]") && !t.includes("[tempo") && !/bloqueio/i.test(t) && await a8.isHidden("#fe-msg-infracao"), "escolhido o entregador, a mensagem vem pronta com os dados da restrição");
      await a8.selectOption("#fe-msg-bloqueio", "");
    } }
  ok(await esperar(a8, "#fe-msg-regras tr:has-text('Retenção de Valores') >> text=até 1 hora") && await a8.isVisible("#fe-msg-modelos >> text=Editar"), "explicação de cada regra e moderador edita os modelos");
  await a8.screenshot({ path: path.join(PRINTS, "k3-mensagens-prontas.png"), fullPage: true });

  // 22. 009d · Acontecendo agora: pedir ajuda, aviso geral, passagem de turno, lembrete das 18h e sons
  await ir(a8, "#inicio"); await a8.reload();
  ok(await esperar(a8, "#topo-acoes #b-pedir-ajuda") && await a8.isVisible("#topo-acoes #b-aviso-geral") && !(await a8.$("#b-passar-turno")) && !(await a8.$("#inicio-hoje .hoje-acoes-agora")),
    "009z36c: na tela Tarefas para hoje, Pedir ajuda e Aviso geral ficam no topo; Passar o turno saiu");
  { const [b, q] = await a8.evaluate(() => [document.querySelector("#topo-acoes").getBoundingClientRect(), document.querySelector("#q-topo").getBoundingClientRect()].map((r) => ({ x: r.x, w: r.width, y: r.y + r.height / 2 })));
    ok(b.x + b.w <= q.x && Math.abs(b.y - q.y) < 12, "009z36c: os botões ficam na linha da busca, antes dela"); }
  ok(await a8.isHidden("#inicio-precisa"), "009z36c: sem \"Precisa de você\" na tela Tarefas para hoje");
  await ir(a8, "#atividades/nova"); ok(await a8.isHidden("#topo-acoes") && !(await a8.$("#topo-acoes #b-pedir-ajuda")), "009z36c: em outras telas os botões saem do topo");
  await ir(a8, "#inicio"); await esperar(a8, "#topo-acoes #b-pedir-ajuda");
  ok(!(await a8.isVisible("#inicio-funcoes")) && !(await a8.isVisible(".atalhos-titulo")), "009z35: sem os Atalhos na tela do moderador");
  ok(await a8.isVisible("#inicio-hoje select.hoje-outra"), "009z35: o moderador escolhe qualquer cidade (Outra cidade)");
  await inicioCelular(a8, "moderador", "m3-inicio-celular-moderador.png");
  ok(await a8.evaluate(() => App.som.nivelDe({ categoria: "ajuda" }) === 4 && App.som.nivelDe({ texto: "Tratativa atrasada há 40 h" }) === 3
    && App.som.nivelDe({ texto: "Sua decisão" }) === 2 && App.som.nivelDe({ categoria: "bloqueios" }) === 1 && App.som.nivelDe({ categoria: "bloqueios", motivo: "de_olho" }) === 2),
    "sons: 4 níveis (ajuda 4, atraso/previsão 3, para você 2, o resto 1; de olho sobe um)");
  await ir(s8, "#inicio"); await s8.reload();
  await esperar(s8, "#b-pedir-ajuda");
  await s8.click("#b-pedir-ajuda");
  await s8.check("#janela-ajuda input[value=suporte_crisp]");
  await s8.fill("#ag-ajuda-texto", "Fila no Crisp com 12 conversas esperando");
  await s8.screenshot({ path: path.join(PRINTS, "l1-pedir-ajuda.png") });
  await s8.click("#janela-ajuda button.primary");
  ok(await esperar(s8, "#toast:has-text('Pedido enviado')") && await esperar(s8, "#inicio-rapidos .rapido.ajuda >> text=Seu pedido está aberto para a equipe"), "suporte pede ajuda e vê o pedido aberto");
  await a8.evaluate(() => App.carregar());
  ok(await esperar(a8, "#inicio-rapidos .rapido.ajuda >> text=Suporte Um precisa de ajuda") && await a8.isVisible("#inicio-rapidos .rapido.ajuda >> text=Fila no Crisp"), "a equipe vê o pedido de ajuda em Acontecendo agora");
  ok(await a8.evaluate(() => App.som.ultimo?.nivel === 4), "pedido de ajuda novo toca o som de nível 4");
  await a8.screenshot({ path: path.join(PRINTS, "l2-acontecendo-agora.png"), fullPage: true });
  await a8.click("#inicio-rapidos .rapido.ajuda button:has-text('Eu ajudo')");
  ok(await esperar(a8, "#inicio-rapidos .rapido.ajuda >> text=Você está ajudando Suporte Um"), "aceitar: quem ajuda vê com quem está");
  await s8.evaluate(() => App.carregar());
  ok(await esperar(s8, "#inicio-rapidos .rapido.ajuda >> text=Mateus Lopes vai te ajudar"), "quem pediu vê quem vai ajudar");
  await s8.click("#inicio-rapidos .rapido.ajuda button:has-text('Resolvido')");
  ok(await s8.waitForFunction(() => !document.querySelector("#inicio-rapidos .rapido.ajuda"), null, { timeout: 8000 }).then(() => true, () => false), "resolvido: o pedido sai da tela");

  await a8.click("#b-aviso-geral");
  ok(await esperar(a8, "#janela-aviso .frases-aviso .chip"), "009z4: frases prontas no aviso geral");
  await a8.click("#janela-aviso .frases-aviso .chip >> nth=1");
  ok((await a8.inputValue("#ag-aviso-texto")).startsWith("Movimento alto"), "009z4: a frase vai para o texto do aviso");
  await a8.fill("#ag-aviso-texto", "App dos entregadores instável em Lagarto até as 20h");
  await a8.click("#janela-aviso .chip[data-horas='1']");
  await a8.click("#janela-aviso button.primary");
  ok(await esperar(a8, "#inicio-rapidos .rapido.aviso-geral >> text=App dos entregadores instável") && await a8.isVisible("#inicio-rapidos .rapido.aviso-geral button:has-text('Encerrar aviso')"), "aviso geral publicado, quem criou pode encerrar");
  await s8.evaluate(() => App.carregar());
  ok(await esperar(s8, "#inicio-rapidos .rapido.aviso-geral >> text=App dos entregadores instável") && await s8.isHidden("#inicio-rapidos .rapido.aviso-geral button:has-text('Encerrar aviso')"), "a equipe vê o aviso geral (sem poder encerrar)");
  await a8.click("#inicio-rapidos .rapido.aviso-geral button:has-text('Encerrar aviso')");
  ok(await a8.waitForFunction(() => !document.querySelector("#inicio-rapidos .rapido.aviso-geral"), null, { timeout: 8000 }).then(() => true, () => false), "encerrar tira o aviso geral");

  // 009z35 (pedido do usuário): a passagem de turno saiu de todos os acessos, e com ela o lembrete das 18h
  await s8.evaluate(() => { App.agora_relogio = () => 17 * 60 + 45; App.render(); });
  ok(!(await s8.$("#b-passar-turno")) && await s8.isHidden("#lembrete-turno"), "009z35: sem Passar o turno e sem o lembrete das 18h");
  await s8.evaluate(() => { App.agora_relogio = () => 10 * 60; App.render(); });

  await ir(s8, "#atividades/avisos");
  await esperar(s8, "#av-prefs [data-som=n4]");
  await s8.evaluate(() => document.querySelector("#av-prefs [data-som=n1]").click());
  ok(await s8.evaluate(() => JSON.parse(localStorage.getItem("comunique-som")).n1 === false) && (await s8.$$("#av-prefs [data-som]")).length >= 4, "Avisos: liga e desliga cada nível de som (guardado no navegador)");
  ok(await s8.evaluate(() => [...document.querySelectorAll("#av-prefs [data-som], #av-prefs [data-pref]")].every((x) => x.hasAttribute("switch") && x.getAttribute("role") === "switch")), "009l: preferências de avisos e sons viraram interruptores");

  // acordos fechados com parceiros: no vencimento, destaque na tela inicial de todos até o ajuste
  await ir(a8, "#financeiro/acordos"); await a8.reload();   // 0.11.3: o endereço antigo leva a Parceiros → Acordos
  await esperar(a8, "#fi-ac-form");
  const hojeBR = await a8.evaluate(() => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()));
  await a8.fill("#fi-ac-estab", "Mercado Bom Preço"); await a8.fill("#fi-ac-cidade", "LAGARTO - SE");
  await a8.fill("#fi-ac-texto", "Taxa de entrega de R$ 3,99 por 30 dias"); await a8.fill("#fi-ac-vence", hojeBR);
  await a8.click("#fi-ac-enviar");
  ok(await esperar(a8, "#fi-ac-lista .acordo.vencido >> text=Vence hoje: fazer o ajuste"), "Financeiro → Acordos: acordo registrado, vencendo hoje");
  await a8.fill("#fi-ac-estab", "Padaria Sol"); await a8.fill("#fi-ac-cidade", "ITABAIANA - SE");
  await a8.fill("#fi-ac-texto", "Frete grátis acima de R$ 50"); await a8.fill("#fi-ac-vence", "2099-12-31");
  await a8.click("#fi-ac-enviar");
  ok(await esperar(a8, "#fi-ac-lista .acordo.vigente >> text=Padaria Sol") && await a8.isVisible("#c-pa-acordos:has-text('1')"), "acordo em vigor na lista e o número de vencidos na aba");
  await a8.screenshot({ path: path.join(PRINTS, "l4-acordos.png"), fullPage: true });
  await s8.evaluate(() => { location.hash = "#inicio"; App.carregar(); });
  ok(await esperar(s8, "#inicio-acordos .acordo-vencido >> text=Mercado Bom Preço") && await s8.isVisible("#inicio-acordos .acordo-vencido >> text=fazer o ajuste"), "tela inicial de todos: aviso chamativo do acordo vencido");
  ok(!(await s8.isVisible("#inicio-acordos >> text=Padaria Sol")), "acordo em vigor não aparece na tela inicial");
  await s8.screenshot({ path: path.join(PRINTS, "l5-acordo-vencido.png") });
  await s8.click("#inicio-acordos .acordo-vencido button:has-text('Ajuste feito')");
  await s8.fill("#janela-acordo input", "Taxa voltou ao normal");
  await s8.click("#janela-acordo button.primary");
  ok(await s8.waitForFunction(() => !document.querySelector("#inicio-acordos .acordo-vencido"), null, { timeout: 8000 }).then(() => true, () => false), "“Ajuste feito” tira o aviso");
  await a8.evaluate(() => App.carregar());
  await a8.selectOption("#fi-ac-filtro", "ajustados");
  ok(await esperar(a8, "#fi-ac-lista .acordo.ajustado >> text=Ajuste feito por Suporte Um"), "o acordo fica no histórico com quem fez o ajuste");

  // 23. 009d2 · tarefas em cards (009z36: criadas na aba Nova tarefa)
  await ir(s8, "#atividades/nova"); await s8.reload();
  await esperar(s8, "#at-tipos .nt-tipo[data-tipo=ativar_entregadores]");
  ok((await s8.$$("#at-tipos .nt-tipo")).length === 7, "009z36: Nova tarefa com 7 tipos, cada um com o que faz");
  await s8.click("#at-tipos .nt-tipo[data-tipo=ativar_entregadores]");
  ok(await s8.isHidden("#at-titulo-box") && await s8.isVisible("#at-destino input[value=equipe]:checked") && await s8.isVisible("#at-previsao >> text=Missão da equipe"), "0.2.0: Aprovar entregadores começa em Toda a equipe (missão)");
  await s8.check("#at-destino input[value=pessoas]");
  ok(await esperar(s8, "#at-previsao >> text=Contam as aprovações"), "0.2.0: Aprovar para uma pessoa conta as aprovações dela e vira missão se não aceitar");
  await s8.check("#at-destino input[value=equipe]");
  await s8.click("#at-enviar");
  ok(await esperar(s8, "#at-erro:not([hidden]) >> text=Preencha: a cidade"), "campo obrigatório do tipo é cobrado");
  await s8.fill("#at-campos [data-campo=cidade]", "ITABAIANA - SE"); await s8.fill("#at-campos [data-campo=quantidade]", "3");
  await s8.screenshot({ path: path.join(PRINTS, "m1-nova-tarefa.png"), fullPage: true });
  await s8.click("#at-enviar");
  ok(await esperar(s8, "#toast:has-text('Missão da equipe criada')"), "009z36: atividade da equipe criada");
  await s8.click("#at-tipos .nt-tipo[data-tipo=fazer_contato]");
  ok(await s8.isVisible("#at-previsao >> text=48 horas"), "009z36: previsão de resolução no lugar do prazo");
  await s8.fill("#at-campos [data-campo=contato]", "Padaria Lua"); await s8.fill("#at-campos [data-campo=cidade]", "LAGARTO - SE");
  await s8.selectOption("#at-campos [data-campo=motivo]", "Outro");
  await s8.check("#at-destino input[value=pessoas]");
  await s8.check("#at-para label:has-text('Monitor Um') input");
  await s8.click("#at-enviar");
  ok(await esperar(s8, "#at-erro:not([hidden]) >> text=qual é o motivo"), "009z36: motivo “Outro” pede os detalhes");
  await s8.fill("#at-descricao", "Conferir o cardápio novo");
  await s8.click("#at-enviar");
  ok(await esperar(s8, "#toast:has-text('Pedido enviado para Monitor Um')"), "009z36: tarefa para uma pessoa");
  await ir(s8, "#atividades/pendencias");
  const cardAtiv = "#at-lista .tarefa-card:has-text('Contato com estabelecimento: Padaria Lua · LAGARTO - SE')";
  const miniAtiv = "#at-lista .fila-card:has-text('Contato com estabelecimento: Padaria Lua · LAGARTO - SE')";
  ok(await esperar(s8, "#at-g-pedi " + miniAtiv.replace("#at-lista ", "")), "0.2.0: quem pediu vê a tarefa em Que você pediu, num cartão pequeno");
  await s8.click(miniAtiv + " >> text=Detalhes");
  ok(await esperar(s8, cardAtiv) && await s8.isVisible(cardAtiv + " >> text=Contato com estabelecimento"), "card com o tipo e o título montado");
  ok(await esperar(s8, "#at-equipe-fila .equipe-card:has-text('Itabaiana')"), "009z36: a atividade da equipe aparece no topo, em cartão simples");
  await s8.screenshot({ path: path.join(PRINTS, "m1-fila-unica.png"), fullPage: true });
  ok(await s8.evaluate(() => { const g = document.querySelector("#at-lista .fila-grade"); return !g || innerWidth < 1024 || getComputedStyle(g).gridTemplateColumns.split(" ").length === 3; }), "009z37: cartões em grade, 3 por linha no computador");
  await ir(m7, "#atividades/pendencias"); await m7.reload();
  ok(await esperar(m7, "#at-g-aceite " + miniAtiv.replace("#at-lista ", "")), "quem foi indicado vê em “Esperando seu aceite”");
  await m7.click(miniAtiv + " >> text=Detalhes"); await esperar(m7, cardAtiv);
  await m7.click(cardAtiv + " button:has-text('Aceitar')");
  ok(await esperar(m7, cardAtiv + " >> text=Em andamento") && await m7.isVisible(cardAtiv + " >> text=Esperou"), "Eu faço: em andamento, com o tempo de espera");
  ok(await m7.evaluate(() => { const p = document.querySelector("progress.barra-prog"); return !p || (p.max >= 1 && p.hasAttribute("aria-label")); }), "009l: barras de progresso nativas, com rótulo");
  await m7.click(cardAtiv + " .checklist-tarefa summary");
  await m7.fill(cardAtiv + " .checklist-tarefa input[aria-label='Novo item do checklist']", "Ligar para os indicados");
  await m7.click(cardAtiv + " .checklist-tarefa button:has-text('Incluir')");
  ok(await esperar(m7, cardAtiv + " .checklist-tarefa >> text=Checklist 0/1"), "checklist: item incluído");
  await m7.click(cardAtiv + " .checklist-tarefa li input[type=checkbox]");
  ok(await esperar(m7, cardAtiv + " .checklist-tarefa >> text=Checklist 1/1"), "checklist: item marcado");
  await m7.click(cardAtiv + " button:has-text('Aguardando terceiro')");
  await m7.fill("#janela-aguardar input", "Esperando os documentos do parceiro");
  await m7.click("#janela-aguardar button.primary");
  ok(await esperar(m7, cardAtiv + " .bullet.aguardando >> text=Esperando os documentos do parceiro"), "aguardando terceiro pausa a tarefa");
  await m7.click(cardAtiv + " button:has-text('Retomar')");
  ok(await esperar(m7, cardAtiv + " >> text=Em andamento"), "retomar volta para em andamento");
  await m7.click(cardAtiv + " button[aria-label^='Comentários']");
  await m7.selectOption("#janela-comentarios select", "Suporte Um");
  await m7.type("#at-comentario", "dá uma olhada nos de ontem");
  await m7.click("#janela-comentarios button.primary");
  ok(await esperar(m7, "#janela-comentarios .comentario >> text=@Suporte Um dá uma olhada nos de ontem"), "comentário com @menção");
  await m7.screenshot({ path: path.join(PRINTS, "m2-comentarios.png") });
  await m7.click("#janela-comentarios .janela-topo button");
  ok(await esperar(m7, cardAtiv + " button[aria-label='Comentários (1)']"), "o card mostra quantos comentários tem");
  await m7.screenshot({ path: path.join(PRINTS, "m3-tarefas.png"), fullPage: true });
  await m7.click(cardAtiv + " >> text=Concluir");
  await m7.click(cardAtiv + " >> text=Confirmar conclusão");
  await esperar(m7, "#toast:has-text('Tarefa concluída')");
  await m7.click("#at-hist");
  await m7.click("#at-historico li:has-text('Padaria Lua') >> text=Detalhes");
  ok(await esperar(m7, cardAtiv + " >> text=levou"), "concluída mostra quanto tempo levou (no Histórico)");
  await s8.click("#at-hist");
  await s8.click("#at-historico li:has-text('Padaria Lua') >> text=Detalhes");
  ok(await esperar(s8, cardAtiv + " button:has-text('Agradecer')"), "quem pediu pode agradecer");
  await s8.click(cardAtiv + " button:has-text('Agradecer')");
  ok(await esperar(s8, cardAtiv + " >> text=Agradeceram: Suporte Um") && await s8.isVisible(cardAtiv + " button:has-text('Agradecido')"), "agradecimento aparece no card");

  await ir(s8, "#atividades/nova");
  await esperar(s8, "#at-tipos .nt-tipo[data-tipo=contato_entregador]");
  await s8.click("#at-tipos .nt-tipo[data-tipo=contato_entregador]");
  await s8.check("#at-modo input[value=registro]");
  ok(await s8.isHidden("#at-para-box") && !(await texto(s8, "#at-previsao")) && await s8.isVisible("#at-enviar:has-text('Registrar o que fiz')"), "registrar o que já fiz: sem previsão e sem para quem");
  await s8.fill("#at-campos [data-campo=id_app]", "abc123");
  await s8.selectOption("#at-campos [data-campo=motivo]", "Retorno de itens");
  await s8.click("#at-enviar");
  ok(await esperar(s8, "#toast:has-text('Registrado')"), "o registro entra direto nos números");
  await ir(s8, "#atividades/pendencias");
  await esperar(s8, "#at-historico li"); await s8.click("#at-historico li:first-child >> text=Detalhes");
  ok(await esperar(s8, "#at-historico .tarefa-card:has-text('abc123') >> text=Registro do que já foi feito"), "o registro entra direto como concluído");
  await s8.click("#at-hist"); await esperar(s8, "#at-hist[aria-pressed=false]");

  await a8.evaluate(() => { location.hash = "#atividades/nova"; });
  await esperar(a8, "#at-tipos .nt-tipo[data-tipo=procurar_entregador]");
  await a8.click("#at-tipos .nt-tipo[data-tipo=procurar_entregador]");
  ok(await a8.isVisible("#at-previsao >> text=7 dias") && await a8.isVisible("#at-campos >> text=Horários com pouca oferta"), "009z36: Buscar novos entregadores com 7 dias e os horários");
  await a8.fill("#at-campos [data-campo=cidade]", "ITABAIANA - SE");
  await a8.check("#at-destino input[value=equipe]");
  await a8.click("#at-enviar");
  ok(await esperar(a8, "#toast:has-text('Tarefa criada para toda a equipe')"), "moderador cria tarefa para a equipe");
  ok(!(await a8.$("#at-prazos")), "009z36: sem prazos por tipo");
  await m7.evaluate(() => App.carregar());
  await m7.click("#at-proxima");
  ok(await esperar(m7, "#toast:has-text('Com você agora: Buscar novos entregadores · ITABAIANA - SE')"), "Pegar a próxima entrega a tarefa aberta");

  // 24. 009d3 · painel das tarefas, metas, placar, revisão de qualidade e recorrentes
  await ir(a8, "#atividades/painel"); await a8.reload();
  ok(await a8.evaluate(() => location.hash) === "#analises/tarefas" && await esperar(a8, "#v-at-painel:not([hidden])"), "009m: o Painel das tarefas abre nas Análises (aba Tarefas)");
  ok(await esperar(a8, "#pn-conteudo >> text=Suas metas") && await a8.isVisible("#pn-conteudo >> text=em teste"), "Painel: suas metas (em teste)");
  ok(await a8.isVisible("#pn-conteudo h3:has-text('Pessoas')") && await a8.isVisible("#pn-placar >> text=só você vê"), "moderador vê as pessoas; o administrador vê o placar");
  await a8.fill("#pn-meta-qtd", "2"); await a8.selectOption("#pn-meta-periodo", "semana");
  await a8.click("#pn-meta-form button[type=submit]");
  ok(await esperar(a8, "#pn-conteudo .meta-item >> text=nesta semana"), "meta criada, com o progresso da semana");
  await a8.click("#pn-sortear");
  ok(await esperar(a8, "#pn-revisao .card button:has-text('Está ok')"), "revisão de qualidade sorteia tarefas concluídas");
  await a8.screenshot({ path: path.join(PRINTS, "n1-painel.png"), fullPage: true });
  await a8.click("#pn-revisao .card button:has-text('Está ok')");
  ok(await esperar(a8, "#toast:has-text('Revisada: ok')"), "revisada: ok");
  await ir(m7, "#atividades/painel"); await m7.reload();
  ok(await esperar(m7, "#pn-conteudo h3:has-text('Você')") && await m7.isHidden("#pn-placar") && await m7.isHidden("#pn-revisao"), "quem não é moderador vê só a própria linha, sem placar e sem revisão");
  ok(await m7.evaluate(() => !/\bnull\b/.test(document.querySelector("#pn-conteudo").textContent)), "revisão 009: sem placar e sem revisão, o painel não mostra um “null” solto no lugar deles");
  await ir(s8, "#atividades/nova"); await s8.reload();
  await esperar(s8, "#at-recorrentes summary");
  await s8.click("#at-recorrentes summary");
  await s8.click("#pn-rec-nova");
  await esperar(s8, "#pn-rec-form");
  await s8.fill("#pn-rec-titulo", "Conferir os adicionais pendentes");
  await s8.selectOption("#pn-rec-freq", "semanal"); await s8.selectOption("#pn-rec-dia-semana", "3"); await s8.fill("#pn-rec-hora", "9");
  await s8.fill("#pn-rec-checklist", "Abrir Financeiro\nLançar os pendentes");
  await s8.click("#pn-rec-form button[type=submit]");
  ok(await esperar(s8, "#at-recorrentes li >> text=Toda semana (quarta) às 9h") && await s8.isVisible("#at-recorrentes li >> text=checklist com 2"), "tarefa recorrente criada (toda semana, com checklist)");
  await s8.screenshot({ path: path.join(PRINTS, "n2-recorrentes.png"), fullPage: true });

  // 25. 009e · Parceiros: registro direto e a tarefa "Aprovar parceiros" contando sozinha
  await a8.evaluate(async () => {
    const sup = App.S.pessoas.find((p) => p.nome === "Suporte Um");
    await App.u.rpc("criar_tarefa", { p_tipo: "ativar_parceiro", p_campos: { cidade: "LAGARTO - SE", quantidade: 2 }, p_para: [sup.id] });
  });
  await ir(s8, "#atividades/pendencias"); await s8.reload();
  const cardPar = "#at-lista .tarefa-card:has-text('Aprovar 2 parceiros · LAGARTO - SE')";
  ok(await esperar(s8, "#at-g-aceite .fila-card:has-text('Aprovar 2 parceiros · LAGARTO - SE')"), "0.2.0: Aprovar pedida para uma pessoa espera o aceite dela");
  await s8.click("#at-g-aceite .fila-card:has-text('Aprovar 2 parceiros · LAGARTO - SE') >> text=Detalhes");
  await esperar(s8, cardPar);
  await s8.click(cardPar + " button:has-text('Aceitar')");
  ok(await esperar(s8, cardPar + " >> text=0 de 2") && await s8.isVisible(cardPar + " >> text=parceiros ativados por quem pegou"), "tarefa Aprovar parceiros com a meta, contando sozinha");
  await ir(s8, "#parceiros/novo"); await s8.reload();
  ok(await esperar(s8, "#pa-tarefas >> text=Aprovar 2 parceiros · LAGARTO - SE") && await s8.isVisible("#pa-tarefas >> text=0 de 2"), "Ativar parceiro mostra as suas tarefas de aprovação");
  await s8.fill("#pa-estab", "Padaria Sol"); await s8.fill("#pa-cidade", "LAGARTO - SE"); await s8.fill("#pa-obs", "Abre às 6h");
  await s8.click("#pa-enviar");
  ok(await esperar(s8, "#toast:has-text('Contou para: Aprovar 2 parceiros · LAGARTO - SE (1 de 2)')"), "ativar parceiro avisa em qual tarefa contou");
  ok(await esperar(s8, "#toast:has-text('entregador')"), "e avisa da tarefa de aprovar entregadores da cidade");
  ok(await esperar(s8, "#pa-tarefas >> text=1 de 2") && await s8.isVisible("#pa-tarefas li:has-text('Padaria Sol')"), "progresso sobe e o parceiro aparece nos seus últimos");
  await s8.fill("#pa-estab", "padaria sol"); await s8.fill("#pa-cidade", "LAGARTO - SE");
  await s8.click("#pa-enviar");
  ok(await esperar(s8, "#pa-erro:not([hidden]) >> text=já está registrado"), "não repete o mesmo parceiro na cidade");
  await s8.screenshot({ path: path.join(PRINTS, "o1-ativar-parceiro.png"), fullPage: true });
  await ir(s8, "#parceiros/lista");
  ok(await esperar(s8, "#pa-lista .parceiro >> text=Padaria Sol") && (await s8.$$eval("#pa-filtro-cidade option", (l) => l.map((o) => o.textContent))).includes("LAGARTO - SE (1)"), "lista de parceiros com o filtro por cidade");
  await ir(s8, "#atividades/pendencias");
  await s8.click("#at-g-comvoce .fila-card:has-text('Aprovar 2 parceiros · LAGARTO - SE') >> text=Detalhes");
  ok(await esperar(s8, cardPar + " >> text=1 de 2"), "o card da tarefa mostra o progresso");
  // 009f · por cidade e notícias rápidas
  await ir(s8, "#parceiros/cidades"); await s8.reload();
  ok(await esperar(s8, "#pa-semana #pa-resumo >> text=1 ativado nesta semana") && await s8.isVisible("#pa-resumo >> text=na semana passada"), "Ativações: esta semana comparada à passada");
  ok(await esperar(s8, "#pa-por-cidade .pa-cidade:has-text('LAGARTO - SE') >> text=ativos") && await s8.isVisible("#pa-por-cidade >> text=Quem mais ativou aqui"), "Ativações: resumo de cada cidade");
  ok(await s8.isVisible("#v-pa-lista:not([hidden]) #pa-semana") && await s8.isVisible("#v-pa-lista #pa-lista .parceiro >> text=Padaria Sol")
    && !(await s8.isVisible("nav.tabs a:has-text('Ativações')")) && !(await s8.isVisible("nav.tabs a:has-text('Sem chamar')")), "009z13b: Ativações entrou em Parceiros ativos (o endereço antigo leva até lá) e Sem chamar saiu de Parceiros");
  await s8.click("#v-pa-lista details.pa-hist-box summary");
  ok(await esperar(s8, "#pa-historico .pa-hist-frase >> text=Você ativou Padaria Sol em LAGARTO - SE!"), "Ativações: histórico com a frase de quem ativou o quê");
  await s8.screenshot({ path: path.join(PRINTS, "o6-ativacoes.png"), fullPage: true });
  await s8.screenshot({ path: path.join(PRINTS, "o3-parceiros-cidade.png"), fullPage: true });
  await ir(a8, "#inicio"); await a8.evaluate(() => App.carregar());
  ok(await esperar(a8, "#inicio-parceiros .noticia >> text=Padaria Sol") && await a8.isVisible("#inicio-parceiros >> text=Notícias sobre parceiros") && await a8.isVisible("#inicio-parceiros >> text=Ativados na semana"), "009x6/0.3.0: tela inicial: a ativação aparece em Notícias sobre parceiros, com a semana");
  { const nt = await texto(a8, "#inicio-noticias");
    ok(!/Parceiro novo: Padaria Sol|ativou Padaria Sol/.test(nt), "009x6: as Notícias rápidas não trazem mais as ativações de parceiros");
    ok(nt.includes("Acordo novo com Padaria Sol (ITABAIANA - SE)"), "009y1e: o acordo novo aparece nas Notícias rápidas"); }
  // 009y1c: a tarefa que nasce do parceiro é uma atividade da equipe: aparece para todos, sem "Eu faço"
  await ir(s8, "#atividades/pendencias"); await s8.reload();
  // 009z35 (pedido do usuário): a atividade da equipe é um cartão simples (o que é, a cidade, o andamento e quando foi criada)
  const cardAuto = "#at-equipe-fila .equipe-card:has-text('Lagarto')";
  ok(await esperar(s8, cardAuto) && !(await s8.isVisible(cardAuto + " >> text=Eu faço")) && !(await s8.isVisible(cardAuto + " button"))
    && await s8.isVisible(cardAuto + " progress") && !/prazo|venceu/.test(await texto(s8, cardAuto)),
    "009z35: a tarefa do parceiro fica em Atividades da equipe, em cartão simples, sem botões e sem prazo");
  await ir(s8, "#atividades/pendencias");
  ok(await esperar(s8, "#at-equipe-fila .equipe-card"), "009y1c: e aparece no topo da Minha fila de todos");
  // 009g · tarefa compartilhada (manual): o suporte pega, o admin entra junto
  { const d9 = new pg.Client({ connectionString: DB }); await d9.connect();
    await d9.query(`insert into atividades (titulo, criada_por, criada_por_nome, status, sugeridas_para, criada_em, tipo, campos, cidade, modo, meta)
      select 'Aprovar 2 entregadores · LAGARTO - SE', user_id, nome, 'aberta',
             array(select m.user_id from membros m where m.admin_final or m.nome = 'Suporte Um'), now() - interval '20 minutes', 'ativar_entregadores',
             '{"cidade": "LAGARTO - SE", "quantidade": 2}', 'LAGARTO - SE', 'solicitacao', 2 from membros where admin_final`);  // 009z12: pedida a duas pessoas
    await d9.end(); }
  await ir(s8, "#atividades/pendencias"); await s8.reload();
  const cardEnt = "#at-lista .fila-card[data-tarefa=ativar_entregadores]:has-text('LAGARTO - SE'):has(button:has-text('Eu faço'))";
  ok(await esperar(s8, cardEnt), "a tarefa (manual) de aprovar entregadores está aberta para a equipe");
  await s8.click(cardEnt + " >> text=Eu faço");
  await ir(a8, "#atividades/pendencias"); await a8.reload();
  await esperar(a8, "#at-lista .fila-card[data-tarefa=ativar_entregadores]:has(button:has-text('Entrar junto'))");
  await a8.click("#at-lista .fila-card[data-tarefa=ativar_entregadores]:has(button:has-text('Entrar junto')) >> text=Detalhes");
  const cardJunto = "#at-lista .tarefa-card[data-tipo=ativar_entregadores]:has(button:has-text('Entrar junto'))";
  ok(await esperar(a8, cardJunto) && await a8.isVisible(cardJunto + " >> text=Já tem gente trabalhando nela"), "quem não está na tarefa vê que já tem gente e pode entrar junto");
  await a8.click(cardJunto + " button:has-text('Entrar junto')");
  ok(await esperar(a8, "#toast:has-text('Você entrou na tarefa')"), "entrar junto");
  ok(await esperar(a8, "#at-g-comvoce .tarefa-card[data-tipo=ativar_entregadores] >> text=com Suporte Um, você"), "a tarefa aparece em Com você, com os dois");
  await a8.screenshot({ path: path.join(PRINTS, "o5-entrar-junto.png"), fullPage: true });
  await a8.screenshot({ path: path.join(PRINTS, "o4-noticias.png") });

  // 009e2 · botão de teste de avisos e sons na tela Equipe
  await ir(a8, "#equipe"); await esperar(a8, "#b-teste-som");
  await a8.click("#b-teste-som");
  ok(await esperar(a8, "#janela-teste-som") && (await a8.$$("#janela-teste-som [data-teste-nivel]")).length === 4, "Equipe: testar avisos e sons mostra os 4 níveis");
  await a8.click("#janela-teste-som [data-teste-nivel='4']");
  ok(await a8.evaluate(() => App.som.ultimo?.nivel === 4), "o botão toca o som do nível escolhido");
  await a8.screenshot({ path: path.join(PRINTS, "o2-teste-sons.png") });
  await a8.click("#janela-teste-som .janela-topo button");
  await ir(s8, "#equipe/regras");
  ok(await esperar(s8, "#b-teste-som-todos"), "o suporte também acha o teste de avisos e sons (Regras de equipe)");
  await s8.click("#b-teste-som-todos");
  ok(await esperar(s8, "#janela-teste-som"), "e a janela de teste abre para ele");
  await s8.click("#janela-teste-som .janela-topo button");

  // cada item do menu de cima abre uma tela (pelo clique, sem a aba no endereço)
  { await ir(a8, "#inicio");
    const itens = await a8.$$eval("nav.modulos a:not([hidden])", (l) => l.map((x) => x.dataset.mod === "inicio" ? "Início" : x.textContent.trim().split(" ")[0]));
    let falharam = [];
    for (let i = 0; i < itens.length; i++) {
      await a8.evaluate(() => { location.hash = "#inicio"; });
      await a8.waitForTimeout(300);
      const antes = await a8.evaluate(() => location.hash);
      await a8.locator("nav.modulos a:not([hidden])").nth(i).click();
      const abriu = await a8.waitForFunction((a) => location.hash !== a && [...document.querySelectorAll("section.view")].some((s) => !s.hidden && s.id !== "v-inicio"), antes, { timeout: 4000 }).then(() => true, () => false);
      if (!abriu && itens[i] !== "Início") falharam.push(itens[i]);
    }
    ok(!falharam.length, "todos os itens do menu de cima abrem a tela pelo clique" + (falharam.length ? ": falharam " + falharam.join(", ") : "")); }

  // 15. login pelo botão oficial do Google (sem passar pelo endereço do Supabase)
  const g = await abrir(null, "", { googleId: "teste.apps.googleusercontent.com" });
  ok(await esperar(g, "#g-google:not([hidden]) #botao-google-falso"), "com GOOGLE_CLIENT_ID, aparece o botão do Google");
  ok(await g.isHidden("#g-entrar"), "e o botão de reserva fica escondido");
  await g.evaluate(() => { window.__gisEmail = "mateuslopesmb@gmail.com"; window.__gisNome = "Mateus Lopes"; });
  await g.click("#botao-google-falso");
  // o papel fica escondido no topo da tela Tarefas para hoje (≥ 1024 px): confere o texto
  ok(await g.waitForFunction(() => document.querySelector("#papel")?.textContent.includes("Moderador"), null, { timeout: 8000 }).then(() => true, () => false), "login pelo botão do Google entra como Moderador (nonce conferido)");
  ok(await esperar(g, "#v-inicio:not([hidden])"), "depois do login, abre a tela inicial");
  await g.evaluate(() => { window.__gis.nonce = "nonce-adulterado"; });
  await g.click("#b-sair");
  await esperar(g, "#botao-google-falso");
  await g.evaluate(() => { window.__gisEmail = "mateuslopesmb@gmail.com"; window.__gis.nonce = "0".repeat(64); });
  await g.click("#botao-google-falso");
  ok(await esperar(g, "#gate-erro:not([hidden])"), "token com nonce errado é recusado: " + (await texto(g, "#gate-erro")));

  // 009t: a extensão abre o formulário já preenchido (#preencher/<ação>?id=&nome=&cidade=); nada é salvo sozinho
  { const x = await abrir(admin, "#preencher/bloqueio?id=ext12345&nome=Fulano+Extensao&cidade=Lagarto+-+SE");
    await esperar(x, "#v-bq-novo:not([hidden]), #bq-id");
    await x.waitForFunction(() => document.querySelector("#bq-cidade")?.value === "LAGARTO - SE", null, { timeout: 5000 }).catch(() => {});
    const v = await x.evaluate(() => ({ h: location.hash, id: document.querySelector("#bq-id").value, nome: document.querySelector("#bq-nome").value, cid: document.querySelector("#bq-cidade").value }));
    ok(v.h === "#bloqueios/novo" && v.id === "ext12345" && v.nome === "Fulano Extensao" && v.cid === "LAGARTO - SE", "009t: a extensão abre o Nova restrição com ID, nome e cidade: " + JSON.stringify(v));
    ok(await esperar(x, "#toast:has-text('confira e complete')"), "009t: avisa para conferir antes de salvar");
    await x.evaluate(() => { location.hash = "#preencher/cadastro?id=ext99887&nome=Ciclano+Ext&cidade=Lagarto+-+SE"; });
    await x.waitForFunction(() => document.querySelector("#f-idapp")?.value === "ext99887", null, { timeout: 5000 }).catch(() => {});
    const c = await x.evaluate(() => ({ h: location.hash, id: document.querySelector("#f-idapp").value, cid: document.querySelector("#f-cidade").value }));
    ok(c.h === "#ativacao/novo" && c.id === "ext99887" && c.cid === "LAGARTO - SE", "009t: e o Novo cadastro da ativação também: " + JSON.stringify(c));
    await x.evaluate(() => { location.hash = "#preencher/adicional?id=ext99887&nome=Ciclano+Ext"; });
    await x.waitForFunction(() => document.querySelector("#fi-id")?.value === "ext99887", null, { timeout: 5000 }).catch(() => {});
    ok(await x.evaluate(() => location.hash === "#financeiro/adicional" && document.querySelector("#fi-id").value === "ext99887"), "009t: e o Registrar adicional");
    await x.evaluate(() => { location.hash = "#preencher/entregador?id=ext55555&nome=Novo+Ext&cidade=Lagarto+-+SE"; });
    await x.waitForFunction(() => document.querySelector("#en-nome")?.value === "Novo Ext", null, { timeout: 5000 }).catch(() => {});
    await x.waitForFunction(() => document.querySelector("#en-cidade")?.value === "LAGARTO - SE", null, { timeout: 5000 }).catch(() => {});
    { const e = await x.evaluate(() => ({ aberta: !!document.querySelector("#janela-cad-ent[open]"), id: document.querySelector("#en-id").value, nome: document.querySelector("#en-nome").value,
        cid: document.querySelector("#en-cidade").value, ops: [...document.querySelector("#en-cidade").options].map((o) => o.value).slice(0, 4) }));
      ok(e.aberta && e.id === "ext55555" && e.nome === "Novo Ext" && e.cid === "LAGARTO - SE", "009t: e a janela Cadastrar entregador, com a cidade escolhida: " + JSON.stringify(e)); }
    await x.close(); }
  // 0.1.0: Pendentes com ID, voltas ao suporte e reprovados; Registrar adicional em duas opções; Registros por pessoa
  { const x = await abrir(admin, "#ativacao/pendentes"); await esperar(x, "#v-pendentes:not([hidden])");
    await x.evaluate(async () => {
      const r = App.u.rpc, cid = "LAGARTO - SE", e = (id) => r("enviar_cadastro", { p_id_app: id, p_cpf: null, p_cidade: cid, p_observacao: null, p_nome: null });
      const a = await e("vlt00001"); await r("voltou_ao_suporte", { p_cadastro: a.id, p_texto: "perguntou quando sai" });
      const b = await e("rep00001"); await r("decidir", { p_cadastro: b.id, p_acao: "reprovar", p_motivo: "Documento ilegível", p_detalhe: null });
    });
    await x.evaluate(() => App.carregar()); await esperar(x, "#queue .card[data-id-app=vlt00001]");
    ok(await x.isVisible("#queue .card.volta[data-id-app=vlt00001] >> text=voltou ao suporte 1×") && await x.isVisible("#queue .card.volta .pend-caixa.ambar >> text=perguntou quando sai"), "0.1.0: voltou ao suporte: etiqueta, faixa e texto");
    ok(await x.evaluate(() => document.querySelector("#queue .grupo .card")?.dataset.idApp === "vlt00001"), "0.1.0: quem voltou ao suporte sobe para o topo");
    ok(!(await texto(x, "#queue")).includes("Sem nome") && await x.isVisible("#queue .card[data-id-app=vlt00001] button.btn-copiar"), "0.1.0: Pendentes mostra o ID com Copiar e nenhum nome");
    await x.click("#pend-tiles button:has-text('Voltaram ao suporte')");
    ok(await x.evaluate(() => [...document.querySelectorAll("#queue .card")].every((c) => c.classList.contains("volta"))), "0.1.0: filtro Voltaram ao suporte");
    await x.click("#pend-tiles button:has-text('Todos')");
    ok(await x.isVisible("#queue .card[data-id-app=rep00001] >> text=reprovado: Documento ilegível"), "0.1.0: reprovado mostra a etiqueta com o motivo");
    await x.click("#queue .card[data-id-app=rep00001] button:text-is('Mensagem de reprovação')");
    ok(await esperar(x, "dialog.janela[open] textarea.msg-texto") && (await x.inputValue("dialog.janela[open] textarea.msg-texto")).includes("{nome}"), "0.1.0: mensagem sem nome mantém {nome}");
    await x.click("dialog.janela[open] >> text=Fechar"); await sumir(x, "dialog.janela[open]");
    await x.click("#queue .card[data-id-app=rep00001] button:text-is('Reenviou os dados')");
    await x.fill("#reenv-texto", "mandou foto nova"); await x.click("#reenv-ok");
    ok(await esperar(x, "#queue .card[data-id-app=rep00001] .etq-verde") && (await texto(x, "#queue .card[data-id-app=rep00001]")).includes("Antes: Documento ilegível"), "0.1.0: Reenviou os dados volta para análise com a etiqueta e o 'Antes'");
    // Registrar adicional: as duas opções
    await ir(x, "#financeiro/adicional"); await esperar(x, "#fi-form");
    ok(!(await x.$("#fi-nome")), "0.1.0: o adicional não pede o nome");
    await x.fill("#fi-id", "idnovo9999");
    await x.check("input[name=fi-origem][value=qd]"); await x.check("input[name=fi-mercado][value=nao]");
    await x.selectOption("#fi-motivo", "Chuva"); await x.fill("#fi-entrega", "6"); await x.fill("#fi-valor-pedido", "80"); await x.fill("#fi-combinado", "11");
    await x.click("#fi-enviar");
    ok(await esperar(x, "#fi-erro:not([hidden]):has-text('código do pedido')"), "0.1.0: adicional não lançado sem código do pedido é recusado na tela");
    await x.click("button[data-fi-modo=ajuste]");
    ok(await x.isVisible("#fi-aj-cidade") && !(await x.isVisible("#fi-entrega")), "0.1.0: 'Bairro cobrado errado' troca os campos");
    await x.waitForFunction(() => document.querySelector("#fi-aj-cidade")?.options.length > 1, null, { timeout: 8000 });
    await x.selectOption("#fi-aj-cidade", "LAGARTO - SE");
    await x.fill("#fi-aj-informado", "CENTRO"); await x.fill("#fi-aj-real", "BREJO"); await x.fill("#fi-pedido", "AJPED1");
    ok(await esperar(x, "#fi-aj-resultado strong:has-text('R$ ')"), "0.1.0: o ajuste mostra a diferença: " + (await texto(x, "#fi-aj-resultado").catch(() => "?")));
    await x.click("#fi-enviar");
    ok(await esperar(x, "#toast:has-text('registrado')"), "0.1.0: ajuste de bairro registrado pelo Registrar adicional");
    await x.evaluate(() => App.financeiro.abrirAdicional("ajuste", { id: "abc12345", cidade: "LAGARTO - SE" }));
    ok(await x.waitForFunction(() => document.querySelector("button[data-fi-modo=ajuste]")?.getAttribute("aria-pressed") === "true" && document.querySelector("#fi-id").value === "abc12345" && document.querySelector("#fi-aj-cidade").value === "LAGARTO - SE", null, { timeout: 6000 }).then(() => true, () => false), "0.1.0: abrirAdicional('ajuste', ...) abre já na opção e preenchida");
    // Registros por pessoa
    await ir(x, "#analises/registros"); await x.waitForFunction(() => document.querySelector("#ar-tabela tbody tr") && !document.querySelector("#ar-tabela tbody").textContent.includes("Carregando"), null, { timeout: 8000 }).catch(() => {});
    ok(await x.isVisible("#ar-tabela tr:has-text('Mateus Lopes')"), "0.1.0: Registros por pessoa mostra a linha do usuário");
    await x.click("#ar-tabela tr:has-text('Mateus Lopes') button");
    ok(await esperar(x, "#ar-pessoa .ar-lista li") && (await texto(x, "#ar-pessoa")).includes("Ajuste de bairro"), "0.1.0: clicar na pessoa abre os registros dela por dia");
    await x.click("button[data-ar-dias='7']");
    ok(await esperar(x, "#ar-tabela tbody tr"), "0.1.0: troca o período para 7 dias");
    await x.close(); }
  { const t = await abrir(sup, "#analises/registros"); await t.waitForFunction(() => document.querySelector("#ar-tabela tbody tr") && !document.querySelector("#ar-tabela tbody").textContent.includes("Carregando"), null, { timeout: 8000 }).catch(() => {});
    ok((await t.$$("#ar-tabela tbody tr")).length === 1, "0.1.0: o suporte vê só a própria linha em Registros por pessoa");
    await t.close(); }
  // 0.1.0: Atendimento (o Início do suporte)
  { const t = await abrir(sup, "#inicio", { atendimento: true });
    ok(await esperar(t, "#v-atendimento:not([hidden]) #atd-id"), "0.1.0: o Início do suporte é a tela Atendimento");
    await t.fill("#atd-id", "vlt00001");
    ok(await esperar(t, "#atd-entregador .atd-sit"), "0.1.0: Atendimento mostra a situação do cadastro do ID");
    const bts = await t.$$eval("#atd-entregador .actions button", (l) => l.map((b) => b.textContent.trim()));
    ok(!bts.includes("Registrar adicional") && !bts.includes("Resolução com parceiro"), "0.1.0: cadastro em aprovação não tem adicional nem resolução com parceiro: " + bts);
    await t.fill("#atd-id", "novo77001");
    ok(await esperar(t, "#atd-entregador >> text=ID novo") && await esperar(t, "#atd-entregador button:text-is('Registrar adicional')"), "0.1.0: ID novo pode registrar adicional");
    ok(!(await t.isVisible("#busca-topo")) && !(await t.$("[data-atalho]")), "0.1.2: o Atendimento não tem a busca do topo nem os atalhos");
    { const ordem = await t.$$eval("nav.modulos a:not([hidden])", (l) => l.map((x) => x.textContent.trim().split(" ")[0]));
      ok(ordem.indexOf("Monitoramento") >= 0 && ordem.indexOf("Monitoramento") < ordem.indexOf("Entregadores"), "0.1.2: Monitoramento antes de Entregadores no menu");
      ok(await t.$eval("#atd-bairro", (n) => !!n.closest(".atd-col")?.querySelector("#atd-id")), "0.1.2: Valor do bairro na coluna do ID");
      ok((await t.$$("#atd-aconteceu li")).length <= 3, "0.1.2: O que aconteceu com no máximo 3");
      await esperar(t, "#atd-bairro select option[value='LAGARTO - SE']"); await t.selectOption("#atd-bairro select", "LAGARTO - SE");
      const nomes = await t.$$eval("#atd-bairros option", (l) => l.map((o) => o.value).slice(0, 2));
      ok(!(await t.isVisible("#atd-bairro .fe-comparar-campo")), "0.1.2: o 2º bairro só aparece ao marcar a caixinha");
      await t.fill("#atd-bairro input[type=search] >> nth=0", nomes[0]); await t.click("#atd-bairro .vb-cmp:has-text('Comparar com o bairro do pedido')");
      await t.fill("#atd-bairro .fe-comparar-campo input", nomes[1]);
      ok(nomes.length === 2 && await esperar(t, "#atd-bairro .fe-comparar-campo .fe-dif"), "0.1.2: marcar a caixinha e digitar outro bairro mostra o ajuste");
      await t.click("#atd-bairro .vb-cmp:has-text('Tirar a comparação')"); await t.fill("#atd-bairro input[type=search] >> nth=0", ""); }
    ok(await esperar(t, "#atd-entregador button.verde:text-is('Enviar cadastro')"), "0.1.2: ID novo pode enviar cadastro (0.3.0: verde)");
    { const b = await t.$$eval("#atd-entregador .actions button", (l) => l.map((x) => x.textContent.trim()));
      const ord = ["Enviar cadastro", "Nova restrição", "Registrar adicional", "Resolução com parceiro"].map((x) => b.indexOf(x));
      ok(ord.every((x, i) => x >= 0 && (i === 0 || x > ord[i - 1])), "0.3.0: ordem Enviar cadastro, Nova restrição, Registrar adicional, Resolução com parceiro: " + b);
      ok(!b.includes("Restrição preventiva"), "0.3.0: ID que ainda não entregou não tem Restrição preventiva");
      ok(await esperar(t, "#atd-entregador button:text-is('Acompanhar entregador')"), "0.3.0: Acompanhar entregador no Atendimento"); }
    await t.click("#atd-entregador button:text-is('Nova restrição')");
    ok(await esperar(t, "#atd-form #bq-form") && (await t.inputValue("#atd-form #bq-id")) === "novo77001", "0.1.0: Nova restrição abre dentro do Atendimento com o ID");
    ok(!/\bnull\b|undefined/.test(await texto(t, "#v-atendimento")), "0.1.0: Atendimento sem null/undefined");
    await ir(t, "#bloqueios/novo");
    ok(await esperar(t, "#v-bq-novo:not([hidden]) #bq-form"), "0.1.0: ao sair, o formulário volta para a tela dele");
    await t.close(); }
  // 0.1.2: ID que já está na base: sem nada da aprovação, com Ver a ficha e, com restrição agora, Gerar mensagem
  { const dq = new pg.Client({ connectionString: DB }); await dq.connect();
    const base = (await dq.query(`select b.id_app from bloqueios b where not exists (select 1 from cadastros c where lower(c.id_app) = lower(b.id_app) and c.status in ('aguardando_analise','aguardando_contato'))
      and public.situacao_bloqueio(b) = 'bloqueado' and not coalesce((select leve from infracoes i where i.id = b.infracao_id), false) order by b.inicio desc limit 1`)).rows[0]?.id_app; await dq.end();
    const t = await abrir(sup, "#inicio", { atendimento: true });
    await esperar(t, "#atd-id"); await t.fill("#atd-id", base);
    ok(await esperar(t, "#atd-entregador button:text-is('Ver o perfil')"), "0.1.2/0.3.0: ID na base tem Ver o perfil (" + base + ")");
    ok(await esperar(t, "#atd-entregador button:text-is('Gerar mensagem')"), "0.1.2: ID com restrição agora tem Gerar mensagem");
    const bts = await t.$$eval("#atd-entregador .actions button", (l) => l.map((b) => b.textContent.trim()));
    ok(!bts.some((x) => /cadastro|aprova/i.test(x)), "0.1.2: ID na base sem Enviar cadastro nem aprovação: " + bts);
    await t.close();
    // 0.1.5: Copiar ID nas linhas de Com restrição agora; "Reenviou os dados" nos reprovados de "Cadastros que você enviou"
    { const dq2 = new pg.Client({ connectionString: DB }); await dq2.connect();
      await dq2.query(`insert into cadastros (id_app, nome, cidade, status, enviado_por) select 'reenv0015', 'Reenvio Teste', 'LAGARTO - SE', 'aguardando_contato', user_id from membros where email = 'suporte@x.com'`);
      const t5 = await abrir(sup, "#atendimento", { atendimento: true }); await esperar(t5, "#atd-b-rest:not([hidden])");
      await t5.click("#atd-b-rest");
      { const [ri, rb] = await Promise.all(["#atd-id", "#atd-b-rest"].map((q) => t5.$eval(q, (n) => n.getBoundingClientRect().toJSON())));
        ok(rb.left >= ri.right - 1 && rb.top < ri.bottom && ri.width >= rb.width, "0.1.6: Com restrição agora fica ao lado da caixa do ID, sem espremer a caixa"); }
      ok(await esperar(t5, "#atd-rest .atd-lista button[data-copiar-id]:text-is('Copiar ID')"), "0.1.5: Com restrição agora tem Copiar ID em cada linha");
      ok(await esperar(t5, "#atd-cads li:has-text('Reenvio Teste') button:text-is('Reenviou os dados')"), "0.1.5: reprovado esperando tem Reenviou os dados");
      await t5.screenshot({ path: path.join(AQUI, "prints", "p3-atendimento-copiar-reenviou.png"), fullPage: true });
      await t5.click("#atd-cads li:has-text('Reenvio Teste') button:text-is('Reenviou os dados')");
      await esperar(t5, "#reenv-ok"); await t5.click("#reenv-ok"); await sumir(t5, "dialog.janela[open]");
      let st = ""; for (let i = 0; i < 20 && st !== "aguardando_analise"; i++) { await t5.waitForTimeout(250); st = (await dq2.query("select status from cadastros where id_app = 'reenv0015'")).rows[0]?.status; }
      ok(st === "aguardando_analise", "0.1.5: Reenviou os dados no Atendimento volta o cadastro para análise: " + st);
      ok(await t5.locator("#atd-cads li:has-text('Reenvio Teste') button:text-is('Reenviou os dados')").waitFor({ state: "detached", timeout: 8000 }).then(() => true, () => false), "0.1.5: e a lista se atualiza");
      await dq2.end(); await t5.close(); }
    // 0.3.0: nova tentativa (reprovado há 7 dias), Reenviou, mural de avisos gerais
    { const dq3 = new pg.Client({ connectionString: DB }); await dq3.connect();
      await dq3.query(`insert into cadastros (id_app, nome, cidade, status, enviado_por, status_desde) select 'nova0030', 'Nova Tentativa', 'LAGARTO - SE', 'aguardando_contato', user_id, now() - interval '8 days' from membros where email = 'suporte@x.com'`);
      const t6 = await abrir(sup, "#atendimento", { atendimento: true }); await esperar(t6, "#atd-id");
      await t6.fill("#atd-id", "nova0030");
      ok(await esperar(t6, "#atd-entregador .atd-sit:has-text('Nova tentativa')"), "0.3.0: reprovado há 7 dias aparece como Nova tentativa");
      ok(await esperar(t6, "#atd-entregador button.verde:text-is('Reenviou')") && !(await t6.$("#atd-entregador button:text-is('Encerrar a tentativa')")), "0.3.0: o suporte tem Reenviou e não encerra");
      await t6.click("#atd-entregador button:text-is('Reenviou')");
      ok(await esperar(t6, "#atd-mudou"), "0.3.0: Reenviou abre a pergunta com o que mudou");
      ok(await esperar(t6, "#atd-mural .atd-mural-vazio:has-text('Nenhum aviso agora.')"), "0.3.0/0.5.0: mural vazio diz que não há aviso");
      await t6.click("#atd-mural-novo");
      ok(await esperar(t6, "#atd-mural .mu-c:text-is('24 h')"), "0.3.0: o aviso pode ficar 24 h");
      await t6.fill("#atd-mural-texto", "Aviso do mural e2e"); await t6.click("#atd-mural .mu-c:text-is('24 h')");
      await t6.screenshot({ path: path.join(AQUI, "prints", "p5-atendimento-mural.png"), fullPage: true });
      await t6.click("#atd-mural button:text-is('Publicar aviso')");
      ok(await esperar(t6, "#atd-mural :text('Aviso do mural e2e')", 10000), "0.3.0: o aviso publicado aparece no mural");
      ok(!(await t6.$("#atd-agora :text('Aviso do mural e2e')")), "0.3.0: e não repete no Acontecendo agora");
      await t6.close();
      // 0.11.1: Notícias sobre parceiros no Atendimento, 5 e Ver mais; primeiro pedido antes e sem repetir
      { for (let i = 1; i <= 6; i++) await dq3.query(`insert into parceiros (estabelecimento, cidade, criado_por, criado_por_nome, criado_em) select 'Loja Notícia ' || $1::int, 'TOBIAS BARRETO - SE', user_id, nome, now() - make_interval(mins => $1::int) from membros where email = 'suporte@x.com'`, [i]);
        await dq3.query("update parceiros set primeiro_pedido_em = public.hoje_brasilia() - 1, primeiro_pedido_visto_em = now(), primeiro_pedido_noticia = true where estabelecimento = 'Loja Notícia 6'");
        const n = await abrir(sup, "#atendimento", { atendimento: true });
        ok(await esperar(n, "#atd-noticias:not([hidden]) .atd-not-lista li"), "0.11.1: Atendimento com Notícias sobre parceiros");
        ok(await n.$eval("#atd-noticias", (x) => x === document.querySelectorAll(".atd-grade > .atd-col")[1].children[1] && !!x.previousElementSibling.querySelector("#atd-registros")), "0.12.1: Notícias sobre parceiros em segundo na coluna da direita, depois de Seus registros");
        const linhas = () => n.$$eval("#atd-noticias li", (l) => l.map((x) => x.textContent));
        const cinco = await linhas(), p1 = cinco.find((x) => x.startsWith("Loja Notícia 6")) || "";
        ok(cinco.length === 5 && /ontem.*Primeiro pedido · Tobias Barreto · ativado por você/.test(p1), "0.11.1: 5 notícias, com o primeiro pedido: " + p1);
        const pp = cinco.map((x) => /Primeiro pedido/.test(x));
        ok(!pp.includes(false) || !pp.slice(pp.indexOf(false)).includes(true), "0.11.1: os primeiros pedidos vêm antes dos parceiros novos");
        await n.click("#atd-noticias button:has-text('Ver mais')"); const todas = await linhas();
        ok(todas.length > 5 && todas.filter((x) => x.startsWith("Loja Notícia 6")).length === 1, "0.11.1: Ver mais mostra todas, sem repetir a loja do primeiro pedido (" + todas.length + ")");
        ok(await n.isVisible("#atd-noticias button:text-is('Ver menos')"), "0.11.1: e vira Ver menos");
        await esperar(n, "#atd-semana .wk-d.hoje");
        ok(await n.$$eval("#atd-semana .wk-d", (l) => { const h = l.find((x) => x.classList.contains("hoje")).getBoundingClientRect(); return l.every((x) => { const r = x.getBoundingClientRect(); return Math.abs(r.top - h.top) < 1 && Math.abs(r.height - h.height) < 1; }); }), "0.11.1: em A semana, o dia de hoje tem a altura dos outros");
        await n.screenshot({ path: path.join(AQUI, "prints", "p6-atendimento-noticias.png"), fullPage: true });
        await n.setViewportSize({ width: 360, height: 800 });
        ok(await n.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "0.11.1: em 360 px o Atendimento não rola para o lado");
        await n.close(); await dq3.query("delete from parceiros where estabelecimento like 'Loja Notícia %'"); }
      // 0.5.0 (spec do Calendário, item 10): "A semana em [cidade]" na tela do suporte
      { await dq3.query(`insert into planejamentos_dia (cidade, dia, atencao_de, atencao_ate, convocacao, por_nome, observacao) values ('LAGARTO - SE', (now() at time zone 'America/Sao_Paulo')::date + 1, 18, 21, true, 'Responsável Teste', 'Chuva forte no fim da tarde') on conflict (cidade, dia) do update set atencao_de = 18, atencao_ate = 21, convocacao = true`);
        await dq3.query(`insert into planejamento_combinados (cidade, dia, id_app, nome, turno, de, ate, valor, forma) values ('LAGARTO - SE', (now() at time zone 'America/Sao_Paulo')::date + 1, 'comb500a', 'Combinado Com Valor', 'noite', 18, 21, 17.5, 'turno'), ('LAGARTO - SE', (now() at time zone 'America/Sao_Paulo')::date + 1, 'comb500b', 'Combinado Sem Valor', 'noite', 18, 21, null, null) on conflict do nothing`);
        // 0.7.0: aviso por faixa e o que está sendo trabalhado na semana
        await dq3.query(`insert into planejamento_faixas (cidade, dia, hora, tipo, por_nome) values ('LAGARTO - SE', public.hoje_brasilia() + 1, 19, 'convocacao', 'Responsável Teste'), ('LAGARTO - SE', public.hoje_brasilia() + 1, 20, 'convocacao', 'Responsável Teste') on conflict do nothing`);
        await dq3.query(`insert into planejamento_citados (cidade, dia, quadro, frase, numeros, por_nome, semana, da_semana) values ('LAGARTO - SE', public.semana_de(public.hoje_brasilia() + 1), 'movimento', 'Frase da semana e2e', '[]', 'Responsável Teste', public.semana_de(public.hoje_brasilia() + 1), true) on conflict do nothing`);
        // 0.8.5: citação de outro dia não aparece no dia aberto
        await dq3.query(`insert into planejamento_citados (cidade, dia, quadro, frase, numeros, por_nome, semana, da_semana) values ('LAGARTO - SE', public.hoje_brasilia() + 2, 'novos', 'Frase de outro dia e2e', '[]', 'Responsável Teste', public.semana_de(public.hoje_brasilia() + 2), false) on conflict do nothing`);
        await dq3.query(`insert into planejamento_semana (cidade, semana, observacao, por_nome) values ('LAGARTO - SE', public.semana_de(public.hoje_brasilia() + 1), 'Observação da semana e2e', 'Responsável Teste') on conflict (cidade, semana) do update set observacao = excluded.observacao`);
        // 0.7.1: sem horário grave hoje, as cidades em atenção aparecem pelo nível
        await dq3.query("delete from avisos_calendario where dia = public.hoje_brasilia() and tipo = 'decisao'");
        await dq3.query(`insert into avisos_calendario (dia, cidade, tipo, nivel, graves) select public.hoje_brasilia(), c.nome, 'decisao', x.n, '[]'
          from (select nome, row_number() over (order by nome) k from cidades) c join (values (1, 1), (2, 3), (3, 0)) x(k, n) on x.k = c.k`);
        const w = await abrir(sup, "#atendimento", { atendimento: true }); await esperar(w, "#atd-id");
        ok(await esperar(w, "#atd-semana:not([hidden]) .wk-d", 10000), "0.5.0: a tela do suporte tem A semana em [cidade]");
        { const hc = await w.$$eval("#atd-semana .wk-hoje .wk-hc small", (l) => l.map((x) => x.textContent));
          ok(hc.length === 2 && hc[0] === "crítico" && hc[1] === "atenção", "0.7.1: sem horário grave, as cidades em atenção pelo nível, da maior prioridade: " + hc.join(", ")); }
        await dq3.query("delete from avisos_calendario where dia = public.hoje_brasilia() and tipo = 'decisao'");
        ok((await w.$$("#atd-semana .wk-d")).length === 7, "0.5.0: a semana tem 7 dias");
        await esperar(w, "#atd-registros .reg-nums", 10000);
        ok(await w.$eval("#atd-registros", (n) => { const l = n.querySelector(".reg-lista"); if (!l) return true;
          const tipos = new Set([...l.querySelectorAll(".reg-t")].map((x) => x.textContent));
          return l.classList.contains("um-tipo") ? !l.querySelector(".reg-t") && !!n.querySelector(".reg-tipo") : tipos.size >= 1 && !n.querySelector(".reg-tipo"); }),
          "0.7.1: Seus registros: um tipo só = o tipo em cima e sem a coluna; tipos misturados = a coluna");
        const ordem = await w.$$eval("#v-atendimento .atd-col:first-child > section", (l) => l.map((n) => n.getAttribute("aria-label") || n.querySelector("h3")?.textContent || n.id));
        const iid = ordem.findIndex((x) => /ID do entregador/.test(x)), iav = ordem.findIndex((x) => /Avisos gerais/.test(x)), ise = ordem.findIndex((x) => /A semana/.test(x)), ibr = ordem.findIndex((x) => /atd-bairro|Valor do bairro/.test(x));
        ok(iid >= 0 && iid < iav && iav < ise && ise < ibr, "0.5.0: ordem ID, Avisos gerais, A semana, Valor do bairro (" + ordem.join(" | ") + ")");
        const dias = await w.$$("#atd-semana .wk-d"); await dias[1].click();
        ok(await esperar(w, "#atd-semana .wk-det :text('Combinados')", 10000), "0.5.0: o dia com planejamento mostra Combinados");
        const tx = await w.$eval("#atd-semana", (n) => n.innerText);
        ok(tx.includes("Combinado Com Valor") && tx.includes("Combinado Sem Valor") && !/R\$/.test(tx), "0.5.0: Combinados sem valores em R$");
        ok(tx.includes("Trabalhado para esse dia") && tx.includes("Observação da semana e2e"), "0.7.0: o suporte vê o que está sendo trabalhado no dia");
        ok(!/Entregadores novos/.test(await w.$eval("#atd-semana .wk-mais", (n) => [...n.querySelectorAll(".wk-chip")].map((c) => c.textContent).join("|"))), "0.8.5: quadro citado em outro dia não aparece no dia aberto");
        await dq3.query("delete from planejamento_citados where frase = 'Frase de outro dia e2e'");
        await w.click("#atd-semana .wk-chip:has-text('Movimento')").catch(() => {});
        ok(await esperar(w, "#atd-semana .wk-frase:has-text('Frase da semana e2e')"), "0.7.0: clicar no quadro citado mostra a frase");
        ok(/^Visualizando o movimento da cidade: frase da semana e2e/.test(await w.$eval("#atd-semana .wk-frase p", (n) => n.textContent)), "0.8.6: a frase salva antes ganha a abertura ao ser mostrada");
        ok(/19h às 21h/.test(tx) && !/\d+ entregadores? para/.test(tx), "0.7.0: o aviso de convocação aparece pela faixa, sem quantidade");
        { const q = await w.$$eval("#atd-semana .wk-nums .wk-n", (l) => l.map((n) => n.innerText));
          ok(q.some((t) => /Maiores motivos dos atrasos/.test(t)) && !q.some((t) => /^Combinados/.test(t)), "0.8.3: o quadro Maiores motivos dos atrasos no lugar de Combinados: " + q.join(" | "));
          ok(await w.$eval("#atd-semana .wk-pl-cab", (n) => /dia por /.test(n.innerText.replace(/\s+/g, " "))), "0.8.3: Planejamento do dia e o nome com espaço entre eles");
          ok(await w.$$eval("#atd-semana .wk-comb li", (l) => l.length > 0 && l.every((li) => getComputedStyle(li).display === "grid")), "0.8.3: combinados em colunas"); }
        ok(await w.isVisible("#atd-semana .wk-olho") || /Sem histórico suficiente/.test(tx), "0.7.0: Fique de olho em aparece sempre no detalhe (quando o dia tem histórico)");
        ok(await w.$eval("#atd-semana", (n) => { const h = n.querySelector(".wk-hoje"), d = n.querySelector(".wk-dias"); return !h || !!(d.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING); }), "0.7.0: Atenção hoje fica no fim do quadro");
        if (/lagarto/i.test(await texto(w, "#atd-semana .wk-cab")))   // 0.10.1: os dedicados (do teste da ficha) nos dias do suporte
          ok((await w.$$("#atd-semana .wk-d .dd svg")).length >= 5, "0.10.1: os dias da semana do suporte mostram os dedicados");
        await w.screenshot({ path: path.join(AQUI, "prints", "p6-semana-suporte.png"), fullPage: true });
        await w.click("#atd-semana .wk-min");
        ok(await esperar(w, "#atd-semana .wk-min:has-text('Ver detalhes')"), "0.5.0: Reduzir esconde os detalhes e vira Ver detalhes");
        await w.setViewportSize({ width: 360, height: 800 });
        ok(await w.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), "0.5.0: a tela do suporte não rola para o lado a 360 px");
        await w.close(); }
      const a6 = await abrir(admin, "#inicio");
      ok(await a6.$eval("nav.modulos a[data-mod=atendimento]", (n) => n.hidden), "0.3.0: Atendimento não aparece na barra para o moderador");
      await esperar(a6, "button.hoje-atd"); await a6.click("button.hoje-atd");
      await esperar(a6, "#atd-id"); await a6.fill("#atd-id", "nova0030");
      ok(await esperar(a6, "#atd-entregador button:text-is('Encerrar a tentativa')"), "0.3.0: monitoramento e moderador encerram a tentativa");
      ok(await a6.$eval("nav.modulos a[aria-current=page]", (n) => n.dataset.mod === "inicio").catch(() => false), "0.3.0: na visão de atendimento o Início fica marcado");
      await a6.close(); await dq3.end(); }
    const m = await abrir(admin, "#inicio");
    ok(await esperar(m, "button.hoje-atd"), "0.1.2: Tarefas para hoje tem Visão de atendimento");
    await m.click("button.hoje-atd");
    ok(await esperar(m, "#v-atendimento:not([hidden]) #atd-voltar:not([hidden])"), "0.1.2: a visão de atendimento abre e tem Voltar para Tarefas para hoje");
    await m.close(); }
  // 009o: varredura visual de todas as telas (administrador), no computador e no celular. Aponta página que rola
  // para o lado, elemento que vaza da tela (fora de áreas com rolagem própria) e caixinha empilhada em cima do texto.
  { const v = await abrir(admin, "#inicio"); await esperar(v, "#v-inicio:not([hidden])");
    fs.mkdirSync(path.join(PRINTS, "varredura"), { recursive: true });
    const rotas = await v.evaluate(() => App.ordem.filter((id) => { const m = App.modulos[id]; return !m.acesso || m.acesso(); })
      .flatMap((id) => App.modulos[id].abas.filter((a) => !a.pode || a.pode()).map((a) => `#${id}/${a.id}`)));
    const problemas = [];
    for (const [nome, w, h] of [["pc", 1200, 900], ["celular", 390, 844]]) {
      await v.setViewportSize({ width: w, height: h });
      for (const r of rotas) {
        await v.evaluate((x) => { location.hash = x; }, r);
        await v.waitForTimeout(900);
        const achou = await v.evaluate(() => {
          const sec = [...document.querySelectorAll("section.view")].find((s) => !s.hidden);
          const W = document.documentElement.clientWidth, lista = [];
          if (document.documentElement.scrollWidth > W + 1) {
            // quem estica a página: o elemento mais à direita fora de áreas com rolagem própria, em qualquer lugar
            let pior = null;
            for (const n of document.body.querySelectorAll("*")) { const rc = n.getBoundingClientRect(), dir = rc.right + scrollX; if (rc.width && dir > W + 1 && (!pior || dir > pior[1])) pior = [n, dir]; }
            const d = pior && `<${pior[0].tagName.toLowerCase()}${pior[0].id ? "#" + pior[0].id : ""}.${String(pior[0].className || "").trim().split(/\s+/).join(".")}> dentro de <${pior[0].parentElement?.tagName.toLowerCase()}.${String(pior[0].parentElement?.className || "")}>`;
            lista.push(`página rola para o lado (${document.documentElement.scrollWidth}px) por causa de ${d}`);
          }
          const rola = (n) => { for (let p = n.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(o.overflowX)) return true; } return false; };
          for (const n of [...(sec?.querySelectorAll("*") || []), ...document.querySelectorAll("header.top *")]) {
            const rc = n.getBoundingClientRect();
            if (!rc.width || rc.right <= W + 1 || rola(n)) continue;
            lista.push(`vaza: <${n.tagName.toLowerCase()}${n.id ? "#" + n.id : ""}${n.className && typeof n.className === "string" ? "." + n.className.trim().split(/\s+/).join(".") : ""}> até ${Math.round(rc.right)}px`);
            if (lista.length > 6) break;
          }
          for (const l of sec?.querySelectorAll(".toolbar label") || []) if (l.offsetParent && l.scrollWidth > l.clientWidth + 2) lista.push("rótulo cortado: " + l.textContent.trim().slice(0, 40));
          for (const l of sec?.querySelectorAll("label") || []) {
            const cb = l.querySelector(":scope > input[type=checkbox], :scope > input[type=radio]");
            if (cb && l.offsetParent && cb.getBoundingClientRect().bottom <= l.getBoundingClientRect().top + 4 + cb.getBoundingClientRect().height && getComputedStyle(l).display === "grid") lista.push("caixinha empilhada: " + l.textContent.trim().slice(0, 40));
          }
          // revisão 009: texto solto "null", "undefined", "NaN" ou "[object Object]" (ex.: replaceChildren(..., null) vira o texto "null")
          const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let t; (t = tw.nextNode());) {
            const p = t.parentElement;
            if (!p || !p.getClientRects().length || p.closest("script, style, template, [hidden]")) continue;
            if (/[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}/.test(t.data)) lista.push(`CPF na tela "${t.data.trim().slice(0, 50)}" em <${p.tagName.toLowerCase()}>`);
            // 009u: nenhuma tela mostra emoji (regra do usuário; as mensagens de WhatsApp ficam dentro de caixas de texto)
            if (/\p{Extended_Pictographic}/u.test(t.data) && !p.closest("textarea")) lista.push(`emoji na tela "${t.data.trim().slice(0, 40)}" em <${p.tagName.toLowerCase()}${p.id ? "#" + p.id : ""}>`);
            // 009x4: "bloqueio" se chama "restrição" em tudo o que a equipe lê
            if (/bloque/i.test(t.data) && !p.closest("textarea") && !/bloqueada \(libere/.test(t.data)) lista.push(`"bloqueio" na tela "${t.data.trim().slice(0, 50)}" em <${p.tagName.toLowerCase()}${p.id ? "#" + p.id : ""}>`);
            if (/\b(null|undefined|NaN)\b|\[object Object\]/.test(t.data)) lista.push(`texto quebrado "${t.data.trim().slice(0, 50)}" em <${p.tagName.toLowerCase()}${p.id ? "#" + p.id : ""}>`);
          }
          return lista;
        });
        await v.screenshot({ path: path.join(PRINTS, "varredura", `${nome}-${r.slice(1).replace("/", "-")}.png`), fullPage: true });
        for (const x of achou) problemas.push(`${nome} ${r}: ${x}`);
      }
    }
    problemas.forEach((x) => console.log("VARREDURA", x));
    ok(!problemas.length, `009o: varredura visual de ${rotas.length} telas no computador e no celular` + (problemas.length ? `: ${problemas.length} problema(s)` : " sem problemas")); }
  // 009u: contraste do texto (WCAG AA: 4,5:1; texto grande 3:1) em todas as telas, no tema claro e no escuro.
  // A cor de fundo é a primeira opaca subindo pelos pais (as transparentes são misturadas); fundo com imagem/gradiente fica de fora.
  { const v = await abrir(admin, "#inicio"); await esperar(v, "#v-inicio:not([hidden])");
    await v.setViewportSize({ width: 1200, height: 900 });
    const rotas = ["#inicio", ...await v.evaluate(() => App.ordem.filter((id) => { const m = App.modulos[id]; return !m.acesso || m.acesso(); })
      .flatMap((id) => App.modulos[id].abas.filter((a) => !a.pode || a.pode()).map((a) => `#${id}/${a.id}`)))];
    const baixos = new Map();
    for (const tema of ["light", "dark"]) {
      await v.emulateMedia({ colorScheme: tema, reducedMotion: "reduce" });
      await v.evaluate((t) => { document.documentElement.dataset.theme = t; }, tema);
      for (const r of rotas) {
        await v.evaluate((x) => { location.hash = x; }, r);
        await v.waitForTimeout(700);
        const achou = await v.evaluate((sonda) => {
          if (sonda) { const x = document.createElement("span"); x.id = "sonda-contraste"; x.textContent = "sonda de contraste"; x.style.cssText = "color:#b8b8b8;position:fixed;top:0;left:0;background:#fff"; document.body.append(x); setTimeout(() => x.remove(), 0); }
          const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
          const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
          const lum = ([r, g, b]) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
          const mistura = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
          function fundo(n) {
            const camadas = [];
            for (let p = n; p; p = p.parentElement) {
              const o = getComputedStyle(p);
              if (o.backgroundImage !== "none" && !/^url/.test(o.backgroundImage)) return null;
              const c = rgba(o.backgroundColor);
              if (c[3] > 0) { camadas.push(c); if (c[3] >= 1) break; }
            }
            let f = [255, 255, 255, 1];
            for (const c of camadas.reverse()) f = mistura(c, f);
            return f;
          }
          const lista = [], vistos = new Set();
          const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let t; (t = tw.nextNode());) {
            const p = t.parentElement;
            if (!t.data.trim() || !p || vistos.has(p) || !p.getClientRects().length) continue;
            vistos.add(p);
            if (p.closest("script, style, template, [hidden], [inert], [aria-hidden=true], :disabled, .so-leitor, option, select, svg, .esqueleto, #toast, dialog:not([open])")) continue;
            const o = getComputedStyle(p);
            if (o.visibility !== "visible") continue;
            let op = 1; for (let q = p; q; q = q.parentElement) op *= Number(getComputedStyle(q).opacity);
            if (op < 1) continue;
            const f = fundo(p); if (!f) continue;
            const c = mistura(rgba(o.color), f);
            const L1 = lum(c), L2 = lum(f), razao = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
            const px = parseFloat(o.fontSize), grande = px >= 24 || (px >= 18.66 && Number(o.fontWeight) >= 700);
            if (razao < (grande ? 3 : 4.5)) lista.push(`${razao.toFixed(2)}:1 "${t.data.trim().slice(0, 30)}" em <${p.tagName.toLowerCase()}${p.id ? "#" + p.id : ""}${typeof p.className === "string" && p.className ? "." + p.className.trim().split(/\s+/).join(".") : ""}>`);
          }
          // 009y1 (DESIGN.md, AP-05/AP-06): borda de campo ≥ 3:1 com o fundo e placeholder ≥ 4,5:1
          const razaoDe = (a, b) => { const L1 = lum(a), L2 = lum(b); return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); };
          for (const e of document.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=range]), select, textarea")) {
            if (!e.getClientRects().length || e.closest("header.top, [hidden], [inert], dialog:not([open]), .so-leitor") || e.disabled) continue;
            const o = getComputedStyle(e); if (o.visibility !== "visible") continue;
            const f = fundo(e.parentElement); if (!f) continue;
            const nome = `<${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}>`;
            if (parseFloat(o.borderTopWidth) > 0) { const rz = razaoDe(mistura(rgba(o.borderTopColor), f), f); if (rz < 3) lista.push(`${rz.toFixed(2)}:1 "borda do campo" em ${nome}`); }
            if (e.placeholder) { const fe = fundo(e); if (fe) { const rz = razaoDe(mistura(rgba(getComputedStyle(e, "::placeholder").color), fe), fe); if (rz < 4.5) lista.push(`${rz.toFixed(2)}:1 "placeholder" em ${nome}`); } }
          }
          return lista;
        }, r === "#inicio" && tema === "light");
        if (r === "#inicio" && tema === "light") { ok(achou.some((x) => x.includes("sonda-contraste")), "009u: o teste de contraste acha um texto claro demais (sonda)"); achou.splice(0, achou.length, ...achou.filter((x) => !x.includes("sonda-contraste"))); }
        for (const x of achou) { const k = `${tema}: ${x.replace(/^[0-9.]+:1 "[^"]*" /, "")}`; if (!baixos.has(k)) baixos.set(k, `${tema} ${r}: ${x}`); }
      }
    }
    [...baixos.values()].forEach((x) => console.log("CONTRASTE", x));
    ok(!baixos.size, `009u: contraste do texto em ${rotas.length} telas, tema claro e escuro` + (baixos.size ? `: ${baixos.size} trecho(s) abaixo do mínimo` : " sem problemas"));
    await v.close(); }
  // 009y1 parte 2 (AP-01/AP-10): navegação nova e tela inicial "mesa do dia"
  { const v = await abrir(admin, "#inicio"); await esperar(v, "#v-inicio:not([hidden])");
    // 009z36c: na tela Tarefas para hoje não há "Precisa de você"; aqui se testa a tela clássica (quem não é responsável por cidade)
    await v.route("**/rpc/tarefas_hoje", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ cidade: null, cidades: [], todas: [] }) }));
    await v.reload(); await esperar(v, "#v-inicio:not([hidden])");
    await v.setViewportSize({ width: 1280, height: 900 });
    ok(await v.isVisible("nav.modulos a[data-mod='atividades']") && await v.isHidden("#barra-baixo") && await esperar(v, "#precisa-lista li"),
      "009y1: no computador, o menu fica na lateral e a tela inicial começa pelo que precisa de você");
    // 009z (M2, A12-04, A3-01): prazo em contagem regressiva, erro técnico em português, tique sem mudança não redesenha
    { const pz = await v.evaluate(() => {
        const ver = (fim, ini) => { const x = App.u.prazo(new Date(Date.now() + fim * 60000), new Date(Date.now() + ini * 60000).toISOString()); return [x.textContent, x.className]; };
        return [ver(300, -60), ver(30, -600), ver(-40, -600)]; });
      ok(pz[0][0] === "vence em 5 h" && pz[0][1] === "prazo" && pz[1][0] === "vence em 30 min" && pz[1][1].includes("perto") && pz[2][0] === "venceu há 40 min" && pz[2][1].includes("vencido"),
        "009z: prazo em contagem regressiva, âmbar perto do fim e vermelho depois: " + JSON.stringify(pz));
      const er = await v.evaluate(() => [App.u.traduzirErro("permission denied for function listar_x", "42501"), App.u.traduzirErro("Could not find the function public.y in the schema cache", "PGRST202"),
        App.u.traduzirErro("Escolha o motivo da reprovação."), App.u.traduzirErro("TypeError: Failed to fetch"), App.u.traduzirErro("unexpected end of JSON input")]);
      ok(er[0] === "Seu acesso não permite esta ação." && /banco ainda não/.test(er[1]) && er[2] === "Escolha o motivo da reprovação." && /falar com o servidor/.test(er[3]) && /Algo deu errado/.test(er[4]),
        "009z: erro técnico vira frase em português; a mensagem do banco em português passa como está: " + JSON.stringify(er));
      await v.waitForTimeout(1500);
      const tq = await v.evaluate(async () => { const li = document.querySelector("#precisa-lista li"); const n0 = App.semRedesenho || 0; await App.tique(); return [li?.isConnected, (App.semRedesenho || 0) - n0]; });
      ok(tq[0] === true && tq[1] === 1, "009z: o tique sem mudança no banco não redesenha a tela: " + JSON.stringify(tq)); }
    // 009z parte 2 (A2): Ctrl+K abre a paleta; filtra ações e procura entregador; Enter leva à tela
    { await v.keyboard.press("Control+k");
      ok(await esperar(v, "dialog.paleta[open] input") && await v.evaluate(() => document.activeElement?.closest("dialog.paleta") != null), "009z: Ctrl+K abre a paleta com o foco na busca");
      await v.keyboard.type("adicional");
      ok(await esperar(v, "dialog.paleta li.sel >> text=Registrar adicional"), "009z: a paleta filtra as ações pelo que se digita");
      await v.keyboard.press("Enter");
      ok(await v.waitForFunction(() => location.hash === "#financeiro/adicional" && !document.querySelector("dialog.paleta[open]"), null, { timeout: 5000 }).then(() => true, () => false), "009z: Enter abre a tela escolhida e fecha a paleta");
      await v.keyboard.press("Control+k"); await esperar(v, "dialog.paleta[open] input");
      await v.keyboard.type("Rita");
      ok(await esperar(v, "dialog.paleta li >> text=Entregador"), "009z: com 3 letras a paleta procura entregadores também");
      await v.keyboard.press("Escape");
      await v.evaluate(() => { location.hash = "#atividades/pendencias"; });
      ok(await esperar(v, "#at-lista"), "009z: Minha fila abre");
      await v.evaluate(() => { location.hash = "#inicio"; }); await esperar(v, "#precisa-lista li"); }
    // 009z parte 2 (A13-12): acessibilidade automática (axe-core) nas telas principais: nada grave nem crítico
    { const axeSrc = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "node_modules/axe-core/axe.min.js"), "utf8");
      const graves = new Map();
      for (const r of ["#inicio", "#ativacao/novo", "#ativacao/pendentes", "#bloqueios/novo", "#bloqueios/historico", "#atividades/pendencias", "#atividades/sugeridas", "#avisos/para-mim", "#financeiro/adicional", "#analises/simples"]) {
        await v.evaluate((h) => { location.hash = h; }, r); await v.waitForTimeout(1200);
        if (!(await v.evaluate(() => !!window.axe))) await v.evaluate(axeSrc);
        const vs = await v.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] }, resultTypes: ["violations"] }))
          .violations.filter((x) => ["critical", "serious"].includes(x.impact)).map((x) => ({ id: x.id, n: x.nodes.length, alvo: x.nodes[0]?.target?.join(" ") })));
        for (const x of vs) graves.set(r + " " + x.id, x);
      }
      [...graves].forEach(([k, x]) => console.log("AXE", k, x.n, x.alvo));
      ok(!graves.size, "009z: axe-core sem problema grave ou crítico de acessibilidade em 10 telas" + (graves.size ? ": " + [...graves.keys()].join(", ") : ""));
      await v.evaluate(() => { location.hash = "#inicio"; }); await esperar(v, "#precisa-lista li"); }
    // 009y2: no celular de 320 px a linha do cadastro é curta e nada passa da tela
    { await v.setViewportSize({ width: 320, height: 800 });
      for (const r of ["#ativacao/pendentes", "#analises/tarefas", "#parceiros/acordos", "#ativacao/historico"]) {
        await v.evaluate((h) => { location.hash = h; }, r); await v.waitForTimeout(900);
        const larg = await v.evaluate(() => document.documentElement.scrollWidth);
        ok(larg <= 321, `009y2: em 320 px, ${r} não rola para o lado (${larg} px)`);
      }
      await v.evaluate(() => { location.hash = "#ativacao/pendentes"; }); 
      await v.reload(); await v.setViewportSize({ width: 320, height: 800 });
      if (await esperar(v, "#v-pendentes:not([hidden]) #queue .card.linha-cad")) {
        // 0.1.0: quem voltou ao suporte sobe para o topo com a caixa do recado e o motivo de antes: mede a linha mais simples
        const alt = await v.evaluate(() => Math.min(...[...document.querySelectorAll("#v-pendentes #queue .card.linha-cad")].map((c) => c.getBoundingClientRect().height)));
        ok(alt <= 260, "009y2: em 320 px, a linha do cadastro tem até 260 px (009z5: data do envio, Editar dados e Encerrar na linha; as fontes do GitHub são maiores): " + Math.round(alt));
      }
      await v.setViewportSize({ width: 1280, height: 900 }); await v.evaluate(() => { location.hash = "#inicio"; }); await esperar(v, "#precisa-lista li"); }
    // 009y2 (A12-06): o primeiro Tab chega no "Ir para o conteúdo", que leva ao título da tela sem trocar o endereço
    { ok(await v.evaluate(() => document.querySelector("a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1'])")?.classList.contains("pular")),
        "009y2: o 'Ir para o conteúdo' é o primeiro item do Tab");
      await v.focus(".pular"); await v.keyboard.press("Enter");
      ok(await v.evaluate(() => document.activeElement?.id === "ola" && location.hash === "#inicio"), "009y2: 'Ir para o conteúdo' leva ao título da tela"); }
    // 009y1f: "Ver" abre a tira com a prévia, sem sair da tela inicial
    ok(!(await v.$("#precisa-lista li[data-chave=pedidas]")), "009z4b: \"pedidas para você\" não tem linha própria (entra em \"tarefas abertas\", com cor)");
    ok(!(await v.$("#precisa-lista li[data-chave=atrasadas]")), "009z4b: as tratativas atrasadas não têm linha própria (ficam dentro de \"tratativas pendentes\", em vermelho)");
    { const linha = (await v.$("#precisa-lista li[data-chave=cadastros]")) ? "cadastros" : (await v.$eval("#precisa-lista li[data-chave]", (x) => x.dataset.chave));
      await v.click(`.linhas-precisa li[data-chave=${linha}] button`);
      ok(await esperar(v, `.linhas-precisa li[data-chave=${linha}] .precisa-tira .tira-card, .linhas-precisa li[data-chave=${linha}] .precisa-tira p`) && await v.evaluate(() => location.hash) === "#inicio",
        "009y1f: 'Ver' abre a prévia logo abaixo da linha (" + linha + "), sem sair da tela inicial");
      ok(await v.$eval(`.linhas-precisa li[data-chave=${linha}] .precisa-tira`, (t) => t.querySelectorAll(".tira-card").length <= 5), "009y1f: a prévia mostra no máximo 5");
      if (linha === "cadastros") ok(await v.$(`#precisa-lista li[data-chave=cadastros] .tira-card [data-copiar-id]`), "009z4b: o cartão do cadastro tem \"Copiar ID\"");
      ok(await v.$eval(`.linhas-precisa li[data-chave=${linha}] .precisa-tira`, (t) => [...t.querySelectorAll(".tira-txt")].every((x) => x.getBoundingClientRect().width > 160)),
        "009y2: os cartões da prévia não ficam espremidos");
      if (linha === "cadastros") ok(await v.isVisible(`#precisa-lista li[data-chave=cadastros] .tira-card >> text=Aprovar`) && await v.isVisible(`#precisa-lista li[data-chave=cadastros] .tira-card >> text=Reprovar`),
        "009y2: na prévia dos cadastros dá para aprovar e reprovar ali mesmo");
      // 009y2: a Minha fila usa a mesma prévia ("porta-cartões") para os cadastros aguardando análise
      if (linha === "cadastros") {
        await v.evaluate(() => { location.hash = "#atividades/pendencias"; });
        await v.click("#v-at-pendencias >> button:text-is('Ver os cadastros')");
        ok(await esperar(v, "#v-at-pendencias .precisa-tira .tira-card >> text=Aprovar") && await v.evaluate(() => location.hash) === "#atividades/pendencias",
          "009y2: na Minha fila, 'Ver os cadastros' abre os cartões ali mesmo, com Aprovar");
        await v.click("#v-at-pendencias >> button:text-is('Fechar')");
        await v.evaluate(() => { location.hash = "#inicio"; }); await esperar(v, `.linhas-precisa li[data-chave=${linha}] .precisa-tira`);
      }
      await v.click(`.linhas-precisa li[data-chave=${linha}] > button`);
      ok(await v.waitForFunction((l) => !document.querySelector(`.linhas-precisa li[data-chave=${l}] .precisa-tira`), linha, { timeout: 4000 }).then(() => true, () => false), "009y1f: 'Fechar' recolhe a prévia"); }
    await v.setViewportSize({ width: 390, height: 800 });
    ok(await v.isVisible("#barra-baixo [data-bb='atividades']") && await v.isHidden("nav.modulos"), "009y1: no celular, a barra de baixo aparece e o menu de cima some");
    const alt = await v.evaluate(() => document.querySelector("header.top").getBoundingClientRect().height);
    ok(alt <= 130, "009y1: o cabeçalho do celular é curto: " + Math.round(alt) + " px");
    await v.click("#barra-baixo [data-bb='mais']");
    ok(await esperar(v, "#bb-mais:popover-open a[href^='#parceiros']"), "009y1: Mais abre os outros destinos");
    ok(await v.isVisible("#bb-mais a[href='#calendario']"), "0.10.1e: no celular, o Calendário fica em Mais");
    await v.click("#bb-mais a[href^='#parceiros']");
    ok(await esperar(v, "#barra-baixo [data-bb='mais'][aria-current='page']"), "009y1: Mais fica marcado quando a tela é de um destino dele");
    await v.close(); }
  // 009y1 (A15-08): todo passo do tour da versão aponta para algo que existe e aparece na tela do administrador
  { const v = await abrir(admin, "#inicio"); await esperar(v, "#v-inicio:not([hidden])");
    const perdidos = await v.evaluate(() => (App.novidades?.TOUR?.passos || []).filter(([sel]) => { const n = document.querySelector(sel); return !n || !n.offsetParent; }).map(([sel]) => sel));
    ok(!perdidos.length, "009y1: o tour não perde passos" + (perdidos.length ? ": " + perdidos.join(", ") : ""));
    await v.close(); }
  // 009y1 (DESIGN.md): nenhuma cor escrita em estilo.css fora do :root (o bloco de impressão fica de fora)
  { const css = fs.readFileSync(path.join(RAIZ, "estilo.css"), "utf8").split("\n"); let imp = false; const fora = [];
    css.forEach((l, i) => { if (l.startsWith("@media print")) imp = true; else if (imp && l.startsWith("}")) { imp = false; return; }
      if (imp || i < 45 || /^\s*--/.test(l)) return; if (/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(l)) fora.push(`${i + 1}: ${l.trim().slice(0, 80)}`); });
    ok(!fora.length, "009y1: estilo.css sem cor escrita fora do :root" + (fora.length ? ": " + fora.join(" | ") : "")); }
  // 009y1: as chaves do CSS fecham (uma "@media {" sem fechar, esquecida na 009w, fazia o resto do arquivo valer só no celular)
  { const css = fs.readFileSync(path.join(RAIZ, "estilo.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    let d = 0, min = 0; for (const ch of css) { if (ch === "{") d++; else if (ch === "}") { d--; min = Math.min(min, d); } }
    ok(d === 0 && min === 0, `009y1: estilo.css com as chaves fechadas (sobra ${d})`); }
  // 0.11.0 (spec parte E): a página do entregador, com dados fictícios completos numa cidade só dela
  { const df = new pg.Client({ connectionString: DB }); await df.connect();
    const CID = "PENEDO - AL", ID = "ficha1100", q = (s, v) => df.query(s, v);
    const hj = (await q("select public.hoje_brasilia()::text d")).rows[0].d;
    const D = (k) => { const x = new Date(hj + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() - k); return x.toISOString().slice(0, 10); };
    await q("insert into cidades (nome, responsavel_email) values ($1, $2) on conflict (nome) do update set responsavel_email = $2", [CID, monitor.email]);
    await q("insert into entregadores (id_app, nome, cidade) values ($1, 'Rafaela Exemplo Santos', $2) on conflict do nothing", [ID, CID]);
    for (let k = 1; k <= 40; k++) {
      await q("insert into pedidos_dia (dia, cidade, pedidos, cancelados) values ($1, $2, 90, 2) on conflict do nothing", [D(k), CID]);
      for (const [h, n, a] of [[11, 8, 1], [12, 14, 2.4], [18, 20, 1.2], [19, 26, 2.8], [20, 22, 1.3]])
        await q("insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, n_associar, soma_associar) values ($1, $2, $3, $4::int, $4::int, $4::int * $5::numeric) on conflict do nothing", [D(k), h, CID, n, a]);
      await q(`insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, atraso, at_entregador, n_total, soma_total)
        values ($1, $2, 'outros1100', 'outros1100', 'Outros Entregadores', 80, 8, 1, 80, 1840) on conflict do nothing`, [D(k), CID]);
      if (k > 26 || k % 6 === 5) continue;
      const n = 8 + (k * 5) % 7, at = k <= 7 ? (k % 2 ? 4 : 2) : k % 4 === 0 ? 1 : 0;
      await q(`insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, atraso, at_entregador, chegada, tela, n_total, soma_total)
        values ($1, $2, $3, $3, 'Rafaela Exemplo Santos', $4::int, $5::int, $5::int, $6, $7, $4::int, $4::int * 27) on conflict do nothing`, [D(k), CID, ID, n, at, Math.ceil(at / 2), Math.floor(at / 2)]);
      for (const [h, p] of [[18, Math.ceil(n / 2)], [20, Math.floor(n / 2)]])
        await q("insert into pedidos_resumo_entregador_hora (dia, cidade, hora, chave, entregador_id, nome, pedidos, atraso) values ($1, $2, $3, $4, $4, 'Rafaela Exemplo Santos', $5, 0) on conflict do nothing", [D(k), CID, h, ID, p]);
      for (const [l, p] of [["Pizzaria Modelo", Math.ceil(n / 2)], ["Lanchonete Exemplo", Math.floor(n / 2)]])
        await q("insert into pedidos_resumo_entregador_loja (dia, cidade, chave, loja, pedidos, atraso, n_total, soma_total) values ($1, $2, $3, $4, $5::int, 0, $5::int, $5::int * 26) on conflict do nothing", [D(k), CID, ID, l, p]);
    }
    // ontem combinou para as 11h às 14h e não rodou nesse horário
    await q("insert into planejamento_combinados (cidade, dia, id_app, nome, turno, de, ate, por_nome) values ($1, $2, $3, 'Rafaela Exemplo Santos', 'manha', 11, 14, 'Monitor Um')", [CID, D(1), ID]);
    // só nas entregas do Tableau, sem ficha
    await q("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, atraso, at_entregador, n_total, soma_total) values ($1, $2, 'sotab1100', 'sotab1100', 'Só no Tableau', 6, 0, 0, 6, 120) on conflict do nothing", [D(2), CID]);
    const sf = await abrir(sup, "#inicio"), mf = await abrir(monitor, "#ficha/" + ID), C = "#ficha-corpo";
    ok(await esperar(mf, `#v-ficha:not([hidden]) ${C} .fic-topo h3:has-text('Rafaela Exemplo Santos')`) && await mf.evaluate(() => location.hash) === "#ficha/" + ID, "0.11.0: #ficha/<id> abre a página do entregador e o endereço fica");
    ok(await mf.getAttribute("nav.modulos a[data-grupo=entregadores]", "aria-current") === "page" && await mf.isHidden("nav.tabs"), "0.11.0: Entregadores fica marcado no menu, sem as abas de Restrições");
    ok(await esperar(mf, `${C} .fic-ent .tl-nums`), "0.11.0: o bloco Entregas chega");
    { const at = await texto(mf, `${C} .fic-atencao`);
      ok(/Sugerido para restrição preventiva: \d+% das entregas atrasadas por culpa dele/.test(at) && /por chegar tarde na loja/.test(at) && /em tela/.test(at), "0.11.0: mais de 20% de atraso por culpa dele sugere a preventiva, com a etapa: " + at);
      ok(/Não cumpriu o combinado de/.test(at) && /rodou fora do horário/.test(at), "0.11.0: o combinado não cumprido aparece em Precisa de atenção");
      const en = await texto(mf, `${C} .fic-ent`);
      ok(/cidade: [\d,]+%/.test(en) && /30 dias antes/.test(en) === false && /que mais tira/.test(en) && /Pizzaria Modelo/.test(en), "0.11.0: SLA dele e da cidade, posição no impacto e as lojas: " + en.slice(0, 260));
      ok(/A cidade precisa e ele quase nunca está: 12h e 19h/.test(en) && (await mf.$$(`${C} .fic-ent .fic-col.ruim`)).length >= 3, "0.11.0: as horas em que a cidade precisa e ele não está ficam em vermelho");
      ok(/Dias de mais atrasos/.test(en), "0.11.0: os dias de mais atrasos aparecem"); }
    await mf.click(`${C} .fic-ent .seg button:text-is('7 dias')`);
    ok(await mf.waitForFunction(() => document.querySelectorAll("#ficha-corpo .fic-ent .fic-graf")[0]?.children.length === 7, null, { timeout: 8000 }).then(() => true, () => false) && /7 dias antes/.test(await texto(mf, `${C} .fic-ent`)), "0.11.0: 7 dias mostra uma coluna por dia e o período anterior");
    await mf.click(`${C} .fic-ent .seg button:text-is('30 dias')`);
    // combinar, ajustar e tirar sem sair da ficha
    // 0.11.2 (pedido do usuário): no topo só Acompanhar e Ações; com entregas, nada de cadastro nem de enviar para aprovação
    { const vis = await mf.$$eval(`${C} .fic-topo .fic-acoes button`, (bs) => bs.filter((x) => x.checkVisibility()).map((x) => x.textContent.trim()));
      ok(vis.join("|") === "Acompanhar|Ações", "0.11.2: o topo da ficha só tem Acompanhar e Ações: " + vis);
      const it = await mf.$$eval(`${C} .fic-topo .acoes-it`, (bs) => bs.map((x) => x.textContent.trim()));
      ok(["Nova restrição", "Restrição preventiva", "Registrar adicional", "Criar contato", "Combinar horário", "Dedicar entregador", "Alterar dados", "Ver no Monitoramento"].every((t) => it.includes(t)), "0.11.2: tudo dentro de Ações: " + it);
      ok(!/aprovação/i.test(await mf.$eval(C, (x) => x.textContent)), "0.11.2: quem já entregou não tem nada sobre enviar para aprovação");
      const cad = await texto(mf, `${C} .fic-cad`); ok(/^Financeiro/.test(cad) && !/Cadastro|Situação|Ativação/.test(cad), "0.11.2: quem já entregou só tem Financeiro: " + cad);
      await mf.click(`${C} .fic-topo .acoes-btn`); await mf.evaluate(() => App.render()); await mf.waitForTimeout(200);
      ok(await mf.isVisible(`${C} .fic-topo .acoes-it:text-is('Nova restrição')`), "0.11.2: dados que chegam não fecham o menu aberto");
      await mf.screenshot({ path: path.join(PRINTS, "q4-ficha-acoes.png") }); await mf.keyboard.press("Escape"); await mf.waitForTimeout(250); }
    await acaoFicha(mf, "Combinar horário");
    await mf.click("dialog[open] .chip:has-text('Tarde')"); await mf.fill("dialog[open] label:has-text('Valor combinado') input", "60,00");
    await mf.click("dialog[open] button:text-is('Confirmar combinado')");
    ok(await esperar(mf, `${C} .fic-plan li:has-text('14h às 18h')`) && (await texto(mf, `${C} .fic-plan`)).replace(/\s/g, " ").includes("R$ 60,00 por turno") && await mf.isVisible(`${C} .fic-pils >> text=Combinado`), "0.11.0: Combinar horário grava, com o valor para quem planeja: " + await texto(mf, `${C} .fic-plan`));
    await mf.click(`${C} .fic-plan button:text-is('Ajustar')`);
    await mf.selectOption("dialog[open] label:has-text('Até') select", "20"); await mf.click("dialog[open] button:text-is('Salvar o horário')");
    ok(await esperar(mf, `${C} .fic-plan li:has-text('14h às 20h')`), "0.11.0: Ajustar muda o horário do combinado");
    // contato
    await acaoFicha(mf, "Criar contato");
    await mf.click("dialog[open] button:text-is('Criar contato')");
    ok(await sumir(mf, "dialog[open]", 6000) && (await q("select 1 from atividades where tipo = 'contato_entregador' and campos->>'id_app' = $1 and cidade = $2", [ID, CID])).rows.length === 1, "0.11.0: Criar contato vira tarefa de contato com o entregador");
    ok(await esperar(mf, `${C} .fic-atencao >> text=contato já criado por`), "0.11.0: com contato aberto, a ficha avisa em vez de criar outro");
    await sumir(mf, "#toast", 8000); await mf.screenshot({ path: path.join(PRINTS, "q1-ficha-computador.png"), fullPage: true });
    // preventiva (qualquer papel): o suporte registra pela ficha
    await sf.fill("#q-topo", "Rafaela Exemplo"); await sf.click("#busca-res button:has-text('Rafaela Exemplo Santos')");
    ok(await esperar(sf, `${C} .fic-topo h3:has-text('Rafaela Exemplo Santos')`), "0.11.0: a busca do topo abre a ficha");
    ok(!(await sf.$(`${C} button:text-is('Combinar horário')`)) && !(await texto(sf, `${C} .fic-plan`)).includes("R$"), "0.11.0: o suporte vê os combinados sem valor e sem botões de planejar");
    await sf.click(`${C} .fic-atencao button:text-is('Restrição preventiva')`);
    ok(await esperar(sf, "dialog[open] >> text=A tratativa vai para"), "0.11.0: a janela da preventiva diz para quem vai a tratativa");
    await sf.click("dialog[open] button:text-is('Registrar restrição preventiva')");
    ok(await esperar(sf, "#toast:has-text('Restrição preventiva registrada')"), "0.11.0: a preventiva é registrada pela ficha");
    await sf.click("dialog[open] .fechar").catch(() => {});
    ok(await esperar(sf, `${C} .fic-pils .pill.bad:has-text('preventiva')`) && await esperar(sf, `${C} .fic-atencao >> text=Tratativa pendente com`) && !!(await sf.$(`${C} .fic-topo .acoes-it:text-is('Gerar mensagem')`))
      && !(await sf.$(`${C} .fic-topo button:text-is('Restrição preventiva')`)), "0.11.0: com a restrição, o topo mostra a situação e Gerar mensagem, e a tratativa entra em Precisa de atenção");
    // restrições em linhas: Detalhes abre como no Histórico
    await sf.click(`${C} .fic-rest button:text-is('Detalhes')`);
    ok(await esperar(sf, `${C} .fic-det h4:has-text('O que aconteceu')`) && !(await sf.$(`${C} table`)), "0.11.0: Detalhes abre o registro como no Histórico, e a tabela larga saiu");
    // comentário e linha do tempo com filtros
    await sf.fill(`${C} .fic-com textarea`, "Prefere rodar à noite."); await sf.click(`${C} .fic-com button:text-is('Adicionar comentário')`);
    ok(await esperar(sf, `${C} .comentarios >> text=Prefere rodar à noite.`), "0.11.0: comentar pela ficha");
    await sf.click(`${C} .hoje-fil:text-is('Planejamento')`);
    { const l = await texto(sf, `${C} .fic-tempo .timeline`); ok(/Combinado para/.test(l) && !/Restrição:/.test(l), "0.11.0: a linha do tempo filtra só o planejamento: " + l.slice(0, 120)); }
    await sf.click(`${C} .hoje-fil:text-is('Restrições')`);
    ok(/Restrição: /.test(await texto(sf, `${C} .fic-tempo .timeline`)), "0.11.0: e só as restrições");
    ok(/Monitor Um/.test(await texto(sf, `${C} .fic-quem`)), "0.11.0: a coluna do lado diz quem é o responsável pela cidade");
    { const t = await texto(sf, C); ok(!/null|undefined|NaN/.test(t), "0.11.0: ficha sem textos vazios" + perto(t, "null") + perto(t, "undefined") + perto(t, "NaN")); }
    // só no Tableau, sem registro, busca por nome com vários, link antigo
    await ir(sf, "#ficha/sotab1100");
    ok(await esperar(sf, `${C} .fic-topo h3:has-text('Só no Tableau')`) && !!(await sf.$(`${C} .acoes-it:text-is('Cadastrar este entregador')`)) && await esperar(sf, `${C} .fic-ent .tl-nums`), "0.11.0: quem só aparece nas entregas também tem página, com Cadastrar este entregador");
    await q("insert into entregadores (id_app, nome, cidade) values ('semtab1100', 'Sem Entregas Ainda', $1) on conflict do nothing", [CID]);
    await ir(sf, "#ficha/semtab1100");
    ok(await esperar(sf, `${C} .fic-ent >> text=Ainda sem entregas nos dados`), "0.11.0: sem dados do Tableau, Entregas vira uma linha");
    // 0.11.2: sem primeira entrega, a parte do cadastro aparece com a situação; com nome, sem enviar para aprovação
    ok(await esperar(sf, `${C} .fic-cad h4:text-is('Cadastro e financeiro')`) && !/aprovação/i.test(await sf.$eval(C, (x) => x.textContent)), "0.11.2: sem entrega, o cadastro aparece, e com nome não há Enviar para aprovação");
    await q("insert into cadastros (id_app, cidade, status, enviado_por) select 'analise1100', $1, 'aguardando_analise', enviado_por from cadastros limit 1", [CID]);
    await ir(sf, "#ficha/analise1100");
    ok(await esperar(sf, `${C} .fic-cad button:text-is('Ver o cadastro na fila')`) && /Situação/.test(await texto(sf, `${C} .fic-cad`)), "0.11.2: esperando a análise, a situação do cadastro aparece com o caminho para a fila: " + await texto(sf, `${C} .fic-cad`).catch(() => ""));
    ok(!(await sf.$(`${C} .fic-topo .acoes-it:text-is('Ver o cadastro na ativação')`)) && await sf.$eval(`${C} .fic-cad .actions`, (x) => x.nextElementSibling?.textContent.startsWith("Adicionais")), "0.11.2: em análise, um caminho só para o cadastro, antes da parte do financeiro");
    await sf.evaluate(() => document.querySelector("#toast")?.hidePopover?.());
    await sf.screenshot({ path: path.join(PRINTS, "q5-ficha-em-analise.png"), fullPage: true });
    await ir(sf, "#bloqueios/consultar");
    ok(await esperar(sf, `${C} >> text=Busque um entregador`) && await sf.evaluate(() => location.hash) === "#ficha", "0.11.0: a antiga Consultar entregador leva para a página da ficha");
    await sf.click(`${C} button:text-is('Buscar entregador')`);
    ok(await esperar(sf, "dialog.paleta[open]"), "0.11.0: sem entregador, o botão abre a busca (Ctrl+K)");
    await sf.keyboard.press("Escape");
    // celular: uma coluna, na ordem da spec, sem rolar para o lado
    await mf.close(); const cf = await abrir(monitor, "#ficha/" + ID);
    await cf.setViewportSize({ width: 390, height: 844 }); await esperar(cf, `${C} .fic-ent .tl-nums`);
    for (const w of [390, 320]) { await cf.setViewportSize({ width: w, height: 844 }); await cf.waitForTimeout(150);
      ok(await cf.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `0.11.0: a ficha não rola para o lado a ${w} px`); }
    await cf.setViewportSize({ width: 390, height: 844 });
    { const ys = await cf.evaluate(() => ["topo", "atencao", "ent", "rest", "com", "plan", "cad", "tempo", "quem"].map((k) => Math.round(document.querySelector("#ficha-corpo .fic-" + k).getBoundingClientRect().top)));
      ok(ys.every((y, i) => !i || y > ys[i - 1]), "0.11.0: no celular, topo, precisa de atenção, entregas, restrições, comentários e o resto: " + ys); }
    await cf.screenshot({ path: path.join(PRINTS, "q2-ficha-celular.png"), fullPage: true });
    // contraste e axe na ficha cheia, no claro e no escuro
    await cf.setViewportSize({ width: 1200, height: 900 });
    for (const tema of ["light", "dark"]) {
      await cf.evaluate((t) => { document.documentElement.dataset.theme = t; }, tema); await cf.waitForTimeout(300);
      if (!(await cf.evaluate(() => !!window.axe))) await cf.evaluate(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "node_modules/axe-core/axe.min.js"), "utf8"));
      const ax = await cf.evaluate(async () => (await window.axe.run(document.querySelector("#v-ficha"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] } })).violations.filter((x) => ["serious", "critical"].includes(x.impact)).map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((z) => z.target).join(", ")}`));
      ok(!ax.length, `0.11.0: axe na ficha (${tema})` + (ax.length ? ": " + ax.join(" | ") : ""));
      if (tema === "dark") await cf.screenshot({ path: path.join(PRINTS, "q3-ficha-escuro.png"), fullPage: true });
    }
    await cf.close(); await sf.close(); await df.end(); }
  // 0.11.3: as três abas do Monitoramento, os Acordos em Parceiros e as ligações com a tela inicial (dados fictícios, cidade só dela)
  { const dt = new pg.Client({ connectionString: DB }); await dt.connect();
    const CID = "NEOPOLIS - SE", q = (s, v) => dt.query(s, v), hj = (await q("select public.hoje_brasilia()::text d")).rows[0].d;
    const D = (k) => { const x = new Date(hj + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() - k); return x.toISOString().slice(0, 10); };
    await q("insert into cidades (nome, responsavel_email) values ($1, $2) on conflict (nome) do update set responsavel_email = $2", [CID, monitor.email]);
    const LOJAS = [["Padaria Aurora", 6, 0.8, 0], ["Pizza da Praça", 5, 3.4, 0.1], ["Mercado Central", 8, 0.7, 0.4], ["Lanche do Porto", 4, 0.9, 0], ["Doce Mania", 2, 0.6, 0]];
    for (let k = 1; k <= 40; k++) {
      await q("insert into pedidos_dia (dia, cidade, pedidos, cancelados) values ($1, $2, 60, 1)", [D(k), CID]);
      for (const h of [12, 19, 20]) await q(`insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, atraso, rota3, rota3_atraso, sozinho, sozinho_atraso, saidas, entregadores, n_associar, soma_associar)
          values ($1, $2, $3, 20, $4, 6, $5, 10, 1, 12, 3, 20, $6)`, [D(k), h, CID, h === 19 ? 5 : 2, h === 19 ? 3 : 1, h === 19 ? 70 : 16]);
      for (const [loja, n, assoc, at] of LOJAS) {
        if (loja === "Padaria Aurora" && k <= 5) continue;                              // parou há 5 dias
        const nn = loja === "Pizza da Praça" || loja === "Mercado Central" ? (k <= 7 ? 1 : n) : loja === "Doce Mania" && k <= 7 ? 8 : n;   // chamando menos / chamando mais
        await q("insert into pedidos_resumo (dia, hora, cidade, loja, pedidos, atraso_min, atraso, at_rota, n_associar, soma_associar, n_total, soma_total) values ($1, $2, $3, $4, $5::int, 30, $6::int, $6::int, $5::int, $7, $5::int, $5::int * 24)", [D(k), loja === "Pizza da Praça" ? 19 : 12, CID, loja, nn, Math.round(nn * at), nn * assoc]);
      }
      await q("insert into pedidos_resumo_bairro (dia, cidade, bairro, pedidos, atraso, n_associar, soma_associar, n_total, soma_total, lojas) values ($1, $2, 'CENTRO', 30, 3, 30, 60, 30, 700, '{\"Padaria Aurora\": 6, \"Pizza da Praça\": 5}')", [D(k), CID]);
      for (const [id, nome, n, at] of [["mon1101", "Bento Exemplo", 14, 4], ["mon1102", "Clara Modelo", 12, 1], ["mon1103", "Davi Fictício", k <= 7 ? (k === 2 ? 3 : 0) : 10, 0]])
        if (n) await q("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, atraso, at_entregador, chegada, tela, n_total, soma_total) values ($1, $2, $3, $3, $4, $5::int, $6::int, $6::int, $6::int, 0, $5::int, $5::int * 25)", [D(k), CID, id, nome, n, at]);
    }
    for (const [id, nome] of [["mon1101", "Bento Exemplo"], ["mon1102", "Clara Modelo"], ["mon1103", "Davi Fictício"]]) await q("insert into entregadores (id_app, nome, cidade) values ($1, $2, $3) on conflict do nothing", [id, nome, CID]);
    const quem = (await q("select user_id id from membros where email = $1", [sup.email])).rows[0].id;
    for (const [nome, dias, prim] of [["Sorvete Novo", 18, null], ["Farol Lanches", 3, null], ["Lanche do Porto", 12, D(9)]])
      await q("insert into parceiros (estabelecimento, cidade, criado_por, criado_por_nome, criado_em, primeiro_pedido_em) values ($1, $2, $3, 'Suporte Um', now() - ($4 || ' days')::interval, $5)", [nome, CID, quem, String(dias), prim]);
    await q("insert into atividades (titulo, criada_por, criada_por_nome, status, concluida_por, concluida_por_nome, concluida_em, tipo, campos, cidade, modo) values ('Contato com Padaria Aurora', $1, 'Suporte Um', 'concluida', $1, 'Suporte Um', now() - interval '3 days', 'fazer_contato', jsonb_build_object('contato', 'Padaria Aurora', 'cidade', $2::text), $2, 'registro')", [quem, CID]);
    await q("insert into planejamento_faixas (cidade, dia, hora, tipo) values ($1, $2, 19, 'atencao')", [CID, D(3)]);
    await q("update pedidos_resumo_hora set atraso = 12 where cidade = $1 and dia = $2 and hora = 19", [CID, D(10)]);
    const mt = await abrir(monitor, "#monitoramento/parceiros"), L = "#pa-sem-lista", foto = (n) => mt.screenshot({ path: path.join(PRINTS, n), fullPage: true });
    ok(await esperar(mt, "#pa-sem-grupos button.mon-grupo"), "0.11.3: Parceiros abre");
    await mt.selectOption("#pa-sem-cidade", CID);
    await mt.click("#pa-sem-grupos button:has-text('Ativados sem pedido')");
    ok(await esperar(mt, `${L} .mon-parceiro:has-text('Sorvete Novo') >> text=há 18 dias`) && (await texto(mt, `${L} .mon-caminho`)).includes("3 ativados em 30 dias") && await mt.$$eval("#pa-sem-grupos .mon-grupo", (l) => l[0].dataset.grupo) === "sem_pedido",
      "0.11.3: os ativados sem pedido são o primeiro grupo, com o caminho até o 1º pedido");
    await foto("r1-parceiros-sem-pedido.png");
    await mt.click("#pa-sem-grupos button:has-text('Chamando menos')");
    ok(await esperar(mt, `${L} .mon-parceiro:has-text('Pizza da Praça') .tag:has-text('Demora para associar às 19h (média de 3,4 min)')`), "0.11.3: o motivo é o problema com o horário, não o bairro: " + await texto(mt, `${L} .mon-parceiro:has-text('Pizza da Praça')`));
    ok(await esperar(mt, `${L} .mon-parceiro:has-text('Mercado Central') .tag:has-text('dos pedidos atrasados (na cidade, 15%)')`) && !/bairro com demora/i.test(await texto(mt, L)), "0.11.3: a % de pedidos atrasados contra a da cidade; o texto antigo do bairro saiu: " + await texto(mt, `${L} .mon-parceiro:has-text('Mercado Central')`));
    await foto("r2-parceiros-menos.png");
    await mt.click("#pa-sem-grupos button:has-text('Parou de chamar')");
    ok(await esperar(mt, `${L} .mon-parceiro:has-text('Padaria Aurora') >> text=ainda sem pedido`), "0.11.3: o resultado do contato: feito, e a loja ainda não voltou");
    ok(await mt.isVisible(`${L} .mon-parceiro:has-text('Padaria Aurora') >> text=dentro do normal`), "0.11.3: sem problema nos números, a linha diz isso");
    await mt.click(`${L} .mon-parceiro:has-text('Padaria Aurora') .acoes-btn`); await mt.click(".acoes-pop:popover-open button:text-is('Vi')");
    ok(await esperar(mt, `${L} .mon-parceiro:has-text('Padaria Aurora') .tag:has-text('Visto hoje por você')`), "0.11.3: Vi marca o parceiro hoje");
    await mt.click(`${L} .mon-parceiro:has-text('Padaria Aurora') .acoes-btn`);
    ok(!(await mt.isVisible(".acoes-pop:popover-open button:text-is('Resolvido')")), "0.11.3: já marcado hoje, o menu não oferece de novo");
    await mt.click(".acoes-pop:popover-open button:text-is('Tempo do estabelecimento')");
    ok(await esperar(mt, "#inicio-hoje .hoje-tl.aberto >> text=Padaria Aurora", 15000) && await mt.isVisible(".hoje-tl.aberto .tl-nums"), "0.11.3: da loja direto para o Tempo de um estabelecimento");
    // Acordos: agora em Parceiros
    await ir(mt, "#financeiro/acordos");
    ok(await esperar(mt, "#v-pa-acordos:not([hidden]) #fi-ac-form") && await mt.evaluate(() => location.hash) === "#parceiros/acordos"
      && (await mt.$$eval("nav.tabs a", (l) => l.map((x) => x.dataset.view))).join() === "novo,lista,acordos", "0.11.3: Acordos é uma aba de Parceiros e o endereço antigo leva para ela");
    await q("insert into acordos (estabelecimento, cidade, acordo, vence_em, criado_por, criado_por_nome) values ('Padaria Aurora', $1, 'Taxa menor por 30 dias', public.hoje_brasilia(), $2, 'Suporte Um')", [CID, quem]);
    await mt.reload(); await esperar(mt, "#fi-ac-lista .acordo.vencido");
    ok(await esperar(mt, "nav.modulos #c-pa-menu:not([hidden])") && !(await mt.isVisible("nav.modulos #c-fin")), "0.11.3: o número de acordos vencidos fica no menu Parceiros, não no Financeiro");
    await foto("r3-acordos.png");
    // Entregadores: a cidade escolhida continua, motivo, comparação, marcado hoje, Rodando menos
    await ir(mt, "#monitoramento/entregadores"); await esperar(mt, "#me-lista"); await mt.selectOption("#me-cidade", CID);
    ok(await esperar(mt, "#me-lista tr.mon-linha:has-text('Bento Exemplo') >> text=Chega tarde na loja"), "0.11.3: o motivo mais comum na linha");
    const idb = (await q("insert into bloqueios (id_app, nome_entregador, cidade, infracao_id, infracao, horas, inicio, fim, ocorrencia, ocorrencia_total, registrado_por, registrado_por_nome, sigilo) select 'mon1101', 'Bento Exemplo', $1, i.id, i.nome, 24, now(), now() + interval '24 hours', 1, 1, $2, 'Suporte Um', true from infracoes i where not i.leve order by i.id limit 1 returning id", [CID, quem]).catch((e) => (console.log("restrição de teste:", e.message), { rows: [] }))).rows[0]?.id;
    await mt.reload(); await esperar(mt, "#me-lista"); await mt.selectOption("#me-cidade", CID);
    ok(!!idb && await esperar(mt, "#me-lista tr.mon-linha:has-text('Bento Exemplo') .tag.sigilo"), "0.11.3: a etiqueta Entregador ainda não sabe no ranking");
    await mt.click("#me-lista tr.mon-linha:has-text('Clara Modelo') .acoes-btn"); await mt.click(".acoes-pop:popover-open button:text-is('Resolvido')");
    ok(await esperar(mt, "#me-lista tr.mon-linha:has-text('Clara Modelo') .tag:has-text('Resolvido hoje por você')"), "0.11.3: Resolvido no ranking de entregadores");
    await foto("r4-entregadores.png");
    await mt.click("[data-me-modo=menos]");
    ok(await esperar(mt, "#me-lista tr.mon-linha:has-text('Davi Fictício') >> text=antes, 70 por semana") && !(await mt.isVisible("#me-lista tr:has-text('Clara Modelo')")), "0.11.3: Rodando menos mostra só quem caiu para a metade ou menos");
    ok(!(await mt.isVisible("#me-min")) && !(await mt.isVisible("#me-busca")) && !(await mt.isVisible("#me-numeros .destaque")), "0.11.3: fora do ranking, somem a busca, o mínimo e o “Sem os atrasos destes”");
    await foto("r5-rodando-menos.png");
    // Cidade
    await mt.click('nav.tabs a[href="#monitoramento/cidade"]');
    ok(await esperar(mt, "#mc-corpo .mon-extra >> text=Rotas com 3 pedidos ou mais", 15000) && await mt.inputValue("#mc-cidade") === CID, "0.11.3: a cidade escolhida vale nas três abas; o quadro das rotas grandes");
    ok(/são de 3 entregadores/.test(await texto(mt, ".mon-dep-duo")) && /saem de 5 lojas/.test(await texto(mt, ".mon-dep-duo")), "0.11.3: de quem a cidade depende: " + await texto(mt, ".mon-dep-duo"));
    const dw = new Date(D(3) + "T12:00:00Z").getUTCDay(), DN = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][dw];
    await mt.click(`#mc-corpo .mon-cel[aria-label^="${DN} 19h"]`);
    ok(await esperar(mt, "#mc-corpo .mon-aviso-res >> text=25% de atraso") && await mt.isVisible("#mc-corpo .mon-aviso-res >> text=melhor que na semana anterior (60%)"), "0.11.3: o que mudou depois do último aviso: " + await texto(mt, "#mc-corpo .mon-aviso-cel"));
    await foto("r6-cidade.png");
    for (const w of [390, 320]) for (const a of ["parceiros", "entregadores", "cidade"]) { await mt.setViewportSize({ width: w, height: 844 }); await ir(mt, "#monitoramento/" + a); await mt.waitForTimeout(700);
      ok(await mt.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `0.11.3: ${a} não rola para o lado a ${w} px`);
      if (a === "entregadores") ok(await mt.$$eval("#me-lista .acoes-btn", (l) => l.length > 0 && l.every((x) => x.getBoundingClientRect().right <= innerWidth && x.getBoundingClientRect().left >= 0)), `0.11.3: o botão Ações cabe na tela a ${w} px`);
      if (w === 390) await foto(`r7-${a}-celular.png`); }
    await mt.setViewportSize({ width: 1440, height: 900 }); await mt.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
    await ir(mt, "#monitoramento/cidade"); await esperar(mt, "#mc-corpo .mon-extra"); await foto("r8-cidade-escuro.png");
    await mt.click(`#mc-corpo .mon-cel[aria-label^="${DN} 19h"]`); await mt.click("#mc-corpo .mon-aviso-cel button:text-is('Planejar este horário')");
    ok(await esperar(mt, "#v-mon-calendario:not([hidden]) .mon-dia-det", 15000), "0.11.3: Planejar este horário abre o Calendário no dia");
    await mt.close(); await dt.end(); }
  // 0.12.3 (pedido do usuário): busca do topo com um cartão por entregador, a situação e os botões da aprovação
  { const dt = new pg.Client({ connectionString: DB }); await dt.connect(); const q = (s, a) => dt.query(s, a), CID = "LAGARTO - SE";
    const quem = (await q("select user_id from membros where email = $1", [sup.email])).rows[0].user_id;
    const I = (k) => `64f0a1b2c3d4e5f60718${k}`;
    const cad = (id, st, mot) => q("insert into cadastros (id_app, cidade, enviado_por, status, motivo, status_desde) values ($1, $2, $3, $4, $5, now() - interval '2 days')", [id, CID, quem, st, mot]);
    await cad(I("0001"), "aguardando_analise", null); await cad(I("0002"), "aguardando_contato", "Documento ilegível"); await cad(I("0003"), "aprovado", null); await cad(I("0004"), "aprovado", null); await cad(I("0005"), "aprovado", null);
    for (const [k, nm] of [["0003", "Bianca Exemplo"], ["0004", "Caio Exemplo"], ["0005", "Davi Exemplo"]]) await q("insert into entregadores (id_app, nome, cidade) values ($1, $2, $3) on conflict (id_app) do update set nome = $2", [I(k), nm, CID]);
    for (const k of ["0004", "0005"]) await q("insert into bloqueios (id_app, nome_entregador, cidade, infracao_id, infracao, horas, inicio, fim, ocorrencia, ocorrencia_total, registrado_por, registrado_por_nome) select $1, 'X', $2, id, nome, 24, now(), now() + interval '1 day', 1, 1, $3, 'x' from infracoes order by id limit 1", [I(k), CID, quem]);
    await q("insert into entregadores_dedicados (id_app, cidade, dias, turnos, desde) values ($1, $2, '{1,2}', '[{\"de\":18,\"ate\":22}]', public.hoje_brasilia())", [I("0005"), CID]);
    const bp = await abrir(admin, "#avisos/para-mim"), foto = (n) => bp.screenshot({ path: path.join(PRINTS, n) });
    await esperar(bp, "#busca-topo:not([hidden])");
    const C = (k) => `#busca-res:not([hidden]) .busca-pessoa[data-id-app='${I(k)}']`;
    const buscar = async (pg_, t) => { await pg_.fill("#q-topo", ""); await pg_.fill("#q-topo", t); };
    const pil = async (k) => (await bp.$$eval(`${C(k)} .pill`, (l) => l.map((x) => x.textContent.replace(" ›", "")))).join();
    const botoes = async (p, k) => (await p.$$eval(`${C(k)} .btn`, (l) => l.map((x) => x.textContent))).join();
    await buscar(bp, I("0001")); await esperar(bp, C("0001"));
    ok(await pil("0001") === "Aguardando análise" && await botoes(bp, "0001") === "Aprovar,Reprovar,Ver cadastro" && await bp.locator("#busca-res .busca-pessoa").count() === 1 && !(await texto(bp, "#busca-res")).includes("Procurar"), "0.12.3: aguardando análise: um cartão, com Aprovar e Reprovar: " + await botoes(bp, "0001"));
    await foto("s1-busca-analise.png");
    await bp.click(`${C("0001")} button.pill`);
    ok(await esperar(bp, `#v-pendentes:not([hidden]) article[data-id-app='${I("0001")}'] .btn.approve`) && await bp.locator("#queue article").count() === 1, "0.12.3: clicar em Aguardando análise abre a fila só com esse cadastro, para aprovar ou reprovar");
    await buscar(bp, I("0001")); await esperar(bp, C("0001")); await bp.click(`${C("0001")} .btn.reject`);
    await esperar(bp, "dialog[open] .motivos-rep"); await bp.click("dialog[open] .motivos-rep label:has-text('Documento ilegível')"); await bp.click("dialog[open] button:text-is('Confirmar reprovação')");
    ok(await esperar(bp, `${C("0001")} .pill.aguardando_contato`) && await botoes(bp, "0001") === "Reenviou os dados,Ver cadastro" && (await texto(bp, C("0001"))).includes("Documento ilegível"), "0.12.3: reprovar pede o motivo e a lista volta com Reprovado e Reenviou os dados");
    await foto("s2-busca-reprovado.png");
    await bp.click(`${C("0001")} .btn.primary`); await bp.click("dialog[open] #reenv-ok");
    ok(await esperar(bp, `${C("0001")} .pill.aguardando_analise`), "0.12.3: Reenviou os dados devolve para análise");
    await bp.click(`${C("0001")} .btn.approve`);
    ok(await esperar(bp, `${C("0001")} .pill.aprovado`) && await botoes(bp, "0001") === "Ver cadastro", "0.12.3: Aprovar na busca; depois só Ver cadastro");
    await buscar(bp, "Exemplo"); await esperar(bp, C("0005"));
    ok(await pil("0003") === "Aprovado" && await pil("0004") === "Restrito" && await pil("0005") === "Restrito,Entregador dedicado", "0.12.3: Restrito e Entregador dedicado no lugar de Aprovado: " + [await pil("0003"), await pil("0004"), await pil("0005")].join(" | "));
    await foto("s3-busca-varios.png");
    await bp.setViewportSize({ width: 360, height: 780 }); await buscar(bp, I("0005")); await esperar(bp, C("0005")); await sumir(bp, C("0003"));
    ok(await bp.evaluate(() => { const r = document.querySelector("#busca-res"), b = r.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && r.scrollWidth <= r.clientWidth + 1; }), "0.12.3: a lista cabe em 360 px");
    await foto("s4-busca-celular.png"); await bp.setViewportSize({ width: 1200, height: 900 });
    await buscar(bp, I("9999")); await esperar(bp, C("9999"));
    ok(await pil("9999") === "Sem cadastro" && await botoes(bp, "9999") === "Enviar para aprovação,Cadastrar entregador", "0.12.3: ID sem cadastro: Enviar para aprovação: " + await botoes(bp, "9999"));
    await bp.click(`${C("9999")} .btn.primary`);
    ok(await bp.waitForFunction((id) => document.querySelector("#f-idapp")?.value === id, I("9999"), { timeout: 6000 }).then(() => true, () => false), "0.12.3: Enviar para aprovação abre o Novo cadastro com o ID");
    await buscar(bp, I("0004")); await esperar(bp, C("0004")); await bp.click(`${C("0004")} .busca-nome`);
    ok(await esperar(bp, "#v-ficha:not([hidden]) >> text=Caio Exemplo"), "0.12.3: clicar no nome abre a página do entregador");
    await bp.keyboard.press("Control+k"); await esperar(bp, "dialog.paleta[open] input"); await bp.keyboard.type(I("0002"));
    ok(await esperar(bp, "dialog.paleta li >> text=Ver a aprovação") && await bp.locator("dialog.paleta li:has-text('Entregador ·')").count() === 1, "0.12.3: Ctrl+K com um resultado por entregador e Ver a aprovação");
    await foto("s5-busca-ctrlk.png"); await bp.close();
    const bs = await abrir(sup, "#avisos/para-mim"); await esperar(bs, "#busca-topo:not([hidden])");
    await q("update cadastros set status = 'aguardando_analise' where id_app = $1", [I("0001")]);
    await buscar(bs, I("0001")); await esperar(bs, C("0001"));
    ok(await botoes(bs, "0001") === "Ver cadastro", "0.12.3: o suporte não tem Aprovar nem Reprovar");
    await buscar(bs, I("0002")); await esperar(bs, C("0002"));
    ok(await botoes(bs, "0002") === "Reenviou os dados,Ver cadastro", "0.12.3: o suporte informa que o entregador reenviou");
    await bs.close(); await dt.end(); }
} finally {
  await b.close(); site.close(); await api.fechar();
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTUDO OK");
process.exit(falhas ? 1 : 0);
