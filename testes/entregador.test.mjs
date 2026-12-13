// Testes da 0.6.0 "Detalhes de um entregador" (supabase/v0.6.0-detalhes-entregador.sql).
// Carrega TODAS as migrações, como o banco de verdade. Dados fictícios direto em pedidos_resumo.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node entregador.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
await db.query(readFileSync(new URL("../supabase/v0.6.0-detalhes-entregador.sql", import.meta.url), "utf8"));   // pode rodar de novo
await liberarParaTestes(db);

const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes");
const sup = pessoa("suporte.ent6@x.com", "Suporte Est");
const fora = pessoa("ativ.ent6@x.com", "So Ativacao");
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
async function falha(p, trecho) {
  try { await p; } catch (e) { if (!e.message.includes(trecho)) throw new Error(`erro diferente: ${e.message}`); return; }
  throw new Error("deveria ter recusado: " + trecho);
}

await rpc(admin, "entrar");
await db.query("update membros set papel_bloqueios = 'moderador' where email = $1", [admin.email]);
await db.query("insert into membros (email, nome, papel, papel_bloqueios) values ($1, $2, 'suporte', 'suporte') on conflict do nothing", [sup.email, sup.nome]);
await db.query("insert into membros (email, nome, papel) values ($1, $2, 'suporte') on conflict do nothing", [fora.email, fora.nome]);
await rpc(sup, "entrar"); await rpc(fora, "entrar");
await db.query("insert into cidades (nome) values ('LAGARTO - SE') on conflict do nothing");
// os dados ficam perto de hoje para a lista (últimos 35 dias) achar as lojas
const dia = (k) => { const d = new Date(Date.now() - 3 * 3600e3); d.setUTCDate(d.getUTCDate() - k); return d.toISOString().slice(0, 10); };
const D = dia(1), D2 = dia(2), D8 = dia(8);
const L = "LAGARTO - SE";
for (const tb of ["pedidos_dia", "pedidos_resumo_entregador", "pedidos_resumo_entregador_hora", "pedidos_resumo_hora", "pedidos_resumo_entregador_loja"]) await db.query(`delete from ${tb} where cidade = $1`, [L]);
// dias com dados da cidade (31 dias)
for (let k = 1; k <= 40; k++) await db.query("insert into pedidos_dia (dia, cidade, pedidos) values ($1, $2, 100) on conflict do nothing", [dia(k), L]).catch(async () => {
  await db.query("insert into pedidos_dia (dia, cidade, pedidos, cancelados) values ($1, $2, 100, 0) on conflict do nothing", [dia(k), L]);
});
const ent = (d, chave, id, nome, ped, atr, aten, tot) => db.query(
  `insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, atraso, at_entregador, n_total, soma_total)
   values ($1, $2, $3, $4, $5, $6::int, $7, $8, $6::int, $6::int * $9::numeric)`, [d, L, chave, id, nome, ped, atr, aten, tot]);
await ent(D, "e1", "e1", "Fulano Teste", 10, 2, 1, 30);
await ent(D2, "e1", "e1", "Fulano Teste", 10, 0, 0, 20);
await ent(D, "e2", "e2", "Outro Teste", 30, 3, 0, 25);
await ent(dia(45), "e1", "e1", "Fulano Teste", 99, 99, 99, 99);   // fora do período
const hora = (d, h, chave, ped, atr) => db.query(
  `insert into pedidos_resumo_entregador_hora (dia, cidade, hora, chave, entregador_id, nome, pedidos, atraso) values ($1, $2, $3, $4, $4, 'x', $5, $6)`, [d, L, h, chave, ped, atr]);
await hora(D, 19, "e1", 8, 2); await hora(D, 20, "e1", 2, 0); await hora(D2, 19, "e1", 10, 0);
const ch = (d, h, ped) => db.query(`insert into pedidos_resumo_hora (dia, hora, cidade, pedidos) values ($1, $2, $3, $4)`, [d, h, L, ped]);
await ch(D, 12, 50); await ch(D, 19, 40); await ch(D, 20, 10);
await db.query(`insert into pedidos_resumo_entregador_loja (dia, cidade, chave, loja, pedidos, atraso, n_total, soma_total) values
  ($1, $2, 'e1', 'Pizzaria Teste', 15, 2, 15, 15 * 28), ($1, $2, 'e1', 'Outra Loja', 5, 0, 5, 5 * 20)`, [D, L]);

await t("só quem tem papel nas restrições", async () => {
  await falha(rpc(fora, "lista_entregadores_tableau", { p_cidade: L }), "");
  await falha(rpc(fora, "detalhes_entregador", { p_cidade: L, p_chave: "e1" }), "");
});
await t("lista: entregadores dos últimos 35 dias, mais entregas primeiro", async () => {
  const r = await rpc(sup, "lista_entregadores_tableau", { p_cidade: L });
  igual(r.map((x) => x.chave), ["e2", "e1"]);
  igual(r[1].pedidos, 20);
});
await t("detalhes: SLA, tempo médio, por dia, lojas e comparação com a cidade", async () => {
  const r = await rpc(sup, "detalhes_entregador", { p_cidade: L, p_chave: "e1", p_dias: 30 });
  igual([r.nome, r.pedidos, r.atraso, r.at_entregador, r.dias, Number(r.total)], ["Fulano Teste", 20, 2, 1, 2, 25]);
  igual(r.ate, D);
  igual(r.por_dia.map((x) => [x.dia, x.pedidos, Number(x.total)]), [[D, 10, 30], [D2, 10, 20]]);
  igual(r.lojas.map((x) => [x.loja, x.pedidos, Number(x.total)]), [["Pizzaria Teste", 15, 28], ["Outra Loja", 5, 20]]);
  igual(r.cidade_periodo.pedidos, 50);
});
await t("horas: as dele e a parte da cidade (onde ele não roda fica com 0)", async () => {
  const r = await rpc(sup, "detalhes_entregador", { p_cidade: L, p_chave: "e1", p_dias: 30 });
  igual(r.horas.map((h) => [h.hora, h.pedidos, h.dias, Number(h.cidade_pct)]), [[12, 0, 0, 50], [19, 18, 2, 40], [20, 2, 1, 10]]);
});
await t("semana: dias em que rodou de quantos possíveis; 7 dias = só a última semana", async () => {
  const r = await rpc(sup, "detalhes_entregador", { p_cidade: L, p_chave: "e1", p_dias: 30 });
  igual(r.semana.reduce((s, x) => s + x.possiveis, 0), 30);
  igual(r.semana.reduce((s, x) => s + x.rodou, 0), 2);
  const s = await rpc(sup, "detalhes_entregador", { p_cidade: L, p_chave: "e1", p_dias: 7 });
  igual([s.dias_periodo, s.semana.reduce((a, x) => a + x.possiveis, 0)], [7, 7]);
});
await t("cidade fora da Regras de equipe é recusada", async () => {
  await falha(rpc(sup, "detalhes_entregador", { p_cidade: "FORA - XX", p_chave: "e1" }), "Escolha um entregador");
});

await db.end();
console.log(`\n${n - falhas}/${n} ok`);
if (falhas) process.exit(1);
