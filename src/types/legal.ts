// ULTRA+ Legal & Compliance Types — December 2026 Framework Overhaul

export type LegalTabKey =
  | 'terms'
  | 'privacy'
  | 'cookies'
  | 'copyright'
  | 'acceptable-use'
  | 'third-party'
  | 'ai-guidance'
  | 'personalization'
  | 'transparency'
  | 'security'
  | 'support'
  | 'review-register'
  | 'faq';

export type LegalDocumentStatus =
  | 'Active'
  | 'Scheduled for December 2026 commencement'
  | 'Archived Reference Only'
  | 'Internal Compliance Disclosure';

export interface CopyrightNoticeSubmission {
  claimantName: string;
  claimantEmail: string;
  organization?: string;
  copyrightedWork: string;
  infringingUrls: string;
  explanation: string;
  ownershipStatement: boolean;
  accuracyStatement: boolean;
  signature: string;
}

export interface CopyrightNoticeRecord {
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

export interface LegalFAQ {
  id: string;
  category:
    | 'ownership'
    | 'providers'
    | 'tmdb_imdb'
    | 'free_access'
    | 'fero_ai'
    | 'privacy_data'
    | 'copyright'
    | 'december_2026';
  question: string;
  answer: string;
}

export interface LegalSection {
  id: string;
  title: string;
  badge?: string;
  paragraphs: string[];
  subsections?: Array<{
    title: string;
    items: string[];
  }>;
  bulletPoints?: string[];
  callout?: {
    type: 'warning' | 'info' | 'important';
    title: string;
    text: string;
  };
}

export interface LegalProvision {
  /** Global sequential number 1..100 */
  number: number;
  /** Anchor identifier: provision-1 .. provision-100 */
  id: string;
  /** Group A (1..85) or Group B (86..100) */
  group: 'A' | 'B';
  /** Part identifier: part-a .. part-j */
  partId: string;
  /** Formal provision title */
  title: string;
  /** Complete, substantive institutional legal paragraphs */
  paragraphs: string[];
  /** Related policies and internal provision references */
  crossReferences?: string[];
  /** Optional operational/legal review flag where human determination is pending */
  pendingLegalReview?: string;
}

export interface LegalPart {
  id: string;
  code: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
  group: 'A' | 'B';
  groupLabel: string;
  title: string;
  summary: string;
  provisionRange: [number, number];
  provisions: LegalProvision[];
}

export interface LegalReviewRegisterItem {
  id: string;
  provisionNumbers: number[];
  category: 'Corporate Identity & Forum' | 'TMDB Non-Commercial Boundary' | 'Commencement & Consent' | 'Operational Governance';
  title: string;
  status: 'Pending Human Legal Confirmation' | 'Pending Commencement Date' | 'Monitoring Active';
  description: string;
  actionRequired: string;
}

export interface LegalDocument {
  id: LegalTabKey;
  title: string;
  shortDescription: string;
  iconName: string;
  version: string;
  status?: LegalDocumentStatus;
  lastUpdated: string;
  effectiveDate: string;
  lastReviewed?: string;
  archivedNotice?: string;
  parts?: LegalPart[];
  sections: LegalSection[];
}
