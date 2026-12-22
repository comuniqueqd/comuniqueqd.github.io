// Testes da 0.12.3 "Busca com aprovação" (supabase/v0.12.2-busca-com-aprovacao.sql). Dados fictícios.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node busca.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
await db.query(readFileSync(new URL("../supabase/v0.12.2-busca-com-aprovacao.sql", import.meta.url), "utf8"));   // pode rodar de novo
await liberarParaTestes(db);
const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes"), sup = pessoa("suporte.bus@x.com", "Suporte Bus"), fora = pessoa("ativ.bus@x.com", "So Ativacao"), estranho = pessoa("nao@x.com", "Estranho");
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
const busca = async (quem, q) => (await rpc(quem, "busca_rapida", { p_q: q })).pessoas;
const L = "LAGARTO - SE";
await rpc(admin, "entrar");
await db.query("update membros set papel_bloqueios = 'moderador' where email = $1", [admin.email]);
await db.query("insert into membros (email, nome, papel, papel_bloqueios) values ($1, $2, 'suporte', 'suporte')", [sup.email, sup.nome]);
await db.query("insert into membros (email, nome, papel) values ($1, $2, 'suporte')", [fora.email, fora.nome]);
await rpc(sup, "entrar"); await rpc(fora, "entrar");
await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [L]);
const enviar = (id) => rpc(sup, "enviar_cadastro", { p_id_app: id, p_cpf: null, p_cidade: L, p_observacao: null }).then((r) => r.id);
const ficha = (id, nome) => db.query("insert into entregadores (id_app, nome, cidade) values ($1, $2, $3)", [id, nome, L]);
const restr = (id, fim, horas) => db.query(`insert into bloqueios (id_app, nome_entregador, cidade, infracao_id, infracao, horas, inicio, fim, ocorrencia, ocorrencia_total, registrado_por, registrado_por_nome)
  select $1, 'X', $2, id, nome, $3::numeric, now() - interval '1 hour', $4::timestamptz, 1, 1, $5, 'x' from infracoes order by id limit 1`, [id, L, horas, fim, admin.sub]);

await t("aguardando análise: um item só, com o cadastro", async () => {
  await enviar("BUS0001"); const r = await busca(admin, "bus0001");
  igual(r.length, 1); igual([r[0].id_app, r[0].nome, r[0].cidade, r[0].cadastro.status, r[0].cadastro.enviado_por_nome], ["bus0001", null, L, "aguardando_analise", "Suporte Bus"]);
});
await t("reprovado traz o motivo; reenviar volta para análise", async () => {
  const id = await enviar("BUS0002"); await rpc(admin, "decidir", { p_cadastro: id, p_acao: "reprovar", p_motivo: "Documento ilegível", p_detalhe: null });
  const [p] = await busca(sup, "BUS0002"); igual([p.cadastro.status, p.cadastro.motivo], ["aguardando_contato", "Documento ilegível"]);
  await rpc(sup, "reenviar_cadastro", { p_cadastro: id, p_texto: null }); igual((await busca(sup, "bus0002"))[0].cadastro.status, "aguardando_analise");
});
await t("ficha e cadastro do mesmo ID viram um item; busca pelo nome traz o cadastro", async () => {
  await ficha("bus0001", "Zuleica Exemplo"); const r = await busca(admin, "zuleica");
  igual(r.length, 1); igual([r[0].nome, r[0].cadastro.status, r[0].tem_ficha], ["Zuleica Exemplo", "aguardando_analise", true]);
});
await t("restrito agora sim, vencida não; encerrada à parte", async () => {
  await ficha("bus0003", "Restrita Agora"); await ficha("bus0004", "Restrita Antes"); await ficha("bus0005", "Encerrada Modelo");
  await restr("bus0003", new Date(Date.now() + 36e5).toISOString(), 2); await restr("bus0004", new Date(Date.now() - 6e4).toISOString(), 0.5); await restr("bus0005", null, null);
  igual(([(await busca(admin, "bus0003"))[0], (await busca(admin, "bus0004"))[0], (await busca(admin, "bus0005"))[0]].map((p) => [p.restrito, p.encerrada, p.entregou])),
    [[true, false, true], [false, false, true], [false, true, true]]);
});
await t("dedicado enquanto não for encerrado", async () => {
  await ficha("bus0006", "Dedicada Modelo");
  await rpc(admin, "dedicar_entregador", { p_id_app: "bus0006", p_cidade: L, p_dias: [1, 2], p_turnos: JSON.stringify([{ de: 18, ate: 22 }]) });
  igual((await busca(sup, "bus0006"))[0].dedicado, true);
  await db.query("update entregadores_dedicados set encerrado_em = now(), encerrado_ate = public.hoje_brasilia() where id_app = 'bus0006'");
  igual((await busca(sup, "bus0006"))[0].dedicado, false);
});
await t("ID que ninguém cadastrou volta como novo; nome sem resultado volta vazio", async () => {
  const [p] = await busca(admin, "NOVO99887"); igual([p.id_app, p.nome, p.cadastro, p.entregou], ["novo99887", null, null, false]);
  igual(await busca(admin, "ninguemassim"), []);
});
await t("ID só nos pedidos do Tableau já entregou e tem nome", async () => {
  await db.query("insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, n_total, soma_total) values (public.hoje_brasilia() - 1, $1, 'BUS0007', 'BUS0007', 'So No Tableau', 3, 3, 60)", [L]);
  const [p] = await busca(admin, "bus0007"); igual([p.nome, p.entregou, p.tem_ficha], ["So No Tableau", true, false]);
});
await t("quem não tem as restrições não vê restrito nem dedicado; estranho não busca", async () => {
  await enviar("BUS0008"); await restr("bus0008", new Date(Date.now() + 36e5).toISOString(), 2);
  igual((await busca(fora, "bus0008"))[0].restrito, false); igual((await busca(admin, "bus0008"))[0].restrito, true);
  let ok = false; try { await busca(estranho, "bus0008"); } catch { ok = true; } if (!ok) throw new Error("deveria recusar");
});
await t("as listas antigas continuam (a extensão usa)", async () => {
  const r = await rpc(admin, "busca_rapida", { p_q: "bus0001" }); igual([r.entregadores[0].nome, r.cadastros.length, Array.isArray(r.avisos)], ["Zuleica Exemplo", 1, true]);
});
await db.end();
console.log(falhas ? `\n${falhas} de ${n} FALHARAM` : `\n${n} testes ok`);
process.exit(falhas ? 1 : 0);
