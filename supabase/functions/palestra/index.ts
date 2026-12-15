// Kit de imprensa das palestras do Ademar (link público #palestra/<tk>).
// acao 'ver': devolve o kit (consultor_dados k='cons' -> pal) com URLs assinadas das fotos e do PDF (bucket privado materiais/palestras).
// acao 'pedir': grava o pedido do contratante em palestra_pedidos (até 30 por dia por link).
import { createClient } from 'jsr:@supabase/supabase-js@2';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json' };
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: H });
const S = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
// deno-lint-ignore no-explicit-any
type A = any;
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: H });
  if (req.method !== 'POST') return out({ r: 'metodo' }, 405);
  let b: A;
  try { b = await req.json(); } catch { return out({ r: 'invalido' }, 400); }
  const tk = S(b.tk, 40).replace(/[^a-z0-9]/g, '');
  if (tk.length < 8) return out({ r: 'link' }, 404);
  const { data: row } = await sb.from('consultor_dados').select('dados').eq('k', 'cons').maybeSingle();
  const P: A = row && row.dados && row.dados.pal;
  if (!P || P.tk !== tk || !P.on) return out({ r: 'link' }, 404);
  const mt = (ref: unknown) => typeof ref === 'string' && ref.startsWith('mt:palestras/') ? ref.slice(3) : '';
  const sign = async (path: string, dl?: string) => {
    if (!path) return '';
    const { data } = await sb.storage.from('materiais').createSignedUrl(path, 4 * 3600, dl ? { download: dl } : undefined);
    return data ? data.signedUrl : '';
  };
  if (b.acao === 'ver') {
    const fotos = await Promise.all((P.fotos || []).slice(0, 40).map(async (f: A) => {
      const p = mt(f.f), t = mt(f.t) || p, ext = (p.split('.').pop() || 'jpg');
      return { id: f.id, n: S(f.n, 80), w: f.w || 0, h: f.h || 0, kb: f.kb || 0, cr: S(f.cr, 80), ext, u: await sign(t), d: await sign(p, `${S(f.n, 60) || 'foto'}.${ext}`) };
    }));
    const pdf = P.pdf && mt(P.pdf.f) ? { n: S(P.pdf.n, 80), u: await sign(mt(P.pdf.f), 'release.pdf') } : null;
    const d = {
      nome: S(P.nome, 80), tit: S(P.tit, 240), rel: S(P.rel, 5000), curta: S(P.curta, 600),
      temas: (P.temas || []).filter((x: A) => x && x.t).slice(0, 20).map((x: A) => ({ t: S(x.t, 120), d: S(x.d, 600) })),
      fmts: (P.fmts || []).slice(0, 10).map((x: A) => S(x, 40)), durs: (P.durs || []).slice(0, 10).map((x: A) => S(x, 20)),
      pub: S(P.pub, 800), rider: S(P.rider, 1500), logi: S(P.logi, 800), eventos: S(P.eventos, 2000),
      contato: { n: S(P.contato?.n, 80), w: S(P.contato?.w, 15).replace(/\D/g, ''), e: S(P.contato?.e, 120) },
      redes: { ig: S(P.redes?.ig, 200), yt: S(P.redes?.yt, 200), li: S(P.redes?.li, 200), site: S(P.redes?.site, 200) },
      fotos: fotos.filter((f) => f.u), capa: P.capa || null, pdf,
    };
    return out({ r: 'ok', d });
  }
  if (b.acao === 'pedir') {
    const p: A = b.p || {};
    const ped = {
      tk, evento: S(p.evento, 140), data: /^\d{4}-\d{2}-\d{2}$/.test(String(p.data || '')) ? p.data : null, cidade: S(p.cidade, 80),
      publico: S(p.publico, 7).replace(/\D/g, ''), formato: S(p.formato, 40), nome: S(p.nome, 100), empresa: S(p.empresa, 100),
      whats: S(p.whats, 20).replace(/\D/g, ''), email: S(p.email, 120), msg: S(p.msg, 1500),
    };
    if (ped.evento.length < 2 || ped.nome.length < 2 || (ped.whats.length < 10 && !/.+@.+\..+/.test(ped.email))) return out({ r: 'dados', msg: 'Confira o nome do evento, o seu nome e um contato, por favor.' });
    const desde = new Date(Date.now() - 864e5).toISOString();
    const { count } = await sb.from('palestra_pedidos').select('id', { count: 'exact', head: true }).gte('criado_em', desde);
    if ((count || 0) >= 30) return out({ r: 'limite', msg: 'Recebemos muitos pedidos hoje. Fale com a gente pelo WhatsApp, por favor.' });
    const { error } = await sb.from('palestra_pedidos').insert(ped);
    if (error) return out({ r: 'erro', msg: 'Não consegui enviar agora. Tente de novo, por favor.' }, 500);
    return out({ r: 'ok' });
  }
  return out({ r: 'acao' }, 400);
});
