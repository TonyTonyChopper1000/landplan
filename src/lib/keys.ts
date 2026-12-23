const mac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
/** 'mod+shift+z' as the person's own keyboard shows it. */
export const keyLabel = (k: string) =>
  k
    .split('+')
    .map((p) =>
      p === 'mod'
        ? mac
          ? '⌘'
          : 'Ctrl'
        : p === 'shift'
          ? mac
            ? '⇧'
            : 'Shift'
          : p === 'alt'
            ? mac
              ? '⌥'
              : 'Alt'
            : p.length === 1
              ? p.toUpperCase()
              : p,
    )
    .join(mac ? '' : '+');
export const isTyping = (t: EventTarget | null) =>
  !!(t as HTMLElement | null)?.closest?.(
    'input:not([type=checkbox]):not([type=range]),textarea,select,[contenteditable=true],[role=dialog],[role=menu],[role=listbox]',
  );
