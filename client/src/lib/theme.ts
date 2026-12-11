/**
 * Light/dark theme following the system setting: Catppuccin Latte or Mocha.
 * Sets `data-theme` on <html> for the CSS tokens and the `dark` class for Tailwind/Flowbite.
 */
export function applyTheme(light: boolean): void {
    const root = document.documentElement;
    root.dataset.theme = light ? 'light' : 'dark';
    root.classList.toggle('dark', !light);
}

export function watchSystemTheme(
    query: () => MediaQueryList = () => window.matchMedia('(prefers-color-scheme: light)'),
): void {
    const mql = query();
    applyTheme(mql.matches);
    mql.addEventListener('change', (e) => applyTheme(e.matches));
}
