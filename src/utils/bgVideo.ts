const BG_VIDEOS = [
  'https://pub-836f02162e11491e8dc860b0e4f2bf6c.r2.dev/compressed/171240-845081829_medium.mp4',
  'https://pub-836f02162e11491e8dc860b0e4f2bf6c.r2.dev/compressed/172529-847499878_medium.mp4',
  'https://pub-836f02162e11491e8dc860b0e4f2bf6c.r2.dev/compressed/184447-873483812_medium.mp4',
  'https://pub-836f02162e11491e8dc860b0e4f2bf6c.r2.dev/compressed/188904-884171146_medium.mp4',
  'https://pub-836f02162e11491e8dc860b0e4f2bf6c.r2.dev/compressed/190724-888525709_medium.mp4',
  'https://pub-836f02162e11491e8dc860b0e4f2bf6c.r2.dev/compressed/202171-917314719_medium.mp4',
  'https://pub-836f02162e11491e8dc860b0e4f2bf6c.r2.dev/compressed/227262_medium.mp4',
  'https://pub-836f02162e11491e8dc860b0e4f2bf6c.r2.dev/compressed/227799_medium.mp4',
  'https://pub-836f02162e11491e8dc860b0e4f2bf6c.r2.dev/compressed/229254_medium.mp4',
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
