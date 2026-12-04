// Notificações do próprio app (Web Push, RFC 8291/8292) — sem biblioteca externa.
// As chaves VAPID ficam nas variáveis de ambiente VAPID_PUBLICA, VAPID_PRIVADA e VAPID_CONTATO.
import crypto from 'node:crypto';

const b64u = (b) => Buffer.from(b).toString('base64url');
const deB64u = (s) => Buffer.from(String(s || ''), 'base64url');

export function temVapid() {
  return !!(process.env.VAPID_PUBLICA && process.env.VAPID_PRIVADA);
}
export const vapidPublica = () => process.env.VAPID_PUBLICA || '';

function hkdf(salt, ikm, info, tam) {
  const prk = crypto.createHmac('sha256', salt).update(ikm).digest();
  return crypto.createHmac('sha256', prk).update(Buffer.concat([info, Buffer.from([1])])).digest().subarray(0, tam);
}

// Corpo cifrado no formato aes128gcm, do jeito que o navegador espera.
export function cifra(texto, p256dh, auth) {
  const ua = deB64u(p256dh), segredo = deB64u(auth);
  if (ua.length !== 65 || segredo.length !== 16) throw new Error('inscrição inválida');
  const ec = crypto.createECDH('prime256v1');
  ec.generateKeys();
  const as = ec.getPublicKey();
  const comum = ec.computeSecret(ua);
  const sal = crypto.randomBytes(16);
  const ikm = hkdf(segredo, comum, Buffer.concat([Buffer.from('WebPush: info\0'), ua, as]), 32);
  const chave = hkdf(sal, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(sal, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const cifrador = crypto.createCipheriv('aes-128-gcm', chave, nonce);
  const claro = Buffer.concat([Buffer.from(texto, 'utf8'), Buffer.from([2])]); // 0x02 = último bloco
  const corpo = Buffer.concat([cifrador.update(claro), cifrador.final(), cifrador.getAuthTag()]);
  const tamRegistro = Buffer.alloc(4); tamRegistro.writeUInt32BE(4096);
  return Buffer.concat([sal, tamRegistro, Buffer.from([as.length]), as, corpo]);
}

// Só para teste: desfaz a cifra com a chave privada da inscrição.
export function decifra(pacote, privadaB64, auth) {
  const sal = pacote.subarray(0, 16);
  const tamChave = pacote[20];
  const as = pacote.subarray(21, 21 + tamChave);
  const corpo = pacote.subarray(21 + tamChave);
  const ec = crypto.createECDH('prime256v1');
  ec.setPrivateKey(deB64u(privadaB64));
  const ua = ec.getPublicKey();
  const comum = ec.computeSecret(as);
  const ikm = hkdf(deB64u(auth), comum, Buffer.concat([Buffer.from('WebPush: info\0'), ua, as]), 32);
  const chave = hkdf(sal, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(sal, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const d = crypto.createDecipheriv('aes-128-gcm', chave, nonce);
  d.setAuthTag(corpo.subarray(corpo.length - 16));
  const claro = Buffer.concat([d.update(corpo.subarray(0, corpo.length - 16)), d.final()]);
  return claro.subarray(0, claro.length - 1).toString('utf8');
}

function jwtVapid(endpoint) {
  const pub = deB64u(process.env.VAPID_PUBLICA);
  const chave = crypto.createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', d: b64u(deB64u(process.env.VAPID_PRIVADA)), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
    format: 'jwk',
  });
  const cabeca = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const corpo = b64u(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 11 * 3600,
    sub: process.env.VAPID_CONTATO || 'mailto:contato@site-raiane-dias.vercel.app',
  }));
  const assinatura = crypto.sign('sha256', Buffer.from(cabeca + '.' + corpo), { key: chave, dsaEncoding: 'ieee-p1363' });
  return cabeca + '.' + corpo + '.' + b64u(assinatura);
}

// Devolve 'ok', 'sumiu' (inscrição morta, pode apagar) ou 'erro'.
export async function envia(inscricao, dados, segundos = 6) {
  if (!temVapid()) return 'erro';
  const corpo = cifra(JSON.stringify(dados), inscricao.p256dh, inscricao.auth);
  const corta = AbortSignal.timeout ? AbortSignal.timeout(segundos * 1000) : undefined;
  try {
    const r = await fetch(inscricao.endpoint, {
      method: 'POST',
      headers: {
        TTL: '86400',
        Urgency: 'high',
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        Authorization: 'vapid t=' + jwtVapid(inscricao.endpoint) + ', k=' + process.env.VAPID_PUBLICA,
      },
      body: corpo,
      signal: corta,
    });
    if (r.status === 404 || r.status === 410) return 'sumiu';
    return r.ok ? 'ok' : 'erro';
  } catch (e) {
    return 'erro';
  }
}

// Avisa todos os aparelhos e devolve os endpoints que não existem mais.
export async function avisaTodos(inscricoes, dados) {
  const mortas = [];
  await Promise.all((inscricoes || []).map(async (i) => {
    if ((await envia(i, dados)) === 'sumiu') mortas.push(i.endpoint);
  }));
  return mortas;
}
