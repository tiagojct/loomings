const watchedWorkers = new WeakSet();
const reportedWorkers = new WeakSet();

/**
 * Watch a registration and report its first installed worker when this page
 * already has a controlling service worker.
 * @param {ServiceWorkerRegistration} registration
 * @param {(worker: ServiceWorker) => void} onUpdateReady
 */
export function watchServiceWorkerRegistration(registration, onUpdateReady) {
  const reportIfReady = (worker) => {
    if (worker.state !== 'installed' || !navigator.serviceWorker.controller || reportedWorkers.has(worker)) return;
    reportedWorkers.add(worker);
    onUpdateReady(worker);
  };

  const observeInstalling = () => {
    const worker = registration.installing;
    if (!worker || watchedWorkers.has(worker)) return;
    watchedWorkers.add(worker);
    worker.addEventListener('statechange', () => reportIfReady(worker));
    reportIfReady(worker);
  };

  registration.addEventListener('updatefound', observeInstalling);
  if (navigator.serviceWorker.controller && registration.waiting) reportIfReady(registration.waiting);
  observeInstalling();
}
