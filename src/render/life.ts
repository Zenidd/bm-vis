/** Conway's Game of Life on a coarse grid, drawn as chunky pixels. */

export function lifeGridSize(cssW: number, cssH: number): { rw: number; rh: number } {
  const rw = Math.max(64, Math.min(180, Math.floor(cssW / 4)))
  const rh = Math.max(48, Math.min(120, Math.floor(cssH / 4)))
  return { rw, rh }
}

export function seedLifeRandom(cells: Uint8Array, rw: number, rh: number): void {
  const n = rw * rh
  for (let i = 0; i < n && i < cells.length; i++) {
    cells[i] = Math.random() < 0.32 ? 1 : 0
  }
}

function idx(x: number, y: number, rw: number, rh: number): number {
  const xx = (x + rw) % rw
  const yy = (y + rh) % rh
  return yy * rw + xx
}

export function stepConway(cur: Uint8Array, next: Uint8Array, rw: number, rh: number): void {
  for (let y = 0; y < rh; y++) {
    for (let x = 0; x < rw; x++) {
      let n = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) {
            continue
          }
          n += cur[idx(x + dx, y + dy, rw, rh)]!
        }
      }
      const live = cur[idx(x, y, rw, rh)]!
      next[idx(x, y, rw, rh)] = live ? (n === 2 || n === 3 ? 1 : 0) : n === 3 ? 1 : 0
    }
  }
}

export function fillLifeImageData(
  imageData: ImageData,
  cells: Uint8Array,
  rw: number,
  rh: number,
  digital: boolean,
): void {
  const d = imageData.data
  for (let py = 0; py < rh; py++) {
    for (let px = 0; px < rw; px++) {
      const live = cells[py * rw + px]!
      const idx4 = (py * rw + px) * 4
      if (live) {
        if (digital) {
          d[idx4] = 72
          d[idx4 + 1] = 148
          d[idx4 + 2] = 162
        } else {
          d[idx4] = 118
          d[idx4 + 1] = 152
          d[idx4 + 2] = 98
        }
      } else {
        d[idx4] = digital ? 26 : 28
        d[idx4 + 1] = digital ? 30 : 29
        d[idx4 + 2] = digital ? 36 : 32
      }
      d[idx4 + 3] = 255
    }
  }
}

export function countLiving(cells: Uint8Array): number {
  let c = 0
  for (let i = 0; i < cells.length; i++) {
    c += cells[i]!
  }
  return c
}
