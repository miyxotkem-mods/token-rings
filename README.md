# token-rings

A Claude Code mod that draws usage rings above the prompt in the desktop app and VS Code: Claude context, Claude 5-hour and 7-day limits, and Gemini (agy) 5-hour and weekly quota, each with the time left until it resets.

- Rings turn yellow from 80% and red from 90%, and pulse while they are.
- A ring sweeps from its last reading to the new one when the number changes.
- After the Gemini rings, a count of the `agy -p` tasks running in the background; pointing at the word "Gemini" lists them (Windows only).
- The rings are plain images, so new numbers swap in without a flash; only the "Gemini" label is interactive, for its tooltip.
- Gemini numbers need the `agy` CLI on `PATH`; without it those rings show `--%`.
- Readings refresh every minute and after each turn. Nothing here calls a model, so it costs no tokens.

## Install

At the prompt of a terminal session:

```
/plugin install token-rings --marketplace miyxotkem/token-rings
```

From a shell:

```
claude plugin install token-rings --marketplace miyxotkem/token-rings
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `miyxotkem/token-rings`, then Add plugin.

This repository is private: the install works only for people who can read it on GitHub and whose machine already holds a git credential for github.com (an SSH key, or `gh auth login` then `gh auth setup-git`).
