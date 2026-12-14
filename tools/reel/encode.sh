#!/bin/sh
# Encode the composed frames into the reel. Run from the project folder after
# tools/reel/compose.py. 30 fps, 1080x1920, no audio: add the song in Instagram.
set -e
ffmpeg -y -framerate 30 -i raw/reel/scroll/out/%04d.jpg -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -movflags +faststart coulee-reel-scroll.mp4
