'use client';

import { useLayoutEffect, useRef } from 'react';

export function useEmbedPanelPlacement<T extends HTMLElement>(active: boolean) {
  const panel = useRef<T | null>(null);

  useLayoutEffect(() => {
    const element = panel.current;
    if (!active || !element) return;
    element.dataset.side = 'bottom';
    element.style.translate = '';
    const anchor = element.parentElement?.getBoundingClientRect();
    const view = element.closest('.editor-inner')?.getBoundingClientRect();
    if (!anchor || !view) return;
    const below = element.getBoundingClientRect();
    if (below.bottom > view.bottom && anchor.top - view.top >= below.height + 4) element.dataset.side = 'top';
    const column = element.closest('.editor-input')?.getBoundingClientRect();
    if (!column) return;
    const rect = element.getBoundingClientRect();
    const shift = Math.max(column.left - rect.left, Math.min(0, column.right - rect.right));
    if (shift) element.style.translate = `${shift}px 0`;
  });

  return panel;
}
