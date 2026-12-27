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
- `modules/room-scan`: the iPhone scanner, built on Apple RoomPlan. It returns the shape described in `src/core/scan.ts`; keep the two in step.
- `src/send.ts`: sends the request by email (with a PDF on iPhone) or WhatsApp.

Designs are saved on the device only. There are no prices in the app: requests go to the studio to price.

## iPhone build

**The Swift scanner has not been compiled or run yet.** It was written on Windows, which cannot build iPhone code. It needs an Apple Developer account, an Expo account and an iPhone Pro (12 Pro or later) with LiDAR.

    npx eas-cli@latest build --platform ios --profile development

EAS asks to create its config the first time. Expo Go cannot scan: it does not contain our module.

Test on the phone first: cancel a scan, finish a scan, refuse camera access, scan an L-shaped room, and compare the wall lengths with a tape measure.
