/**
 * Ask before activating an update, and reload only after the controller changes.
 * @param {ServiceWorker} worker
 * @param {string} message
 * @param {{
 *   confirm: (message: string) => boolean | Promise<boolean>,
 *   serviceWorker: ServiceWorkerContainer,
 *   reload: () => void,
 * }} dependencies
 * @returns {Promise<boolean>}
 */
export async function confirmServiceWorkerUpdate(worker, message, dependencies) {
  const { confirm, serviceWorker, reload } = dependencies;
  let listenerInstalled = false;
  let reloadPending = true;

  const onControllerChange = () => {
    if (!reloadPending) return;
    reloadPending = false;
    serviceWorker.removeEventListener('controllerchange', onControllerChange);
    reload();
  };

  try {
    if (!await confirm(message)) return false;
    serviceWorker.addEventListener('controllerchange', onControllerChange);
    listenerInstalled = true;
    worker.postMessage({ type: 'SKIP_WAITING' });
    return true;
  } catch (_) {
    reloadPending = false;
    if (listenerInstalled) {
      try {
        serviceWorker.removeEventListener('controllerchange', onControllerChange);
      } catch (_) {}
    }
    return false;
  }
}
