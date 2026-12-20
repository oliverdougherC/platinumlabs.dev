// Render a single monochrome layer at the scale of the other dithered artwork.
// With scripting disabled, the original engraving remains visible in grayscale.
function render(image) {
  const canvas = document.createElement('canvas');
  const w = canvas.width = 640;
  const h = canvas.height = Math.round(w * image.naturalHeight / image.naturalWidth);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(image, 0, 0, w, h);
  const frame = ctx.getImageData(0, 0, w, h);
  const pixels = frame.data;
  const gamma = Number(image.dataset.dither);
  // Floyd–Steinberg diffusion. The padding absorbs error beyond the edges.
  let row = new Float32Array(w + 2);
  let next = new Float32Array(w + 2);
  for (let y = 0; y < h; y++) {
    for (let x = 1; x <= w; x++) {
      const i = 4 * (y * w + x - 1);
      const luma = (pixels[i] * .299 + pixels[i + 1] * .587 + pixels[i + 2] * .114) / 255;
      const tone = Math.min(1, Math.max(0, (luma - .13) * 1.32)) ** gamma + row[x];
      const bit = tone >= .5 ? 1 : 0;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = bit * 255;
      const error = (tone - bit) / 16;
      row[x + 1] += 7 * error;
      next[x - 1] += 3 * error;
      next[x] += 5 * error;
      next[x + 1] += error;
    }
    [row, next] = [next, row];
    next.fill(0);
  }
  ctx.putImageData(frame, 0, 0);
  canvas.className = image.className;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', image.alt);
  image.replaceWith(canvas);
}

for (const image of document.querySelectorAll('img[data-dither]')) {
  if (image.complete && image.naturalWidth) render(image);
  else image.addEventListener('load', () => render(image), { once: true });
}
