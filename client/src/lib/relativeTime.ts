/** "12 minutes ago", "yesterday", or a short date after a week, in the UI language. */
export function formatRelativeTime(d: Date | undefined, locale: string, now: Date = new Date()): string {
    if (!d || Number.isNaN(d.getTime())) return '';
    const sec = Math.round((now.getTime() - d.getTime()) / 1000);
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    if (sec < 60) return rtf.format(0, 'second');
    if (sec < 3600) return rtf.format(-Math.floor(sec / 60), 'minute');
    if (sec < 86_400) return rtf.format(-Math.floor(sec / 3600), 'hour');
    if (sec < 7 * 86_400) return rtf.format(-Math.floor(sec / 86_400), 'day');
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}
