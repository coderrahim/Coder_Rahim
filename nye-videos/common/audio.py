"""Procedural soundtrack + SFX for the race videos.

usage: python3 audio.py <videoDir>   (reads <dir>/audio.json + <dir>/race.json, writes <dir>/audio.wav)

audio.json keys:
  duration, bpm, root (midi), prog (list of [semitone, 'm'|'M']), go (beat-drop time),
  countdown [t0, dt] (3 beeps then GO), win (winner time), fireworks [times], cheer (time),
  extra: [{t, type, gain}] (types: pop, whoosh, bell, gong, out, splash), seed, lead ('pluck'|'square'|'bell'),
  roll (bool: rolling rumble from racer speed), sfxGain, musicGain
"""
import json, sys, os, math
import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100
rng = np.random.default_rng(1)


def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)


def lp(x, f, order=2):
    f = min(f, SR * 0.45)
    return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)


def hp(x, f, order=2): return sosfilt(butter(order, f, 'high', fs=SR, output='sos'), x)


def bp(x, lo, hi, order=2): return sosfilt(butter(order, [lo, min(hi, SR * 0.45)], 'band', fs=SR, output='sos'), x)


def tt(d): return np.arange(int(d * SR)) / SR


def saw(f, d, detune=0.0):
    t = tt(d); ph = (f * (1 + detune)) * t + rng.random()
    return 2 * (ph % 1) - 1


def sq(f, d, duty=0.5):
    t = tt(d); return np.where(((f * t) % 1) < duty, 1.0, -1.0)


def env(d, a=0.005, decay=0.2, s=0.0, r=0.05):
    n = int(d * SR); t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * (s + (1 - s) * np.exp(-np.maximum(0, t - a) / max(decay, 1e-4)))
    rel = int(r * SR)
    if rel and n > rel: e[-rel:] *= np.linspace(1, 0, rel)
    return e


class Mix:
    def __init__(self, dur):
        self.n = int(dur * SR); self.L = np.zeros(self.n); self.R = np.zeros(self.n)

    def add(self, t, sig, gain=1.0, pan=0.0):
        i = int(t * SR)
        if i >= self.n or len(sig) == 0: return
        if i < 0: sig = sig[-i:]; i = 0
        k = min(len(sig), self.n - i)
        l = math.cos((pan + 1) * math.pi / 4) * 1.414; r = math.sin((pan + 1) * math.pi / 4) * 1.414
        self.L[i:i + k] += sig[:k] * gain * l; self.R[i:i + k] += sig[:k] * gain * r


# ---------------- instruments ----------------
def kick():
    d = 0.42; t = tt(d); f = 45 + 110 * np.exp(-t * 28)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5)
    s[:200] += np.linspace(.6, 0, 200) * rng.standard_normal(200) * .5
    return np.tanh(s * 1.6)


def clap():
    d = 0.3; n = rng.standard_normal(int(d * SR)); s = bp(n, 900, 3200)
    e = np.zeros_like(s)
    for o in (0, .011, .023): e += env(d, .001, .015 if o < .02 else .14)[:len(e)] * (np.arange(len(e)) >= o * SR)
    return s * e * 1.4


def snare():
    d = 0.22; t = tt(d); s = bp(rng.standard_normal(len(t)), 1500, 8000) * np.exp(-t * 22) + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * .6
    return s


def hat(open_=False):
    d = .25 if open_ else .05; s = hp(rng.standard_normal(int(d * SR)), 7500) * env(d, .001, .09 if open_ else .018)
    return s * .7


def crash():
    d = 2.6; s = hp(rng.standard_normal(int(d * SR)), 4000) * env(d, .002, .9)
    return s * .8


def bass(m, d):
    f = mtof(m); s = saw(f, d) * .6 + np.sin(2 * np.pi * f * tt(d)) * .7
    return lp(s, 900) * env(d, .004, d * .9, .6, .03)


def stab(ms, d, cutoff=2600):
    s = sum(saw(mtof(m), d, dt) for m in ms for dt in (-.006, 0, .007)) / (len(ms) * 2.2)
    return lp(s, cutoff) * env(d, .006, .18, .25, .05)


def pad(ms, d, cutoff=1400):
    s = sum(saw(mtof(m), d, dt) for m in ms for dt in (-.004, .005)) / (len(ms) * 2)
    e = np.minimum(1, tt(d) / .6) * np.minimum(1, (d - tt(d)) / .4)
    return lp(s, cutoff) * e


def pluck(m, d=.18, kind='pluck'):
    f = mtof(m)
    if kind == 'square': s = sq(f, d, .3) * .5
    elif kind == 'bell': t = tt(d * 2); return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 6)) * np.exp(-t * 5) * .6
    else: s = saw(f, d) * .6 + sq(f * 2, d, .5) * .15
    return lp(s, 3500) * env(d, .002, .08, 0, .02)


def brass(m, d):
    f = mtof(m); s = (saw(f, d, -.004) + saw(f, d, .004) + .4 * saw(f / 2, d)) / 2.4
    t = tt(d); cut = 600 + 3200 * np.minimum(1, t / .12) * np.exp(-t * 1.2) + 500
    out = np.zeros_like(s)
    for k in range(0, len(s), 2048):  # time-varying cutoff, block-wise
        out[k:k + 2048] = lp(s[k:k + 2048 + 512], float(cut[k]))[:len(s[k:k + 2048])]
    return out * env(d, .03, d, .85, .12)


def bell(m, d=1.6):
    f = mtof(m); t = tt(d)
    return (np.sin(2 * np.pi * f * t) + .6 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 3) + .3 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 6)) * np.exp(-t * 2.2) * .5


def riser(d):
    t = tt(d); n = rng.standard_normal(len(t)); out = np.zeros_like(n); B = 2048
    for k in range(0, len(n), B):
        fc = 300 + 7000 * (k / len(n)) ** 2; out[k:k + B] = bp(n[k:k + B + 256], fc * .7, fc * 1.4)[:len(n[k:k + B])]
    return out * (t / d) ** 2 * .7


# ---------------- sfx ----------------
def beep(f, d):
    t = tt(d); s = np.sin(2 * np.pi * f * t) + .3 * np.sin(2 * np.pi * f * 2 * t)
    return s * env(d, .003, d, .9, .03) * .6


def horn(d=.7):
    t = tt(d); s = sum(saw(f, d) for f in (523.25, 659.25, 783.99)) / 3
    return lp(s, 3000) * env(d, .01, d, .9, .12) * .8


def click(strength, kind):
    # marble-like contact sounds
    if kind == 'racer':  # glassy clack
        d = .08; t = tt(d); f = rng.uniform(2600, 3600)
        s = (np.sin(2 * np.pi * f * t) + .6 * np.sin(2 * np.pi * f * 1.7 * t)) * np.exp(-t * 70) + hp(rng.standard_normal(len(t)), 3000) * np.exp(-t * 220) * .6
    elif kind in ('peg',):
        d = .18; t = tt(d); f = rng.uniform(1900, 2600)
        s = (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.4 * t)) * np.exp(-t * 28) * .8
    elif kind == 'bumper':
        d = .35; t = tt(d); f = 520 * (1 + 1.2 * (1 - np.exp(-t * 18)))
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) * .7 + np.sin(2 * np.pi * 1568 * t) * np.exp(-t * 14) * .4
    elif kind in ('wheel', 'spinner', 'stopper', 'gate', 'hammer', 'piston', 'hand'):
        d = .12; t = tt(d); s = bp(rng.standard_normal(len(t)), 500, 1800) * np.exp(-t * 45) * 1.2 + np.sin(2 * np.pi * 330 * t) * np.exp(-t * 40) * .5
    elif kind in ('glass_prop',):
        d = .5; t = tt(d); f = rng.uniform(2200, 3400)
        s = sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (6 + 4 * k)) for k in (1, 2.32, 4.1)) * .4
    elif kind in ('snow', 'tree'):
        d = .12; t = tt(d); s = lp(rng.standard_normal(len(t)), 900) * np.exp(-t * 35) * 1.3
    else:  # wooden/plastic knock
        d = .1; t = tt(d); f = rng.uniform(180, 320)
        s = np.sin(2 * np.pi * f * t) * np.exp(-t * 40) + bp(rng.standard_normal(len(t)), 300, 2200) * np.exp(-t * 70) * .5
    return s * strength


def cheer(d=4.0):
    t = tt(d); n = rng.standard_normal(len(t))
    s = bp(n, 400, 2600) * (0.6 + 0.4 * lp(rng.standard_normal(len(t)), 6) * 8).clip(0, 2)
    e = np.minimum(1, t / .25) * np.exp(-np.maximum(0, t - 1.2) / 1.6)
    # a few whistles / woos
    for k in range(6):
        st = rng.uniform(.1, 1.8); dd = rng.uniform(.3, .7); f0 = rng.uniform(700, 1100)
        i0 = int(st * SR); tw = tt(dd); f = f0 * (1 + .5 * np.sin(np.pi * tw / dd))
        w = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tw / dd) * .12
        s[i0:i0 + len(w)] += w[:len(s) - i0]
    return s * e * .55


def firework():
    d = 2.0; t = tt(d)
    thump = np.sin(2 * np.pi * (55 + 40 * np.exp(-t * 20)) * t) * np.exp(-t * 6) * .9
    boom = lp(rng.standard_normal(len(t)), 500) * np.exp(-t * 4) * .8
    crack = np.zeros(len(t))
    for _ in range(90):
        i = int(rng.uniform(.25, 1.7) * SR); L = 300
        crack[i:i + L] += hp(rng.standard_normal(L), 3000) * np.exp(-np.arange(L) / 60) * rng.uniform(.2, .6)
    return thump + boom + crack * .6


def pop():  # champagne pop
    d = .25; t = tt(d); s = np.sin(2 * np.pi * (900 * np.exp(-t * 18) + 200) * t) * np.exp(-t * 25) + bp(rng.standard_normal(len(t)), 600, 4000) * np.exp(-t * 40)
    return s * .9


def whoosh(d=.6):
    t = tt(d); n = rng.standard_normal(len(t)); out = np.zeros_like(n); B = 1024
    for k in range(0, len(n), B):
        fc = 400 + 2500 * math.sin(math.pi * k / len(n)); out[k:k + B] = bp(n[k:k + B + 256], fc * .6, fc * 1.6)[:len(n[k:k + B])]
    return out * np.sin(np.pi * t / d) * .6


def gong(d=3.0):
    t = tt(d); f = 110
    return sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (0.8 + k * .3)) * a for k, a in ((1, 1), (2.01, .6), (2.76, .5), (4.2, .3), (5.4, .2))) * .35


def splash():
    d = .5; t = tt(d); return lp(rng.standard_normal(len(t)), 2500) * np.exp(-t * 9) * .7


def outsound():  # elimination: descending "wah"
    d = .6; t = tt(d); f = 600 * np.exp(-t * 2.2)
    return lp(saw(1, d) * 0 + np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)), 1500) * env(d, .01, .5, .3, .1) * .35


# ---------------- music ----------------
def chord_notes(root, semi, q):
    r = root + semi; return [r, r + (3 if q == 'm' else 4), r + 7]


def music(cfg, mix):
    dur = cfg['duration']; bpm = cfg.get('bpm', 128); beat = 60 / bpm; bar = beat * 4
    root = cfg.get('root', 57); prog = cfg.get('prog', [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']])
    go = cfg['go']; win = cfg['win']; lead = cfg.get('lead', 'pluck')
    K, C, S, HC, HO = kick(), clap(), snare(), hat(), hat(True)
    g = cfg.get('musicGain', 1.0)
    # intro: tension pad + riser + clock ticks
    i_ch = chord_notes(root, 0, 'm')
    mix.add(0, pad([n - 12 for n in i_ch] + [i_ch[0]], go + .3, 900), .32 * g)
    mix.add(0, riser(go), .45 * g)
    for k in range(int(go / (beat / 2))): mix.add(k * beat / 2, hat(), .25 * g, .3)
    # main groove from go to win
    nb = int((win - go) / beat) + 1
    arp_pat = [0, 1, 2, 1, 0, 2, 1, 2, 0, 1, 2, 3, 2, 1, 0, 1]
    for b in range(nb):
        t0 = go + b * beat
        if t0 >= win - .02: break
        bar_i = b // 4; semi, q = prog[bar_i % len(prog)]; ch = chord_notes(root, semi, q)
        late = (win - t0) < 2.2  # build-up before finish
        mix.add(t0, K, .9 * g)
        if b % 2 == 1: mix.add(t0, C, .45 * g)
        mix.add(t0 + beat / 2, HO, .28 * g, -.2)
        for s16 in range(4): mix.add(t0 + s16 * beat / 4, HC, (.2 if s16 % 2 else .13) * g, .25)
        mix.add(t0 + beat / 2, bass(ch[0] - 24, beat / 2 * .9), .55 * g)
        if b % 4 in (0, 2): mix.add(t0 + beat * .75, stab([n + 12 for n in ch], beat * .5), .22 * g, -.3)
        if b % 4 == 0: mix.add(t0, pad([n for n in ch], bar, 1800), .12 * g)
        for s16 in range(4):
            idx = arp_pat[(b * 4 + s16) % 16]; notes = ch + [ch[0] + 12]
            mix.add(t0 + s16 * beat / 4, pluck(notes[idx] + 12, beat / 4 * .95, lead), .13 * g, .35 * math.sin(b + s16))
        if late:
            for s16 in range(4): mix.add(t0 + s16 * beat / 4, S, .25 * g * (1 - (win - t0) / 2.4), 0)
    mix.add(max(0, win - 2.2), riser(2.2), .5 * g)
    # victory: crash + fanfare in relative major
    mix.add(win, crash(), .32 * g); mix.add(win, K, 1.0 * g)
    M = root + 3  # relative major
    fan = [(0, [M, M + 4, M + 7], .3), (.3, [M + 4, M + 7, M + 12], .3), (.6, [M + 7, M + 12, M + 16], .9),
           (1.6, [M + 5, M + 9, M + 12], .5), (2.1, [M + 7, M + 11, M + 14], .5), (2.6, [M + 12, M + 16, M + 19], 1.4)]
    for dt, ns, d in fan:
        if win + dt >= dur: break
        for n in ns: mix.add(win + dt, brass(n, d), .16 * g)
        mix.add(win + dt, bass(ns[0] - 24, d), .45 * g)
        mix.add(win + dt, bell(ns[-1] + 12, 1.2), .12 * g, .4)
    vb = beat * 2
    for k in range(int((dur - win) / vb) + 1):
        t0 = win + k * vb
        if t0 > dur - .1: break
        mix.add(t0, K, .7 * g); mix.add(t0 + vb / 2, C, .35 * g)
        for s in range(4): mix.add(t0 + s * vb / 4, HC, .15 * g, .2)


def sfx(cfg, race, mix):
    g = cfg.get('sfxGain', 1.0)
    t0, dt = cfg.get('countdown', [0, .55])
    for k in range(3): mix.add(t0 + k * dt, beep(880, .16), .5 * g)
    gs = cfg.get('goSound', 'horn')
    if gs == 'horn': mix.add(t0 + 3 * dt, horn(), .55 * g); mix.add(t0 + 3 * dt, beep(1760, .4), .3 * g)
    elif gs == 'pop':
        for k in range(4): mix.add(t0 + 3 * dt + k * .025, pop(), .55 * g, -.6 + k * .4)
    xs = [e['x'] for e in race.get('events', [])]
    xmin, xmax = (min(xs), max(xs)) if xs else (0, 1)
    gain_map = cfg.get('impactGain', {})
    for e in race.get('events', []):
        st = max(0.08, min(1.0, (e['f'] - .8) / 6))
        kind = e['b']
        pan = cfg.get('panSign', 1) * ((e.get('z', 0) / 3.0) if cfg.get('panBy', 'z') == 'z' else ((e['x'] - (xmin + xmax) / 2) / max(1, (xmax - xmin) / 2)))
        pan = max(-.8, min(.8, pan))
        mix.add(e['t'], click(st, kind), .5 * g * gain_map.get(kind, 1.0), pan)
    # rolling rumble from racer speed
    if cfg.get('roll', True) and race.get('frames'):
        F = np.array(race['frames']); fps = race.get('fps', 30); n4 = F.shape[1] // 7
        P = F.reshape(len(F), n4, 7)[:, :, :3]; v = np.linalg.norm(np.diff(P, axis=0), axis=2) * fps
        sp = np.clip(v.mean(axis=1) / cfg.get('rollNorm', 8), 0, 1)
        envr = np.interp(np.arange(mix.n) / SR, np.arange(len(sp)) / fps, sp)
        rum = lp(rng.standard_normal(mix.n), 380) * 3 + bp(rng.standard_normal(mix.n), 900, 2500) * .25
        mix.L += rum * envr * .12 * g * cfg.get('rollGain', 1); mix.R += rum * envr * .12 * g * cfg.get('rollGain', 1)
    # prop impacts (glasses, bottles...) from recorded prop motion
    if race.get('propFrames') and race.get('propRoles'):
        PFa = np.array(race['propFrames']); fps = race.get('fps', 30); n = len(race['propRoles'])
        if PFa.size:
            PP = PFa.reshape(len(PFa), n, 7)[:, :, :3]; V = np.diff(PP, axis=0) * fps
            dV = np.linalg.norm(np.diff(V, axis=0), axis=2)
            last = {}
            for f, k in zip(*np.nonzero(dV > cfg.get('propDv', 2.5))):
                tt_ = (f + 1) / fps
                if tt_ - last.get(k, -1) < .15: continue
                last[k] = tt_
                st = float(min(1, dV[f, k] / 12)); kind = race['propRoles'][k]
                mix.add(tt_, click(max(.15, st), 'glass_prop' if 'glass' in kind else 'bottle'), .35 * g, float(np.clip(PP[f, k, 2] / 4, -.8, .8)))
    for ft in cfg.get('fireworks', []): mix.add(ft, firework(), .55 * g, float(rng.uniform(-.6, .6)))
    if 'cheer' in cfg: mix.add(cfg['cheer'], cheer(min(4.5, cfg['duration'] - cfg['cheer'] + .5)), .6 * g)
    fx = {'pop': pop, 'whoosh': whoosh, 'gong': gong, 'splash': splash, 'out': outsound, 'bell': lambda: bell(84, 1.5), 'horn': horn, 'crash': crash}
    for x in cfg.get('extra', []): mix.add(x['t'], fx[x['type']](), x.get('gain', .6) * g, x.get('pan', 0))


def main(d):
    cfg = json.load(open(os.path.join(d, 'audio.json')))
    race = json.load(open(os.path.join(d, 'race.json')))
    mix = Mix(cfg['duration'])
    music(cfg, mix); sfx(cfg, race, mix)
    out = np.stack([mix.L, mix.R], 1)
    out = np.tanh(out * 1.1) / np.tanh(1.1)
    fade = int(.6 * SR); out[-fade:] *= np.linspace(1, 0, fade)[:, None]
    out /= max(1e-6, np.abs(out).max()) / 0.89
    pcm = (out * 32767).astype('<i2')
    import wave
    with wave.open(os.path.join(d, 'audio.wav'), 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    print('wrote', os.path.join(d, 'audio.wav'), out.shape[0] / SR, 's')


if __name__ == '__main__':
    main(sys.argv[1])
