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

- `src/core`: rooms, scan conversion, cabinets, fit checks, layout suggestions, drawings and the quote text. Plain TypeScript in millimetres, no React. Tests are in the `*.test.ts` files.
- `src/app`: the screens (Expo Router). Tabs for Kitchens, Inspiration, Create, Materials and Studio, then Look, Layout, Measure, Room, Design, Materials board, Quote, and Open for shared links.
- `src/core/room.ts`, `layout.ts`: the one saved model of the room and cabinets, in millimetres. `view.ts` maps the plan, the 3D picture and a wall drawing to it, and `edit.ts` has every move, preview, distance and drawn wall, so all views edit the same thing. `align.ts` says what a thing lines up with while it moves.
- `src/ui/Viewport.tsx`: the drawing people work on. Drag, arrow keys (Shift for bigger steps), typed distances, placement previews, wheel and pinch zoom, middle-drag to turn. `src/state/editor.ts` holds the selection, preview, saving and undo.
- `src/ui`: the TESANORI look and the app frame. `kit.tsx` has the colours, type and controls, `Brand.tsx` the seal and title, `Icon.tsx` the icons, and `Screen.tsx` the frames: main tabs, drawing with a draggable sheet, forms and pop-ups.
- `src/core/materials.ts`: the Egger finishes and Blum fittings customers can choose, the palettes, and the materials estimate. `SHORT_LIST` holds the boards the supplier showed on its website on 27 December 2026; every other option comes from `src/core/egger.ts`. Nothing here says what is in stock.
- `src/core/egger.ts`: Egger's 26+ collection as facts, generated from the TESANORI Kitchen catalogue pack. Swatches are average colours: the brochure pictures are for internal use and must not be added to this public repository.
- `src/core/looks.ts`, `layouts.ts`: the studio's kitchen looks (finishes only) and layout templates (a room with real cabinets). Any look goes on any layout. Previews are drawn from the same cabinets a new project starts with.
- `src/core/assign.ts`: which surfaces a change reaches (one cabinet, a run or a zone). `own` on a cabinet overrides the zone's finish. A surface's value is a decor code and its product family, such as `H1318:ST10 K`, so the same decor in two thicknesses is never mixed up.
- `src/core/hardware.ts`, `blum.ts`: Blum applications and part numbers with their catalogue pages, and the measurements needed before a fitting can be called a fit. `stone.ts` holds design references that still need a supplier.
- `src/core/schedule.ts`, `mood.ts`, `pack.ts`: the finish schedule (confirmed choices only), the moodboard with saved alternatives, and the client PDF.
- `src/ui/Picker.tsx`: the one material picker, used in the editor, the look page and the materials board.
- `modules/room-scan`: the iPhone scanner (Apple RoomPlan) and the full-size camera view (ARKit and RealityKit). Their data shapes are `RawScan` in `src/core/scan.ts` and `TapeOut` in `src/core/layout.ts`; keep both sides in step.
- `src/send.ts`: sends the request by email (with a PDF on iPhone) or WhatsApp.
- `src/spec.ts`: saves or prints the client PDF: project view, drawings, moodboard, finish schedule and notes.
- `src/core/progress.ts`: the steps from room to quote, and which materials the customer has confirmed.

Designs and any pictures added to them are saved on the device only. Pictures are left out of shared links. There are no prices in the app: requests go to the studio to price.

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
