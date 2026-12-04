import { expect, it, vi } from 'vitest';
import { resetViewport } from './resetViewportOnNavigation';

it('closes the keyboard and scrolls back to the header', () => {
  const blur = vi.fn();
  const scrollTo = vi.fn();
  resetViewport({ scrollTo } as never, { activeElement: { blur } } as never);
  expect(blur).toHaveBeenCalledOnce();
  expect(scrollTo).toHaveBeenCalledWith(0, 0);
});

it('scrolls to the top when nothing is focused', () => {
  const scrollTo = vi.fn();
  resetViewport({ scrollTo } as never, { activeElement: null } as never);
  expect(scrollTo).toHaveBeenCalledWith(0, 0);
});
