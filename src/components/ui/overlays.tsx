// Menus, dialogs and sheets. Radix handles focus containment, Escape and returning focus to the opener.
import * as Dialog from '@radix-ui/react-dialog';
import * as Menu from '@radix-ui/react-dropdown-menu';
import * as Pop from '@radix-ui/react-popover';
import { motion, useDragControls, useReducedMotion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { EASE } from '@/theme/tokens';
import { useMobile } from '@/lib/useMedia';
import { Button, cx, IconButton } from './controls';
import { Icon, type IconName } from './Icon';

export type MenuItem =
  | {
      label: string;
      icon?: IconName;
      hint?: string;
      shortcut?: string;
      onSelect: () => void;
      disabled?: string | false;
      danger?: boolean;
      checked?: boolean;
    }
  | 'line'
  | { heading: string };

const surface = 'z-[80] rounded-lg border border-line bg-surface text-ink shadow-[var(--shadow-pop)]';

export function MenuButton({
  children,
  items,
  label,
  align = 'end',
}: {
  children: ReactNode;
  items: MenuItem[];
  label?: string;
  align?: 'start' | 'end' | 'center';
}) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger asChild>{children}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align={align}
          sideOffset={6}
          collisionPadding={12}
          aria-label={label}
          className={cx(
            surface,
            'max-h-[min(70vh,var(--radix-dropdown-menu-content-available-height))] min-w-56 max-w-[min(340px,calc(100vw-24px))] overflow-y-auto p-1.5',
          )}
        >
          {items.map((i, k) =>
            i === 'line' ? (
              <Menu.Separator key={k} className="my-1.5 h-px bg-line" />
            ) : 'heading' in i ? (
              <Menu.Label key={k} className="label px-2.5 pt-2 pb-1">
                {i.heading}
              </Menu.Label>
            ) : (
              <Menu.Item
                key={k}
                disabled={!!i.disabled}
                onSelect={i.onSelect}
                className={cx(
                  'ctl flex min-h-9 cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-[14px] outline-none data-[disabled]:cursor-not-allowed data-[highlighted]:bg-sunken',
                  i.danger && 'text-fail-ink',
                )}
              >
                {i.icon && <Icon name={i.icon} size={17} className={i.danger ? '' : 'text-muted'} />}
                <span className={cx('min-w-0 flex-1', i.disabled && 'text-muted')}>
                  {i.label}
                  {(i.disabled || i.hint) && (
                    <span className="block text-[13px] text-muted">{i.disabled || i.hint}</span>
                  )}
                </span>
                {i.checked && <Icon name="check" size={16} className="text-action-ink" />}
                {i.shortcut && <kbd className="text-[12px] text-muted">{i.shortcut}</kbd>}
              </Menu.Item>
            ),
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function Popover({
  trigger,
  children,
  label,
  align = 'end',
  className,
}: {
  trigger: ReactNode;
  children: ReactNode;
  label: string;
  align?: 'start' | 'end' | 'center';
  className?: string;
}) {
  return (
    <Pop.Root>
      <Pop.Trigger asChild>{trigger}</Pop.Trigger>
      <Pop.Portal>
        <Pop.Content
          align={align}
          sideOffset={6}
          collisionPadding={12}
          aria-label={label}
          className={cx(
            surface,
            'max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-24px)] overflow-y-auto p-4 text-[14px]',
            className,
          )}
        >
          {children}
        </Pop.Content>
      </Pop.Portal>
    </Pop.Root>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  description,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: ReactNode;
  footer?: ReactNode;
  description?: ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-scrim" />
        <Dialog.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cx(
            surface,
            'fixed top-1/2 left-1/2 flex max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 flex-col',
            wide ? 'max-w-[760px]' : 'max-w-[460px]',
          )}
        >
          <div className="flex items-start justify-between gap-4 px-5 pt-5">
            <Dialog.Title className="font-display text-[20px] leading-snug font-semibold break-words">
              {title}
            </Dialog.Title>
            <Dialog.Close asChild>
              <IconButton icon="close" label="Close" className="-mt-1.5 -mr-2" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 overflow-y-auto px-5 pt-2 pb-5 text-[15px]">
            {description && <Dialog.Description className="text-muted">{description}</Dialog.Description>}
            {children}
          </div>
          {footer && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Confirm({
  open,
  onClose,
  title,
  children,
  confirm,
  onConfirm,
  danger,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: ReactNode;
  confirm: string;
  onConfirm: () => void;
  danger?: boolean;
  busy?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={children}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} busy={busy}>
            {confirm}
          </Button>
        </>
      }
    />
  );
}

/** Side panel on wide screens, bottom sheet with two heights on phones. The page behind stays usable on wide screens. */
export function Sheet({
  label,
  title,
  onClose,
  children,
  width = 400,
  footer,
  modal,
}: {
  label: string;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  width?: number;
  footer?: ReactNode;
  modal?: boolean;
}) {
  const mobile = useMobile();
  const reduce = useReducedMotion();
  const drag = useDragControls();
  const [tall, setTall] = useState(false);
  const t = { duration: reduce ? 0 : 0.22, ease: EASE as unknown as [number, number, number, number] };
  return (
    <Dialog.Root open modal={mobile || !!modal} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        {(mobile || modal) && <Dialog.Overlay className="fixed inset-0 z-40 bg-scrim" />}
        <Dialog.Content
          asChild
          aria-describedby={undefined}
          onInteractOutside={(e) => !mobile && !modal && e.preventDefault()}
        >
          <motion.aside
            aria-label={label}
            initial={mobile ? { y: '100%' } : { x: width }}
            animate={{ x: 0, y: 0, height: mobile ? (tall ? '92dvh' : '62dvh') : undefined }}
            exit={mobile ? { y: '100%' } : { x: width }}
            transition={t}
            drag={mobile ? 'y' : false}
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.1, bottom: 0.6 }}
            onDragEnd={(_, i) =>
              i.offset.y < -40
                ? setTall(true)
                : i.offset.y > 140
                  ? onClose()
                  : i.offset.y > 40
                    ? tall
                      ? setTall(false)
                      : onClose()
                    : undefined
            }
            className="fixed z-50 flex flex-col border-line bg-surface shadow-[var(--shadow-pop)] outline-none max-md:inset-x-0 max-md:bottom-0 max-md:rounded-t-lg max-md:border-t md:top-14 md:right-0 md:bottom-0 md:border-l"
            style={
              mobile ? { paddingBottom: 'env(safe-area-inset-bottom)' } : { width: `min(${width}px, 100vw)` }
            }
          >
            {mobile && (
              <button
                type="button"
                aria-label={tall ? 'Make the panel shorter' : 'Make the panel taller'}
                onClick={() => setTall(!tall)}
                onPointerDown={(e) => drag.start(e)}
                className="flex h-6 w-full shrink-0 touch-none items-center justify-center"
              >
                <span className="h-1 w-10 rounded-full bg-line-strong" />
              </button>
            )}
            <div className="flex shrink-0 items-center gap-2 border-b border-line py-2 pr-2 pl-4">
              <Dialog.Title className="min-w-0 flex-1 truncate font-display text-[18px] font-semibold">
                {title}
              </Dialog.Title>
              <Dialog.Close asChild>
                <IconButton icon="close" label={`Close ${label.toLowerCase()}`} />
              </Dialog.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
            {footer && <div className="shrink-0 border-t border-line p-3">{footer}</div>}
          </motion.aside>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
