// Testes da 009z6 (supabase/009z6-pedidos-fora-do-limite.sql): pedidos vindos do Tableau, sinais (chegada na loja,
// acima de 45 min, finalização tardia), causa, rota com vários pedidos, decidir (restrição ou descarte), juntar à
// restrição do dia, reabrir, guarda de 20 dias e quem pode o quê. Carrega TODAS as migrações (o banco de hoje).
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node pedidos.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z6-pedidos-fora-do-limite.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z7-guarda-7-dias.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z8-pedidos-limpeza-por-semana.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z9-escolher-entregador-pedido.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z10-analises-pedidos.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z11-analises-atraso-30.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z13-rota-e-bairro.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z14-limite-35.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z15-limite-30.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z16-reenvio-que-vale.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z17-mais-entregadores.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z18-monitoramento-novo.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z19-envio-que-cabe.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z20-envio-leve.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z21-calculo-em-partes.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z23-impacto-geral.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z24-metas-no-calendario.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z25-calendario-referencia.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z26-monitoramento-rapido.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z27-motivos-dos-atrasos.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z28-cidade-rapida.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z29-sla-geral-na-cidade.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z30-metas-por-cidade.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z31-dias-do-horario.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z32-mapa-mes-anterior.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z33-sla-do-dia.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z34-tarefas-para-hoje.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z35-ajustes-inicio.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z36-nova-tarefa.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z37-tratativas-sem-atraso.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z38-sub-responsavel.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z39-meta-entregas.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z40-todas-no-inicio.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/009z42-numeros-entregadores.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.5.0-calendario.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.5.0b-planejamento.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.6.0-detalhes-entregador.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.6.2-nome-do-tableau.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.7.0-semana.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.7.1-apagar-planejamento.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.7.2-aumentar-missao.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.7.3-entregadores-pelo-servico.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.8.0-semana-segunda.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.8.3-sla-comecaram.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.9.0-como-foi-o-planejamento.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.9.1-pedir-cadastros.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.9.2-previsao-x-aconteceu.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.10.0-inicio-telas-citadas.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.11.5-horarios-sem-gente.sql", import.meta.url), "utf8"));
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.12.2b-glossario.sql", import.meta.url), "utf8"));
await liberarParaTestes(db);

const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const mod = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes");
const mon = pessoa("monitor.ped@x.com", "Monitor Pedidos");
const sup = pessoa("suporte.ped@x.com", "Suporte Pedidos");
const fora = pessoa("fora.ped@x.com", "Sem Restrições");
async function rpc(quem, fn, args = {}) {
  const nomes = Object.keys(args);
  await db.query("begin");
  try {
    await db.query("set local role authenticated");
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: quem.sub, email: quem.email, role: "authenticated" })]);
    const { rows } = await db.query(`select public.${fn}(${nomes.map((n, i) => `${n} => $${i + 1}`).join(", ")}) as r`,
      Object.values(args).map((v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v)));
    await db.query("commit");
    return rows[0].r;
  } catch (e) { await db.query("rollback"); throw e; }
}
let n = 0, falhas = 0;
async function t(nome, fn) { n++; try { await fn(); console.log("ok    ", nome); } catch (e) { falhas++; console.log("FALHOU", nome, "→", e.message); } }
const igual = (a, b, msg = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const verdade = (c, msg) => { if (!c) throw new Error(msg); };
const erro = async (p, trecho) => { try { await p; } catch (e) { if (!e.message.includes(trecho)) throw new Error("erro diferente: " + e.message); return; } throw new Error("devia falhar: " + trecho); };
const um = async (sql, p = []) => (await db.query(sql, p)).rows[0];

await rpc(mod, "entrar");
await db.query("update membros set papel_bloqueios = 'moderador' where email = $1", [mod.email]);
for (const [p, pa, pb] of [[mon, "monitorador", "monitorador"], [sup, "suporte", "suporte"], [fora, "suporte", null]]) {
  await db.query("insert into membros (email, nome, papel, papel_bloqueios) values ($1, $2, $3, $4) on conflict do nothing", [p.email, p.nome, pa, pb]);
  await rpc(p, "entrar");
}
await db.query("insert into cidades (nome) values ('LAGARTO - SE') on conflict do nothing");

// um dia de Lagarto (horário de Brasília, -03:00), há 2 dias, tempos em minutos a partir do chamado
const dia = (await um("select to_char((now() at time zone 'America/Sao_Paulo')::date - 2, 'YYYY-MM-DD') d")).d;
const h = (min) => { const b = new Date(`${dia}T12:00:00-03:00`); return new Date(b.getTime() + min * 60000).toISOString(); };
const ped = (id, e, m) => ({ entrega_id: id, codigo: id.slice(-6).toUpperCase(), cidade: "LAGARTO - SE", loja: m.loja || "Loja Teste",
  chamado_em: h(m.c ?? 0), aceite_em: m.a == null ? null : h(m.a), chegou_em: m.l == null ? null : h(m.l), saiu_em: m.s == null ? null : h(m.s),
  entregue_em: m.e == null ? null : h(m.e), finalizado_em: m.f == null ? null : h(m.f),
  entregador_nome: e.nome, entregador_id: e.id ?? null, entregador_situacao: e.sit || (e.id ? "ok" : "sem_id"), entregador_opcoes: e.opcoes || [] });
const ana = { nome: "Ana Entregadora", id: "ana0001" }, bia = { nome: "Bia Entregadora", id: "bia0002" }, cai = { nome: "Caio Rota", id: "cai0003" };
const dup = { nome: "Duda Igual", id: null, sit: "escolher", opcoes: [{ id: "dud0004", cidade: "LAGARTO" }, { id: "dud0005", cidade: "LAGARTO" }] };
const itens = [
  { ...ped("pedido000001", ana, { a: 1, l: 20, s: 22, e: 30, f: 31 }), distancia_m: 1506 },          // chegou na loja 19 min após aceitar → atenção
  ped("pedido000002", bia, { a: 2, l: 8, s: 10, e: 50, f: 51, loja: "Outra Loja" }),  // 50 min no total, entrega 48 min sozinho → entregador
  ped("pedido000003", cai, { a: 1, l: 5, s: 6, e: 46, f: 47 }),            // rota com o 4 (saíram juntos) → causa rota
  ped("pedido000004", cai, { a: 1, l: 5, s: 8, e: 20, f: 21 }),            // dentro do limite (só serve para a rota)
  ped("pedido000005", ana, { c: 60, a: 75, l: 80, s: 82, e: 104, f: 105 }),         // 44 min, demorou para aceitar (29 em tela) → causa aceite (info)
  ped("pedido000006", bia, { c: 120, a: 121, l: 125, s: 126, e: 140, f: 165 }),            // finalizou 25 min depois de entregar → finalização tardia
  ped("pedido000007", dup, { a: 1, l: 18, s: 20, e: 28, f: 29 }),          // chegada > 15, ID a escolher
  ped("pedido000008", ana, { a: 1, l: 5, s: 6, e: 15, f: 16 }),            // normal, sem sinal
];

await t("Só o moderador das restrições envia os pedidos; quem não tem o módulo nem vê", async () => {
  await erro(rpc(mon, "importar_pedidos", { p_itens: itens }), "");
  await erro(rpc(sup, "importar_pedidos", { p_itens: itens }), "");
  await erro(rpc(fora, "listar_pedidos", {}), "módulo");
  const r = await rpc(mod, "importar_pedidos", { p_itens: itens });
  igual(r.gravados, 8, "gravados");
});

await t("Ao fechar a importação: sinais, causa e rota calculados como na regra", async () => {
  const r = await rpc(mod, "fechar_importacao_pedidos", { p_de: h(-60), p_ate: h(600) });
  igual([r.pedidos, r.com_sinal, r.atencao, r.chegada, r.total, r.finalizacao, r.sem_id], [8, 6, 3, 2, 3, 1, 1], "resumo");
  const p = Object.fromEntries((await db.query("select entrega_id, causa, atencao, rota_n, sinal_chegada, sinal_total, sinal_finalizacao, tem_sinal from pedidos_log")).rows.map((x) => [x.entrega_id, x]));
  igual([p.pedido000001.sinal_chegada, p.pedido000001.atencao], [true, true], "1: chegada");
  igual([p.pedido000002.causa, p.pedido000002.atencao], ["entregador", true], "2: entregador");
  igual([p.pedido000003.causa, p.pedido000003.rota_n, p.pedido000003.atencao], ["rota", 2, false], "3: rota");
  igual([p.pedido000005.causa, p.pedido000005.atencao], ["aceite", false], "5: aceite");
  igual([p.pedido000006.sinal_finalizacao, p.pedido000006.sinal_total, p.pedido000006.atencao], [true, false, false], "6: finalização");
  igual(p.pedido000008.tem_sinal, false, "8: normal");
});

await t("Números do topo, filtro 'a demora não foi do entregador', sugestão e distância", async () => {
  const r = await rpc(sup, "listar_pedidos", {});
  igual(r.numeros, { loja: 2, total: 3, chegada: 2, pedidos: 8, esperando: 5, confirmados: 0, descartados: 0 }, "números");
  const l = await rpc(sup, "listar_pedidos", { p_tipo: "loja" });
  igual(l.itens.map((i) => i.entrega_id).sort(), ["pedido000003", "pedido000005"], "rota e aceite");
  const ana = r.itens.find((i) => i.entrega_id === "pedido000001");
  igual([ana.sugestao.ocorrencia, ana.sugestao.janela_dias, ana.sugestao.infracao], [1, 60, "Atraso na Coleta ou na Entrega Sem Justificativa"], "sugestão");
  igual(r.itens.find((i) => i.entrega_id === "pedido000007").sugestao, null, "sem ID, sem sugestão");
  igual(Number((await um("select pedidos from pedidos_dia where cidade = 'LAGARTO - SE'")).pedidos), 8, "pedidos do dia");
});

await t("Reenviar os mesmos pedidos não duplica", async () => {
  await rpc(mod, "importar_pedidos", { p_itens: itens });
  await rpc(mod, "fechar_importacao_pedidos", { p_de: h(-60), p_ate: h(600) });
  igual(Number((await um("select count(*) c from pedidos_log")).c), 8);
});

await t("A lista traz só os pedidos com sinal, os que precisam de atenção primeiro, com as contagens por tipo e situação", async () => {
  const r = await rpc(sup, "listar_pedidos", {});
  igual(r.total, 6, "total");
  igual(r.itens.slice(0, 3).every((i) => i.atencao), true, "atenção primeiro");
  igual([r.tipos.todos, r.tipos.atrasos, r.tipos.atencao, r.tipos.chegada, r.tipos.total, r.tipos.finalizacao], [6, 5, 3, 2, 3, 1], "tipos");
  igual((await rpc(sup, "listar_pedidos", { p_tipo: "atrasos" })).total, 5, "atrasos = chegada ou 45 min");
  igual(r.situacoes, { todos: 6, a_decidir: 6, restricao: 0, descartado: 0 }, "situações");
  igual(r.cidades, ["LAGARTO - SE"], "cidades");
  igual(r.regras.infracao, "Atraso na Coleta ou na Entrega Sem Justificativa", "infração");
  verdade(!("importado_por" in r.itens[0]) && !("decidido_por" in r.itens[0]), "não expõe uuid de quem importou/decidiu");
  const so = await rpc(sup, "listar_pedidos", { p_tipo: "chegada" });
  igual(so.itens.map((i) => i.entrega_id).sort(), ["pedido000001", "pedido000007"], "filtro chegada");
  igual((await rpc(sup, "listar_pedidos", { p_loja: "Outra Loja" })).total, 1, "filtro loja");
  igual((await rpc(sup, "listar_pedidos", { p_busca: "bia0002" })).total, 2, "busca por ID");
  igual((await rpc(sup, "listar_pedidos", { p_de: dia, p_ate: dia })).total, 6, "período");
});

let bloq;
await t("Confirmar restrição: registra a restrição de atraso com o pedido no comentário e marca o pedido", async () => {
  const prep = await rpc(sup, "preparar_restricao_pedido", { p_entrega_id: "pedido000001", p_id_app: "ana0001" });
  igual(prep.infracao.nome, "Atraso na Coleta ou na Entrega Sem Justificativa");
  igual(prep.previa.ocorrencia, 1, "1ª ocorrência");
  igual(prep.juntar, null, "nada para juntar");
  const r = await rpc(sup, "pedido_virar_restricao", { p_entrega_id: "pedido000001", p_id_app: "ana0001", p_nome: "Ana Entregadora",
    p_cidade: "LAGARTO - SE", p_comentario: "Pedido 000001: chegou na loja 19 min depois de aceitar." });
  bloq = r.id;
  const b = await um("select id_app, infracao_id, registrado_por_nome from bloqueios where id = $1", [bloq]);
  igual([b.id_app, b.registrado_por_nome], ["ana0001", "Suporte Pedidos"]);
  const p = await um("select decisao, bloqueio_id, decidido_por_nome from pedidos_log where entrega_id = 'pedido000001'");
  igual([p.decisao, p.bloqueio_id, p.decidido_por_nome], ["restricao", bloq, "Suporte Pedidos"]);
  const c = await um("select texto from comentarios_entregador where bloqueio_id = $1 and tipo = 'comentario'", [bloq]);
  verdade(c && c.texto.includes("19 min"), "comentário com o pedido");
});

await t("Quem chega depois vê que já foi decidido, e por quem", async () => {
  await erro(rpc(mon, "pedido_virar_restricao", { p_entrega_id: "pedido000001", p_id_app: "ana0001", p_nome: "Ana Entregadora", p_cidade: "LAGARTO - SE" }), "já foi decidido por Suporte Pedidos");
  await erro(rpc(mon, "descartar_pedido", { p_entrega_id: "pedido000001", p_motivo: "loja" }), "já foi decidido");
});

await t("Outro pedido do mesmo entregador no mesmo dia: a prévia oferece juntar, e juntar não cria outra restrição", async () => {
  const prep = await rpc(mon, "preparar_restricao_pedido", { p_entrega_id: "pedido000005", p_id_app: "ana0001" });
  igual([prep.juntar.id, prep.juntar.pedidos], [bloq, 1], "juntar");
  // registrar outra logo em seguida esbarra na trava de 10 min do registro
  await erro(rpc(mon, "pedido_virar_restricao", { p_entrega_id: "pedido000005", p_id_app: "ana0001", p_nome: "Ana Entregadora", p_cidade: "LAGARTO - SE" }), "há poucos minutos");
  const r = await rpc(mon, "pedido_virar_restricao", { p_entrega_id: "pedido000005", p_id_app: "ana0001", p_nome: "Ana Entregadora",
    p_cidade: "LAGARTO - SE", p_comentario: "Pedido 000005 juntado.", p_juntar: true });
  igual([r.id, r.juntado], [bloq, true]);
  igual(Number((await um("select count(*) c from bloqueios where id_app = 'ana0001'")).c), 1, "uma restrição só");
  igual(Number((await um("select count(*) c from pedidos_log where bloqueio_id = $1", [bloq])).c), 2, "dois pedidos nela");
});

await t("Pedido informativo também pode virar restrição; ID escolhido pela pessoa fica gravado", async () => {
  const r = await rpc(mon, "pedido_virar_restricao", { p_entrega_id: "pedido000007", p_id_app: "dud0005", p_nome: "Duda Igual", p_cidade: "LAGARTO - SE" });
  const p = await um("select entregador_id, entregador_situacao from pedidos_log where entrega_id = 'pedido000007'");
  igual([p.entregador_id, p.entregador_situacao], ["dud0005", "ok"]);
  verdade(r.id, "restrição criada");
});

await t("Descartar pede o motivo (e o texto em 'Outro') e guarda quem decidiu", async () => {
  await erro(rpc(sup, "descartar_pedido", { p_entrega_id: "pedido000003", p_motivo: "nada" }), "Escolha o motivo");
  await erro(rpc(sup, "descartar_pedido", { p_entrega_id: "pedido000003", p_motivo: "outro" }), "Escreva o motivo");
  verdade((await um("select pg_get_functiondef('public.descartar_pedido(text, text, text)'::regprocedure) d")).d.includes("'Demora para associar'"), "0.12.2: o motivo do descarte diz associar");
  await rpc(sup, "descartar_pedido", { p_entrega_id: "pedido000003", p_motivo: "rota" });
  const p = await um("select decisao, motivo, decidido_por_nome from pedidos_log where entrega_id = 'pedido000003'");
  igual([p.decisao, p.motivo, p.decidido_por_nome], ["descartado", "Rota com vários pedidos", "Suporte Pedidos"]);
  const r = await rpc(sup, "listar_pedidos", { p_situacao: "descartado" });
  igual(r.itens.map((i) => i.entrega_id), ["pedido000003"]);
  igual(r.situacoes, { todos: 6, a_decidir: 2, restricao: 3, descartado: 1 }, "situações");
});

await t("Reenviar o arquivo não desfaz uma decisão", async () => {
  await rpc(mod, "importar_pedidos", { p_itens: itens });
  await rpc(mod, "fechar_importacao_pedidos", { p_de: h(-60), p_ate: h(600) });
  const p = await um("select decisao, entregador_id from pedidos_log where entrega_id = 'pedido000007'");
  igual([p.decisao, p.entregador_id], ["restricao", "dud0005"]);
});

await t("Só o moderador reabre uma decisão", async () => {
  await erro(rpc(mon, "reabrir_pedido", { p_entrega_id: "pedido000003" }), "");
  const lista = await rpc(mod, "listar_pedidos", { p_situacao: "descartado" });
  igual(lista.itens[0].pode_reabrir, true, "moderador vê o botão");
  igual((await rpc(mon, "listar_pedidos", { p_situacao: "descartado" })).itens[0].pode_reabrir, false, "monitorador não");
  await rpc(mod, "reabrir_pedido", { p_entrega_id: "pedido000003" });
  igual((await um("select decisao from pedidos_log where entrega_id = 'pedido000003'")).decisao, null);
});

await t("Pedidos sem sinal são apagados depois de 7 dias (009z7); os com sinal ficam", async () => {
  igual(Number((await um("select guardar_dias from parametros_pedidos")).guardar_dias), 7, "guarda");
  const velho = (min) => new Date(Date.now() - 9 * 86400000 + min * 60000).toISOString();
  await rpc(mod, "importar_pedidos", { p_itens: [
    { entrega_id: "velho0000001", cidade: "LAGARTO - SE", chamado_em: velho(0), aceite_em: velho(1), chegou_em: velho(5), saiu_em: velho(6), entregue_em: velho(15), finalizado_em: velho(16), entregador_nome: "Ana Entregadora" },
    { entrega_id: "velho0000002", cidade: "LAGARTO - SE", chamado_em: velho(0), aceite_em: velho(1), chegou_em: velho(25), saiu_em: velho(26), entregue_em: velho(35), finalizado_em: velho(36), entregador_nome: "Bia Entregadora" }] });
  const r = await rpc(mod, "fechar_importacao_pedidos", { p_de: velho(-60), p_ate: velho(600) });
  igual(r.apagados, 1, "apagou o normal");
  igual((await db.query("select entrega_id from pedidos_log where entrega_id like 'velho%'")).rows.map((x) => x.entrega_id), ["velho0000002"]);
});

await t("009z8: envio de várias semanas antigas fechado uma semana por vez não apaga as semanas ainda não calculadas", async () => {
  await db.query("update parametros_pedidos set guardar_sinal_dias = 365, guardar_resumo_dias = 365 where unico");   // os testes antigos usam datas de meses atrás
  const em = (dias, min) => new Date(Date.now() - dias * 86400000 + min * 60000).toISOString();
  // semana A (40 dias atrás) e semana B (30 dias atrás): um pedido com atraso e um normal em cada
  const p = (id, dias, chegada) => ({ entrega_id: id, cidade: "LAGARTO - SE", entregador_nome: "Semana Teste " + id.slice(-1),
    chamado_em: em(dias, 0), aceite_em: em(dias, 1), chegou_em: em(dias, 1 + chegada), saiu_em: em(dias, 2 + chegada),
    entregue_em: em(dias, 10 + chegada), finalizado_em: em(dias, 11 + chegada) });
  await rpc(mod, "importar_pedidos", { p_itens: [p("semanaA00001", 40, 20), p("semanaA00002", 40, 3), p("semanaB00003", 30, 20), p("semanaB00004", 30, 3)] });
  // como o site faz: 1ª semana, depois a 2ª
  await rpc(mod, "fechar_importacao_pedidos", { p_de: em(43, 0), p_ate: em(36, 0) });
  igual((await db.query("select entrega_id from pedidos_log where entrega_id like 'semana%' order by 1")).rows.map((x) => x.entrega_id),
    ["semanaA00001", "semanaB00003", "semanaB00004"], "depois da 1ª semana: o normal da semana A sai, a semana B fica inteira");
  await rpc(mod, "fechar_importacao_pedidos", { p_de: em(36, 0), p_ate: em(29, 0) });
  igual((await db.query("select entrega_id from pedidos_log where entrega_id like 'semana%' order by 1")).rows.map((x) => x.entrega_id),
    ["semanaA00001", "semanaB00003"], "depois da 2ª: ficam os dois com atraso");
});

await t("009z9: nome igual — mostra os entregadores com o nome e grava o escolhido (neste ou em todos os pedidos do nome)", async () => {
  const gemeo = { nome: "Gemeo Igual", id: "gem00001", sit: "conferir", opcoes: [{ id: "gem00001", cidade: "Lagarto" }, { id: "gem00002", cidade: "Itabaiana" }] };
  await rpc(mod, "importar_pedidos", { p_itens: [
    ped("gemeo0000001", gemeo, { c: 400, a: 401, l: 420, s: 421, e: 430, f: 431 }),
    ped("gemeo0000002", gemeo, { c: 500, a: 501, l: 520, s: 521, e: 530, f: 531 })] });
  await rpc(mod, "fechar_importacao_pedidos", { p_de: h(380), p_ate: h(560) });
  await db.query("insert into entregadores (id_app, nome, cidade) values ('gem00002', 'Gemeo Igual', 'LAGARTO - SE') on conflict do nothing");
  const o = await rpc(sup, "opcoes_entregador_pedido", { p_entrega_id: "gemeo0000001" });
  igual([o.opcoes.length, o.pedidos_mesmo_nome, o.opcoes[0].id, o.opcoes[0].atual], [2, 2, "gem00001", true], "opções, com o atual primeiro");
  igual([o.opcoes[1].ficha_nome, o.opcoes[1].cidade_tableau], ["Gemeo Igual", "Itabaiana"], "o que se sabe do outro ID");
  await erro(rpc(sup, "escolher_entregador_pedido", { p_entrega_id: "gemeo0000001", p_id_app: "x" }), "Escolha o ID");
  const r = await rpc(sup, "escolher_entregador_pedido", { p_entrega_id: "gemeo0000001", p_id_app: "gem00002", p_todos: true });
  igual(r.pedidos, 2, "os dois pedidos do nome");
  igual((await db.query("select entregador_id, entregador_situacao from pedidos_log where entrega_id like 'gemeo%' order by 1")).rows.map((x) => [x.entregador_id, x.entregador_situacao]),
    [["gem00002", "ok"], ["gem00002", "ok"]], "ID gravado e aviso some");
  await erro(rpc(sup, "escolher_entregador_pedido", { p_entrega_id: "pedido000001", p_id_app: "abcd1234" }), "já foi decidido");
  await erro(rpc(fora, "opcoes_entregador_pedido", { p_entrega_id: "gemeo0000001" }), "módulo");
});

await t("009z10: o resumo guarda o dia inteiro e a análise monta mapa, rota, entregador e causas", async () => {
  const r = await rpc(sup, "analise_pedidos", { p_dias: 60 });
  verdade(!r.vazio && r.totais.pedidos >= 8, "totais: " + JSON.stringify(r.totais));
  const dow = (await um("select extract(dow from (now() at time zone 'America/Sao_Paulo')::date - 2)::int d")).d;
  verdade(r.mapa.some((x) => x.dia === dow && x.hora === 12 && x.pedidos >= 1), "mapa com o dia e a hora dos pedidos");
  verdade(r.rota.em_rota >= 2, "pedidos 3 e 4 saíram juntos");
  const ana = r.entregador.quem.find((x) => x.id === "ana0001");
  verdade(ana && ana.casos >= 1 && ana.restricoes >= 1, "Ana aparece em quem mais repete, com a restrição registrada");
  verdade(r.causas_semana.length >= 1 && r.causas_semana.some((w) => w.entregador >= 1), "causas por semana");
  await erro(rpc(fora, "analise_pedidos", {}), "módulo");
});

await t("009z10: um dia incompleto (pedidos normais já apagados) não estraga o resumo", async () => {
  // as semanas de 40 e 30 dias atrás: 2 pedidos cada; depois da limpeza ficou só o com atraso
  const antes = await um("select sum(pedidos)::int n from pedidos_resumo where dia = (now() at time zone 'America/Sao_Paulo')::date - 30");
  igual(antes.n, 2, "o resumo contou os 2 pedidos do dia");
  await db.query("select resumir_pedidos(now() - interval '45 days', now() - interval '25 days')");
  igual((await um("select sum(pedidos)::int n from pedidos_resumo where dia = (now() at time zone 'America/Sao_Paulo')::date - 30")).n, 2, "refazer com 1 pedido não troca o resumo de 2");
});

await t("009z11: a causa do atraso é a etapa que mais passou do próprio limite", async () => {
  const c = async (...v) => (await um("select causa_atraso($1, $2, $3, $4, $5, $6) c", v)).c;
  igual(await c(5, 20, 2, 25, 20, 2), "loja", "esperou 25 min na loja e saiu em rota: a loja pesou mais (15 além) que a rota (5 além)");
  igual(await c(5, 20, 2, 12, 30, 2), "rota", "rota de 30 min da loja ao cliente pesa mais que 2 min além na loja");
  igual(await c(20, 30, 2, 12, 10, 1), "entregador", "chegou 5 min além do limite");
  igual(await c(10, 30, 8, 8, 12, 2), "outras", "nenhuma etapa passou do limite: soma de pequenas demoras");
  igual(await c(null, null, 25, null, null, 1), "aceite", "25 min para alguém aceitar");
});

await t("009z11: as Análises contam atraso a partir de 30 min e deixam de fora o resumo antigo", async () => {
  const r = await rpc(sup, "analise_pedidos", { p_dias: 60 });
  igual(r.atraso_min, 30, "limite de 30 min");
  const esperado = (await um("select count(*)::int n from pedidos_log where t_total > 30 and (chamado_em at time zone 'America/Sao_Paulo')::date between $1 and $2", [r.de, r.ate])).n;
  verdade(r.totais.atraso >= 1 && r.totais.atraso <= esperado + 2, `atrasos ${r.totais.atraso} (no banco agora: ${esperado})`);
  const soma = r.causas_semana.reduce((a, w) => a + w.entregador + w.loja + w.aceite + w.rota + w.outras, 0);
  igual(soma, r.totais.atraso, "cada atraso entra numa causa só");
  verdade(r.lojas.every((l) => "espera_loja" in l && "atraso" in l), "lojas com atrasos e espera na loja");
  await db.query("update pedidos_resumo set atraso_min = null where dia = $1", [r.ate]);
  const r2 = await rpc(sup, "analise_pedidos", { p_dias: 60 });
  verdade(r2.antigos === true && (r2.vazio || r2.ate < r.ate), "o dia sem as contas novas fica de fora e o aviso de reenviar aparece");
  await db.query("select resumir_pedidos(now() - interval '60 days', now())");
});

await t("009z15: a rota diz quem chegou tarde na loja, separado do total", async () => {
  const d1 = (await um("select to_char((now() at time zone 'America/Sao_Paulo')::date - 1, 'YYYY-MM-DD') d")).d;
  const h1 = (min) => new Date(new Date(`${d1}T17:00:00-03:00`).getTime() + min * 60000).toISOString();
  const rr = (id, m) => ({ entrega_id: id, codigo: id.slice(-6).toUpperCase(), cidade: "LAGARTO - SE", loja: "Loja Chegada", bairro: "CENTRO",
    chamado_em: h1(m.c), aceite_em: h1(m.c + 1), chegou_em: h1(m.ch), saiu_em: h1(30), entregue_em: h1(m.e), finalizado_em: h1(m.e + 1),
    entregador_nome: "Caio Chegada", entregador_id: "caio0015", entregador_situacao: "ok", entregador_opcoes: [] });
  // o 1º foi aceito cedo e ele levou 20 min para chegar na loja (total 26 min); o 2º passou do total (50 min)
  await rpc(mod, "importar_pedidos", { p_itens: [rr("chegped00001", { c: 10, ch: 31, e: 36 }), rr("chegped00002", { c: 0, ch: 10, e: 50 })] });
  await rpc(mod, "fechar_importacao_pedidos", { p_de: `${d1}T00:00:00-03:00`, p_ate: `${d1}T23:59:59-03:00` });
  const r = (await um("select rota_pedidos from pedidos_log where entrega_id = 'chegped00002'")).rota_pedidos;
  const um1 = r.find((x) => x.entrega_id === "chegped00001"), dois = r.find((x) => x.entrega_id === "chegped00002");
  verdade(um1.chegada === true && Number(um1.t_chegada) === 20 && Number(um1.t_total) === 26, "o de 26 min aparece como chegou tarde na loja (20 min)");
  verdade(dois.chegada === false, "o que passou só do total não é marcado como chegada tarde");
});

await t("009z13: guarda o bairro em maiúsculas e a rota de quem saiu junto, mesmo depois da limpeza", async () => {
  const d1 = (await um("select to_char((now() at time zone 'America/Sao_Paulo')::date - 1, 'YYYY-MM-DD') d")).d;
  const h1 = (min) => new Date(new Date(`${d1}T15:00:00-03:00`).getTime() + min * 60000).toISOString();
  const rr = (id, m, bairro) => ({ entrega_id: id, codigo: id.slice(-6).toUpperCase(), cidade: "LAGARTO - SE", loja: "Loja Rota", bairro,
    chamado_em: h1(0), aceite_em: h1(1), chegou_em: h1(4), saiu_em: h1(m.s), entregue_em: h1(m.e), finalizado_em: h1(m.e + 1),
    entregador_nome: "Rui Rota", entregador_id: "rui0009", entregador_situacao: "ok", entregador_opcoes: [] });
  await rpc(mod, "importar_pedidos", { p_itens: [rr("rotaped00001", { s: 6, e: 14 }, "  centro   novo "), rr("rotaped00002", { s: 7, e: 22 }, "Brejo"),
    rr("rotaped00003", { s: 8, e: 50 }, "brejo")] });
  await rpc(mod, "fechar_importacao_pedidos", { p_de: `${d1}T00:00:00-03:00`, p_ate: `${d1}T23:59:59-03:00` });
  const p3 = await um("select bairro, rota_pedidos from pedidos_log where entrega_id = 'rotaped00003'");
  igual(p3.bairro, "BREJO", "bairro em maiúsculas");
  igual((await um("select bairro from pedidos_log where entrega_id = 'rotaped00001'")).bairro, "CENTRO NOVO", "espaços juntados");
  igual(p3.rota_pedidos.map((x) => x.entrega_id), ["rotaped00001", "rotaped00002", "rotaped00003"], "os três, na ordem da entrega");
  igual(p3.rota_pedidos.map((x) => x.bairro), ["CENTRO NOVO", "BREJO", "BREJO"]);
  igual(p3.rota_pedidos.map((x) => x.chegada), [false, false, false], "009z15: ninguém chegou tarde na loja (3 min depois de aceitar)");
  await db.query("delete from pedidos_log where entrega_id in ('rotaped00001', 'rotaped00002')");
  const j = (await rpc(sup, "listar_pedidos", { p_busca: "rotaped00003" })).itens[0];
  verdade(j && j.bairro === "BREJO" && j.rota_pedidos.length === 3, "o cartão ainda mostra a rota depois que os companheiros saíram do banco");
  const rb = await um("select sum(pedidos)::int n from pedidos_resumo_bairro where dia = $1 and bairro = 'BREJO'", [d1]);
  igual(rb.n, 2, "resumo por bairro");
  const ab = await rpc(sup, "analise_pedidos_bairros", { p_dias: 30 });
  verdade(!ab.vazio && ab.pedidos >= 3 && Array.isArray(ab.bairros), "análise por bairro: " + JSON.stringify(ab).slice(0, 120));
  await erro(rpc(fora, "analise_pedidos_bairros", {}), "módulo");
});

await t("009z13: Sem chamar separa quem parou, quem está chamando menos e o parceiro ativado que ainda não chamou", async () => {
  await db.query("insert into cidades (nome) values ('ESTANCIA - SE') on conflict do nothing");
  const ref = (await um("select (now() at time zone 'America/Sao_Paulo')::date - 1 d")).d;
  const dias = (await db.query("select generate_series($1::date - 40, $1::date, '1 day')::date d", [ref])).rows.map((x) => x.d);
  for (const d of dias) {
    const k = Math.round((new Date(ref) - d) / 86400000);   // dias antes do último
    const linhas = [["Loja Viva", 3]];
    if (k >= 5) linhas.push(["Loja Parada", 2]);              // parou há 5 dias
    linhas.push(["Loja Fraca", k < 7 ? (k % 3 === 0 ? 1 : 0) : 4]);   // caiu de 28 para ~3 por semana
    for (const [loja, q] of linhas) if (q) await db.query("insert into pedidos_resumo (dia, hora, cidade, loja, pedidos, atraso_min) values ($1, 12, 'ESTANCIA - SE', $2, $3, 30)", [d, loja, q]);
  }
  await rpc(mod, "registrar_parceiro", { p_estabelecimento: "Loja Parada", p_cidade: "ESTANCIA - SE" });
  await rpc(mod, "registrar_parceiro", { p_estabelecimento: "Padaria Nova", p_cidade: "ESTANCIA - SE" });
  const s = await rpc(sup, "parceiros_sem_chamar", { p_cidade: "ESTANCIA - SE" });
  igual(s.parou.map((x) => [x.loja, x.dias, x.parceiro]), [["Loja Parada", 5, true]], "parou de chamar");
  igual(s.menos.map((x) => x.loja), ["Loja Fraca"], "chamando menos");
  igual(s.sem_pedido.map((x) => x.estabelecimento), ["Padaria Nova"], "ativado que ainda não chamou");
  verdade(!s.parou.concat(s.menos).some((x) => x.loja === "Loja Viva"), "a loja que chama todo dia não aparece");
});

await t("009z15: o Monitoramento avisa a partir de 30 min; para o entregador, 30 min com o pedido em tela", async () => {
  const rg = await rpc(sup, "regras_pedidos");
  igual([Number(rg.total_min), Number(rg.entrega_min), Number(rg.chegada_min)], [30, 30, 15], "total 30, em tela 30, coleta 15");
  const d2 = (await um("select to_char((now() at time zone 'America/Sao_Paulo')::date - 1, 'YYYY-MM-DD') d")).d;
  const h2 = (min) => new Date(new Date(`${d2}T18:00:00-03:00`).getTime() + min * 60000).toISOString();
  await rpc(mod, "importar_pedidos", { p_itens: [{ entrega_id: "limite35ped1", codigo: "LIM035", cidade: "LAGARTO - SE", loja: "Loja Teste",
    chamado_em: h2(0), aceite_em: h2(1), chegou_em: h2(6), saiu_em: h2(8), entregue_em: h2(40), finalizado_em: h2(41),
    entregador_nome: "Lia Limite", entregador_id: "lia0035", entregador_situacao: "ok", entregador_opcoes: [] }] });
  await rpc(mod, "fechar_importacao_pedidos", { p_de: `${d2}T00:00:00-03:00`, p_ate: `${d2}T23:59:59-03:00` });
  const p = await um("select sinal_total, tem_sinal from pedidos_log where entrega_id = 'limite35ped1'");
  igual([p.sinal_total, p.tem_sinal], [true, true], "40 min passa do limite");
  // 33 min do chamado, 32 com o pedido em tela, saindo sozinho: atraso do entregador
  await rpc(mod, "importar_pedidos", { p_itens: [{ entrega_id: "limite30ped1", codigo: "LIM030", cidade: "LAGARTO - SE", loja: "Loja Teste",
    chamado_em: h2(100), aceite_em: h2(101), chegou_em: h2(106), saiu_em: h2(108), entregue_em: h2(133), finalizado_em: h2(134),
    entregador_nome: "Leo Limite", entregador_id: "leo0030", entregador_situacao: "ok", entregador_opcoes: [] }] });
  await rpc(mod, "fechar_importacao_pedidos", { p_de: `${d2}T00:00:00-03:00`, p_ate: `${d2}T23:59:59-03:00` });
  const q = await um("select sinal_total, causa from pedidos_log where entrega_id = 'limite30ped1'");
  igual([q.sinal_total, q.causa], [true, "entregador"], "33 min (32 em tela, sozinho) = atraso do entregador");
});

await t("009z16: reenvio do dia inteiro com uns poucos pedidos a menos refaz o resumo; envio parcial não", async () => {
  const d = (await um("select to_char((now() at time zone 'America/Sao_Paulo')::date - 15, 'YYYY-MM-DD') d")).d;
  const hd = (min) => new Date(new Date(`${d}T10:00:00-03:00`).getTime() + min * 60000).toISOString();
  const rv = (i, bairro) => ({ entrega_id: `reenv${String(i).padStart(7, "0")}`, codigo: `RV${i}`, cidade: "LAGARTO - SE", loja: "Loja Reenvio", bairro,
    chamado_em: hd(i * 20), aceite_em: hd(i * 20 + 1), chegou_em: hd(i * 20 + 4), saiu_em: hd(i * 20 + 6), entregue_em: hd(i * 20 + 15), finalizado_em: hd(i * 20 + 16),
    entregador_nome: "Rita Reenvio", entregador_id: "rit0016", entregador_situacao: "ok", entregador_opcoes: [] });
  const fecha = () => rpc(mod, "fechar_importacao_pedidos", { p_de: `${d}T00:00:00-03:00`, p_ate: `${d}T23:59:59-03:00` });
  const resumo = async () => Number((await um("select coalesce(sum(pedidos), 0) n from pedidos_resumo where dia = $1 and cidade = 'LAGARTO - SE'", [d])).n);
  const bairro = async () => Number((await um("select coalesce(sum(pedidos), 0) n from pedidos_resumo_bairro where dia = $1 and cidade = 'LAGARTO - SE'", [d])).n);
  await rpc(mod, "importar_pedidos", { p_itens: Array.from({ length: 10 }, (_, i) => rv(i, null)) });
  await fecha();
  igual([await resumo(), await bairro()], [10, 0], "1º envio: 10 pedidos, sem bairro");
  await db.query("update pedidos_log set importado_em = now() - interval '1 day' where entrega_id like 'reenv%'");
  // reenvio do dia inteiro, agora com o bairro, mas o Tableau trouxe 9
  await rpc(mod, "importar_pedidos", { p_itens: Array.from({ length: 9 }, (_, i) => rv(i, "Centro")) });
  await fecha();
  igual([await resumo(), await bairro()], [9, 9], "reenvio com 9 de 10 refaz o dia, com o bairro");
  await db.query("update pedidos_log set importado_em = now() - interval '1 day' where entrega_id like 'reenv%'");
  // envio parcial (3 pedidos) não estraga o resumo
  await rpc(mod, "importar_pedidos", { p_itens: Array.from({ length: 3 }, (_, i) => rv(i, "Brejo")) });
  await fecha();
  igual(await resumo(), 9, "envio parcial não troca o resumo");
});

await t("009z18: cancelados entram com a etapa e um resumo próprio, sem sinal e sem mexer nos finalizados", async () => {
  const d = (await um("select to_char((now() at time zone 'America/Sao_Paulo')::date - 2, 'YYYY-MM-DD') d")).d;
  const hd = (min) => new Date(new Date(`${d}T19:00:00-03:00`).getTime() + min * 60000).toISOString();
  const base = (i, x) => ({ entrega_id: `canc18_${String(i).padStart(5, "0")}`, codigo: `CA${i}`, cidade: "ITABAIANA - SE", loja: "Loja Canc", bairro: "Centro",
    chamado_em: hd(i), entregador_situacao: "sem_id", entregador_opcoes: [], ...x });
  const fin = Array.from({ length: 6 }, (_, i) => base(i, { aceite_em: hd(i + 4), chegou_em: hd(i + 8), saiu_em: hd(i + 10), entregue_em: hd(i + 20),
    finalizado_em: hd(i + 21), entregador_nome: "Zé Itabaiana", entregador_id: "ze00018", entregador_situacao: "ok" }));
  const can = [base(100, { status: "cancelado" }), base(101, { status: "cancelado" }), base(102, { status: "cancelado", aceite_em: hd(110) }),
    base(103, { status: "cancelado", aceite_em: hd(110), chegou_em: hd(115) }), base(104, { status: "cancelado", aceite_em: hd(110), chegou_em: hd(115), saiu_em: hd(118), entregue_em: hd(130), finalizado_em: hd(131) })];
  const fecha = () => rpc(mod, "fechar_importacao_pedidos", { p_de: `${d}T00:00:00-03:00`, p_ate: `${d}T23:59:59-03:00` });
  await rpc(mod, "importar_pedidos", { p_itens: fin });
  await fecha();
  await db.query("update pedidos_log set importado_em = now() - interval '1 day' where entrega_id like 'canc18_%'");
  await rpc(mod, "importar_pedidos", { p_itens: can });
  const r = await fecha();
  igual(r.cancelados, 5, "cancelados no fechamento");
  const pd = await um("select pedidos, cancelados from pedidos_dia where dia = $1 and cidade = 'ITABAIANA - SE'", [d]);
  igual([pd.pedidos, pd.cancelados], [6, 5], "pedidos do dia");
  igual(Number((await um("select sum(pedidos) n from pedidos_resumo where dia = $1 and cidade = 'ITABAIANA - SE'", [d])).n), 6, "finalizados no resumo (envio só de cancelados não troca)");
  const et = Object.fromEntries((await db.query("select etapa, sum(n)::int n from pedidos_resumo_cancel where dia = $1 group by 1 order by 1", [d])).rows.map((x) => [x.etapa, x.n]));
  igual(et, { depois_de_entregar: 1, indo_para_loja: 1, na_loja: 1, sem_entregador: 2 }, "etapas");
  const sinal = await um("select count(*) filter (where tem_sinal)::int s from pedidos_log where entrega_id like 'canc18_01%'");
  igual(sinal.s, 0, "cancelado não tem sinal");
  // tempo até associar e tempo de entrega no resumo por hora/loja e por bairro
  const rr = await um("select sum(n_associar)::int na, sum(soma_associar)::numeric sa, sum(n_total)::int nt, sum(soma_total)::numeric st from pedidos_resumo where dia = $1 and cidade = 'ITABAIANA - SE'", [d]);
  igual([rr.na, Number(rr.sa), rr.nt, Number(rr.st)], [6, 24, 6, 120], "associar 4 min, total 20 min");
  const rb = await um("select n_associar, lojas from pedidos_resumo_bairro where dia = $1 and cidade = 'ITABAIANA - SE' and bairro = 'CENTRO'", [d]);
  igual([rb.n_associar, rb.lojas], [6, { "Loja Canc": 6 }], "bairro com as lojas");
  // reenviar os finalizados não apaga os cancelados do resumo
  await db.query("update pedidos_log set importado_em = now() - interval '1 day' where entrega_id like 'canc18_%'");
  await db.query("delete from pedidos_log where status = 'cancelado' and entrega_id like 'canc18_%'");
  await rpc(mod, "importar_pedidos", { p_itens: fin });
  await fecha();
  igual(Number((await um("select sum(n) n from pedidos_resumo_cancel where dia = $1", [d])).n), 5, "cancelados continuam");
});

await t("009z18: resumo por entregador (atrasos do entregador, chegada, em tela, finalização) e rota separada por cidade", async () => {
  const d = (await um("select to_char((now() at time zone 'America/Sao_Paulo')::date - 3, 'YYYY-MM-DD') d")).d;
  const hd = (min) => new Date(new Date(`${d}T11:00:00-03:00`).getTime() + min * 60000).toISOString();
  const p = (i, cidade, nome, id, m) => ({ entrega_id: `ent18_${String(i).padStart(5, "0")}`, codigo: `EN${i}`, cidade, loja: "Loja E",
    chamado_em: hd(m.c), aceite_em: hd(m.c + 1), chegou_em: hd(m.c + m.l), saiu_em: hd(m.c + m.s), entregue_em: hd(m.c + m.e), finalizado_em: hd(m.c + m.f),
    entregador_nome: nome, entregador_id: id, entregador_situacao: id ? "ok" : "sem_id", entregador_opcoes: [] });
  await rpc(mod, "importar_pedidos", { p_itens: [
    p(1, "ITABAIANA - SE", "Mesmo Nome", "mes0001", { c: 0, l: 20, s: 22, e: 28, f: 29 }),      // chegada 19 min
    p(2, "ITABAIANA - SE", "Mesmo Nome", "mes0001", { c: 60, l: 5, s: 6, e: 40, f: 41 }),       // 39 em tela sozinho + atraso
    p(3, "ITABAIANA - SE", "Mesmo Nome", "mes0001", { c: 120, l: 5, s: 6, e: 15, f: 40 }),      // finalizou 25 min depois
    p(4, "LAGARTO - SE", "Mesmo Nome", null, { c: 60, l: 3, s: 6, e: 12, f: 13 }),              // outra cidade, mesma hora de saída
  ] });
  await rpc(mod, "fechar_importacao_pedidos", { p_de: `${d}T00:00:00-03:00`, p_ate: `${d}T23:59:59-03:00` });
  const e = await um("select pedidos, atraso, at_entregador, chegada, tela, finalizou, em_rota from pedidos_resumo_entregador where dia = $1 and chave = 'mes0001'", [d]);
  igual([e.pedidos, e.atraso, e.at_entregador, e.chegada, e.tela, e.finalizou, e.em_rota], [3, 1, 2, 1, 1, 1, 0], "entregador");
  igual((await um("select rota_n from pedidos_log where entrega_id = 'ent18_00002'")).rota_n, 1, "não junta com o homônimo de outra cidade");
  verdade(await um("select 1 from pedidos_resumo_entregador where dia = $1 and chave = '?mesmo nome' and cidade = 'LAGARTO - SE'", [d]), "sem ID: chave pelo nome");
});

await t("009z18: Parceiros separa parou, chamando menos, voltou e chamando mais, com as 8 semanas", async () => {
  await db.query("insert into cidades (nome) values ('BOQUIM - SE') on conflict do nothing");
  const ref = (await um("select (now() at time zone 'America/Sao_Paulo')::date - 1 d")).d;
  const dias = (await db.query("select generate_series($1::date - 60, $1::date, '1 day')::date d", [ref])).rows.map((x) => x.d);
  for (const d of dias) {
    const k = Math.round((new Date(ref) - d) / 86400000);
    const linhas = [["B Viva", 2]];
    if (k >= 5) linhas.push(["B Parada", 2]);
    linhas.push(["B Fraca", k < 7 ? (k % 3 === 0 ? 1 : 0) : 4]);
    if (k < 3 || k > 15) linhas.push(["B Voltou", 2]);   // parada do 3º ao 15º dia antes do último
    linhas.push(["B Forte", k < 7 ? 6 : 2]);
    for (const [loja, q] of linhas) if (q) await db.query("insert into pedidos_resumo (dia, hora, cidade, loja, pedidos, atraso_min) values ($1, 12, 'BOQUIM - SE', $2, $3, 30)", [d, loja, q]);
  }
  const s = await rpc(sup, "monitor_parceiros", { p_cidade: "BOQUIM - SE" });
  igual(s.parou.map((x) => x.loja), ["B Parada"], "parou");
  igual(s.menos.map((x) => x.loja), ["B Fraca"], "menos");
  igual(s.voltou.map((x) => [x.loja, x.parado_dias]), [["B Voltou", 13]], "voltou");
  igual(s.mais.map((x) => [x.loja, x.variacao]), [["B Forte", 200]], "mais");
  const forte = s.mais[0];
  igual(forte.semanas.length, 8, "8 semanas");
  igual(forte.semanas[7], 42, "a última semana por último");
});

await t("009z18: ranking dos entregadores (quem mais pesa / quem mais ajuda no SLA) e o detalhe", async () => {
  const r = await rpc(sup, "monitor_entregadores", { p_cidade: "ITABAIANA - SE", p_min: 0 });
  const mes = r.lista.find((x) => x.chave === "mes0001");
  verdade(mes, "Mesmo Nome no ranking");
  igual([mes.pedidos, mes.at_entregador, mes.atraso], [3, 2, 1], "números");
  igual(mes.impacto_cidade, Math.round(2 * 10000 / r.pedidos) / 100, "impacto = 2 atrasos do entregador / pedidos da cidade");
  igual(r.lista[0].chave, "mes0001", "quem mais pesa primeiro");
  const todas = Number((await um("select sum(pedidos) n from pedidos_resumo_entregador where dia between $1 and $2 and public.cidade_monitorada(cidade)", [r.de, r.ate])).n);
  verdade(todas > Number(r.pedidos), "há pedidos de outras cidades no período");
  igual(mes.impacto_geral, Math.round(2 * 10000 / todas) / 100, "009z23: o impacto geral é contra todas as cidades, mesmo com uma cidade escolhida");
  verdade(r.sla > 0 && r.sla <= 100, "SLA");
  const aj = await rpc(sup, "monitor_entregadores", { p_cidade: "ITABAIANA - SE", p_min: 0, p_modo: "ajuda" });
  verdade(!aj.lista.some((x) => x.chave === "mes0001"), "quem atrasa acima da média não ajuda");
  verdade(aj.lista.some((x) => x.chave === "ze00018"), "Zé, sem atrasos, ajuda");
  igual((await rpc(sup, "monitor_entregadores", { p_cidade: "ITABAIANA - SE", p_min: 0, p_busca: "mes0" })).lista.map((x) => x.chave), ["mes0001"], "busca pelo ID");
  igual((await rpc(sup, "monitor_entregadores", { p_cidade: "ITABAIANA - SE", p_min: 30 })).lista.length, 0, "mínimo de entregas");
  const d = await rpc(sup, "monitor_entregador", { p_chave: "mes0001" });
  igual([d.chegada, d.tela, d.finalizou, d.cidade], [1, 1, 1, "ITABAIANA - SE"], "de onde vêm");
  igual(d.horas.length > 0, true, "quando mais atrasa");
  await erro(rpc(fora, "monitor_entregadores", {}), "");
});

await t("009z18: Cidade traz bairros (associar, entrega, cancelados, lojas), lojas com atraso e o mapa com cancelados", async () => {
  const c = await rpc(sup, "monitor_cidade", { p_cidade: "ITABAIANA - SE", p_min: 0 });
  const centro = c.bairros.find((b) => b.bairro === "CENTRO");
  verdade(centro, "bairro Centro");
  igual([centro.assoc, centro.cancelados, centro.sem_entregador, centro.lojas], [4, 5, 2, ["Loja Canc"]], "Centro");
  verdade(c.cidades.includes("ITABAIANA - SE") && c.sla > 0, "cidades e SLA");
  verdade(c.mapa.some((x) => x.cancelados > 0), "mapa com cancelados");
  igual(c.cancelados, 5, "cancelados no período");
  const mes = await rpc(sup, "monitor_cidade", { p_cidade: "ITABAIANA - SE", p_comparar: "mes" });
  verdade(mes.comp_de < mes.de, "comparar com o mês passado");
});

await t("009z18: Calendário soma clima, tempo e cancelamentos (semana e mês passados) e guarda o planejamento", async () => {
  const hoje = (await um("select public.hoje_brasilia() d")).d;
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const amanha = iso(new Date(hoje.getTime() + 86400000));
  await rpc(sup, "salvar_clima", { p_cidade: "ITABAIANA - SE", p_itens: [{ dia: amanha, chance: 85, chuva_mm: 9, descricao: "chuva forte", das: "18h", ate: "22h" }] });
  await rpc(mon, "salvar_planejamento", { p_cidade: "ITABAIANA - SE", p_dia: amanha, p_convocar: 6, p_reforco_de: "18:00", p_reforco_ate: "22:00", p_acoes: ["mensagem", "xx"], p_observacao: "teste" });
  await erro(rpc(sup, "salvar_planejamento", { p_cidade: "ITABAIANA - SE", p_dia: amanha, p_convocar: 1, p_reforco_de: null, p_reforco_ate: null, p_acoes: [], p_observacao: null }), "");
  const c = await rpc(sup, "monitor_calendario", { p_cidade: "ITABAIANA - SE", p_mes: amanha });
  const d = c.dias.find((x) => x.dia === amanha);
  igual([d.p_clima, d.planejado, d.plano.acoes, d.plano.convocar, d.futuro], [2, true, ["mensagem"], 6, true], "amanhã: chuva forte e planejado");
  verdade(d.nivel >= 1 && d.nivel <= 4 && d.pontos === d.p_clima + d.p_tempo + d.p_assoc + d.p_canc + d.p_meta_tempo + d.p_meta_canc + d.p_feriado, "nível pelos pontos");
  const ontem2 = c.dias.find((x) => x.pedidos > 0);
  if (ontem2) verdade(!ontem2.futuro, "dia com dados já aconteceu");
  await rpc(mod, "salvar_chave_clima", { p_chave: "abc123abc123abc123" });
  igual(await rpc(sup, "chave_clima"), "abc123abc123abc123", "a chave do clima para quem é da equipe");
  await erro(rpc(sup, "salvar_chave_clima", { p_chave: "zzzzzzzzzzzzzzzzzzzz" }), "");
});

await t("009z24: Calendário ganha +1 ponto quando o dia fica abaixo da meta de tempo e +1 acima da de cancelamentos, por cidade e em Todas as cidades", async () => {
  const r = await um("select to_char(dia, 'YYYY-MM-DD') d, to_char(dia - 7, 'YYYY-MM-DD') s from pedidos_resumo where cidade = 'ITABAIANA - SE' group by dia having sum(atraso) > 0 order by sum(pedidos) desc limit 1");
  const dia = r.d, mes = dia.slice(0, 8) + "01";
  await db.query("delete from metas_mes where mes is not null"); // o e2e pode ter deixado metas no mesmo banco
  await erro(rpc(sup, "salvar_meta_mes", { p_mes: mes, p_tempo_pct: 90, p_canc_pct: 1 }), "");
  await erro(rpc(mod, "salvar_meta_mes", { p_mes: mes, p_tempo_pct: 120, p_canc_pct: 1 }), "");
  const sem = (await rpc(sup, "monitor_calendario", { p_cidade: "ITABAIANA - SE", p_mes: mes })).dias.find((x) => x.dia === dia);
  igual([sem.p_meta_tempo, sem.p_meta_canc, sem.meta_tempo], [0, 0, null], "sem meta, nada muda");
  await rpc(mod, "salvar_meta_mes", { p_mes: dia, p_tempo_pct: Number(sem.sla) + 1, p_canc_pct: 0 });
  igual((await rpc(sup, "metas_monitor", { p_ano: Number(dia.slice(0, 4)) })).find((m) => m.mes === mes).tempo_pct, Number(sem.sla) + 1, "metas do ano (mês guardado no dia 1)");
  const c = await rpc(sup, "monitor_calendario", { p_cidade: "ITABAIANA - SE", p_mes: mes });
  const x = c.dias.find((y) => y.dia === dia);
  igual([x.p_meta_tempo, x.p_meta_canc], [1, Number(x.canc_pct) > 0 ? 1 : 0], "abaixo da meta de tempo: +1; cancelamento acima: +1");
  igual(x.pontos, x.p_clima + x.p_tempo + x.p_assoc + x.p_canc + x.p_meta_tempo + x.p_meta_canc + x.p_feriado, "pontos somam as metas");
  igual(x.nivel, x.pontos >= 5 ? 4 : Math.max(0, x.pontos - 1), "níveis como antes");
  await rpc(mod, "salvar_meta_mes", { p_mes: mes, p_tempo_pct: Math.max(0, Number(sem.sla) - 1), p_canc_pct: 100 });
  const y = (await rpc(sup, "monitor_calendario", { p_cidade: "ITABAIANA - SE", p_mes: mes })).dias.find((z) => z.dia === dia);
  igual([y.p_meta_tempo, y.p_meta_canc], [0, 0], "acima da meta de tempo e abaixo da de cancelamento: sem ponto");
  const t = await rpc(sup, "monitor_calendario", { p_cidade: "*", p_mes: mes });
  const tot = await um("select sum(pedidos)::int p from pedidos_resumo r where dia = $1 and exists (select 1 from cidades c where c.nome = r.cidade)", [dia]);
  verdade(t.todas && t.dias.find((z) => z.dia === dia).pedidos === tot.p, "Todas as cidades soma as cidades da Regras de equipe");
  // dia que ainda vai acontecer: conta pelo mesmo dia da semana passada
  const hoje = (await um("select to_char(public.hoje_brasilia() + 7, 'YYYY-MM-DD') d, to_char(public.hoje_brasilia(), 'YYYY-MM-DD') h")).d;
  const fut = (await rpc(sup, "monitor_calendario", { p_cidade: "*", p_mes: hoje.slice(0, 8) + "01" })).dias.find((z) => z.dia === hoje);
  if (fut) verdade(fut.futuro && fut.p_meta_tempo === (fut.s_sla != null && fut.meta_tempo != null && Number(fut.s_sla) < Number(fut.meta_tempo) ? 1 : 0), "futuro pela semana passada");
  await db.query("delete from metas_mes where mes is not null");
});

await t("009z30: cada cidade usa a meta dela no mês; sem meta própria, a geral; Todas as cidades, a geral", async () => {
  await db.query("delete from metas_mes where mes is not null"); await db.query("delete from metas_cidade where mes is not null");
  const r = await um("select to_char(dia, 'YYYY-MM-DD') d from pedidos_resumo where cidade = 'ITABAIANA - SE' group by dia having sum(atraso) > 0 order by sum(pedidos) desc limit 1");
  const dia = r.d, mes = dia.slice(0, 8) + "01";
  await rpc(mod, "salvar_meta_mes", { p_mes: mes, p_tempo_pct: 0, p_canc_pct: 100 });
  const geral = (await rpc(sup, "monitor_calendario", { p_cidade: "ITABAIANA - SE", p_mes: mes })).dias.find((x) => x.dia === dia);
  igual([Number(geral.meta_tempo), geral.meta_cidade, geral.p_meta_tempo], [0, false, 0], "sem meta própria: vale a geral");
  await erro(rpc(sup, "salvar_meta_mes", { p_mes: mes, p_tempo_pct: 100, p_canc_pct: 0, p_cidade: "ITABAIANA - SE" }), "");
  await rpc(mod, "salvar_meta_mes", { p_mes: mes, p_tempo_pct: 100, p_canc_pct: null, p_cidade: "ITABAIANA - SE" });
  const c = (await rpc(sup, "monitor_calendario", { p_cidade: "ITABAIANA - SE", p_mes: mes })).dias.find((x) => x.dia === dia);
  igual([Number(c.meta_tempo), Number(c.meta_canc), c.meta_cidade, c.p_meta_tempo], [100, 100, true, 1], "meta da cidade no tempo; cancelamento sem meta própria cai na geral");
  const outra = (await rpc(sup, "monitor_calendario", { p_cidade: "LAGARTO - SE", p_mes: mes })).dias.find((x) => x.dia === dia);
  if (outra) igual([Number(outra.meta_tempo), outra.meta_cidade], [0, false], "a meta de uma cidade não vale para outra");
  const todas = (await rpc(sup, "monitor_calendario", { p_cidade: "*", p_mes: mes })).dias.find((x) => x.dia === dia);
  igual([Number(todas.meta_tempo), todas.meta_cidade], [0, false], "Todas as cidades usa a geral");
  const ano = await rpc(sup, "metas_monitor", { p_ano: Number(dia.slice(0, 4)), p_cidade: "ITABAIANA - SE" });
  igual(ano.find((x) => x.mes === mes).da_cidade, true, "metas do ano da cidade");
  await rpc(mod, "salvar_meta_mes", { p_mes: mes, p_tempo_pct: null, p_canc_pct: null, p_cidade: "ITABAIANA - SE" });
  igual((await rpc(sup, "monitor_calendario", { p_cidade: "ITABAIANA - SE", p_mes: mes })).dias.find((x) => x.dia === dia).meta_cidade, false, "sem as duas metas, a cidade volta para a geral");
  await erro(rpc(mod, "salvar_meta_mes", { p_mes: mes, p_tempo_pct: 90, p_canc_pct: 1, p_cidade: "CIDADE DE FORA - XX" }), "Cidade não encontrada");
  await db.query("delete from metas_mes where mes is not null"); await db.query("delete from metas_cidade where mes is not null");
});

await t("009z40: tarefas_hoje('*') soma todas as cidades; o caso marcado em Todas some do dia", async () => {
  const tudo = await rpc(mod, "tarefas_hoje", { p_cidade: "*" });
  const ita = await rpc(mod, "tarefas_hoje", { p_cidade: "ITABAIANA - SE" });
  igual([tudo.cidade, tudo.tudo, ita.tudo], ["*", true, false], "'*' = todas");
  verdade(tudo.indicadores && Number(tudo.indicadores.entregas) >= Number(ita.indicadores?.entregas || 0), "as entregas de todas somam pelo menos as de uma");
  await db.query("delete from feitos_hoje where dia is not null");
  const r = await rpc(mod, "marcar_feito_hoje", { p_cidade: "*", p_grupo: "sla", p_chave: "x009z40", p_titulo: "Teste 009z40", p_resultado: "resolvido" });
  igual((await um("select cidade from atividades where id = $1", [r.atividade_id])).cidade, null, "a tarefa concluída de Todas fica sem cidade");
  verdade((await rpc(mod, "tarefas_hoje", { p_cidade: "ITABAIANA - SE" })).feitos.some((f) => f.chave === "x009z40"), "o caso marcado em Todas some também na cidade");
  await db.query("delete from feitos_hoje where dia is not null");
});

await t("009z42: numeros_entregadores_hoje traz a espera na loja e os atrasos por rota, só para o monitoramento", async () => {
  const x = await rpc(mod, "numeros_entregadores_hoje", { p_cidade: "LAGARTO - SE" });
  const ref = (await um("select max(dia) d from pedidos_dia where cidade = 'LAGARTO - SE' and pedidos > 0")).d;
  const e = await um(`select round(sum(soma_espera) / nullif(sum(n_espera), 0), 1)::float es, sum(at_rota)::int r, sum(atraso)::int a from pedidos_resumo
    where cidade = 'LAGARTO - SE' and dia > $1::date - 7 and dia <= $1::date and atraso_min = (select analise_atraso_min from parametros_pedidos where unico)`, [ref]);
  igual([Number(x.espera ?? NaN), x.rota, x.atraso], [e.es ?? NaN, e.r, e.a], "mesma conta do resumo");
  const tudo = await rpc(mod, "numeros_entregadores_hoje", { p_cidade: "*" });
  verdade(Number(tudo.pedidos) >= Number(x.pedidos), "todas as cidades somam pelo menos Lagarto");
  let recusou = false; try { await rpc(sup, "numeros_entregadores_hoje", { p_cidade: "LAGARTO - SE" }); } catch { recusou = true; }
  verdade(recusou, "o suporte não usa a tela de Tarefas para hoje");
});

await t("009z39: meta de entregas: a da cidade só na cidade; Todas as cidades usa a geral; salvar mantém as outras metas", async () => {
  await db.query("delete from metas_mes where mes is not null"); await db.query("delete from metas_cidade where mes is not null");
  const r = await um("select to_char(dia, 'YYYY-MM-DD') d from pedidos_resumo where cidade = 'ITABAIANA - SE' group by dia order by sum(pedidos) desc limit 1");
  const dia = r.d, mes = dia.slice(0, 8) + "01";
  await rpc(mod, "salvar_meta_mes", { p_mes: mes, p_tempo_pct: 80, p_canc_pct: 1, p_entregas: 200000 });
  const cal = async (c) => (await rpc(sup, "monitor_calendario", { p_cidade: c, p_mes: mes })).dias.find((x) => x.dia === dia);
  igual([(await cal("ITABAIANA - SE")).meta_entregas ?? null, (await cal("*")).meta_entregas], [null, 200000], "a cidade sem meta própria de entregas não usa a geral; Todas as cidades usa");
  await rpc(mod, "salvar_meta_mes", { p_mes: mes, p_tempo_pct: null, p_canc_pct: null, p_cidade: "ITABAIANA - SE", p_entregas: 38000 });
  const c = await cal("ITABAIANA - SE");
  igual([c.meta_entregas, Number(c.meta_tempo), c.meta_cidade], [38000, 80, true], "meta de entregas da cidade; tempo sem meta própria cai na geral");
  igual((await rpc(sup, "metas_monitor", { p_ano: Number(dia.slice(0, 4)), p_cidade: "ITABAIANA - SE" })).find((x) => x.mes === mes).entregas, 38000, "metas do ano trazem as entregas");
  await erro(rpc(mod, "salvar_meta_mes", { p_mes: mes, p_tempo_pct: null, p_canc_pct: null, p_entregas: -1 }), "não pode ser negativa");
  await db.query("delete from metas_mes where mes is not null"); await db.query("delete from metas_cidade where mes is not null");
});

await t("009z24: feriados nacionais (com Páscoa), estaduais e municipais somam 1 ponto e avisam a comparação", async () => {
  const f = async (c, d) => (await um("select public.feriado_do_dia($1, $2::date) n", [c, d])).n;
  igual([await f("*", "2026-02-17"), await f("*", "2026-04-03"), await f("*", "2026-06-04"), await f("*", "2026-11-20"), await f("*", "2026-11-19")],
    ["Carnaval", "Sexta-feira Santa", "Corpus Christi", "Dia da Consciência Negra", null], "nacionais, inclusive os da Páscoa");
  igual([await f("ITABAIANA - SE", "2026-07-08"), await f("*", "2026-07-08")], ["Emancipação Política de Sergipe", null], "estadual só na cidade do estado");
  await erro(rpc(sup, "salvar_feriado", { p_cidade: "ITABAIANA - SE", p_dia: "2026-08-28", p_nome: "Aniversário" }), "");
  await erro(rpc(mon, "salvar_feriado", { p_cidade: "CIDADE DE FORA - XX", p_dia: "2026-08-28", p_nome: "Aniversário" }), "");
  const id = await rpc(mon, "salvar_feriado", { p_cidade: "ITABAIANA - SE", p_dia: "2026-08-28", p_nome: "Aniversário da cidade", p_todo_ano: true });
  igual(await f("ITABAIANA - SE", "2027-08-28"), "Aniversário da cidade", "municipal de todo ano vale no ano seguinte");
  igual(await f("LAGARTO - SE", "2026-08-28"), null, "municipal só na própria cidade");
  verdade((await rpc(sup, "feriados_da_cidade", { p_cidade: "ITABAIANA - SE" })).some((x) => x.estadual), "a lista traz os estaduais");
  const est = (await rpc(sup, "feriados_da_cidade", { p_cidade: "ITABAIANA - SE" })).find((x) => x.estadual);
  await erro(rpc(mod, "excluir_feriado", { p_id: est.id }), "estaduais");
  // ponto no dia e aviso na comparação: feriado municipal num dia de dados e no dia + 7
  const r = await um("select to_char(dia, 'YYYY-MM-DD') d from pedidos_resumo where cidade = 'ITABAIANA - SE' group by dia order by sum(pedidos) desc limit 1");
  const sem = (await rpc(sup, "monitor_calendario", { p_cidade: "ITABAIANA - SE", p_mes: r.d.slice(0, 8) + "01" })).dias.find((x) => x.dia === r.d);
  await rpc(mon, "salvar_feriado", { p_cidade: "ITABAIANA - SE", p_dia: r.d, p_nome: "Feriado de teste", p_todo_ano: false });
  const com = (await rpc(sup, "monitor_calendario", { p_cidade: "ITABAIANA - SE", p_mes: r.d.slice(0, 8) + "01" })).dias;
  const x = com.find((y) => y.dia === r.d);
  igual([x.p_feriado, x.pontos - sem.pontos, x.feriado.includes("Feriado de teste")], [1, 1, true], "feriado soma 1 ponto");
  const semana = com.find((y) => y.s_dia === r.d);
  if (semana) igual(semana.s_feriado.includes("Feriado de teste"), true, "a semana seguinte sabe que a comparação foi com um feriado");
  await rpc(mon, "excluir_feriado", { p_id: id });
  igual(await f("ITABAIANA - SE", "2027-08-28"), null, "tirado");
  await db.query("delete from feriados where cidade is not null");
});

await t("009z25: dia futuro além de uma semana compara com o último mesmo dia da semana que tem dados", async () => {
  const c = await rpc(sup, "monitor_calendario", { p_cidade: "ITABAIANA - SE" });
  const ult = c.ultimo_dado;
  verdade(ult, "tem último dia com dados");
  const longe = c.dias.filter((x) => x.futuro && x.s_dia);
  verdade(longe.every((x) => x.s_dia <= ult && (new Date(x.dia) - new Date(x.s_dia)) % (7 * 86400000) === 0),
    "a referência é sempre um dia com dados e no mesmo dia da semana");
  const comDados = new Set(c.dias.filter((x) => !x.futuro && x.pedidos).map((x) => new Date(x.dia + "T12:00:00").getDay()));
  (await um("select array_agg(distinct extract(dow from dia)::int) d from pedidos_resumo where cidade = 'ITABAIANA - SE'")).d.forEach((d) => comDados.add(d));
  const sem = c.dias.filter((x) => x.futuro && !x.s_dia && comDados.has(new Date(x.dia + "T12:00:00").getDay()));
  igual(sem.length, 0, "nenhum dia futuro fica sem referência quando o dia da semana tem dados");
  const prox = new Date(c.mes + "T12:00:00"); prox.setMonth(prox.getMonth() + 1);
  const c2 = await rpc(sup, "monitor_calendario", { p_cidade: "ITABAIANA - SE", p_mes: prox.toISOString().slice(0, 8) + "01" });
  const longe2 = c2.dias.filter((x) => comDados.has(new Date(x.dia + "T12:00:00").getDay()));
  verdade(longe2.length && longe2.every((x) => x.s_dia && x.s_dia <= ult && (new Date(x.dia) - new Date(x.s_dia)) % (7 * 86400000) === 0)
    && longe2.some((x) => new Date(x.dia) - new Date(x.s_dia) > 7 * 86400000),
    "no mês seguinte, cada dia pega a referência mais recente com dados, no mesmo dia da semana");
});

await t("009z28: lista de cidades e cidade padrão vêm de pedidos_dia (sem ler o resumo inteiro), com o mesmo resultado", async () => {
  const esperadas = (await db.query("select distinct cidade from public.pedidos_dia where pedidos > 0 and cidade in (select nome from public.cidades) order by 1")).rows.map((r) => r.cidade);
  verdade(esperadas.length > 0, "há cidades com entregas");
  await db.query("insert into public.pedidos_dia (dia, cidade, pedidos, cancelados) values (current_date - 1, 'ITABAIANA - SE', 0, 0) on conflict do nothing");
  const c = await rpc(sup, "monitor_cidade", {});
  igual(JSON.stringify(c.cidades), JSON.stringify(esperadas), "mesma lista de cidades na Cidade");
  const k = await rpc(sup, "monitor_calendario", {});
  igual(JSON.stringify(k.cidades), JSON.stringify(esperadas), "mesma lista no Calendário");
  const src = (await db.query("select string_agg(prosrc, ' ') s from pg_proc where proname in ('monitor_cidade','monitor_calendario','monitor_entregadores')")).rows[0].s;
  verdade(!src.includes("from public.pedidos_resumo where (cidade in (select cm_.nome"), "nenhuma lê o resumo inteiro para a lista");
  const ix = (await db.query("select count(*)::int n from pg_indexes where indexname in ('pedidos_resumo_cidade_dia_idx','pedidos_resumo_bairro_cidade_dia_idx','pedidos_resumo_cancel_cidade_dia_idx')")).rows[0].n;
  igual(ix, 3, "índices por cidade e dia");
});

await t("009z31: os dias que formam um quadrado do mapa somam o quadrado", async () => {
  const c = await rpc(sup, "monitor_cidade", { p_cidade: "ITABAIANA - SE", p_min: 0 });
  const cel = c.mapa.filter((x) => x.pedidos > 0).sort((a, b) => b.atraso - a.atraso)[0];
  const dias = await rpc(sup, "monitor_cidade_dias", { p_cidade: "ITABAIANA - SE", p_de: c.de, p_ate: c.ate, p_dow: cel.dow, p_hora: cel.hora });
  igual(dias.reduce((a, x) => a + Number(x.pedidos), 0), Number(cel.pedidos), "entregas dos dias = entregas do quadrado");
  igual(dias.reduce((a, x) => a + Number(x.atraso), 0), Number(cel.atraso), "atrasos dos dias = atrasos do quadrado");
  igual(dias.reduce((a, x) => a + Number(x.cancelados), 0), Number(cel.cancelados), "cancelados dos dias = cancelados do quadrado");
  verdade(dias.every((x) => new Date(x.dia + "T12:00:00Z").getUTCDay() === cel.dow), "só o dia da semana do quadrado");
  // 009z33: o SLA do dia inteiro
  const x0 = dias.find((x) => Number(x.pedidos) > 0);
  const dia0 = await um("select sum(pedidos)::int p, sum(atraso)::int a from pedidos_resumo where cidade = 'ITABAIANA - SE' and dia = $1 and atraso_min = (select analise_atraso_min from parametros_pedidos where unico)", [x0.dia]);
  igual([Number(x0.pedidos_dia), Number(x0.atraso_dia)], [dia0.p, dia0.a], "009z33: entregas e atrasos do dia inteiro");
  verdade(Number(x0.pedidos_dia) >= Number(x0.pedidos), "009z33: o dia inteiro inclui o horário");
  igual((await rpc(sup, "monitor_cidade_dias", { p_cidade: "CIDADE DE FORA - XX", p_de: c.de, p_ate: c.ate, p_dow: cel.dow, p_hora: cel.hora })).length, 0, "só cidades da Regras de equipe");
  await erro(rpc(fora, "monitor_cidade_dias", { p_cidade: "ITABAIANA - SE", p_de: c.de, p_ate: c.ate, p_dow: cel.dow, p_hora: cel.hora }), "");
});

await t("009z32: o mapa do mês anterior é o mapa da Cidade no período voltado um mês", async () => {
  const c = await rpc(sup, "monitor_cidade", { p_cidade: "ITABAIANA - SE", p_min: 0 });
  const um_mes = (d) => { const x = new Date(d + "T12:00:00Z"); x.setUTCMonth(x.getUTCMonth() + 1); return x.toISOString().slice(0, 10); };
  // pedindo o mês seguinte, o "mês anterior" é o período de hoje: tem de bater com o mapa da Cidade
  const m = await rpc(sup, "monitor_cidade_mapa_mes", { p_cidade: "ITABAIANA - SE", p_de: um_mes(c.de), p_ate: um_mes(c.ate) });
  const soma = (l, k) => l.reduce((a, x) => a + Number(x[k]), 0);
  if (m.de === c.de && m.ate === c.ate) {
    igual([soma(m.mapa, "pedidos"), soma(m.mapa, "atraso"), soma(m.mapa, "cancelados")], [soma(c.mapa, "pedidos"), soma(c.mapa, "atraso"), soma(c.mapa, "cancelados")], "mesmos números do mapa");
  } else verdade(true, "(fim de mês: o período voltado não coincide; só a forma é conferida)");
  verdade(Array.isArray(m.mapa), "devolve o mapa");
  igual((await rpc(sup, "monitor_cidade_mapa_mes", { p_cidade: "CIDADE DE FORA - XX", p_de: c.de, p_ate: c.ate })).mapa.length, 0, "só cidades da Regras de equipe");
  await erro(rpc(fora, "monitor_cidade_mapa_mes", { p_cidade: "ITABAIANA - SE", p_de: c.de, p_ate: c.ate }), "");
});

await t("009z27: motivos dos atrasos (com o impacto no SLA) e etapas dos cancelamentos da cidade, também por dia e hora", async () => {
  const c = await rpc(sup, "monitor_cidade", { p_cidade: "ITABAIANA - SE", p_min: 0 });
  const m = await rpc(sup, "monitor_cidade_causas", { p_cidade: "ITABAIANA - SE", p_de: c.de, p_ate: c.ate });
  const soma = m.causas.reduce((a, x) => a + Number(x.n), 0);
  igual(soma, Number(m.atraso), "cada atraso entra em um motivo só");
  verdade(m.causas.every((x, i, l) => i === 0 || Number(l[i - 1].n) >= Number(x.n)), "do maior para o menor");
  const x = m.causas[0];
  if (x) igual(Number(x.impacto), Math.round(Number(x.n) * 10000 / Number(m.pedidos)) / 100, "impacto = atrasos do motivo / entregas × 100");
  igual(m.etapas.reduce((a, y) => a + Number(y.n), 0), Number(m.cancelados), "cancelados por etapa somam o total");
  verdade(m.celulas.length > 0 && m.celulas.every((y) => y.causa || y.etapa), "cada dia e hora com o motivo mais comum");
  igual((await rpc(sup, "monitor_cidade_causas", { p_cidade: "CIDADE DE FORA - XX", p_de: c.de, p_ate: c.ate })).causas.length, 0, "só cidades da Regras de equipe");
  await erro(rpc(fora, "monitor_cidade_causas", { p_cidade: "ITABAIANA - SE", p_de: c.de, p_ate: c.ate }), "");
  // 009z29: impacto no SLA geral = atrasos do motivo / entregas de todas as cidades da Regras de equipe no período
  const g = (await um("select coalesce(sum(pedidos), 0)::int p from pedidos_resumo r where dia between $1 and $2 and atraso_min = (select analise_atraso_min from parametros_pedidos where unico) and cidade in (select nome from cidades)", [c.de, c.ate])).p;
  igual(Number(m.pedidos_geral), g, "009z29: entregas de todas as cidades no período");
  verdade(Number(m.pedidos_geral) >= Number(m.pedidos), "009z29: o geral inclui a cidade");
  if (x) igual(Number(x.impacto_geral), Math.round(Number(x.n) * 10000 / g) / 100, "009z29: impacto geral = atrasos do motivo / entregas de todas as cidades × 100");
});

await t("009z18: pedidos com sinal mais antigos que guardar_sinal_dias saem do banco (o resumo fica)", async () => {
  await db.query("update parametros_pedidos set guardar_sinal_dias = 35, guardar_resumo_dias = 70 where unico");
  const d = (await um("select to_char((now() at time zone 'America/Sao_Paulo')::date - 50, 'YYYY-MM-DD') d")).d;
  const hd = (min) => new Date(new Date(`${d}T11:00:00-03:00`).getTime() + min * 60000).toISOString();
  await rpc(mod, "importar_pedidos", { p_itens: [{ entrega_id: "velho18_0001", codigo: "VE1", cidade: "LAGARTO - SE", loja: "Loja V",
    chamado_em: hd(0), aceite_em: hd(1), chegou_em: hd(25), saiu_em: hd(27), entregue_em: hd(50), finalizado_em: hd(51),
    entregador_nome: "Vel Ho", entregador_id: "vel0001", entregador_situacao: "ok", entregador_opcoes: [] }] });
  await rpc(mod, "fechar_importacao_pedidos", { p_de: `${d}T00:00:00-03:00`, p_ate: `${d}T23:59:59-03:00` });
  await db.query("update pedidos_log set importado_em = now() - interval '1 day' where entrega_id = 'velho18_0001'");   // 009z19: só sai no envio seguinte
  await rpc(mod, "fechar_importacao_pedidos", { p_de: `${d}T00:00:00-03:00`, p_ate: `${d}T23:59:59-03:00` });
  igual(Number((await um("select count(*) c from pedidos_log where entrega_id = 'velho18_0001'")).c), 0, "apagado");
  igual(Number((await um("select sum(atraso) a from pedidos_resumo_entregador where chave = 'vel0001'")).a), 1, "resumo ficou");
});

await t("009z18: resumos mais antigos que guardar_resumo_dias (70) saem do banco; o que a comparação usa fica", async () => {
  await db.query("update parametros_pedidos set guardar_sinal_dias = 35, guardar_resumo_dias = 70 where unico");
  const velho = (await um("select public.hoje_brasilia() - 80 d")).d, novo = (await um("select public.hoje_brasilia() - 60 d")).d;
  for (const d of [velho, novo]) await db.query("insert into pedidos_resumo_entregador (dia, cidade, chave, pedidos) values ($1, 'LAGARTO - SE', 'guarda01', 5) on conflict do nothing", [d]);
  const d = (await um("select to_char((now() at time zone 'America/Sao_Paulo')::date - 4, 'YYYY-MM-DD') d")).d;
  await rpc(mod, "fechar_importacao_pedidos", { p_de: `${d}T00:00:00-03:00`, p_ate: `${d}T23:59:59-03:00` });
  igual(Number((await um("select count(*) c from pedidos_resumo_entregador where chave = 'guarda01'")).c), 1, "só o de 60 dias ficou");
});

await t("009z18: só as cidades da Regras de equipe aparecem no Monitoramento", async () => {
  const d = (await um("select to_char((now() at time zone 'America/Sao_Paulo')::date - 2, 'YYYY-MM-DD') d")).d;
  const hd = (min) => new Date(new Date(`${d}T15:00:00-03:00`).getTime() + min * 60000).toISOString();
  await rpc(mod, "importar_pedidos", { p_itens: [{ entrega_id: "foracid00001", codigo: "FC1", cidade: "CIDADE DE FORA - XX", loja: "Loja Fora",
    chamado_em: hd(0), aceite_em: hd(1), chegou_em: hd(25), saiu_em: hd(26), entregue_em: hd(50), finalizado_em: hd(51),
    entregador_nome: "Fora Daqui", entregador_id: "for0001", entregador_situacao: "ok", entregador_opcoes: [] }] });
  await rpc(mod, "fechar_importacao_pedidos", { p_de: `${d}T00:00:00-03:00`, p_ate: `${d}T23:59:59-03:00` });
  const e = await rpc(sup, "monitor_entregadores", { p_min: 0 });
  verdade(!e.cidades.includes("CIDADE DE FORA - XX") && !e.lista.some((x) => x.chave === "for0001"), "ranking sem a cidade de fora");
  verdade(!(await rpc(sup, "monitor_cidade", {})).cidades.includes("CIDADE DE FORA - XX"), "Cidade sem ela");
  igual((await rpc(sup, "monitor_cidade", { p_cidade: "CIDADE DE FORA - XX" })).vazio, true, "pedir a cidade de fora não traz nada");
  verdade(!(await rpc(sup, "listar_pedidos", {})).cidades.includes("CIDADE DE FORA - XX"), "lista de atrasados sem ela");
  await db.query("insert into cidades (nome) values ('CIDADE DE FORA - XX')");
  verdade((await rpc(sup, "monitor_entregadores", { p_min: 0 })).cidades.includes("CIDADE DE FORA - XX"), "cadastrada em Regras de equipe, aparece");
  await db.query("delete from cidades where nome = 'CIDADE DE FORA - XX'");
});

await t("009z19: envio de dias antigos (mais de 35 dias) fechado um dia por vez não apaga os dias ainda não calculados", async () => {
  await db.query("update parametros_pedidos set guardar_sinal_dias = 35, guardar_resumo_dias = 70 where unico");
  const d1 = (await um("select to_char(public.hoje_brasilia() - 45, 'YYYY-MM-DD') d")).d, d2 = (await um("select to_char(public.hoje_brasilia() - 44, 'YYYY-MM-DD') d")).d;
  const p = (id, d, atraso) => ({ entrega_id: id, codigo: id.slice(-4), cidade: "LAGARTO - SE", loja: "Loja Antiga",
    chamado_em: `${d}T12:00:00-03:00`, aceite_em: `${d}T12:01:00-03:00`, chegou_em: `${d}T12:${atraso ? 30 : 5}:00-03:00`, saiu_em: `${d}T12:${atraso ? 32 : 7}:00-03:00`,
    entregue_em: `${d}T12:${atraso ? 50 : 20}:00-03:00`, finalizado_em: `${d}T12:${atraso ? 51 : 21}:00-03:00`, entregador_nome: "Ana Antiga", entregador_id: "ant0001", entregador_situacao: "ok", entregador_opcoes: [] });
  await rpc(mod, "importar_pedidos", { p_itens: [p("antigo190001", d1, true), p("antigo190002", d1, false), p("antigo190003", d2, true), p("antigo190004", d2, false)] });
  await rpc(mod, "fechar_importacao_pedidos", { p_de: `${d1}T00:00:00-03:00`, p_ate: `${d1}T23:59:59-03:00` });
  igual(Number((await um("select count(*) c from pedidos_log where entrega_id in ('antigo190003', 'antigo190004')")).c), 2, "o 2º dia continua inteiro");
  await rpc(mod, "fechar_importacao_pedidos", { p_de: `${d2}T00:00:00-03:00`, p_ate: `${d2}T23:59:59-03:00` });
  igual(Number((await um("select sum(pedidos) n from pedidos_resumo where loja = 'Loja Antiga'")).n), 4, "os dois dias no resumo");
  await db.query("update pedidos_log set importado_em = now() - interval '1 day' where entrega_id like 'antigo19%'");
  await rpc(mod, "fechar_importacao_pedidos", { p_de: `${d2}T00:00:00-03:00`, p_ate: `${d2}T23:59:59-03:00` });
  igual(Number((await um("select count(*) c from pedidos_log where entrega_id like 'antigo19%'")).c), 0, "no envio seguinte, os antigos saem");
  igual(Number((await um("select sum(pedidos) n from pedidos_resumo where loja = 'Loja Antiga'")).n), 4, "e o resumo fica");
});

await t("009z21: o cálculo em 3 partes (sinais, resumo, limpar) dá o mesmo que de uma vez", async () => {
  const d = (await um("select to_char(public.hoje_brasilia() - 5, 'YYYY-MM-DD') d")).d;
  const p = (id, atraso) => ({ entrega_id: id, codigo: id.slice(-4), cidade: "LAGARTO - SE", loja: "Loja Partes",
    chamado_em: `${d}T13:00:00-03:00`, aceite_em: `${d}T13:01:00-03:00`, chegou_em: `${d}T13:${atraso ? 30 : 5}:00-03:00`, saiu_em: `${d}T13:${atraso ? 32 : 7}:00-03:00`,
    entregue_em: `${d}T13:${atraso ? 50 : 20}:00-03:00`, finalizado_em: `${d}T13:${atraso ? 51 : 21}:00-03:00`, entregador_nome: "Pa Rtes", entregador_id: "par0001", entregador_situacao: "ok", entregador_opcoes: [] });
  await rpc(mod, "importar_pedidos", { p_itens: [p("partes210001", true), p("partes210002", false)] });
  const per = { p_de: `${d}T00:00:00-03:00`, p_ate: `${d}T23:59:59-03:00` };
  igual((await rpc(mod, "fechar_importacao_pedidos", { ...per, p_etapa: "sinais" })).etapa, "sinais");
  igual((await um("select sinal_chegada from pedidos_log where entrega_id = 'partes210001'")).sinal_chegada, true, "sinais calculados");
  igual(Number((await um("select count(*) c from pedidos_resumo where loja = 'Loja Partes'")).c), 0, "resumo ainda não");
  await rpc(mod, "fechar_importacao_pedidos", { ...per, p_etapa: "resumo" });
  igual(Number((await um("select sum(pedidos) n from pedidos_resumo where loja = 'Loja Partes'")).n), 2, "resumo");
  const r = await rpc(mod, "fechar_importacao_pedidos", { ...per, p_etapa: "limpar" });
  verdade(r.pedidos >= 2, "limpar devolve os números de sempre");
  await erro(rpc(mod, "fechar_importacao_pedidos", { ...per, p_etapa: "outra" }), "Etapa inválida");
});

await t("009z34: Tarefas para hoje: só as cidades de que a pessoa é responsável", async () => {
  await db.query("update cidades set responsavel_email = null where nome = 'LAGARTO - SE'");
  const vazio = await rpc(mon, "tarefas_hoje");
  // 009z38: sem cidade própria, o monitorador vê todas e abre numa delas
  igual(vazio.cidades, [], "sem cidade");
  verdade(vazio.cidade && vazio.todas.includes("LAGARTO - SE"), "abre numa cidade e escolhe qualquer uma");
  await db.query("update cidades set responsavel_email = $1 where nome = 'LAGARTO - SE'", [mon.email]);
  const r = await rpc(mon, "tarefas_hoje");
  igual(r.cidade, "LAGARTO - SE", "cidade padrão");
  verdade(r.cidades.includes("LAGARTO - SE"), "lista de cidades");
  verdade(r.indicadores && r.indicadores.entregas > 0, "indicadores da cidade");
  verdade(Array.isArray(r.parados) && Array.isArray(r.restricoes) && Array.isArray(r.feitos), "listas");
  await db.query("insert into cidades (nome) values ('OUTRA HOJE - SE') on conflict do nothing");
  igual((await rpc(mon, "tarefas_hoje", { p_cidade: "OUTRA HOJE - SE" })).cidade, "OUTRA HOJE - SE", "009z38: o monitorador escolhe outra cidade");
  await erro(rpc(sup, "tarefas_hoje"), "");
});

await t("009z34: restrições dos últimos 30 dias por entregador (sem as leves)", async () => {
  const inf = await um("select id, nome from infracoes where not leve and horas_1a is not null order by ordem limit 1");
  for (const [dias, leve] of [[2, false], [5, false], [3, true]])
    await db.query(`insert into bloqueios (id_app, nome_entregador, cidade, infracao_id, infracao, ocorrencia, ocorrencia_total, horas, inicio, fim, registrado_por_nome, leve)
      values ('hoje0001', 'Hoje Entregador', 'LAGARTO - SE', $1, $2, 1, 1, 24, now() - $3 * interval '1 day', now() - $3 * interval '1 day' + interval '24 hours', 'Teste', $4)`, [inf.id, inf.nome, dias, leve]);
  const r = await rpc(mon, "tarefas_hoje");
  const x = r.restricoes.find((b) => b.id_app === "hoje0001");
  verdade(x, "entregador na lista");
  igual(Number(x.n), 2, "duas restrições, a leve fica de fora");
});

await t("009z34: Feito some da lista do dia e conta como tarefa concluída", async () => {
  await db.query("delete from feitos_hoje where cidade = 'LAGARTO - SE'");   // a tabela fica entre uma rodada e outra
  const f = await rpc(mon, "marcar_feito_hoje", { p_cidade: "LAGARTO - SE", p_grupo: "parados", p_chave: "Loja X", p_titulo: "Contato com parceiro parado: Loja X" });
  const a = await um("select status, modo, concluida_por_nome, cidade from atividades where id = $1", [f.atividade_id]);
  igual([a.status, a.modo, a.concluida_por_nome, a.cidade], ["concluida", "registro", mon.nome, "LAGARTO - SE"], "tarefa concluída");
  const r = await rpc(mon, "tarefas_hoje");
  verdade(r.feitos.some((x) => x.grupo === "parados" && x.chave === "Loja X"), "aparece em feitos");
  await erro(rpc(mod, "marcar_feito_hoje", { p_cidade: "LAGARTO - SE", p_grupo: "parados", p_chave: "Loja X", p_titulo: "x" }), "Já foi marcado hoje");
});

await t("009z34: tratativa de restrição que já terminou se resolve sozinha; encerramento continua", async () => {
  const inf = await um("select id, nome from infracoes where not leve and horas_1a is not null order by ordem limit 1");
  const b1 = await um(`insert into bloqueios (id_app, nome_entregador, cidade, infracao_id, infracao, ocorrencia, ocorrencia_total, horas, inicio, fim, registrado_por_nome)
    values ('fim00001', 'Fim Teste', 'LAGARTO - SE', $1, $2, 1, 1, 24, now() - interval '2 days', now() - interval '1 day', 'Teste') returning id`, [inf.id, inf.nome]);
  const b2 = await um(`insert into bloqueios (id_app, nome_entregador, cidade, infracao_id, infracao, ocorrencia, ocorrencia_total, horas, inicio, fim, registrado_por_nome)
    values ('fim00002', 'Enc Teste', 'LAGARTO - SE', $1, $2, 1, 1, null, now() - interval '2 days', null, 'Teste') returning id`, [inf.id, inf.nome]);
  const b3 = await um(`insert into bloqueios (id_app, nome_entregador, cidade, infracao_id, infracao, ocorrencia, ocorrencia_total, horas, inicio, fim, registrado_por_nome)
    values ('fim00003', 'Ativa Teste', 'LAGARTO - SE', $1, $2, 1, 1, 24, now() - interval '1 hour', now() + interval '23 hours', 'Teste') returning id`, [inf.id, inf.nome]);
  for (const [b, tipo] of [[b1, "tratativa"], [b2, "encerramento_parceria"], [b3, "tratativa"]])
    await db.query("insert into tarefas (tipo, bloqueio_id, cidade, responsavel_email) values ($1, $2, 'LAGARTO - SE', $3)", [tipo, b.id, mon.email]);
  const n = await rpc(mon, "fechar_tratativas_vencidas");
  verdade(n >= 1, "fechou alguma");
  const st = async (b) => (await um("select status, nota from tarefas where bloqueio_id = $1", [b.id]));
  const s1 = await st(b1);
  igual(s1.status, "concluida", "terminou: resolvida");
  verdade(/Resolvida sozinha/.test(s1.nota), "nota");
  igual((await st(b2)).status, "pendente", "encerramento continua");
  igual((await st(b3)).status, "pendente", "ainda com restrição");
});

await t("009z35: o moderador vê todas as cidades; sem cidade própria abre numa delas", async () => {
  await db.query("update cidades set responsavel_email = null where responsavel_email = $1", [mod.email]);
  const r = await rpc(mod, "tarefas_hoje");
  igual(r.cidades, [], "sem cidade própria");
  verdade(Array.isArray(r.todas) && r.todas.includes("LAGARTO - SE") && r.cidade, "todas as cidades e uma aberta");
  const o = await rpc(mod, "tarefas_hoje", { p_cidade: "OUTRA HOJE - SE" });
  igual(o.cidade, "OUTRA HOJE - SE", "escolhe qualquer cidade");
  verdade((await rpc(mon, "tarefas_hoje")).todas.includes("OUTRA HOJE - SE"), "009z38: o monitorador também recebe a lista de todas");
});

await t("009z38: Vi tira do dia sem contar; Resolvido conta como tarefa", async () => {
  await db.query("delete from feitos_hoje where cidade = 'LAGARTO - SE'");
  const antes = Number((await um("select count(*) n from atividades")).n);
  const v = await rpc(mon, "marcar_feito_hoje", { p_cidade: "LAGARTO - SE", p_grupo: "parados", p_chave: "Loja Vi", p_titulo: "Loja Vi", p_resultado: "vi" });
  igual([v.resultado, v.atividade_id], ["vi", null], "vi sem tarefa");
  igual(Number((await um("select count(*) n from atividades")).n), antes, "nenhuma tarefa nova");
  const r = await rpc(mon, "tarefas_hoje");
  igual(r.feitos.find((x) => x.chave === "Loja Vi")?.resultado, "vi", "aparece como visto");
  await erro(rpc(mod, "marcar_feito_hoje", { p_cidade: "LAGARTO - SE", p_grupo: "parados", p_chave: "Loja Vi", p_titulo: "x" }), "(visto)");
  await erro(rpc(mon, "marcar_feito_hoje", { p_cidade: "LAGARTO - SE", p_grupo: "parados", p_chave: "Loja Z", p_titulo: "x", p_resultado: "talvez" }), "Vi ou Resolvido");
  const f = await rpc(mon, "marcar_feito_hoje", { p_cidade: "LAGARTO - SE", p_grupo: "parados", p_chave: "Loja Res", p_titulo: "Loja Res", p_resultado: "resolvido" });
  verdade(f.atividade_id, "resolvido vira tarefa concluída");
});

await t("009z38: sub-responsável vê a cidade entre as dele, as tratativas continuam com o responsável", async () => {
  await db.query("insert into cidades_sub (cidade, email, nome) values ('OUTRA HOJE - SE', $1, $2) on conflict do nothing", [mon.email, mon.nome]);
  const r = await rpc(mon, "tarefas_hoje");
  verdade(r.cidades.includes("OUTRA HOJE - SE") && r.subs.includes("OUTRA HOJE - SE") && !r.subs.includes("LAGARTO - SE"), "cidade do sub nas pílulas, marcada como sub");
  igual((await um("select public.responsavel_cidade_email('OUTRA HOJE - SE') e")).e, null, "não vira responsável");
  await db.query("delete from cidades_sub where cidade = 'OUTRA HOJE - SE'");
});

await t("009z35: atividade da equipe não tem prazo", async () => {
  const a = await um(`insert into atividades (titulo, criada_por, criada_por_nome, tipo, campos, cidade, modo, meta, automatica, prazo)
    values ('Aprovar 5 entregadores · LAGARTO - SE', (select user_id from membros where email = $1), 'Teste', 'ativar_entregadores', '{}', 'LAGARTO - SE', 'solicitacao', 5, true, now() + interval '1 day') returning prazo`, [mod.email]);
  igual(a.prazo, null, "nasce sem prazo");
});

await t("009z36: tarefa nasce sem prazo, com a previsão do tipo; tipos que saíram não aparecem", async () => {
  const tp = await rpc(mon, "tipos_tarefa");
  igual(tp.tipos.map((x) => x.tipo).sort(), ["procurar_entregador", "contato_entregador", "fazer_contato", "criar_comunicado", "ativar_entregadores", "ativar_parceiro", "resolucao_parceiro", "livre"].sort());   // a ordem muda quando o teste roda a 009z36 de novo
  igual(tp.tipos.find((x) => x.tipo === "procurar_entregador").nome, "Buscar novos entregadores");
  const a = await rpc(mon, "criar_tarefa", { p_tipo: "contato_entregador", p_campos: { id_app: "rafa0001", cidade: "LAGARTO - SE", motivo: "Dificuldades para entregar" } });
  const d = await um("select prazo, round(extract(epoch from previsao - criada_em) / 3600) h from atividades where id = $1", [a.id]);
  igual([d.prazo, Number(d.h), a.titulo.endsWith("Dificuldades para entregar")], [null, 48, true]);
  const b = await rpc(mon, "criar_tarefa", { p_tipo: "procurar_entregador", p_campos: { cidade: "LAGARTO - SE", horarios: "Almoço, Noite" } });
  igual([b.titulo, b.campos.horarios, Number((await um("select round(extract(epoch from previsao - criada_em) / 3600) h from atividades where id = $1", [b.id])).h)],
    ["Buscar novos entregadores · LAGARTO - SE", "Almoço, Noite", 168]);
  const c = await rpc(mon, "criar_tarefa", { p_tipo: "fazer_contato", p_campos: { contato: "Padaria", cidade: "LAGARTO - SE", motivo: "Fazer treinamento" } });
  igual(c.titulo, "Contato com estabelecimento: Padaria · LAGARTO - SE");
  for (const x of [a, b, c]) await rpc(mod, "excluir_atividade", { p_id: x.id });
});

await t("009z36: para o responsável pela cidade (sem responsável, vai para toda a equipe)", async () => {
  const idMon = (await um("select user_id from membros where email = $1", [mon.email])).user_id;
  await db.query("update cidades set responsavel_email = $1 where nome = 'LAGARTO - SE'", [mon.email]);
  const a = await rpc(mod, "criar_tarefa", { p_tipo: "criar_comunicado", p_campos: { cidade: "LAGARTO - SE", motivo: "Chuva" }, p_responsavel: true });
  igual(a.sugeridas_para, [idMon], "foi para o responsável");
  await db.query("update cidades set responsavel_email = null where nome = 'LAGARTO - SE'");
  const b = await rpc(mod, "criar_tarefa", { p_tipo: "criar_comunicado", p_campos: { cidade: "LAGARTO - SE", motivo: "Chuva" }, p_responsavel: true });
  igual(b.sugeridas_para, [], "sem responsável: toda a equipe");
  for (const x of [a, b]) await rpc(mod, "excluir_atividade", { p_id: x.id });
});

await t("009z36: abertas dos tipos que saíram fecham sozinhas; o prazo das abertas vira previsão", async () => {
  const quem = (await um("select user_id from membros where email = $1", [mod.email])).user_id;
  const v = await um(`insert into atividades (titulo, criada_por, criada_por_nome, tipo, campos, cidade, modo) values ('Pedido com problema: X', $1, 'T', 'pedido_problema', '{}', 'LAGARTO - SE', 'solicitacao') returning id`, [quem]);
  const w = await um(`insert into atividades (titulo, criada_por, criada_por_nome, tipo, campos, cidade, modo) values ('Algo', $1, 'T', 'livre', '{}', 'LAGARTO - SE', 'solicitacao') returning id`, [quem]);
  await db.query("update atividades set prazo = now() + interval '3 hours' where id = $1", [w.id]);
  await db.query(readFileSync(new URL("../supabase/009z36-nova-tarefa.sql", import.meta.url), "utf8"));
  const x = await um("select status, nota from atividades where id = $1", [v.id]);
  igual([x.status, /saiu do Comunique/.test(x.nota)], ["concluida", true]);
  const y = await um("select prazo, previsao is not null tem from atividades where id = $1", [w.id]);
  igual([y.prazo, y.tem], [null, true]);
  await db.query("delete from atividades where id in ($1, $2)", [v.id, w.id]);
});

await t("009z36: só moderador conclui a atividade da equipe antes da meta", async () => {
  const quem = (await um("select user_id from membros where email = $1", [mod.email])).user_id;
  const a = await um(`insert into atividades (titulo, criada_por, criada_por_nome, tipo, campos, cidade, modo, meta, automatica)
    values ('Aprovar 5 entregadores · LAGARTO - SE', $1, 'T', 'ativar_entregadores', '{"cidade":"LAGARTO - SE","quantidade":5}', 'LAGARTO - SE', 'solicitacao', 5, true) returning id`, [quem]);
  const lista = async (p) => (await rpc(p, "listar_atividades")).find((x) => x.id === a.id);
  igual([(await lista(mon)).pode_concluir, (await lista(mod)).pode_concluir], [false, true]);
  let erro = ""; try { await rpc(mon, "concluir_atividade", { p_id: a.id, p_nota: "x" }); } catch (e) { erro = e.message; }
  verdade(/só um moderador/.test(erro), erro);
  await rpc(mod, "concluir_atividade", { p_id: a.id, p_nota: "A cidade pausou as ativações" });
  igual((await um("select status from atividades where id = $1", [a.id])).status, "concluida");
});

await t("Não guarda CPF escrito no motivo", async () => {
  await rpc(sup, "descartar_pedido", { p_entrega_id: "pedido000002", p_motivo: "outro", p_texto: "cliente CPF 123.456.789-09 ausente" });
  verdade(!(await um("select motivo from pedidos_log where entrega_id = 'pedido000002'")).motivo.includes("123.456"), "CPF ficou");
});

await t("0.5.0: resumo por hora e por entregador × hora somam o mesmo que os resumos do dia", async () => {
  const r = await db.query(`select h.cidade, h.dia, h.p, (select sum(pedidos) from pedidos_resumo x where x.cidade = h.cidade and x.dia = h.dia) d,
      (select sum(pedidos) from pedidos_resumo_entregador_hora x where x.cidade = h.cidade and x.dia = h.dia) e,
      (select sum(pedidos) from pedidos_resumo_entregador x where x.cidade = h.cidade and x.dia = h.dia) ed
    from (select cidade, dia, sum(pedidos) p from pedidos_resumo_hora group by 1, 2) h`);
  verdade(r.rows.length > 0, "resumo por hora preenchido");
  for (const x of r.rows) igual([+x.p, +x.e], [+x.d, +x.ed], `${x.cidade} ${x.dia}`);
  const bad = await um(`select count(*)::int n from pedidos_resumo_hora where saidas > pedidos or entregadores > pedidos or rota3 > pedidos`);
  igual(bad.n, 0, "saídas, entregadores e rotas de 3+ nunca passam dos pedidos");
});

await t("0.5.0: calendário com as regras novas (tempo +6 min, associar) e o nível antigo só na transição", async () => {
  const cal = async () => (await rpc(sup, "monitor_calendario", { p_cidade: "LAGARTO - SE" })).dias;
  let d = await cal();
  verdade(d.every((x) => x.pontos === x.p_clima + x.p_tempo + x.p_assoc + x.p_canc + x.p_meta_tempo + x.p_meta_canc + x.p_feriado), "pontos somam o associar");
  await db.query("update parametros_monitor set tempo_piora_min = 999, assoc_ponto_min = 999, assoc_ponto_acima = 999 where true");
  d = await cal();
  verdade(d.every((x) => x.p_tempo === 0 && x.p_assoc === 0), "sem piora de 999 min, nenhum ponto de tempo ou associar");
  await db.query("update parametros_monitor set assoc_ponto_min = 0 where true");
  d = await cal();
  verdade(d.some((x) => !x.futuro && x.assoc > 0 && x.p_assoc >= 1), "associar acima do limite dá ponto");
  await db.query("update parametros_monitor set regra_calendario_em = hoje_brasilia() - 60 where true");
  d = await cal();
  verdade(d.every((x) => x.nivel_antigo == null), "depois de 4 semanas, sem o nível antigo");
  await db.query("update parametros_monitor set tempo_piora_min = 6, assoc_ponto_min = 5, assoc_ponto_acima = 1.6, regra_calendario_em = hoje_brasilia() where true");
  d = await cal();
  verdade(d.every((x) => x.nivel_antigo == null || x.nivel_antigo !== x.nivel), "nível antigo só quando muda");
  verdade(d.every((x) => "q_semanas" in x && "canc" in x), "média das 4 semanas e cancelados no dia");
});

await t("0.5.0: detalhe do dia (horas, referência, fique de olho, turnos) para o monitoramento e o suporte", async () => {
  const dia = (await um("select to_char(dia, 'YYYY-MM-DD') d from pedidos_resumo_hora where cidade = 'LAGARTO - SE' group by dia order by sum(pedidos) desc limit 1")).d;
  igual((await rpc(sup, "detalhe_dia_calendario", { p_cidade: "*", p_dia: dia })).vazio, true, "Todas as cidades não tem detalhe");
  const x = await rpc(sup, "detalhe_dia_calendario", { p_cidade: "LAGARTO - SE", p_dia: dia });
  const tot = (await um("select sum(pedidos)::int n from pedidos_resumo where cidade = 'LAGARTO - SE' and dia = $1", [dia])).n;
  igual(x.horas.reduce((a, h) => a + h.pedidos, 0), tot, "as horas somam o dia");
  verdade(x.semanas >= 1 && x.semanas <= 4 && Array.isArray(x.horas_ref), "referência com até 4 semanas");
  igual(x.turnos.map((t) => t.turno), ["manha", "tarde", "noite"], "três turnos");
  igual(x.olho.length, 0, "com menos de 50 pedidos no dia, nada no fique de olho");
  await db.query("update parametros_monitor set olho_pedidos_dia = 1, olho_assoc_min = 0, olho_assoc_acima = -99, olho_rota_pedidos = 1, olho_rota_pct = 0 where true");
  const y = await rpc(mon, "detalhe_dia_calendario", { p_cidade: "LAGARTO - SE", p_dia: dia });
  verdade(y.olho.some((o) => o.tipo === "associar"), "associar entra no fique de olho");
  const rotas = y.olho.filter((o) => o.tipo === "rotas");
  verdade(rotas.length >= 1 && rotas.length <= x.horas.length, "rotas em faixas");
  for (let i = 1; i < rotas.length; i++) verdade(rotas[i].de > rotas[i - 1].ate, "faixas seguidas viram uma só");
  await db.query("update parametros_monitor set olho_pedidos_dia = 50, olho_assoc_min = 2, olho_assoc_acima = 0.5, olho_rota_pedidos = 30, olho_rota_pct = 25 where true");
});

await t("0.5.0: entregadores do dia (ativos da semana, bons, novos) sem telefone", async () => {
  const dia = (await um("select to_char(max(dia), 'YYYY-MM-DD') d from pedidos_resumo_entregador_hora where cidade = 'LAGARTO - SE'")).d;
  const e = await rpc(sup, "entregadores_do_dia", { p_cidade: "LAGARTO - SE", p_dia: dia });
  verdade(Array.isArray(e.ativos) && Array.isArray(e.bons) && e.novos && Array.isArray(e.novos.semanas), "listas montadas");
  verdade(!JSON.stringify(e).toLowerCase().includes("telefone"), "sem telefone");
  for (const a of e.ativos) igual(Object.values(a.horas).reduce((s, n) => s + n, 0), a.entregas, `horas de ${a.id} somam as entregas`);
  igual((await rpc(sup, "entregadores_do_dia", { p_cidade: "*", p_dia: dia })).vazio, true, "Todas as cidades não tem lista");
});

await t("0.6.2: Começaram a rodar mostra o nome das entregas do Tableau quando o cadastro e a ficha não têm", async () => {
  const dia = (await um("select to_char(max(dia), 'YYYY-MM-DD') d from pedidos_resumo_entregador where cidade = 'LAGARTO - SE'")).d;
  const quem = (await um("select gen_random_uuid() id")).id;
  const c = await um("insert into cadastros (id_app, cidade, status, enviado_por) values ('novotab062x', 'LAGARTO - SE', 'aprovado', $1) returning id", [quem]);
  await db.query("insert into eventos (cadastro_id, tipo, status_anterior, status_novo, por, em) values ($1, 'aprovado', 'aguardando_analise', 'aprovado', $2, now() - interval '2 days')", [c.id, quem]);
  await db.query("delete from entregadores where id_app = 'novotab062x'");
  await db.query(`insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos) values ($1, 'LAGARTO - SE', 'novotab062x', 'novotab062x', 'Nome Do Tableau', 1)`, [dia]);
  const e = await rpc(sup, "entregadores_do_dia", { p_cidade: "LAGARTO - SE", p_dia: dia });
  const x = e.comecaram.find((z) => z.id === "novotab062x");
  verdade(x, "o novo aparece em Começaram a rodar");
  igual(x.nome, "Nome Do Tableau");
  await db.query("delete from pedidos_resumo_entregador where chave = 'novotab062x'"); await db.query("delete from cadastros where id = $1", [c.id]);
});

await t("0.5.0b: combinados e citações gravados um a um (duas pessoas ao mesmo tempo); suporte lê sem valores; dia passado só leitura", async () => {
  const cid = "LAGARTO - SE";
  const dia = (await um("select to_char(hoje_brasilia() + 2, 'YYYY-MM-DD') d")).d;
  await erro(rpc(sup, "combinar_entregador", { p_cidade: cid, p_dia: dia, p_id_app: "ana0001", p_turno: "noite", p_de: 19, p_ate: 22 }), "");
  await erro(rpc(mon, "combinar_entregador", { p_cidade: "*", p_dia: dia, p_id_app: "ana0001", p_turno: "noite", p_de: 19, p_ate: 22 }), "Escolha uma cidade");
  // duas pessoas no mesmo dia: cada uma grava só o que mexeu
  await rpc(mon, "combinar_entregador", { p_cidade: cid, p_dia: dia, p_id_app: "ANA0001", p_turno: "noite", p_de: 19, p_ate: 22, p_valor: 30, p_forma: "turno" });
  await rpc(mod, "combinar_entregador", { p_cidade: cid, p_dia: dia, p_id_app: "bia0002", p_turno: "tarde", p_de: 14, p_ate: 18 });
  await rpc(mod, "citar_no_planejamento", { p_cidade: cid, p_dia: dia, p_quadro: "previsao", p_frase: "Previsão de 120 pedidos.", p_numeros: [["Pedidos", "120"]], p_citar: true });
  await rpc(mod, "salvar_planejamento_dia", { p_cidade: cid, p_dia: dia, p_atencao_de: 19, p_atencao_ate: 22, p_convocar: 4, p_convocacao: true,
    p_convocacao_hora: null, p_convocacao_qtd: null, p_aviso_atencao: false, p_missao_cidade: true, p_observacao: "Promoção à noite" });
  await rpc(mod, "marcar_faixas", { p_cidade: cid, p_itens: [19, 20, 21].map((hora) => ({ dia, hora, tipo: "convocacao" })), p_marcar: true, p_repetir: 0 });
  const p = await rpc(mon, "planejamento_do_dia", { p_cidade: cid, p_dia: dia });
  igual(p.plano.combinados.map((c) => [c.id_app, c.cobre, c.valor]), [["bia0002", "fora", null], ["ana0001", "atencao", 30]], "salvar não apagou os combinados");
  igual([p.plano.convocacao_hora, p.plano.convocacao_qtd, p.plano.missao_cidade, p.plano.citados.length, p.pode_planejar], [18, null, true, 1, true], "convocação 1 h antes, sem quantidade, missão de cidade e citação");
  verdade(p.combinados_info.ana0001 && "sla" in p.combinados_info.ana0001, "cartão do combinado com SLA e entregas");
  const s = await rpc(sup, "planejamento_do_dia", { p_cidade: cid, p_dia: dia });
  verdade(s.plano.combinados.every((c) => c.valor == null && c.forma == null) && s.plano.combinados.some((c) => c.com_valor) && s.combinados_info == null && !s.pode_planejar, "suporte sem valores");
  await rpc(mon, "citar_no_planejamento", { p_cidade: cid, p_dia: dia, p_quadro: "previsao", p_frase: null, p_numeros: null, p_citar: false });
  igual((await rpc(mon, "planejamento_do_dia", { p_cidade: cid, p_dia: dia })).plano.citados.length, 0, "citar desliga");
  const sem = await rpc(sup, "semana_cidade", { p_cidade: cid });
  igual(sem.dias.length, 7, "sete dias");
  const d2 = sem.dias.find((x) => x.dia === dia);
  verdade(d2.plano && d2.plano.combinados.every((c) => c.valor == null), "semana sem valores");
  verdade(!JSON.stringify(sem).includes("telefone"), "sem telefone");
  // dia que já passou: só leitura
  await db.query("update planejamento_combinados set dia = hoje_brasilia() - 1 where id_app = 'ana0001' and cidade = $1", [cid]);
  const id = (await um("select id from planejamento_combinados where id_app = 'ana0001' and cidade = $1", [cid])).id;
  await erro(rpc(mon, "tirar_combinado", { p_id: id }), "já passou");
  await erro(rpc(mon, "salvar_planejamento_dia", { p_cidade: cid, p_dia: (await um("select to_char(hoje_brasilia() - 1, 'YYYY-MM-DD') d")).d, p_atencao_de: null, p_atencao_ate: null,
    p_convocar: null, p_convocacao: false, p_convocacao_hora: null, p_convocacao_qtd: null, p_aviso_atencao: false, p_missao_cidade: false, p_observacao: null }), "hoje ou um dia");
  // lembrete do adicional combinado no dia seguinte, só para quem combinou
  const l = await rpc(mon, "lembretes_combinados");
  igual(l.map((x) => [x.id_app, x.valor, x.forma]), [["ana0001", 30, "turno"]], "lembrete do adicional");
  igual((await rpc(mod, "lembretes_combinados")).length, 0, "só de quem combinou");
  await erro(rpc(mod, "concluir_lembrete_combinado", { p_id: id, p_resultado: "feito" }), "não é seu");
  await rpc(mon, "concluir_lembrete_combinado", { p_id: id, p_resultado: "nao_precisou" });
  igual((await rpc(mon, "lembretes_combinados")).length, 0, "fechado");
  await db.query("delete from planejamento_combinados where true; delete from planejamento_citados where true; delete from planejamentos_dia where cidade = 'LAGARTO - SE'");
});

await t("0.5.0b: avisos do calendário (responsável e suporte) uma vez por dia e cidade, só até as 21h, sem planejamento", async () => {
  const h = +(await um("select extract(hour from now() at time zone 'America/Sao_Paulo')::int h")).h;
  await db.query("delete from avisos_calendario where true; delete from notificacoes where chave like 'calendario%'");
  await db.query("update cidades set responsavel_email = $1 where nome in ('LAGARTO - SE', 'ITABAIANA - SE')", [mon.email]);
  const ins = "insert into avisos_calendario (dia, cidade, tipo, de, ate, nivel, precisa_resp, precisa_sup, texto_resp, texto_sup) values (hoje_brasilia(), $1, 'decisao', $2, $3, 2, true, true, $4, $5)";
  for (const c of ["LAGARTO - SE", "ITABAIANA - SE", "BOQUIM - SE", "ESTANCIA - SE"]) await db.query("insert into avisos_calendario (dia, cidade, tipo) values (hoje_brasilia(), $1, 'decisao') on conflict do nothing", [c]);
  await db.query("delete from avisos_calendario where cidade in ('LAGARTO - SE', 'ITABAIANA - SE')");
  await db.query(ins, ["LAGARTO - SE", h + 1, h + 3, "Lagarto, hoje: horário com mais problema.", "Lagarto, hoje: fique de olho."]);
  await db.query(ins, ["ITABAIANA - SE", h + 1, h + 3, "Itabaiana, hoje: horário com mais problema.", "Itabaiana, hoje: fique de olho."]);
  // Itabaiana com planejamento só com observação: o responsável não recebe; o suporte recebe
  await db.query("delete from planejamentos_dia where cidade in ('LAGARTO - SE', 'ITABAIANA - SE'); delete from planejamento_combinados where true");
  await db.query("insert into planejamentos_dia (cidade, dia, observacao, por_nome, migrado) values ('ITABAIANA - SE', hoje_brasilia(), 'olhei', 'Mon', true)");
  const libera = () => db.query("update controle_rotinas set em = now() - interval '2 minutes' where nome = 'avisos_calendario'");
  await rpc(sup, "verificar_avisos_calendario"); await libera();
  await rpc(mod, "verificar_avisos_calendario");
  const resp = (await db.query("select n.texto from notificacoes n join membros m on m.user_id = n.para where n.chave like 'calendario:%' and m.email = $1", [mon.email])).rows;
  const supa = (await db.query("select n.texto from notificacoes n join membros m on m.user_id = n.para where n.chave like 'calendario_sup:%' and m.email = $1", [sup.email])).rows;
  if (h + 1 - 1 < 21) {
    igual(resp.map((r) => r.texto), ["Lagarto, hoje: horário com mais problema."], "um aviso ao responsável, sem a cidade planejada");
    igual(supa.map((r) => r.texto), ["Itabaiana, hoje: fique de olho. · Lagarto, hoje: fique de olho."], "suporte: um aviso juntando as cidades");
  } else {
    igual([resp.length, supa.length], [0, 0], "depois das 21h nada sai");
  }
  igual((await rpc(sup, "verificar_avisos_calendario")).pulou, true, "uma rodada por minuto");
  await db.query("delete from avisos_calendario where true; delete from planejamentos_dia where cidade = 'ITABAIANA - SE'");
});

await t("0.5.0b: decisão do dia roda nas cidades com dados e os avisos gerais do planejamento saem uma vez", async () => {
  // decide como superusuário com as claims do monitorador (a função é interna)
  await db.query("begin");
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: mon.sub, email: mon.email, role: "authenticated" })]);
  await db.query("select public.decidir_aviso_calendario('LAGARTO - SE', hoje_brasilia())");
  await db.query("commit");
  const d = await um("select * from avisos_calendario where cidade = 'LAGARTO - SE' and tipo = 'decisao'");
  verdade(d && (d.texto_resp == null || !/bloqueio/i.test(d.texto_resp)), "decisão gravada");
  const h = +(await um("select extract(hour from now() at time zone 'America/Sao_Paulo')::int h")).h;
  await db.query("delete from avisos_calendario where true");
  if (h < 22) {
    await db.query("delete from planejamentos_dia where cidade = 'LAGARTO - SE'");
    await db.query("delete from planejamento_faixas where cidade = 'LAGARTO - SE'");
    await db.query("delete from avisos_rapidos where cidade = 'LAGARTO - SE' and tipo = 'aviso'");
    await db.query("insert into planejamentos_dia (cidade, dia, por_nome, migrado) values ('LAGARTO - SE', hoje_brasilia(), 'Mon', true)");
    for (const tipo of ["convocacao", "atencao"]) for (const hora of [h + 1, h + 2]) if (hora <= 23)
      await db.query("insert into planejamento_faixas (cidade, dia, hora, tipo, por_nome) values ('LAGARTO - SE', hoje_brasilia(), $1, $2, 'Mon')", [hora, tipo]);
    for (let i = 0; i < 2; i++) { await db.query("update controle_rotinas set em = now() - interval '2 minutes' where nome = 'avisos_calendario'"); await rpc(sup, "verificar_avisos_calendario"); }
    const av = (await db.query("select texto from avisos_rapidos where cidade = 'LAGARTO - SE' and tipo = 'aviso' and criado_em > now() - interval '1 minute' order by id")).rows.map((r) => r.texto);
    if (h + 1 <= 23) {
      igual(av.length, 2, "convocação e atenção, uma vez cada (as horas seguidas viram um aviso só): " + av.join(" | "));
      verdade(av.some((x) => x.includes("mensagem de convocação no grupo")) && !av.some((x) => /convocar \d/.test(x)) && av.some((x) => x.startsWith("Atenção em Lagarto")), "textos sem quantidade: " + av.join(" | "));
    }
    await db.query("delete from planejamento_faixas where cidade = 'LAGARTO - SE'");
    await db.query("delete from planejamentos_dia where cidade = 'LAGARTO - SE'");
  }
});

await t("0.7.0: várias faixas no dia, repetir nas semanas, tirar uma semana, parar; citações e observação da semana; suporte lê", async () => {
  const cid = "LAGARTO - SE";
  await db.query("delete from planejamento_faixas where true; delete from planejamento_repeticoes where true; delete from planejamento_citados where true; delete from planejamento_semana where true"); await db.query("delete from planejamentos_dia where cidade = $1", [cid]);
  const dia = (await um("select to_char(hoje_brasilia() + 7, 'YYYY-MM-DD') d")).d;
  const mais = (k) => um(`select to_char(hoje_brasilia() + ${k}, 'YYYY-MM-DD') d`).then((r) => r.d);
  await erro(rpc(sup, "marcar_faixas", { p_cidade: cid, p_itens: [{ dia, hora: 12, tipo: "atencao" }], p_marcar: true, p_repetir: 0 }), "");
  await erro(rpc(mon, "marcar_faixas", { p_cidade: cid, p_itens: [{ dia, hora: 12, tipo: "outro" }], p_marcar: true, p_repetir: 0 }), "Tipo de aviso");
  await rpc(mon, "marcar_faixas", { p_cidade: cid, p_itens: [{ dia, hora: 12, tipo: "atencao" }, { dia, hora: 13, tipo: "atencao" }, { dia, hora: 19, tipo: "convocacao" }], p_marcar: true, p_repetir: 0 });
  await rpc(mon, "marcar_faixas", { p_cidade: cid, p_itens: [{ dia, hora: 20, tipo: "convocacao" }], p_marcar: true, p_repetir: 2 });
  let p = (await rpc(mon, "planejamento_do_dia", { p_cidade: cid, p_dia: dia })).plano;
  igual(p.faixas.map((f) => [f.hora, f.tipo, f.repetido]), [[12, "atencao", false], [13, "atencao", false], [19, "convocacao", false], [20, "convocacao", true]], "faixas do dia");
  igual([p.atencao_de, p.atencao_ate, p.convocacao_hora, p.aviso_atencao], [12, 14, 18, true], "campos antigos seguem as faixas");
  // repetiu nas 2 semanas seguintes
  for (const k of [14, 21]) igual((await rpc(mon, "planejamento_do_dia", { p_cidade: cid, p_dia: await mais(k) })).plano.faixas.map((f) => f.hora), [20], `repetido +${k}`);
  igual((await rpc(mon, "planejamento_do_dia", { p_cidade: cid, p_dia: await mais(28) })).plano, null, "não passa de 2 semanas");
  // tirar uma semana só
  await rpc(mon, "marcar_faixas", { p_cidade: cid, p_itens: [{ dia: await mais(14), hora: 20, tipo: "convocacao" }], p_marcar: false, p_repetir: 0 });
  igual((await rpc(mon, "planejamento_do_dia", { p_cidade: cid, p_dia: await mais(14) })).plano.faixas.length, 0, "pulou a semana");
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: mon.sub, email: mon.email, role: "authenticated" })]);
  await db.query("select public.estender_repeticoes()");
  igual((await rpc(mon, "planejamento_do_dia", { p_cidade: cid, p_dia: await mais(14) })).plano.faixas.length, 0, "estender não traz de volta a semana pulada");
  // até tirar: 12 semanas à frente; parar tira as de hoje em diante
  await rpc(mon, "marcar_faixas", { p_cidade: cid, p_itens: [{ dia, hora: 10, tipo: "atencao" }], p_marcar: true, p_repetir: -1 });
  verdade(+(await um("select count(*) n from planejamento_faixas where hora = 10")).n >= 11, "até tirar cria as próximas semanas");
  const sem = await rpc(mon, "planejamento_da_semana", { p_cidade: cid, p_dia: dia });
  const rep = sem.semana.repeticoes.find((r) => r.hora === 10);
  verdade(rep && rep.ate == null, "repetição listada na semana");
  await rpc(mon, "parar_repeticao", { p_id: rep.id });
  igual(+(await um("select count(*) n from planejamento_faixas where hora = 10")).n, 0, "parou");
  // citações da semana: no dia e na semana; observação; salvar a semana
  await rpc(mon, "citar_no_planejamento", { p_cidade: cid, p_dia: dia, p_quadro: "jatemos", p_frase: "Chuva prevista.", p_numeros: [], p_citar: true });
  await rpc(mon, "citar_no_planejamento", { p_cidade: cid, p_dia: await mais(8), p_quadro: "ativos", p_frase: "40 ativos.", p_numeros: [], p_citar: true, p_semana: true });
  const sv = await rpc(mon, "salvar_semana", { p_cidade: cid, p_dia: dia, p_observacao: "Semana de promoção" });
  igual(sv.semana.observacao, "Semana de promoção");
  const ini = (await um("select to_char(semana_de(($1::date)), 'YYYY-MM-DD') d", [dia])).d;
  igual(sv.semana.citados.length, (await mais(8)) <= (await um("select to_char(semana_de($1::date) + 6, 'YYYY-MM-DD') d", [dia])).d ? 2 : 1, "citação do dia e da semana na mesma semana");
  const pd = (await rpc(mon, "planejamento_do_dia", { p_cidade: cid, p_dia: dia })).plano;
  igual([pd.citados.length, pd.observacao_semana, pd.semana], [1, "Semana de promoção", ini], "o dia sabe da semana");
  await erro(rpc(mon, "citar_no_planejamento", { p_cidade: cid, p_dia: dia, p_quadro: "xis", p_frase: "a", p_numeros: [], p_citar: true }), "Quadro desconhecido");
  await erro(rpc(sup, "salvar_semana", { p_cidade: cid, p_dia: dia, p_observacao: "x" }), "");
  await erro(rpc(mon, "salvar_semana", { p_cidade: cid, p_dia: await mais(-10), p_observacao: "x" }), "esta semana");
  // resumo das semanas na grade
  const ws = await rpc(sup, "semanas_planejamento", { p_cidade: cid, p_de: await mais(0), p_ate: await mais(30) });
  verdade(ws.some((w) => w.semana === ini && w.avisos >= 3 && w.observacao), "resumo da semana");
  // detalhe da semana: 7 dias com os horários graves
  const ds = await rpc(sup, "detalhe_semana_calendario", { p_cidade: cid, p_dia: dia });
  igual(ds.dias.length, 7); verdade(ds.dias.every((d) => Array.isArray(d.graves)), "graves em cada dia");
  igual(ds.inicio, ini);
  await db.query("delete from planejamento_faixas where true; delete from planejamento_repeticoes where true; delete from planejamento_citados where true; delete from planejamento_semana where true"); await db.query("delete from planejamentos_dia where cidade = $1", [cid]);
});

await t("0.7.0: horários graves, Atenção hoje só com eles; piores horários no Movimento e em Tarefas para hoje", async () => {
  const h = (hora, pedidos, atraso_pct) => ({ hora, pedidos, atraso_pct });
  const g = (await um("select horas_graves($1::jsonb) g", [JSON.stringify([h(12, 20, 33), h(13, 20, 32), h(15, 20, 5), h(16, 3, 90), h(19, 20, 35), h(20, 20, 4)])])).g;
  igual(g, [12, 13, 19], "graves: atraso alto, com pedidos suficientes");
  igual((await um("select faixas_de_horas(array[12,13,19]) f")).f, [{ de: 12, ate: 14 }, { de: 19, ate: 20 }]);
  await db.query("delete from avisos_calendario where true");
  await db.query("insert into avisos_calendario (dia, cidade, tipo, nivel, graves) values (hoje_brasilia(), 'LAGARTO - SE', 'decisao', 0, '[12,13,19]'), (hoje_brasilia(), 'ITABAIANA - SE', 'decisao', 3, '[]')");
  const s = await rpc(sup, "semana_cidade", { p_cidade: "LAGARTO - SE" });
  igual(s.atencao_hoje.map((a) => [a.cidade, a.faixas, a.planejado]), [["LAGARTO - SE", [{ de: 12, ate: 14 }, { de: 19, ate: 20 }], false]], "só cidades com horário grave");
  verdade(Array.isArray(s.semanas) && s.semanas.length >= 1, "semanas do suporte");
  await db.query("delete from avisos_calendario where true");
  const dia = (await um("select to_char(max(dia) + 7, 'YYYY-MM-DD') d from pedidos_resumo_hora where cidade = 'LAGARTO - SE'")).d;
  const det = await rpc(mon, "detalhe_dia_calendario", { p_cidade: "LAGARTO - SE", p_dia: dia });
  verdade(Array.isArray(det.movimento.piores) && det.movimento.piores.length <= 3, "piores horários no Movimento");
  verdade(Array.isArray(det.graves), "graves no detalhe");
});

await t("0.7.1: apagar o planejamento do dia (avisos, repetidos pulados, combinados, citações); a repetição não traz o dia de volta", async () => {
  const cid = "LAGARTO - SE";
  await db.query("delete from planejamento_faixas where true; delete from planejamento_repeticoes where true; delete from planejamento_citados where true; delete from planejamento_combinados where true"); await db.query("delete from planejamentos_dia where cidade = $1", [cid]);
  const dia = (await um("select to_char(hoje_brasilia() + 7, 'YYYY-MM-DD') d")).d;
  await rpc(mon, "marcar_faixas", { p_cidade: cid, p_itens: [{ dia, hora: 12, tipo: "atencao" }], p_marcar: true, p_repetir: 0 });
  await rpc(mon, "marcar_faixas", { p_cidade: cid, p_itens: [{ dia, hora: 20, tipo: "convocacao" }], p_marcar: true, p_repetir: 2 });
  await rpc(mon, "citar_no_planejamento", { p_cidade: cid, p_dia: dia, p_quadro: "jatemos", p_frase: "Chuva prevista.", p_numeros: [], p_citar: true });
  await db.query("insert into planejamento_combinados (cidade, dia, id_app, turno, de, ate) values ($1, $2, 'apaga1', 'noite', 18, 22)", [cid, dia]);
  await erro(rpc(sup, "apagar_planejamento_dia", { p_cidade: cid, p_dia: dia }), "");
  await erro(rpc(mon, "apagar_planejamento_dia", { p_cidade: cid, p_dia: (await um("select to_char(hoje_brasilia() - 1, 'YYYY-MM-DD') d")).d }), "já passou");
  const r = await rpc(mon, "apagar_planejamento_dia", { p_cidade: cid, p_dia: dia });
  igual([r.avisos, r.combinados, r.citacoes], [2, 1, 1], "o que saiu");
  igual((await rpc(mon, "planejamento_do_dia", { p_cidade: cid, p_dia: dia })).plano, null, "o dia fica sem planejamento");
  igual(+(await um("select count(*) n from planejamento_faixas where cidade = $1 and dia = $2 and pulado", [cid, dia])).n, 1, "o repetido fica pulado só neste dia");
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: mon.sub, email: mon.email, role: "authenticated" })]);
  await db.query("select public.estender_repeticoes()");
  igual((await rpc(mon, "planejamento_do_dia", { p_cidade: cid, p_dia: dia })).plano, null, "estender não traz o dia apagado de volta");
  igual((await rpc(mon, "planejamento_do_dia", { p_cidade: cid, p_dia: (await um("select to_char(hoje_brasilia() + 14, 'YYYY-MM-DD') d")).d })).plano.faixas.map((f) => f.hora), [20], "a repetição continua nas outras semanas");
  await erro(rpc(mon, "apagar_planejamento_dia", { p_cidade: cid, p_dia: dia }), "não tem planejamento");
  await db.query("delete from planejamento_faixas where true; delete from planejamento_repeticoes where true; delete from planejamento_citados where true; delete from planejamento_combinados where true"); await db.query("delete from planejamentos_dia where cidade = $1", [cid]);
});

await t("0.7.2: aumentar a missão de aprovar entregadores (só a da equipe, aberta, meta maior; monitorador ou moderador)", async () => {
  const cid = "LAGARTO - SE";
  const nova = async (extra = "") => (await um(`insert into atividades (titulo, criada_por, criada_por_nome, sugeridas_para, tipo, campos, cidade, modo, meta, automatica, descricao)
    values ('Aprovar 5 entregadores · LAGARTO - SE', $1, 'Mon', '{}', 'ativar_entregadores', '{"cidade":"LAGARTO - SE","quantidade":5}', $2, 'solicitacao', 5, true,
            'Criada sozinha ao ativar o parceiro X.') ${extra} returning id`, [mon.sub, cid])).id;
  const id = await nova();
  await erro(rpc(sup, "aumentar_missao", { p_id: id, p_meta: 8 }), "");
  await erro(rpc(mon, "aumentar_missao", { p_id: id, p_meta: 5 }), "maior");
  await erro(rpc(mon, "aumentar_missao", { p_id: id, p_meta: 600 }), "500");
  const r = await rpc(mon, "aumentar_missao", { p_id: id, p_meta: 9, p_motivo: "Faltam cerca de 9 aprovações." });
  igual([r.antes, r.meta, r.titulo], [5, 9, "Aprovar 9 entregadores · LAGARTO - SE"], "meta e título");
  const a = await um("select meta, campos->>'quantidade' q, descricao from atividades where id = $1", [id]);
  igual([a.meta, a.q], [9, "9"], "meta e campos");
  igual(a.descricao.includes("Aumentada de 5 para 9") && a.descricao.includes("Faltam cerca de 9 aprovações."), true, "anota o aumento");
  await db.query("update atividades set automatica = false where id = $1", [id]);
  await erro(rpc(mon, "aumentar_missao", { p_id: id, p_meta: 12 }), "equipe");
  await db.query("update atividades set automatica = true, status = 'concluida', concluida_em = now() where id = $1", [id]);
  await erro(rpc(mon, "aumentar_missao", { p_id: id, p_meta: 12 }), "concluída");
  await db.query("delete from atividades where id = $1", [id]);
});

await t("0.7.2: entregadores ao mesmo tempo sobem quando o turno mostra falta de entregador (associar acima de 1,5 min ou rota grande)", async () => {
  const cid = "ASSOC - SE";
  await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [cid]);
  const dia = (await um("select to_char(hoje_brasilia() + 7, 'YYYY-MM-DD') d")).d;
  await db.query("delete from associar_referencia where true");
  await db.query(`insert into associar_referencia (faixa, entregadores, media, rota, horas) values
    (1, 1, 4.6, 1.13, 99), (1, 2, 2.1, 1.01, 99), (2, 2, 2.0, 1.22, 99), (2, 3, 1.7, 1.10, 99), (2, 4, 1.3, 1.05, 99), (2, 5, 0.8, 1.01, 99)`);
  const cenario = async (ped, saidas, ent, assoc) => {
    await db.query("delete from pedidos_resumo_hora where cidade = $1", [cid]);
    await db.query(`insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, atraso, rota3, rota3_atraso, sozinho, sozinho_atraso, saidas, entregadores, n_associar, soma_associar)
      select hoje_brasilia() + 7 - 7 * k, h, $1, $2::int, 0, 0, 0, $2::int, 0, $3::numeric, $4::int, $2::int, $2::int * $5::numeric from generate_series(1, 4) k, generate_series(10, 13) h`, [cid, ped, saidas, ent, assoc]);
    return (await rpc(mon, "detalhe_dia_calendario", { p_cidade: cid, p_dia: dia })).turnos.find((z) => z.turno === "manha");
  };
  let m = await cenario(2, 2, 2, 3.5);
  igual([m.costumam, m.precisa], [2, 3], "poucos pedidos e associar em 3,5 min: nenhuma quantidade chegou a 1,5 min, então o maior visto + 1");
  m = await cenario(2, 2, 2, 0.5);
  igual([m.costumam, m.precisa], [2, 2], "associar rápido e rota pequena: fica a conta da rota");
  m = await cenario(4, 2, 1, 0.5);
  igual([m.costumam, m.precisa, m.rota_turno], [1, 4, 2], "rota de 2 pedidos com 1 entregador: o menor número com associar e rota dentro do alvo (4)");
  igual((await rpc(mon, "detalhe_dia_calendario", { p_cidade: cid, p_dia: dia })).regras.assoc_alvo, 1.5, "alvo devolvido nas regras");
  await db.query("delete from pedidos_resumo_hora where cidade = $1", [cid]);
  await db.query("delete from cidades where nome = $1", [cid]);
});

await t("0.7.3: Entregadores novos decide pelo serviço (associar até 1,5 min e rota até 1,25), não só pela quantidade", async () => {
  const cid = "SERV - SE";
  await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [cid]);
  await db.query("delete from associar_referencia where true");
  await db.query(`insert into associar_referencia (faixa, entregadores, media, rota, horas) values (2, 3, 1.7, 1.10, 99), (2, 5, 0.8, 1.00, 99)`);
  // 30 entregadores nas 2 semanas antes e 20 nas 2 últimas, com a mesma demanda: pela conta antiga faltariam 10
  await db.query(`insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, pedidos)
    select hoje_brasilia() - d, $1, 'serv' || k, 'serv' || k, case when d > 14 then 2 else 3 end
      from generate_series(1, 28) d, generate_series(1, 30) k where (d > 14) or k <= 20`, [cid]);
  const horas = async (assoc) => {
    await db.query("delete from pedidos_resumo_hora where cidade = $1", [cid]);
    await db.query(`insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, atraso, rota3, rota3_atraso, sozinho, sozinho_atraso, saidas, entregadores, n_associar, soma_associar)
      select hoje_brasilia() - d, h, $1, 5, 0, 0, 0, 5, 0, 5, 3, 5, 5 * $2::numeric from generate_series(1, 14) d, generate_series(10, 13) h`, [cid, assoc]);
    return (await rpc(mon, "entregadores_do_dia", { p_cidade: cid, p_dia: (await um("select to_char(hoje_brasilia(), 'YYYY-MM-DD') d")).d })).novos;
  };
  let n = await horas(0.6);
  igual([n.saldo, n.servico.ok, n.faltam, n.aprovacoes, Number(n.servico.assoc), Number(n.servico.alvo)], [-10, true, 0, 0, 0.6, 1.5], "saldo negativo, mas associar 0,6 min e rota 1: não faltam entregadores");
  n = await horas(1.3);
  igual([n.servico.ok, n.faltam], [true, 0], "0.12.2: associar 1,3 min está dentro do alvo de 1,5 (antes o quadro pedia gente acima de 1 min)");
  n = await horas(2.5);
  igual([n.servico.ok, n.servico.pct_assoc, Number(n.servico.falta_simult), n.servico.ativos, n.faltam], [false, 100, 2, 20, 14], "associar 2,5 min: faltaram 2 ao mesmo tempo (precisa 5, rodam 3) = 2 × 20 ativos ÷ 3 ao mesmo tempo = 14");
  verdade(n.aprovacoes >= n.faltam, "as aprovações sugeridas saem da falta pelo serviço");
  await db.query("delete from pedidos_resumo_hora where cidade = $1", [cid]);
  n = (await rpc(mon, "entregadores_do_dia", { p_cidade: cid, p_dia: (await um("select to_char(hoje_brasilia(), 'YYYY-MM-DD') d")).d })).novos;
  igual([n.servico, n.faltam], [null, 10], "sem o resumo por hora, a conta antiga continua");
  await db.query("delete from pedidos_resumo_entregador where cidade = $1", [cid]);
  await db.query("delete from cidades where nome = $1", [cid]);
});

await t("0.8.0: semana começa na segunda; Ativos cai na última semana com dados; Começaram a rodar = 1ª entrega há até 20 dias", async () => {
  igual((await um("select to_char(semana_de('2026-12-14'), 'YYYY-MM-DD') a, to_char(semana_de('2026-12-20'), 'YYYY-MM-DD') b, to_char(inicio_semana('2026-12-15'), 'YYYY-MM-DD') c")),
    { a: "2026-12-14", b: "2026-12-14", c: "2026-12-14" }, "segunda a domingo");
  const cid = "PREVIEW80 - SE";
  await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [cid]);
  const quem = (await um("select gen_random_uuid() id")).id;
  const novo = async (id, aprovado, primeira) => {
    const c = await um("insert into cadastros (id_app, cidade, status, enviado_por) values ($1, $2, 'aprovado', $3) returning id", [id, cid, quem]);
    await db.query("insert into eventos (cadastro_id, tipo, status_anterior, status_novo, por, em) values ($1, 'aprovado', 'aguardando_analise', 'aprovado', $2, now() - make_interval(days => $3))", [c.id, quem, aprovado]);
    if (primeira != null) await db.query("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos) values (hoje_brasilia() - $1::int, $2, $3, $3, 'Fulano', 2)", [primeira, cid, id]);
  };
  // os dados chegam até 8 dias atrás: a semana atual ainda está vazia
  await novo("r80a", 15, 12);   // 1ª entrega há 12 dias: fica
  await novo("r80b", 40, 19);   // aprovado há 40 dias, 1ª há 19: fica
  await novo("r80c", 50, 25);   // 1ª há 25 dias: já saiu
  await novo("r80d", 5, 8);     // 1ª há 8 dias (o último dado): fica
  const e = await rpc(mon, "entregadores_do_dia", { p_cidade: cid, p_dia: (await um("select to_char(hoje_brasilia(), 'YYYY-MM-DD') d")).d });
  igual(e.comecaram.map((x) => x.id).sort(), ["r80a", "r80b", "r80d"], "só quem fez a 1ª entrega há até 20 dias");
  await db.query("update pedidos_resumo_entregador set atraso = 1 where cidade = $1 and chave = 'r80a'", [cid]);
  { const e2 = await rpc(mon, "entregadores_do_dia", { p_cidade: cid, p_dia: (await um("select to_char(hoje_brasilia(), 'YYYY-MM-DD') d")).d });
    igual(e2.comecaram.filter((x) => x.id !== "r80c").map((x) => [x.id, Number(x.sla)]).sort(), [["r80a", 50], ["r80b", 100], ["r80d", 100]], "0.8.3: Começaram a rodar traz o SLA (2 entregas, 1 atrasada = 50%)"); }
  const ini = (await um("select to_char(inicio_semana(hoje_brasilia() - 8), 'YYYY-MM-DD') d")).d;
  igual(e.semana_de, ini, "Ativos: a semana do último dado, não a atual");
  verdade(e.ativos.some((x) => x.id === "r80d"), "quem entregou no último dia aparece em Ativos");
  await db.query("delete from pedidos_resumo_entregador where cidade = $1", [cid]);
  await db.query("delete from eventos where cadastro_id in (select id from cadastros where cidade = $1)", [cid]);
  await db.query("delete from cadastros where cidade = $1", [cid]);
  await db.query("delete from cidades where nome = $1", [cid]);
});

await t("0.9.0: como foi o planejamento: rodou no horário, parte, fora, não rodou, aguardando; suporte sem valor", async () => {
  const cid = "COMOFOI - SE";
  await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [cid]);
  const d = async (n) => (await um(`select to_char(hoje_brasilia() - ${n}, 'YYYY-MM-DD') d`)).d;
  const d3 = await d(3), d2 = await d(2), d1 = await d(1), hj = await d(0);
  const comb = (dia, id, de, ate, valor) => db.query(`insert into planejamento_combinados (cidade, dia, id_app, nome, turno, de, ate, valor, forma)
    values ($1, $2, $3, $4, 'outro', $5, $6, $7, $8)`, [cid, dia, id, "Nome " + id, de, ate, valor ?? null, valor ? "turno" : null]);
  await comb(d3, "c1", 18, 22, 40); await comb(d3, "c2", 18, 22); await comb(d3, "c3", 11, 14); await comb(d3, "c4", 19, 23, 40);
  await comb(d2, "c1", 11, 14); await comb(d1, "c1", 18, 20); await comb(hj, "c1", 18, 20);
  for (const dia of [d3, d2]) await db.query("insert into pedidos_resumo_hora (dia, hora, cidade, pedidos) values ($1, 12, $2, 5)", [dia, cid]);
  const ent = (dia, chave, hora, n) => db.query("insert into pedidos_resumo_entregador_hora (dia, cidade, hora, chave, pedidos) values ($1, $2, $3, $4, $5)", [dia, cid, hora, chave, n]);
  for (const [h, n] of [[17, 1], [18, 4], [19, 4], [20, 3], [21, 3]]) await ent(d3, "C1", h, n);   // chave em maiúsculas: casa com o id_app
  await ent(d3, "c2", 18, 3); await ent(d3, "c3", 16, 1); await ent(d3, "c3", 17, 2);
  await ent(d2, "c1", 11, 2); await ent(d2, "c1", 12, 1);
  const r = await rpc(mon, "como_foi_planejamento", { p_cidade: "comofoi - se", p_de: d3, p_ate: hj });
  igual(r.dias.map((x) => [x.dia, x.dados]), [[d3, true], [d2, true], [d1, false]], "só os dias que passaram; o de hoje fica de fora");
  const s3 = Object.fromEntries([...r.dias[0].combinados].sort((a, b) => a.id_app.localeCompare(b.id_app)).map((c) => [c.id_app, [c.situacao, c.dentro, c.fora, c.cobertas]]));
  igual(s3, { c1: ["ok", 14, 1, 4], c2: ["parte", 3, 0, 1], c3: ["fora", 0, 3, 0], c4: ["nao", 0, 0, 0] });
  igual(r.dias[0].combinados.find((c) => c.id_app === "c1").horas, { 17: 1, 18: 4, 19: 4, 20: 3, 21: 3 });
  igual(r.dias[0].combinados.find((c) => c.id_app === "c4").valor, 40, "monitorador vê o valor");
  igual(r.dias[1].combinados[0].situacao, "ok", "2 de 3 horas = ok");
  igual(r.dias[2].combinados[0].situacao, "aguardando");
  const s = await rpc(sup, "como_foi_planejamento", { p_cidade: cid, p_de: d3, p_ate: d3 });
  igual(s.dias[0].combinados.map((c) => c.valor), [null, null, null, null], "suporte não vê valor");
  await erro(rpc(fora, "como_foi_planejamento", { p_cidade: cid, p_de: d3, p_ate: d3 }), "");
  // avisos: convocação 18–20h e atenção 19–21h no d3; comparação com o mesmo dia da semana passada
  const d10 = await d(10);
  for (const [h, tp] of [[18, "convocacao"], [19, "convocacao"], [19, "atencao"], [20, "atencao"]]) await db.query("insert into planejamento_faixas (cidade, dia, hora, tipo) values ($1, $2, $3, $4)", [cid, d3, h, tp]);
  await db.query("insert into planejamento_faixas (cidade, dia, hora, tipo) values ($1, $2, 22, 'atencao')", [cid, d2]);
  await db.query("delete from pedidos_resumo_hora where cidade = $1", [cid]);
  for (const [dia, h, ent, n, soma] of [[d3, 17, 5, 10, 10], [d3, 18, 9, 10, 12], [d3, 19, 10, 10, 21], [d3, 20, 8, 10, 30], [d10, 17, 5, 10, 10], [d10, 18, 6, 10, 14], [d10, 19, 7, 10, 26], [d2, 12, 3, 5, 5]])
    await db.query("insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, entregadores, n_associar, soma_associar) values ($1, $2, $3, 20, $4, $5, $6)", [dia, h, cid, ent, n, soma]);
  const a = await rpc(mon, "como_foi_planejamento", { p_cidade: cid, p_de: d3, p_ate: d2 });
  const av = a.dias[0].avisos;
  igual(av.map((x) => [x.tipo, x.de, x.ate]), [["convocacao", 18, 20], ["atencao", 19, 21]], "horas seguidas viram um aviso");
  igual(av[0].horas.map((h) => [h.hora, h.ent, h.ent_antes, h.aviso]), [[17, 5, 5, true], [18, 9, 6, true], [19, 10, 7, true], [20, 8, null, false]], "convocação com a hora antes, no dia e na semana passada; as outras horas do dia também (0.9.2)");
  igual(av[1].horas.map((h) => [h.hora, h.assoc == null ? null : Number(h.assoc), h.assoc_antes == null ? null : Number(h.assoc_antes), h.aviso]), [[17, 1, 1, false], [18, 1.2, 1.4, false], [19, 2.1, 2.6, true], [20, 3, null, true]], "tempo até associar em todas as horas do dia, as do aviso marcadas (0.9.2)");
  igual([a.dias[0].dados_antes, Number(a.assoc_alvo), a.dias[1].avisos[0].tipo, a.dias[1].combinados.length], [true, 1.5, "atencao", 1], "dia só com aviso também aparece");
  await db.query("delete from planejamento_faixas where cidade = $1", [cid]);
  for (const tb of ["planejamento_combinados", "pedidos_resumo_hora", "pedidos_resumo_entregador_hora"]) await db.query(`delete from ${tb} where cidade = $1`, [cid]);
  await db.query("delete from cidades where nome = $1", [cid]);
});

await t("0.9.1: escada de Entregadores novos: horas, quem parou e pedir mais cadastros com a conta contida", async () => {
  const cid = "ESCADA - PE";
  await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [cid]);
  const u = (await um("select to_char(hoje_brasilia() - 1, 'YYYY-MM-DD') d")).d;
  // 14 dias com a hora 19 lenta (associar 3 min) e 2 entregadores ao mesmo tempo; 10 ativos nos últimos 14 dias
  for (let k = 0; k < 14; k++) {
    await db.query("insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, saidas, entregadores, n_associar, soma_associar) values ($1::date - $2::int, 19, $3, 10, 10, 2, 10, 30)", [u, k, cid]);
    await db.query("insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, saidas, entregadores, n_associar, soma_associar) values ($1::date - $2::int, 12, $3, 10, 10, 2, 10, 5)", [u, k, cid]);
  }
  for (let i = 0; i < 10; i++) await db.query("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos) values ($1, $2, $3, $3, $4, 3)", [u, cid, "esc" + i, "Ativo " + i]);
  // quem parou: entregou há 20 dias e não mais (um com SLA 100, outro com 50)
  await db.query("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, atraso) values ($1::date - 20, $2, 'par1', 'par1', 'Parou Bom', 10, 0), ($1::date - 20, $2, 'par2', 'par2', 'Parou Ruim', 4, 2)", [u, cid]);
  // cadastros: 7 aprovados e 3 encerrados em 60 dias (taxa 70%); 2 aprovados nos últimos 14 dias; 1 aguardando
  const quem = (await um("select gen_random_uuid() id")).id;
  const cad = async (id, status, diasAtras, aprovEm) => {
    const c = await um("insert into cadastros (id_app, cidade, status, enviado_por, enviado_em) values ($1, $2, $3, $4, now() - ($5 || ' days')::interval) returning id", [id, cid, status, quem, String(diasAtras)]);
    if (aprovEm != null) await db.query("insert into eventos (cadastro_id, tipo, status_anterior, status_novo, por, em) values ($1, 'aprovado', 'aguardando_analise', 'aprovado', $2, now() - ($3 || ' days')::interval)", [c.id, quem, String(aprovEm)]);
  };
  for (const [i, d] of [[1, 40], [2, 38], [3, 35], [4, 30], [5, 25]]) await cad("apv" + i, "aprovado", d, d - 2);
  await cad("apv6", "aprovado", 6, 4); await cad("apv7", "aprovado", 5, 3);
  for (const i of [1, 2, 3]) await cad("enc" + i, "encerrado", 30, null);
  await cad("agu1", "aguardando_analise", 1, null);
  const r = await rpc(mon, "escada_entregadores", { p_cidade: cid });
  igual([r.faltam > 0, r.horas], [true, [19]], "a hora lenta aparece como a hora em que faltou gente");
  igual(r.pararam.map((p) => [p.nome, Number(p.sla)]), [["Parou Bom", 100], ["Parou Ruim", 50]], "quem parou, com o SLA");
  const c = r.cadastros;
  igual([c.aprovados_14, c.aguardando, c.taxa, c.taxa_fonte, Number(c.dias_aprovar)], [2, 1, 70, "cidade", 2], "números da cidade");
  igual(c.meta, Math.min(r.faltam, 3), "meta = o menor entre a falta e 1,5 × as aprovações de 2 semanas");
  igual(c.pedir, Math.min(c.teto, Math.max(0, Math.ceil(c.meta / 0.7) - 1)), "pedir = meta ÷ taxa − os que aguardam, até o teto");
  verdade(c.pedir <= 2 * c.enviados_14 || c.pedir <= 4, "nunca passa do teto");
  await erro(rpc(fora, "escada_entregadores", { p_cidade: cid }), "");
  await db.query("delete from eventos where cadastro_id in (select id from cadastros where cidade = $1)", [cid]);
  for (const tb of ["cadastros", "pedidos_resumo_hora", "pedidos_resumo_entregador"]) await db.query(`delete from ${tb} where cidade = $1`, [cid]);
  await db.query("delete from cidades where nome = $1", [cid]);
});

await t("0.9.2: o que aconteceu no dia (pedidos, atrasos, associar, entregadores) para comparar com a previsão", async () => {
  const cid = "REALIZADO - SE";
  await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [cid]);
  const d = (await um("select to_char(hoje_brasilia() - 2, 'YYYY-MM-DD') d")).d, hj = (await um("select to_char(hoje_brasilia(), 'YYYY-MM-DD') d")).d;
  await db.query(`insert into pedidos_resumo (dia, hora, cidade, loja, pedidos, atraso, n_associar, soma_associar) values
    ($1, 12, $2, 'Loja A', 60, 6, 60, 30), ($1, 19, $2, 'Loja B', 40, 6, 40, 50)`, [d, cid]);
  for (const k of ["e1", "e2", "e3"]) await db.query("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos) values ($1, $2, $3, $3, $3, 5)", [d, cid, k]);
  const r = await rpc(mon, "realizado_dia", { p_cidade: "realizado - se", p_dia: d });
  igual([Number(r.pedidos), Number(r.atraso_pct), Number(r.assoc), r.entregadores], [100, 12, 0.8, 3], "soma do dia, atraso em %, associar ponderado e entregadores distintos");
  igual(await rpc(sup, "realizado_dia", { p_cidade: cid, p_dia: hj }), null, "hoje ainda não aconteceu");
  igual(await rpc(sup, "realizado_dia", { p_cidade: cid, p_dia: (await um("select to_char(hoje_brasilia() - 5, 'YYYY-MM-DD') d")).d }), null, "dia sem pedidos");
  await erro(rpc(fora, "realizado_dia", { p_cidade: cid, p_dia: d }), "");
  for (const tb of ["pedidos_resumo", "pedidos_resumo_entregador"]) await db.query(`delete from ${tb} where cidade = $1`, [cid]);
  await db.query("delete from cidades where nome = $1", [cid]);
});

await t("0.10.0: quadro Entregadores novos da tela inicial, quem parou, dias rodados, mapa do associar e parceiros", async () => {
  const cid = "INICIO - PE";
  await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [cid]);
  const u = (await um("select to_char(hoje_brasilia() - 1, 'YYYY-MM-DD') d")).d;
  for (let k = 0; k < 14; k++) {
    await db.query("insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, saidas, entregadores, n_associar, soma_associar) values ($1::date - $2::int, 19, $3, 10, 10, 2, 10, 30)", [u, k, cid]);
    await db.query("insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, saidas, entregadores, n_associar, soma_associar) values ($1::date - $2::int, 12, $3, 10, 10, 2, 10, 5)", [u, k, cid]);
  }
  for (let i = 0; i < 4; i++) for (const k of [0, 1, 2]) await db.query("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos) values ($1::date - $2::int, $3, $4, $4, $5, 3)", [u, k, cid, "ini" + i, "Ativo " + i]);
  await db.query("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, atraso) values ($1::date - 20, $2, 'ipar1', 'ipar1', 'Parou Um', 10, 0), ($1::date - 21, $2, 'ipar1', 'ipar1', 'Parou Um', 4, 0)", [u, cid]);
  await db.query("insert into pedidos_resumo_cancel (dia, hora, cidade, loja, bairro, etapa, n) values ($1, 19, $2, 'Loja X', 'CENTRO', 'sem_entregador', 3)", [u, cid]);
  // 0.12.2: ativo = entregou nos últimos 7 dias; quem só entregou há 9 dias conta nos 7 dias antes
  await db.query("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos) values ($1::date - 9, $2, 'iant1', 'iant1', 'Antes Um', 2)", [u, cid]);
  const r = await rpc(mon, "inicio_entregadores", { p_cidade: "inicio - pe" });
  igual([r.ativos, r.ativos_antes, Number(r.por_ativo)], [4, 1, 35], "0.12.2: ativos em 7 dias, os 7 dias antes e os pedidos por ativo dos mesmos 7 dias");
  igual((await rpc(mon, "entregadores_ativos_semana", { p_cidade: cid })).length, r.ativos, "0.12.2: o número bate com a lista que ele abre");
  igual([r.ate, r.horas_acima, Number(r.assoc), r.piores.map((p) => [p.hora, Number(p.assoc)]), Number(r.pct_acima), Number(r.cancel_sem)],
    [u, 7, 1.75, [[19, 3], [12, 0.5]], 50, 3], "período da tela inicial: horas acima do alvo, associar médio, piores horários, % acima e cancelados sem entregador");
  // 0.11.5: conta o horário do dia que passou do alvo em 3 dias ou mais; o que passou só em 2 dias fica de fora
  for (const k of [0, 1]) await db.query("insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, saidas, entregadores, n_associar, soma_associar) values ($1::date - $2::int, 15, $3, 10, 10, 2, 10, 40)", [u, k, cid]);
  const r2 = await rpc(mon, "inicio_entregadores", { p_cidade: cid });
  igual([r2.horas_acima, r2.horarios.map((h) => [h.hora, h.dias, Number(h.assoc)])], [9, [[19, 7, 3]]], "horários sem gente: só o que se repete em 3 dias ou mais");
  await db.query("delete from pedidos_resumo_hora where cidade = $1 and hora = 15", [cid]);
  igual([r.pararam, r.pararam_restricao], [1, 0], "quem parou, e quantos depois de uma restrição");
  verdade(r.ativos != null && "por_ativo" in r && "aprove" in r && "aguardando" in r, "ativos, pedidos por ativo e a escada");
  verdade((await rpc(sup, "inicio_entregadores", { p_cidade: cid })) != null, "suporte também lê");
  igual(await rpc(mon, "inicio_entregadores", { p_cidade: "NAO EXISTE - XX" }), null, "cidade desconhecida");
  await erro(rpc(fora, "inicio_entregadores", { p_cidade: cid }), "");
  const p = await rpc(mon, "entregadores_pararam", { p_cidade: cid });
  igual(p.map((x) => [x.nome, x.entregas, Number(x.dias_semana), x.restricao, x.contato]), [["Parou Um", 14, 1, false, null]], "última entrega, entregas, dias por semana, sem restrição e sem contato");
  igual(p[0].dias, 20, "há quantos dias foi a última entrega");
  const a = await rpc(mon, "entregadores_ativos_semana", { p_cidade: cid });
  igual([a.length, a[0].dias, a[0].entregas, Number(a[0].sla), a.some((x) => x.id === "ipar1")], [4, 3, 9, 100, false], "dias que rodou nos últimos 7 dias, entregas e SLA");
  const m = await rpc(mon, "cidade_associar", { p_cidade: cid, p_de: (await um("select to_char($1::date - 6, 'YYYY-MM-DD') d", [u])).d, p_ate: u });
  const c19 = m.celulas.filter((c) => c.hora === 19);
  igual([c19.length, Number(c19[0].assoc), Number(c19[0].entregadores)], [7, 3, 2], "uma célula por dia da semana × hora, com o associar e os entregadores ao mesmo tempo");
  verdade(c19.every((c) => c.precisa == null || Number(c.precisa) >= 0), "quantos precisava");
  const pc = await rpc(mon, "parceiros_contexto", { p_cidade: cid });
  verdade(pc && "acordos" in pc && "contatos" in pc && Array.isArray(pc.bairros_demora), "contexto dos parceiros");
  await erro(rpc(fora, "parceiros_contexto", { p_cidade: cid }), "");
  for (const tb of ["pedidos_resumo_hora", "pedidos_resumo_entregador", "pedidos_resumo_cancel"]) await db.query(`delete from ${tb} where cidade = $1`, [cid]);
  await db.query("delete from cidades where nome = $1", [cid]);
});

await t("0.11.3: caminho até o 1º pedido, etiquetas, comparação, aprovados há pouco e avisos planejados", async () => {
  const cid = "ABAS - SE", iso = async (n) => (await um("select to_char(hoje_brasilia() + $1::int, 'YYYY-MM-DD') d", [n])).d;
  await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [cid]);
  const u = await iso(-1), quem = (await um("select gen_random_uuid() id")).id;
  igual((await rpc(sup, "parceiros_caminho", {})).filter((x) => x.cidade === cid), [], "cidade sem dados do Tableau não entra no caminho");
  await db.query("insert into pedidos_dia (dia, cidade, pedidos) values ($1, $2, 10) on conflict do nothing", [u, cid]);
  const par = (nome, dias, primeiro) => db.query("insert into parceiros (estabelecimento, cidade, criado_por, criado_por_nome, criado_em, primeiro_pedido_em) values ($1, $2, $3, 'Ana', now() - ($4 || ' days')::interval, $5)", [nome, cid, quem, String(dias), primeiro]);
  await par("Abas Um", 10, await iso(-6)); await par("Abas Dois", 20, null); await par("Abas Antigo", 45, null); await par("Abas Ja Chamava", 5, await iso(-9));
  const cam = (await rpc(sup, "parceiros_caminho", {})).filter((x) => x.cidade === cid);
  igual(cam.map((x) => [x.estabelecimento, !!x.primeiro, x.dias]), [["Abas Dois", false, null], ["Abas Um", true, 4], ["Abas Ja Chamava", true, null]],
    "só os de 30 dias; dias até o 1º pedido; quem já chamava antes conta, mas fica fora da média");
  verdade(Array.isArray(await rpc(fora, "parceiros_caminho", {})), "é da ativação: não pede o módulo de restrições");

  const h = await iso(0);
  await db.query("insert into planejamento_combinados (cidade, dia, id_app, turno, de, ate, valor, forma) values ($1, $2, 'ABA1', 'noite', 18, 22, 60, 'turno'), ($1, $3, 'ABA1', 'noite', 19, 23, null, null), ($1, $4, 'aba2', 'dia', 10, 20, null, null)", [cid, h, await iso(2), await iso(-1)]);
  await db.query("insert into entregadores_dedicados (id_app, cidade, dias, turnos, valor_semanal, desde) values ('aba2', $1, '{1,2,3}', '[{\"de\":18,\"ate\":23}]', 300, $2), ('aba3', $1, '{1}', '[{\"de\":18,\"ate\":23}]', 300, $2)", [cid, h]);
  await db.query("update entregadores_dedicados set encerrado_em = now() where id_app = 'aba3'");
  const e = await rpc(sup, "entregadores_etiquetas", {});
  igual([e.combinados.aba1.dia, e.combinados.aba1.de, e.combinados.aba1.ate, e.combinados.aba2 ?? null], [h, 18, 22, null], "o próximo combinado, com o ID em minúsculas; o que já passou não aparece");
  igual([e.dedicados.aba2.dias, e.dedicados.aba3 ?? null], [[1, 2, 3], null], "dedicado ativo; o encerrado não aparece");
  verdade(!JSON.stringify(e).includes("valor") && !JSON.stringify(e).includes("300"), "sem o valor, que o suporte não vê");
  await erro(rpc(fora, "entregadores_etiquetas", {}), "");

  const ent = (k, dias, ped, at, che, tel) => db.query("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, atraso, at_entregador, chegada, tela) values ($1, $2, $3, $3, 'Nome ' || $3, $4, $5, $5, $6, $7)", [dias, cid, k, ped, at, che, tel]);
  await ent("aba1", u, 10, 5, 4, 2); await ent("aba1", await iso(-9), 10, 1, 0, 1); await ent("aba2", u, 10, 0, 0, 0);
  const c = await rpc(sup, "entregadores_comparar", { p_de: await iso(-7), p_ate: u, p_cidade: cid });
  igual([Object.keys(c), ...["chegada", "tela", "pedidos", "atraso", "pedidos_antes", "atraso_antes"].map((k) => c[cid + "|aba1"][k])], [[cid + "|aba1"], 4, 2, 10, 5, 10, 1], "etapas só do período, 7 dias contra os 7 antes; quem não atrasou fica fora");
  igual((await rpc(sup, "entregadores_comparar", { p_de: await iso(-30), p_ate: u, p_cidade: null }))[cid + "|aba1"].tela, 3, "todas as cidades e 30 dias: as etapas do período inteiro");
  await erro(rpc(sup, "entregadores_comparar", { p_de: u, p_ate: await iso(-5), p_cidade: cid }), "Período");
  await erro(rpc(fora, "entregadores_comparar", { p_de: u, p_ate: u, p_cidade: cid }), "");

  const cad = async (id, dias, status = "aprovado") => { const x = await um("insert into cadastros (id_app, cidade, status, enviado_por, enviado_em) values ($1, $2, $3, $4, now() - ($5 || ' days')::interval) returning id", [id, cid, status, quem, String(dias + 1)]);
    await db.query("insert into eventos (cadastro_id, tipo, status_anterior, status_novo, por, em) values ($1, 'aprovado', 'aguardando_analise', 'aprovado', $2, now() - ($3 || ' days')::interval)", [x.id, quem, String(dias)]); };
  await cad("ABA1", 12); await cad("aba9", 16); await cad("aba8", 3); await cad("aba7", 40); await cad("aba6", 5, "encerrado");
  const nv = await rpc(sup, "entregadores_novos", { p_cidade: "abas - se" });
  igual(nv.map((x) => [x.id, x.dias, x.primeira_dias, x.entregas, x.sla == null ? null : Number(x.sla)]), [["aba9", 16, null, 0, null], ["aba8", 3, null, 0, null], ["ABA1", 12, 9, 20, 70]],
    "aprovados em 30 dias que continuam aprovados; primeiro quem ainda não rodou; entregas e SLA de quem rodou");
  igual(await rpc(sup, "entregadores_novos", { p_cidade: "NAO EXISTE - XX" }), [], "cidade desconhecida");
  await erro(rpc(fora, "entregadores_novos", { p_cidade: cid }), "");

  await rpc(mon, "marcar_faixas", { p_cidade: cid, p_itens: [{ dia: await iso(3), hora: 19, tipo: "atencao" }, { dia: await iso(12), hora: 19, tipo: "atencao" }], p_marcar: true, p_repetir: 0 });
  igual(await rpc(sup, "avisos_proximos", { p_cidade: cid }), [{ dia: await iso(3), hora: 19, tipo: "atencao" }], "só os avisos de hoje até daqui a 7 dias");
  await erro(rpc(fora, "avisos_proximos", { p_cidade: cid }), "");

  await db.query("delete from eventos where cadastro_id in (select id from cadastros where cidade = $1)", [cid]);
  for (const tb of ["cadastros", "parceiros", "pedidos_dia", "pedidos_resumo_entregador", "planejamento_combinados", "planejamento_faixas", "planejamentos_dia", "entregadores_dedicados"]) await db.query(`delete from ${tb} where cidade = $1`, [cid]);
  await db.query("delete from cidades where nome = $1", [cid]);
});

await t("0.11.3: motivos da loja, bairro fora da média, contato feito, marcado hoje, rodando menos e extras da cidade", async () => {
  const cid = "EXTRAS - SE", iso = async (n) => (await um("select to_char(hoje_brasilia() + $1::int, 'YYYY-MM-DD') d", [n])).d;
  await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [cid]);
  const u = await iso(-1), quem = (await um("select gen_random_uuid() id")).id;
  const res = (dia, hora, loja, ped, at, na, sa) => db.query("insert into pedidos_resumo (dia, hora, cidade, loja, pedidos, atraso, n_associar, soma_associar) values ($1, $2, $3, $4, $5, $6, $7, $8)", [dia, hora, cid, loja, ped, at, na, sa]);
  const hr = (dia, hora, ped, at, o = {}) => db.query("insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, atraso, rota3, rota3_atraso, sozinho, sozinho_atraso, n_associar, soma_associar) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $4, $10)", [dia, hora, cid, ped, at, o.r3 || 0, o.r3a || 0, o.s || 0, o.sa || 0, o.assoc ?? ped]);
  await res(u, 19, "Lenta", 4, 0, 4, 20); await res(u, 20, "Lenta", 4, 0, 4, 12); await res(u, 12, "Lenta", 4, 0, 4, 2);
  await res(await iso(-20), 21, "Lenta", 9, 9, 9, 90);
  await res(u, 12, "Atrasada", 10, 4, 10, 5); await res(u, 12, "Normal", 10, 0, 10, 5); await res(u, 12, "Pouca", 3, 3, 3, 30);
  await hr(u, 12, 90, 9, { r3: 20, r3a: 6, s: 50, sa: 2 }); await hr(u, 19, 10, 1, { r3: 5, r3a: 3 });
  await db.query("insert into pedidos_dia (dia, cidade, pedidos) values ($1, $2, 100)", [u, cid]);
  const lj = (loja) => ({ cidade: cid, loja, ultimo: u });
  const m = await rpc(sup, "parceiros_motivos", { p_lojas: ["Lenta", "Atrasada", "Normal", "Pouca"].map(lj).concat([{ cidade: "NAO EXISTE - XX", loja: "Lenta", ultimo: u }]) });
  igual(Object.keys(m).sort(), ["Atrasada", "Lenta", "Normal"].map((x) => `${cid}|${x}`), "menos de 5 pedidos ou cidade de fora: sem motivo");
  igual([Number(m[cid + "|Lenta"].associar), m[cid + "|Lenta"].horas, m[cid + "|Lenta"].atraso ?? null], [2.8, [19, 20], null], "associar com os horários; o que passou de 14 dias não conta");
  igual([m[cid + "|Atrasada"].atraso, m[cid + "|Atrasada"].atraso_cidade, m[cid + "|Atrasada"].associar ?? null], [40, 10, null], "atrasados contra a cidade");
  igual(m[cid + "|Normal"].atraso ?? m[cid + "|Normal"].associar ?? null, null, "loja normal: nenhum motivo");
  await erro(rpc(sup, "parceiros_motivos", { p_lojas: {} }), "Lista"); await erro(rpc(fora, "parceiros_motivos", { p_lojas: [] }), "");

  // bairro: 3 dias com demora fora da média do horário entram; muita demora num dia só, não
  const ultimo = (await um("select max(dia)::text d from pedidos_dia where pedidos > 0")).d;
  const log = (id, dias, bairro, min) => db.query("insert into pedidos_log (entrega_id, codigo, cidade, loja, chamado_em, t_aceitar, bairro, status) values ($1, $1, $2, 'Lenta', (($3::date - $4::int) + time '12:30') at time zone 'America/Sao_Paulo', $5, $6, 'finalizado')", [id, cid, ultimo, dias, min, bairro]);
  await hr(ultimo, 13, 1, 0);
  for (const d of [0, 1, 2]) { await log("99000000000000000000000" + d, d, "REPETE", 6); await log("99000000000000000000001" + d, d, "NORMAL", 0.5); await log("99000000000000000000002" + d, 0, "UM DIA", 9); }
  const b = await rpc(sup, "bairros_fora_da_media", {});
  igual(Object.keys(b).filter((k) => k.startsWith(cid)), [cid + "|REPETE"], "só o bairro em que a demora se repete em 3 dias");
  igual(b[cid + "|REPETE"], 3, "em quantos dias"); await erro(rpc(fora, "bairros_fora_da_media", {}), "");

  const cont = (loja, dias) => db.query("insert into atividades (titulo, criada_por, criada_por_nome, status, concluida_por_nome, concluida_em, tipo, campos, cidade, modo) values ('Contato', $1, 'Ana', 'concluida', 'Bia', ($4::date + time '12:00') at time zone 'America/Sao_Paulo', 'fazer_contato', jsonb_build_object('contato', $2::text, 'cidade', $3::text), $3, 'registro')", [quem, loja, cid, dias]);
  await res(await iso(-15), 12, "Volta", 5, 0, 5, 1); await res(await iso(-6), 12, "Volta", 5, 0, 5, 1); await cont("VOLTA", await iso(-8)); await cont("Lenta", await iso(-9));
  const c = await rpc(sup, "parceiros_contatos", {});
  const cv = c[cid + "|VOLTA"], cl = c[cid + "|LENTA"];
  igual([cv.parado, cv.primeiro, cv.antes, cv.depois, cv.dias_dados, cv.por], [7, 2, 5, 5, 7, "Bia"], "voltou 2 dias depois do contato, com o nome escrito de outro jeito");
  igual([cl.parado, cl.primeiro], [11, 8], "o primeiro pedido depois do contato"); await erro(rpc(fora, "parceiros_contatos", {}), "");

  await rpc(mon, "marcar_feito_hoje", { p_cidade: cid, p_grupo: "menos", p_chave: "Lenta", p_titulo: "x", p_resultado: "vi" });
  const f = (await rpc(sup, "feitos_de_hoje", {})).filter((x) => x.cidade === cid);
  igual(f.map((x) => [x.grupo, x.chave, x.resultado, x.eu]), [["menos", "Lenta", "vi", false]], "o suporte vê o que já foi marcado"); await erro(rpc(fora, "feitos_de_hoje", {}), "");

  const ent = (k, dia, ped) => db.query("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos) values ($1, $2, $3, $3, 'Nome ' || $3, $4)", [dia, cid, k, ped]);
  for (const s of [1, 2, 3, 4]) for (const d of [0, 1, 2]) { await ent("ex1", await iso(-1 - 7 * s - d), 10); await ent("ex2", await iso(-1 - 7 * s - d), 10); if (s === 1) await ent("ex3", await iso(-1 - 7 * s - d), 10); }
  await ent("ex1", u, 5); for (const d of [0, 1, 2]) await ent("ex2", await iso(-1 - d), 10);
  const rm = await rpc(sup, "entregadores_rodando_menos", { p_cidade: cid });
  igual(rm.map((x) => [x.id, x.dias, Number(x.dias_antes), Number(x.entregas), Number(x.entregas_antes), x.parado]), [["ex1", 1, 3, 5, 30, 0]], "metade ou menos; quem manteve e quem rodava pouco ficam fora");
  await erro(rpc(fora, "entregadores_rodando_menos", { p_cidade: cid }), "");

  await hr(await iso(-8), 12, 10, 5);
  await db.query("insert into planejamento_faixas (cidade, dia, hora, tipo) values ($1, $2, 12, 'atencao'), ($1, $3, 15, 'atencao')", [cid, u, await iso(2)]);
  const x = await rpc(sup, "cidade_extras", { p_cidade: cid, p_de: u, p_ate: u });
  igual([x.rotas.pedidos, x.rotas.rota3, x.rotas.rota3_atraso, x.rotas.horas[0].hora].map(Number), [x.rotas.pedidos, 25, 9, 12].map(Number), "rotas de 3 ou mais");
  igual([x.entregadores.itens.map((i) => i.id), x.entregadores.quantos, x.lojas.itens[0].nome, x.lojas.itens[0].n].map(String), ["ex2,ex1", "2", "Lenta", "12"], "quem mais entregou e de onde mais saiu");
  igual(x.avisos.map((a) => [a.hora, a.pedidos, a.atraso, a.pedidos_antes, a.atraso_antes]), [[12, 90, 9, 10, 5]], "o aviso que já passou contra a semana anterior; o futuro não entra");
  igual(await rpc(sup, "cidade_extras", { p_cidade: "NAO EXISTE - XX", p_de: u, p_ate: u }), null, "cidade de fora");
  await erro(rpc(sup, "cidade_extras", { p_cidade: cid, p_de: u, p_ate: await iso(-5) }), "Período"); await erro(rpc(fora, "cidade_extras", { p_cidade: cid, p_de: u, p_ate: u }), "");
  for (const tb of ["atividades", "feitos_hoje", "pedidos_log", "pedidos_dia", "pedidos_resumo", "pedidos_resumo_hora", "pedidos_resumo_entregador", "planejamento_faixas"]) await db.query(`delete from ${tb} where cidade = $1`, [cid]);
  await db.query("delete from cidades where nome = $1", [cid]);
});

await t("Funções internas não são chamáveis pela API", async () => {
  for (const f of ["como_foi_combinados", "como_foi_avisos", "semana_de", "horas_graves", "faixas_de_horas", "faixas_json", "sincronizar_faixas", "estender_repeticoes", "planejamento_semana_json", "classificar_pedidos", "json_pedido", "minutos_entre", "resumir_pedidos_hora", "conversao_aprovados", "atualizar_associar_referencia", "ent_suficientes", "ent_suficientes_alvo", "servico_entregadores", "faixa_pedidos_hora", "decidir_aviso_calendario", "planejamento_json", "preparar_planejamento"]) {
    const r = await um(`select bool_or(has_function_privilege('authenticated', p.oid, 'execute')) pode from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = $1`, [f]);
    igual(r.pode, false, f);
  }
});

await db.end();
console.log(`\n${n - falhas}/${n} testes passaram`);
process.exit(falhas ? 1 : 0);
