# Encore

Encore is a PR agent for dance workshops. It helps artists turn a workshop brief and their own photo into campaign banners, captions, and an approval-based posting schedule.

## Run locally

```bash
npm install -g netlify-cli
netlify dev
```

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | For AI | Anthropic API key used by the server-side function |
| `ACCESS_CODE` | Recommended | Access code visitors enter before AI requests work |
| `MODEL_QUICK` | No | Model for small tasks; defaults to `claude-haiku-4-5` |
| `MODEL_DEFAULT` | No | Model for looks and captions; defaults to `claude-sonnet-4-5` |
| `MODEL_COMPLEX` | No | Model for complex tasks; defaults to `claude-opus-4-5` |

Put secrets in a local `.env` file. Never commit API keys.
