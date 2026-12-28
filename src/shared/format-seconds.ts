// "4:05", "1:02:05": whole seconds, the minutes in two digits once there are hours. A time left rounds up, so it reads
// 0:00 only once nothing is left; a duration rounds to the nearest second.
export function formatSeconds(seconds: number, rounding: 'nearest' | 'up' = 'nearest'): string {
  const whole = Math.max(0, rounding === 'up' ? Math.ceil(seconds - 1e-9) : Math.round(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}
