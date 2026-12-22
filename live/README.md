# Live activities

Activities for a room full of phones and a projector. Each one also works alone in a browser, with no account, no room and no server.

## Run it on one computer

```bash
npm install
```

```bash
npm run class
```

The host page opens by itself, at `localhost:3000/host`. Phones on the same Wi-Fi join by scanning the code on the projector page. Everything runs on that computer: `npm run class` starts a local Convex backend and never touches a cloud project.

Use the host page at `localhost`, not at the Wi-Fi address. Some browser features only work there. A room can only be opened with the teacher passcode, which `npm run class` makes and hands to your browser.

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

Swap in `check.ts` or `train-the-network.ts` to rehearse the others, and `solo-model.ts`, `solo-check.ts` or `solo-train-the-network.ts` for the solo pages.

## Sorting answers in Check

Check works without any AI service: the teacher sees every answer in a list. To have answers sorted into groups, point the backend at any service with an OpenAI-style address:

```bash
npm run convex -- env set GROUPING_BASE_URL https://example.com/v1
```

```bash
npm run convex -- env set GROUPING_MODEL model-name
```

If the service needs a key, set `GROUPING_API_KEY` by running the command below and typing the key when asked. Don't put it on the command line or in a file here.

```bash
npm run convex -- env set GROUPING_API_KEY
```

The question, the teacher's note and the text of the answers go to that service. Nicknames don't. To see how well a model sorts, set the same three names in your shell and run `node scripts/simulate/sorting.ts`. It uses 31 made-up answers and lists the ones that landed in the wrong group.

## Train the Network

The network, the scoring and the machine's training are in `shared/network.ts`, and the emails are in `content/emails.ts`. After changing an email, run `node scripts/simulate/network-tuning.ts`. It shows how well the machine does and plays a few thousand pretend teams.

## The language model

Be the Model compares the class with a real model, Qwen2.5 0.5B (Apache 2.0). It runs inside the browser, so there is no key and no cost. The opening sentences have saved results from the same model. Any other sentence needs the live model, a 480 MB download the first time. After changing an opening sentence, run `npm run precompute`.

## Before putting it on the internet

Set `TEACHER_PASSCODE` on the Convex deployment, 16 characters or more. Without it, nobody can open a room there.
