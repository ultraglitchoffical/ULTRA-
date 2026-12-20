// ULTRA+ Admin Legal, Copyright & Compliance Manager
// Notice review, status actions, legal config management, and compliance logs

import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FileText,
  Search,
  ExternalLink,
  Edit3,
  Check,
  X,
  Mail,
  RefreshCw,
  Download,
  Filter,
  Save
} from 'lucide-react';
import { CopyrightNoticeRecord } from '../../types/legal';
import { useToast } from '../../context/ToastContext';

export const AdminLegalManager: React.FC = () => {
  const { showToast } = useToast();
  const [notices, setNotices] = useState<CopyrightNoticeRecord[]>([]);
  const [legalConfig, setLegalConfig] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNotice, setSelectedNotice] = useState<CopyrightNoticeRecord | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [newStatus, setNewStatus] = useState<CopyrightNoticeRecord['status']>('under_review');
  const [isUpdating, setIsUpdating] = useState(false);

  // Editable contacts state
  const [contacts, setContacts] = useState({
    legalEmail: '',
    copyrightEmail: '',
    securityEmail: '',
    supportEmail: ''
  });
  const [isSavingContacts, setIsSavingContacts] = useState(false);

  const fetchLegalData = async () => {
    setIsLoading(true);
    try {
      const [noticesRes, configRes] = await Promise.all([
        fetch('/api/admin/copyright-notices'),
        fetch('/api/legal/config')
      ]);

      if (noticesRes.ok) {
        const noticesData = await noticesRes.json();
        setNotices(noticesData.data || []);
      }

      if (configRes.ok) {
        const configData = await configRes.json();
        setLegalConfig(configData.data || null);
        if (configData.data?.contacts) {
          setContacts(configData.data.contacts);
        }
      }
    } catch {
      showToast('Failed to load legal admin data', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLegalData();
  }, []);

  const handleSelectNotice = (n: CopyrightNoticeRecord) => {
    setSelectedNotice(n);
    setNewStatus(n.status);
    setAdminNotes(n.adminNotes || '');
    setActionTaken(n.actionTaken || '');
  };

  const handleUpdateNotice = async () => {
    if (!selectedNotice) return;
    setIsUpdating(true);
    try {
      const res = await fetch(`/api/admin/copyright-notices/${selectedNotice.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: newStatus,
          adminNotes,
          actionTaken
        })
      });

      const data = await res.json();
      if (res.ok) {
        showToast(`Notice ${selectedNotice.id} updated to ${newStatus}`, 'success');
        setSelectedNotice(null);
        await fetchLegalData();
      } else {
        showToast(data.error?.message || 'Update failed', 'error');
      }
    } catch {
      showToast('Error updating copyright notice', 'error');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSaveContacts = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingContacts(true);
    try {
      const res = await fetch('/api/admin/legal-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contacts })
      });

      if (res.ok) {
        showToast('Legal contacts updated successfully', 'success');
      } else {
        showToast('Failed to update contacts', 'error');
      }
    } catch {
      showToast('Network error updating contacts', 'error');
    } finally {
      setIsSavingContacts(false);
    }
  };

  const filteredNotices = notices.filter(n => {
    const matchesStatus = filterStatus === 'all' || n.status === filterStatus;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      q === '' ||
      n.id.toLowerCase().includes(q) ||
      n.claimantName.toLowerCase().includes(q) ||
      n.claimantEmail.toLowerCase().includes(q) ||
      n.copyrightedWork.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const exportNoticesJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(notices, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `ultraplus-compliance-log-${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Compliance audit log exported', 'success');
  };

  const getStatusBadge = (status: CopyrightNoticeRecord['status']) => {
    switch (status) {
      case 'pending':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">Pending Intake</span>;
      case 'under_review':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">Under Legal Review</span>;
      case 'reference_disabled':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">Reference Disabled</span>;
      case 'rejected_insufficient_info':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 text-slate-400 border border-slate-500/20">Rejected (Incomplete)</span>;
      case 'resolved':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Resolved</span>;
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & Metric Cards */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--ultra-border-subtle)] pb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-[var(--ultra-text-primary)]">
            Legal, Copyright & Transparency Manager
          </h2>
          <p className="text-xs text-[var(--ultra-text-secondary)]">
            Review formal copyright complaints, update compliance statuses, and manage official contact records.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchLegalData}
            className="p-2 rounded-xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors cursor-pointer"
            title="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={exportNoticesJson}
            disabled={notices.length === 0}
            className="px-3 py-2 rounded-xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-xs font-bold text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] disabled:opacity-40 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Log</span>
          </button>
        </div>
      </div>

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] space-y-1">
          <span className="text-[10px] uppercase font-bold text-[var(--ultra-text-tertiary)]">Total Notices</span>
          <p className="text-2xl font-black text-[var(--ultra-text-primary)]">{notices.length}</p>
        </div>
        <div className="p-4 rounded-2xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] space-y-1">
          <span className="text-[10px] uppercase font-bold text-amber-400">Pending Review</span>
          <p className="text-2xl font-black text-amber-400">{notices.filter(n => n.status === 'pending' || n.status === 'under_review').length}</p>
        </div>
        <div className="p-4 rounded-2xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] space-y-1">
          <span className="text-[10px] uppercase font-bold text-rose-400">Disabled Links</span>
          <p className="text-2xl font-black text-rose-400">{notices.filter(n => n.status === 'reference_disabled').length}</p>
        </div>
        <div className="p-4 rounded-2xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] space-y-1">
          <span className="text-[10px] uppercase font-bold text-emerald-400">Resolved Cases</span>
          <p className="text-2xl font-black text-emerald-400">{notices.filter(n => n.status === 'resolved').length}</p>
        </div>
      </div>

      {/* Main Notice Queue Table */}
      <div className="p-6 rounded-3xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-bold text-sm text-[var(--ultra-text-primary)] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            <span>Copyright Intake Queue</span>
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ultra-text-tertiary)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search notices..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-xs text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none focus:border-[var(--ultra-accent)]"
              />
            </div>

            <select
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-xs text-[var(--ultra-text-primary)] outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="under_review">Under Review</option>
              <option value="reference_disabled">Reference Disabled</option>
              <option value="rejected_insufficient_info">Rejected (Incomplete)</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
        </div>

        {filteredNotices.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-tertiary)] text-xs">
            <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-400 opacity-60" />
            <p>No copyright complaints in the current queue.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--ultra-border-subtle)] text-[var(--ultra-text-tertiary)] uppercase font-semibold text-[10px]">
                  <th className="py-2.5 px-3">Notice ID</th>
                  <th className="py-2.5 px-3">Claimant</th>
                  <th className="py-2.5 px-3">Claimed Work</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ultra-border-subtle)]">
                {filteredNotices.map(notice => (
                  <tr key={notice.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-3 font-mono font-bold text-[var(--ultra-accent)]">{notice.id}</td>
                    <td className="py-3 px-3">
                      <span className="font-semibold text-[var(--ultra-text-primary)] block">{notice.claimantName}</span>
                      <span className="text-[10px] text-[var(--ultra-text-tertiary)]">{notice.claimantEmail}</span>
                    </td>
                    <td className="py-3 px-3 font-medium text-[var(--ultra-text-primary)] max-w-xs truncate">{notice.copyrightedWork}</td>
                    <td className="py-3 px-3">{getStatusBadge(notice.status)}</td>
                    <td className="py-3 px-3 text-[var(--ultra-text-tertiary)] whitespace-nowrap">
                      {new Date(notice.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => handleSelectNotice(notice)}
                        className="px-2.5 py-1 rounded-lg bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[11px] font-bold text-[var(--ultra-text-secondary)] hover:text-white transition-colors cursor-pointer"
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Modal / Drawer */}
      {selectedNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Review Copyright Complaint"
          data-tv-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] p-6 sm:p-8 space-y-6 shadow-2xl text-[var(--ultra-text-primary)]">
            <div className="flex items-center justify-between border-b border-[var(--ultra-border-subtle)] pb-4">
              <div>
                <span className="font-mono text-xs font-bold text-[var(--ultra-accent)] block">{selectedNotice.id}</span>
                <h3 className="text-xl font-black text-[var(--ultra-text-primary)]">Review Copyright Complaint</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNotice(null)}
                data-tv-modal-close="true"
                aria-label="Close complaint review"
                className="p-2 rounded-xl bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-secondary)] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)]">
                <span className="text-[var(--ultra-text-tertiary)] block">Claimant:</span>
                <span className="font-bold text-[var(--ultra-text-primary)]">{selectedNotice.claimantName}</span>
                <span className="text-[10px] text-[var(--ultra-text-secondary)] block">{selectedNotice.claimantEmail}</span>
                {selectedNotice.organization && (
                  <span className="text-[10px] text-[var(--ultra-accent)] block mt-1">Org: {selectedNotice.organization}</span>
                )}
              </div>

              <div className="p-3 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)]">
                <span className="text-[var(--ultra-text-tertiary)] block">Claimed Work:</span>
                <span className="font-bold text-[var(--ultra-text-primary)]">{selectedNotice.copyrightedWork}</span>
                <span className="text-[10px] text-[var(--ultra-text-tertiary)] block mt-1">
                  Signed: <code className="font-mono text-emerald-400">{selectedNotice.signature}</code>
                </span>
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <span className="font-bold text-[var(--ultra-text-primary)]">Specified Infringing Reference URL(s):</span>
              <div className="p-3 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] font-mono text-[11px] text-rose-300 break-all">
                {selectedNotice.infringingUrls.join('\n')}
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <span className="font-bold text-[var(--ultra-text-primary)]">Claimant Explanation:</span>
              <div className="p-3 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-secondary)] whitespace-pre-wrap leading-relaxed">
                {selectedNotice.explanation}
              </div>
            </div>

            {/* Status Update Controls */}
            <div className="p-4 rounded-2xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] space-y-4">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--ultra-text-tertiary)] block">
                Compliance Resolution Controls
              </span>

              <div className="space-y-1.5 text-xs">
                <label className="font-semibold text-[var(--ultra-text-primary)]">Set Case Status</label>
                <select
                  value={newStatus}
                  onChange={e => setNewStatus(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-xs text-[var(--ultra-text-primary)] outline-none"
                >
                  <option value="pending">Pending Intake</option>
                  <option value="under_review">Under Review</option>
                  <option value="reference_disabled">Reference Disabled (Link Removed from Index)</option>
                  <option value="rejected_insufficient_info">Rejected (Insufficient Information)</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>

              <div className="space-y-1.5 text-xs">
                <label className="font-semibold text-[var(--ultra-text-primary)]">Action Taken</label>
                <input
                  type="text"
                  value={actionTaken}
                  onChange={e => setActionTaken(e.target.value)}
                  placeholder="e.g. Disabled link reference for movie #8234, verified external host notice sent"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-xs text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none"
                />
              </div>

              <div className="space-y-1.5 text-xs">
                <label className="font-semibold text-[var(--ultra-text-primary)]">Internal Legal Notes</label>
                <textarea
                  value={adminNotes}
                  onChange={e => setAdminNotes(e.target.value)}
                  rows={2}
                  placeholder="Internal audit notes..."
                  className="w-full px-3 py-2 rounded-xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] text-xs text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setSelectedNotice(null)}
                className="px-4 py-2 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-xs font-bold text-[var(--ultra-text-secondary)] hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateNotice}
                disabled={isUpdating}
                className="px-5 py-2 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5"
              >
                {isUpdating ? <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Resolution</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Configurable Contacts Form */}
      <form onSubmit={handleSaveContacts} className="p-6 rounded-3xl bg-[var(--ultra-bg-secondary)] border border-[var(--ultra-border-subtle)] space-y-4">
        <h3 className="font-bold text-sm text-[var(--ultra-text-primary)] flex items-center gap-2">
          <Mail className="w-4 h-4 text-[var(--ultra-accent)]" />
          <span>Configurable Legal & Compliance Desks</span>
        </h3>
        <p className="text-xs text-[var(--ultra-text-secondary)]">
          Ensure all public legal pages reflect active, responsive contact endpoints.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <label className="font-bold text-[var(--ultra-text-primary)]">General Legal Desk</label>
            <input
              type="email"
              value={contacts.legalEmail}
              onChange={e => setContacts({ ...contacts, legalEmail: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-primary)] outline-none"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-[var(--ultra-text-primary)]">Copyright Intake Mailbox</label>
            <input
              type="email"
              value={contacts.copyrightEmail}
              onChange={e => setContacts({ ...contacts, copyrightEmail: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-primary)] outline-none"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-[var(--ultra-text-primary)]">Security Vulnerability Desk</label>
            <input
              type="email"
              value={contacts.securityEmail}
              onChange={e => setContacts({ ...contacts, securityEmail: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-primary)] outline-none"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="font-bold text-[var(--ultra-text-primary)]">User Support Desk</label>
            <input
              type="email"
              value={contacts.supportEmail}
              onChange={e => setContacts({ ...contacts, supportEmail: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-primary)] outline-none"
              required
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={isSavingContacts}
            className="px-4 py-2 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            {isSavingContacts ? <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Update Legal Contacts</span>
          </button>
        </div>
      </form>
    </div>
  );
};
