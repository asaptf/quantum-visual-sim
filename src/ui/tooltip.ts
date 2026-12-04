// One floating tooltip shared by the views. Content is built from our own numbers, never user text.

let tip: HTMLDivElement | null = null;

export function showTip(e: PointerEvent | MouseEvent, html: string): void {
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'tip';
    tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);
  }
  tip.innerHTML = html;
  tip.style.display = 'block';
  const pad = 14;
  const r = tip.getBoundingClientRect();
  let x = e.clientX + pad, y = e.clientY + pad;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - pad;
  if (y + r.height > innerHeight - 8) y = e.clientY - r.height - pad;
  tip.style.transform = `translate(${x}px, ${y}px)`;
}

export function hideTip(): void {
  if (tip) tip.style.display = 'none';
}
