/**
 * Multi-Tenant Isolation & Strict Auth Gate Engine.
 * Super Admin: abdelrahmanelsobehi@gmail.com
 * Ensures complete data/namespace isolation between `proj_bac_2027` and external SaaS clients.
 */
export const SUPER_ADMIN_EMAIL = 'abdelrahmanelsobehi@gmail.com';

export const ROLES = {
  SUPER_ADMIN: {
    id: 'SUPER_ADMIN',
    labelAr: 'المدير الأعلى للمنصة (Super Admin)',
    permissions: ['*'],
  },
  TENANT_ADMIN: {
    id: 'TENANT_ADMIN',
    labelAr: 'مدير المؤسسة / المستأجر',
    permissions: ['tenant:read', 'tenant:write', 'content:create', 'content:approve', 'publish:trigger', 'analytics:read'],
  },
  PRODUCER: {
    id: 'PRODUCER',
    labelAr: 'مكتب الإنتاج والمونتاج',
    permissions: ['tenant:read', 'content:create', 'media:upload', 'analytics:read'],
  },
  REVIEWER: {
    id: 'REVIEWER',
    labelAr: 'مراجع الجودة والمنهج',
    permissions: ['tenant:read', 'content:review', 'analytics:read'],
  },
};

export const DEFAULT_TENANTS = [
  {
    tenantId: 'proj_bac_2027',
    nameAr: 'قطاع المنهج والمحتوى — البرمجة والذكاء الاصطناعي (تانية بكالوريا 2027)',
    nameEn: 'Eng. Abdelrahman Elsobehi — Grade 11 Baccalaureate 2027',
    ownerEmail: SUPER_ADMIN_EMAIL,
    plan: 'FOUNDER_ENTERPRISE',
    status: 'ACTIVE',
    timezone: 'Africa/Cairo',
    driveRootFolderId: '1JLRm7HD54l6vsP4RsGhQgUivv2st7KDt',
    hqSpreadsheetId: '1XCzX3MBxTTMiJ_95HVuztIEzTjbIOiqqf1NHrKJWHys',
    platforms: ['youtube', 'facebook', 'instagram', 'tiktok'],
    brandRules: {
      enforceSingleMeemBarmaja: true,
      requiredClosing: 'البرمجة في أمان مع المهندس عبدالرحمن',
      forbiddenClosingSuffix: 'الصبيحي',
      requirePinnedComment: true,
      requireThumbDriveId: true,
    },
    executionMode: 'HUMAN_CONFIRM', // 'HUMAN_CONFIRM' | 'CONDITIONAL_AUTOPILOT'
  },
  {
    tenantId: 'proj_edtech_app',
    nameAr: 'مشروع التطبيق التعليمي التفاعلي الجديد',
    nameEn: 'Next-Gen EdTech SaaS Workspace',
    ownerEmail: SUPER_ADMIN_EMAIL,
    plan: 'SAAS_PRO',
    status: 'PLANNED',
    timezone: 'Africa/Cairo',
    driveRootFolderId: '',
    hqSpreadsheetId: '',
    platforms: ['youtube', 'instagram', 'tiktok'],
    brandRules: {
      enforceSingleMeemBarmaja: true,
      requiredClosing: 'البرمجة في أمان مع المهندس عبدالرحمن',
      forbiddenClosingSuffix: 'الصبيحي',
      requirePinnedComment: true,
      requireThumbDriveId: true,
    },
    executionMode: 'HUMAN_CONFIRM',
  },
];

export class MemoryKVStore {
  constructor() {
    this.map = new Map();
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
}

export class MultiTenantAuthManager {
  constructor({ storage = null, initialTenants = DEFAULT_TENANTS } = {}) {
    this.storage = storage || (typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : new MemoryKVStore());
    this.tenantsKey = 'elsobehi_erp_v2::system::tenants';
    this.sessionKey = 'elsobehi_erp_v2::system::session';

    const existing = this._readJson(this.tenantsKey, null);
    if (!existing || !Array.isArray(existing) || existing.length === 0) {
      this._writeJson(this.tenantsKey, initialTenants);
    }
  }

  _readJson(key, fallback) {
    try {
      const raw = this.storage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  _writeJson(key, val) {
    this.storage.setItem(key, JSON.stringify(val));
  }

  listTenants(session = this.getSession()) {
    const all = this._readJson(this.tenantsKey, DEFAULT_TENANTS);
    if (!session) return [];
    if (session.role === 'SUPER_ADMIN') return all;
    return all.filter((t) => t.tenantId === session.allowedTenantId || t.ownerEmail.toLowerCase() === session.email.toLowerCase());
  }

  authenticate({ email, role = null, tenantId = 'proj_bac_2027', memberRegistry = [] } = {}) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      return { ok: false, code: 'E_INVALID_EMAIL', error: 'يرجى إدخال بريد إلكتروني صحيح للتوثيق.' };
    }

    const isSuperAdmin = normalizedEmail === SUPER_ADMIN_EMAIL;
    let assignedRole = isSuperAdmin ? 'SUPER_ADMIN' : null;
    let allowedTenantId = tenantId;

    if (!isSuperAdmin) {
      const allTenants = this._readJson(this.tenantsKey, DEFAULT_TENANTS);
      const ownedTenant = allTenants.find((t) => String(t.ownerEmail || '').toLowerCase() === normalizedEmail);
      const memberMatch = memberRegistry.find((m) => String(m.email || '').toLowerCase() === normalizedEmail);

      if (ownedTenant) {
        assignedRole = 'TENANT_ADMIN';
        allowedTenantId = ownedTenant.tenantId;
      } else if (memberMatch) {
        assignedRole = memberMatch.role || 'PRODUCER';
        allowedTenantId = memberMatch.tenantId;
      } else {
        return {
          ok: false,
          code: 'E_AUTH_DENIED',
          error: `غير مصرح للبريد (${normalizedEmail}) بالدخول. البوابة مقصورة على المدير الأعلى (${SUPER_ADMIN_EMAIL}) أو المستأجرين المسجلين.`,
        };
      }
    } else if (role && ROLES[role]) {
      assignedRole = role;
    }

    const session = {
      email: normalizedEmail,
      role: assignedRole,
      activeTenantId: allowedTenantId,
      allowedTenantId: isSuperAdmin ? '*' : allowedTenantId,
      authenticatedAt: new Date().toISOString(),
    };

    this._writeJson(this.sessionKey, session);
    return { ok: true, session };
  }

  getSession() {
    return this._readJson(this.sessionKey, null);
  }

  logout() {
    this.storage.removeItem(this.sessionKey);
  }

  hasPermission(permission, session = this.getSession()) {
    if (!session) return false;
    const roleDef = ROLES[session.role];
    if (!roleDef) return false;
    if (roleDef.permissions.includes('*')) return true;
    return roleDef.permissions.includes(permission);
  }

  switchTenant(targetTenantId, session = this.getSession()) {
    if (!session) {
      throw new Error('E_UNAUTHENTICATED: يجب تسجيل الدخول أولاً');
    }
    const visible = this.listTenants(session);
    const found = visible.find((t) => t.tenantId === targetTenantId);
    if (!found) {
      throw new Error(`E_TENANT_ISOLATION_VIOLATION: غير مصرح بالوصول لبيانات المستأجر (${targetTenantId})`);
    }
    const updated = { ...session, activeTenantId: targetTenantId };
    this._writeJson(this.sessionKey, updated);
    return found;
  }

  getActiveTenant(session = this.getSession()) {
    if (!session) return null;
    const visible = this.listTenants(session);
    return visible.find((t) => t.tenantId === session.activeTenantId) || visible[0] || null;
  }

  createTenant(spec, session = this.getSession()) {
    if (!session || session.role !== 'SUPER_ADMIN') {
      throw new Error('E_FORBIDDEN: إنشاء مستأجر SaaS جديد متاح فقط لـ Super Admin');
    }
    const tenantId = String(spec?.tenantId || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const nameAr = String(spec?.nameAr || '').trim();
    const ownerEmail = String(spec?.ownerEmail || '').trim().toLowerCase();
    if (!tenantId || !nameAr || !ownerEmail.includes('@')) {
      throw new Error('E_INVALID_TENANT_SPEC: بيانات المستأجر غير مكتملة (tenantId, nameAr, ownerEmail)');
    }

    const all = this._readJson(this.tenantsKey, DEFAULT_TENANTS);
    if (all.some((t) => t.tenantId === tenantId)) {
      throw new Error(`E_DUPLICATE_TENANT: المستأجر ${tenantId} مسجل مسبقاً`);
    }

    const created = {
      tenantId,
      nameAr,
      nameEn: String(spec.nameEn || nameAr).trim(),
      ownerEmail,
      plan: spec.plan || 'SAAS_GROWTH',
      status: spec.status || 'ACTIVE',
      timezone: spec.timezone || 'Africa/Cairo',
      driveRootFolderId: String(spec.driveRootFolderId || '').trim(),
      hqSpreadsheetId: String(spec.hqSpreadsheetId || '').trim(),
      platforms: Array.isArray(spec.platforms) ? spec.platforms : ['youtube', 'facebook', 'instagram', 'tiktok'],
      brandRules: {
        enforceSingleMeemBarmaja: Boolean(spec.brandRules?.enforceSingleMeemBarmaja ?? false),
        requiredClosing: String(spec.brandRules?.requiredClosing ?? '').trim(),
        forbiddenClosingSuffix: String(spec.brandRules?.forbiddenClosingSuffix ?? '').trim(),
        requirePinnedComment: Boolean(spec.brandRules?.requirePinnedComment ?? true),
        requireThumbDriveId: Boolean(spec.brandRules?.requireThumbDriveId ?? true),
      },
      executionMode: spec.executionMode === 'CONDITIONAL_AUTOPILOT' ? 'CONDITIONAL_AUTOPILOT' : 'HUMAN_CONFIRM',
    };

    all.push(created);
    this._writeJson(this.tenantsKey, all);
    return created;
  }

  updateTenantExecutionMode(tenantId, mode, session = this.getSession()) {
    if (!this.hasPermission('content:approve', session)) {
      throw new Error('E_FORBIDDEN: تغيير وضع التشغيل يتطلب صلاحية اعتماد');
    }
    if (!['HUMAN_CONFIRM', 'CONDITIONAL_AUTOPILOT'].includes(mode)) {
      throw new Error(`Invalid executionMode: ${mode}`);
    }
    const all = this._readJson(this.tenantsKey, DEFAULT_TENANTS);
    const idx = all.findIndex((t) => t.tenantId === tenantId);
    if (idx === -1) throw new Error(`Tenant not found: ${tenantId}`);
    if (session.role !== 'SUPER_ADMIN' && session.allowedTenantId !== tenantId) {
      throw new Error('E_TENANT_ISOLATION_VIOLATION');
    }
    all[idx] = { ...all[idx], executionMode: mode };
    this._writeJson(this.tenantsKey, all);
    return all[idx];
  }

  /**
   * Strict tenant-scoped collection access.
   * Ensures Tenant A can NEVER read or overwrite Tenant B's records.
   */
  readTenantCollection(collectionName, fallback = [], session = this.getSession()) {
    const active = this.getActiveTenant(session);
    if (!active) throw new Error('E_NO_ACTIVE_TENANT');
    const key = `elsobehi_erp_v2::tenant::${active.tenantId}::${collectionName}`;
    return this._readJson(key, fallback);
  }

  writeTenantCollection(collectionName, data, session = this.getSession()) {
    const active = this.getActiveTenant(session);
    if (!active) throw new Error('E_NO_ACTIVE_TENANT');
    const key = `elsobehi_erp_v2::tenant::${active.tenantId}::${collectionName}`;
    this._writeJson(key, data);
    return true;
  }
}
