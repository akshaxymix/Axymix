import { Audio } from 'expo-av';
import { Vibration } from 'react-native';

let ringbackSound: Audio.Sound | null = null;
let ringtoneSound: Audio.Sound | null = null;
let connectedSound: Audio.Sound | null = null;
let endedSound: Audio.Sound | null = null;

async function loadSounds() {
  if (ringbackSound) return;
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: true,  // must stay true so LiveKit can use mic after sounds stop
    playsInSilentModeIOS: true,
    staysActiveInBackground: false,
  });
  const [rb, rt, co, en] = await Promise.all([
    Audio.Sound.createAsync(require('../assets/sounds/ringback.wav')),
    Audio.Sound.createAsync(require('../assets/sounds/ringtone.wav')),
    Audio.Sound.createAsync(require('../assets/sounds/connected.wav')),
    Audio.Sound.createAsync(require('../assets/sounds/ended.wav')),
  ]);
  ringbackSound = rb.sound;
  ringtoneSound = rt.sound;
  connectedSound = co.sound;
  endedSound = en.sound;
}

export async function stopAll() {
  Vibration.cancel();
  await Promise.allSettled([
    ringbackSound?.stopAsync(),
    ringtoneSound?.stopAsync(),
    connectedSound?.stopAsync(),
    endedSound?.stopAsync(),
  ]);
  // Reset audio mode so LiveKit can configure it for PlayAndRecord
  try {
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
    });
  } catch {}
}

export async function playRingback() {
  await stopAll();
  await loadSounds();
  await ringbackSound?.setIsLoopingAsync(true);
  await ringbackSound?.replayAsync();
}

export async function playRingtone() {
  await stopAll();
  await loadSounds();
  // Vibrate in a ringing pattern (on 1s, off 0.5s, repeat)
  Vibration.vibrate([0, 1000, 500, 1000, 500], true);
  await ringtoneSound?.setIsLoopingAsync(true);
  await ringtoneSound?.replayAsync();
}

export async function playConnected() {
  await stopAll();
  await loadSounds();
  await connectedSound?.replayAsync();
}

export async function playEnded() {
  await stopAll();
  await loadSounds();
  await endedSound?.replayAsync();
}
