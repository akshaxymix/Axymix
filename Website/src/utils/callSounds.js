let audioCtx = null;
const activeNodes = new Set();
const activeIntervals = new Set();

function getCtx() {
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

export function stopAll() {
  activeNodes.forEach(n => { try { n.stop(0); } catch {} });
  activeNodes.clear();
  activeIntervals.forEach(id => clearInterval(id));
  activeIntervals.clear();
}

function playTone(freq1, freq2, duration, gain = 0.15) {
  const c = getCtx();
  const gainNode = c.createGain();
  gainNode.gain.value = gain;
  gainNode.connect(c.destination);
  [freq1, freq2].filter(Boolean).forEach(freq => {
    const osc = c.createOscillator();
    osc.frequency.value = freq;
    osc.connect(gainNode);
    osc.start();
    osc.stop(c.currentTime + duration);
    activeNodes.add(osc);
    osc.onended = () => activeNodes.delete(osc);
  });
}

// US ringback: 440+480 Hz, 2 s on / 4 s off
export function playRingback() {
  stopAll();
  playTone(440, 480, 2);
  const id = setInterval(() => playTone(440, 480, 2), 6000);
  activeIntervals.add(id);
}

// Incoming double-ring pattern: 480+440 Hz
export function playRingtone() {
  stopAll();
  function ring() {
    playTone(480, 440, 0.9, 0.2);
    setTimeout(() => playTone(480, 440, 0.9, 0.2), 1100);
  }
  ring();
  const id = setInterval(ring, 4000);
  activeIntervals.add(id);
}

// Short ascending beep — connected
export function playConnected() {
  stopAll();
  const c = getCtx();
  const gainNode = c.createGain();
  gainNode.gain.value = 0.2;
  gainNode.connect(c.destination);
  const osc = c.createOscillator();
  osc.frequency.value = 660;
  osc.frequency.linearRampToValueAtTime(880, c.currentTime + 0.15);
  osc.connect(gainNode);
  osc.start();
  osc.stop(c.currentTime + 0.15);
  activeNodes.add(osc);
  osc.onended = () => activeNodes.delete(osc);
}

// Descending tone — call ended / rejected
export function playEnded() {
  stopAll();
  const c = getCtx();
  const gainNode = c.createGain();
  gainNode.gain.value = 0.2;
  gainNode.connect(c.destination);
  const osc = c.createOscillator();
  osc.frequency.value = 480;
  osc.frequency.linearRampToValueAtTime(200, c.currentTime + 0.4);
  osc.connect(gainNode);
  osc.start();
  osc.stop(c.currentTime + 0.4);
  activeNodes.add(osc);
  osc.onended = () => activeNodes.delete(osc);
}
