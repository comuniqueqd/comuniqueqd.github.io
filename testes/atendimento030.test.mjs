// Testes da 0.3.0 (supabase/v0.3.0-atendimento-e-parceiros.sql): nova tentativa, aviso geral de 24 h,
// quem_e com tem_entrega e o primeiro pedido do parceiro. Carrega TODAS as migrações, como o banco de verdade.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node atendimento030.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
await db.query(readFileSync(new URL("../supabase/v0.3.0-atendimento-e-parceiros.sql", import.meta.url), "utf8"));   // pode rodar de novo
await liberarParaTestes(db);

const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes");
const ana = pessoa("ana.at@x.com", "Ana Responsavel");
const sol = pessoa("sol.at@x.com", "Sol Suporte");
async function rpc(quem, fn, args = {}) {
  const nomes = Object.keys(args);
  await db.query("begin");
  try {
    await db.query("set local role authenticated");
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: quem.sub, email: quem.email, role: "authenticated" })]);
    const { rows } = await db.query(`select public.${fn}(${nomes.map((n, i) => `${n} => $${i + 1}`).join(", ")}) as r`, Object.values(args));
    await db.query("commit");
    return rows[0].r;
  } catch (e) { await db.query("rollback"); throw e; }
}
let n = 0, falhas = 0;
async function t(nome, fn) { n++; try { await fn(); console.log("ok    ", nome); } catch (e) { falhas++; console.log("FALHOU", nome, "→", e.message); } }
const igual = (a, b, msg = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const verdade = (c, msg) => { if (!c) throw new Error(msg); };
const um = async (sql, p = []) => (await db.query(sql, p)).rows[0];
async function falha(p, trecho) {
  try { await p; } catch (e) { if (!e.message.includes(trecho)) throw new Error(`erro diferente: ${e.message}`); return; }
  throw new Error("deveria ter recusado: " + trecho);
}
const avisos = async (quem, trecho) => (await um("select count(*)::int c from notificacoes n join membros m on m.user_id = n.para where m.email = $1 and n.texto like $2",
  [quem.email, `%${trecho}%`])).c;

await rpc(admin, "entrar");
await db.query("update membros set papel_bloqueios = 'moderador' where email = $1", [admin.email]);
await db.query("insert into membros (email, nome, papel, papel_bloqueios) values ($1, $2, 'monitorador', 'monitorador') on conflict do nothing", [ana.email, ana.nome]);
await db.query("insert into membros (email, nome, papel, papel_bloqueios) values ($1, $2, 'suporte', 'suporte') on conflict do nothing", [sol.email, sol.nome]);
for (const p of [ana, sol]) await rpc(p, "entrar");
await db.query("insert into cidades (nome) values ('LAGARTO - SE'), ('ITABAIANA - SE') on conflict do nothing");
await db.query("update cidades set responsavel_email = $1 where nome = 'LAGARTO - SE'", [ana.email]);
const idSol = (await um("select user_id from membros where email = $1", [sol.email])).user_id;

const cad = async (id, cidade, dias) => (await um(`insert into cadastros (id_app, nome, cidade, status, enviado_por, status_desde)
  values ($1, 'Fulano Teste', $2, 'aguardando_contato', $3, now() - $4 * interval '1 day') returning id`, [id, cidade, idSol, dias])).id;

let c8, c3, c9;
await t("nova tentativa: 7 dias depois da reprovação marca e avisa o responsável da cidade uma vez", async () => {
  c8 = await cad("nt0008", "LAGARTO - SE", 8);
  c3 = await cad("nt0003", "LAGARTO - SE", 3);
  igual(await rpc(sol, "verificar_novas_tentativas"), 1, "só o de 8 dias");
  verdade((await um("select nova_tentativa_em from cadastros where id = $1", [c8])).nova_tentativa_em, "marcado");
  verdade(!(await um("select nova_tentativa_em from cadastros where id = $1", [c3])).nova_tentativa_em, "o de 3 dias não");
  igual(await avisos(ana, "completou 7 dias em nova tentativa"), 1, "aviso ao responsável");
  igual(await avisos(admin, "completou 7 dias"), 0, "o moderador não recebe quando há responsável");
  igual(await rpc(sol, "verificar_novas_tentativas"), 0, "não repete");
  igual(await avisos(ana, "completou 7 dias"), 1, "um aviso só");
});

await t("nova tentativa em cidade sem responsável: avisa os moderadores", async () => {
  c9 = await cad("nt0009", "ITABAIANA - SE", 9);
  igual(await rpc(ana, "verificar_novas_tentativas"), 1);
  igual(await avisos(admin, "completou 7 dias"), 1, "moderador");
});

await t("reenviar tira a marca de nova tentativa", async () => {
  await rpc(sol, "reenviar_cadastro", { p_cadastro: c8, p_texto: "Mandou os documentos" });
  const r = await um("select status, nova_tentativa_em from cadastros where id = $1", [c8]);
  igual(r.status, "aguardando_analise");
  verdade(!r.nova_tentativa_em, "marca limpa");
});

await t("quem_e traz status_desde, nova_tentativa_em e tem_entrega", async () => {
  const q = await rpc(sol, "quem_e", { p_id_app: "nt0009" });
  verdade(q.cadastro.status_desde && q.cadastro.nova_tentativa_em, "datas do cadastro");
  igual(q.tem_entrega, false, "sem entrega");
  await db.query("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos) values (current_date - 2, 'ITABAIANA - SE', 'nt0009', 'NT0009', 'Fulano', 3)");
  igual((await rpc(sol, "quem_e", { p_id_app: "nt0009" })).tem_entrega, true, "com entrega no Tableau");
});

await t("aviso geral: até 24 horas, não mais", async () => {
  const a = await rpc(sol, "criar_aviso_geral", { p_texto: "Sistema lento hoje", p_horas: 24 });
  verdade(a.id, "criado com 24 h");
  await falha(rpc(sol, "criar_aviso_geral", { p_texto: "Demais", p_horas: 25 }), "24 horas");
});

const loja = (cidade, nome, dia) => db.query("insert into pedidos_resumo (dia, hora, cidade, loja, pedidos) values ($1, 12, $2, $3, 4)", [dia, cidade, nome]);
const diaAtras = async (d) => (await um("select (public.hoje_brasilia() - $1::int)::text d", [d])).d;

await t("primeiro pedido do parceiro: notícia e aviso a quem ativou e ao responsável, uma vez só", async () => {
  await rpc(sol, "registrar_parceiro", { p_estabelecimento: "Pizzaria do Zé", p_cidade: "LAGARTO - SE", p_observacao: null });
  await rpc(sol, "registrar_parceiro", { p_estabelecimento: "Mercado Antigo", p_cidade: "LAGARTO - SE", p_observacao: null });
  await db.query("update parceiros set criado_em = now() - interval '20 days' where estabelecimento = 'Mercado Antigo'");
  await loja("LAGARTO - SE", "PIZZARIA DO ZÉ", await diaAtras(0));
  await loja("LAGARTO - SE", "Mercado Antigo", await diaAtras(30));    // já chamava antes de ser ativado
  igual(await rpc(sol, "verificar_primeiros_pedidos"), 2, "os dois marcados");
  igual(await avisos(sol, "Pizzaria do Zé recebeu o primeiro pedido"), 1, "quem ativou");
  igual(await avisos(ana, "Pizzaria do Zé recebeu o primeiro pedido"), 1, "responsável");
  igual(await avisos(sol, "Mercado Antigo recebeu"), 0, "quem já chamava antes não vira notícia");
  const s = await rpc(ana, "parceiros_semana");
  igual(s.primeiros.map((p) => p.estabelecimento), ["Pizzaria do Zé"], "notícia");
  igual(await rpc(sol, "verificar_primeiros_pedidos"), 0, "sem envio novo, nada");
  await loja("LAGARTO - SE", "Pizzaria do Zé", await diaAtras(-1));
  await rpc(sol, "verificar_primeiros_pedidos");
  igual(await avisos(sol, "Pizzaria do Zé recebeu"), 1, "não avisa de novo");
});

await t("parceiro ativado sem pedido não vira notícia até chamar", async () => {
  await rpc(sol, "registrar_parceiro", { p_estabelecimento: "Lanche Novo", p_cidade: "LAGARTO - SE", p_observacao: null });
  await rpc(sol, "verificar_primeiros_pedidos");
  verdade(!(await rpc(ana, "parceiros_semana")).primeiros.some((p) => p.estabelecimento === "Lanche Novo"), "sem pedido");
  await db.query("insert into pedidos_dia (dia, cidade, pedidos) values (public.hoje_brasilia(), 'LAGARTO - SE', 9) on conflict do nothing");
  await loja("LAGARTO - SE", "LANCHE NOVO", await diaAtras(0));
  await rpc(sol, "verificar_primeiros_pedidos");
  verdade((await rpc(ana, "parceiros_semana")).primeiros.some((p) => p.estabelecimento === "Lanche Novo"), "agora com pedido");
});

await db.end();
console.log(`\n${n - falhas}/${n} testes passaram`);
if (falhas) process.exit(1);
