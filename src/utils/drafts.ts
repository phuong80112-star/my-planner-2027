export function readDraft(key: string): string {
  if (typeof window === 'undefined' || !key) return '';
  try {
    return window.sessionStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

export function writeDraft(key: string, value: string): void {
  if (typeof window === 'undefined' || !key) return;
  try {
    if (!value || value.trim() === '') {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // Ignore sessionStorage quota or privacy mode errors
  }
}

export function clearDraft(key: string): void {
  if (typeof window === 'undefined' || !key) return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function readDraftsByPrefix(prefix: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof window === 'undefined' || !prefix) return out;
  try {
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(prefix)) {
        const suffix = k.slice(prefix.length);
        const val = window.sessionStorage.getItem(k);
        if (suffix && val && val.trim() !== '') {
          out[suffix] = val;
        }
      }
    }
  } catch {
    // Ignore
  }
  return out;
}
