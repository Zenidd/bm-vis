function pad2(n: number): string {
  return n.toString().padStart(2, '0')
}

function ts(): string {
  const d = new Date()
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
}

function rand(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function pick<T>(items: readonly T[]): T {
  return items[rand(0, items.length - 1)]!
}

function hexByte(): string {
  return rand(0, 255).toString(16).toUpperCase().padStart(2, '0')
}

const LOG_SUFFIXES = [
  ' · ref locked · drift OK',
  ' · replica ack',
  ' · cross-check OK',
  ' · archived warm tier',
  ' · review clear',
  ' · path steady',
  ' · buffer nominal',
] as const

const CMD_SUFFIXES = ['  # exit 0 · audit ok', '  # exit 0'] as const

const ERROR_SUFFIXES = [
  ' · duty notified',
  ' · containment on',
  ' · checkpoint kept',
  ' · diag staged',
] as const

/** Synthetic facility log: radar, reactor building, security, lab systems, servers. */
export function randomLogLine(): string {
  const t = ts()
  const n = rand(0, 59)

  const core = ((): string => {
    switch (n) {
    case 0:
      return `[${t}] RADAR  band ${pick(['S', 'X', 'Ku'])}  sweep 0x${hexByte()}${hexByte()}  ${pick(['LOCK', 'SCAN', 'TRACK', 'STBY'])}`
    case 1:
      return `[${t}] AZ ${rand(0, 359)}°  EL ${rand(-5, 85)}°  range ${randFloat(0.4, 99.9, 1)} km  clutter ${pick(['LOW', 'NOM', 'ELEVATED'])}`
    case 2:
      return `[${t}] SECTOR ${rand(1, 9)}-${rand(0, 9)}-${rand(0, 9)}  perimeter ${pick(['CLEAR', 'WATCH', 'QUIET'])}`
    case 3:
      return `[${t}] IFF  id ${pick(['UNK', 'CIV', 'MIL', 'SCI'])}  conf ${rand(12, 99)}%`
    case 4:
      return `[${t}] DOPPLER  peak ${randFloat(-120, 120, 1)} Hz  bin ${rand(0, 2047)}`
    case 5:
      return `[${t}] ARRAY  ${pick(['A', 'B', 'C'])}-side  phase ${pick(['aligned', 'drift 0.3°', 'cal OK'])}`
    case 6:
      return `[${t}] WEATHER  cell ${pick(['none', 'distant', 'anvil E'])}  wind ${rand(0, 45)} kt @ ${rand(200, 800)} m`
    case 7:
      return `[${t}] λ  resonance monitor  ${pick(['stable', 'minor beat', 'nominal'])}`
    case 8:
      return `[${t}] ACQUISITION  frame ${rand(1000, 9999)}  SNR ${randFloat(18, 42, 1)} dB`
    case 9:
      return `[${t}] GEO  fix ${pick(['WGS84', 'local grid'])}  err < ${rand(1, 9)} m`
    case 10:
      return `[${t}] ALERT  ${pick(['thermal excursion', 'freq hop', 'spurious'])}  — ${pick(['auto-suppressed', 'logged', 'within limits'])}`
    case 11:
      return `[${t}] LINK  uplink ${pick(['OK', 'marginal', 'FEC 2'])}  latency ${rand(4, 89)} ms`
    case 12:
      return `[${t}] POWER  rail ${pick(['+5V', '+12V', '-12V'])}  ${randFloat(4.85, 12.1, 2)} V  ${pick(['OK', 'ripple low'])}`
    case 13:
      return `[${t}] CLOCK  sync ${pick(['GPS', 'local OCXO', 'holdover'])}  offset ${randFloat(-80, 80, 2)} µs`
    case 14:
      return `[${t}] FILTER  HPF ${pick(['80 Hz', '120 Hz'])}  LPF ${pick(['8 kHz', '12 kHz'])}  bypass ${pick(['OFF', 'OFF', 'ARM'])}`
    case 15:
      return `[${t}] BUFFER  underrun 0  overrun 0  ring ${rand(64, 99)}%`
    case 16:
      return `[${t}] SESSION  op ${pick(['ARCAN', 'NOVA', 'KILO'])}_${rand(100, 999)}  role ${pick(['read', 'monitor'])}`
    case 17:
      return `[${t}] BACKUP  tape ${pick(['idle', 'verify', 'rewind'])}  slot ${rand(1, 8)}`
    case 18:
      return `[${t}] HVAC  lab ${rand(18, 24)}°C  RH ${rand(30, 55)}%`
    case 19:
      return `[${t}] DOOR  ${pick(['sealed', 'interlock', 'bypass disarmed'])}`
    case 20:
      return `[${t}] CAM  ${rand(1, 16)}  ${pick(['online', 'no signal', 'test pattern'])}`
    case 21:
      return `[${t}] NET  route ${pick(['primary', 'fallback'])}  hop ${rand(1, 12)}`
    case 22:
      return `> visctl --trace audio --buf ${rand(512, 4096)} --ok`
    case 23:
      return `> radarctl --mock off --sector ${rand(1, 8)}`
    case 24:
      return `[${t}] NOISE  floor ${randFloat(-96, -72, 1)} dBFS  crest ${randFloat(8, 18, 1)} dB`
    case 25:
      return `[${t}] PULSE  PRF ${pick(['1 kHz', '2 kHz', '4 kHz'])}  duty ${randFloat(0.1, 2.5, 2)}%`
    case 26:
      return `[${t}] TARGET  track ${pick(['—', `T-${rand(100, 999)}`, 'fleeting'])}  class ${pick(['?', 'bio', 'metal'])}`
    case 27:
      return `[${t}] MAP  tile ${rand(0, 63)}/${rand(0, 63)}  cache ${pick(['hit', 'miss', 'warm'])}`
    case 28:
      return `[${t}] SIGINT  bin ${rand(0, 255)}  ${pick(['quiet', 'burst', 'carrier'])}`
    case 29:
      return `[${t}] CAL  sweep ${rand(1, 9)}/${rand(1, 9)}  residual ${randFloat(0.01, 0.4, 3)}`
    case 30:
      return `[${t}] WATCH  timer T+${rand(0, 59)}:${pad2(rand(0, 59))}  ${pick(['hold', 'armed', 'clear'])}`
    case 31:
      return `[${t}] FUEL  gen ${rand(72, 99)}%  ${pick(['online', 'exercise'])}`
    case 32:
      return `[${t}] RADIATION  ${pick(['background', 'elevated', 'shielded path'])}  µSv/h ${randFloat(0.05, 0.25, 2)}`
    case 33:
      return `[${t}] SEISMIC  M ${randFloat(0.0, 2.5, 1)}  ${pick(['none felt', 'trace', 'noise'])}`
    case 34:
      return `[${t}] SAT  ${rand(1, 24)} vis  next pass ${rand(12, 88)} min`
    case 35:
      return `[${t}] LO  ${pick(['locked', 'search'])}  IF ${randFloat(10.5, 21.4, 2)} MHz`
    case 36:
      return `[${t}] AGENT  ping ${rand(1, 255)}  queue depth ${rand(0, 4)}`
    case 37:
      return `[${t}] CHECKSUM  block ${hexByte()}${hexByte()}${hexByte()}${hexByte()}  ${pick(['OK', 'OK', 'repaired'])}`
    case 38:
      return `[${t}] USER  kiosk_${rand(10, 99)}  ${pick(['auth OK', 'read-only'])}`
    case 39:
      return `[${t}] EXPORT  job ${pick(['queued', 'done', 'skipped'])}  bytes ${rand(1024, 999999)}`
    case 40:
      return `[${t}] ANOMALY  ${pick(['none', 'brief spike', 'harmonic'])}  conf ${rand(1, 40)}%`
    case 41:
      return `[${t}] BEAM  width ${randFloat(1.2, 4.5, 1)}°  gain ${randFloat(-3, 12, 1)} dB`
    case 42:
      return `[${t}] ECHO  multipath ${pick(['low', 'moderate'])}  delay ${rand(1, 40)} µs`
    case 43:
      return `[${t}] MODE  ${pick(['STANDBY', 'ACTIVE', 'CAL'])}  ${pick(['all green', 'one advisory'])}`
    case 44:
      return `[${t}] TELEM  batch ${rand(10000, 99999)}  loss ${rand(0, 1)}%`
    case 45:
      return `[${t}] VAULT  access ${pick(['sealed', 'audit log', 'time lock'])}`
    case 46:
      return `[${t}] SIM  ${pick(['physics', 'weather', 'traffic'])}  tick ${rand(1, 999)} ms`
    case 47:
      return `[${t}] REACTOR  power ${randFloat(45, 102, 1)}%  thermal ${pick(['nominal', 'banking', 'flat'])}`
    case 48:
      return `[${t}] COOLANT  loop ${pick(['A', 'B', 'C'])}  flow ${randFloat(92, 101, 1)}%  ΔT ${rand(4, 12)}°C`
    case 49:
      return `[${t}] CONTAINMENT  pressure ${pick(['zone-1', 'zone-2', 'annulus'])}  kPa ${randFloat(98.5, 102.2, 2)}`
    case 50:
      return `[${t}] SCRAM  interlock ${pick(['ARM', 'SAFE', 'TEST'])}  rods ${pick(['parked', 'inserting', 'latched'])}`
    case 51:
      return `[${t}] BIOSHIELD  door ${rand(1, 12)}  ${pick(['closed', 'cycling', 'sealed'])}  dose rate nominal`
    case 52:
      return `[${t}] ACCESS  badge ${pick(['SCI-3', 'SEC-2', 'OPS-1', 'VIS'])}  gate ${rand(1, 8)}  granted`
    case 53:
      return `[${t}] MANTRAP  bay ${rand(1, 4)}  ${pick(['idle', 'occupied', 'purge cycle'])}`
    case 54:
      return `[${t}] SERVER  rack-${rand(1, 24)}-${String.fromCharCode(65 + rand(0, 3))}  CPU ${rand(12, 78)}%  temp ${rand(38, 58)}°C`
    case 55:
      return `[${t}] STORAGE  SAN vol ${pick(['/data', '/vault', '/logs'])}  ${rand(22, 94)}%  ${pick(['OK', 'tiering', 'scrub'])}`
    case 56:
      return `[${t}] UPS  string ${rand(1, 3)}  batt ${rand(88, 100)}%  ${pick(['online', 'float', 'self-test'])}`
    case 57:
      return `[${t}] FIRE  panel ${pick(['N', 'S', 'E', 'W'])}-${rand(1, 9)}  ${pick(['clear', 'trouble', 'test'])}`
    case 58:
      return `[${t}] INTRUSION  zone ${pick(['PERIM', 'LAB', 'SERVER', 'PARK'])}-${rand(10, 99)}  ${pick(['quiet', 'motion', 'verified'])}`
    case 59:
      return `[${t}] DOSIMETRY  badge poll batch ${rand(100, 999)}  outliers 0  sync OK`
    default:
      return `[${t}] HEARTBEAT  seq ${rand(100000, 999999)}  ${pick(['ok', 'ok', 'ok', 'jitter +1ms'])}`
    }
  })()

  if (core.startsWith('>')) {
    return core + pick(CMD_SUFFIXES)
  }
  return core + pick(LOG_SUFFIXES)
}

function randFloat(min: number, max: number, decimals: number): string {
  return (Math.random() * (max - min) + min).toFixed(decimals)
}

/** Synthetic error / fault — facility systems only. */
export function randomErrorLine(): string {
  const t = ts()
  const n = rand(0, 22)

  const core = ((): string => {
    switch (n) {
    case 0:
      return `[${t}] ERROR  telemetry gap ${rand(1, 24)} frames  err 0x${hexByte()}${hexByte()}`
    case 1:
      return `[${t}] FATAL  ring buffer underrun  driver ${pick(['alsa', 'coreaudio', 'wasapi'])}`
    case 2:
      return `[${t}] ERROR  CRC mismatch  block ${hexByte()}${hexByte()}${hexByte()}${hexByte()}`
    case 3:
      return `[${t}] FAIL  radar PLL unlock  retry ${rand(1, 5)}/${rand(3, 9)}`
    case 4:
      return `[${t}] ERROR  uplink timeout  host ${pick(['10.0.0.7', '172.16.4.2', '192.168.0.1'])}`
    case 5:
      return `[${t}] SEGV  addr 0x${hexByte()}${hexByte()}${hexByte()}${hexByte()}  thread ${pick(['radar', 'dsp', 'ui'])}`
    case 6:
      return `[${t}] ERROR  NVMe ${pick(['timeout', 'UNC', 'SMART trip'])}  slot ${rand(0, 3)}`
    case 7:
      return `[${t}] FAIL  calibration drift ${randFloat(0.4, 8.2, 2)}°  auto-hold`
    case 8:
      return `[${t}] ERROR  ADC ${pick(['overflow', 'missing code', 'noise floor'])}  ch ${rand(0, 7)}`
    case 9:
      return `[${t}] PANIC  watchdog ${rand(1, 3)}  last good ${ts()}`
    case 10:
      return `[${t}] ERROR  permission denied  path /vault/${pick(['keys', 'logs', 'samples'])}`
    case 11:
      return `[${t}] FAIL  thermal trip  sensor ${pick(['A', 'B', 'C'])}  ${rand(68, 92)}°C`
    case 12:
      return `[${t}] ERROR  packet loss ${rand(2, 40)}%  route ${pick(['primary', 'mesh'])}`
    case 13:
      return `[${t}] FATAL  stack overflow  task ${pick(['parse', 'render', 'io'])}`
    case 14:
      return `[${t}] ERROR  clock slip ${randFloat(120, 900, 0)} µs  holdover`
    case 15:
      return `[${t}] FAIL  actuator ${pick(['stuck', 'limit', 'fault'])}  id ${rand(1, 16)}`
    case 16:
      return `[${t}] ERROR  key ${pick(['expired', 'mismatch', 'revoked'])}  session ${rand(1000, 9999)}`
    case 17:
      return `[${t}] OOM  alloc ${rand(1, 512)} MiB failed  heap ${rand(72, 99)}%`
    case 18:
      return `[${t}] ERROR  parity  lane ${rand(0, 7)}  ${pick(['corrected', 'uncorrectable'])}`
    case 19:
      return `[${t}] WARN  coolant flow ${pick(['A', 'B'])}  ${randFloat(78, 94, 1)}%  investigate`
    case 20:
      return `[${t}] ERROR  containment seal ${pick(['primary', 'secondary'])}  sensor drift  L2 notified`
    case 21:
      return `[${t}] FAIL  diesel start test  block ${rand(1, 3)}  maintenance window required`
    default:
      return `[${t}] ERROR  unknown fault  code ${rand(1000, 9999)}  escalate ${pick(['L1', 'L2', 'duty'])}`
    }
  })()

  return core + pick(ERROR_SUFFIXES)
}
