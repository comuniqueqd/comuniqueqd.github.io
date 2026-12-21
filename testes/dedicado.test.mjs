// Testes da 0.10.1 "Entregador dedicado" (supabase/v0.10.1-entregador-dedicado.sql).
// Carrega todas as migrações. Dados fictícios.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node dedicado.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
await db.query(readFileSync(new URL("../supabase/v0.10.1-entregador-dedicado.sql", import.meta.url), "utf8"));   // pode rodar de novo
await liberarParaTestes(db);

const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes");
const sup = pessoa("suporte.ded@x.com", "Suporte Est");
const fora = pessoa("ativ.ded@x.com", "So Ativacao");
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
const L = "LAGARTO - SE";
await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [L]);
await db.query("delete from entregadores_dedicados");
const hoje = (await db.query("select public.hoje_brasilia() d")).rows[0].d.toISOString().slice(0, 10);
const soma = (d, k) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
const ontem = soma(hoje, -1), dowOntem = new Date(ontem + "T12:00:00Z").getUTCDay();
const turnos = JSON.stringify([{ de: 18, ate: 22 }, { de: 11, ate: 15 }]);

await t("suporte não dedica", () => falha(rpc(sup, "dedicar_entregador", { p_id_app: "ded1", p_cidade: L, p_dias: [1], p_turnos: turnos }), "acesso"));
await t("sem dia ou horário recusa", async () => {
  await falha(rpc(admin, "dedicar_entregador", { p_id_app: "ded1", p_cidade: L, p_dias: [], p_turnos: turnos }), "dia da semana");
  await falha(rpc(admin, "dedicar_entregador", { p_id_app: "ded1", p_cidade: L, p_dias: [1], p_turnos: JSON.stringify([{ de: 15, ate: 11 }]) }), "Horário inválido");
  await falha(rpc(admin, "dedicar_entregador", { p_id_app: "ded1", p_cidade: L, p_dias: [1], p_turnos: JSON.stringify([{ de: 11, ate: 15 }, { de: 14, ate: 18 }]) }), "sobrepor");
});
await t("dedica com os turnos em ordem; ajustar não cria outro", async () => {
  const r = await rpc(admin, "dedicar_entregador", { p_id_app: " DED1 ", p_cidade: L, p_dias: [dowOntem, (dowOntem + 1) % 7], p_turnos: turnos, p_valor: 450, p_desde: soma(hoje, -3) });
  igual(r.id_app, "ded1"); igual(r.turnos, [{ de: 11, ate: 15 }, { de: 18, ate: 22 }]); igual(Number(r.valor_semanal), 450);
  await rpc(admin, "dedicar_entregador", { p_id_app: "ded1", p_cidade: L, p_dias: [dowOntem, (dowOntem + 1) % 7], p_turnos: turnos, p_valor: 500 });
  igual((await db.query("select count(*)::int n from entregadores_dedicados")).rows[0].n, 1);
});
await t("ficha: valor só para quem planeja", async () => {
  igual(Number((await rpc(admin, "dedicado_do_entregador", { p_id_app: "ded1" })).dedicado.valor_semanal), 500);
  const s = await rpc(sup, "dedicado_do_entregador", { p_id_app: "ded1" });
  igual(s.pode, false); igual(s.dedicado.valor_semanal, null);
  await falha(rpc(fora, "dedicado_do_entregador", { p_id_app: "ded1" }), "módulo");
});
await t("dias: aparece só nos dias da semana combinados", async () => {
  const r = await rpc(sup, "dedicados_dias", { p_cidade: L, p_de: ontem, p_ate: soma(ontem, 6) });
  igual(r.dedicados.length, 1); igual(r.dedicados[0].valor_semanal, null);
  igual(r.dias.map((d) => d.ids.length), [1, 1, 0, 0, 0, 0, 0]);
  igual((await rpc(sup, "dedicados_dias", { p_cidade: "*", p_de: ontem, p_ate: ontem })).dias[0].ids, ["ded1"]);
});
await t("como foram: entregas, horas livres e cancelados no horário", async () => {
  for (const tb of ["pedidos_resumo_entregador_hora", "pedidos_resumo_hora", "pedidos_resumo_cancel"]) await db.query(`delete from ${tb} where cidade = $1`, [L]);
  await db.query("insert into pedidos_resumo_hora (dia, hora, cidade, pedidos) values ($1, 12, $2, 10)", [ontem, L]);
  for (const [h, n] of [[11, 2], [12, 1], [19, 3], [9, 1]]) await db.query("insert into pedidos_resumo_entregador_hora (dia, cidade, hora, chave, entregador_id, nome, pedidos) values ($1, $2, $3, 'DED1', 'DED1', 'Fulano', $4)", [ontem, L, h, n]);
  await db.query("insert into pedidos_resumo_cancel (dia, hora, cidade, loja, bairro, etapa, n) values ($1, 20, $2, 'Loja', 'CENTRO', 'sem_entregador', 2), ($1, 8, $2, 'Loja', 'CENTRO', 'sem_entregador', 5)", [ontem, L]);
  const r = await rpc(admin, "como_foram_dedicados", { p_cidade: L, p_de: soma(hoje, -3), p_ate: hoje });
  const d = r.dias.find((x) => x.dia === ontem).dedicados[0];
  igual([d.total_horas, d.cobertas, d.livres, d.dentro, d.fora, d.cancelados, d.situacao], [8, 3, 5, 6, 1, 2, "parte"]);
  igual(d.cancelados_horas, { 20: 2 });
  igual(r.dias.some((x) => x.dia === hoje), false, "hoje não entra");
  igual((await rpc(sup, "como_foram_dedicados", { p_cidade: L, p_de: ontem, p_ate: ontem })).dias[0].dedicados[0].valor_semanal, null);
});
await t("encerrar: some dos dias seguintes", async () => {
  await falha(rpc(sup, "encerrar_dedicado", { p_id_app: "ded1" }), "acesso");
  await rpc(admin, "encerrar_dedicado", { p_id_app: "ded1", p_motivo: "saiu" });
  igual((await rpc(sup, "dedicados_dias", { p_cidade: L, p_de: hoje, p_ate: soma(hoje, 6) })).dedicados, []);
  igual((await rpc(admin, "dedicado_do_entregador", { p_id_app: "ded1" })).dedicado, null);
  igual((await rpc(admin, "como_foram_dedicados", { p_cidade: L, p_de: ontem, p_ate: ontem })).dias.length, 1, "o passado continua");
});

console.log(`\n${n - falhas}/${n} ok`);
await db.end();
process.exit(falhas ? 1 : 0);
