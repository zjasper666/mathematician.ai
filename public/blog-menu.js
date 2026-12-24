const nav = document.querySelector('#nav');
const menu = document.querySelector('.menu');
function openMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
}
menu.onclick = () => openMenu(!nav.classList.contains('open'));
document.addEventListener('click', (e) => {
  if (!menu.contains(e.target)) openMenu(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    openMenu(false);
    menu.focus();
  }
});

// The ordinary links still open the original files if a browser lacks dialog support.
const viewer = document.getElementById('picture-view');
if (viewer?.showModal) {
  const full = viewer.querySelector('img');
  const pane = viewer.querySelector('div');
  for (const link of document.querySelectorAll('a.picture')) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      full.alt = link.querySelector('img').alt;
      full.src = link.href;
      viewer.showModal();
      pane.scrollTo(0, 0);
    });
  }
  viewer.addEventListener('click', (event) => {
    if (event.target === viewer || event.target === full) viewer.close();
  });
}
