// Tiny scene manager. Each scene: { el, enter?, exit?, update?, renderCanvas? }.
// The sea renders beneath every scene; scenes draw their own canvas actors.
export function createSceneManager() {
  const scenes = new Map();
  let active = null;
  let activeName = null;

  return {
    register(name, scene) {
      scenes.set(name, scene);
      scene.el.classList.add('hidden');
    },
    go(name, params = {}) {
      const next = scenes.get(name);
      if (!next) throw new Error(`unknown scene: ${name}`);
      if (active) {
        active.exit?.();
        active.el.classList.add('hidden');
      }
      active = next;
      activeName = name;
      next.el.classList.remove('hidden');
      next.enter?.(params);
    },
    name() {
      return activeName;
    },
    update(dt, t) {
      active?.update?.(dt, t);
    },
    renderCanvas(ctx, view) {
      active?.renderCanvas?.(ctx, view);
    },
  };
}

// Convenience: build a scene root under #screens.
export function sceneRoot(className) {
  const el = document.createElement('div');
  el.className = `screen ${className}`;
  document.getElementById('screens').appendChild(el);
  return el;
}
