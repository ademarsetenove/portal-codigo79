/* Resumo da agenda que vai no WhatsApp. Rodar: node --experimental-strip-types scripts/teste-agenda-whats.mts */
import { bate, fone, naHora, para, resumo } from '../supabase/functions/agenda-whats/resumo.ts';
let f = 0, n = 0; const t = (x: string, a: unknown, b: unknown) => { n++; const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) f++; console.log(ok ? 'OK    ' : 'FALHOU', x, ok ? '' : JSON.stringify(a)) };
const ev = (id: string, dados: object) => ({ id, tipo: 'ev', dados: dados as Record<string, unknown> });
const L = [ev('a', { t: 'Mix Arretado', d: '2027-01-11', d2: '2027-01-11', h: '12:00', h2: '13:30', loc: 'João Pessoa' }), ev('b', { t: 'Café', d: '2027-01-04', d2: '2027-01-04', h: '08:00', h2: '09:00', rep: { f: 'w' }, ex: ['2027-01-18'] }),
  ev('c', { t: 'Férias', ad: true, d: '2027-01-04', d2: '2027-01-07', via: { hi: '07:00', hv: '23:55' } }), ev('d', { t: 'Baldini', d: '2027-01-12', d2: '2027-01-13', h: '20:30', h2: '00:30' }), { id: 'trv:2027-01-18', tipo: 'cfg', dados: { trv: 1 } }, { id: 'x', tipo: 'tf', dados: { t: 'Pagar boleto', d: '2027-01-11' } }, { id: 'y', tipo: 'tf', dados: { t: 'Feita', d: '2027-01-11', ok: '2027-01-10' } }];
const r = (x: string, h = x, e: never[] = []) => resumo(L, e, x, h);
t('dia normal, em ordem, com repetição e tarefa', r('2027-01-11'), { quando: 'hoje, segunda, 11 de janeiro', texto: '8h às 9h Café • 12h às 13h30 Mix Arretado, João Pessoa • A fazer: Pagar boleto', n: 3 });
t('primeiro dia da viagem', r('2027-01-04').texto, 'Férias até 7/1, ida às 7h • 8h às 9h Café'); t('meio da viagem', r('2027-01-05').texto, 'Férias até 7/1'); t('volta', r('2027-01-07').texto, 'Férias, volta às 23h55');
t('passa da meia-noite', [r('2027-01-12').texto, r('2027-01-13').texto], ['20h30 Baldini até 13/1', 'Até 0h30 Baldini']); t('travado e exceção da repetição', r('2027-01-18'), { quando: 'hoje, segunda, 18 de janeiro', texto: 'dia travado, sem compromissos marcados', n: 0 });
t('véspera diz amanhã; virada do ano', resumo([], [], '2027-01-01', '2026-12-31'), { quando: 'amanhã, sexta, 1 de janeiro', texto: 'nada marcado, dia livre', n: 0 });
const M = resumo([...Array(40)].map((_, i) => ev('m' + i, { t: 'Compromisso bem comprido\nnúmero ' + i, d: '2027-01-11', d2: '2027-01-11', h: '10:00', h2: '11:00' })), [], '2027-01-11', '2027-01-11').texto;
t('dia cheio cabe no limite, sem quebra de linha', [M.length < 680, /e mais \d+ no calendário$/.test(M), /[\n\t]| {4}/.test(M)], [true, true, false]);
t('todo mês no dia 31', [bate('m', '2027-01-31', '2027-02-28'), bate('m', '2027-01-31', '2027-03-30')], [true, false]);
{ const I = [ev('a', { t: 'Médico', cat: 'pes', d: '2027-01-11', h: '08:00', h2: '09:00' }), ev('b', { t: 'Cliente X', cat: 'cli', d: '2027-01-11', h: '10:00', h2: '11:00' }), ev('c', { t: 'Sem categoria', d: '2027-01-11', h: '12:00', h2: '13:00' }), L[5]], E = [{ t: 'Encontro: Y', d: '2027-01-11', d2: '2027-01-11', h: '15:00', h2: '16:00' }];
  const q = (cats: string[]) => { const f = para({ id: 'p', cats }, I, E); return resumo(f.itens, f.enc, '2027-01-11', '2027-01-11').texto };
  t('outra pessoa: só as categorias dela, sem pessoal e sem tarefas', q(['cli', 'tra']), '10h às 11h Cliente X • 15h às 16h Encontro: Y'); t('outra pessoa: sem Clientes não vê encontro', q(['tra']), 'nada marcado, dia livre'); t('outra pessoa: sem categoria escolhida não vê nada', q([]), 'nada marcado, dia livre') }
t('desligado não manda', naHora({ dia: true, hd: 7 }, 7, '2027-01-11'), []); t('7h manda o dia', naHora({ on: true }, 7, '2027-01-11'), [{ quem: 'dia', alvo: '2027-01-11' }]); t('fora da hora não manda', [naHora({ on: true }, 6, '2027-01-11'), naHora({ on: true }, 10, '2027-01-11')], [[], []]);
t('véspera às 20h', naHora({ on: true, vesp: true }, 20, '2027-01-31'), [{ quem: 'vesp', alvo: '2027-02-01' }]); t('só véspera', naHora({ on: true, dia: false, vesp: true }, 7, '2027-01-31'), []);
t('número', ['(83) 98888-7777', '5583988887777', '8388', ''].map(fone), ['5583988887777', '5583988887777', '', '']);
console.log(`${n - f} de ${n} passaram.`); process.exit(f ? 1 : 0);
