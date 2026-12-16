/** Fetches and decodes race chunks off the main thread (see format.ts). */
import { decodeChunk, type Chunk } from "./format";

const ctx = self as unknown as Worker;

async function load(url: string, given?: ArrayBuffer): Promise<ArrayBuffer> {
  let buf: ArrayBuffer;
  if (given) buf = given; // already downloaded (the Claude app fetches through the PC)
  else {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status}`);
    buf = await r.arrayBuffer();
  }
  const head = new Uint8Array(buf, 0, 2);
  // R2 serves chunks with Content-Encoding gzip (the browser unpacks them); this site serves the raw .gz bytes
  if (head[0] === 0x1f && head[1] === 0x8b) {
    const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"));
    buf = await new Response(stream).arrayBuffer();
  }
  return buf;
}

ctx.onmessage = async (e: MessageEvent<{ id: number; url: string; buf?: ArrayBuffer; error?: string }>) => {
  const { id, url, buf, error } = e.data;
  try {
    if (error) throw new Error(error);
    const chunk: Chunk = decodeChunk(await load(url, buf));
    ctx.postMessage({ id, chunk }, [chunk.t.buffer as ArrayBuffer]);
  } catch (err) {
    ctx.postMessage({ id, error: String(err) });
  }
};
