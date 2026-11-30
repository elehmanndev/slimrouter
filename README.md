# slimrouter

A small, self-hosted gateway that puts your AI subscriptions and API keys behind one OpenAI, Anthropic and Responses compatible endpoint. Sign in with Claude Code, Codex or Antigravity once, add API keys for anything else, then point Claude Code, Codex CLI, Cursor, OpenCode or any SDK at it.

It is a stripped-down rewrite of the ideas in 9router: the same OAuth clients and request shaping the official CLIs use, with a much smaller surface and a clean dashboard.

## What it does

- **Provider onboarding**: OAuth sign-in for Claude Code, OpenAI Codex, Antigravity and Gemini CLI. API keys for Anthropic, OpenAI, Gemini, OpenRouter and any OpenAI compatible server (Ollama, vLLM, LM Studio).
- **Endpoints**: `/v1/chat/completions`, `/v1/messages`, `/v1/responses` and `/v1/models`. Each one speaks the caller's dialect and translates to whatever the upstream needs, tool calls included.
- **Multiple accounts per provider**: fill-first (drain one account, then the next), round robin with a sticky count, or consume-first (spend the quota that resets soonest).
- **Quota guard**: reads the 5 hour and weekly windows of each subscription and takes an account out of rotation when less than N percent remains on either window. Thresholds are per provider.
- **Combos**: a model name of your choosing that tries members in order or rotates between them. Name one `claude-opus-5-5` and Claude Code will never know it is talking to GPT.
- **Usage and quota panel**: requests, tokens, cache hit rate and the pay-as-you-go value of what you used, per model, account and API key. Live meters for every subscription window with reset countdowns.
- **API keys** for your clients, hashed at rest, optionally limited to a list of models.

## On your own computer (no server)

Runs on macOS, Windows and Linux with Node 22 or newer. No Docker, no server: the gateway listens on `127.0.0.1` and only this computer can reach it.

```sh
npm install -g https://github.com/elehmanndev/slimrouter/releases/latest/download/slimrouter.tgz
slimrouter                     # opens the dashboard at http://127.0.0.1:20128
slimrouter service install     # optional: start it at login
```

Then, in the dashboard: **Providers** to sign in with your Claude, Codex or Antigravity accounts (the OAuth callbacks land on this computer, so there is nothing to copy), and the quota guard is on from the first request. Data lives in `~/Library/Application Support/slimrouter` (macOS), `%APPDATA%\slimrouter` (Windows) or `~/.local/share/slimrouter` (Linux).

## Claude Desktop

Claude Desktop can send all its inference through slimrouter (third-party inference, **Gateway** mode). On the **API keys** page, click **Set up Claude Desktop**:

- **slimrouter on the same computer**: it creates a key, writes the app's configuration as a saved configuration named `slimrouter` (your other saved configurations stay) and restarts the app. On the sign-in screen pick the third-party option.
- **slimrouter on a server**: it creates the key and gives you a command to run on the computer with Claude Desktop, `npx -y --package https://github.com/elehmanndev/slimrouter/releases/latest/download/slimrouter.tgz slimrouter claude-desktop --url … --key …`. Claude Desktop only accepts `https://`, or `http://` on `127.0.0.1`, so a server needs https in front of it (a reverse proxy or a tunnel).

By hand it is **Help → Troubleshooting → Enable Developer Mode**, then **Developer → Configure Third-Party Inference → Gateway**: base URL `http://127.0.0.1:20128` (no `/v1`), auth scheme `bearer`, and a slimrouter key. Desktop lists only models whose id looks like a Claude model, so name combos after one (`claude-opus-5-5`) when they route elsewhere.

### Plugins, skills and marketplaces

slimrouter only sets the inference connection. In third-party mode Claude Desktop does not sign in to claude.ai, so your claude.ai organization's plugins, skills and marketplaces do not come along. Add each marketplace yourself:

1. **Developer → Configure Third-Party Inference**, open the `slimrouter` configuration, **Plugins** section, **Add marketplace**.
2. Pick **GitHub repo** (`owner/name`), **Git URL** (any HTTPS clone URL, such as a GitLab repository) or **Marketplace URL** (a hosted `marketplace.json`).
3. For a private repository set the credential to **userGit**, so the app clones with your own git credentials (`gh auth login`, a git credential helper or a stored token). The account must be able to read the repository: the GitHub App your claude.ai organization uses does not count.
4. **Apply Changes**, then **Save & Restart**. The plugins show under **Customize → Plugins → Discover → Organization**.

Skills that only live in claude.ai (uploaded to the organization library rather than synced from a repository) cannot be added as a marketplace. Download them from claude.ai and add them as your own plugins, or put them in a repository and add that.

Anthropic's catalogs (Cowork plugins, Claude Code plugins and the others) are already offered under **Add marketplace → Curated by Anthropic**.

## One click setup (Docker)

```sh
git clone https://github.com/elehmanndev/slimrouter.git && cd slimrouter
cp .env.example .env            # set DASHBOARD_PASSWORD
docker compose up -d
```

Open `http://localhost:20128`, sign in, connect a provider, create an API key. Done.

Without cloning:

```sh
docker run -d --name slimrouter -p 20128:20128 \
  -e DASHBOARD_PASSWORD=change-me \
  -v slimrouter-data:/data \
  ghcr.io/elehmanndev/slimrouter:latest
```

The published image is `linux/amd64`. On ARM, build it yourself with `docker compose build`.

Data (SQLite database, session secret, MCP caches) lives in `/data`. Back up that directory and you have everything.

### Unraid

Add a container from the Docker tab with repository `ghcr.io/elehmanndev/slimrouter:latest`, port `20128`, a path mapping `/mnt/user/appdata/slimrouter` to `/data`, and the variable `DASHBOARD_PASSWORD`. Or use UnraidClaw and ask it to install the image.

## Connect your tools

Create an API key in the dashboard, then:

**Claude Code**

```sh
export ANTHROPIC_BASE_URL=http://localhost:20128
export ANTHROPIC_AUTH_TOKEN=sk-slim-...
export ANTHROPIC_MODEL=cc/claude-opus-5-5     # or a combo name
claude
```

**Codex CLI** (`~/.codex/config.toml`)

```toml
model_provider = "slimrouter"
model = "cx/gpt-6-sol"

[model_providers.slimrouter]
name = "slimrouter"
base_url = "http://localhost:20128/v1"
env_key = "SLIM_KEY"
wire_api = "responses"
```

**OpenAI or Anthropic SDK**: base URL `http://localhost:20128/v1` (or without `/v1` for the Anthropic SDK), the slimrouter key as the API key, and any id from the Models page.

Model ids are `alias/model`: `cc/` Claude Code, `cx/` Codex, `ag/` Antigravity, `gc/` Gemini CLI, `anthropic/`, `openai/`, `gemini/`, `openrouter/`, `oc/` for OpenAI compatible servers. Combos are called by their bare name.

## MCP gateway

slimrouter also distributes MCP servers. Add remote servers by URL or local ones by command on the **MCP servers** page, or import an mcphub `mcp_settings.json` (names, env, headers and tool switches are kept; a path map rewrites container paths).

| URL | What the client sees |
|---|---|
| `/mcp` | every server the key may reach, tools named `<server>__<tool>` |
| `/mcp/<name>` | one server with its original tool names (drop-in for an mcphub URL) |

Clients authenticate with a client key (`Authorization: Bearer sk-slim-…`) whose **MCP access** includes the server; keys start with no MCP access. For Claude Code:

```sh
claude mcp add --transport http opm-sql http://localhost:20128/mcp/opm-sql --header "Authorization: Bearer sk-slim-..."
```

**claude.ai and Claude Desktop** add slimrouter as a custom connector with the URL alone: `/mcp` answers 401 with OAuth resource metadata and slimrouter runs the sign-in itself (dynamic registration, PKCE, refresh tokens). The consent page is behind the dashboard login and binds the connector to one client key. Behind a reverse proxy set `PUBLIC_URL` to the public origin, and only publish `/mcp`, `/oauth/*` and `/.well-known/*` if you do not want the dashboard and `/v1` reachable from the internet.

Local servers run as children of slimrouter. The image carries node/npx, python3 with uv/uvx, git and setpriv; mount whatever files a server needs and point its command or env at them. A server that drops to another uid with `setpriv` needs the container started as root (`--user 0`) and its own `HOME` and `NPM_CONFIG_CACHE`.

## Usage for clients

`GET /v1/usage` with any client key returns every subscription account with its 5h and weekly windows, whether the quota guard would skip it now and why, and the last 24 hours of requests, tokens and cost. Read-only: no tokens, emails or management rights.

## OAuth notes

- **Claude**: works like 9router. Anthropic only accepts a localhost redirect, so after you approve, the browser goes to `http://localhost:<dashboard port>/callback` (Anthropic rejects any other path). On the server itself that page completes the sign-in. From another machine it fails to load: copy its address and the dialog finishes by itself (or paste it).
- **Codex**: OpenAI only accepts `http://localhost:1455/auth/callback`. Run the dashboard on the machine where the browser is, or sign in, copy the full callback URL from the address bar of the error page, and paste it into the dialog. slimrouter extracts the code.
- **Antigravity and Gemini CLI**: standard Google sign-in; the callback returns to `/oauth/callback` on this server, so use the hostname you opened the dashboard with.

**Claude setup tokens.** Instead of signing in, a Claude account can be added from the token `claude setup-token` prints (run it on any computer with a browser). It lasts a year, has no refresh token and needs no callback. Usage is read from the rate-limit headers of a 1-token request.

Tokens are refreshed in the background every 5 minutes, with or without traffic, so an idle account keeps its sign-in. You only sign in again when the provider revokes the account (password change, sign-out everywhere): the account then shows "Sign in again" on the Providers page. `DISABLE_BACKGROUND_REFRESH=1` turns the background refresh off.

## Routing in detail

For every request the gateway resolves the model (combo or `alias/model`), lists the active accounts of that provider in priority order, drops the ones in cooldown or below the quota threshold, then picks one:

- **fill-first**: the first account in the list.
- **round-robin**: the account used least recently, after the current one has served `sticky` requests in a row.
- **consume-first**: the account whose weekly window resets soonest, so quota that is about to expire is spent first. Accounts with no known reset come last, by priority. Needs the quota reader of the provider (Claude, Codex, Antigravity).

A 429 or a quota error locks that account for that model with exponential backoff (2 s doubling up to 5 min, or the reset time the provider reports, capped at 30 min) and the next account is tried immediately. Auth errors lock the whole account for 2 minutes after a token refresh attempt. A 400 that the request itself caused is returned as is and the account is not punished.

Quota snapshots are refreshed every 5 minutes (configurable) from the same endpoints the official CLIs use. The thresholds default to 10 percent left on either window and can be set per provider on the Providers page or globally in Settings.

## Development

```sh
npm install
npm run dev          # http://localhost:3000
npm test             # vitest
npm run typecheck
npm run build
```

Requires Node 22 or newer (the database uses the built-in `node:sqlite`, so there are no native modules to compile).

Layout: `src/server` is the gateway (registry, OAuth, quota, router, translators, executors), `src/app/api/v1` the client endpoints, `src/app/api/admin` the dashboard API, `src/app/(dashboard)` the UI.

## Security

- Put a password on the dashboard before exposing it anywhere beyond your LAN. Put the whole thing behind a reverse proxy with TLS if you expose `/v1` to the internet.
- Provider tokens and API keys are stored in plain text in the SQLite file inside `/data`. Treat that directory like a credentials file.
- Client API keys are stored hashed; the plaintext is shown once.

## License

MIT. The OAuth client ids and request shaping mirror the public 9router project, also MIT.
