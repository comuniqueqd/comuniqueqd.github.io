// Testes da 0.1.3 "Restrição preventiva" (supabase/v0.1.3-restricao-preventiva.sql).
// Carrega TODAS as migrações, como o banco de verdade.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node preventiva.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
for (let i = 0; i < 2; i++) for (const f of ["v0.1.3-restricao-preventiva", "v0.1.7-preventiva-para-todos", "v0.8.2-resolver-preventiva"])
  await db.query(readFileSync(new URL(`../supabase/${f}.sql`, import.meta.url), "utf8"));   // pode rodar de novo (a 0.1.3 exige a 0.1.7 depois)
await liberarParaTestes(db);

const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes");
const mon = pessoa("jo.monitora@x.com", "Joana Monitora Silva");
const sup = pessoa("suporte.prev@x.com", "Suporte Prev");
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
await rpc(mon, "entrar"); await rpc(sup, "entrar");
await db.query("insert into cidades (nome) values ('LAGARTO - SE'), ('ITABAIANA - SE') on conflict do nothing");
await db.query("update cidades set responsavel_email = $1, gestao = 'quero' where nome = 'LAGARTO - SE'", [mon.email]);
await db.query("update cidades set responsavel_email = null where nome = 'ITABAIANA - SE'");
const atraso = (await um("select id from infracoes where nome = 'Atraso na Coleta ou na Entrega Sem Justificativa'")).id;
await db.query("update infracoes set horas_1a = 1, horas_2a = 24, fator = 1.30, janela_dias = 60 where id = $1", [atraso]);
await rpc(admin, "cadastrar_entregador", { p_id_app: "prev0001", p_nome: "Carlos Preventivo", p_cidade: "LAGARTO - SE", p_comentario: null });
await rpc(admin, "cadastrar_entregador", { p_id_app: "prev0002", p_nome: "Bia Sem Responsavel", p_cidade: "ITABAIANA - SE", p_comentario: null });

let id;
await t("cidade sem responsável: recusa", async () => {
  await falha(rpc(mon, "registrar_restricao_preventiva", { p_id_app: "prev0002" }), "ainda não tem responsável");
});
await t("registra sem horas e sem prazo, 1ª ocorrência de atraso, com o responsável e o telefone", async () => {
  const r = await rpc(admin, "registrar_restricao_preventiva", { p_id_app: "PREV0001", p_observacao: "9 atrasos em 41 entregas" });
  id = r.id;
  igual([r.ocorrencia, r.cidade, r.responsavel.nome, r.responsavel.telefone], [1, "LAGARTO - SE", "Joana", "+55 00 90000-0000"]);
  const b = await um("select preventiva, fim, horas::float h, infracao_id, situacao_bloqueio(b) s from bloqueios b where id = $1", [id]);
  igual([b.preventiva, b.fim, b.h, b.infracao_id, b.s], [true, null, 0, atraso, "bloqueado"]);
  const tr = await um("select tipo, status, responsavel_email from tarefas where bloqueio_id = $1", [id]);
  igual([tr.tipo, tr.status, tr.responsavel_email], ["tratativa", "pendente", mon.email], "tratativa para o responsável");
});
await t("aparece em Com restrição agora para o suporte, marcada como preventiva", async () => {
  const l = await rpc(sup, "listar_bloqueios", { p_escopo: "ativos" });
  const b = l.find((x) => x.id === id);
  verdade(b, "não apareceu");
  igual([b.preventiva, b.situacao, b.responsavel.nome], [true, "bloqueado", "Joana"]);
});
await t("não registra outra com restrição ativa", async () => {
  await falha(rpc(mon, "registrar_restricao_preventiva", { p_id_app: "prev0001" }), "já está com uma restrição");
});
await t("o aviso de Registros diz restrição preventiva", async () => {
  const a = await um(`select texto from notificacoes where texto like '%preventiva%' and para = (select user_id from membros where email = '${mon.email}') order by criada_em desc limit 1`);
  verdade(a && /registrou uma restrição preventiva/.test(a.texto), "aviso: " + a?.texto);
});
await t("liberar pede o que foi conversado (0.8.2: o suporte também libera a preventiva, teste no fim)", async () => {
  await falha(rpc(mon, "liberar_bloqueio", { p_bloqueio: id, p_motivo: " " }), "Escreva o que foi conversado");
  await rpc(mon, "liberar_bloqueio", { p_bloqueio: id, p_motivo: "Falou comigo; vai aceitar pedidos mais perto." });
  igual((await um("select situacao_bloqueio(b) s from bloqueios b where id = $1", [id])).s, "liberado_antes");
  igual((await um("select status, nota from tarefas where bloqueio_id = $1", [id])), { status: "concluida", nota: "Falou comigo; vai aceitar pedidos mais perto." }, "liberar resolve a tratativa");
});
let id3;
await t("0.1.7: o suporte registra; a tratativa vai para o responsável e aparece na lista dele", async () => {
  await rpc(admin, "cadastrar_entregador", { p_id_app: "prev0003", p_nome: "Davi Suporte", p_cidade: "LAGARTO - SE", p_comentario: null });
  const r = await rpc(sup, "registrar_restricao_preventiva", { p_id_app: "prev0003", p_observacao: "Atrasos seguidos" });
  id3 = r.id;
  const l = await rpc(mon, "listar_tarefas", { p_status: "pendente", p_minhas: true });
  verdade(l.some((x) => x.bloqueio?.id === id3 || x.bloqueio_id === id3), "a tratativa não chegou ao responsável");
});
await t("0.1.7: resolver a tratativa libera a preventiva (sem texto = contato feito)", async () => {
  const tr = await um("select id from tarefas where bloqueio_id = $1", [id3]);
  await falha(rpc(sup, "concluir_tratativa", { p_tarefa: tr.id }), "");
  await rpc(mon, "concluir_tratativa", { p_tarefa: tr.id, p_nota: null });
  const b = await um("select situacao_bloqueio(b) s, motivo_liberacao m from bloqueios b where id = $1", [id3]);
  igual([b.s, b.m], ["liberado_antes", "Contato feito com o responsável."]);
  igual((await um("select status from tarefas where id = $1", [tr.id])).status, "concluida");
});
await t("a próxima restrição por atraso conta a preventiva: 2ª vez, 24 h", async () => {
  await db.query("update bloqueios set inicio = inicio - interval '1 day' where id = $1", [id]);
  const r = await rpc(mon, "registrar_bloqueio_agravante", { p_id_app: "prev0001", p_nome: null, p_cidade: null, p_infracao: atraso });
  igual([r.ocorrencia, Number(r.horas)], [2, 24]);
});
await t("mensagens: contato no fim e o modelo da preventiva", async () => {
  const m = (await db.query("select chave, texto from modelos_mensagem where chave in ('restricao','encerramento','leve','restricao_preventiva')")).rows;
  const k = Object.fromEntries(m.map((x) => [x.chave, x.texto]));
  for (const c of ["restricao", "encerramento", "leve"]) verdade(k[c].includes("{contato_final}"), c + " sem {contato_final}");
  verdade(k.restricao_preventiva.includes("{responsavel}") && k.restricao_preventiva.includes("{contato_responsavel}"), "preventiva sem contato");
  verdade(!/bloquei/i.test(k.restricao_preventiva), "preventiva diz bloqueio");
});

await t("0.8.2: o suporte resolve a preventiva (retira a restrição e fecha a tratativa), mas não libera restrição comum", async () => {
  await rpc(admin, "cadastrar_entregador", { p_id_app: "prev0082", p_nome: "Dora Resolvida", p_cidade: "LAGARTO - SE", p_comentario: null });
  const r = await rpc(sup, "registrar_restricao_preventiva", { p_id_app: "prev0082", p_cidade: "LAGARTO - SE" });
  await falha(rpc(sup, "liberar_bloqueio", { p_bloqueio: r.bloqueio.id, p_motivo: "" }), "Escreva o que foi conversado");
  await rpc(sup, "liberar_bloqueio", { p_bloqueio: r.bloqueio.id, p_motivo: "Falou com a responsável" });
  const b = await um("select situacao_bloqueio(b) s, (select status from tarefas t where t.bloqueio_id = b.id) t from bloqueios b where id = $1", [r.bloqueio.id]);
  igual([b.s, b.t], ["liberado_antes", "concluida"]);
  await rpc(admin, "cadastrar_entregador", { p_id_app: "prev0083", p_nome: "Rui Comum", p_cidade: "LAGARTO - SE", p_comentario: null });
  const n = await rpc(admin, "registrar_bloqueio_agravante", { p_id_app: "prev0083", p_nome: null, p_cidade: null, p_infracao: atraso });
  await falha(rpc(sup, "liberar_bloqueio", { p_bloqueio: n.id, p_motivo: "tentando" }), "Seu acesso não permite");
});

console.log(`\n${n - falhas}/${n} ok`);
await db.end();
process.exit(falhas ? 1 : 0);
