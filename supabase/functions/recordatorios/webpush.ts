// webpush.ts — Envío de Web Push sin librerías, solo con WebCrypto.
// Cifrado del mensaje: RFC 8291 (aes128gcm, RFC 8188). Identificación del servidor: VAPID (RFC 8292).

const enc = new TextEncoder();

/** Bytes sobre un ArrayBuffer normal (lo que piden WebCrypto y fetch). */
type Bytes = Uint8Array<ArrayBuffer>;

export function b64u(bytes: Bytes): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function unb64u(str: string): Bytes {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function concat(...parts: Bytes[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

async function hmac(key: Bytes, data: Bytes): Promise<Bytes> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

/** Claves VAPID: pública sin comprimir (65 bytes) y privada `d` (32 bytes), ambas en base64url. */
export type Vapid = { publicKey: string; privateKey: string; subject: string };

async function vapidHeader(endpoint: string, vapid: Vapid): Promise<string> {
  const pub = unb64u(vapid.publicKey);
  const key = await crypto.subtle.importKey('jwk', {
    kty: 'EC', crv: 'P-256', d: vapid.privateKey,
    x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true
  }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: vapid.subject
  })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body)));
  return 'vapid t=' + head + '.' + body + '.' + b64u(sig) + ', k=' + vapid.publicKey;
}

/** Cifra `payload` para una suscripción (p256dh y auth en base64url). Devuelve el cuerpo aes128gcm. */
export async function encrypt(payload: Bytes, p256dh: string, authSecret: string, salt?: Bytes): Promise<Bytes> {
  const uaPublic = unb64u(p256dh);
  const auth = unb64u(authSecret);
  salt = salt || crypto.getRandomValues(new Uint8Array(16));

  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));

  // RFC 8291 §3.4
  const prkKey = await hmac(auth, shared);
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])));
  // RFC 8188 §2.2
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const plain = concat(payload, new Uint8Array([2])); // 0x02 = último (y único) registro
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain));

  const rs = 4096;
  const header = concat(salt, new Uint8Array([rs >>> 24, (rs >>> 16) & 255, (rs >>> 8) & 255, rs & 255, asPublic.length]), asPublic);
  return concat(header, cipher);
}

export type Sub = { endpoint: string; p256dh: string; auth: string };

/** Envía un mensaje. Devuelve el código HTTP del servicio push (201 = aceptado; 404/410 = suscripción caducada). */
/**
 * `topic` (opcional, hasta 32 caracteres [A-Za-z0-9_-]): el servicio Push sustituye un mensaje aún no
 * entregado con el mismo topic, así un reintento no llega como dos avisos.
 * La petición se corta a los 10 s (un error de red se trata como resultado ambiguo).
 */
export async function sendPush(sub: Sub, data: unknown, vapid: Vapid, ttl = 3600, topic?: string): Promise<number> {
  const body = await encrypt(enc.encode(JSON.stringify(data)), sub.p256dh, sub.auth);
  const headers: Record<string, string> = {
    Authorization: await vapidHeader(sub.endpoint, vapid),
    'Content-Encoding': 'aes128gcm',
    'Content-Type': 'application/octet-stream',
    TTL: String(ttl),
    Urgency: 'normal'
  };
  if (topic && /^[A-Za-z0-9_-]{1,32}$/.test(topic)) headers.Topic = topic;
  const res = await fetch(sub.endpoint, { method: 'POST', headers, body, signal: AbortSignal.timeout(10000) });
  await res.body?.cancel();
  return res.status;
}

export { vapidHeader };
