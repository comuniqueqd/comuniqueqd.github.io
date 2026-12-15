// Testes da 0.8.1 "O entregador ainda não sabe" (supabase/v0.8.1-entregador-nao-sabe.sql).
// Carrega TODAS as migrações, como o banco de verdade.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node sigilo.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
for (let i = 0; i < 2; i++) for (const f of ["v0.8.1-entregador-nao-sabe"])
  await db.query(readFileSync(new URL(`../supabase/${f}.sql`, import.meta.url), "utf8"));   // pode rodar de novo
await liberarParaTestes(db);

const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes");
const mon = pessoa("jo.monitora@x.com", "Joana Monitora Silva");
const sup = pessoa("suporte.prev@x.com", "Suporte Prev");
const sup2 = pessoa("suporte.dois@x.com", "Suporte Dois");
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

await rpc(admin, "entrar");
await db.query("update membros set papel_bloqueios = 'moderador' where email = $1", [admin.email]);
await db.query("insert into membros (email, nome, papel, papel_bloqueios, telefone) values ($1, $2, 'monitorador', 'monitorador', '+55 00 90000-0000') on conflict do nothing", [mon.email, mon.nome]);
await db.query("insert into membros (email, nome, papel, papel_bloqueios) values ($1, $2, 'suporte', 'suporte') on conflict do nothing", [sup.email, sup.nome]);
await db.query("insert into membros (email, nome, papel, papel_bloqueios) values ($1, $2, 'suporte', 'suporte') on conflict do nothing", [sup2.email, sup2.nome]);
await rpc(mon, "entrar"); await rpc(sup, "entrar"); await rpc(sup2, "entrar");
await db.query("insert into cidades (nome) values ('LAGARTO - SE'), ('ITABAIANA - SE') on conflict do nothing");
await db.query("update cidades set responsavel_email = $1, gestao = 'quero' where nome = 'LAGARTO - SE'", [mon.email]);
await db.query("update cidades set responsavel_email = null where nome = 'ITABAIANA - SE'");
const atraso = (await um("select id from infracoes where nome = 'Atraso na Coleta ou na Entrega Sem Justificativa'")).id;
await db.query("update infracoes set horas_1a = 1, horas_2a = 24, fator = 1.30, janela_dias = 60 where id = $1", [atraso]);
await rpc(admin, "cadastrar_entregador", { p_id_app: "prev0001", p_nome: "Carlos Preventivo", p_cidade: "LAGARTO - SE", p_comentario: null });
await rpc(admin, "cadastrar_entregador", { p_id_app: "prev0002", p_nome: "Bia Sem Responsavel", p_cidade: "ITABAIANA - SE", p_comentario: null });


const r = await rpc(sup, "registrar_bloqueio_agravante", { p_id_app: "prev0001", p_nome: null, p_cidade: null, p_infracao: atraso, p_observacao: "Aguardar o responsável falar com ele" });
const bid = r.bloqueio?.id || r.id;
await t("restrição nova começa sem a marca", async () => {
  verdade(bid, "registrou");
  igual((await um("select sigilo from bloqueios where id = $1", [bid])).sigilo, false);
});
await t("suporte marca; a restrição devolve a marca, quem marcou e a observação", async () => {
  const b = await rpc(sup, "marcar_sigilo_restricao", { p_bloqueio: bid, p_marcar: true });
  igual([b.sigilo, b.sigilo_por_nome, b.observacao, b.pode_tirar_sigilo], [true, "Suporte Prev", "Aguardar o responsável falar com ele", true]);
  igual((await um("select count(*)::int n from eventos_bloqueio where bloqueio_id = $1 and tipo = 'sigilo_marcado'", [bid])).n, 1, "fica no histórico");
});
await t("marcar de novo não grava outro evento", async () => {
  await rpc(sup2, "marcar_sigilo_restricao", { p_bloqueio: bid, p_marcar: true });
  igual((await um("select count(*)::int n from eventos_bloqueio where bloqueio_id = $1 and tipo = 'sigilo_marcado'", [bid])).n, 1);
});
await t("outro suporte não desmarca (e vê que não pode)", async () => {
  const lista = await rpc(sup2, "listar_bloqueios", { p_escopo: "ativos" });
  const b = (lista || []).find((x) => x.id === bid);
  igual([b?.sigilo, b?.pode_tirar_sigilo], [true, false], "a lista traz a marca");
  await falha(rpc(sup2, "marcar_sigilo_restricao", { p_bloqueio: bid, p_marcar: false }), "Só monitorador, moderador ou quem marcou");
});
await t("monitorador desmarca; o histórico guarda os dois", async () => {
  const b = await rpc(mon, "marcar_sigilo_restricao", { p_bloqueio: bid, p_marcar: false });
  igual([b.sigilo, b.sigilo_por_nome], [false, null]);
  igual((await um("select string_agg(tipo, ',' order by em, tipo) t from eventos_bloqueio where bloqueio_id = $1 and tipo like 'sigilo%'", [bid])).t, "sigilo_marcado,sigilo_desmarcado");
});
await t("quem marcou desmarca", async () => {
  await rpc(sup2, "marcar_sigilo_restricao", { p_bloqueio: bid, p_marcar: true });
  igual((await rpc(sup2, "marcar_sigilo_restricao", { p_bloqueio: bid, p_marcar: false })).sigilo, false);
});
await t("aviso de Registros diz o que aconteceu, sem o código", async () => {
  await rpc(sup, "marcar_sigilo_restricao", { p_bloqueio: bid, p_marcar: true });
  const a = await um("select texto from notificacoes where texto like '%ainda não pode saber%' order by criada_em desc limit 1");
  verdade(a?.texto, "gerou o aviso");
  verdade(!a.texto.includes("prev0001"), "sem o código: " + a.texto);
});
await t("sem papel nas restrições: recusa", async () => {
  const fora = pessoa("fora@x.com", "Fora");
  await db.query("insert into membros (email, nome, papel) values ($1, $2, 'suporte') on conflict do nothing", [fora.email, fora.nome]);
  await rpc(fora, "entrar");
  await falha(rpc(fora, "marcar_sigilo_restricao", { p_bloqueio: bid, p_marcar: false }), "");
});

await db.end();
console.log(`\n${n - falhas}/${n} testes passaram`);
process.exit(falhas ? 1 : 0);
