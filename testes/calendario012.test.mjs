// Testes da 0.12.0 "Calendário mais útil" (supabase/v0.12.0-calendario-mais-util.sql): voltam de restrição, convocação
// pronta, dia parecido, clima por hora e resumo da semana. Carrega todas as migrações. Dados fictícios.
// Uso: DATABASE_URL=postgres://postgres@127.0.0.1:54329/teste node calendario012.test.mjs
import pg from "pg";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { carregarBanco, liberarParaTestes } from "./carregar-banco.mjs";

const url = process.env.DATABASE_URL || "postgres://postgres@127.0.0.1:54329/teste";
await carregarBanco(url);
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set client_min_messages = warning");
await db.query(readFileSync(new URL("../supabase/v0.12.0-calendario-mais-util.sql", import.meta.url), "utf8"));   // pode rodar de novo
await liberarParaTestes(db);

const pessoa = (email, nome) => ({ email, nome, sub: randomUUID() });
const admin = pessoa("mateuslopesmb@gmail.com", "Mateus Lopes"), sup = pessoa("suporte.cal@x.com", "Suporte Cal"), fora = pessoa("ativ.cal@x.com", "So Ativacao");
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
await db.query("insert into membros (email, nome, papel, papel_bloqueios) values ($1, $2, 'suporte', 'suporte')", [sup.email, sup.nome]);
await db.query("insert into membros (email, nome, papel) values ($1, $2, 'suporte')", [fora.email, fora.nome]);
await rpc(sup, "entrar"); await rpc(fora, "entrar");
const C = "CALUTIL - SE", O = "OUTRACAL - SE";
await db.query("insert into cidades (nome) values ($1), ($2)", [C, O]);
const hoje = (await db.query("select public.hoje_brasilia()::text d")).rows[0].d;
const soma = (d, k) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
const dow = (d) => new Date(d + "T12:00:00Z").getUTCDay();
const segunda = (d) => soma(d, -((dow(d) + 6) % 7));
const D = soma(hoje, 2);   // o dia que ainda vai acontecer
const inf = (await db.query("select id, nome from infracoes where not leve order by id limit 1")).rows[0];
const leve = (await db.query("select id, nome from infracoes where leve order by id limit 1")).rows[0];
const restr = (id, nome, fim, o = {}) => db.query(`insert into bloqueios (id_app, nome_entregador, cidade, infracao_id, infracao, ocorrencia, ocorrencia_total, horas, inicio, fim, registrado_por_nome, leve, preventiva, liberado_em, sigilo)
  values ($1, $2, $3, $4, $5, 1, 1, $6, now() - interval '1 day', ($7::timestamp at time zone 'America/Sao_Paulo'), 'Teste', $8, $9, $10, $11)`,
  [id, nome, o.cidade || C, (o.leve ? leve : inf).id, (o.leve ? leve : inf).nome, o.preventiva ? 0 : fim ? 24 : null, fim, !!o.leve, !!o.preventiva, o.liberado || null, !!o.sigilo]);

// entregas: 60 dias; 10h às 23h; das 19h às 20h o associar passa do alvo com poucos entregadores
await db.query(`insert into pedidos_dia (dia, cidade, pedidos, cancelados) select d, $1, 200, 10 from generate_series($2::date - 60, $2::date - 1, '1 day') d`, [C, hoje]);
await db.query(`insert into pedidos_resumo (dia, hora, cidade, loja, pedidos, atraso, atraso_min, at_entregador, n_associar, soma_associar, n_total, soma_total)
  select d, h, $1, 'Loja', case when $2::date - d::date <= 7 then 20 else 10 end, 2, 30, 2, 10, case when h in (19, 20) then 40 else 8 end, 10, 250 from generate_series($2::date - 60, $2::date - 1, '1 day') d, generate_series(10, 22) h`, [C, hoje]);
await db.query(`insert into pedidos_resumo_hora (dia, hora, cidade, pedidos, atraso, saidas, entregadores, n_associar, soma_associar)
  select d, h, $1, 10, 1, 10, 3, 10, case when h in (19, 20) then 40 else 8 end from generate_series($2::date - 60, $2::date - 1, '1 day') d, generate_series(10, 22) h`, [C, hoje]);
await db.query(`insert into pedidos_resumo_cancel (dia, hora, cidade, loja, bairro, etapa, n) select d, 20, $1, 'Loja', 'CENTRO', 'sem_entregador', 5 from generate_series($2::date - 60, $2::date - 1, '1 day') d`, [C, hoje]);
const ent = async (id, nome, horas, dias = 60) => {
  await db.query(`insert into pedidos_resumo_entregador (dia, cidade, chave, entregador_id, nome, pedidos, atraso) select d, $1, $2, $2, $3, 10, 1 from generate_series($4::date - $5::int, $4::date - 1, '1 day') d`, [C, id, nome, hoje, dias]);
  await db.query(`insert into pedidos_resumo_entregador_hora (dia, cidade, hora, chave, entregador_id, nome, pedidos, atraso) select d, $1, h, $2, $2, $3, 3, 0 from generate_series($4::date - $5::int, $4::date - 1, '1 day') d, unnest($6::int[]) h`, [C, id, nome, hoje, dias, horas]);
};
await ent("util0001", "Ana Noite", [19, 20]); await ent("util0002", "Beto Noite", [19], 10); await ent("util0003", "Caio Manha", [10, 11]);
await ent("util0004", "Duda Restrita", [19, 20]); await ent("util0005", "Edu Volta", [19, 20]); await ent("util0006", "Fabi Combinada", [19, 20]);
await ent("util0007", "Gil Dedicado", [19, 20]); await ent("util0008", "Hugo Um Dia", [19], 1);

await restr("util0004", "Duda Restrita", null, { preventiva: true });
await restr("util0005", "Edu Volta", `${D} 14:00`);
await restr("util0010", "Iara Outra", `${D} 09:30`);
await restr("util0011", "Joel Leve", `${D} 10:00`, { leve: true });
await restr("util0012", "Kiko Liberado", `${D} 10:00`, { liberado: new Date() });
await restr("util0013", "Lia Duas", `${D} 10:00`); await restr("util0013", "Lia Duas", `${soma(D, 1)} 10:00`);
await restr("util0014", "Mia Encerrada", `${D} 10:00`); await restr("util0014", "Mia Encerrada", null);
await restr("util0015", "Nilo Longe", `${D} 10:00`, { cidade: O });
const etiquetas = async (quem, d) => (await rpc(quem, "calendario_etiquetas", { p_cidade: C, p_mes: d })).dias[d] || {};

await t("voltam: a etiqueta conta quem volta no dia, pela última restrição e só da cidade", async () => {
  igual((await etiquetas(sup, D)).voltam, 2, "no dia"); igual((await etiquetas(sup, soma(D, 1))).voltam, 1, "Lia volta só no dia da última");
  igual((await rpc(sup, "calendario_etiquetas", { p_cidade: "*", p_mes: D })).dias[D].voltam, 3, "todas as cidades");
});
await t("voltam: a lista vem por horário, com a restrição para a mensagem e as entregas", async () => {
  const l = await rpc(sup, "voltam_no_dia", { p_cidade: C, p_dia: D });
  igual(l.map((x) => x.id), ["util0010", "util0005"]);
  igual([l[1].nome, l[1].ja_voltou, l[1].combinado, l[1].restricao.situacao, Number(l[1].entregas), Number(l[1].sla), l[0].entregas], ["Edu Volta", false, false, "bloqueado", 300, 90, null]);
  if (!l[1].restricao.id || !("sigilo" in l[1].restricao)) throw new Error("falta a restrição para a mensagem");
});
await t("convocação: acha as horas sem gente do dia e quem roda nelas, sem restrição, combinado ou dedicado", async () => {
  await rpc(admin, "combinar_entregador", { p_cidade: C, p_dia: D, p_id_app: "util0006", p_turno: "noite", p_de: 19, p_ate: 22 });
  await rpc(admin, "dedicar_entregador", { p_id_app: "util0007", p_cidade: C, p_dias: [dow(D)], p_turnos: JSON.stringify([{ de: 18, ate: 22 }]), p_desde: hoje });
  const r = await rpc(admin, "convocacao_do_dia", { p_cidade: C, p_dia: D });
  igual(r.faixas.map((f) => [f.de, f.ate]), [[19, 21]]);
  igual(r.faixas[0].quem.map((q) => q.id), ["util0001", "util0005", "util0002"]);
  igual([r.faixas[0].quem[0].dias, Number(r.faixas[0].quem[0].sla), !!r.faixas[0].quem[1].volta, r.faixas[0].quem[0].volta], [28, 90, true, null]);
  if (!(r.faixas[0].falta >= 1)) throw new Error("falta " + r.faixas[0].falta);
});
await t("convocação: quem ainda estará com restrição no começo do horário não aparece", async () => {
  await db.query("update bloqueios set fim = ($1::timestamp at time zone 'America/Sao_Paulo') where id_app = 'util0005'", [`${D} 19:30`]);
  igual((await rpc(admin, "convocacao_do_dia", { p_cidade: C, p_dia: D })).faixas[0].quem.map((q) => q.id), ["util0001", "util0002"]);
});
await t("lote: combina quem aceitou, não mexe em quem já estava e pula quem está com restrição", async () => {
  await db.query("update planejamento_combinados set valor = 80, forma = 'turno' where id_app = 'util0006'");
  const r = await rpc(admin, "combinar_em_lote", { p_cidade: C, p_dia: D, p_ids: ["util0001", " UTIL0002 ", "util0006", "util0005", "util0001"], p_de: 19, p_ate: 21 });
  igual(r, { ja: 1, feitos: 2, restritos: ["Edu Volta"] });
  const cs = (await db.query("select id_app, de, ate, valor::float valor, turno from planejamento_combinados where cidade = $1 and dia = $2 order by id_app", [C, D])).rows;
  igual(cs, [{ id_app: "util0001", de: 19, ate: 21, valor: null, turno: "outro" }, { id_app: "util0002", de: 19, ate: 21, valor: null, turno: "outro" }, { id_app: "util0006", de: 19, ate: 22, valor: 80, turno: "noite" }]);
  igual((await rpc(admin, "convocacao_do_dia", { p_cidade: C, p_dia: D })).faixas[0].quem, []);
});
await t("lote: lista vazia, horário errado e dia que passou são recusados", async () => {
  await falha(rpc(admin, "combinar_em_lote", { p_cidade: C, p_dia: D, p_ids: [], p_de: 19, p_ate: 21 }), "Marque pelo menos um");
  await falha(rpc(admin, "combinar_em_lote", { p_cidade: C, p_dia: D, p_ids: ["util0003"], p_de: 21, p_ate: 19 }), "Horário do combinado");
  await falha(rpc(admin, "combinar_em_lote", { p_cidade: C, p_dia: soma(hoje, -1), p_ids: ["util0003"], p_de: 19, p_ate: 21 }), "Só dá para planejar");
});
await t("clima: guarda os blocos de 3 horas; quem salva sem as horas não apaga as que já estavam", async () => {
  const horas = [{ h: 18, chance: 80, mm: 4.2 }, { h: 15, chance: 10, mm: 0 }, { h: 99, chance: 10, mm: 0 }];
  await rpc(sup, "salvar_clima", { p_cidade: C, p_itens: JSON.stringify([{ dia: D, chance: 80, chuva_mm: 4.2, descricao: "chuva", das: "18h", ate: "21h", horas }]) });
  igual((await etiquetas(sup, D)).horas, [{ h: 15, mm: 0, chance: 10 }, { h: 18, mm: 4.2, chance: 80 }]);
  await rpc(sup, "salvar_clima", { p_cidade: C, p_itens: JSON.stringify([{ dia: D, chance: 85, chuva_mm: 5, descricao: "chuva", das: "18h", ate: "21h" }]) });
  igual((await etiquetas(sup, D)).horas.length, 2);
  if (!(await rpc(sup, "calendario_etiquetas", { p_cidade: C, p_mes: D })).clima_horas_em) throw new Error("falta quando as horas foram buscadas");
});
await t("dia parecido: o mesmo dia da semana, com a mesma previsão de chuva, mesmo não sendo o mais recente", async () => {
  await db.query("delete from clima_dia where cidade = $1", [C]);
  igual((await rpc(sup, "dia_parecido", { p_cidade: C, p_dia: D })).chuva_dia, null, "sem previsão");
  const alvo = [2, 3, 4].map((k) => soma(D, -7 * k)).find((d) => d < soma(hoje, -8));
  for (let k = 1; k <= 8; k++) { const d = soma(D, -7 * k); await db.query("insert into clima_dia (cidade, dia, chance, chuva_mm) values ($1, $2, $3, $4)", [C, d, d === alvo ? 90 : 0, d === alvo ? 12 : 0]); }
  await db.query("insert into clima_dia (cidade, dia, chance, chuva_mm) values ($1, $2, 80, 9)", [C, D]);
  await db.query("delete from feriados where cidade = $1", [C]);
  const r = await rpc(sup, "dia_parecido", { p_cidade: C, p_dia: D });
  igual([dow(r.dia), r.dia, r.mesma_chuva], [dow(D), alvo, true]);
  igual([Number(r.sla), r.pior.hora, Number(r.pior.assoc), Number(r.cancelados), Number(r.pedidos), Number(r.canc_pct)], [80, 19, 4, 5, 130, 3.7]);
});
await t("dia parecido: dia que passou ou cidade sem dados não tem", async () => {
  igual(await rpc(sup, "dia_parecido", { p_cidade: C, p_dia: soma(hoje, -1) }), null);
  igual(await rpc(sup, "dia_parecido", { p_cidade: O, p_dia: D }), null);
});
await t("resumo da semana: números, semana anterior nos mesmos dias e a meta", async () => {
  const s = segunda(soma(hoje, -7)), passada = await rpc(sup, "numeros_da_semana", { p_cidade: C, p_dia: soma(s, 3) });
  igual([passada.inicio, passada.fim, passada.dias], [s, soma(s, 6), 7]);
  const soma7 = (await db.query("select sum(pedidos)::int p from pedidos_resumo where cidade = $1 and dia between $2 and $3", [C, s, soma(s, 6)])).rows[0].p;
  igual([passada.semana.entregas, passada.semana.cancelados, passada.antes.entregas, passada.antes.no_prazo], [soma7, 35, 910, 80]);
  igual(passada.meta.entregas, null, "sem meta de entregas da cidade");
  await db.query("insert into metas_cidade (mes, cidade, tempo_pct, canc_pct, entregas) select distinct date_trunc('month', d)::date, $1, 95, 2, extract(day from date_trunc('month', d) + interval '1 month - 1 day')::int * 100 from generate_series($2::date, $2::date + 6, interval '1 day') d", [C, s]);
  const m = (await rpc(sup, "numeros_da_semana", { p_cidade: C, p_dia: s })).meta;
  igual([Number(m.no_prazo), Number(m.canc_pct), Number(m.entregas), m.da_cidade], [95, 2, 700, true]);
  const futura = await rpc(sup, "numeros_da_semana", { p_cidade: C, p_dia: soma(hoje, 14) });
  igual([futura.dias, futura.semana, futura.antes, futura.meta.entregas], [0, null, null, null]);
});
await t("nada disso muda os pontos nem o nível dos dias", async () => {
  const src = readFileSync(new URL("../supabase/v0.12.0-calendario-mais-util.sql", import.meta.url), "utf8");
  if (/function public\.monitor_calendario/.test(src)) throw new Error("a migração não pode mexer no monitor_calendario");
});
await t("acesso: suporte só lê; quem não tem papel nas restrições não vê; a interna não abre", async () => {
  await falha(rpc(sup, "convocacao_do_dia", { p_cidade: C, p_dia: D }), "acesso");
  await falha(rpc(sup, "combinar_em_lote", { p_cidade: C, p_dia: D, p_ids: ["util0003"], p_de: 19, p_ate: 21 }), "acesso");
  for (const [f, a] of [["calendario_etiquetas", { p_cidade: C, p_mes: D }], ["voltam_no_dia", { p_cidade: C, p_dia: D }], ["dia_parecido", { p_cidade: C, p_dia: D }], ["numeros_da_semana", { p_cidade: C, p_dia: D }]])
    await falha(rpc(fora, f, a), "acesso");
  await falha(rpc(admin, "voltas_de_restricao", { p_cidade: C, p_de: D, p_ate: D }), "permission denied");
});
await t("mensagens: os modelos novos não dizem bloqueio e têm os campos", async () => {
  const m = (await rpc(sup, "mensagens")).modelos, c = m.find((x) => x.chave === "convocacao"), v = m.find((x) => x.chave === "volta_restricao");
  for (const k of ["{cidade}", "{dia}", "{horas}"]) if (!c.texto.includes(k)) throw new Error("falta " + k);
  if (/bloque/i.test(c.texto + v.texto) || !v.texto.includes("{termino}")) throw new Error("texto errado");
});
console.log(`\n${n - falhas} de ${n} passaram`);
await db.end();
process.exit(falhas ? 1 : 0);
