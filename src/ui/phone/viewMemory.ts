// Ingat keadaan UI per layar HP, tanpa menulisnya ke save permainan.
const MAX_PHONE_VIEWS = 64;
type FilterControl = HTMLInputElement | HTMLSelectElement;
interface ViewState {
  filters: Map<string, string>;
  sections: Map<string, boolean>;
  scroll: [number, number];
}
interface InputFocus {
  key: string;
  selection: [number, number] | null;
}
const FILTER_SELECTOR = '[data-hp-filter], #phone-installment-input';
const SECTION_SELECTOR = 'details[data-phone-section]';
const BODY_SELECTOR = '.phone-scroll-body, .phone-shop-body, .wa-list, #wa-thread-scroll';
const filterKey = (el: FilterControl): string => el.dataset.hpFilter ?? el.id;

export class PhoneViewMemory {
  private views = new Map<string, ViewState>();

  clear(): void { this.views.clear(); }

  capture(root: HTMLElement, key: string): InputFocus | null {
    const filters = new Map<string, string>();
    const sections = new Map<string, boolean>();
    let focus: InputFocus | null = null;
    root.querySelectorAll<FilterControl>(FILTER_SELECTOR).forEach(el => {
      const id = filterKey(el);
      filters.set(id, el.value);
      if (document.activeElement === el) {
        let selection: InputFocus['selection'] = null;
        if (el instanceof HTMLInputElement && el.selectionStart !== null && el.selectionEnd !== null) {
          selection = [el.selectionStart, el.selectionEnd];
        }
        focus = { key: id, selection };
      }
    });
    root.querySelectorAll<HTMLDetailsElement>(SECTION_SELECTOR).forEach(el => {
      const id = el.dataset.phoneSection;
      if (id) sections.set(id, el.open);
    });
    this.views.delete(key);
    this.views.set(key, {
      filters, sections,
      scroll: [root.scrollTop, root.querySelector<HTMLElement>(BODY_SELECTOR)?.scrollTop ?? 0],
    });
    if (this.views.size > MAX_PHONE_VIEWS) {
      const oldest = this.views.keys().next().value;
      if (oldest !== undefined) this.views.delete(oldest);
    }
    return focus;
  }

  restore(root: HTMLElement, key: string, focus: InputFocus | null): boolean {
    const saved = this.views.get(key);
    if (!saved) return false;
    root.querySelectorAll<HTMLDetailsElement>(SECTION_SELECTOR).forEach(el => {
      const id = el.dataset.phoneSection;
      if (id && saved.sections.has(id)) el.open = saved.sections.get(id) === true;
    });
    root.querySelectorAll<FilterControl>(FILTER_SELECTOR).forEach(el => {
      const id = filterKey(el);
      const value = saved.filters.get(id);
      if (value !== undefined && (el instanceof HTMLInputElement || Array.from(el.options).some(o => o.value === value))) {
        el.value = value;
      }
      if (focus?.key === id && !el.disabled) {
        el.focus({ preventScroll: true });
        if (focus.selection && el instanceof HTMLInputElement) {
          el.setSelectionRange(...focus.selection);
        }
      }
    });
    return saved.filters.size > 0;
  }

  restoreScroll(root: HTMLElement, key: string): void {
    const scroll = this.views.get(key)?.scroll ?? [0, 0];
    root.scrollTop = scroll[0];
    const body = root.querySelector<HTMLElement>(BODY_SELECTOR);
    if (body) body.scrollTop = scroll[1];
  }
}
