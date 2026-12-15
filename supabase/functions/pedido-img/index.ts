// Link curto da imagem do pedido (15/12, pedido do Ademar: o link assinado do Storage era enorme no WhatsApp).
// portalcodigo79.com.br/p/<cnpj>/<aammdd><id> (rewrite no vercel.json) chega aqui como ?c=<cnpj>&i=<aammdd><id>
// e devolve a imagem de midia/<cnpj>/pedidos/<20aa-mm-dd>/<id>.jpg. Só serve imagens de pedido, nada mais.
import { createClient } from 'jsr:@supabase/supabase-js@2';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
Deno.serve(async (req) => {
  const u = new URL(req.url);
  const c = String(u.searchParams.get('c') || '').replace(/\D/g, '');
  const i = String(u.searchParams.get('i') || '').toLowerCase().replace(/\.jpg$/, '');
  const m = /^(\d{2})(\d{2})(\d{2})([a-z0-9]{8,16})$/.exec(i);
  if (c.length !== 14 || !m) return new Response('Link inválido', { status: 404 });
  const path = `${c}/pedidos/20${m[1]}-${m[2]}-${m[3]}/${m[4]}.jpg`;
  const { data, error } = await sb.storage.from('midia').download(path);
  if (error || !data) return new Response('Imagem não encontrada', { status: 404 });
  return new Response(data, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'Content-Disposition': 'inline; filename="pedido.jpg"' } });
});
