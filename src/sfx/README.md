# Sound effects

Audio files for the sound cues in `src/config/sounds.ts`. Name a file after its cue and it plays:

- `phone.message.ogg` is the sound of the cue `phone.message`.
- `phone.message-2.ogg`, `phone.message-3.ogg`… are variations (one is picked at random each time).
- Any of `.ogg`, `.mp3`, `.wav`, `.m4a`, `.webm`.

Each cue in `config/sounds.ts` has a `brief` saying what it should sound like, and its loudness is
set there (`vol`), not in the file. Trim one-shots tight at the start; loops must loop seamlessly.
A file whose name matches no cue is ignored, with a warning in the browser console.

What's still missing, with the full specs and priorities: [docs/ASSETS_TODO.md](../../docs/ASSETS_TODO.md).
