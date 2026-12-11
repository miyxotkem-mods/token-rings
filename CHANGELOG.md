# Changelog

## 0.6.1 (2026-12-12)

A hotfix: no more console windows flashing once a minute.

- **Gemini after each turn.** Every `agy` run starts its MCP servers, which flashed console windows on Windows once a minute in every open session. Gemini is now read when a session starts and after each turn; Claude's figures still refresh every minute.

## 0.6.0 (2026-12-09)

- **Spent and full.** A spent ring shows a ! and keeps pulsing, with a red wave as it runs out; a full one is a whole green ring with a check, and spins once as it refills.
- **`/ring-colors`.** Turns the yellow, red and green on or off for every session.
- **Shared readings.** Open sessions share their readings through the mod's store, so an idle session shows the limits the busy one just got.

## 0.5.4 (2026-12-04)

- **Yellow from 70%.** Rings turn yellow from 70% instead of later.

## 0.5.3 (2026-12-04)

- **Gemini tooltip.** In English, with the model and effort of each task. Red rings pulse faster.

## 0.5.1 (2026-12-04)

- **Rings as images.** Each ring is a small image with the app's own text beside it, evenly spread and centered, with a Gemini task tooltip.

## 0.3.4 (2026-12-04)

- **No flashing.** Rings redraw without a flash; a Gemini task count and tooltip; yellow and red thresholds; tighter sizing.

## 0.3.0 (2026-12-04)

First release: usage rings above the prompt.
