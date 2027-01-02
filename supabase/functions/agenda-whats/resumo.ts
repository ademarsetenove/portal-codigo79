// Resumo de um dia do calendário do consultor numa linha só (a Meta não aceita quebra de linha dentro do modelo).
// As contas de data e repetição são as mesmas do portal (kBate e kOcc, no index.html).
export type Ev = { t?: string; cat?: string; ad?: boolean; d: string; d2?: string; h?: string; h2?: string; loc?: string; cli?: string; via?: { de?: string; para?: string; hi?: string; hv?: string }; rep?: { f: string; ate?: string | null } | null; ex?: string[] };
export type Item = { id: string; tipo: string; dados: Record<string, unknown> };
export type Wa = { on?: boolean; tel?: string; dia?: boolean; hd?: number; vesp?: boolean; hv?: number; livre?: boolean; pes?: Pes[] };
// Outra pessoa que recebe a agenda: só as categorias escolhidas para ela (cats). Categoria que não está na lista não vai.
export type Pes = { id: string; n?: string; tel?: string; on?: boolean; cats?: string[] };
export const para = (p: Pes, itens: Item[], enc: Ev[]) => { const C = p.cats || []; return { itens: itens.filter((i) => i.tipo === "ev" ? C.includes(String(i.dados.cat || "")) : i.id.startsWith("trv:")), enc: C.includes("cli") ? enc : [] }; };
const DL = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const dt = (s: string) => new Date(s + "T12:00:00Z");
export const soma = (s: string, n: number) => new Date(dt(s).getTime() + n * 864e5).toISOString().slice(0, 10);
const dif = (a: string, b: string) => Math.round((dt(b).getTime() - dt(a).getTime()) / 864e5);
const min = (h?: string) => { const [a, b] = String(h || "0:0").split(":"); return (+a! || 0) * 60 + (+b! || 0); };
const hr = (h?: string) => { const m = min(h); return Math.floor(m / 60) + "h" + (m % 60 ? String(m % 60).padStart(2, "0") : ""); };
const ult = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
export function bate(r: string, d: string, x: string) {
  const n = dif(d, x); if (n < 0) return false;
  const a = dt(d), b = dt(x), fim = Math.min(a.getUTCDate(), ult(b.getUTCFullYear(), b.getUTCMonth()));
  if (r === "d") return true;
  if (r === "u") return b.getUTCDay() > 0 && b.getUTCDay() < 6;
  if (r === "w") return n % 7 === 0;
  if (r === "2w") return n % 14 === 0;
  if (r === "m") return b.getUTCDate() === fim;
  if (r === "y") return a.getUTCMonth() === b.getUTCMonth() && b.getUTCDate() === fim;
  return n === 0;
}
// O dia em que o compromisso começou, se ele pega o dia x; senão "".
function pega(e: Ev, x: string) {
  const sp = Math.max(0, dif(e.d, e.d2 || e.d));
  if (!e.rep) return e.d <= x && soma(e.d, sp) >= x ? e.d : "";
  for (let i = 0; i <= sp; i++) { const c = soma(x, -i); if (c >= e.d && !(e.rep.ate && c > e.rep.ate) && !(e.ex || []).includes(c) && bate(e.rep.f, e.d, c)) return c; }
  return "";
}
const curto = (s: unknown, n: number) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).trim() + "…" : t; };
export function resumo(itens: Item[], encontros: Ev[], x: string, hoje: string) {
  const L: { o: number; t: string }[] = [];
  const evs = itens.filter((i) => i.tipo === "ev").map((i) => i.dados as unknown as Ev).concat(encontros);
  for (const e of evs) {
    if (!/^\d{4}-\d\d-\d\d$/.test(e.d || "")) continue;
    const c = pega(e, x); if (!c) continue;
    const f = soma(c, Math.max(0, dif(e.d, e.d2 || e.d))), nome = curto(e.t || "Compromisso", 70), v = e.via || {}, loc = e.loc && !String(e.t).includes(e.loc) ? ", " + curto(e.loc, 50) : "";
    const ate = f > x ? ` até ${dt(f).getUTCDate()}/${dt(f).getUTCMonth() + 1}` : "";
    if (e.ad) { L.push({ o: -1, t: nome + ate + (c === x && v.hi ? `, ida às ${hr(v.hi)}` : "") + (f === x && v.hv ? `, volta às ${hr(v.hv)}` : "") + loc }); continue; }
    // Com hora: se passa da meia-noite, o dia seguinte mostra até quando vai.
    if (c === f) L.push({ o: min(e.h), t: `${hr(e.h)} às ${hr(e.h2)} ${nome}${loc}` });
    else if (c === x) L.push({ o: min(e.h), t: `${hr(e.h)} ${nome}${ate}${loc}` });
    else if (f > x || min(e.h2) > 0) L.push({ o: -1, t: f === x ? `Até ${hr(e.h2)} ${nome}${loc}` : `${nome}${ate}${loc}` });
  }
  L.sort((a, b) => a.o - b.o);
  const tf = itens.filter((i) => i.tipo === "tf" && !i.dados.ok && i.dados.d === x).map((i) => curto(i.dados.t, 60));
  const trv = itens.some((i) => i.id === "trv:" + x);
  const P = L.map((i) => i.t).concat(tf.length ? ["A fazer: " + tf.join(", ")] : []), n = P.length;
  let s = trv && n ? "dia travado" : "", i = 0;
  for (; i < n; i++) { const q = (s ? s + " • " : "") + P[i]; if (q.length > 620) break; s = q; }
  if (i < n) s += ` • e mais ${n - i} no calendário`;
  if (!n) s = trv ? "dia travado, sem compromissos marcados" : "nada marcado, dia livre";
  const d = dt(x), nd = `${DL[d.getUTCDay()]}, ${d.getUTCDate()} de ${MS[d.getUTCMonth()]}`;
  return { quando: x === hoje ? `hoje, ${nd}` : x === soma(hoje, 1) ? `amanhã, ${nd}` : nd, texto: s, n };
}
// O que mandar nesta hora: no dia (padrão 7h) e, se ligado, na véspera (padrão 20h). Se uma rodada falhar, as 2 horas seguintes ainda mandam.
export function naHora(w: Wa, hora: number, hoje: string) {
  const R: { quem: "dia" | "vesp"; alvo: string }[] = []; if (!w.on) return R;
  const ok = (h: unknown, p: number) => { const x = Number(h ?? p); return x <= hora && x >= hora - 2; };
  if (w.dia !== false && ok(w.hd, 7)) R.push({ quem: "dia", alvo: hoje });
  if (w.vesp && ok(w.hv, 20)) R.push({ quem: "vesp", alvo: soma(hoje, 1) });
  return R;
}
export const fone = (t: unknown) => { const d = String(t ?? "").replace(/\D/g, ""); return /^[1-9]{2}9?\d{8}$/.test(d) ? "55" + d : /^55[1-9]{2}9?\d{8}$/.test(d) ? d : ""; };
