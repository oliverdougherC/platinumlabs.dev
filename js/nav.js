const nav = document.querySelector('[data-site-nav]');
nav.innerHTML = `
  <a class="home-link" href="/" aria-label="Platinum Labs home">
    <img src="/assets/art/pl-white.svg" width="42" height="20" alt="">
  </a>
  <details>
    <summary>Projects</summary>
    <div class="project-links">
      <a href="/projects/usb-c-psu/">USB-C PSU</a>
    </div>
  </details>`;

const dropdown = nav.querySelector('details');
const summary = dropdown.querySelector('summary');
for (const link of nav.querySelectorAll('a')) {
  if (link.pathname.replace(/\/$/, '') === location.pathname.replace(/\/$/, '')) {
    link.setAttribute('aria-current', 'page');
  }
}

document.addEventListener('click', event => {
  if (!summary.contains(event.target)) dropdown.open = false;
});

dropdown.addEventListener('focusout', event => {
  if (!dropdown.contains(event.relatedTarget)) dropdown.open = false;
});

dropdown.addEventListener('keydown', event => {
  if (event.key === 'Escape' && dropdown.open) {
    dropdown.open = false;
    summary.focus();
  }
});
