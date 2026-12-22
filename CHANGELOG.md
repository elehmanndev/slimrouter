# Changelog

## 0.5.1 (2026-12-22)

New models:
- claude: claude-sonnet-5-6 (Claude Sonnet 5.6)
- claude: claude-opus-5-6 (Claude Opus 5.6)
- anthropic: claude-sonnet-5-6 (Claude Sonnet 5.6)
- anthropic: claude-opus-5-6 (Claude Opus 5.6)

## 0.5.0 (2026-12-21)

- **Empty and stalled answers fail over.** An upstream that answers 200 but sends no content (text, thinking or a tool call) is now skipped for the next account, then the next combo member, before the client sees a byte. That covers a stream that ends empty, one that breaks before any content, and one that stays silent past `streams.firstContentTimeoutSec` (default 120 s; the upstream request is cancelled). An empty answer is logged as an error and does not bench the account, so a request that makes every account answer empty cannot take a provider down for other clients. Idea from CLIProxyAPI.
- **SSE keep-alives.** Streaming responses send a `: keep-alive` comment after `streams.keepaliveSec` (default 15 s, 0 turns it off) of silence, so proxies and tunnels do not cut long thinking or tool-argument pauses.

## 0.4.1 (2026-12-11)

New models:
- codex: gpt-6.3-astra (GPT 6.3 Astra)

## 0.4.0 (2026-11-30)

- **New look, after Dieter Rams and Braun.** Warm off-white panels that sit slightly raised, one orange accent, Outfit for type. Switches are rockers with an orange "I" when on, tabs and level pickers are recessed wells with a raised selection, inputs are recessed, the active page has Braun's orange status dot. Light and dark.

## 0.3.1 (2026-11-30)

- New tweak **Reverse API engineer**: like REA allow it swaps Claude Code's security-policy paragraph, with guidance to reverse engineer a website's private HTTP API into a typed client using [reverse-api-engineer](https://github.com/kalil0321/reverse-api-engineer). Off by default; logged as `RAE`.

## 0.3.0 (2026-11-30)

- **Tweaks page**, toggles applied to every request before it reaches the provider, ported from 9router's token saver (MIT, see `src/server/tweaks/NOTICE.md`): **RTK** compresses tool output (git diff, grep, ls, tree, logs, build output) in tool results, on by default; **Caveman** asks for terse answers (Lite, Full, Ultra and three classical-Chinese levels); **Ponytail** asks for minimal code (Lite, Full, Ultra); **REA allow** swaps Claude Code's security-policy paragraph for REA reverse-engineering guidance; **Custom system prompt**. Works for every wire shape (Anthropic, Chat, Responses, Gemini) and keeps the Claude prompt-cache breakpoint last. `X-Slimrouter-Tweaks: off` (or `X-9Router-Token-Saver: off`) skips the savers for one request. Logs shows the tweaks each request got.

## 0.2.0 (2026-11-30)

- **Run on your own computer.** `npm install -g https://github.com/elehmanndev/slimrouter/releases/latest/download/slimrouter.tgz`, then `slimrouter` (dashboard on 127.0.0.1:20128) and `slimrouter service install` to start at login (launchd, systemd --user or a Windows logon task).
- **Set up Claude Desktop** button on API keys: writes Claude Desktop's third-party gateway configuration and restarts the app.
- **New models without hand edits.** A daily GitHub workflow adds new models from models.dev, bumps the version and publishes it. Dashboards show "slimrouter x.y.z is available" with an **Update now** button (local installs) that installs the release and restarts slimrouter. The check reads the release once a day.
- **Logs page.** Requests (model, account, key, tokens, value, time, status and the upstream error) and events (token refreshes, quota guard taking an account out and back in, sign-ins, updates), with an errors-only filter and search. Events are kept 30 days.
- Provider logos (LobeHub Icons, MIT).
- The MCP gateway is out of the main line for now (parked on `parked/mcp-gateway`); the image is Debian slim with tini only.
- New models: Claude Fable 5.2, Claude Haiku 5.5, GPT 6.2 Sol, GPT 6.2 Astra.

## 0.1.0


- Claude accounts can be added from a `claude setup-token`: Providers, Connect Claude Code, "Paste a setup token instead". The token lasts a year and has no refresh token, so nothing can expire in between. It is checked with one 1-token request before it is saved; pasting again under the same name replaces it. The Providers page warns 30 days before it expires and when Anthropic revokes it.
- Usage for setup-token accounts comes from the `anthropic-ratelimit-unified-*` headers of a 1-output-token Haiku request, because the usage endpoint needs a scope a setup token does not have. A 429 with status "rejected" counts as a spent window.
- New read-only `GET /v1/usage` for any client key: every subscription account with its windows, whether the quota guard would skip it now and why, plus the last 24 hours of requests, tokens and cost. No tokens, emails or management rights. Meant for Paseo's Usage modal.
- New account strategy **consume-first**: the account whose weekly window resets soonest is used first, so quota that is about to expire is spent before quota that would carry over. Accounts without a known reset, or whose reset already passed, come after, by priority. Available per provider and as the default strategy.
- OAuth accounts are refreshed in the background every 5 minutes, without traffic: any account whose token expires within 30 minutes (or the provider lead, 4 hours for Claude) or that is due by age (Codex, 8 days) is refreshed, one at a time with a pause between accounts. An idle account no longer loses its refresh token. Set `DISABLE_BACKGROUND_REFRESH=1` to turn it off.
- A refresh token the provider rejects for good marks the account "Sign in again" on the Providers page and stops further refresh attempts until you sign in again. Signing in again with an account that is already connected now updates that account in place (priority, name and usage history kept) instead of adding a duplicate.
- Claude sign-in and refresh use the endpoints current Claude Code uses (`claude.com/cai/oauth/authorize`, `platform.claude.com/v1/oauth/token`).
- OAuth sign-in no longer needs a paste in the common case. The dashboard polls the server for the outcome, and when a provider only allows a localhost redirect (Claude on localhost at the dashboard's port, like 9router; Codex on 1455) copying the dead page's address is enough: the dialog reads the clipboard and finishes on its own. The paste box stays as a fallback.
- Claude Code sign-in redirects to `http://localhost:<dashboard port>/callback`, the same pattern 9router uses. Anthropic accepts localhost on any port but only with the exact path `/callback`; `/oauth/callback` is rejected. The previous LAN-address redirect was rejected by Anthropic with "Redirect URI is not supported by client" before sign-in.
- Round robin broke ties between accounts used in the same millisecond by priority, which could restart a streak on the wrong account. Ties now go to the account with the running streak.
- CI builds the image for amd64 only and reuses the GitHub Actions layer cache, cutting the image job from about 7 minutes to 1 or 2. Each image is also tagged with its commit sha.
- New public callback route under /api/oauth/callback that completes a flow from a code and state, and an admin status endpoint the dialog polls.

## 0.1.0

- First release: provider registry, OAuth onboarding for Claude Code, Codex, Antigravity and Gemini CLI, API key providers, fill-first and sticky round robin selection with a quota guard on the 5 hour and weekly windows, combos, translators for the Claude, Responses, Gemini and OpenAI dialects, usage with list-price value, hashed client keys, shadcn dashboard, Docker image and CI.
