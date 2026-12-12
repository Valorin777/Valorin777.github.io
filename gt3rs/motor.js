// Procedural flat-six. No recording or network request is needed.
(() => {
  'use strict';
  const idle = 950, limit = 9000;
  let ctx, layers, level, tone, master, timer, suspendTimer;
  let on = false, pedal = false, demand = idle, speed = 0, load = 0;
  let last, blip, lift, wobble = 0;
  const clamp = x => Math.max(0, Math.min(1, x));
  const ease = (x, y, dt, tau) => x + (y - x) * (1 - Math.exp(-dt / tau));

  // Bake complete 720-degree cycles once. Three overlapping speed ranges
  // keep exhaust resonances roughly fixed as the firing rate sweeps up.
  function bank(rpm, cycles) {
    const rate = 24000;
    const size = Math.round(rate * 120 * cycles / rpm);
    const buffer = ctx.createBuffer(2, size, rate);
    const period = size / (6 * cycles);
    const power = [1, .9, 1.07, .97, .92, 1.04];
    const spacing = [0, .009, -.012, -.003, .008, -.009];
    const intensity = rpm / limit;
    const dry = new Float32Array(size), split = new Float32Array(size);
    const jitter = () => Math.random() * 2 - 1;
    const pulse = new Float32Array(Math.ceil(period * 2));
    for (let j = 0; j < pulse.length; j++) {
      pulse[j] = Math.exp(-5.6 * j / period) - Math.exp(-46 * j / period);
    }
    for (let k = 0; k < cycles * 6; k++) {
      const first = Math.round(period * (k + spacing[k % 6] + jitter() * .017));
      const force = power[k % 6] * (1 + jitter() * (.18 - intensity * .11));
      for (let j = 0; j < pulse.length; j++) {
        const i = (first + j + size) % size;
        const source = force * pulse[j] * (1 + (.26 + intensity * .28) * jitter());
        dry[i] += source;
        split[i] += k % 2 ? source : -source;
      }
    }
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      const side = ch ? 1 : -1;
      let body = 0, air = 0, prev = 0, dc = 0, sum = 0;
      // Negative pre-roll brings the exhaust and intake filters to steady state.
      for (let j = -2048; j < size; j++) {
        const i = (j + size) % size;
        const pipe = dry[i] + (.1 + side * .17) * split[i]
          - .57 * dry[(i + size - 47 - side) % size]
          + .32 * dry[(i + size - 95) % size]
          - .21 * dry[(i + size - 139 + side * 3) % size]
          + .15 * dry[(i + size - 313 - side * 25) % size];
        body += (.17 + intensity * .18) * (pipe - body);
        dc += .008 * (body - dc);
        const inlet = dry[i] - dry[(i + size - 10) % size] + .1 * jitter();
        const next = (1.81 - .065 * intensity) * air - .89 * prev + .035 * inlet;
        prev = air;
        air = next;
        const sample = Math.tanh(2.6 * (body - dc + air * (.34 + intensity * .43)));
        if (j >= 0) {
          out[i] = sample;
          sum += sample * sample;
        }
      }
      const trim = .24 / Math.sqrt(sum / size);
      for (let j = 0; j < size; j++) out[j] *= trim;
    }
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = idle / rpm;
    gain.gain.value = 0;
    source.connect(gain).connect(tone);
    source.start();
    return { source, rpm, gain: gain.gain };
  }

  function build() {
    ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    level = ctx.createGain();
    tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = -.5;
    const rumble = ctx.createBiquadFilter();
    rumble.type = 'highpass';
    rumble.frequency.value = 34;
    rumble.Q.value = -.5;
    tone.connect(rumble).connect(level).connect(master).connect(ctx.destination);
    layers = [bank(1200, 13), bank(3600, 34), bank(7200, 65)];
  }

  function update() {
    const now = ctx.currentTime;
    const dt = Math.min(.09, Math.max(.001, now - last));
    last = now;
    const launch = now < blip && !pedal;
    const goal = pedal ? limit : launch ? 4650 : demand;
    const cut = goal === limit && speed > 8870;
    const limiter = cut ? Math.pow(Math.max(0, Math.sin(now * 66)), 2) : 0;
    const effort = clamp((goal - idle) / (limit - idle) * .85 + (goal - speed) / 1900);
    load = ease(load, effort, dt, .055);
    // Flywheel inertia, overrun and small variations in combustion at idle.
    wobble = ease(wobble, Math.random() * 2 - 1, dt, .052);
    const variation = (wobble * 47 + 11 * Math.sin(17 * now)) * (1 - load);
    const target = goal + (goal === limit ? 320 : variation);
    const accel = speed < target
      ? Math.min((target - speed) * (launch ? 7 : 5), launch ? 11800 : 5400 + speed * .37)
      : Math.max(-8600, (target - speed) * 2.45);
    speed = Math.min(limit, Math.max(idle, speed + accel * dt - limiter * Math.min(.022, dt) * 7500));
    const x = clamp((speed - idle) / (limit - idle));
    const a = clamp((speed - 1450) / 1400), b = clamp((speed - 3950) / 2150);
    const weights = [Math.sqrt(1 - a), Math.sqrt(a - b), Math.sqrt(b)];
    for (let i = 0; i < 3; i++) {
      const { source, rpm, gain } = layers[i];
      source.playbackRate.setTargetAtTime(Math.min(2.65, speed / rpm), now, .02);
      gain.setTargetAtTime(weights[i], now, .018);
    }
    const coast = now - lift;
    const burble = coast > 0 && coast < .52 && !pedal
      ? Math.pow(Math.max(0, Math.sin(coast * 41 + Math.sin(coast * 31))), 4)
        * (1 - coast / .52) * Math.min(x * 3, 1) : 0;
    tone.frequency.setTargetAtTime(810 + x * 1930 + load * 3850 + burble * 1400, now, .03);
    const volume = (.18 + .16 * x + .47 * load + .25 * burble) * (1 - .52 * limiter);
    level.gain.setTargetAtTime(volume, now, .016);
  }

  async function start() {
    clearTimeout(suspendTimer);
    if (!ctx || ctx.state === 'closed') build();
    const resuming = ctx.resume();
    if (!on) {
      on = true;
      speed = idle;
      load = 0;
      last = ctx.currentTime;
      blip = last + .365;
      lift = blip;
      master.gain.setTargetAtTime(1, last, .035);
      update();
      timer = setInterval(update, 20);
    }
    try { await resuming; }
    catch (error) { stop(); throw error; }
    return on;
  }
  function stop() {
    if (!on) return;
    clearInterval(timer);
    on = pedal = false;
    speed = 0;
    demand = idle;
    master.gain.setTargetAtTime(0, ctx.currentTime, .024);
    suspendTimer = setTimeout(() => {
      if (!on && ctx.state === 'running') ctx.suspend().catch(() => {});
    }, 215);
  }
  function rev(held) {
    if (!on) return;
    if (pedal && !held) lift = ctx.currentTime;
    pedal = !!held;
    demand = idle;
    blip = 0;
  }
  function setRPM(value) {
    if (!on || !Number.isFinite(value)) return;
    if (speed > value + 1650 && demand >= speed) lift = ctx.currentTime;
    demand = Math.min(limit, Math.max(idle, value));
    pedal = false;
    blip = 0;
  }
  globalThis.RSMotor = { start, stop, rev, setRPM, getRPM: () => Math.round(speed), isOn: () => on };
})();
