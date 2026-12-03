// ULTRA+ Server Legal, Compliance, & Copyright Store
// Manages versioned policies, copyright intake notices, and compliance records

export interface CopyrightNotice {
  id: string;
  claimantName: string;
  claimantEmail: string;
  organization?: string;
  copyrightedWork: string;
  infringingUrls: string[];
  explanation: string;
  ownershipStatement: boolean;
  accuracyStatement: boolean;
  signature: string;
  status: 'pending' | 'under_review' | 'reference_disabled' | 'rejected_insufficient_info' | 'resolved';
  adminNotes?: string;
  actionTaken?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LegalConfig {
  termsVersion: string;
  privacyVersion: string;
  copyrightPolicyVersion: string;
  acceptableUseVersion: string;
  transparencyVersion: string;
  effectiveDate: string;
  lastUpdated: string;
  jurisdiction: string;
  contacts: {
    legalEmail: string;
    copyrightEmail: string;
    securityEmail: string;
    supportEmail: string;
  };
  policyChangelog: Array<{
    version: string;
    date: string;
    summary: string;
  }>;
}

class LegalStore {
  private notices: CopyrightNotice[] = [];
  private config: LegalConfig = {
    termsVersion: 'December 2026 Edition (3.0.0-scheduled)',
    privacyVersion: '2.4.0',
    copyrightPolicyVersion: '2.2.0',
    acceptableUseVersion: '2.1.0',
    transparencyVersion: '2.2.0',
    effectiveDate: 'December 2026 — exact date subject to confirmation',
    lastUpdated: 'December 2026 Preparation Release',
    jurisdiction: 'Pending formal corporate domicile confirmation (see Legal & Licensing Review Register; mandatory consumer & data rights preserved)',
    contacts: {
      legalEmail: 'ultraglitchsupport@gmail.com',
      copyrightEmail: 'ultraglitchsupport@gmail.com',
      securityEmail: 'ultraglitchsupport@gmail.com',
      supportEmail: 'ultraglitchsupport@gmail.com'
    },
    policyChangelog: [
      {
        version: 'December 2026 Edition (3.0.0-scheduled)',
        date: '2026-12-01',
        summary: 'Major December 2026 Legal Overhaul introducing 100 new Terms & Conditions provisions (Group A: 1–85 Main Provisions across Parts A–I; Group B: 86–100 Supplementary Legal Protections in Part J), Cookie & Local Storage Policy, Legal & Licensing Review Register, explicit TMDB non-commercial & Patreon separation rules, CineSRC playback sync clarity, archived v2.4.0 preservation, and genuine non-coercive consent standards.'
      },
      {
        version: '2.4.0',
        date: '2026-08-28',
        summary: 'Comprehensive legal transparency overhaul (now preserved as Archived August 2026 Reference Edition).'
      },
      {
        version: '2.3.0',
        date: '2026-08-15',
        summary: 'Enhanced AI/Fero privacy boundaries, server-side credential isolation disclosures, and zero-ad transparency.'
      },
      {
        version: '2.0.0',
        date: '2026-06-01',
        summary: 'Initial unified multi-source metadata and watch party terms of service.'
      }
    ]
  };

  constructor() {
    // Seed initial mock notice for testing if desired
    this.notices = [];
  }

  public getConfig(): LegalConfig {
    return { ...this.config };
  }

  public updateConfig(newConfig: Partial<LegalConfig>): LegalConfig {
    this.config = {
      ...this.config,
      ...newConfig,
      lastUpdated: new Date().toISOString().split('T')[0]
    };
    return this.getConfig();
  }

  public getNotices(): CopyrightNotice[] {
    return [...this.notices].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public getNoticeById(id: string): CopyrightNotice | undefined {
    return this.notices.find(n => n.id === id);
  }

  public submitNotice(data: Omit<CopyrightNotice, 'id' | 'status' | 'createdAt' | 'updatedAt'>): CopyrightNotice {
    const id = `CPY-${new Date().getFullYear()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const notice: CopyrightNotice = {
      ...data,
      id,
      status: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.notices.unshift(notice);
    return notice;
  }

  public updateNoticeStatus(
    id: string,
    status: CopyrightNotice['status'],
    adminNotes?: string,
    actionTaken?: string
  ): CopyrightNotice | null {
    const notice = this.notices.find(n => n.id === id);
    if (!notice) return null;

    notice.status = status;
    if (adminNotes !== undefined) notice.adminNotes = adminNotes;
    if (actionTaken !== undefined) notice.actionTaken = actionTaken;
    notice.updatedAt = new Date().toISOString();

    return notice;
  }
}

export const legalStore = new LegalStore();
