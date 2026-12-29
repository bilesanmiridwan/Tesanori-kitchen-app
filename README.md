# TESANORI Kitchen

Scan or measure a kitchen, design a new one, and ask TESANORI Studios for a quote. Expo app for iPhone and iPad, with a web version that does everything except scanning.

## Run it

    npm ci
    npm run web

## Check it

    npm test
    npm run typecheck
    npx @expo/agent-cli lint
    npm run build:web

## How it is put together

- `src/core`: rooms, scan conversion, cabinets, fit checks, layout suggestions, drawings and the quote text. Plain TypeScript in millimetres, no React. Tests are in `core.test.ts`.
- `src/app`: the screens (Expo Router). Home, New kitchen, Measure, Room, Design, Materials board, Quote, and Open for shared links.
- `src/core/room.ts`, `layout.ts`: the one saved model of the room and cabinets, in millimetres. `view.ts` maps the plan, the 3D picture and a wall drawing to it, and `edit.ts` has every move, preview, distance and drawn wall, so all views edit the same thing. `align.ts` says what a thing lines up with while it moves.
- `src/ui/Viewport.tsx`: the drawing people work on. Drag, arrow keys (Shift for bigger steps), typed distances, placement previews, wheel and pinch zoom, middle-drag to turn. `src/state/editor.ts` holds the selection, preview, saving and undo.
- `src/ui`: the TESANORI look and the app frame. `kit.tsx` has the colours, type and controls, `Brand.tsx` the seal and title, `Icon.tsx` the icons, and `Screen.tsx` the frames: main tabs, drawing with a draggable sheet, forms and pop-ups.
- `src/core/materials.ts`: the Egger finishes and Blum fittings customers can choose, the palettes, and the materials estimate. `SHORT_LIST` holds the boards the supplier showed on its website on 27 December 2026; every other option comes from `src/core/egger.ts`. Nothing here says what is in stock.
- `src/core/egger.ts`: Egger's 26+ collection as facts, generated from the TESANORI Kitchen catalogue pack. Swatches are average colours: the brochure pictures are for internal use and must not be added to this public repository.
- `modules/room-scan`: the iPhone scanner (Apple RoomPlan) and the full-size camera view (ARKit and RealityKit). Their data shapes are `RawScan` in `src/core/scan.ts` and `TapeOut` in `src/core/layout.ts`; keep both sides in step.
- `src/send.ts`: sends the request by email (with a PDF on iPhone) or WhatsApp.
- `src/spec.ts`: saves the plan, 3D picture, wall drawings and materials as a PDF.
- `src/core/progress.ts`: the steps from room to quote, and which materials the customer has confirmed.

Designs are saved on the device only. There are no prices in the app: requests go to the studio to price.

## iPhone build

**The Swift scanner and camera view have not been compiled or run yet.** It was written on Windows, which cannot build iPhone code. It needs an Apple Developer account, an Expo account and an iPhone Pro (12 Pro or later) with LiDAR. The camera view should work on iPhones without LiDAR too.

Build profiles are in `eas.json`:

- `preview`: an app you install straight onto registered iPhones, for testing.
- `production`: for TestFlight and the App Store.

First time, from this folder:

    npx eas-cli@latest login
    npx eas-cli@latest init
    npx eas-cli@latest device:create
    npx eas-cli@latest build --platform ios --profile preview

`device:create` gives a link to open on the iPhone, which registers it. The first build asks for your Apple sign-in to make the certificates. Turn on Developer Mode on the iPhone (Settings, Privacy & Security) before opening the app. Expo Go cannot scan: it does not contain our module.

Test on the phone first: cancel a scan, finish a scan, refuse camera access, scan an L-shaped room, and compare the wall lengths with a tape measure. Then open See it in my room, mark both ends of the wall it names, and check that the boxes stand against the right walls.
