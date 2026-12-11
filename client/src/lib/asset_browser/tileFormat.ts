/** Display helpers for folder tiles: player-style durations and relative "added" dates. */

export function formatDuration(seconds: number | undefined): string {
    if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return '';
    const total = Math.round(seconds);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function startOfDay(d: Date): number {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** "today" / "yesterday" in the UI language, otherwise a short date. */
export function formatAddedDate(d: Date | undefined, locale: string, now: Date = new Date()): string {
    if (!d || Number.isNaN(d.getTime())) return '';
    const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
    if (days === 0 || days === 1) {
        return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-days, 'day');
    }
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}
