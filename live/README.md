# Live activities

Activities for a room full of phones and a projector. Each one also works alone in a browser, with no account, no room and no server.

## Run it on one computer

```bash
npm install
```

```bash
npm run class
```

Then open <http://localhost:3000/host> on that computer. Phones on the same Wi-Fi join by scanning the code on the projector page. Everything runs on that computer: `npm run class` starts a local Convex backend and never touches a cloud project.

Open the host page at `localhost`, not at the Wi-Fi address. Some browser features only work there.

For someone working alone: <http://localhost:3000/learn>.

## Where things are

| What | Where |
| --- | --- |
| Everything learners read as course content (placeholder text) | `content/public.ts` |
| Notes only the teacher sees | `content/host-notes.ts` |
| Rooms, joining, presence, host controls | `convex/rooms.ts`, `convex/lib/`, `components/engine/` |
| Activities | `convex/activities/`, `components/activities/` |
| Rehearsals with 35 simulated students | `scripts/simulate/` |

To add an activity, write its server half in `convex/activities/`, its views in `components/activities/`, and list it in the two `registry` files.

## Check your changes

```bash
npm test && npm run typecheck && npm run lint
```

With `npm run class` running in another window:

```bash
node scripts/simulate/be-the-model.ts
```

## The language model

Be the Model compares the class with a real model, Qwen2.5 0.5B (Apache 2.0). It runs inside the browser, so there is no key and no cost. The opening sentences have saved results from the same model. Any other sentence needs the live model, a 480 MB download the first time. After changing an opening sentence, run `npm run precompute`.

## Before putting it on the internet

Set `TEACHER_PASSCODE` on the Convex deployment. Without it, nobody can open a room there.
