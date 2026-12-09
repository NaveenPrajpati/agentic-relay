/**
 * Listening to lessons instead of reading them.
 *
 * One player for the whole app, because there is one voice: starting a second
 * lesson stops the first rather than talking over it. Kept out of the learning
 * store — it is playback state, it changes several times a lesson, and nothing
 * there needs to know about it.
 *
 * A lesson is a list of utterances spoken in turn (see `digestUtterances`).
 * Speaking them one at a time rather than as one string is what keeps a long
 * lesson under the engine's input limit on Android, and what lets "Stop" land
 * between two points instead of after the last.
 */
import * as Speech from 'expo-speech';
import { create } from 'zustand';

type Player = {
  /** What is playing — a digest id, or a queue id like `today` — or null. */
  playing: string | null;
  /** Which utterance of it, for anything that wants to show progress. */
  index: number;
  total: number;
  play: (id: string, utterances: string[]) => void;
  stop: () => void;
};

/** Bumped on every play and stop, so a callback from an utterance that was
 *  interrupted can tell it belongs to a session that is over. Without it, the
 *  `onStopped` of the lesson being replaced would arrive after the new one had
 *  started and clear it. */
let session = 0;

export const useLessonAudio = create<Player>((set, get) => ({
  playing: null,
  index: 0,
  total: 0,

  play: (id, utterances) => {
    const parts = utterances.map((u) => u.trim()).filter(Boolean);
    Speech.stop();
    const mine = (session += 1);
    if (parts.length === 0) {
      set({ playing: null, index: 0, total: 0 });
      return;
    }
    set({ playing: id, index: 0, total: parts.length });

    const finish = () => {
      if (mine === session) set({ playing: null, index: 0, total: 0 });
    };
    const say = (i: number) => {
      if (mine !== session) return;
      if (i >= parts.length) return finish();
      set({ index: i });
      Speech.speak(parts[i].slice(0, Speech.maxSpeechInputLength || 4000), {
        onDone: () => say(i + 1),
        onStopped: finish,
        onError: finish,
      });
    };
    say(0);
  },

  stop: () => {
    session += 1;
    Speech.stop();
    set({ playing: null, index: 0, total: 0 });
  },
}));

/** Toggle: start `id` if something else (or nothing) is playing, stop it if it
 *  is the one playing. What every Listen button does. */
export function toggleLesson(id: string, utterances: () => string[]) {
  const player = useLessonAudio.getState();
  if (player.playing === id) player.stop();
  else player.play(id, utterances());
}
