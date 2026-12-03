export function lastSeenLabel(iso: string, now = Date.now()): string {
  const secs = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  if (secs < 60) return 'last seen just now';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `last seen ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `last seen ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'last seen yesterday';
  return `last seen ${new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}
