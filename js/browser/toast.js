export function createToaster() {
  const container = document.getElementById('toasts');
  return {
    show(text, ms = 3200) {
      const el = document.createElement('div');
      el.className = 'toast';
      el.textContent = text;
      container.appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
      setTimeout(() => {
        el.classList.remove('show');
        setTimeout(() => el.remove(), 450);
      }, ms);
    },
  };
}
