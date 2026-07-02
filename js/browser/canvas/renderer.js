// rAF loop over ordered layers: {update?(dt, t), render(ctx, view)}.
export function createRenderer(canvas, view) {
  const ctx = canvas.getContext('2d');
  const layers = [];
  let running = false;
  let last = 0;

  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    for (const layer of layers) {
      layer.update?.(dt, now / 1000);
      layer.render(ctx, view);
    }
    requestAnimationFrame(frame);
  }

  return {
    add(layer) {
      layers.push(layer);
      return layer;
    },
    remove(layer) {
      const i = layers.indexOf(layer);
      if (i >= 0) layers.splice(i, 1);
    },
    start() {
      if (running) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    },
    stop() {
      running = false;
    },
  };
}
