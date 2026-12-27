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
- `src/app`: the screens (Expo Router). Home, Measure, Room, Design, Quote.
- `src/ui`: the TESANORI look. `kit.tsx` has the colours, type and controls; `Brand.tsx` has the seal, ornament, corner marks and the drawing-to-render picture. They follow tesanori.com and its Figma file: white-line drawings on deep green, mist and paper fields, hairlines instead of boxes, terracotta for the main action.
- `src/core/materials.ts`: the Egger boards and Blum fittings customers can choose, the palettes, and the materials estimate. The range was read from the supplier's website on 27 December 2026; update `DECORS`, `DRAWERS`, `HINGES` and `LIFTS` when it changes. Swatches are average colours, not pictures.
- `modules/room-scan`: the iPhone scanner (Apple RoomPlan) and the full-size camera view (ARKit and RealityKit). Their data shapes are `RawScan` in `src/core/scan.ts` and `TapeOut` in `src/core/layout.ts`; keep both sides in step.
- `src/send.ts`: sends the request by email (with a PDF on iPhone) or WhatsApp.

Designs are saved on the device only. There are no prices in the app: requests go to the studio to price.

## iPhone build

**The Swift scanner and camera view have not been compiled or run yet.** It was written on Windows, which cannot build iPhone code. It needs an Apple Developer account, an Expo account and an iPhone Pro (12 Pro or later) with LiDAR. The camera view should work on iPhones without LiDAR too.

    npx eas-cli@latest build --platform ios --profile development

EAS asks to create its config the first time. Expo Go cannot scan: it does not contain our module.

Test on the phone first: cancel a scan, finish a scan, refuse camera access, scan an L-shaped room, and compare the wall lengths with a tape measure. Then open See it in my room, mark both ends of the wall it names, and check that the boxes stand against the right walls.
