# Railway

Infrastructure as code with Railway's TypeScript SDK (`railway/iac`, an experimental Railway API).
The same Dockerfiles serve Docker and Railway.

| File | Owner |
|---|---|
| `railway.ts` | You: project name and the GitHub repository Railway deploys from |
| `services.ts` | Generated from `elyvan.json`: one service per app (Dockerfile build, `/ready` healthcheck) and the databases they use; `elyvan add` rewrites it |

```bash
pnpm railway:typecheck     # type-check the configuration
railway link               # once, with a Railway CLI recent enough for IaC (see Railway docs)
railway config plan        # preview the changes against the linked environment
railway config apply       # apply them; destructive changes ask for confirmation
```

Set application secrets in Railway, never in these files.
