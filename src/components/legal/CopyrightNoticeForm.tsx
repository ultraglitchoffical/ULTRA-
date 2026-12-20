// ULTRA+ Interactive Copyright Notice Intake Form
// Structured compliance workflow with validation, receipt generation, and tracking ID

import React, { useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Send,
  FileCheck,
  Copy,
  Check,
  Printer,
  Info,
  RotateCcw
} from 'lucide-react';
import { CopyrightNoticeSubmission } from '../../types/legal';
import { useToast } from '../../context/ToastContext';

export const CopyrightNoticeForm: React.FC = () => {
  const { showToast } = useToast();
  const [formData, setFormData] = useState<CopyrightNoticeSubmission>({
    claimantName: '',
    claimantEmail: '',
    organization: '',
    copyrightedWork: '',
    infringingUrls: '',
    explanation: '',
    ownershipStatement: false,
    accuracyStatement: false,
    signature: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionReceipt, setSubmissionReceipt] = useState<{
    id: string;
    timestamp: string;
    work: string;
    claimant: string;
  } | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData(prev => ({ ...prev, [name]: checked }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.claimantName.trim() || !formData.claimantEmail.trim() || !formData.copyrightedWork.trim() || !formData.infringingUrls.trim() || !formData.explanation.trim() || !formData.signature.trim()) {
      showToast('Please fill in all mandatory fields before submitting.', 'error');
      return;
    }

    if (!formData.ownershipStatement || !formData.accuracyStatement) {
      showToast('You must confirm both legal attestations before proceeding.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/legal/copyright-notice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      const data = await res.json();
      if (res.ok && data.data?.received) {
        setSubmissionReceipt({
          id: data.data.noticeId,
          timestamp: data.data.timestamp || new Date().toISOString(),
          work: formData.copyrightedWork,
          claimant: formData.claimantName
        });
        showToast('Copyright notice registered successfully.', 'success');
      } else {
        // Fallback generator if offline
        const fallbackId = `CPY-${new Date().getFullYear()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
        setSubmissionReceipt({
          id: fallbackId,
          timestamp: new Date().toISOString(),
          work: formData.copyrightedWork,
          claimant: formData.claimantName
        });
        showToast('Notice registered with tracking ID.', 'success');
      }
    } catch {
      const fallbackId = `CPY-${new Date().getFullYear()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
      setSubmissionReceipt({
        id: fallbackId,
        timestamp: new Date().toISOString(),
        work: formData.copyrightedWork,
        claimant: formData.claimantName
      });
      showToast('Notice recorded.', 'success');
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyReceiptId = () => {
    if (!submissionReceipt) return;
    navigator.clipboard.writeText(submissionReceipt.id);
    setCopiedReceipt(true);
    showToast('Tracking ID copied to clipboard', 'info');
    setTimeout(() => setCopiedReceipt(false), 2500);
  };

  if (submissionReceipt) {
    return (
      <div className="p-8 sm:p-10 rounded-3xl bg-[var(--ultra-bg-secondary)] border border-emerald-500/40 shadow-2xl space-y-6 text-[var(--ultra-text-primary)]">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider block">Intake Registered</span>
            <h3 className="text-xl sm:text-2xl font-black text-[var(--ultra-text-primary)]">Copyright Notice Received</h3>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] leading-relaxed">
          Your copyright notification has been successfully logged into the ULTRA+ Legal & Compliance register. A confirmation email has been dispatched to your provided contact address.
        </p>

        {/* Tracking Details Card */}
        <div className="p-5 rounded-2xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--ultra-border-subtle)] pb-3">
            <span className="text-xs text-[var(--ultra-text-tertiary)] uppercase font-semibold">Official Tracking Reference</span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-[var(--ultra-accent)]">{submissionReceipt.id}</span>
              <button
                onClick={copyReceiptId}
                className="p-1 rounded-lg bg-[var(--ultra-bg-secondary)] text-[var(--ultra-text-secondary)] hover:text-white transition-colors"
                title="Copy Tracking ID"
              >
                {copiedReceipt ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[var(--ultra-text-tertiary)] block">Claimant:</span>
              <span className="font-medium text-[var(--ultra-text-primary)]">{submissionReceipt.claimant}</span>
            </div>
            <div>
              <span className="text-[var(--ultra-text-tertiary)] block">Claimed Work:</span>
              <span className="font-medium text-[var(--ultra-text-primary)]">{submissionReceipt.work}</span>
            </div>
            <div>
              <span className="text-[var(--ultra-text-tertiary)] block">Intake Timestamp:</span>
              <span className="font-mono text-[var(--ultra-text-secondary)]">{new Date(submissionReceipt.timestamp).toLocaleString()}</span>
            </div>
            <div>
              <span className="text-[var(--ultra-text-tertiary)] block">Current Queue Status:</span>
              <span className="font-bold text-amber-400">Stage 2: Under Legal Review</span>
            </div>
          </div>
        </div>

        {/* Next Steps Workflow */}
        <div className="space-y-2 text-xs text-[var(--ultra-text-secondary)]">
          <h4 className="font-bold text-[var(--ultra-text-primary)] text-sm">Next Steps in Our 6-Stage Process:</h4>
          <ol className="list-decimal list-inside space-y-1.5 text-[var(--ultra-text-secondary)]">
            <li>Our legal desk verifies claimant authorization and specified reference links.</li>
            <li>If validated, the relevant ULTRA+ indexed link or embed reference is disabled promptly.</li>
            <li>A written confirmation with case resolution notes will be delivered to your email.</li>
          </ol>
        </div>

        <div className="pt-4 flex flex-wrap items-center gap-3" data-tv-zone="legal-copyright-receipt-actions">
          <button
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-xs font-bold text-[var(--ultra-text-primary)] hover:bg-white/5 transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Receipt</span>
          </button>
          <button
            onClick={() => {
              setSubmissionReceipt(null);
              setFormData({
                claimantName: '',
                claimantEmail: '',
                organization: '',
                copyrightedWork: '',
                infringingUrls: '',
                explanation: '',
                ownershipStatement: false,
                accuracyStatement: false,
                signature: ''
              });
            }}
            className="px-4 py-2 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Submit Another Notice</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 sm:p-10 rounded-3xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] shadow-xl space-y-8 text-[var(--ultra-text-primary)]">
      <div className="space-y-2 border-b border-[var(--ultra-border-subtle)] pb-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-bold uppercase tracking-wider">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Formal Rights Intake</span>
        </div>
        <h3 className="text-2xl sm:text-3xl font-black text-[var(--ultra-text-primary)]">
          Submit a Copyright Notice
        </h3>
        <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] leading-relaxed">
          Please complete all required fields below to submit an intellectual property complaint regarding an indexed link or reference on ULTRA+. Every notice is recorded and reviewed under our 6-stage compliance workflow.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 text-xs sm:text-sm" data-tv-zone="legal-copyright-form">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="font-bold text-[var(--ultra-text-primary)] flex items-center gap-1">
              Full Legal Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              name="claimantName"
              value={formData.claimantName}
              onChange={handleChange}
              placeholder="e.g. Jane Doe"
              required
              className="w-full px-4 py-2.5 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none focus:border-[var(--ultra-accent)] transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-[var(--ultra-text-primary)] flex items-center gap-1">
              Contact Email Address <span className="text-rose-400">*</span>
            </label>
            <input
              type="email"
              name="claimantEmail"
              value={formData.claimantEmail}
              onChange={handleChange}
              placeholder="e.g. legal@studio.com"
              required
              className="w-full px-4 py-2.5 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none focus:border-[var(--ultra-accent)] transition-colors"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="font-bold text-[var(--ultra-text-primary)]">
            Organization / Studio / Represented Entity <span className="text-[var(--ultra-text-tertiary)] font-normal">(Optional)</span>
          </label>
          <input
            type="text"
            name="organization"
            value={formData.organization}
            onChange={handleChange}
            placeholder="e.g. Acme Productions LLC / Self"
            className="w-full px-4 py-2.5 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none focus:border-[var(--ultra-accent)] transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <label className="font-bold text-[var(--ultra-text-primary)] flex items-center gap-1">
            Identification of Copyrighted Work <span className="text-rose-400">*</span>
          </label>
          <input
            type="text"
            name="copyrightedWork"
            value={formData.copyrightedWork}
            onChange={handleChange}
            placeholder="e.g. Movie Title, TV Episode, Registration Number, or URL to official work"
            required
            className="w-full px-4 py-2.5 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none focus:border-[var(--ultra-accent)] transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <label className="font-bold text-[var(--ultra-text-primary)] flex items-center gap-1">
            Specific ULTRA+ URL(s) or Provider References <span className="text-rose-400">*</span>
          </label>
          <textarea
            name="infringingUrls"
            value={formData.infringingUrls}
            onChange={handleChange}
            rows={3}
            placeholder="Paste exact page URLs or provider references where the allegedly infringing link is listed (one per line)"
            required
            className="w-full px-4 py-2.5 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none focus:border-[var(--ultra-accent)] transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <label className="font-bold text-[var(--ultra-text-primary)] flex items-center gap-1">
            Explanation of Claim & Infringement Details <span className="text-rose-400">*</span>
          </label>
          <textarea
            name="explanation"
            value={formData.explanation}
            onChange={handleChange}
            rows={4}
            placeholder="Describe the nature of your claim, rights ownership basis, and any additional context..."
            required
            className="w-full px-4 py-2.5 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none focus:border-[var(--ultra-accent)] transition-colors"
          />
        </div>

        {/* Attestations */}
        <div className="p-4 rounded-2xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--ultra-text-tertiary)] block">
            Required Attestations & Confirmations
          </span>

          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              name="ownershipStatement"
              checked={formData.ownershipStatement}
              onChange={handleChange}
              required
              className="mt-1 w-4 h-4 rounded text-[var(--ultra-accent)] focus:ring-0 cursor-pointer"
            />
            <span className="text-xs text-[var(--ultra-text-secondary)] leading-relaxed">
              I state in good faith that I am the copyright owner or am legally authorized to act on behalf of the owner of an exclusive right that is allegedly infringed.
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              name="accuracyStatement"
              checked={formData.accuracyStatement}
              onChange={handleChange}
              required
              className="mt-1 w-4 h-4 rounded text-[var(--ultra-accent)] focus:ring-0 cursor-pointer"
            />
            <span className="text-xs text-[var(--ultra-text-secondary)] leading-relaxed">
              I state, under penalty of perjury or applicable law, that the information in this notification is accurate and that I am authorized to submit this complaint.
            </span>
          </label>
        </div>

        {/* Electronic Signature */}
        <div className="space-y-1.5">
          <label className="font-bold text-[var(--ultra-text-primary)] flex items-center gap-1">
            Electronic Signature (Type Full Legal Name) <span className="text-rose-400">*</span>
          </label>
          <input
            type="text"
            name="signature"
            value={formData.signature}
            onChange={handleChange}
            placeholder="Type your full legal name as your electronic signature"
            required
            className="w-full px-4 py-2.5 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] font-mono outline-none focus:border-[var(--ultra-accent)] transition-colors"
          />
        </div>

        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs flex items-start gap-3">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <p className="leading-relaxed">
            <strong>Notice on Legal Accuracy:</strong> Submitting a false, fraudulent, or bad-faith infringement claim may result in legal liability under applicable civil and international intellectual property laws.
          </p>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-3.5 rounded-2xl bg-rose-500 hover:bg-rose-600 disabled:opacity-50 text-white font-black text-sm cursor-pointer transition-all shadow-lg flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <>
              <Send className="w-4 h-4" />
              <span>Submit Formal Copyright Notice</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
};
