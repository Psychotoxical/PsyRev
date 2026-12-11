import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import CommentPanel from '@/lib/player_view/CommentPanel.svelte';

const list = createRawSnippet(() => ({ render: () => '<div data-testid="list">comments</div>' }));
const composer = createRawSnippet(() => ({ render: () => '<form data-testid="composer"></form>' }));

describe('CommentPanel', () => {
    beforeEach(() => localStorage.clear());

    it('shows the heading with the comment count, the list and the composer', () => {
        render(CommentPanel, { props: { count: 14, children: list, composer } });
        const region = screen.getByRole('complementary', { name: 'Comments' });
        expect(region).toHaveTextContent('Comments');
        expect(region).toHaveTextContent('14');
        expect(screen.getByTestId('list')).toBeInTheDocument();
        expect(screen.getByTestId('composer')).toBeInTheDocument();
    });

    it('offers sorting only when a handler is given', async () => {
        const onsort = vi.fn();
        const { unmount } = render(CommentPanel, { props: { count: 3, sortLabel: 'By time', onsort, children: list, composer } });
        await fireEvent.click(screen.getByRole('button', { name: 'By time' }));
        expect(onsort).toHaveBeenCalledOnce();
        unmount();
        render(CommentPanel, { props: { count: 3, children: list, composer } });
        expect(screen.queryByRole('button', { name: 'By time' })).not.toBeInTheDocument();
    });

    it('collapses to a rail and remembers it', async () => {
        const { unmount } = render(CommentPanel, { props: { count: 2, children: list, composer } });
        const collapse = screen.getByRole('button', { name: 'Hide comments' });
        expect(collapse).toHaveAttribute('aria-expanded', 'true');
        await fireEvent.click(collapse);
        expect(screen.queryByTestId('list')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Show comments' })).toHaveAttribute('aria-expanded', 'false');
        unmount();
        render(CommentPanel, { props: { count: 2, children: list, composer } });
        expect(screen.getByRole('button', { name: 'Show comments' })).toBeInTheDocument();
    });
});
