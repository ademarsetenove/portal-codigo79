// Escala da semana em uma linha só (o modelo da Meta não aceita quebra de linha).
// dia.esc[semana][pessoa] = 7 letras; dia.eh[semana][pessoa] = {turma: [chegada, intervalo, volta, saída], x: {dia: {k: turma, h: [...]}}}.
const DS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const TN: Record<string, string> = { F: "folga", M: "manhã", T: "tarde", N: "noite", D: "dobra", "1": "turma 1", "2": "turma 2", "3": "turma 3" };
type X = Record<string, { k?: string; h?: string[] }>;
export type Horas = { x?: X } & Record<string, unknown>;
export function escalaTx(v: string[], o?: Horas | null): string {
  const G: { tx: string; d: string[]; folga: boolean }[] = [];
  v.slice(0, 7).forEach((t, i) => {
    if (!t) return;
    const e = o?.x?.[i], h = t === "F" ? null : (e && e.k === t ? e.h : o?.[t] as string[] | undefined);
    const tx = h && h[0] && h[3] ? `${h[0]} às ${h[3]}${h[1] && h[2] ? ` (intervalo ${h[1]} às ${h[2]})` : ""}` : TN[t] || "a combinar";
    const g = G.find((x) => x.tx === tx);
    if (g) g.d.push(DS[i]); else G.push({ tx, d: [DS[i]], folga: t === "F" });
  });
  return G.sort((a, b) => +a.folga - +b.folga).map((g) => `${g.d.join(", ")}: ${g.tx}`).join("; ");
}
