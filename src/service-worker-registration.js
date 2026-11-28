const watchedWorkers = new WeakSet();

/**
 * Watch a registration and report its first installed worker when this page
 * already has a controlling service worker.
 * @param {ServiceWorkerRegistration} registration
 * @param {(worker: ServiceWorker) => void} onUpdateReady
 */
export function watchServiceWorkerRegistration(registration, onUpdateReady) {
  const observeInstalling = () => {
    const worker = registration.installing;
    if (!worker || watchedWorkers.has(worker)) return;
    watchedWorkers.add(worker);

    let reported = false;
    worker.addEventListener('statechange', () => {
      if (reported || worker.state !== 'installed' || !navigator.serviceWorker.controller) return;
      reported = true;
      onUpdateReady(worker);
    });
  };

  registration.addEventListener('updatefound', observeInstalling);
  observeInstalling();
}
