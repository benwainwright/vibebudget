import { browser } from '#src/lib/sent-to-monzo.ts';
import { notifyInfo } from '#src/notify/notify.ts';

const announceStay = () => {
  notifyInfo('In the app, this opens another page. Storybook stays here.');
};

const OWN_FOLDER = new URL('.', location.href).pathname;

const isIntoTheApp = ({ origin, pathname, target }: HTMLAnchorElement) =>
  origin === location.origin && !pathname.startsWith(OWN_FOLDER) && target !== '_blank';

function keepHere(event: MouseEvent) {
  const link = event.target instanceof Element ? event.target.closest('a') : null;
  if (!link || event.defaultPrevented || !isIntoTheApp(link)) {
    return;
  }
  event.preventDefault();
  announceStay();
}

browser.go = announceStay;
addEventListener('click', keepHere);
