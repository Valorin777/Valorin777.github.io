// GT3 RS recordings, 2–8k rpm in 1k steps. "off" is overrun, "on" is under load.
(() => {
  'use strict';
  const idle = 950, limit = 9000;
  let ctx, bus, master, timer, sleep, ready, sequence = 0;
  let on = false, pedal = false, rpm = 0, target = idle, load = 0;
  let last, blip, lift, shift, drift, opening;
  const loops = [];
  for (let base = 2000; base <= 8000; base += 1000) {
    for (const layer of ['off', 'on']) loops.push({base, layer});
  }
  const banks = ['off', 'on'].map(name => loops.filter(s => s.layer === name));
  const clamp = x => Math.max(0, Math.min(1, x));
  const blend = (x, y, dt, tau) => x + (y - x) * (1 - Math.exp(-dt / tau));

  // Warm the same-origin file cache without opening the audio device.
  function fetchLoop(s) {
    if (s.file) return s.file;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    s.file = fetch('./audio/' + s.layer + '_' + s.base + '.wav', {signal: controller.signal})
      .then(res => { if (!res.ok) throw Error(res.status); return res.arrayBuffer(); })
      .catch(() => { s.file = null; return null; })
      .finally(() => clearTimeout(timeout));
    return s.file;
  }
  const preload = () => { if (!navigator.connection?.saveData) loops.forEach(fetchLoop); };
  if (document.readyState === 'complete') preload();
  else addEventListener('load', preload, {once: true});

  function build() {
    ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    bus = ctx.createBiquadFilter();
    bus.type = 'highpass';
    bus.frequency.value = 28;
    bus.Q.value = -3;
    master = ctx.createGain();
    master.gain.value = 0;
    bus.connect(master).connect(ctx.destination);
    // Keep the dry mono mic centred, with two quiet, short room reflections.
    const stereo = ctx.createChannelMerger(2);
    [.013, .021].forEach((time, side) => {
      const echo = ctx.createDelay(.05), wet = ctx.createGain();
      echo.delayTime.value = time;
      wet.gain.value = .087;
      bus.connect(echo).connect(wet).connect(stereo, 0, side);
    });
    stereo.connect(master);
  }

  async function prepare(s) {
    const bytes = await fetchLoop(s);
    if (!bytes) return;
    try {
      // Callback form works with Safari too. The decoded PCM is reused on restart.
      const audio = await new Promise((ok, fail) => ctx.decodeAudioData(bytes.slice(0), ok, fail));
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = audio;
      source.loop = true;
      source.playbackRate.value = idle / s.base;
      gain.gain.value = 0;
      source.connect(gain).connect(bus);
      source.start();
      s.rate = source.playbackRate;
      s.level = gain.gain;
      return true;
    } catch { s.file = null; }
  }

  function loadBanks() {
    // Let the low register play while the upper registers finish decoding.
    // A single slow request must not keep the entire engine silent.
    const jobs = loops.map(prepare);
    const low = Promise.all(jobs.slice(0, 4));
    const all = Promise.all(jobs);
    const shortWait = new Promise(ok => setTimeout(ok, 330));
    return Promise.race([low, shortWait]).then(() => {
      if (!loops.some(s => s.level)) return all;
    });
  }

  // Blend neighbouring speeds in each bank, then crossfade the two banks.
  // If a file is unavailable the nearest working loops span the gap.
  function mix(bank, volume, now) {
    let a, b;
    for (const s of bank) {
      if (!s.level) continue;
      if (s.base <= rpm) a = s;
      if (!b && s.base >= rpm) b = s;
    }
    a ||= b;
    b ||= a;
    if (!a) return;
    const angle = a === b ? 0 : (rpm - a.base) / (b.base - a.base) * Math.PI / 2;
    for (const s of bank) {
      if (!s.level) continue;
      const weight = s === a ? Math.cos(angle) : s === b ? Math.sin(angle) : 0;
      if (!weight && !s.active) continue;
      // Prime the pitch silently on entry. Once audible it follows the flywheel.
      const ratio = rpm / s.base;
      if (!s.active) s.rate.setValueAtTime(ratio, now);
      else s.rate.setTargetAtTime(ratio, now, .015);
      s.level.setTargetAtTime(volume * weight, now, .019);
      s.active = weight > 0;
    }
  }

  function tick() {
    const t = ctx.currentTime, dt = Math.min(.09, Math.max(.001, t - last));
    last = t;
    const goal = pedal || t < opening ? limit : t < blip ? 4450 : target;
    const cut = goal === limit && rpm >= 8850 ? Math.max(0, Math.sin(t * 63)) : 0;
    const rising = goal > rpm;
    const chasing = target > idle && !pedal;
    const effort = t < shift ? 0 : pedal || t < opening || t < blip ? 1 :
      clamp((goal - idle) / 10800 + (goal - rpm) / 1100);
    load = blend(load, effort, dt, rising ? .052 : .08);
    drift = blend(drift, Math.random() * 2 - 1, dt, .085);
    const aim = goal + (goal === limit ? 310 : goal === idle ? 16 + drift * 70 : 0);
    if (chasing) rpm = blend(rpm, aim, dt, t < shift ? .032 : .077);
    else if (rising) rpm += dt * Math.min((aim - rpm) * 7, t < blip ? 12700 : 5270 + rpm * .39);
    else rpm = blend(rpm, aim, dt, .42);
    rpm = Math.max(idle, Math.min(limit, rpm - Math.min(dt, .024) * cut * 5900));
    const x = clamp((rpm - idle) / (limit - idle));
    const coast = lift > 0 && t >= lift ? Math.exp(-(t - lift) * 4) * x : 0;
    const angle = (.12 * (1 - x) + load * (.83 + x * .02)) * Math.PI / 2;
    const volume = (.58 + .36 * x + .32 * load + .18 * coast) * (1 - .34 * cut);
    const off = banks[0].some(s => s.level), power = banks[1].some(s => s.level);
    mix(banks[0], volume * (power ? Math.cos(angle) : 1), t);
    mix(banks[1], volume * (off ? Math.sin(angle) : 1), t);
  }

  async function start() {
    clearTimeout(sleep);
    if (!ctx) build();
    // Resume synchronously in the user gesture, before awaiting any fetch or decode.
    const resuming = ctx.resume();
    if (on) { await resuming; return on; }
    const token = ++sequence;
    on = true;
    rpm = idle;
    drift = load = shift = lift = opening = 0;
    blip = -1;
    try {
      if (!ready) ready = loadBanks();
      await Promise.all([resuming, ready]);
      if (token !== sequence) return false;
      if (!loops.some(s => s.level)) {
        ready = null;
        throw Error('GT3 RS recordings unavailable');
      }
      last = ctx.currentTime;
      if (blip === -1) lift = blip = last + .35;
      if (opening) opening = last + .155;
      tick();
      master.gain.setTargetAtTime(1, last, .035);
      timer = setInterval(tick, 16);
      return true;
    } catch (error) {
      if (token === sequence) stop();
      throw error;
    }
  }
  function stop() {
    if (!on) return;
    ++sequence;
    clearInterval(timer);
    on = pedal = false;
    rpm = 0;
    target = idle;
    master.gain.setTargetAtTime(0, ctx.currentTime, .024);
    sleep = setTimeout(() => {
      if (!on && ctx.state === 'running') ctx.suspend().catch(() => {});
    }, 215);
  }
  function rev(held) {
    if (!on) return;
    if (pedal && !held) lift = ctx.currentTime;
    if (held) opening = ctx.currentTime + .155;
    pedal = !!held;
    target = idle;
    blip = shift = 0;
  }
  function setRPM(value) {
    if (!on || !Number.isFinite(value)) return;
    if (value < rpm - 1400) {
      lift = ctx.currentTime;
      if (value > idle) shift = lift + .105;
    }
    target = Math.min(limit, Math.max(idle, value));
    pedal = false;
    opening = blip = 0;
  }
  globalThis.RSMotor = { start, stop, rev, setRPM, getRPM: () => Math.round(rpm), isOn: () => on };
})();
