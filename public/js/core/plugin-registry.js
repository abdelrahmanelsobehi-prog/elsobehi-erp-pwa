/**
 * Modular SaaS Plugin Registry — Zero-Regression Architecture.
 * Isolates every feature/platform module behind strict error boundaries so adding
 * or updating a module can NEVER crash core navigation or sibling modules.
 */
export class PluginRegistry {
  constructor() {
    this.plugins = new Map();
    this.eventLog = [];
  }

  register(manifest) {
    if (!manifest || typeof manifest !== 'object') {
      throw new Error('Plugin manifest must be an object');
    }
    const id = String(manifest.id || '').trim();
    const name = String(manifest.name || '').trim();
    const version = String(manifest.version || '1.0.0').trim();
    if (!id || !name) {
      throw new Error('Plugin manifest requires non-empty id and name');
    }
    if (this.plugins.has(id)) {
      throw new Error(`Duplicate plugin id: ${id}`);
    }

    const entry = {
      id,
      name,
      version,
      category: manifest.category || 'core',
      enabled: manifest.enabled !== false,
      status: manifest.enabled === false ? 'DISABLED' : 'REGISTERED',
      lastError: null,
      capabilities: Array.isArray(manifest.capabilities) ? [...manifest.capabilities] : [],
      init: typeof manifest.init === 'function' ? manifest.init : null,
      handlers: manifest.handlers && typeof manifest.handlers === 'object' ? { ...manifest.handlers } : {},
    };

    this.plugins.set(id, entry);
    return entry;
  }

  async activateAll(context = {}) {
    const report = [];
    for (const plugin of this.plugins.values()) {
      if (!plugin.enabled) {
        plugin.status = 'DISABLED';
        report.push({ id: plugin.id, status: plugin.status });
        continue;
      }
      try {
        if (plugin.init) {
          await plugin.init(context);
        }
        plugin.status = 'ACTIVE';
        plugin.lastError = null;
      } catch (err) {
        plugin.status = 'ISOLATED_FAULT';
        plugin.lastError = err?.message || String(err);
        this.eventLog.push({
          at: new Date().toISOString(),
          pluginId: plugin.id,
          type: 'ACTIVATION_FAULT_ISOLATED',
          error: plugin.lastError,
        });
      }
      report.push({ id: plugin.id, status: plugin.status, error: plugin.lastError });
    }
    return report;
  }

  async invoke(pluginId, actionName, payload = {}) {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      return { ok: false, isolated: true, error: `Plugin not found: ${pluginId}` };
    }
    if (!plugin.enabled || plugin.status === 'DISABLED') {
      return { ok: false, isolated: true, error: `Plugin disabled: ${pluginId}` };
    }
    const fn = plugin.handlers?.[actionName];
    if (typeof fn !== 'function') {
      return { ok: false, isolated: true, error: `Action ${actionName} not supported by ${pluginId}` };
    }
    try {
      const data = await fn(payload);
      return { ok: true, data };
    } catch (err) {
      plugin.lastError = err?.message || String(err);
      this.eventLog.push({
        at: new Date().toISOString(),
        pluginId,
        actionName,
        type: 'RUNTIME_FAULT_ISOLATED',
        error: plugin.lastError,
      });
      return { ok: false, isolated: true, error: plugin.lastError };
    }
  }

  setPluginEnabled(pluginId, enabled) {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) throw new Error(`Plugin not found: ${pluginId}`);
    plugin.enabled = Boolean(enabled);
    plugin.status = plugin.enabled ? 'ACTIVE' : 'DISABLED';
    return { id: plugin.id, enabled: plugin.enabled, status: plugin.status };
  }

  listManifest() {
    return Array.from(this.plugins.values()).map((p) => ({
      id: p.id,
      name: p.name,
      version: p.version,
      category: p.category,
      enabled: p.enabled,
      status: p.status,
      capabilities: p.capabilities,
      lastError: p.lastError,
    }));
  }
}
