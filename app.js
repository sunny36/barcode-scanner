'use strict';

// ---------------------------------------------------------------------------
// BarcodeScanner — listens at document level for HID scanner keystroke bursts
// ---------------------------------------------------------------------------
class BarcodeScanner {
  #buffer = [];
  #timer = null;
  #debounceMs;
  #minLength;
  #onScan;

  constructor({ onScan, debounceMs = 100, minLength = 3 } = {}) {
    this.#onScan = onScan;
    this.#debounceMs = debounceMs;
    this.#minLength = minLength;
    document.addEventListener('keydown', this.#handleKeyDown.bind(this));
  }

  #handleKeyDown(e) {
    // Ignore modifier-only keys and function keys
    if (
      e.ctrlKey || e.altKey || e.metaKey ||
      e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta' ||
      e.key === 'Shift' || e.key === 'CapsLock' ||
      e.key.startsWith('F') && e.key.length <= 3 ||
      e.key === 'Tab' || e.key === 'Escape' ||
      e.key === 'ArrowUp' || e.key === 'ArrowDown' ||
      e.key === 'ArrowLeft' || e.key === 'ArrowRight'
    ) {
      return;
    }

    // Enter key → finalize immediately (scanner terminator)
    if (e.key === 'Enter') {
      e.preventDefault();
      this.#finalize();
      return;
    }

    // Printable character → push to buffer and reset debounce timer
    if (e.key.length === 1) {
      this.#buffer.push(e.key);
      this.#resetTimer();
    }
  }

  #resetTimer() {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#finalize(), this.#debounceMs);
  }

  #finalize() {
    clearTimeout(this.#timer);
    this.#timer = null;

    const barcode = this.#buffer.join('').trim();
    this.#buffer = [];

    if (barcode.length >= this.#minLength) {
      this.#onScan(barcode);
    }
  }
}

// ---------------------------------------------------------------------------
// ScanHistory — persists up to 10 scans in localStorage, newest-first
// ---------------------------------------------------------------------------
class ScanHistory {
  static #KEY = 'barcode-scanner-history';
  static #MAX = 10;

  add(barcode) {
    const history = this.getAll();
    history.unshift({ barcode, time: Date.now() });
    if (history.length > ScanHistory.#MAX) {
      history.length = ScanHistory.#MAX;
    }
    localStorage.setItem(ScanHistory.#KEY, JSON.stringify(history));
  }

  clear() {
    localStorage.removeItem(ScanHistory.#KEY);
  }

  getAll() {
    try {
      return JSON.parse(localStorage.getItem(ScanHistory.#KEY)) || [];
    } catch {
      return [];
    }
  }
}

// ---------------------------------------------------------------------------
// UI — renders scan result, history list, and status indicator
// ---------------------------------------------------------------------------
class UI {
  constructor() {
    this.heroBarcodeEl = document.getElementById('hero-barcode');
    this.heroMetaEl = document.getElementById('hero-meta');
    this.heroCardEl = document.getElementById('hero-card');
    this.statusBadgeEl = document.getElementById('status-badge');
    this.historyListEl = document.getElementById('history-list');
    this.totalBadgeEl = document.getElementById('total-badge');
    this.pulseContainerEl = document.getElementById('pulse-container');
  }

  showScan(barcode, history) {
    // Hero card — textContent is XSS-safe
    this.heroBarcodeEl.textContent = barcode;
    this.heroMetaEl.textContent = this.#formatTime(Date.now());
    this.heroCardEl.classList.add('hero-card--active');

    // Status
    this.statusBadgeEl.textContent = 'Scanned';
    this.statusBadgeEl.classList.add('status-badge--active');

    // Pulse animation
    this.#triggerPulse();

    // History
    this.#renderHistory(history);

    // Reset status after a moment
    setTimeout(() => {
      this.statusBadgeEl.textContent = 'Ready';
      this.statusBadgeEl.classList.remove('status-badge--active');
    }, 1500);
  }

  #triggerPulse() {
    this.pulseContainerEl.classList.remove('pulse--active');
    // Force reflow so re-adding the class restarts the animation
    void this.pulseContainerEl.offsetWidth;
    this.pulseContainerEl.classList.add('pulse--active');
  }

  #renderHistory(history) {
    this.totalBadgeEl.textContent = `Total: ${history.length}`;

    if (history.length === 0) {
      this.historyListEl.innerHTML = '<li class="history-empty">No scans yet</li>';
      return;
    }

    this.historyListEl.innerHTML = '';
    history.forEach((entry, index) => {
      const li = document.createElement('li');
      li.className = 'history-item' + (index === 0 ? ' history-item--latest' : '');

      const barcodeSpan = document.createElement('span');
      barcodeSpan.className = 'history-barcode';
      barcodeSpan.textContent = entry.barcode; // XSS-safe

      const timeSpan = document.createElement('span');
      timeSpan.className = 'history-time';
      timeSpan.textContent = this.#formatTime(entry.time);

      li.appendChild(barcodeSpan);
      li.appendChild(timeSpan);
      this.historyListEl.appendChild(li);
    });
  }

  #formatTime(ts) {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  init(history) {
    this.#renderHistory(history);
  }
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------
(function init() {
  const history = new ScanHistory();
  const ui = new UI();

  ui.init(history.getAll());

  new BarcodeScanner({
    onScan(barcode) {
      history.add(barcode);
      ui.showScan(barcode, history.getAll());
    },
  });

  document.getElementById('clear-btn').addEventListener('click', () => {
    history.clear();
    document.getElementById('hero-barcode').textContent = '—';
    document.getElementById('hero-meta').textContent = '';
    document.getElementById('hero-card').classList.remove('hero-card--active');
    ui.init(history.getAll());
  });

  // Register service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('/sw.js')
      .catch((err) => console.warn('SW registration failed:', err));
  }
})();
