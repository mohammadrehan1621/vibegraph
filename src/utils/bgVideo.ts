const BG_VIDEOS = [
  '/hero-bg.mp4',
  '/hero-bg-2.mp4',
  '/hero-bg-3.mp4',
  '/hero-bg-4.mp4',
  '/hero-bg-5.mp4',
  '/hero-bg-6.mp4',
  '/hero-bg-7.mp4',
  '/hero-bg-8.mp4',
  '/hero-bg-9.mp4',
];

export function pickRandomBgVideo(): string {
  try {
    const last = sessionStorage.getItem('vg_last_bg_video');
    const pool = BG_VIDEOS.filter((v) => v !== last);
    const chosen = pool[Math.floor(Math.random() * pool.length)] || BG_VIDEOS[0];
    sessionStorage.setItem('vg_last_bg_video', chosen);
    return chosen;
  } catch {
    return BG_VIDEOS[Math.floor(Math.random() * BG_VIDEOS.length)] || BG_VIDEOS[0];
  }
}
