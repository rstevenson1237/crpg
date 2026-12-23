// Text as the page shows it. Content is written by people and may be typed by anyone, so it is escaped first.

export const escape = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** `[word]` and `[word|shown]` are words to ask about, `*x*` is stressed, `**x**` is a term. */
export function rich(text: string, nameOf: (word: string) => string): string {
  return escape(text)
    .replace(/\[([a-z0-9-]+)(?:\|([^\]]*))?\]/g, (_, id: string, shown: string | undefined) => `<b class="word">${shown ?? escape(nameOf(id))}</b>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

/** Puts each letter of an element in a span, to show them one by one without the lines moving. */
export function letters(el: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  const walk = (node: Node): void => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType !== Node.TEXT_NODE) { walk(child); continue; }
      const parts = document.createDocumentFragment();
      for (const c of child.textContent ?? '') { const s = document.createElement('span'); s.className = 'c'; s.textContent = c; parts.append(s); out.push(s); }
      child.replaceWith(parts);
    }
  };
  walk(el);
  return out;
}
