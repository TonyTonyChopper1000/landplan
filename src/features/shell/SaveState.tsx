import { useEffect, useState } from 'react';
import { Button, cx } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { useWorkspace } from '@/state/workspace';

/** Where the work is, in words. Used in every header so saving always reads the same. */
export function SaveState({
  saving,
  onRetry,
}: {
  saving: 'idle' | 'saving' | 'saved' | 'error';
  onRetry: () => void;
}) {
  const { backend, error } = useWorkspace();
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const f = () => setOnline(navigator.onLine);
    window.addEventListener('online', f);
    window.addEventListener('offline', f);
    return () => {
      window.removeEventListener('online', f);
      window.removeEventListener('offline', f);
    };
  }, []);
  const cloud = backend === 'cloud';
  if (saving === 'error')
    return (
      <span
        role="alert"
        className="flex shrink-0 items-center gap-1 text-[13px] text-fail-ink"
        title={error ?? undefined}
      >
        <Icon name="alert" size={16} />
        <span className="max-sm:sr-only">Save failed</span>
        <Button size="sm" onClick={onRetry} className="!px-2 text-fail-ink">
          Retry
        </Button>
      </span>
    );
  const text =
    cloud && !online
      ? 'Offline. Not saved yet'
      : saving === 'saving'
        ? 'Saving…'
        : cloud
          ? 'Saved online'
          : 'Saved on this device';
  return (
    <span
      role="status"
      className={cx('flex shrink-0 items-center gap-1.5 text-[13px] text-muted')}
      title={text}
    >
      <Icon
        name={cloud && !online ? 'offline' : saving === 'saving' ? 'busy' : 'check'}
        size={16}
        className={saving === 'saving' ? 'animate-spin' : ''}
      />
      <span className="max-xl:sr-only">{text}</span>
    </span>
  );
}
