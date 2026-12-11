/**
 * Tests for i18n module
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { get } from 'svelte/store';
import { locale, setLocale, chooseLocale, initLocale, t, availableLocales, SUPPORTED_LOCALES } from '@/i18n';

function setBrowser(language: string, languages: string[]) {
    Object.defineProperty(window.navigator, 'language', { writable: true, configurable: true, value: language });
    Object.defineProperty(window.navigator, 'languages', { writable: true, configurable: true, value: languages });
}

describe('i18n', () => {
    beforeEach(() => {
        // Reset locale to default before each test
        setLocale('en');
        // Clear localStorage
        localStorage.clear();
        // Clear any document.documentElement.lang
        if (typeof document !== 'undefined') {
            document.documentElement.lang = '';
        }
    });

    describe('setLocale', () => {
        it('should set a valid locale', () => {
            setLocale('de');
            expect(get(locale)).toBe('de');
        });

        it('should fall back to "en" for invalid locale', () => {
            setLocale('invalid-locale');
            expect(get(locale)).toBe('en');
        });

        it('does not store an automatic choice', () => {
            setLocale('de');
            expect(localStorage.getItem('psyrev_locale')).toBeNull();
        });

        it('stores the language the user picks', () => {
            chooseLocale('de');
            expect(get(locale)).toBe('de');
            expect(localStorage.getItem('psyrev_locale')).toBe('de');
        });

        it('should set document.documentElement.lang', () => {
            setLocale('de');
            if (typeof document !== 'undefined') {
                expect(document.documentElement.lang).toBe('de');
            }
        });

        it('should support all locales defined in translations', () => {
            // Test that all locales work
            setLocale('en');
            expect(get(locale)).toBe('en');

            setLocale('de');
            expect(get(locale)).toBe('de');
        });
    });

    describe('initLocale', () => {
        it('should use stored locale when available', () => {
            localStorage.setItem('psyrev_locale', 'de');
            initLocale('en', ['en', 'de']);
            expect(get(locale)).toBe('de');
        });

        it('should use config default when no stored locale', () => {
            initLocale('de', ['en', 'de']);
            expect(get(locale)).toBe('de');
        });

        it('should fall back to browser language when no stored or config default', () => {
            setBrowser('de-AT', ['de-AT']);

            initLocale(null, ['en', 'de']);
            expect(get(locale)).toBe('de');
        });

        it('should respect allowed locales list', () => {
            localStorage.setItem('psyrev_locale', 'de');
            initLocale(null, ['en']); // Only allow 'en'
            expect(get(locale)).toBe('en'); // Should fall back since 'de' not allowed
        });

        it('should use first allowed locale as ultimate fallback', () => {
            setBrowser('ab-CD', ['ab-CD']);

            // Use 'de' as the first locale to ensure we're actually picking the first one,
            // not just defaulting to English
            initLocale(null, ['de', 'en']);
            expect(get(locale)).toBe('de');
        });

        it('should handle browser language with region codes', () => {
            setBrowser('de-DE', ['de-DE']);

            initLocale(null, ['en', 'de']);
            expect(get(locale)).toBe('de'); // Should match 'de' from 'de-DE'
        });

        it('follows the device language on every start until the user picks one', () => {
            setBrowser('en-US', ['en-US']);
            initLocale(null, ['en', 'de']);
            expect(get(locale)).toBe('en');

            setBrowser('de-DE', ['de-DE']);
            initLocale(null, ['en', 'de']);
            expect(get(locale)).toBe('de');
        });

        it('ignores a language the old client stored by itself', () => {
            localStorage.setItem('clapshot_locale', 'en');
            setBrowser('de-DE', ['de-DE']);
            initLocale(null, ['en', 'de']);
            expect(get(locale)).toBe('de');
        });

        it('takes the first supported language from the preference list', () => {
            setBrowser('fr-FR', ['fr-FR', 'de-DE', 'en-US']);
            initLocale(null, ['en', 'de']);
            expect(get(locale)).toBe('de');
        });
    });

    describe('translation function', () => {
        // msgid IS the English source string; a missing translation falls back to it.
        it('should return the source string for English (the source language)', () => {
            setLocale('en');
            const $t = get(t);
            expect($t('Connecting server...')).toBe('Connecting server...');
        });

        it('should return the German translation when locale is de', () => {
            setLocale('de');
            const $t = get(t);
            expect($t('Upload')).toBe('Hochladen');
            expect($t('My folders')).toBe('Meine Ordner');
        });

        it('should support parameterized translations', () => {
            setLocale('en');
            const $t = get(t);
            expect($t('Uploading: {filename}...', { filename: 'test.mp4' })).toBe('Uploading: test.mp4...');
        });

        it('should support parameterized German translations', () => {
            setLocale('de');
            const $t = get(t);
            expect($t('Uploading: {filename}...', { filename: 'test.mp4' })).toBe('Wird hochgeladen: test.mp4 …');
        });

        it('should support multiple parameters', () => {
            setLocale('en');
            const $t = get(t);
            expect($t('{a} of {b}', { a: 2, b: 5 })).toBe('2 of 5');
        });

        it('should translate a context-scoped string in the target locale', () => {
            setLocale('de');
            const $t = get(t);
            expect($t('About', { context: 'menu' })).toBe('Über');
            expect($t('Del', { context: 'comment' })).toBe('Löschen');
        });

        it('should fall back to the source string when a translation is missing', () => {
            setLocale('de');
            const $t = get(t);
            expect($t('This source has no translation anywhere')).toBe('This source has no translation anywhere');
        });
    });

    describe('availableLocales', () => {
        it('offers exactly English and German', () => {
            expect(availableLocales.map(l => l.id)).toEqual(['en', 'de']);
            expect(availableLocales.map(l => l.label)).toEqual(['English', 'Deutsch']);
        });

        it('should have an entry for every supported translation', () => {
            const availableIds = availableLocales.map(l => l.id).sort();
            const supportedIds = [...SUPPORTED_LOCALES].sort();
            expect(availableIds).toEqual(supportedIds);
        });
    });
});
