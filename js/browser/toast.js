export function createToaster() {
  const container = document.getElementById('toasts');
  return {
    show(text, ms = 3200, onClick = null) {
      const el = document.createElement('div');
      el.className = 'toast';
      el.textContent = text;
      if (onClick) {
        el.classList.add('tappable');
        el.addEventListener('click', () => {
          onClick();
          el.remove();
        });
      }
      container.appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
      setTimeout(() => {
        el.classList.remove('show');
        setTimeout(() => el.remove(), 450);
      }, ms);
    },
  };
}
