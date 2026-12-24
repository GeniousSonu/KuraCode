import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { Icon, type IconName } from "./icons.tsx";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName; variant?: "primary" | "plain" | "danger" | "ghost" };

export function Button({ icon, variant = "plain", className = "", children, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} className={`k-btn k-btn-${variant} ${className}`}>
      {icon && <Icon name={icon} size={15} />}
      {children}
    </button>
  );
}

/** Icon-only, so the label is required: it is the accessible name and the tooltip. */
export function IconButton({ icon, label, hint, className = "", ...rest }: Omit<ButtonProps, "children" | "variant"> & { icon: IconName; label: string; hint?: string }) {
  return (
    <button type="button" aria-label={label} title={hint ? `${label} (${hint})` : label} {...rest} className={`k-iconbtn ${className}`}>
      <Icon name={icon} />
    </button>
  );
}

/** A native modal dialog: the browser traps focus, handles Escape and gives focus back. */
export function Dialog({ title, onClose, children, footer, size = "md", plain = false }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg"; plain?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    // Without a natural first field, focus the dialog itself: its title is read out and no button looks chosen.
    (dialog.querySelector<HTMLElement>("[data-autofocus]") ?? dialog.querySelector<HTMLElement>(".k-dialog-box"))?.focus();
    return () => {
      dialog.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`k-dialog k-dialog-${size} ${plain ? "k-dialog-plain" : ""}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A click only counts when it also started outside, so dragging a selection out doesn't close it.
      onPointerDown={(e) => (pressedOutside.current = e.target === ref.current)}
      onClick={(e) => pressedOutside.current && e.target === ref.current && onClose()}
    >
      <div className="k-dialog-box" tabIndex={-1}>
        <header className={plain ? "k-sr" : "k-dialog-head"}>
          <h2 id={titleId}>{title}</h2>
          {!plain && <IconButton icon="close" label="Close" onClick={onClose} />}
        </header>
        <div className="k-dialog-body">{children}</div>
        {footer && <footer className="k-dialog-foot">{footer}</footer>}
      </div>
    </dialog>
  );
}

export interface MenuItem {
  label: string;
  icon?: IconName;
  hint?: string;
  danger?: boolean;
  /** Present on items that are one choice out of several. */
  checked?: boolean;
  onSelect: () => void;
}
export type MenuEntry = MenuItem | { heading: string } | "line" | "" | false | null | undefined;

/** A button that opens a menu. Arrow keys, Home, End, typing a letter and Escape all work. */
export function Menu({ label, button, items, align = "start", className = "" }: { label: string; button: ReactNode; items: MenuEntry[]; align?: "start" | "end"; className?: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const options = () => [...(wrap.current?.querySelectorAll<HTMLButtonElement>("[role^=menuitem]") ?? [])];

  useEffect(() => {
    if (!open) return;
    (options().find((o) => o.ariaChecked === "true") ?? options()[0])?.focus();
    const outside = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) return;
    const all = options();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const go = (i: number) => all[(i + all.length) % all.length]?.focus();
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(-1);
    else if (e.key === "Escape") close();
    else if (e.key === "Tab") return setOpen(false);
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      const from = [...all.slice(at + 1), ...all.slice(0, at + 1)];
      from.find((o) => o.textContent?.trim().toLowerCase().startsWith(e.key.toLowerCase()))?.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className={`k-menu ${className}`} ref={wrap} onKeyDown={onKeyDown}>
      <button ref={trigger} type="button" className="k-menu-trigger" aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((o) => !o)}>
        {button}
      </button>
      {open && (
        <div className={`k-menu-list k-menu-${align}`} role="menu" aria-label={label}>
          {items.map((item, i) => {
            if (!item) return null;
            if (item === "line") return <hr key={i} />;
            if ("heading" in item) return <div key={i} className="k-menu-heading">{item.heading}</div>;
            const choice = item.checked !== undefined;
            return (
              <button
                key={i}
                type="button"
                role={choice ? "menuitemradio" : "menuitem"}
                aria-checked={choice ? item.checked : undefined}
                tabIndex={-1}
                className={item.danger ? "k-danger" : undefined}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
              >
                <span className="k-menu-icon">{choice ? item.checked && <Icon name="check" size={14} /> : item.icon && <Icon name={item.icon} size={15} />}</span>
                <span className="k-menu-label">{item.label}</span>
                {item.hint && <kbd>{item.hint}</kbd>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="k-field">
      <span className="k-field-label">{label}</span>
      {children}
      {hint && <span className="k-field-hint">{hint}</span>}
    </label>
  );
}

export function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  const name = useId();
  return (
    <fieldset className="k-choice">
      <legend>{label}</legend>
      <div className="k-choice-row">
        {options.map(([v, text]) => (
          <label key={String(v)}>
            <input type="radio" name={name} checked={v === value} onChange={() => onChange(v)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Notice({ tone = "info", icon, children, action }: { tone?: "info" | "warn" | "danger"; icon?: IconName; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={`k-notice k-notice-${tone}`}>
      <Icon name={icon ?? (tone === "info" ? "note" : "warning")} />
      <div className="k-notice-text">{children}</div>
      {action}
    </div>
  );
}

/** Grows with its text. `field-sizing` does this natively, but not in every supported browser yet. */
export function GrowingText({ value, onChange, onCommit, className = "", singleLine = false, ...rest }: { value: string; onChange: (v: string) => void; onCommit?: () => void; className?: string; singleLine?: boolean; label: string; placeholder?: string; readOnly?: boolean; maxLength?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { label, ...area } = rest;
  useEffect(() => {
    const el = ref.current!;
    const fit = () => {
      el.style.height = "0";
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    const watch = new ResizeObserver(([entry]) => entry.contentRect.width !== Number(el.dataset.w) && ((el.dataset.w = String(entry.contentRect.width)), fit()));
    watch.observe(el);
    return () => watch.disconnect();
  }, [value]);
  return (
    <textarea
      ref={ref}
      {...area}
      rows={1}
      aria-label={label}
      className={`k-grow ${className}`}
      value={value}
      onChange={(e) => onChange(singleLine ? e.target.value.replace(/\n+/g, " ") : e.target.value)}
      onBlur={onCommit}
      onKeyDown={(e) => {
        if ((singleLine && e.key === "Enter") || e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.blur();
        }
      }}
    />
  );
}
