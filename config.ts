export const config = {
  title: "Plein Phare",
  capacity: 20,
  ttlHours: 24,
  durations: [10, 15, 20, 30],
  seconds: 15,
  maxText: 600,
  maxRead: 60,
  top: 5,
  avatars: 24,
  volume: 0.35,
};

export function readingSeconds(text: string) {
  const n = Math.max(text.length, text.trim().split(/\s+/).length * 5);
  if (n <= 65) return 3;
  if (n <= 100) return 5;
  if (n <= 140) return 8;
  if (n <= 190) return 12;
  return Math.min(60, Math.ceil(n / 13));
}
export function suggestedSeconds(text: string) {
  return text.length > 190 ? 30 : text.length > 100 ? 20 : config.seconds;
}
