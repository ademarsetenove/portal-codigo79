/* Lembrete automático da escala: `node --experimental-strip-types scripts/teste-escala-whats.mts` */
import { escalaTx } from "../supabase/functions/whatsapp/escala.ts";
let f = 0; const eq = (a: string, b: string, m: string) => { const ok = a === b; if (!ok) f++; console.log((ok ? "OK    " : "FALHA ") + m + (ok ? "" : " → " + a)) };
const h = ["14:20", "16:00", "17:00", "23:20"];
eq(escalaTx(["1", "F", "1", "1", "1", "1", "F"], { 1: h }), "seg, qua, qui, sex, sáb: 14:20 às 23:20 (intervalo 16:00 às 17:00); ter, dom: folga", "turma com horário");
eq(escalaTx(["1", "1", "F", "", "", "", ""], { 1: h, x: { 1: { k: "1", h: ["18:00", "", "", "23:00"] } } }), "seg: 14:20 às 23:20 (intervalo 16:00 às 17:00); ter: 18:00 às 23:00; qua: folga", "dia diferente, sem intervalo e dias vazios");
eq(escalaTx(["2", "F", "N", "D", "F", "3", "1"], null), "seg: turma 2; qua: noite; qui: dobra; sáb: turma 3; dom: turma 1; ter, sex: folga", "sem horário, mostra a turma ou o turno antigo");
eq(escalaTx(["2"], { x: { 0: { k: "1", h } } }), "seg: turma 2", "horário de outra turma não vale");
process.exit(f ? 1 : 0);
