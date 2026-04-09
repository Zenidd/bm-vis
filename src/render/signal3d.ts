import * as THREE from 'three'

/** Frequency bins across X (resampled from analyser). */
const FREQ_COLS = 160
const HISTORY_ROWS = 96

const VERT_COUNT = FREQ_COLS * HISTORY_ROWS

/** Soft blend with previous spectrum slice. */
const FRAME_BLEND = 0.08

const Y_SCALE = 1.45
const X_SPAN = 3.35
const Z_SCALE = 1.72
/**
 * Time axis t (older rows): recedes along +X and −Z so it reads front-left → back-right
 * (sketch: wavy “now” edge in front, history sliding away along t).
 */
const TIME_SHEAR_X = 1.08

/** Camera — farther back for a wider view; oblique toward the near edge. */
const CAM_BASE_X = 0.45
const CAM_BASE_Y = 1.02
const CAM_BASE_Z = 6.15
const CAM_SWAY = 0.08
const LOOK_AT = new THREE.Vector3(0.1, 0.26, 0.65)

/** Display range (Hz) — log-spaced columns map into this band. */
const FREQ_MIN_HZ = 20
const FREQ_MAX_HZ_CAP = 20000

/** Line color: purple → lavender (height); slightly lifted for visibility on black wireframe. */
function setSpectrumColor(out: Float32Array, i3: number, amp: number): void {
  const t = Math.pow(Math.max(0, Math.min(1, amp)), 0.4)
  out[i3] = 0.12 + t * 0.78
  out[i3 + 1] = 0.06 + t * 0.68
  out[i3 + 2] = 0.18 + t * 0.82
}

/**
 * Map each display column to a log-spaced Hz, then sample FFT bins (linear in Hz).
 * Bass gets more width; treble is compressed — standard spectrum “by frequency”.
 */
function resampleFreqToRowLog(
  freq: Uint8Array,
  binCount: number,
  sampleRate: number,
  row: Float32Array
): void {
  const nyquist = sampleRate * 0.5
  const fMax = Math.min(FREQ_MAX_HZ_CAP, nyquist * 0.99)
  const fMin = Math.min(FREQ_MIN_HZ, fMax * 0.002)
  const maxIdx = binCount - 1
  if (maxIdx < 1 || fMax <= fMin) {
    row.fill(0)
    return
  }

  const logSpan = Math.log(fMax / fMin)

  for (let c = 0; c < FREQ_COLS; c++) {
    const t = c / (FREQ_COLS - 1)
    const hz = fMin * Math.exp(t * logSpan)
    const binFloat = (hz / nyquist) * maxIdx
    const i0 = Math.floor(binFloat)
    const i1 = Math.min(i0 + 1, maxIdx)
    const w = binFloat - i0
    const v0 = freq[i0]! / 255
    const v1 = freq[i1]! / 255
    row[c] = v0 + (v1 - v0) * w
  }
}

function buildGridIndices(rows: number, cols: number): Uint32Array {
  const quads = (rows - 1) * (cols - 1)
  const indices = new Uint32Array(quads * 6)
  let ii = 0
  for (let row = 0; row < rows - 1; row++) {
    for (let col = 0; col < cols - 1; col++) {
      const v0 = row * cols + col
      const v1 = row * cols + col + 1
      const v2 = (row + 1) * cols + col
      const v3 = (row + 1) * cols + col + 1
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
 * 3D spectrum waterfall: frequency → X, magnitude → Y, time → diagonal (X + Z).
 * Row 0 = newest (nearest edge); wireframe only (no solid fill).
 */
export class Signal3DRenderer {
  private readonly canvas: HTMLCanvasElement
  private renderer: THREE.WebGLRenderer | null = null
  private scene: THREE.Scene | null = null
  private camera: THREE.PerspectiveCamera | null = null
  private terrain: THREE.Mesh | null = null
  private readonly positions: Float32Array
  private readonly colors: Float32Array
  private readonly history: Float32Array
  private readonly rowScratch: Float32Array
  private freqBuf: Uint8Array<ArrayBuffer>
  private disposed = false

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.history = new Float32Array(FREQ_COLS * HISTORY_ROWS)
    this.rowScratch = new Float32Array(FREQ_COLS)
    this.freqBuf = new Uint8Array(new ArrayBuffer(2048))
    this.positions = new Float32Array(VERT_COUNT * 3)
    this.colors = new Float32Array(VERT_COUNT * 3)
    this.history.fill(0)
  }

  private ensureScene(): void {
    if (this.renderer) {
      return
    }

    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.NoToneMapping
    renderer.toneMappingExposure = 1
    this.renderer = renderer

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x000000)
    this.scene = scene

    const cam = new THREE.PerspectiveCamera(42, 1, 0.1, 100)
    cam.position.set(CAM_BASE_X, CAM_BASE_Y, CAM_BASE_Z)
    cam.lookAt(LOOK_AT)
    this.camera = cam

    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    geom.setAttribute('color', new THREE.BufferAttribute(this.colors, 3))
    geom.setIndex(new THREE.Uint32BufferAttribute(buildGridIndices(HISTORY_ROWS, FREQ_COLS), 1))

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      wireframe: true,
    })

    const mesh = new THREE.Mesh(geom, mat)
    scene.add(mesh)
    this.terrain = mesh

    this.fillMeshFromHistory()
  }

  private fillMeshFromHistory(): void {
    const denom = Math.max(1, HISTORY_ROWS - 1)
    for (let row = 0; row < HISTORY_ROWS; row++) {
      const tNorm = row / denom
      // Newest (row 0) near camera (+Z); older rows farther (−Z) and shifted +X → diagonal time axis.
      const z = (1 - 2 * tNorm) * Z_SCALE
      const base = row * FREQ_COLS
      for (let col = 0; col < FREQ_COLS; col++) {
        const amp = this.history[base + col]!
        const shaped = Math.pow(Math.max(0, Math.min(1, amp)), 0.52)
        const y = shaped * Y_SCALE
        const xFreq = (col / (FREQ_COLS - 1)) * X_SPAN - X_SPAN / 2
        const x = xFreq + tNorm * TIME_SHEAR_X
        const vi = (base + col) * 3
        this.positions[vi] = x
        this.positions[vi + 1] = y
        this.positions[vi + 2] = z
        setSpectrumColor(this.colors, vi, amp)
      }
    }
  }

  resize(): void {
    this.ensureScene()
    const w = Math.max(1, this.canvas.clientWidth)
    const h = Math.max(1, this.canvas.clientHeight)
    this.renderer!.setSize(w, h, false)
    this.camera!.aspect = w / h
    this.camera!.updateProjectionMatrix()
  }

  draw(analyser: AnalyserNode): void {
    this.ensureScene()
    const n = analyser.frequencyBinCount
    if (this.freqBuf.length !== n) {
      this.freqBuf = new Uint8Array(new ArrayBuffer(n)) as Uint8Array<ArrayBuffer>
    }
    analyser.getByteFrequencyData(this.freqBuf)

    this.history.copyWithin(FREQ_COLS, 0, (HISTORY_ROWS - 1) * FREQ_COLS)

    resampleFreqToRowLog(this.freqBuf, n, analyser.context.sampleRate, this.rowScratch)
    for (let c = 0; c < FREQ_COLS; c++) {
      const prev = this.history[FREQ_COLS + c]!
      const fresh = this.rowScratch[c]!
      this.history[c] = fresh + (prev - fresh) * FRAME_BLEND
    }

    this.fillMeshFromHistory()

    const geom = this.terrain!.geometry
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute
    const colAttr = geom.getAttribute('color') as THREE.BufferAttribute
    posAttr.needsUpdate = true
    colAttr.needsUpdate = true

    this.camera!.position.x = CAM_BASE_X + Math.sin(performance.now() * 0.0002) * CAM_SWAY
    this.camera!.lookAt(LOOK_AT)

    this.renderer!.render(this.scene!, this.camera!)
  }

  drawIdle(): void {
    this.ensureScene()
    this.history.copyWithin(FREQ_COLS, 0, (HISTORY_ROWS - 1) * FREQ_COLS)
    const t = performance.now() * 0.0018
    for (let c = 0; c < FREQ_COLS; c++) {
      const u = c / (FREQ_COLS - 1)
      const wobble = 0.12 * Math.sin(t * 1.4 + u * Math.PI * 3)
      const center = 0.35 + 0.25 * Math.sin(t * 0.35)
      const band = Math.exp(-((u - center) ** 2) / 0.028)
      const hum = 0.08 * Math.sin(t * 2.2 + u * 12)
      const v = band * (0.38 + 0.22 * Math.sin(t * 1.1 + u * 8)) + hum + wobble
      this.history[c] = Math.max(0, Math.min(1, v))
    }

    this.fillMeshFromHistory()

    const geom = this.terrain!.geometry
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute
    const colAttr = geom.getAttribute('color') as THREE.BufferAttribute
    posAttr.needsUpdate = true
    colAttr.needsUpdate = true

    this.camera!.position.x = CAM_BASE_X + Math.sin(performance.now() * 0.0002) * CAM_SWAY
    this.camera!.lookAt(LOOK_AT)

    this.renderer!.render(this.scene!, this.camera!)
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    this.terrain?.geometry.dispose()
    ;(this.terrain?.material as THREE.Material)?.dispose()
    this.renderer?.dispose()
    this.renderer = null
    this.scene = null
    this.camera = null
    this.terrain = null
  }
}
