// ULTRA+ Server-Side Temporary Advertising Campaign Store
// Persists campaign state, individual unit toggles, and TMDB compliance hold in .data/.
// Live advertising starts DISABLED under a precautionary compliance hold until an admin
// explicitly completes review and authorizes activation.
// Hard-stops automatically on/after March 27, 2027 (UTC) regardless of stored flags.

import fs from 'fs';
import path from 'path';
import {
  ComplianceResolutionRecord,
  DEFAULT_ENABLED_AD_UNITS,
  TEMPORARY_AD_SCHEDULE,
  TEMPORARY_AD_SCRIPT_ORIGIN,
  TemporaryAdEvaluation,
  TemporaryAdRuntimeConfig,
  TemporaryAdUnitId,
  TemporaryAdUnitToggleMap,
  evaluateTemporaryAdCampaign,
  getAdUnitById,
  normalizeEnabledUnits
} from '../../src/config/temporaryAdCampaign';

export interface PersistedAdCampaignConfig {
  campaignId: string;
  enabled: boolean;
  enabledUnits: TemporaryAdUnitToggleMap;
  allowLiveDuringInternalTest: boolean;
  complianceSuspended: boolean;
  complianceSuspensionReason: string | null;
  complianceSuspendedAt: string | null;
  complianceSuspendedBy: string | null;
  lastComplianceResolution: ComplianceResolutionRecord | null;
  endedPermanentlyAt?: string;
  updatedAt: string;
  updatedBy: string;
}

const DATA_DIR = path.join(process.cwd(), '.data');
const CONFIG_FILE = path.join(DATA_DIR, 'temporary_ad_campaign_config.json');
const DEFAULT_COMPLIANCE_HOLD_REASON =
  'Awaiting TMDB non-commercial licensing review and explicit administrator authorization before activating live advertisements.';

class TemporaryAdCampaignStore {
  private config: PersistedAdCampaignConfig;

  constructor() {
    this.config = this.load();
  }

  private defaultConfig(): PersistedAdCampaignConfig {
    const nowIso = new Date().toISOString();
    return {
      campaignId: TEMPORARY_AD_SCHEDULE.campaignId,
      enabled: false,
      enabledUnits: { ...DEFAULT_ENABLED_AD_UNITS },
      allowLiveDuringInternalTest: false,
      complianceSuspended: true,
      complianceSuspensionReason: DEFAULT_COMPLIANCE_HOLD_REASON,
      complianceSuspendedAt: nowIso,
      complianceSuspendedBy: 'system_compliance_default',
      lastComplianceResolution: null,
      updatedAt: nowIso,
      updatedBy: 'system_compliance_default'
    };
  }

  private load(): PersistedAdCampaignConfig {
    try {
      if (!fs.existsSync(CONFIG_FILE)) {
        return this.defaultConfig();
      }
      const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && typeof parsed.enabled === 'boolean') {
        const complianceSuspended =
          typeof parsed.complianceSuspended === 'boolean' ? parsed.complianceSuspended : true;
        const lastRes =
          parsed.lastComplianceResolution &&
          typeof parsed.lastComplianceResolution === 'object' &&
          typeof parsed.lastComplianceResolution.resolvedAt === 'string' &&
          typeof parsed.lastComplianceResolution.resolvedBy === 'string' &&
          typeof parsed.lastComplianceResolution.confirmationNote === 'string'
            ? {
                resolvedAt: parsed.lastComplianceResolution.resolvedAt,
                resolvedBy: parsed.lastComplianceResolution.resolvedBy,
                confirmationNote: parsed.lastComplianceResolution.confirmationNote,
                writtenPermissionConfirmed: Boolean(
                  parsed.lastComplianceResolution.writtenPermissionConfirmed
                )
              }
            : null;

        return {
          campaignId: TEMPORARY_AD_SCHEDULE.campaignId,
          enabled: complianceSuspended ? false : parsed.enabled,
          enabledUnits: normalizeEnabledUnits(parsed.enabledUnits),
          allowLiveDuringInternalTest: complianceSuspended
            ? false
            : Boolean(parsed.allowLiveDuringInternalTest),
          complianceSuspended,
          complianceSuspensionReason:
            typeof parsed.complianceSuspensionReason === 'string'
              ? parsed.complianceSuspensionReason
              : complianceSuspended
                ? DEFAULT_COMPLIANCE_HOLD_REASON
                : null,
          complianceSuspendedAt:
            typeof parsed.complianceSuspendedAt === 'string' ? parsed.complianceSuspendedAt : null,
          complianceSuspendedBy:
            typeof parsed.complianceSuspendedBy === 'string' ? parsed.complianceSuspendedBy : null,
          lastComplianceResolution: lastRes,
          endedPermanentlyAt:
            typeof parsed.endedPermanentlyAt === 'string' ? parsed.endedPermanentlyAt : undefined,
          updatedAt:
            typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
          updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : 'system'
        };
      }
    } catch {
      // Safe fallback to compliance-first defaults; never crash the server
    }
    return this.defaultConfig();
  }

  private persist(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(this.config, null, 2), 'utf-8');
    } catch {
      // Non-fatal persistence error
    }
  }

  private getConfiguredProvider(): { configured: boolean; name: string | null } {
    // The three supplied iframe units from bancadeltempoidea.org are configured directly in code.
    return {
      configured: true,
      name: TEMPORARY_AD_SCRIPT_ORIGIN.replace(/^https?:\/\//, '')
    };
  }

  private getRuntimeConfig(evaluationDate: Date): TemporaryAdRuntimeConfig {
    const provider = this.getConfiguredProvider();
    const evalCheck = evaluateTemporaryAdCampaign(evaluationDate, {
      enabled: this.config.complianceSuspended ? false : this.config.enabled,
      enabledUnits: this.config.enabledUnits,
      allowLiveDuringInternalTest: this.config.complianceSuspended
        ? false
        : this.config.allowLiveDuringInternalTest,
      providerConfigured: provider.configured,
      providerName: provider.name,
      complianceSuspended: this.config.complianceSuspended,
      complianceSuspensionReason: this.config.complianceSuspensionReason,
      complianceSuspendedAt: this.config.complianceSuspendedAt,
      complianceSuspendedBy: this.config.complianceSuspendedBy,
      lastComplianceResolution: this.config.lastComplianceResolution
    });

    // Permanently stamp campaign shutdown once March 27, 2027 (UTC) is reached
    if (evalCheck.isEnded && (this.config.enabled || this.config.allowLiveDuringInternalTest || !this.config.endedPermanentlyAt)) {
      this.config = {
        ...this.config,
        enabled: false,
        allowLiveDuringInternalTest: false,
        endedPermanentlyAt: this.config.endedPermanentlyAt || evaluationDate.toISOString(),
        updatedAt: evaluationDate.toISOString(),
        updatedBy: 'system_auto_shutdown'
      };
      this.persist();
    }

    return {
      enabled: evalCheck.isEnded || this.config.complianceSuspended ? false : this.config.enabled,
      enabledUnits: { ...this.config.enabledUnits },
      allowLiveDuringInternalTest:
        evalCheck.isEnded || this.config.complianceSuspended
          ? false
          : this.config.allowLiveDuringInternalTest,
      providerConfigured: provider.configured,
      providerName: provider.name,
      complianceSuspended: this.config.complianceSuspended,
      complianceSuspensionReason: this.config.complianceSuspensionReason,
      complianceSuspendedAt: this.config.complianceSuspendedAt,
      complianceSuspendedBy: this.config.complianceSuspendedBy,
      lastComplianceResolution: this.config.lastComplianceResolution,
      updatedAt: this.config.updatedAt,
      updatedBy: this.config.updatedBy
    };
  }

  getPublicStatus(now: Date = new Date()): TemporaryAdEvaluation {
    const runtime = this.getRuntimeConfig(now);
    return evaluateTemporaryAdCampaign(now, runtime, { isAdmin: false });
  }

  getAdminStatus(now: Date = new Date()): {
    evaluation: TemporaryAdEvaluation;
    config: PersistedAdCampaignConfig;
    providerConfigurationRequired: boolean;
  } {
    const runtime = this.getRuntimeConfig(now);
    const evaluation = evaluateTemporaryAdCampaign(now, runtime, { isAdmin: true });
    return {
      evaluation,
      config: { ...this.config, enabledUnits: { ...this.config.enabledUnits } },
      providerConfigurationRequired: !runtime.providerConfigured
    };
  }

  /**
   * Server-enforced gate for /api/ads/sandbox/:unitId.
   * Refuses to deliver third-party ad scripts whenever compliance hold, admin disable,
   * individual unit disable, holiday exclusion, internal test window, or end date applies.
   */
  canServeSandboxUnit(unitId: string, now: Date = new Date()): boolean {
    const unit = getAdUnitById(unitId);
    if (!unit) return false;
    const status = this.getPublicStatus(now);
    if (status.complianceSuspended || status.isEnded || status.isHolidayPaused) return false;
    if (!status.canServeLiveUnits) return false;
    return status.enabledUnits[unit.id] === true;
  }

  setEnabled(
    enabled: boolean,
    adminEmail: string,
    now: Date = new Date()
  ): {
    evaluation: TemporaryAdEvaluation;
    config: PersistedAdCampaignConfig;
    rejectedCode?: 'COMPLIANCE_SUSPENDED' | 'CAMPAIGN_ENDED';
    rejectedReason?: string;
  } {
    const currentStatus = this.getPublicStatus(now);

    if (enabled && currentStatus.complianceSuspended) {
      return {
        evaluation: this.getAdminStatus(now).evaluation,
        config: { ...this.config, enabledUnits: { ...this.config.enabledUnits } },
        rejectedCode: 'COMPLIANCE_SUSPENDED',
        rejectedReason:
          'Campaign is currently disabled under a TMDB licensing/compliance hold. Complete the review and use the explicit authorization workflow to lift the hold first.'
      };
    }

    if (enabled && currentStatus.isEnded) {
      return {
        evaluation: this.getAdminStatus(now).evaluation,
        config: { ...this.config, enabledUnits: { ...this.config.enabledUnits } },
        rejectedCode: 'CAMPAIGN_ENDED',
        rejectedReason: `Campaign ended on ${TEMPORARY_AD_SCHEDULE.endDate} (UTC) and cannot be re-enabled.`
      };
    }

    this.config = {
      ...this.config,
      enabled,
      updatedAt: now.toISOString(),
      updatedBy: adminEmail
    };
    this.persist();

    const updated = this.getAdminStatus(now);
    return {
      evaluation: updated.evaluation,
      config: updated.config
    };
  }

  setUnitEnabled(
    unitId: TemporaryAdUnitId,
    enabled: boolean,
    adminEmail: string,
    now: Date = new Date()
  ): {
    evaluation: TemporaryAdEvaluation;
    config: PersistedAdCampaignConfig;
  } {
    this.config = {
      ...this.config,
      enabledUnits: {
        ...this.config.enabledUnits,
        [unitId]: enabled
      },
      updatedAt: now.toISOString(),
      updatedBy: adminEmail
    };
    this.persist();

    const updated = this.getAdminStatus(now);
    return {
      evaluation: updated.evaluation,
      config: updated.config
    };
  }

  /**
   * Temporary Dec 21 test-day toggle allowing live sandboxed ad delivery before the Dec 22 public rollout.
   * Strictly blocked while a compliance hold is active or after the campaign has ended.
   */
  setAllowLiveDuringInternalTest(
    allow: boolean,
    adminEmail: string,
    now: Date = new Date()
  ): {
    evaluation: TemporaryAdEvaluation;
    config: PersistedAdCampaignConfig;
    rejectedCode?: 'COMPLIANCE_SUSPENDED' | 'CAMPAIGN_ENDED';
    rejectedReason?: string;
  } {
    const currentStatus = this.getPublicStatus(now);

    if (allow && currentStatus.complianceSuspended) {
      return {
        evaluation: this.getAdminStatus(now).evaluation,
        config: { ...this.config, enabledUnits: { ...this.config.enabledUnits } },
        rejectedCode: 'COMPLIANCE_SUSPENDED',
        rejectedReason:
          'Lift the TMDB compliance hold first before enabling live test serving for December 21.'
      };
    }

    if (allow && currentStatus.isEnded) {
      return {
        evaluation: this.getAdminStatus(now).evaluation,
        config: { ...this.config, enabledUnits: { ...this.config.enabledUnits } },
        rejectedCode: 'CAMPAIGN_ENDED',
        rejectedReason: `Campaign ended on ${TEMPORARY_AD_SCHEDULE.endDate} (UTC).`
      };
    }

    this.config = {
      ...this.config,
      allowLiveDuringInternalTest: allow,
      updatedAt: now.toISOString(),
      updatedBy: adminEmail
    };
    this.persist();

    const updated = this.getAdminStatus(now);
    return {
      evaluation: updated.evaluation,
      config: updated.config
    };
  }

  /**
   * Emergency TMDB / licensing compliance kill switch.
   * Immediately disables all three ad units, persists across restarts, and blocks automatic restart.
   */
  activateComplianceSuspension(
    reason: string,
    adminEmail: string,
    now: Date = new Date()
  ): {
    evaluation: TemporaryAdEvaluation;
    config: PersistedAdCampaignConfig;
  } {
    const cleanReason = reason.trim().slice(0, 500);
    const nowIso = now.toISOString();

    this.config = {
      ...this.config,
      enabled: false,
      allowLiveDuringInternalTest: false,
      complianceSuspended: true,
      complianceSuspensionReason: cleanReason,
      complianceSuspendedAt: nowIso,
      complianceSuspendedBy: adminEmail,
      updatedAt: nowIso,
      updatedBy: adminEmail
    };
    this.persist();

    const updated = this.getAdminStatus(now);
    return {
      evaluation: updated.evaluation,
      config: updated.config
    };
  }

  /**
   * Explicit manual authorization required before lifting a compliance hold.
   * Does NOT restart advertising automatically unless enableImmediately is explicitly checked.
   */
  authorizeComplianceResume(
    payload: {
      writtenPermissionConfirmed: boolean;
      confirmationNote: string;
      enableImmediately?: boolean;
    },
    adminEmail: string,
    now: Date = new Date()
  ): {
    evaluation: TemporaryAdEvaluation;
    config: PersistedAdCampaignConfig;
    rejectedCode?: 'INVALID_AUTHORIZATION' | 'NOT_SUSPENDED' | 'CAMPAIGN_ENDED';
    rejectedReason?: string;
  } {
    const currentStatus = this.getPublicStatus(now);
    if (!currentStatus.complianceSuspended) {
      return {
        evaluation: this.getAdminStatus(now).evaluation,
        config: { ...this.config, enabledUnits: { ...this.config.enabledUnits } },
        rejectedCode: 'NOT_SUSPENDED',
        rejectedReason: 'No active compliance hold to lift.'
      };
    }

    if (currentStatus.isEnded) {
      return {
        evaluation: this.getAdminStatus(now).evaluation,
        config: { ...this.config, enabledUnits: { ...this.config.enabledUnits } },
        rejectedCode: 'CAMPAIGN_ENDED',
        rejectedReason: `Campaign ended on ${TEMPORARY_AD_SCHEDULE.endDate} (UTC) and cannot be resumed.`
      };
    }

    const note = (payload.confirmationNote || '').trim();
    if (!payload.writtenPermissionConfirmed || note.length < 10) {
      return {
        evaluation: this.getAdminStatus(now).evaluation,
        config: { ...this.config, enabledUnits: { ...this.config.enabledUnits } },
        rejectedCode: 'INVALID_AUTHORIZATION',
        rejectedReason:
          'Explicit review confirmation and a resolution note (minimum 10 characters) are required before lifting the compliance hold.'
      };
    }

    const nowIso = now.toISOString();
    this.config = {
      ...this.config,
      enabled: Boolean(payload.enableImmediately),
      complianceSuspended: false,
      complianceSuspensionReason: null,
      complianceSuspendedAt: null,
      complianceSuspendedBy: null,
      lastComplianceResolution: {
        resolvedAt: nowIso,
        resolvedBy: adminEmail,
        confirmationNote: note.slice(0, 500),
        writtenPermissionConfirmed: true
      },
      updatedAt: nowIso,
      updatedBy: adminEmail
    };
    this.persist();

    const updated = this.getAdminStatus(now);
    return {
      evaluation: updated.evaluation,
      config: updated.config
    };
  }
}

export const temporaryAdCampaignStore = new TemporaryAdCampaignStore();
