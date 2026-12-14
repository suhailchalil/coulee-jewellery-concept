#!/bin/sh
# Web encodes for the Coulée concept site. Run from the project folder.
set -e
A=site/assets
# Opening pour: plays once on load, also scrubbable (keyframe every 6 frames)
ffmpeg -y -i raw/clip-gold-pour.mp4 -an -vf "scale=1920:-2,format=yuv420p" -c:v libx264 -preset slow -crf 23 -g 6 -keyint_min 6 -sc_threshold 0 -movflags +faststart $A/pour.mp4
ffmpeg -y -ss 0 -i raw/clip-gold-pour.mp4 -frames:v 1 -vf "scale=1920:-2" -c:v libwebp -quality 82 $A/pour-first.webp
ffmpeg -y -sseof -0.05 -i raw/clip-gold-pour.mp4 -frames:v 1 -vf "scale=1920:-2" -c:v libwebp -quality 82 $A/pour-last.webp
# Stills
for s in intl-1-workshop intl-2-worn intl-3-collection intl-4-boutique; do
  ffmpeg -y -i raw/stills/$s.png -vf "scale=2400:-2" -c:v libwebp -quality 80 $A/${s#intl-?-}.webp
done

# Collection cards, cropped from the full stills
ffmpeg -y -i raw/stills/intl-3-collection.png -vf "crop=960:1280:860:256,scale=780:-2" -c:v libwebp -quality 80 $A/card-cuff.webp
ffmpeg -y -i raw/stills/intl-2-worn.png -vf "crop=1050:1400:770:136,scale=780:-2" -c:v libwebp -quality 80 $A/card-necklace.webp

# Carousel product photos
for p in 1-drop-earrings:card-earrings 2-signet:card-signet 3-bracelet:card-bracelet 4-hoops:card-hoops; do
  ffmpeg -y -i raw/stills/piece-${p%%:*}.png -vf "scale=780:-2" -c:v libwebp -quality 80 $A/${p##*:}.webp
done

# The turning ring. The background remover gives the ring on pure black with
# no alpha, so the alpha is rebuilt from brightness (a luma key).
KEY="[0]format=rgba,split[c][m];[m]format=gray,geq=lum='clip((lum(X\,Y)-4)*255/28\,0\,255)'[a];[c][a]alphamerge,unpremultiply=inplace=1"
# for editing the reel: ProRes 4444 with alpha
ffmpeg -y -i raw/clip-ring-cutout.mp4 -filter_complex "$KEY" -c:v prores_ks -profile:v 4444 -pix_fmt yuva444p12le raw/ring-turn-alpha.mov
# for the web: VP9 with alpha (Chrome, Firefox)
ffmpeg -y -i raw/clip-ring-cutout.mp4 -filter_complex "$KEY,scale=900:900" -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 34 -an $A/ring-turn.webm
# for the site: 72 transparent frames, one full turn, drawn to a canvas by scroll
mkdir -p $A/ring
ffmpeg -y -i raw/clip-ring-cutout.mp4 -filter_complex "$KEY,fps=14.4,scale=800:800,format=yuva420p" -frames:v 72 -start_number 0 -c:v libwebp -quality 80 $A/ring/r%02d.webp
