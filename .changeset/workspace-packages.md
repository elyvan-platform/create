---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Adds the monorepo packages `domain` (shared types and Zod schemas), `api-client` (typed HTTP
client with explicit errors and tests), `ui` (React components with CSS Modules and Radix) and
`mobile-ui` (React Native components), through `create --with <package>` or
`elyvan add package <package>`. Packages are consumed as TypeScript source by every app type.
