import { type ComponentProps, type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './ui.tsx';
import { useAgendaInteraction } from './agenda-sync.ts';

export type SlotAction = {
  text: string; icon: ComponentProps<typeof Icon>['name']; run: () => void;
  danger?: boolean; detail?: string; key?: string;
};

const popovers = Object.hasOwn(HTMLElement.prototype, 'popover');
const invokers = 'commandForElement' in HTMLButtonElement.prototype;
const focusGroups = 'focusGroup' in HTMLElement.prototype;

function fitMenu(menu: HTMLElement, source: HTMLElement) {
  const bounds = menu.getBoundingClientRect();
  if (matchMedia('(max-width: 48rem)').matches) return;
  if (popovers && CSS.supports('position-area: block-end') &&
      typeof ToggleEvent !== 'undefined' && 'source' in ToggleEvent.prototype && bounds.left >= 0 && bounds.top >= 0 &&
      bounds.right <= innerWidth && bounds.bottom <= innerHeight) return;
  const anchor = source.getBoundingClientRect();
  const x = Math.min(anchor.left, innerWidth - bounds.width - 8);
  const below = anchor.bottom + 4;
  const y = below + bounds.height < innerHeight ? below : anchor.top - bounds.height - 4;
  menu.style.setProperty('position-area', 'none');
  menu.style.left = `${Math.max(8, x)}px`;
  menu.style.top = `${Math.max(8, y)}px`;
}

export function ActionCell({title, summary, indicator, rowSpan, children, actions, secondary}: {
  title: string; summary: string; indicator?: string | number; rowSpan: number; children: ReactNode;
  actions: SlotAction[]; secondary: SlotAction[];
}) {
  const id = useId();
  const description = typeof indicator === 'number' ?
    `${indicator} ${indicator === 1 ? 'solicitud' : 'solicitudes'}` : indicator;
  const trigger = useRef<HTMLButtonElement>(null);
  const point = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const source = useRef<HTMLElement | null>(null);
  const enter = useRef(false);
  const [expanded, setExpanded] = useState(false);
  useAgendaInteraction(expanded);

  function dismiss(restore = false) {
    if (popovers) panel.current?.hidePopover();
    else setExpanded(false);
    if (restore) origin.current?.focus({preventScroll:true});
  }

  function show(from: HTMLElement, x?: number, y?: number) {
    const menu = panel.current;
    const anchor = point.current;
    if (!menu || !anchor || !trigger.current) return;
    if (expanded) {
      menu.querySelector('button')?.focus();
      return;
    }
    origin.current = from;
    from.focus({preventScroll:true});
    enter.current = true;
    source.current = trigger.current;
    if (x !== undefined && y !== undefined) {
      anchor.style.left = `${x}px`;
      anchor.style.top = `${y}px`;
      source.current = anchor;
    }
    if (popovers) menu.showPopover({source:source.current});
    else setExpanded(true);
  }

  useLayoutEffect(() => {
    const menu = panel.current;
    const button = trigger.current;
    if (!expanded || !menu || !button) return;
    fitMenu(menu, source.current ?? button);
    if (enter.current) menu.querySelector('button')?.focus({preventScroll:true});
    else button.focus({preventScroll:true});
    function close() {
      if (popovers) menu?.hidePopover();
      else setExpanded(false);
    }
    function outside(event: Event) {
      if (event.target instanceof Node && !menu?.contains(event.target) && !button?.contains(event.target)) close();
    }
    document.addEventListener('focusin', outside);
    document.addEventListener('scroll', outside, true);
    if (!popovers) document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('focusin', outside);
      document.removeEventListener('scroll', outside, true);
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', close);
      menu.removeAttribute('style');
    };
  }, [expanded]);

  function command(action: SlotAction) {
    return <button key={action.key ?? action.text} type="button"
      role="menuitem" className={action.danger ? 'danger-link' : undefined}
      onPointerMove={e => { if (e.pointerType === 'mouse') e.currentTarget.focus({preventScroll:true}); }}
      onClick={() => { dismiss(true); action.run(); }}>
      <Icon name={action.icon}/><span>{action.text}{action.detail && <small>{action.detail}</small>}</span>
    </button>;
  }

  return <td rowSpan={rowSpan} className="action-cell" data-open={expanded}
    onContextMenu={event => {
      if (panel.current?.contains(event.target as Node)) return;
      event.preventDefault();
      const from = (event.target as Element).closest('button') ?? trigger.current;
      if (from) show(from, event.clientX, event.clientY);
    }}
    onKeyDown={event => {
      const menu = panel.current;
      if (!menu || !(event.target instanceof HTMLElement)) return;
      if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10') ||
          (event.key === 'ArrowDown' && event.target === trigger.current)) {
        event.preventDefault();
        show(event.target);
      } else if (expanded && event.key === 'Escape') {
        event.preventDefault();
        dismiss(true);
      } else if (expanded && event.key === 'Tab') {
        dismiss(true);
      } else if (expanded && menu.contains(event.target)) {
        const items = [...menu.querySelectorAll('button')];
        const index = event.target instanceof HTMLButtonElement ? items.indexOf(event.target) : -1;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
          !focusGroups && event.key === 'ArrowDown' ? (index + 1) % items.length :
          !focusGroups && event.key === 'ArrowUp' ? (index + items.length - 1) % items.length : -1;
        if (next >= 0) { event.preventDefault(); items[next]?.focus(); }
      }
    }}>
    {children}
    <span className="menu-anchor" ref={point}/>
    <button type="button" className="slot-options" ref={trigger} aria-label={`Acciones de ${title}${description ? `, ${description}` : ''}`}
      aria-haspopup="menu" aria-expanded={expanded} title="Acciones del horario"
      {...(invokers ? {command:'toggle-popover', commandfor:id} : {popoverTarget:popovers ? id : undefined})}
      onClick={event => {
        origin.current = source.current = event.currentTarget;
        enter.current = event.detail === 0;
        if (!popovers) setExpanded(!expanded);
      }}>
      {indicator && <span className="request-count"><Icon name="inbox"/>{indicator}</span>}
      <Icon name="more"/>
    </button>
    <div id={id} className="slot-menu" ref={panel} popover={popovers ? 'auto' : undefined}
      hidden={!popovers && !expanded} onToggle={event => setExpanded(event.newState === 'open')}>
      {expanded && <>
        <div className="menu-heading"><strong>{title}</strong><small>{summary}</small></div>
        <div {...{focusgroup:'menu nomemory'}} role="menu" aria-label={`Acciones de ${title}`}>
          {actions.map(command)}
          {secondary.length > 0 && actions.length > 0 && <hr/>}
          {secondary.map(command)}
        </div>
      </>}
    </div>
  </td>;
}
