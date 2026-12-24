---
title: Second Voice
summary: A typing-first speech app that talks in your own cloned voice, for people who have lost theirs.
date: 2026-10-09
status: building
stack: [Expo, React Native, expo-sqlite, Zustand, Cartesia, ElevenLabs]
thumbnail:
  src: /cooking/second-voice/thumb.webp
  alt: "Four voices tried in order: the cache and Cartesia stay silent, ElevenLabs speaks in red, and the phone's built-in voice waits as backup. Illustration of the fallback, not a screenshot."
  width: 1600
  height: 900
---

Built for people who have lost or are losing their voice (laryngectomy, ALS, voice box damage).
You type or tap, and the phone speaks in your own cloned voice. A quick bar holds your most-used
phrases, suggestions complete from your own history, and any utterance can go out as a WhatsApp
voice note.

The one thing it can't do is go quiet mid-conversation. So every request walks a fallback chain:
a local cache answers in under 300ms, then Cartesia, then ElevenLabs, then the phone's built-in
voice. The switch happens silently, with no error dialogs in your face.
