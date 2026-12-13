// Testes da 0.4.1 (supabase/v0.4.1-aviso-cadastro.sql): o aviso de cadastro novo ao responsável da cidade.
// Carrega TODAS as migrações, como o banco de verdade.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node aviso041.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
await db.query(readFileSync(new URL("../supabase/v0.4.1-aviso-cadastro.sql", import.meta.url), "utf8"));   // pode rodar de novo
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
await db.query("insert into cidades (nome) values ('LAGARTO - SE'), ('ITABAIANA - SE'), ('VITÓRIA DE SANTO ANTÃO - PE') on conflict do nothing");
await db.query("update cidades set responsavel_email = $1 where nome = 'LAGARTO - SE'", [ana.email]);
const idSol = (await um("select user_id from membros where email = $1", [sol.email])).user_id;

const ultimo = async (quem) => (await um("select n.texto from notificacoes n join membros m on m.user_id = n.para where m.email = $1 order by n.criada_em desc, n.id desc limit 1", [quem.email]))?.texto;

await t("quando chega um cadastro novo na cidade, o responsável lê a cidade e quantos esperam, sem 'sem nome' nem código", async () => {
  await rpc(sol, "enviar_cadastro", { p_id_app: "av41a", p_cpf: null, p_cidade: "LAGARTO - SE" });
  igual(await ultimo(ana), "Cadastro novo em Lagarto, agora é 1 aguardando análise. Enviado por Sol Suporte.");
  await rpc(sol, "enviar_cadastro", { p_id_app: "av41b", p_cpf: null, p_cidade: "LAGARTO - SE" });
  const txt = await ultimo(ana);
  igual(txt, "Cadastro novo em Lagarto, agora são 2 aguardando análise. Enviado por Sol Suporte.");
  verdade(!/sem nome|av41/.test(txt), "não pode ter 'sem nome' nem o código: " + txt);
});

await t("o nome da cidade sai sem a UF e com de/da/do em minúsculas", async () => {
  igual((await um("select public.cidade_curta('VITÓRIA DE SANTO ANTÃO - PE') c")).c, "Vitória de Santo Antão");
  igual((await um("select public.cidade_curta('TOBIAS BARRETO - SE') c")).c, "Tobias Barreto");
});

await t("cidade sem responsável: ninguém recebe esse aviso pessoal (os moderadores seguem pelos Registros)", async () => {
  const antes = (await um("select count(*)::int c from notificacoes where texto like 'Cadastro novo em Itabaiana%'")).c;
  await rpc(sol, "enviar_cadastro", { p_id_app: "av41c", p_cpf: null, p_cidade: "ITABAIANA - SE" });
  igual((await um("select count(*)::int c from notificacoes where texto like 'Cadastro novo em Itabaiana%'")).c, antes);
});

await t("cidade_curta e o gatilho não ficam abertos para a API", async () => {
  await falha(rpc(sol, "cidade_curta", { p_cidade: "X" }), "permission denied");
});

await db.end();
console.log(falhas ? `\n${falhas} de ${n} FALHARAM` : `\nTUDO OK (${n} testes)`);
process.exit(falhas ? 1 : 0);
