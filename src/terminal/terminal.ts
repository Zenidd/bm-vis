import { randomErrorLine, randomLogLine } from './logFeed'

const MAX_LINES = 220

const ERROR_CHANCE = 0.12

function appendLine(container: HTMLElement, text: string, kind: 'normal' | 'error' = 'normal'): void {
  const line = document.createElement('div')
  line.className = 'terminal-line'
  if (kind === 'error') {
    line.classList.add('terminal-line--error')
  } else if (text.startsWith('>')) {
    line.classList.add('terminal-line--cmd')
  } else if (
    text.includes('ALERT') ||
    text.includes('WARN') ||
    text.includes('ANOMALY') ||
    text.includes('PANIC') ||
    text.includes('SCRAM') ||
    text.includes('INTRUSION') ||
    text.includes('CONTAINMENT')
  ) {
    line.classList.add('terminal-line--warn')
  } else if (text.includes('OK') || text.includes('CLEAR') || text.includes('nominal')) {
    line.classList.add('terminal-line--ok')
  }
  line.textContent = text
  container.appendChild(line)
  while (container.childElementCount > MAX_LINES) {
    container.firstElementChild?.remove()
  }
  container.scrollTop = container.scrollHeight
}

const BOOT_LINES = [
  'BM-VIS syslog 0.2.0 — telemetry online · session signing on',
  'kernel: audio pipe ready · sample rate auto · IRQ pinned',
  'radarctl: mock data DISABLED · sectors 1–9 · watchdog OK',
  'site_ctl: research reactor annex · access logging ENABLED · all traffic simulated',
]

/**
 * Starts appending random log lines; returns a function to stop timers.
 */
export function startTerminalFeed(output: HTMLElement): () => void {
  for (const line of BOOT_LINES) {
    appendLine(output, line)
  }

  let timeoutId: ReturnType<typeof setTimeout> | undefined

  const schedule = (): void => {
    const delay = 550 + Math.random() * 2400
    timeoutId = setTimeout(() => {
      const err = Math.random() < ERROR_CHANCE
      appendLine(output, err ? randomErrorLine() : randomLogLine(), err ? 'error' : 'normal')
      schedule()
    }, delay)
  }

  schedule()

  return () => {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId)
    }
  }
}
