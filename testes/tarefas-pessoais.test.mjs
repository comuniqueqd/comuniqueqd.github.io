// Testes da 0.2.0 "Tarefas pessoais" (supabase/v0.2.0-tarefas-pessoais.sql).
// Carrega TODAS as migrações, como o banco de verdade.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node tarefas-pessoais.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
await db.query(readFileSync(new URL("../supabase/v0.2.0-tarefas-pessoais.sql", import.meta.url), "utf8"));   // pode rodar de novo
await liberarParaTestes(db);

const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes");
const ana = pessoa("ana.pes@x.com", "Ana Pedida");
const beto = pessoa("beto.pes@x.com", "Beto Terceiro");
const caio = pessoa("caio.pes@x.com", "Caio Sai");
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
const lista = async (quem) => rpc(quem, "listar_atividades");
const ve = async (quem, id) => (await lista(quem)).some((a) => a.id === id);
const avisos = async (quem, trecho) => (await um("select count(*)::int c from notificacoes n join membros m on m.user_id = n.para where m.email = $1 and n.texto like $2",
  [quem.email, `%${trecho}%`])).c;
const uid = async (quem) => (await um("select user_id from membros where email = $1", [quem.email])).user_id;

await rpc(admin, "entrar");
await db.query("update membros set papel_bloqueios = 'moderador' where email = $1", [admin.email]);
for (const p of [ana, beto, caio])
  await db.query("insert into membros (email, nome, papel, papel_bloqueios) values ($1, $2, 'monitorador', 'monitorador') on conflict do nothing", [p.email, p.nome]);
for (const p of [ana, beto, caio]) await rpc(p, "entrar");
await db.query("insert into cidades (nome) values ('LAGARTO - SE') on conflict do nothing");
await db.query("update cidades set responsavel_email = $1 where nome = 'LAGARTO - SE'", [ana.email]);
const idAna = await uid(ana), idBeto = await uid(beto), idCaio = await uid(caio), idAdmin = await uid(admin);

const livre = (quem, titulo, args = {}) => rpc(quem, "criar_tarefa", { p_tipo: "livre", p_titulo: titulo, ...args });

let t1;
await t("pedida para uma pessoa: pessoal, 24 horas, aviso com o prazo, fora da vista da equipe (inclusive do moderador)", async () => {
  t1 = await livre(beto, "Ligar para o parceiro X", { p_para: [idAna] });
  verdade(t1.pessoal && t1.esperando_aceite, "pessoal e esperando");
  const h = (new Date(t1.pessoal_ate) - Date.now()) / 3600e3;
  verdade(h > 23.9 && h <= 24, "24 horas: " + h);
  igual(t1.para_nomes, ["Ana Pedida"]);
  igual(await avisos(ana, "Aceite em até 24 horas"), 1, "aviso");
  verdade(await ve(ana, t1.id), "a pessoa vê");
  verdade(await ve(beto, t1.id), "quem pediu vê");
  verdade(!(await ve(caio, t1.id)), "a equipe não vê");
  verdade(!(await ve(admin, t1.id)), "o moderador não vê");
  igual((await rpc(ana, "resumo_inicio")).atividades.para_aceitar, 1, "para aceitar");
  igual((await rpc(caio, "resumo_inicio")).atividades.abertas_para_pegar, 0, "não está aberta para a equipe");
  igual((await rpc(beto, "resumo_inicio")).atividades.pedidas_esperando, 1, "que você pediu, esperando");
});

await t("outra pessoa não aceita (24 horas) e não pede para alguém", async () => {
  await falha(rpc(caio, "aceitar_atividade", { p_id: t1.id }), "24 horas");
  await falha(rpc(caio, "pedir_tarefa_para", { p_id: t1.id, p_para: idCaio }), "esperando o aceite");
});

await t("aceita: continua fora da equipe e quem pediu é avisado", async () => {
  await rpc(ana, "aceitar_atividade", { p_id: t1.id });
  verdade(!(await ve(caio, t1.id)), "a equipe não vê a aceita");
  verdade(await ve(beto, t1.id), "quem pediu vê");
  igual(await avisos(beto, "Ana Pedida aceitou a tarefa"), 1);
  const x = (await lista(ana)).find((a) => a.id === t1.id);
  verdade(x.pessoal && !x.esperando_aceite && !x.pode_entrar, "pessoal, aceita");
  await rpc(ana, "concluir_atividade", { p_id: t1.id, p_nota: "feito" });
  verdade(!(await ve(caio, t1.id)), "a equipe não vê a concluída");
  verdade(await ve(beto, t1.id), "quem pediu vê a concluída");
});

await t("devolver: motivo obrigatório; vai para a equipe na hora e quem pediu sabe o motivo", async () => {
  const x = await livre(beto, "Conferir acordo", { p_para: [idAna] });
  verdade(x.pode_pedir === false, "não se pede de novo");
  await falha(rpc(ana, "devolver_tarefa", { p_id: x.id, p_motivo: " " }), "Diga por que");
  await falha(rpc(caio, "devolver_tarefa", { p_id: x.id, p_motivo: "não é minha" }), "não está esperando o seu aceite");
  await rpc(ana, "devolver_tarefa", { p_id: x.id, p_motivo: "Não é da minha cidade" });
  const r = await um("select pessoal, liberada_motivo, era_para_nome, devolvida_por_nome from atividades where id = $1", [x.id]);
  igual([r.pessoal, r.liberada_motivo, r.era_para_nome, r.devolvida_por_nome], [false, "devolvida", "Ana Pedida", "Ana Pedida"]);
  verdade(await ve(caio, x.id), "a equipe vê");
  igual(await avisos(beto, "Ana Pedida devolveu: Não é da minha cidade"), 1, "aviso com o motivo");
  await rpc(caio, "aceitar_atividade", { p_id: x.id });
});

await t("24 horas sem aceite: vai para a equipe; quem pediu é avisado mesmo se foi ele quem rodou a rotina", async () => {
  const x = await livre(beto, "Comunicado da semana", { p_para: [idAna] });
  await db.query("update atividades set pessoal_ate = now() - interval '1 minute' where id = $1", [x.id]);
  verdade(await ve(caio, x.id), "vencida já aparece para a equipe antes da rotina");
  await rpc(beto, "verificar_tarefas");
  const r = await um("select pessoal, liberada_motivo from atividades where id = $1", [x.id]);
  igual([r.pessoal, r.liberada_motivo], [false, "prazo"]);
  igual(await avisos(beto, "Foi para a equipe: Comunicado da semana. Era para Ana Pedida"), 1, "quem pediu");
  igual(await avisos(ana, "Foi para a equipe (sem aceite em 24 horas): Comunicado da semana"), 1, "quem foi pedida");
  await rpc(beto, "verificar_tarefas");
  igual(await avisos(beto, "Foi para a equipe: Comunicado da semana"), 1, "uma vez só");
});

await t("faltando 2 horas: um aviso só, mesmo se a própria pessoa rodou a rotina", async () => {
  const x = await livre(beto, "Visitar loja", { p_para: [idAna] });
  await db.query("update atividades set pessoal_ate = now() + interval '90 minutes' where id = $1", [x.id]);
  await rpc(ana, "verificar_tarefas");
  await rpc(ana, "verificar_tarefas");
  igual(await avisos(ana, "Faltam 2 horas para aceitar: Visitar loja"), 1);
});

await t("o que ia para a equipe na hora continua indo: sem pessoa escolhida", async () => {
  const x = await livre(beto, "Para todos");
  verdade(!x.pessoal && x.para_todos, "da equipe");
  verdade(await ve(caio, x.id), "a equipe vê");
  await rpc(caio, "aceitar_atividade", { p_id: x.id });
  verdade(await ve(ana, x.id), "aceita por alguém da equipe continua visível");
});

await t("pedida só para mim (ou o responsável sou eu): entra já aceita", async () => {
  const x = await livre(ana, "Minha", { p_para: [idAna] });
  igual([x.status, x.aceita_por_nome], ["aceita", "Ana Pedida"]);
  const y = await rpc(ana, "criar_tarefa", { p_tipo: "procurar_entregador", p_campos: { cidade: "LAGARTO - SE" }, p_responsavel: true });
  igual(y.status, "aceita", "responsável = eu");
  const z = await rpc(beto, "criar_tarefa", { p_tipo: "procurar_entregador", p_campos: { cidade: "LAGARTO - SE" }, p_responsavel: true });
  verdade(z.esperando_aceite && z.para_nomes[0] === "Ana Pedida", "responsável pela cidade = pedido pessoal");
});

await t("pedir para alguém: vira pedido de 24 horas; não para si nem missão da equipe", async () => {
  const x = await livre(beto, "Aberta antiga");
  await db.query("update atividades set criada_em = now() - interval '1 hour' where id = $1", [x.id]);
  await falha(rpc(caio, "pedir_tarefa_para", { p_id: x.id, p_para: idCaio }), "Eu faço");
  await rpc(caio, "pedir_tarefa_para", { p_id: x.id, p_para: idAna });
  verdade(!(await ve(beto, x.id)) || (await lista(beto)).find((a) => a.id === x.id).pedi, "quem criou continua vendo");
  verdade(!(await ve(admin, x.id)), "antes abria para todos na hora (tarefa com mais de 10 min): agora espera a Ana");
  await falha(rpc(admin, "aceitar_atividade", { p_id: x.id }), "24 horas");
  const m = await rpc(beto, "criar_tarefa", { p_tipo: "ativar_entregadores", p_campos: { cidade: "LAGARTO - SE", quantidade: 3 } });
  await falha(rpc(beto, "pedir_tarefa_para", { p_id: m.id, p_para: idAna }), "Missões da equipe");
});

await t("aprovar entregadores para uma pessoa: dela, conta desde que nasceu; vencida, vira missão da equipe", async () => {
  const x = await rpc(beto, "criar_tarefa", { p_tipo: "ativar_entregadores", p_campos: { cidade: "LAGARTO - SE", quantidade: 2 }, p_para: [idAna] });
  verdade(!x.automatica && x.esperando_aceite, "pessoal, não missão");
  await db.query("update atividades set pessoal_ate = now() - interval '1 minute' where id = $1", [x.id]);
  await rpc(beto, "verificar_tarefas");
  const r = await um("select automatica, escalada_em is not null e from atividades where id = $1", [x.id]);
  igual([r.automatica, r.e], [true, true], "virou missão da equipe");
});

await t("quem sai da equipe: os pedidos esperando por ela vão para a equipe", async () => {
  const x = await livre(beto, "Para o Caio", { p_para: [idCaio] });
  await db.query("delete from membros where email = $1", [caio.email]);
  const r = await um("select pessoal, liberada_motivo, era_para_nome from atividades where id = $1", [x.id]);
  igual([r.pessoal, r.liberada_motivo, r.era_para_nome], [false, "saiu", "Caio Sai"]);
  igual(await avisos(beto, "Era para Caio Sai, que saiu da equipe"), 1);
});

await t("recorrente com pessoa escolhida nasce como pedido de 24 horas", async () => {
  await db.query(`insert into tarefas_recorrentes (tipo, campos, titulo, para, frequencia, hora, criada_por, criada_por_nome, ativa)
                  values ('livre', '{}', 'Recorrente da Ana', $1, 'diaria', 0, $2, 'Beto Terceiro', true)`, [[idAna], idBeto]);
  await rpc(beto, "gerar_recorrentes");
  const r = await um("select pessoal, pessoal_para = array[$1::uuid] p, cardinality(sugeridas_para) s from atividades where titulo = 'Recorrente da Ana'", [idAna]);
  igual([r.pessoal, r.p, r.s], [true, true, 0]);
});

await t("painel: pedidas, aceitas em 24 h, para a equipe, devolvidas e por pessoa", async () => {
  const p = await rpc(admin, "painel_tarefas", { p_dias: 30 });
  verdade(p.pessoais.pedidas >= 6, "pedidas: " + p.pessoais.pedidas);
  verdade(p.pessoais.aceitas_24h >= 1 && p.pessoais.devolvidas === 1 && p.pessoais.para_equipe >= 2, JSON.stringify(p.pessoais));
  const a = p.pessoas.find((x) => x.nome === "Ana Pedida");
  verdade(a.pedidas_para_ela >= 5 && a.aceitou_24h >= 1 && a.devolveu === 1, JSON.stringify(a));
});

await t("json sem emoji no ícone do tipo", async () => {
  const x = await livre(beto, "Sem emoji");
  igual(x.tipo_icone, "");
});

console.log(`\n${n - falhas} de ${n} passaram`);
await db.end();
process.exit(falhas ? 1 : 0);
