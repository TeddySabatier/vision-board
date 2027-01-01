// Saving and sharing files. Returns 'saved' | 'shared' | 'cancelled'.

const isCancel = (e) => e?.name === 'AbortError' || /cancel/i.test(String(e?.code ?? ''));

const toFile = (blob, filename) =>
  new File([blob], filename, { type: blob.type || 'application/octet-stream' });

export async function saveFile(blob, filename) {
  // Inside a Claude artifact plain downloads are blocked; the host offers its own.
  let host = null;
  try { host = await window.claude?.use?.('downloads'); } catch { /* not offered: use a link */ }
  if (host?.save) {
    try {
      const r = await host.save({ filename, data: blob });
      return r === 'cancelled' || r?.cancelled || r?.status === 'cancelled' ? 'cancelled' : 'saved';
    } catch (e) {
      if (isCancel(e)) return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // slow phones read the blob late
  return 'saved';
}

export async function shareFile(blob, filename, text) {
  const data = { files: [toFile(blob, filename)] };
  if (text) data.text = text;
  let ok = false;
  try { ok = !!navigator.share && !!navigator.canShare?.(data); } catch { /* treated as no */ }
  if (!ok) return saveFile(blob, filename);
  try {
    await navigator.share(data);
    return 'shared';
  } catch (e) {
    if (isCancel(e)) return 'cancelled';
    return saveFile(blob, filename); // e.g. the tap was too long ago, or a blocked iframe
  }
}

export function canShareFiles() {
  try {
    return !!navigator.share && !!navigator.canShare?.({
      files: [new File([new Uint8Array(1)], 'a.png', { type: 'image/png' })],
    });
  } catch { return false; }
}
