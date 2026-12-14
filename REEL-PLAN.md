# Coulée reel

The Coulée site scrolling on a laptop and a phone in a dark room in the brand's
colours. Vertical 1080 x 1920, 30 fps, about 40 seconds, no sound (the song is
added in Instagram).

## The rules (from feedback)

- One unbroken scroll, top to bottom. No jumping between sections.
- Change the laptop position a few times, but never break the scroll.
- Nothing leaves the screens: no bursts, floods or punch-ins.
- Only a laptop and a phone. No monitor, no person.
- Open on the laptop alone.

## How it plays

| Time | Position | On the screens |
|---|---|---|
| 0 - 6 s | Laptop alone, easing back | "Coulée" in liquid gold, the pour, "Gold, poured by hand.", the gold flood |
| 6 - 15 s | Front-on, phone standing beside it | 1,064°C, the moving words, the ring |
| 15 - 23 s | From above, phone lying flat | The workshop, the drawings |
| 23 - 37 s | From the side, phone in front | The carousel, the necklace, the booking form, the footer |
| last 2.5 s | Fade | "Website by Tomato Studio, @tomatowebstudio" |

Each position starts on the exact frame where the last one stopped.

## Make it again

```
python tools/serve.py 4741
node tools/reel/capture.mjs raw/reel/scroll lap
node tools/reel/capture.mjs raw/reel/scroll phone
node tools/reel/capture.mjs raw/reel/scroll endcard
python -I tools/reel/compose.py raw/reel
sh tools/reel/encode.sh
```

`coulee-reel.mp4` is the earlier nine-shot cut, kept for reference.
