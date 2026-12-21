// Vite resolves these to fingerprinted URLs. Only today's three <img>s fetch image bytes.
const urls = import.meta.glob<string>('../assets/home/*.webp', { eager: true, query: '?url', import: 'default' });
function art(name: string, mobile = 60, desktop = 62, y = 28) {
  return { name, src: urls['../assets/home/' + name + '.webp'], mobile, desktop, y };
}
const groups = [
  [art('Renekton', 62), art('Ahri'), art('Jhin')],
  [art('Darius', 54, 49), art('Jinx', 70), art('Thresh')],
  [art('Riven', 80), art('Ezreal', 69), art('Orianna', 80, 74, 23)],
  [art('Garen', 91), art('Ashe', 70), art('Caitlyn', 76)],
  [art('Zed', 67), art('Lux', 65), art('Leona', 79)],
  [art('Vi', 82), art('Yasuo', 93), art('Aatrox', 70)],
];
export function dailyArt(time: number) {
  const day = Math.floor(time / 86_400_000);
  return groups[((day % groups.length) + groups.length) % groups.length];
}
