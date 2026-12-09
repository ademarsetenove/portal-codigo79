// Dá à equipe (link do ponto + PIN) um endereço para subir a foto ou o vídeo do checklist.
import { createClient } from 'jsr:@supabase/supabase-js@2';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json' };
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: H });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: H });
  if (req.method !== 'POST') return out({ r: 'metodo' }, 405);
  let b: { l?: string; id?: string; pin?: string; ext?: string };
  try { b = await req.json(); } catch { return out({ r: 'invalido' }, 400); }
  const l = String(b.l || ''), cnpj = l.split('-')[0].replace(/\D/g, '');
  if (cnpj.length !== 14) return out({ r: 'link' }, 403);
  const { data: r, error } = await sb.rpc('ponto_app', { p: { l, id: String(b.id || ''), pin: String(b.pin || ''), op: 'ver' } });
  if (error || !r || r.r !== 'ok') return out({ r: (r && r.r) || 'erro' }, 403);
  const ext = ['mp4', 'webm', 'mov'].includes(String(b.ext)) ? String(b.ext) : 'jpg';
  const path = `${cnpj}/ck/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
  const { data, error: e2 } = await sb.storage.from('midia').createSignedUploadUrl(path);
  if (e2 || !data) return out({ r: 'erro' }, 500);
  return out({ r: 'ok', path, token: data.token });
});
