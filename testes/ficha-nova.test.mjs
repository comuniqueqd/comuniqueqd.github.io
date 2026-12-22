// Testes da 0.11.0 "A página do entregador" (supabase/v0.11.0-ficha-do-entregador.sql).
// Carrega todas as migrações. Dados fictícios.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node ficha-nova.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
await db.query(readFileSync(new URL("../supabase/v0.11.0-ficha-do-entregador.sql", import.meta.url), "utf8"));   // pode rodar de novo
await liberarParaTestes(db);

const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes");
const sup = pessoa("suporte.fic@x.com", "Suporte Est");
const fora = pessoa("ativ.fic@x.com", "So Ativacao");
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

const mon = pessoa("monitor.fic@x.com", "Monitora Teste");
await rpc(admin, "entrar");
await db.query("update membros set papel_bloqueios = 'moderador' where email = $1", [admin.email]);
await db.query("insert into membros (email, nome, papel, papel_bloqueios) values ($1, $2, 'suporte', 'suporte'), ($3, $4, 'monitorador', 'monitorador') on conflict do nothing", [sup.email, sup.nome, mon.email, mon.nome]);
await db.query("insert into membros (email, nome, papel) values ($1, $2, 'suporte') on conflict do nothing", [fora.email, fora.nome]);
await rpc(sup, "entrar"); await rpc(fora, "entrar"); await rpc(mon, "entrar");
const L = "LAGARTO - SE", F = "FORA DA LISTA - XX";
await db.query("insert into cidades (nome) values ($1) on conflict do nothing", [L]);
await db.query("update cidades set responsavel_email = $2 where nome = $1", [L, mon.email]);
const hoje = (await db.query("select public.hoje_brasilia()::text d")).rows[0].d;
const soma = (d, k) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
const D = (k) => soma(hoje, -k);
for (let k = 1; k <= 40; k++) await db.query("insert into pedidos_dia (dia, cidade, pedidos, cancelados) values ($1, $2, 100, 0) on conflict do nothing", [D(k), L]);
const ent = (d, cid, id, nome, ped, atr, aten, cheg, tela) => db.query(
  `insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, atraso, at_entregador, chegada, tela, n_total, soma_total)
   values ($1, $2, $3, $3, $4, $5::int, $6, $7, $8, $9, $5::int, $5::int * 25)`, [d, cid, id, nome, ped, atr, aten, cheg, tela]);
await ent(D(1), L, "FIC1", "Fulano Ficha", 10, 4, 3, 2, 1);
await ent(D(3), L, "FIC1", "Fulano Ficha", 10, 3, 2, 2, 0);
await ent(D(12), L, "FIC1", "Fulano Ficha", 10, 0, 0, 0, 0);
await ent(D(1), F, "FIC1", "Fulano Ficha", 500, 0, 0, 0, 0);     // cidade fora da Regras de equipe não conta
await ent(D(1), L, "FIC2", "Pior Ainda", 80, 30, 20, 20, 0);
await ent(D(1), L, "FIC3", "Tudo Certo", 100, 1, 0, 0, 0);
await ent(D(39), L, "FIC3", "Tudo Certo", 10, 0, 0, 0, 0);
const hora = (d, h, n) => db.query("insert into pedidos_resumo_entregador_hora (dia, cidade, hora, chave, entregador_id, nome, pedidos) values ($1, $2, $3, 'FIC1', 'FIC1', 'x', $4)", [d, L, h, n]);
await hora(D(1), 19, 6); await hora(D(1), 20, 4); await hora(D(3), 19, 10);
const ch = (d, h, ped, assoc) => db.query("insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, n_associar, soma_associar) values ($1, $2, $3, $4::int, $4::int, $4::int * $5::numeric)", [d, h, L, ped, assoc]);
await ch(D(1), 12, 40, 3); await ch(D(1), 19, 40, 1); await ch(D(1), 15, 4, 9); await ch(D(3), 19, 20, 1);
const lerFicha = (q, id = "fic1") => rpc(q, "ficha_entregador", { p_id_app: id });

await t("só quem tem papel nas restrições", async () => {
  await falha(lerFicha(fora), "módulo"); await falha(rpc(fora, "entregas_entregador", { p_id_app: "fic1" }), "módulo");
});
await t("ID só do Tableau: nome, cidade, primeira e última entrega; cidade fora da Regras não vale", async () => {
  const r = await lerFicha(sup, " FIC1 ");
  igual([r.id_app, r.nome, r.cidade, r.tableau.cidade, r.tableau.chave], ["fic1", "Fulano Ficha", L, L, "FIC1"]);
  igual([r.tableau.primeira, r.tableau.ultima, r.tableau.ate, r.tableau.antes], [D(12), D(1), D(1), false]);
  igual((await lerFicha(sup, "fic3")).tableau.antes, true, "quem já aparece no começo dos dados rodava antes");
});
await t("semana: a parte dele nos atrasos, com a etapa", async () => {
  const w = (await lerFicha(sup)).semana;
  igual([w.pedidos, w.atraso, w.at_entregador, w.chegada, w.tela], [20, 7, 5, 4, 1]);
});
await t("ID sem nada: sem Tableau, sem cadastro, sem erro", async () => {
  const r = await lerFicha(sup, "naoexiste99");
  igual([r.nome, r.tableau, r.cadastro, r.proximos, r.nao_cumpridos, r.linha], [null, null, null, [], [], []]);
  igual(await rpc(sup, "entregas_entregador", { p_id_app: "naoexiste99" }), null);
});
await t("entregas: SLA, posição entre os que mais tiram, impacto e horas em que a cidade precisa", async () => {
  const r = await rpc(sup, "entregas_entregador", { p_id_app: "fic1", p_dias: 7 });
  igual([r.pedidos, r.atraso, r.posicao, Number(r.impacto)], [20, 7, 2, 2.5]);
  igual(r.precisa.map((x) => [x.hora, Number(x.assoc)]), [[12, 3]], "15h tem só 4 pedidos e 19h está no alvo:");
  igual((await rpc(sup, "entregas_entregador", { p_id_app: "fic3", p_dias: 7 })).posicao, null, "quem não atrasa não tem posição");
  igual((await rpc(sup, "entregas_entregador", { p_id_app: "fic1", p_dias: 30 })).pedidos, 30);
});
await t("combinados: próximos com valor só para quem planeja, os do mês e os não cumpridos", async () => {
  await rpc(mon, "combinar_entregador", { p_cidade: L, p_dia: soma(hoje, 2), p_id_app: "FIC1", p_turno: "noite", p_de: 18, p_ate: 22, p_valor: 80, p_forma: "turno" });
  const pass = (d, de, ate) => db.query("insert into planejamento_combinados (cidade, dia, id_app, nome, turno, de, ate, por_nome) values ($1, $2, 'fic1', 'Fulano Ficha', 'outro', $3, $4, 'Monitora Teste')", [L, d, de, ate]);
  await pass(D(1), 19, 21); await pass(D(3), 11, 14); await pass(D(2), 11, 14);   // cumpriu · fora do horário · sem dados do dia
  const m = await lerFicha(mon), s = await lerFicha(sup);
  igual(m.proximos.map((x) => [x.dia, x.de, x.ate, Number(x.valor), x.forma]), [[soma(hoje, 2), 18, 22, 80, "turno"]]);
  igual([s.proximos[0].valor, s.proximos[0].forma], [null, null], "o suporte não vê o valor:");
  igual(m.nao_cumpridos.map((x) => [x.dia, x.situacao]), [[D(3), "fora"]]);
  const noMes = [1, 3].filter((k) => D(k) >= m.mes.de).length;
  igual([m.mes.combinados, m.mes.cumpridos], [noMes, D(1) >= m.mes.de ? 1 : 0]);
  igual(m.linha.length, 4); igual(m.linha.every((x) => x.modulo === "planejamento"), true);
});
await t("cadastro: quem enviou, reprovações e aprovação", async () => {
  await db.query("alter table cadastros disable trigger user");
  const uid = (await db.query("select user_id from membros where email = $1", [sup.email])).rows[0].user_id;
  const c = (await db.query("insert into cadastros (id_app, cidade, status, enviado_por) values ('FIC1', $1, 'aprovado', $2) returning id", [L, uid])).rows[0].id;
  await db.query("alter table cadastros enable trigger user");
  await db.query("alter table eventos disable trigger user");
  await db.query("insert into eventos (cadastro_id, tipo, status_novo, por, em) values ($1, 'reprovado', 'aguardando_contato', $2, now() - interval '20 days'), ($1, 'reprovado', 'aguardando_contato', $2, now() - interval '18 days'), ($1, 'aprovado', 'aprovado', $2, now() - interval '15 days')", [c, uid]);
  await db.query("alter table eventos enable trigger user");
  const r = (await lerFicha(sup)).cadastro;
  igual([r.status, r.enviado_por_nome, r.reprovacoes, r.aprovado_por_nome, Math.round((Date.now() - new Date(r.aprovado_em)) / 864e5)], ["aprovado", "Suporte Est", 2, "Suporte Est", 15]);
});
await t("financeiro do mês: total e o que falta lançar", async () => {
  await rpc(sup, "registrar_adicional", { p_id_app: "fic1", p_cidade: L, p_nome: null, p_pedido: "COD1", p_origem: "qd", p_mercado: false, p_motivo: "Distância", p_valor_entrega: 5, p_valor_pedido: 30, p_valor_combinado: 15, p_lancado: false, p_observacao: null });
  const f = (await lerFicha(sup)).financeiro;
  igual([f.n, Number(f.total), f.pendentes, Number(f.total_pendente), f.itens[0].tipo], [1, 10, 1, 10, "adicional"]);
});
await t("responsável, quem acompanha, dedicado e contato aberto", async () => {
  await rpc(sup, "seguir", { p_tipo: "entregador", p_alvo: "fic1", p_seguir: true });
  await rpc(sup, "criar_tarefa", { p_tipo: "contato_entregador", p_campos: JSON.stringify({ id_app: "fic1", cidade: L, motivo: "Outro", detalhe: "Teste" }) });
  await rpc(mon, "dedicar_entregador", { p_id_app: "fic1", p_cidade: L, p_dias: [1, 2], p_turnos: JSON.stringify([{ de: 18, ate: 22 }]), p_valor: 300 });
  const m = await lerFicha(mon), s = await lerFicha(sup);
  igual([m.responsavel.nome_completo, m.acompanham, m.contato.por], ["Monitora Teste", 1, "Suporte Est"]);
  igual([Number(m.dedicado.dedicado.valor_semanal), s.dedicado.dedicado.valor_semanal, m.dedicado.pode, s.dedicado.pode], [300, null, true, false]);
});
await t("função interna sem acesso direto", async () => { await falha(rpc(admin, "entregador_no_tableau", { p_id: "fic1" }), "permission denied"); });

await db.end();
console.log(`\n${n - falhas}/${n} ok`);
if (falhas) process.exit(1);
