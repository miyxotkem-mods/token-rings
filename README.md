# token-rings

Usage rings for Claude Code. They sit in a small bar above the prompt in the desktop app and VS Code: Claude context, Claude 5-hour and 7-day limits, and Gemini (agy) 5-hour and weekly quota, each with the time left until it resets.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install token-rings --marketplace miyxotkem-mods/token-rings
```

Answer `y` to add the marketplace, then pick a scope (user scope loads it in every session).

From a shell:

```bash
claude plugin install token-rings --marketplace miyxotkem-mods/token-rings
```

In the Claude desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `miyxotkem-mods/token-rings`, then **Add plugin**.

## What it does

- **Warning colors.** Rings turn yellow from 70% and red from 90%, and pulse while they are.
- **Spent and full.** A spent ring (100%) shows a ! and keeps pulsing; as it runs out, a red wave runs through it and the ! fades in. A full one (0% used) is a whole green ring with a check, and when it refills it spins once as it draws itself whole, then draws its check.
- **Smooth changes.** A ring sweeps from its last reading to the new one when the number changes. Each ring is a small image and the figures are the app's own text, so new numbers swap in without a flash and the items stay evenly spaced.
- **Gemini quota.** Gemini numbers need the `agy` CLI on `PATH`; without it those rings show `--%`. Pointing at the word "Gemini" lists the `agy -p` tasks running in the background, each with its model and effort, on one line (Windows only).
- **Refreshes.** Claude readings refresh every minute and after each turn; Gemini readings when a session starts and after each turn, since every `agy` run starts its MCP servers, which can flash console windows on Windows. Open sessions share them through the mod's store, so an idle session shows the limits the busy one just got, and one `agy` run serves them all. Nothing here calls a model, so it costs no tokens.

## Commands

| Command | What it does |
| --- | --- |
| `/ring-colors` | Turn the yellow, red and green on or off for every session; the pulse, the ! and the check stay |

## Development

The mod is a Claude Code hooks module: `hooks/register.tsx` reads the usage figures and draws the rings in the bar above the prompt. Run the tests with:

```bash
claude plugin test .
```

## Notes

This is an unofficial fan project, not made by or affiliated with Anthropic.

## License

MIT
