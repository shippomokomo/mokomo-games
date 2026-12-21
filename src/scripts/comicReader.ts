interface ComicPage {
  url: string;
  number: number;
  width: number;
  height: number;
}

function requiredElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Comic reader element not found: ${selector}`);
  return element;
}

export function setupComicReader() {
  const dialog = document.querySelector<HTMLDialogElement>('#comic-reader');
  if (!dialog) return;

  const title = requiredElement<HTMLElement>(dialog, '#comic-reader-title');
  const artistLink = requiredElement<HTMLAnchorElement>(dialog, '.comic-reader-artist-link');
  const artistName = requiredElement<HTMLElement>(dialog, '.comic-reader-artist-name');
  const stage = requiredElement<HTMLElement>(dialog, '.comic-reader-stage');
  const pageFrame = requiredElement<HTMLElement>(dialog, '.comic-reader-page');
  const image = requiredElement<HTMLImageElement>(dialog, '.comic-reader-image');
  const feedback = requiredElement<HTMLElement>(dialog, '.comic-reader-feedback');
  const retryButton = requiredElement<HTMLButtonElement>(dialog, '.comic-reader-retry');
  const closeButton = requiredElement<HTMLButtonElement>(dialog, '.comic-reader-close');
  const zoomButton = requiredElement<HTMLButtonElement>(dialog, '.comic-reader-zoom');
  const nextButton = requiredElement<HTMLButtonElement>(dialog, '.comic-reader-next');
  const previousButton = requiredElement<HTMLButtonElement>(dialog, '.comic-reader-previous');
  const visualCount = requiredElement<HTMLElement>(dialog, '.comic-reader-count-visual');
  const spokenCount = requiredElement<HTMLElement>(dialog, '.comic-reader-count-spoken');

  let pages: ComicPage[] = [];
  let current = 0;
  let zoomed = false;
  let trigger: HTMLButtonElement | null = null;

  function sizePage() {
    const page = pages[current];
    if (!dialog!.open || !page || !stage.clientWidth || !stage.clientHeight) return;

    const fit = Math.min(stage.clientWidth / page.width, stage.clientHeight / page.height);
    const scale = fit * (zoomed ? 2 : 1);
    pageFrame.style.width = `${page.width * scale}px`;
    pageFrame.style.height = `${page.height * scale}px`;
  }

  function setZoom(value: boolean) {
    zoomed = value;
    stage.classList.toggle('is-zoomed', value);
    stage.tabIndex = value ? 0 : -1;
    zoomButton.classList.toggle('is-zoomed', value);
    zoomButton.textContent = value ? 'Zoom out' : 'Zoom in';
    sizePage();
    stage.scrollLeft = value ? (stage.scrollWidth - stage.clientWidth) / 2 : 0;
    stage.scrollTop = value ? (stage.scrollHeight - stage.clientHeight) / 2 : 0;
  }

  function showPage(index: number) {
    const page = pages[index];
    if (!page) return;
    current = index;
    setZoom(false);
    feedback.hidden = true;
    image.hidden = false;
    zoomButton.disabled = false;
    image.width = page.width;
    image.height = page.height;
    image.alt = `${title.textContent}、${page.number}ページ目`;
    image.src = page.url;
    visualCount.textContent = `${index + 1} / ${pages.length}`;
    spokenCount.textContent = `全${pages.length}ページ中${index + 1}ページ目`;
    nextButton.disabled = index === pages.length - 1;
    previousButton.disabled = index === 0;

    // Load the following page while the current one is being read.
    const followingPage = pages[index + 1];
    if (followingPage) {
      const preload = new Image();
      preload.src = followingPage.url;
    }

    if (document.activeElement === nextButton && nextButton.disabled) {
      (previousButton.disabled ? closeButton : previousButton).focus();
    } else if (document.activeElement === previousButton && previousButton.disabled) {
      (nextButton.disabled ? closeButton : nextButton).focus();
    }
  }

  document.querySelectorAll<HTMLButtonElement>('[data-comic-open]').forEach((button) => {
    button.addEventListener('click', () => {
      if (dialog.open || !button.dataset.comicPages) return;
      const selectedPages = JSON.parse(button.dataset.comicPages) as ComicPage[];
      if (!selectedPages.length) return;

      trigger = button;
      pages = selectedPages;
      title.textContent = button.dataset.comicTitle ?? '漫画';
      const credit = `${button.dataset.comicArtist ?? ''}さん`;
      const artistUrl = button.dataset.comicArtistUrl;
      artistLink.textContent = credit;
      artistLink.hidden = !artistUrl;
      artistName.textContent = credit;
      artistName.hidden = Boolean(artistUrl);
      if (artistUrl) artistLink.href = artistUrl;
      else artistLink.removeAttribute('href');
      showPage(0);
      dialog.showModal();
      document.body.classList.add('comic-reader-open');
      sizePage();
      closeButton.focus();
    });
  });

  nextButton.addEventListener('click', () => showPage(current + 1));
  previousButton.addEventListener('click', () => showPage(current - 1));
  zoomButton.addEventListener('click', () => setZoom(!zoomed));
  closeButton.addEventListener('click', () => dialog.close());

  image.addEventListener('error', () => {
    if (!dialog.open || !pages[current]) return;
    setZoom(false);
    image.hidden = true;
    feedback.hidden = false;
    if (document.activeElement === zoomButton) retryButton.focus();
    zoomButton.disabled = true;
  });

  retryButton.addEventListener('click', () => {
    const page = pages[current];
    if (!page) return;
    const url = new URL(page.url, window.location.href);
    url.searchParams.set('retry', String(Date.now()));
    feedback.hidden = true;
    image.hidden = false;
    zoomButton.disabled = false;
    stage.focus({ preventScroll: true });
    image.src = url.href;
  });

  dialog.addEventListener('close', () => {
    document.body.classList.remove('comic-reader-open');
    image.removeAttribute('src');
    image.alt = '';
    feedback.hidden = true;
    image.hidden = false;
    zoomButton.disabled = false;
    pages = [];
    setZoom(false);
    trigger?.focus();
    trigger = null;
  });

  document.addEventListener('keydown', (event) => {
    if (!dialog.open || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // Let the focused region scroll when the page is enlarged.
    if (zoomed && document.activeElement === stage) return;
    if (event.key === 'ArrowLeft' && !nextButton.disabled) {
      event.preventDefault();
      showPage(current + 1);
    } else if (event.key === 'ArrowRight' && !previousButton.disabled) {
      event.preventDefault();
      showPage(current - 1);
    }
  });

  if ('ResizeObserver' in window) {
    new ResizeObserver(sizePage).observe(stage);
  } else {
    window.addEventListener('resize', sizePage);
  }
}
