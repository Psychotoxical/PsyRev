import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import VideoHeader from '@/lib/player_view/VideoHeader.svelte';
import { curVideo, mediaFileId, collabId, playerHeaderHtml } from '@/stores';
import { createMinimalMediaFile } from '../../mocks/protobuf-factories';

const HEADER = '<select data-testid="ver-select"><option>v3</option><option>v2</option></select>';

beforeEach(() => {
    mediaFileId.set('v2id');
    curVideo.set(createMinimalMediaFile({ id: 'v2id', title: 'Rough cut' }));
    collabId.set(null);
    playerHeaderHtml.set(null);
});
afterEach(cleanup);

describe('VideoHeader', () => {
    it('shows the video title', () => {
        render(VideoHeader, { props: { onback: vi.fn() } });
        expect(screen.getByRole('heading', { name: 'Rough cut' })).toBeInTheDocument();
    });

    it('renders organizer header HTML instead of the title', () => {
        playerHeaderHtml.set(HEADER);
        render(VideoHeader, { props: { onback: vi.fn() } });
        expect(screen.getByTestId('player-header-html').querySelector('select')).toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'Rough cut' })).not.toBeInTheDocument();
    });

    it('offers no "watch together" while an organizer header is set', () => {
        playerHeaderHtml.set(HEADER);
        const { container } = render(VideoHeader, { props: { onback: vi.fn() } });
        expect(container.querySelector('a[href*="collab="]')).not.toBeInTheDocument();
    });

    it('goes back with the back button', async () => {
        const onback = vi.fn();
        render(VideoHeader, { props: { onback } });
        await userEvent.click(screen.getByRole('button', { name: 'Back' }));
        expect(onback).toHaveBeenCalledOnce();
    });

    it('marks a running watch-together session', () => {
        collabId.set('abc');
        render(VideoHeader, { props: { onback: vi.fn() } });
        expect(screen.getByRole('status')).toHaveTextContent('Watching together');
    });
});
