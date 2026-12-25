// Pengirim notifikasi Kita Bisa untuk Cloudflare Worker (gratis).
// GET  : memberi kunci publik ke app.
// POST : {sub, msg} dienkripsi (RFC 8291) lalu diteruskan ke layanan push HP.
// Isi dua kunci di bawah. Jangan simpan kunci privat di repo publik.
const VAPID_PUBLIC = 'ISI_KUNCI_PUBLIK';
const VAPID_PRIVATE = 'ISI_KUNCI_PRIVAT';

const HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const CORS = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type'};
const enc = new TextEncoder();
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
const join = (...a) => { const o = new Uint8Array(a.reduce((n,x)=>n+x.length,0)); let i=0; for (const x of a) { o.set(x,i); i+=x.length; } return o; };
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF', hash:'SHA-256', salt, info}, k, len*8));
}
async function encrypt(sub, text) {
  const uaPub = unb64(sub.keys.p256dh), auth = unb64(sub.keys.auth);
  const as = await crypto.subtle.generateKey({name:'ECDH', namedCurve:'P-256'}, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, {name:'ECDH', namedCurve:'P-256'}, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH', public:uaKey}, as.privateKey, 256));
  const ikm = await hkdf(auth, shared, join(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = await crypto.subtle.encrypt({name:'AES-GCM', iv:nonce}, key, join(enc.encode(text), new Uint8Array([2])));
  return join(salt, new Uint8Array([0,0,16,0]), new Uint8Array([asPub.length]), asPub, new Uint8Array(body));
}
async function vapid(endpoint) {
  const pub = unb64(VAPID_PUBLIC);
  const key = await crypto.subtle.importKey('jwk', {kty:'EC', crv:'P-256', x:b64(pub.slice(1,33)), y:b64(pub.slice(33)), d:VAPID_PRIVATE}, {name:'ECDSA', namedCurve:'P-256'}, false, ['sign']);
  const part = o => b64(enc.encode(JSON.stringify(o)));
  const data = part({typ:'JWT', alg:'ES256'}) + '.' + part({aud:new URL(endpoint).origin, exp:Math.floor(Date.now()/1000)+3600*12, sub:'mailto:kitabisa@example.com'});
  const sig = await crypto.subtle.sign({name:'ECDSA', hash:'SHA-256'}, key, enc.encode(data));
  return 'vapid t=' + data + '.' + b64(sig) + ', k=' + VAPID_PUBLIC;
}
export default {
  async fetch(req) {
    const reply = (o, status=200) => new Response(JSON.stringify(o), {status, headers:{...CORS, 'Content-Type':'application/json'}});
    if (req.method === 'OPTIONS') return new Response(null, {headers:CORS});
    if (req.method === 'GET') return reply({key:VAPID_PUBLIC});
    if (req.method !== 'POST') return reply({error:'method'}, 405);
    try {
      const {sub, msg} = await req.json();
      const url = new URL(sub.endpoint);
      if (url.protocol !== 'https:' || !HOSTS.test(url.hostname)) return reply({error:'endpoint'}, 400);
      const r = await fetch(sub.endpoint, {method:'POST', headers:{'Content-Encoding':'aes128gcm', 'Content-Type':'application/octet-stream', TTL:'86400', Urgency:'high', Authorization:await vapid(sub.endpoint)}, body:await encrypt(sub, JSON.stringify(msg).slice(0,2000))});
      return reply({status:r.status}, r.ok ? 200 : 502);
    } catch (e) { return reply({error:'bad request'}, 400); }
  }
};
