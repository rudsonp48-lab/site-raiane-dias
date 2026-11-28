// Leitura e gravação da agenda no Vercel Blob.
// O arquivo é gravado com sufixo aleatório (endereço não adivinhável) e as
// versões anteriores são apagadas, para não deixar cópias com dados das clientes.
import { put, list, del } from '@vercel/blob';

const PREFIXO = 'agenda/estado';

export async function lerEstado() {
  const { blobs } = await list({ prefix: PREFIXO });
  if (!blobs || !blobs.length) return { bruto: null, antigas: [] };
  const ordenados = blobs.slice().sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
  let bruto = null;
  try {
    const r = await fetch(ordenados[0].url, { cache: 'no-store' });
    if (r.ok) bruto = await r.json();
  } catch (e) { /* mantém null e recria do zero */ }
  return { bruto, antigas: ordenados.map((b) => b.url) };
}

export async function gravarEstado(estado, antigas = []) {
  const r = await put(PREFIXO + '.json', JSON.stringify(estado), {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: true,
    cacheControlMaxAge: 60,
  });
  if (antigas.length) {
    try { await del(antigas); } catch (e) { /* limpeza é best-effort */ }
  }
  return r.url;
}
