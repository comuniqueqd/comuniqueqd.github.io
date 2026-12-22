// Testes da 0.11.4 "Todas as cidades" e "De onde vem" (supabase/v0.11.4-todas-as-cidades.sql).
// Carrega todas as migrações. Dados fictícios.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node todas-cidades.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
await db.query(readFileSync(new URL("../supabase/v0.11.4-todas-as-cidades.sql", import.meta.url), "utf8"));   // pode rodar de novo
await liberarParaTestes(db);

const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes");
const sup = pessoa("suporte.tod@x.com", "Suporte Est");
const fora = pessoa("ativ.tod@x.com", "So Ativacao");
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
const verdade = (v, msg) => { if (!v) throw new Error(msg); };
const [A, B, FORA] = ["LAGARTO - SE", "ITABAIANA - SE", "CIDADE DE FORA - XX"];
for (const c of [A, B]) await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [c]);
for (const x of ["pedidos_resumo", "pedidos_resumo_bairro", "pedidos_resumo_cancel", "pedidos_resumo_hora", "pedidos_dia", "metas_mes", "metas_cidade"]) await db.query(`truncate ${x}`);
const lim = (await db.query("select analise_atraso_min m from parametros_pedidos where unico")).rows[0].m;
const ate = "2026-12-20", de = "2026-12-14";   // domingo e segunda: 7 dias; o período anterior é 07 a 13/12
const soma = (d, k) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
const resumo = (dia, hora, cidade, loja, pedidos, c = {}) => db.query(`insert into pedidos_resumo (dia, hora, cidade, loja, pedidos, atraso_min, atraso, at_entregador, at_loja, at_aceite, at_rota, at_outras,
  soma_associar, n_associar, soma_total, n_total) values ($1,$2,$3,$4,$5::int,$6,$7,$8,$9,$10,$11,$12,$5::int*2,$5::int,$5::int*20,$5::int)`,
  [dia, hora, cidade, loja, pedidos, lim, Object.values(c).reduce((a, b) => a + b, 0), c.entregador || 0, c.loja || 0, c.aceite || 0, c.rota || 0, c.outras || 0]);
const cancela = (dia, hora, cidade, loja, etapa, n) => db.query("insert into pedidos_resumo_cancel (dia, hora, cidade, loja, bairro, etapa, n) values ($1,$2,$3,$4,'CENTRO',$5,$6)", [dia, hora, cidade, loja, etapa, n]);
for (let k = 0; k < 14; k++) {
  const d = soma(ate, -k), novo = k < 7;
  await resumo(d, 19, A, "Pizzaria Teste", 10, { rota: 2, loja: novo ? 3 : 1 });
  await resumo(d, 12, B, "Pizzaria Teste", 10, { entregador: 1 });       // mesmo nome de loja em outra cidade
  await resumo(d, 12, FORA, "Loja de Fora", 50, { rota: 40 });
  await cancela(d, 19, A, "Pizzaria Teste", "sem_entregador", 1);
  await cancela(d, 12, B, "Pizzaria Teste", "na_loja", novo ? 2 : 1);
  for (const [c, p] of [[A, 10], [B, 10], [FORA, 50]]) await db.query("insert into pedidos_dia (dia, cidade, pedidos, cancelados) values ($1,$2,$3,1)", [d, c, p]);
  for (const c of [A, B]) {
    await db.query("insert into pedidos_resumo_bairro (dia, cidade, bairro, pedidos, atraso, soma_associar, n_associar, soma_total, n_total, lojas) values ($1,$2,'CENTRO',10,1,20,10,200,10,$3)", [d, c, JSON.stringify({ "Pizzaria Teste": 10 })]);
    await db.query("insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, entregadores, n_associar, soma_associar) values ($1,19,$2,10,3,10,20)", [d, c]);
  }
}
await db.query("insert into metas_mes (mes, tempo_pct, canc_pct) values ('2026-12-01', 95, 3)");
await db.query("insert into metas_cidade (mes, cidade, tempo_pct) values ('2026-12-01', $1, 80)", [B]);
const P = { p_de: de, p_ate: ate }, num = Number;

await t("Todas as cidades soma só as da Regras de equipe", async () => {
  const x = await rpc(sup, "monitor_cidade", { p_cidade: "*", ...P });
  igual([x.cidade, num(x.pedidos), num(x.atraso), num(x.cancelados)], ["*", 140, 42, 21]);
  igual(x.mapa.reduce((a, c) => a + num(c.pedidos), 0), 140, "mapa");
  igual(x.cidades, [B, A]);
  const [a, b] = [await rpc(sup, "monitor_cidade", { p_cidade: A, ...P }), await rpc(sup, "monitor_cidade", { p_cidade: B, ...P })];
  igual(num(a.pedidos) + num(b.pedidos), num(x.pedidos), "soma das cidades");
  igual([a.por_cidade, a.cidade], [null, A], "com uma cidade não há quadro por cidade");
});
await t("sem datas, Todas abre nos 30 dias até o último dado", async () => {
  const x = await rpc(sup, "monitor_cidade", { p_cidade: "*" });
  igual([x.ate, x.de], [ate, soma(ate, -29)]);
});
await t("bairro e loja de mesmo nome em cidades diferentes não se misturam", async () => {
  const x = await rpc(sup, "monitor_cidade", { p_cidade: "*", ...P, p_min: 0 });
  igual(x.bairros.map((b) => [b.bairro, b.cidade, num(b.pedidos)]).sort(), [["CENTRO", B, 70], ["CENTRO", A, 70]]);
  igual(x.lojas.map((l) => [l.loja, l.cidade, num(l.atraso)]), [["Pizzaria Teste", A, 35], ["Pizzaria Teste", B, 7]]);
});
await t("Por cidade: a mais longe da meta primeiro, com a meta da cidade ou a geral", async () => {
  const p = (await rpc(sup, "monitor_cidade", { p_cidade: "*", ...P })).por_cidade;
  igual(p.map((c) => [c.cidade, num(c.sla), num(c.sla_antes), num(c.meta_tempo), num(c.meta_canc)]), [[A, 50, 70, 95, 3], [B, 90, 90, 80, 3]]);
  igual(num(p[1].canc_pct), 16.7, "14 cancelados em 84");
});
await t("motivos, dias, mês anterior e associar também aceitam Todas", async () => {
  const c = await rpc(sup, "monitor_cidade_causas", { p_cidade: "*", ...P });
  igual([num(c.atraso), num(c.pedidos_geral), c.causas[0].causa], [42, 140, "loja"]);
  const d = await rpc(sup, "monitor_cidade_dias", { p_cidade: "*", ...P, p_dow: 0, p_hora: 19 });
  igual(d.map((x) => [x.dia, num(x.pedidos), num(x.pedidos_dia), num(x.cancelados)]), [[ate, 10, 20, 1]]);
  igual((await rpc(sup, "monitor_cidade_mapa_mes", { p_cidade: "*", ...P })).mapa, []);
  const s = await rpc(sup, "cidade_associar", { p_cidade: "*", ...P });
  igual([num(s.celulas[0].pedidos), num(s.celulas[0].entregadores), num(s.celulas[0].assoc)], [20, 6, 2], "entregadores das duas cidades somados");
});
await t("De onde vem: uma linha por cidade, e as somas batem com os motivos", async () => {
  const o = await rpc(sup, "monitor_cidade_origens", { p_cidade: "*", ...P });
  igual(o.linhas.map((l) => [l.nome, l.at, l.ca]), [[A, { loja: 21, rota: 14 }, { sem_entregador: 7 }], [B, { entregador: 7 }, { na_loja: 14 }]]);
  igual([num(o.atraso), num(o.cancelados), o.comparavel], [42, 21, true]);
});
await t("o que mais subiu compara com o período anterior", async () => {
  const o = await rpc(sup, "monitor_cidade_origens", { p_cidade: "*", ...P });
  igual(o.subiu.at, { n: 21, nome: A, antes: 7, chave: "loja", cidade: A });
  igual(o.subiu.ca, { n: 14, nome: B, antes: 7, chave: "na_loja", cidade: B });
  const sem = await rpc(sup, "monitor_cidade_origens", { p_cidade: "*", p_de: soma(ate, -13), p_ate: ate });
  igual([sem.comparavel, sem.subiu], [false, {}], "sem dados antes, não inventa a comparação");
});
await t("um horário do mapa filtra as faixas", async () => {
  const o = await rpc(sup, "monitor_cidade_origens", { p_cidade: "*", ...P, p_dow: 0, p_hora: 19 });
  igual(o.linhas.map((l) => [l.nome, l.at, l.ca]), [[A, { loja: 3, rota: 2 }, { sem_entregador: 1 }]]);
});
await t("com uma cidade, as linhas são os parceiros e o resto vira outros", async () => {
  for (let i = 1; i <= 9; i++) await resumo(ate, 20, A, "Loja " + i, 5, { rota: 1 });
  const o = await rpc(sup, "monitor_cidade_origens", { p_cidade: A, ...P });
  igual(o.linhas.map((l) => [l.nome, l.outras, num(l.quantas)]), [["Pizzaria Teste", false, 1], ["Loja 1", false, 1], ["Loja 2", false, 1], ["Loja 3", false, 1], ["Loja 4", false, 1], ["Loja 5", false, 1], ["Loja 6", false, 1], [null, true, 3]]);
  igual(o.linhas.reduce((a, l) => a + Object.values(l.at).reduce((p, q) => p + num(q), 0), 0), num(o.atraso), "nada se perde");
});
await t("cidade de fora não traz nada; quem não tem o módulo não abre", async () => {
  igual((await rpc(sup, "monitor_cidade", { p_cidade: FORA })).vazio, true);
  igual(await rpc(sup, "monitor_cidade_origens", { p_cidade: FORA, ...P }), null);
  await falha(rpc(fora, "monitor_cidade_origens", { p_cidade: "*", ...P }), "acesso");
  await falha(rpc(sup, "cidades_do_filtro", { p_cidade: "*" }), "permission denied");
});

console.log(`\n${n - falhas} de ${n} testes passaram.`);
await db.end();
process.exit(falhas ? 1 : 0);
