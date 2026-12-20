const MAX_LINES = 120

function stamp(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/** Append-only event list in the telemetry panel (source changes, errors, mode switches). */
export class EventLog {
  private readonly out: HTMLElement

  constructor(out: HTMLElement) {
    this.out = out
  }

  add(text: string, kind: 'info' | 'ok' | 'warn' | 'error' = 'info'): void {
    const line = document.createElement('div')
    line.className = `terminal-line terminal-line--${kind === 'info' ? 'normal' : kind}`
    line.textContent = `[${stamp()}] ${text}`
    this.out.appendChild(line)
    while (this.out.childElementCount > MAX_LINES) this.out.firstElementChild?.remove()
    this.out.scrollTop = this.out.scrollHeight
  }
}
