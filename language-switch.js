const languageLink = document.querySelector('[data-language-link]');
if (languageLink) {
  const alternate = new URL(languageLink.href);
  const updateLanguageLink = () => {
    alternate.hash = location.hash;
    languageLink.href = alternate.href;
  };
  updateLanguageLink();
  window.addEventListener('hashchange', updateLanguageLink);
}
