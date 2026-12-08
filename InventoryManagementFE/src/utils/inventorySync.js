const CHANNEL_NAME = 'bairava_inventory_sync';
const STORAGE_KEY = 'bairava_inventory_sync_event';

export function notifyInventorySync(action = 'updated') {
  const payload = { action, timestamp: Date.now() };
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.postMessage(payload);
      channel.close();
    }
  } catch (err) {
    // Ignore BroadcastChannel errors in restricted environments
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    // Ignore storage quota errors
  }
}

export function subscribeInventorySync(onSync) {
  let channel = null;
  const handleChannelMessage = () => {
    onSync();
  };
  const handleStorage = (event) => {
    if (event.key === STORAGE_KEY) {
      onSync();
    }
  };
  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      onSync();
    }
  };
  const handleFocus = () => {
    onSync();
  };

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.addEventListener('message', handleChannelMessage);
    }
  } catch (err) {
    channel = null;
  }

  window.addEventListener('storage', handleStorage);
  window.addEventListener('focus', handleFocus);
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    if (channel) {
      channel.removeEventListener('message', handleChannelMessage);
      channel.close();
    }
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener('focus', handleFocus);
    document.removeEventListener('visibilitychange', handleVisibility);
  };
}
