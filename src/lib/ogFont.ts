/**
 * next/og の画像に使う字体。サイトと同じ Zen Maru Gothic を、画像に使う文字だけ取り寄せる。
 * 日本語の全字形を持つと数MBになるので、Google Fonts の text= で必要な字だけにする。
 * 取れなかったときは null（既定の字体で描く）。
 */
export async function loadZenMaruGothic(text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=Zen+Maru+Gothic:wght@700&text=${encodeURIComponent(text)}`
    ).then((r) => r.text());
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!url) return null;
    const res = await fetch(url);
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}
