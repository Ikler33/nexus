import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { appendCapture } from '../../lib/daily';
import { useToastStore } from '../../stores/toast';
import { useUIStore } from '../../stores/ui';
import { QuickCapture } from './QuickCapture';

vi.mock('../../lib/daily', () => ({
  appendCapture: vi.fn(),
}));

const mockAppend = vi.mocked(appendCapture);

beforeEach(() => {
  useUIStore.setState({ captureOpen: true, inboxOpen: false });
  useToastStore.setState({ toasts: [] });
  mockAppend.mockResolvedValue(undefined as never);
});

afterEach(() => {
  vi.clearAllMocks();
  useUIStore.setState({ captureOpen: false, inboxOpen: false });
  useToastStore.setState({ toasts: [] });
});

describe('QuickCapture (U11)', () => {
  it('toast action opens Inbox panel (openInbox), not openFile', async () => {
    render(<QuickCapture />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'быстрая мысль' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect(mockAppend).toHaveBeenCalledWith('быстрая мысль'));
    await waitFor(() => expect(useToastStore.getState().toasts.length).toBeGreaterThan(0));

    const toast = useToastStore.getState().toasts[0];
    expect(toast.action).toBeDefined();
    expect(useUIStore.getState().inboxOpen).toBe(false);

    toast.action!.run();
    expect(useUIStore.getState().inboxOpen).toBe(true);
  });
});
