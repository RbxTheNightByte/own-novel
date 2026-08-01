class SaveSystem {
  constructor() {
    this.runKey = 'thresholds.save.run.v1';
    this.settingsKey = 'thresholds.settings.v1';
  }
  loadSettings() {
    try {
      return Object.assign({}, DEFAULT_SETTINGS, JSON.parse(localStorage.getItem(this.settingsKey) || '{}'));
    } catch (_) {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
  }
  saveSettings(settings) {
    localStorage.setItem(this.settingsKey, JSON.stringify(settings));
  }
  hasRun() { return !!localStorage.getItem(this.runKey); }
  loadRun() {
    try { return JSON.parse(localStorage.getItem(this.runKey)); } catch (_) { return null; }
  }
  saveRun(data) {
    const compact = Object.assign({}, data, { savedAt: Date.now() });
    localStorage.setItem(this.runKey, JSON.stringify(compact));
  }
  clearRun() { localStorage.removeItem(this.runKey); }
}
