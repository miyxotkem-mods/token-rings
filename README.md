# token-rings

A Claude Code mod that draws usage rings above the prompt in the desktop app and VS Code: Claude context, Claude 5-hour and 7-day limits, and Gemini (agy) 5-hour and weekly quota, each with the time left until it resets.

- Rings turn yellow from 70% and red from 90%, and pulse while they are.
- A spent ring (100%) shows a ! and keeps pulsing; as it runs out, a red wave runs through it and the ! fades in; a full one (0% used) is a whole green ring with a check, and when it refills it spins once as it draws itself whole, then draws its check.
- `/ring-colors` turns the yellow, red and green on or off for every session; the pulse, the ! and the check stay.
- A ring sweeps from its last reading to the new one when the number changes.
- Each ring is a small image and the figures are the app's own text, so new numbers swap in without a flash and the items stay evenly spaced.
- Gemini numbers need the `agy` CLI on `PATH`; without it those rings show `--%`.
- Pointing at the word "Gemini" lists the `agy -p` tasks running in the background, each with its model and effort, on one line (Windows only).
- Readings refresh every minute and after each turn. Open sessions share them through the mod's store, so an idle session shows the Claude limits the busy one just got, and one `agy` run a minute serves them all. Nothing here calls a model, so it costs no tokens.

## Install

At the prompt of a terminal session:

```
/plugin install token-rings --marketplace miyxotkem-mods/token-rings
```

From a shell:

```
claude plugin install token-rings --marketplace miyxotkem-mods/token-rings
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `miyxotkem-mods/token-rings`, then Add plugin.

This repository is private: the install works only for people who can read it on GitHub and whose machine already holds a git credential for github.com (an SSH key, or `gh auth login` then `gh auth setup-git`).
