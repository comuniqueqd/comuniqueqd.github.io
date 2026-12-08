// Testes da 0.1.8 "Tempo de um estabelecimento" (supabase/v0.1.8-tempo-estabelecimento.sql).
// Carrega TODAS as migrações, como o banco de verdade. Dados fictícios direto em pedidos_resumo.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node estabelecimento.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
await db.query(readFileSync(new URL("../supabase/v0.1.8-tempo-estabelecimento.sql", import.meta.url), "utf8"));   // pode rodar de novo
await liberarParaTestes(db);

const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes");
const sup = pessoa("suporte.est@x.com", "Suporte Est");
const fora = pessoa("ativ.est@x.com", "So Ativacao");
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
const D = dia(1), S1 = dia(8), S2 = dia(15), OUTRO = dia(3);
const ins = (d, hora, cid, loja, ped, atr, tot, prep, esp, atl = 0) => db.query(
  `insert into pedidos_resumo (dia, hora, cidade, loja, pedidos, atraso, n_total, soma_total, n_preparo, soma_preparo, n_espera, soma_espera, at_loja, atraso_min)
   values ($1, $2, $3, $4, $5::int, $6, $5::int, $5::int * $7::numeric, $5::int, $5::int * $8::numeric, $5::int, $5::int * $9::numeric, $10, 30)`, [d, hora, cid, loja, ped, atr, tot, prep, esp, atl]);
await ins(D, 19, "LAGARTO - SE", "Pizzaria Teste", 10, 6, 50, 25, 14, 4);
await ins(D, 12, "LAGARTO - SE", "Pizzaria Teste", 10, 0, 30, 15, 6);
await ins(D, 12, "LAGARTO - SE", "Outra Loja", 20, 0, 20, 10, 4);
await ins(S1, 19, "LAGARTO - SE", "Pizzaria Teste", 10, 1, 30, 15, 5);   // mesmo dia da semana antes
await ins(S2, 19, "LAGARTO - SE", "Pizzaria Teste", 10, 1, 30, 15, 5);
await ins(OUTRO, 20, "LAGARTO - SE", "Pizzaria Teste", 5, 0, 25, 12, 4);   // outro dia da semana: não entra na comparação
await ins(D, 19, "FORA - XX", "Loja Fora", 5, 0, 20, 10, 3);

await t("só quem tem papel nas restrições", async () => {
  await falha(rpc(fora, "lojas_estabelecimento", { p_cidade: "LAGARTO - SE" }), "");
  await falha(rpc(fora, "tempo_estabelecimento", { p_cidade: "LAGARTO - SE", p_loja: "Pizzaria Teste" }), "");
});
await t("lista as lojas da cidade e de todas (sem cidade fora da Regras de equipe), as maiores primeiro", async () => {
  const r = await rpc(sup, "lojas_estabelecimento", { p_cidade: "*" });
  igual(r.map((x) => x.loja), ["Pizzaria Teste", "Outra Loja"]);
  igual(r[0].pedidos, 45);
  const c = await rpc(sup, "lojas_estabelecimento", { p_cidade: "LAGARTO - SE" });
  igual(c.length, 2);
});
await t("o dia: tempo médio ponderado, preparo, espera, atrasos e horas", async () => {
  const r = await rpc(sup, "tempo_estabelecimento", { p_cidade: "LAGARTO - SE", p_loja: "Pizzaria Teste", p_dia: D });
  igual([r.pedidos, r.atraso, Number(r.total), Number(r.preparo), Number(r.espera)], [20, 6, 40, 20, 10]);
  igual(r.horas.map((h) => [h.hora, Number(h.total)]), [[12, 30], [19, 50]]);
  igual(r.causas.loja, 4);
});
await t("compara com o mesmo dia da semana nas 4 semanas antes e com a cidade no dia", async () => {
  const r = await rpc(admin, "tempo_estabelecimento", { p_cidade: "LAGARTO - SE", p_loja: "Pizzaria Teste", p_dia: D });
  igual([r.antes.dias, r.antes.pedidos, Number(r.antes.total)], [2, 20, 30]);
  igual([r.cidade_dia.pedidos, Number(r.cidade_dia.total)], [40, 30]);
});
await t("sem dia = o último com pedidos; lista os dias com dados", async () => {
  const r = await rpc(sup, "tempo_estabelecimento", { p_cidade: "LAGARTO - SE", p_loja: "Pizzaria Teste" });
  igual(r.dia, D);
  igual(r.dias, [D, OUTRO, S1, S2]);
});
await t("cidade fora da Regras de equipe é recusada; loja sem dados = vazio", async () => {
  await falha(rpc(sup, "tempo_estabelecimento", { p_cidade: "FORA - XX", p_loja: "Loja Fora" }), "Escolha um estabelecimento");
  const r = await rpc(sup, "tempo_estabelecimento", { p_cidade: "LAGARTO - SE", p_loja: "Não Existe" });
  igual(r.vazio, true);
});

await db.end();
console.log(`\n${n - falhas}/${n} ok`);
if (falhas) process.exit(1);
