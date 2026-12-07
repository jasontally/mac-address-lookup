/** Same-document navigation for internal links.

 * The static pages are full documents. A normal click replaces the document
 * and Chrome paints a white blank while the next page loads. Instead, fetch
 * the target, show its body in a dark overlay, and push the URL. Back closes
 * the overlay. The current page stays mounted, so there is no white frame.
 */
const OVERLAY_ID = 'mal-page-overlay';

function sameOrigin(url) {
  return url.origin === location.origin;
}

function closeOverlay() {
  const overlay = document.getElementById(OVERLAY_ID);
  if (!overlay) return false;
  if (overlay.dataset.baseTitle) document.title = overlay.dataset.baseTitle;
  overlay.remove();
  document.documentElement.classList.remove('page-overlay-open');
  return true;
}

async function openPage(url) {
  try {
    const response = await fetch(url.href, { headers: { accept: 'text/html' }, credentials: 'same-origin' });
    if (!response.ok) {
      location.assign(url.href);
      return;
    }
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    if (!doc.body) {
      location.assign(url.href);
      return;
    }
    const baseTitle = document.title;
    closeOverlay();
    const overlay = document.createElement('div');
    overlay.id = OVERLAY_ID;
    overlay.className = 'page-overlay';
    overlay.dataset.baseTitle = baseTitle;
    overlay.innerHTML = doc.body.innerHTML;
    document.body.append(overlay);
    document.documentElement.classList.add('page-overlay-open');
    document.title = doc.title;
    history.pushState({ malOverlay: true }, '', url.href);
    overlay.scrollTop = 0;
  } catch {
    location.assign(url.href);
  }
}

function onClick(event) {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest?.('a[href]');
  if (!link) return;
  if (link.target && link.target !== '_self') return;
  const url = new URL(link.href, location.href);
  if (!sameOrigin(url)) return;
  if (url.pathname === location.pathname && url.search === location.search) return;
  event.preventDefault();
  openPage(url);
}

export function wireLinkNav() {
  document.addEventListener('click', onClick);
  window.addEventListener('popstate', () => {
    closeOverlay();
  });
}
