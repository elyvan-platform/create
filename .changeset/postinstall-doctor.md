---
"@elyvan-platform/cli": minor
"@elyvan-platform/create": minor
---

Generated projects run `elyvan doctor` after every install when the CLI is available (root `postinstall`, never fails the install; ADR 0026). Projects created earlier can add the script from a new project; `elyvan doctor` lists it as missing until then.
