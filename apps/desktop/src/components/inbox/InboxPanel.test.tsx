import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { discard, loadInbox, toNote, toTask } from '../../lib/inbox/actions';
import { useUIStore } from '../../stores/ui';
import { useVaultStore } from '../../stores/vault';
import { InboxPanel } from './InboxPanel';

vi.mock('../../lib/inbox/actions', () => ({
  loadInbox: vi.fn(),
  toTask: vi.fn(),
  toNote: vi.fn(),
  discard: vi.fn(),
}));

const mockLoad = vi.mocked(loadInbox);
const mockToTask = vi.mocked(toTask);
const mockToNote = vi.mocked(toNote);
const mockDiscard = vi.mocked(discard);

beforeEach(async () => {
  await useVaultStore.getState().openVault(''); // info != null → панель грузится
  useUIStore.setState({ inboxOpen: true });
  mockToTask.mockResolvedValue(true);
  mockToNote.mockResolvedValue(true);
  mockDiscard.mockResolvedValue(true);
});
afterEach(() => {
  vi.clearAllMocks();
  useUIStore.setState({ inboxOpen: false });
});

describe('InboxPanel (INBOX-1)', () => {
  it('рендерит захваты (время + текст) и действия; клик «В задачу» зовёт toTask', async () => {
    mockLoad.mockResolvedValue([{ line: 2, time: '09:00', text: 'позвонить' }]);
    render(<InboxPanel />);
    expect(await screen.findByText('позвонить')).toBeInTheDocument();
    expect(screen.getByText('09:00')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'В задачу (в дневник)' }));
    await waitFor(() =>
      expect(mockToTask).toHaveBeenCalledWith({ line: 2, time: '09:00', text: 'позвонить' }),
    );
  });

  it('клик «Удалить» зовёт discard', async () => {
    mockLoad.mockResolvedValue([{ line: 2, time: '09:00', text: 'мусор' }]);
    render(<InboxPanel />);
    await screen.findByText('мусор');
    fireEvent.click(screen.getByRole('button', { name: 'Удалить' }));
    await waitFor(() => expect(mockDiscard).toHaveBeenCalled());
  });

  it('клик «В заметку» зовёт toNote и закрывает панель (навигация)', async () => {
    mockLoad.mockResolvedValue([{ line: 2, time: '09:00', text: 'идея' }]);
    render(<InboxPanel />);
    await screen.findByText('идея');
    fireEvent.click(screen.getByRole('button', { name: 'В новую заметку' }));
    await waitFor(() => expect(mockToNote).toHaveBeenCalled());
    await waitFor(() => expect(useUIStore.getState().inboxOpen).toBe(false));
  });

  it('пустое состояние', async () => {
    mockLoad.mockResolvedValue([]);
    render(<InboxPanel />);
    expect(await screen.findByText(/Входящие пусты/)).toBeInTheDocument();
  });
});

describe('InboxPanel (U11 triage)', () => {
  it('после load selection = 0 (aria-selected на первой строке)', async () => {
    mockLoad.mockResolvedValue([
      { line: 2, time: '09:00', text: 'первая' },
      { line: 3, time: '10:00', text: 'вторая' },
    ]);
    render(<InboxPanel />);
    await screen.findByText('первая');
    const options = screen.getAllByRole('option');
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(options[1]).toHaveAttribute('aria-selected', 'false');
  });

  it('header показывает count при items.length > 0', async () => {
    mockLoad.mockResolvedValue([
      { line: 2, time: '09:00', text: 'a' },
      { line: 3, time: '10:00', text: 'b' },
    ]);
    render(<InboxPanel />);
    await screen.findByText('a');
    // pluralization → "2" (count key value is just {{count}})
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('клавиша t на selected зовёт toTask', async () => {
    mockLoad.mockResolvedValue([
      { line: 2, time: '09:00', text: 'selected-one' },
      { line: 3, time: '10:00', text: 'other' },
    ]);
    render(<InboxPanel />);
    await screen.findByText('selected-one');
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(dialog, { key: 't' });
    await waitFor(() =>
      expect(mockToTask).toHaveBeenCalledWith({
        line: 2,
        time: '09:00',
        text: 'selected-one',
      }),
    );
  });

  it('j/ArrowDown двигает selection; n на второй — toNote + close', async () => {
    mockLoad.mockResolvedValue([
      { line: 2, time: '09:00', text: 'one' },
      { line: 3, time: '10:00', text: 'two' },
    ]);
    render(<InboxPanel />);
    await screen.findByText('one');
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'j' });
    const options = screen.getAllByRole('option');
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(dialog, { key: 'n' });
    await waitFor(() =>
      expect(mockToNote).toHaveBeenCalledWith({ line: 3, time: '10:00', text: 'two' }),
    );
    await waitFor(() => expect(useUIStore.getState().inboxOpen).toBe(false));
  });

  it('d / Backspace зовут discard на selected', async () => {
    mockLoad.mockResolvedValue([{ line: 5, time: '11:00', text: 'trash-me' }]);
    render(<InboxPanel />);
    await screen.findByText('trash-me');
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'd' });
    await waitFor(() =>
      expect(mockDiscard).toHaveBeenCalledWith({ line: 5, time: '11:00', text: 'trash-me' }),
    );
  });

  // Adversary blocker 1: key-repeat must not double-fire actions.
  it('key-repeat t не стартует второй toTask', async () => {
    mockLoad.mockResolvedValue([{ line: 2, time: '09:00', text: 'once' }]);
    let resolveTask!: (v: boolean) => void;
    mockToTask.mockImplementation(
      () =>
        new Promise<boolean>((r) => {
          resolveTask = r;
        }),
    );
    render(<InboxPanel />);
    await screen.findByText('once');
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(dialog, { key: 't' });
    fireEvent.keyDown(dialog, { key: 't', repeat: true });
    fireEvent.keyDown(dialog, { key: 't' }); // second real press while acting — also blocked
    expect(mockToTask).toHaveBeenCalledTimes(1);
    resolveTask(true);
    await waitFor(() => expect(mockToTask).toHaveBeenCalledTimes(1));
  });

  // Adversary blocker 2: stale soft-reload must not overwrite fresher list.
  it('поздний stale loadInbox не перетирает свежий список', async () => {
    let resolveSlow!: (v: { line: number; time: string; text: string }[]) => void;
    const slow = new Promise<{ line: number; time: string; text: string }[]>((r) => {
      resolveSlow = r;
    });
    mockLoad
      .mockResolvedValueOnce([{ line: 1, time: '09:00', text: 'initial' }])
      .mockReturnValueOnce(slow as never)
      .mockResolvedValueOnce([{ line: 2, time: '10:00', text: 'fresh-after-action' }]);

    render(<InboxPanel />);
    await screen.findByText('initial');
    const dialog = screen.getByRole('dialog');
    // Start soft reload (r) that will complete LATE with stale snapshot
    fireEvent.keyDown(dialog, { key: 'r' });
    await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(2));
    // Action reload finishes first with fresh list
    mockToTask.mockResolvedValue(true);
    fireEvent.keyDown(dialog, { key: 't' });
    await waitFor(() => expect(mockToTask).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText('fresh-after-action')).toBeInTheDocument());
    // Now stale soft reload resolves with old data — must NOT win
    resolveSlow([{ line: 1, time: '09:00', text: 'STALE-GHOST' }]);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('STALE-GHOST')).toBeNull();
    expect(screen.getByText('fresh-after-action')).toBeInTheDocument();
  });
});
