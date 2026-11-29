// A spoken question for the tutor (docs/tutor.md): the learner holds nothing
// open; a tap starts one recording, a second tap stops it, and the API
// writes it out (POST /api/v1/tutor/transcribe), the words then put into the
// box for the learner to read, change and send. Not a voice mode: nothing
// listens between recordings, as on the website (web/src/tutor/record.ts).
// The phone's microphone is asked for the first time it is used; a refusal
// is said plainly, and typing still works.
import { useCallback, useRef, useState } from "react";
import { Platform } from "react-native";
import { Asset } from "expo-asset";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";

import { api } from "@/api/client";
import { fileForm } from "@/lib/uploadFile";

export type VoiceState = "idle" | "recording" | "writing";

// Test builds only (EXPO_PUBLIC_E2E=1, the EAS walkthroughs): the iPhone
// simulator on Expo's machines has no microphone, so its recorder will not
// start. There a two-second clip stands in for the recording, and the rest
// is the real path: the stop tap, the upload (lib/uploadFile.ts) and the
// API's transcription. Store builds never take this branch; the variable
// is fixed when the bundle is built (read where it is used, which is where
// the build writes it in).

/** The stand-in recording's address on the phone (test builds only). */
async function sampleRecording(): Promise<string | null> {
  const a = await Asset.fromModule(require("../../../assets/e2e/voice-sample.m4a")).downloadAsync();
  return a.localUri;
}

export function useVoice(onText: (text: string) => void, onError: (message: string) => void) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [state, setState] = useState<VoiceState>("idle");
  // The web build has no recorder of the phone's; the button is not shown.
  const available = Platform.OS !== "web";
  // Set when a test build stands the sample clip in for the recorder.
  const sample = useRef<string | null>(null);

  const start = useCallback(async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) { onError("The microphone is off for danitex. Turn it on in Settings to ask out loud, or type your question."); return; }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setState("recording");
    } catch (e) {
      // A recorder that will not start (the microphone held by a call,
      // no input at all) was a silent tap before: say it, and log the
      // phone's own words for us.
      console.error("danitex: recording did not start", e);
      if (process.env.EXPO_PUBLIC_E2E === "1") {
        sample.current = await sampleRecording().catch(() => null);
        if (sample.current) { setState("recording"); return; }
      }
      onError("The microphone could not start. Try again, or type your question.");
    }
  }, [recorder, onError]);

  const stop = useCallback(async () => {
    const stoodIn = sample.current;
    sample.current = null;
    if (!stoodIn) await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false });
    const uri = stoodIn ?? recorder.uri;
    if (!uri) { setState("idle"); return; }
    setState("writing");
    try {
      // The recorder's HIGH_QUALITY preset writes AAC in an MPEG-4 file; the
      // name's .m4a is what the speech model reads the format from.
      const form = await fileForm({ uri, name: "question.m4a", type: "audio/mp4" });
      const r = await api.upload("/api/v1/tutor/transcribe", form);
      if (r?.text?.trim()) onText(r.text.trim());
      else onError("Nothing could be heard. Try again closer to the phone.");
    } catch (e) {
      onError((e as Error).message);
    }
    setState("idle");
  }, [recorder, onText, onError]);

  return { available, state, toggle: state === "recording" ? stop : start };
}
