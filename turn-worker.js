// Relay (TURN) Kita Bisa untuk Cloudflare Worker.
// GET : memberi alamat relay dan sandi sementara (berlaku 4 jam) ke app.
// Kunci TURN TIDAK ditulis di file ini. Isi di dashboard Worker:
// Settings > Variables and Secrets:
//   TURN_KEY_ID        (Secret)
//   TURN_KEY_API_TOKEN (Secret)
//   ALLOW_ORIGIN       (Text, alamat app, mis. https://namamu.github.io)
const TTL = 14400;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allow = (env.ALLOW_ORIGIN || '').replace(/\/+$/, '');
    const cors = {'Access-Control-Allow-Origin': allow || '*', 'Access-Control-Allow-Methods': 'GET,OPTIONS', 'Vary': 'Origin'};
    const reply = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store'}});
    if (req.method === 'OPTIONS') return new Response(null, {headers: cors});
    if (req.method !== 'GET') return reply({error: 'method'}, 405);
    /* membatasi pemakaian dari situs lain (bisa dipalsukan oleh program, bukan pengaman penuh) */
    if (allow && origin !== allow) return reply({error: 'origin'}, 403);
    if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return reply({error: 'kunci belum diisi'}, 500);
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: {Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({ttl: TTL})
    });
    if (!r.ok) return reply({error: 'turn', status: r.status}, 502);
    const data = await r.json();
    return reply({iceServers: [].concat(data.iceServers || []), ttl: TTL});
  }
};
