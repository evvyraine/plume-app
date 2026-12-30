const embedded = window.resources || {};
export async function asset(file: string) {
  if (embedded[file])
    return Uint8Array.from(atob(embedded[file]), (c) => c.charCodeAt(0)).buffer;
  const res = await fetch(file);
  if (!res.ok) throw Error(file);
  return res.arrayBuffer();
}
export async function unpack(buf: ArrayBuffer) {
  if (new Uint8Array(buf)[0] !== 31) return buf;
  return new Response(
    new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
}
