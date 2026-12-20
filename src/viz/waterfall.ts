import * as THREE from 'three'
import type { AudioFrame } from '../audio/analysis'
import { axisHz, displayMaxHz, hzToLogPos, normDb, resampleLog } from '../audio/dsp'
import { palette, type Palette, type ViewOptions } from './theme'
import type { Size, Visualizer } from './types'

/** Frequency columns across X (log-spaced) and history rows along the time axis. */
const FREQ_COLS = 160
const HISTORY_ROWS = 96
const VERT_COUNT = FREQ_COLS * HISTORY_ROWS

/** Soft blend with the previous slice. */
const FRAME_BLEND = 0.08

const Y_SCALE = 1.45
const X_SPAN = 3.35
const Z_SCALE = 1.72
/** Older rows recede along +X and −Z, so time reads front-left → back-right. */
const TIME_SHEAR_X = 1.08

const CAM_BASE_X = 0.45
const CAM_BASE_Y = 1.02
const CAM_BASE_Z = 6.15
const CAM_SWAY = 0.08
const LOOK_AT = new THREE.Vector3(0.1, 0.26, 0.65)

const LABEL_HZ = [50, 200, 1000, 5000, 15000] as const

export type AxisLabel = { text: string; x: number; y: number }

function buildGridIndices(rows: number, cols: number): Uint32Array {
  const indices = new Uint32Array((rows - 1) * (cols - 1) * 6)
  let ii = 0
  for (let row = 0; row < rows - 1; row++) {
    for (let col = 0; col < cols - 1; col++) {
      const v0 = row * cols + col
      const v1 = v0 + 1
      const v2 = v0 + cols
      const v3 = v2 + 1
      indices[ii++] = v0
      indices[ii++] = v1
      indices[ii++] = v2
      indices[ii++] = v1
      indices[ii++] = v3
      indices[ii++] = v2
    }
  }
  return indices
}

/**
 * 3D spectrum waterfall: log frequency → X, level → Y, time → diagonal (X + Z).
 * Row 0 is the newest slice (nearest edge). Wireframe only.
 */
export class WaterfallView implements Visualizer {
  readonly id = 'waterfall'
  readonly label = '3D'
  readonly surface = 'webgl'
  private readonly canvas: HTMLCanvasElement
  private renderer: THREE.WebGLRenderer | null = null
  private scene: THREE.Scene | null = null
  private camera: THREE.PerspectiveCamera | null = null
  private terrain: THREE.Mesh | null = null
  private readonly positions = new Float32Array(VERT_COUNT * 3)
  private readonly colors = new Float32Array(VERT_COUNT * 3)
  private readonly history = new Float32Array(VERT_COUNT)
  private readonly rowDb = new Float32Array(FREQ_COLS)
  private fMax = 20000
  private cssW = 1
  private cssH = 1

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
  }

  private ensureScene(): void {
    if (this.renderer) return
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer = renderer

    const scene = new THREE.Scene()
    this.scene = scene

    const cam = new THREE.PerspectiveCamera(42, 1, 0.1, 100)
    cam.position.set(CAM_BASE_X, CAM_BASE_Y, CAM_BASE_Z)
    cam.lookAt(LOOK_AT)
    this.camera = cam

    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    geom.setAttribute('color', new THREE.BufferAttribute(this.colors, 3))
    geom.setIndex(new THREE.Uint32BufferAttribute(buildGridIndices(HISTORY_ROWS, FREQ_COLS), 1))
    const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true }))
    scene.add(mesh)
    this.terrain = mesh
  }

  resize(size: Size): void {
    this.ensureScene()
    this.cssW = Math.max(1, size.w)
    this.cssH = Math.max(1, size.h)
    this.renderer!.setSize(this.cssW, this.cssH, false)
    this.camera!.aspect = this.cssW / this.cssH
    this.camera!.updateProjectionMatrix()
  }

  reset(): void {
    this.history.fill(0)
  }

  render(frame: AudioFrame | null, opts: ViewOptions, t: number): void {
    this.ensureScene()
    this.history.copyWithin(FREQ_COLS, 0, (HISTORY_ROWS - 1) * FREQ_COLS)
    if (frame) {
      this.fMax = displayMaxHz(frame.sampleRate)
      resampleLog(frame.freqDb, frame.sampleRate, frame.fftSize, this.rowDb, 20, this.fMax)
      for (let c = 0; c < FREQ_COLS; c++) {
        const prev = this.history[FREQ_COLS + c]!
        const fresh = normDb(this.rowDb[c]!, frame.minDb, frame.maxDb)
        this.history[c] = fresh + (prev - fresh) * FRAME_BLEND
      }
    } else {
      this.idleRow(t)
    }

    const pal = palette(opts)
    this.fillMesh(pal)
    const geom = this.terrain!.geometry
    geom.getAttribute('position').needsUpdate = true
    geom.getAttribute('color').needsUpdate = true

    this.scene!.background = new THREE.Color(`rgb(${pal.bg[0]}, ${pal.bg[1]}, ${pal.bg[2]})`)
    this.camera!.position.x = CAM_BASE_X + Math.sin(t * 0.2) * CAM_SWAY
    this.camera!.lookAt(LOOK_AT)
    this.renderer!.render(this.scene!, this.camera!)
  }

  /** Screen positions (CSS px) of frequency labels along the newest edge. */
  axisLabels(): AxisLabel[] {
    if (!this.camera) return []
    const v = new THREE.Vector3()
    return LABEL_HZ.filter((hz) => hz <= this.fMax).map((hz) => {
      const pos = hzToLogPos(hz, 20, this.fMax)
      v.set(pos * X_SPAN - X_SPAN / 2, 0, Z_SCALE).project(this.camera!)
      return {
        text: axisHz(hz),
        x: (v.x * 0.5 + 0.5) * this.cssW,
        y: (-v.y * 0.5 + 0.5) * this.cssH,
      }
    })
  }

  private idleRow(t: number): void {
    const tt = t * 1.8
    for (let c = 0; c < FREQ_COLS; c++) {
      const u = c / (FREQ_COLS - 1)
      const wobble = 0.12 * Math.sin(tt * 1.4 + u * Math.PI * 3)
      const center = 0.35 + 0.25 * Math.sin(tt * 0.35)
      const band = Math.exp(-((u - center) ** 2) / 0.028)
      const hum = 0.08 * Math.sin(tt * 2.2 + u * 12)
      const v = band * (0.38 + 0.22 * Math.sin(tt * 1.1 + u * 8)) + hum + wobble
      this.history[c] = Math.max(0, Math.min(1, v))
    }
  }

  private fillMesh(pal: Palette): void {
    const denom = HISTORY_ROWS - 1
    for (let row = 0; row < HISTORY_ROWS; row++) {
      const tNorm = row / denom
      const z = (1 - 2 * tNorm) * Z_SCALE
      const base = row * FREQ_COLS
      // Older rows fade toward the background.
      const fade = 1 - tNorm * 0.55
      for (let col = 0; col < FREQ_COLS; col++) {
        const amp = this.history[base + col]!
        const vi = (base + col) * 3
        this.positions[vi] = (col / (FREQ_COLS - 1)) * X_SPAN - X_SPAN / 2 + tNorm * TIME_SHEAR_X
        this.positions[vi + 1] = Math.pow(amp, 0.52) * Y_SCALE
        this.positions[vi + 2] = z
        const c = pal.ramp(0.3 + 0.7 * Math.pow(amp, 0.5) * fade)
        this.colors[vi] = c[0] / 255
        this.colors[vi + 1] = c[1] / 255
        this.colors[vi + 2] = c[2] / 255
      }
    }
  }
}
