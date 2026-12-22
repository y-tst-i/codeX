/** 埋め込んだデータ（1ファイル版）か、public フォルダのファイルを読む */
export async function embedded(name: string): Promise<Uint8Array> {
  const el = document.getElementById("hk-" + name);
  if (el?.textContent) { const s = atob(el.textContent.trim()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  const r = await fetch(import.meta.env.BASE_URL + name);
  if (!r.ok) throw new Error(`内蔵データ ${name} を読めませんでした`);
  return new Uint8Array(await r.arrayBuffer());
}
