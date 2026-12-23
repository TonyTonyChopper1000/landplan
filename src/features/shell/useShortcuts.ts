import { useEffect } from 'react';
import { isTyping } from '@/lib/keys';
import { redo } from '@/state/project';
import { commands } from './nav';

/** Off while a house is open, because that editor has its own undo. */
export function useShortcuts(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const h = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (!(mod && k === 'k') && isTyping(e.target)) return;
      if (mod && k === 'y') {
        e.preventDefault();
        return redo();
      }
      if (e.altKey) return;
      const want = `${mod ? 'mod+' : ''}${mod && e.shiftKey ? 'shift+' : ''}${k}`;
      const c = commands().find((x) => x.key === want);
      if (!c) return;
      e.preventDefault();
      c.run();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [on]);
}
