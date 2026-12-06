// Testes da 0.1.0 "Cole o ID e pronto" (supabase/v0.1.0-cole-o-id.sql), parte 1:
// COM-7 restrição só com o ID (completa pelo Tableau, avisa depois de 3 dias de dados) e
// COM-8 lançamentos (código do pedido obrigatório quando não lançado; nome e cidade podem faltar).
// Carrega TODAS as migrações, como o banco de verdade.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node atendimento.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
for (let i = 0; i < 2; i++) await db.query(readFileSync(new URL("../supabase/v0.1.0-cole-o-id.sql", import.meta.url), "utf8"));   // pode rodar de novo
await liberarParaTestes(db);

const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes");
const sup = pessoa("suporte.atend@x.com", "Suporte Atendimento");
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
await db.query("insert into membros (email, nome, papel, papel_bloqueios) values ($1, $2, 'suporte', 'suporte') on conflict do nothing", [sup.email, sup.nome]);
await rpc(sup, "entrar");
await db.query("insert into cidades (nome) values ('LAGARTO - SE'), ('ITABAIANA - SE') on conflict do nothing");
const uSup = (await um("select user_id from membros where email = $1", [sup.email])).user_id;
const curta = (await um("select id from infracoes where ativa and not leve and pendencia is null and horas_1a < 10 order by id limit 1")).id;
const longa = (await um("select id from infracoes where ativa and not leve and pendencia is null and horas_1a >= 10 order by id limit 1")).id;
const tableau = (id, nome, cidade, dia = "current_date - 1") =>
  db.query(`insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos) values (${dia}, $2, $1, $1, $3, 4)
            on conflict do nothing`, [id, cidade, nome]);

await t("COM-7: restrição só com o ID de um entregador desconhecido grava com dados pendentes e a tarefa Completar dados", async () => {
  const r = await rpc(sup, "registrar_bloqueio_agravante", { p_id_app: "novo00001", p_nome: null, p_cidade: null, p_infracao: curta });
  igual(r.dados_pendentes, true, "pendente");
  const b = await um("select nome_entregador, cidade, dados_pendentes from bloqueios where id = $1", [r.id]);
  igual([b.nome_entregador, b.cidade, b.dados_pendentes], ["(a completar)", null, true]);
  const tf = await um("select tipo, status from tarefas where bloqueio_id = $1", [r.id]);
  igual([tf.tipo, tf.status], ["completar_dados", "pendente"]);
});

await t("COM-7: restrição longa só com o ID fica com a tratativa (sem segunda tarefa)", async () => {
  const r = await rpc(sup, "registrar_bloqueio_agravante", { p_id_app: "novo00002", p_nome: "", p_cidade: "", p_infracao: longa });
  igual(r.dados_pendentes, true);
  igual(r.tarefa, true, "tem tratativa");
  const tipos = (await db.query("select tipo from tarefas where bloqueio_id = $1", [r.id])).rows.map((x) => x.tipo);
  igual(tipos, ["tratativa"]);
});

await t("COM-7: ID conhecido pelo Tableau já entra com nome e cidade", async () => {
  await tableau("TabX0001", "Joana Tableau", "ITABAIANA - SE");
  const q = await rpc(sup, "quem_e", { p_id_app: "tabx0001" });
  igual([q.nome, q.cidade, q.fonte, q.tem_ficha], ["Joana Tableau", "ITABAIANA - SE", "tableau", false]);
  const r = await rpc(sup, "registrar_bloqueio_agravante", { p_id_app: "tabx0001", p_nome: null, p_cidade: null, p_infracao: curta });
  igual([r.dados_pendentes, r.nome, r.cidade], [false, "Joana Tableau", "ITABAIANA - SE"]);
  const f = await um("select nome, cidade from entregadores where id_app = 'tabx0001'");
  igual([f.nome, f.cidade], ["Joana Tableau", "ITABAIANA - SE"], "a ficha nasceu");
  igual((await rpc(sup, "quem_e", { p_id_app: "TABX0001" })).fonte, "ficha");
});

await t("COM-7: ID novo de verdade: quem_e sem fonte", async () => {
  const q = await rpc(sup, "quem_e", { p_id_app: "ninguem99" });
  igual([q.nome, q.cidade, q.fonte], [null, null, null]);
});

await t("COM-7: o envio do Tableau completa as restrições pendentes, fecha Completar dados e cria a ficha", async () => {
  await tableau("NOVO00001", "Carlos Depois", "LAGARTO - SE");
  await tableau("novo00002", "Rita Depois", "ITABAIANA - SE");
  const r = await um("select public.completar_pelo_tableau() r");
  verdade(r.r.restricoes >= 2, "completou: " + JSON.stringify(r.r));
  const b = await um("select nome_entregador, cidade, dados_pendentes from bloqueios where id_app = 'novo00001'");
  igual([b.nome_entregador, b.cidade, b.dados_pendentes], ["Carlos Depois", "LAGARTO - SE", false]);
  const tf = await um("select t.status, t.nota from tarefas t join bloqueios b on b.id = t.bloqueio_id where b.id_app = 'novo00001'");
  igual(tf.status, "concluida");
  verdade(tf.nota.includes("Tableau"), "nota: " + tf.nota);
  const tr = await um("select t.cidade, t.status from tarefas t join bloqueios b on b.id = t.bloqueio_id where b.id_app = 'novo00002'");
  igual([tr.cidade, tr.status], ["ITABAIANA - SE", "pendente"], "a tratativa ganhou a cidade");
  igual((await um("select nome from entregadores where id_app = 'novo00001'")).nome, "Carlos Depois", "ficha");
});

await t("COM-7: sem o ID depois de 3 dias de dados, quem registrou é avisado uma vez", async () => {
  const r = await rpc(sup, "registrar_bloqueio_agravante", { p_id_app: "sumido001", p_nome: null, p_cidade: null, p_infracao: curta });
  await db.query("update bloqueios set inicio = now() - interval '5 days' where id = $1", [r.id]);
  await db.query(`insert into pedidos_dia (dia, cidade, pedidos, cancelados) select current_date - g, 'LAGARTO - SE', 10, 0 from generate_series(1, 2) g
                  on conflict (dia, cidade) do update set pedidos = 10`);
  await db.query("select public.completar_pelo_tableau()");
  igual(Number((await um("select count(*) c from notificacoes where para = $1 and texto like '%sumido001%'", [uSup])).c), 0, "2 dias ainda não");
  await db.query("insert into pedidos_dia (dia, cidade, pedidos, cancelados) values (current_date - 3, 'LAGARTO - SE', 10, 0) on conflict (dia, cidade) do update set pedidos = 10");
  await db.query("select public.completar_pelo_tableau()");
  await db.query("select public.completar_pelo_tableau()");
  const av = (await db.query("select texto from notificacoes where para = $1 and id_app ilike 'sumido001'", [uSup])).rows;
  igual(av.length, 1, "um aviso só");
  verdade(av[0].texto.includes("3 dias"), av[0].texto);
});

await t("COM-7: nome e cidade informados continuam valendo; cidade fora da lista é recusada", async () => {
  const r = await rpc(sup, "registrar_bloqueio_agravante", { p_id_app: "mao00001", p_nome: "Nome Na Mão", p_cidade: "lagarto - se", p_infracao: curta });
  igual([r.nome, r.cidade, r.dados_pendentes], ["Nome Na Mão", "LAGARTO - SE", false]);
  await falha(rpc(sup, "registrar_bloqueio_agravante", { p_id_app: "mao00002", p_nome: null, p_cidade: "ATLANTIDA - XX", p_infracao: curta }), "cidade da lista");
});

await t("COM-7: a mensagem de restrição repetida não diz bloqueio", async () => {
  await falha(rpc(sup, "registrar_bloqueio_agravante", { p_id_app: "mao00001", p_nome: null, p_cidade: null, p_infracao: curta }), "uma restrição por esta infração");
});

const adic = (extra) => ({ p_cidade: null, p_id_app: "adic00001", p_nome: null, p_origem: "qd", p_mercado: false, p_motivo: "Distância",
  p_valor_entrega: 5, p_valor_pedido: 30, p_valor_combinado: 11, ...extra });

await t("COM-8: adicional não lançado sem o código do pedido é recusado (função e tabela)", async () => {
  await falha(rpc(sup, "registrar_adicional", adic({ p_lancado: false })), "código do pedido");
  await falha(db.query(`insert into lancamentos_financeiros (tipo, id_app, origem, valor, lancado, registrado_por, registrado_por_nome)
                        values ('adicional', 'adic00009', 'qd', 3, false, $1, 'x')`, [uSup]), "código do pedido");
});

await t("COM-8: adicional já lançado vai só com o ID, sem nome e sem cidade", async () => {
  const r = await rpc(sup, "registrar_adicional", adic({ p_lancado: true }));
  verdade(r.id, "gravou");
  const l = await um("select nome_entregador, cidade, pedido from lancamentos_financeiros where id = $1", [r.id]);
  igual([l.nome_entregador, l.cidade, l.pedido], [null, null, null]);
});

await t("COM-8: não lançado com o código grava; o Tableau completa nome e cidade depois", async () => {
  const r = await rpc(sup, "registrar_adicional", adic({ p_id_app: "adic00002", p_pedido: "AB12CD", p_lancado: false }));
  verdade(r.id, "gravou");
  await tableau("ADIC00002", "Bia Lancamento", "LAGARTO - SE");
  await db.query("select public.completar_pelo_tableau()");
  const l = await um("select nome_entregador, cidade from lancamentos_financeiros where id = $1", [r.id]);
  igual([l.nome_entregador, l.cidade], ["Bia Lancamento", "LAGARTO - SE"]);
  igual((await um("select nome from entregadores where id_app = 'adic00002'")).nome, "Bia Lancamento", "ficha");
});

await t("COM-8: ajuste de bairro não lançado também exige o código", async () => {
  await db.query("insert into bairros (cidade, nome, valor, taxa_log) values ('LAGARTO - SE', 'CENTRO', 8, 1), ('LAGARTO - SE', 'BREJO', 12, 1) on conflict do nothing");
  const a = { p_cidade: "LAGARTO - SE", p_informado: "CENTRO", p_real: "BREJO", p_id_app: "ajus00001", p_nome: null, p_origem: "qd" };
  await falha(rpc(sup, "registrar_ajuste_bairro", { ...a, p_lancado: false }), "código do pedido");
  const r = await rpc(sup, "registrar_ajuste_bairro", { ...a, p_lancado: true });
  verdade(r.id, "lançado vai sem código");
});

await t("COM-7: fechar o envio do Tableau completa sozinho (etapa limpar)", async () => {
  const r = await rpc(sup, "registrar_bloqueio_agravante", { p_id_app: "envio0001", p_nome: null, p_cidade: null, p_infracao: curta });
  igual(r.dados_pendentes, true);
  await tableau("envio0001", "Davi Envio", "LAGARTO - SE");
  const f = await rpc(admin, "fechar_importacao_pedidos", { p_de: new Date(Date.now() - 86400000).toISOString(), p_ate: new Date().toISOString(), p_etapa: "limpar" });
  verdade(f.completados?.restricoes >= 1, "retorno: " + JSON.stringify(f.completados));
  igual((await um("select dados_pendentes from bloqueios where id = $1", [r.id])).dados_pendentes, false);
});

await t("Internas sem acesso pela API", async () => {
  for (const fn of ["dados_tableau(text)", "completar_pelo_tableau()"])
    igual((await um(`select has_function_privilege('authenticated', 'public.${fn}', 'execute') p`)).p, false, fn);
});

await db.end();
console.log(`\n${n - falhas}/${n} ok`);
process.exit(falhas ? 1 : 0);
