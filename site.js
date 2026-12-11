const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#main-nav');
const compactLayout = window.matchMedia('(max-width: 58rem)');

function setMenuOpen(isOpen) {
  menuButton.setAttribute('aria-expanded', String(isOpen));
  navigation.hidden = compactLayout.matches && !isOpen;
}

function syncNavigation() {
  menuButton.hidden = !compactLayout.matches;
  setMenuOpen(false);
}

menuButton.addEventListener('click', () => {
  setMenuOpen(menuButton.getAttribute('aria-expanded') === 'false');
});

navigation.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (!compactLayout.matches || !link) return;

  setMenuOpen(false);
  const destination = document.getElementById(link.hash.slice(1));
  if (destination) {
    destination.setAttribute('tabindex', '-1');
    destination.focus({ preventScroll: true });
  }
});

document.querySelector('.site-header').addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
    setMenuOpen(false);
    menuButton.focus();
  }
});

compactLayout.addEventListener('change', syncNavigation);
syncNavigation();
