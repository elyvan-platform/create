---
name: expo-app
description: "Use when building or reviewing the Expo (React Native) app: screens and navigation with Expo Router, styling, public environment variables, platform differences between iOS and Android, or exporting bundles."
---

# Expo App

Execution guide for the Expo app. `AGENTS.md` keeps precedence.

## Structure

- Expo Router: every file in `src/app/` is a route. `_layout.tsx` wraps its folder (the root one
  renders a `Stack` and validates the environment); `index.tsx` is the home screen.
- `src/providers.tsx` wraps the app in the providers blocks add to `src/providers/`; elyvan
  rewrites it, so add your own providers in the root layout.
- Screens export a default component (Expo Router requirement); everything else uses named
  exports.
- The app targets iOS and Android (`platforms` in `app.json`). Keep code platform-neutral; use
  `Platform.select` or `.ios.tsx` / `.android.tsx` files only for real differences.

## UI

- Use React Native primitives (`View`, `Text`, `Pressable`) and `StyleSheet.create`; no DOM
  elements or CSS files.
- Respect safe areas (`react-native-safe-area-context`) on screens that reach the edges.

## Environment

- Only `EXPO_PUBLIC_*` variables reach the app, and Expo inlines them only where they are read
  literally. Variables of elyvan's blocks are listed in `src/env/public.ts`, which `elyvan add`
  and `elyvan sync` regenerate. For a variable of your own, declare it in `src/env/` (see
  `project-conventions`) **and** read it in your code as `process.env.NAME` literally, passing it
  to `loadEnv`; otherwise it is always unset.
- Never put secrets in the app: everything in the bundle is readable by users.

## Dependencies

Expo packages must match the Expo SDK. Check compatible versions with
`pnpm exec expo install --check` before changing the catalog.

## Validation

- `pnpm build` runs `expo export` for iOS and Android: it proves the bundles compile, not that
  the app runs. Runtime on a device or simulator (`pnpm dev`) is a separate, manual check; say
  so when reporting.
