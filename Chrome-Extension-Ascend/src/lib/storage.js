// Storage helper with seamless chrome.storage.local and localStorage fallback for development

const isExtension = typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;

export const storage = {
  async get(key) {
    if (isExtension) {
      return new Promise((resolve, reject) => {
        chrome.storage.local.get([key], (result) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          resolve(result[key] !== undefined ? result[key] : null);
        });
      });
    }
    const item = localStorage.getItem(key);
    try {
      return item ? JSON.parse(item) : null;
    } catch {
      return item;
    }
  },

  async set(key, value) {
    if (isExtension) {
      return new Promise((resolve, reject) => {
        chrome.storage.local.set({ [key]: value }, () => {
          if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
          else resolve();
        });
      });
    }
    localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  },

  async remove(key) {
    if (isExtension) {
      return new Promise((resolve, reject) => {
        chrome.storage.local.remove([key], () => {
          if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
          else resolve();
        });
      });
    }
    localStorage.removeItem(key);
  },

  async clear() {
    if (isExtension) {
      return new Promise((resolve) => {
        chrome.storage.local.clear(resolve);
      });
    }
    localStorage.clear();
  },
};
