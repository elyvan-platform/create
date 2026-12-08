---
name: client-data
description: "Use when loading or changing API data in the Next.js or Expo app with TanStack Query, or building a form validated with the domain package's Zod schemas."
---

# Client Data

Execution guide for server state and forms in the client apps. `AGENTS.md` keeps precedence.

## Server state (`query` block)

- `src/providers/query.tsx` provides the client; `src/query/client.ts` creates it.
- Create the app's API client once with `createApiClient({ baseUrl })` from the `api-client`
  package.
- In `queryFn`, pass the `signal` to the request and parse the response with a schema from the
  `domain` package.
- Use stable array query keys, and invalidate them after a mutation.
- Render the error state explicitly; send `ApiError.isAuthError` to sign-in. Never show a failed
  query as an empty list.
- Queries retry only network and 5xx errors (`src/query/retry.ts`). Mutations are not retried.

## API URL

- Expo: use `EXPO_PUBLIC_API_URL` when the `mobile-auth` block declares it; otherwise declare it in
  `src/env/` (see `expo-app`).
- Next.js: read data on the server where possible. Browser code can call the API only if it is on
  the same origin or allows the origin (CORS), and neither is generated.

## Forms (`forms` block)

- `useZodForm(schema)` in `src/forms/use-zod-form.ts` validates with a schema from the `domain`
  package. Do not redeclare the payload or its rules in the app.
- The API validates the request with the same schema (`schema.parse(request.body)`); add
  `"<scope>/domain": "workspace:*"` to the API app by hand.
- Show each field's error from `formState.errors`, and show a failed submission: server errors are
  not mapped to fields for you.
- Expo: wrap the submission, `onPress={() => submit()}` with `const submit = form.handleSubmit(...)`;
  passing `handleSubmit(...)` directly to `onPress` does not typecheck. Bind inputs with
  `Controller`, not `register`.
- The forms of the sign-in pages and screens are written by hand and do not use it.

## Pitfalls

- A `QueryClient` created during render is lost on every render, and one shared by server requests
  leaks data between users: keep the provider as generated.
- Never import server-only modules (secrets, database) into a provider or a client component.
