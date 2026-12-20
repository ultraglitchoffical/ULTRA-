// ULTRA+ Web-Based Userbase & Supabase Administration Manager
// Full user directory, account roles, status toggling, CSV batch import, and PostgreSQL schema inspector

import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  UserPlus,
  UploadCloud,
  FileSpreadsheet,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Shield,
  ShieldCheck,
  Ban,
  RotateCcw,
  ExternalLink,
  Code,
  Copy,
  Check,
  Database,
  Mail,
  User,
  Key,
  Download,
  Info,
  RefreshCw
} from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { SUPABASE_SCHEMA_SQL, isSupabaseConfigured } from '../../lib/supabase';

interface ManagedUserItem {
  id: string;
  email: string;
  displayName: string;
  username?: string;
  role: 'admin' | 'user';
  status: 'active' | 'disabled' | 'pending';
  avatar?: string;
  createdAt: string;
  lastSignInAt?: string;
  profilesCount: number;
}

export const AdminUserManager: React.FC = () => {
  const { showToast } = useToast();
  const [users, setUsers] = useState<ManagedUserItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'user'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isSchemaModalOpen, setIsSchemaModalOpen] = useState(false);
  const [hasCopiedSchema, setHasCopiedSchema] = useState(false);

  // Create user form state
  const [newEmail, setNewEmail] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'user' | 'admin'>('user');
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);

  // CSV Import state
  const [csvContent, setCsvContent] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importResults, setImportResults] = useState<{
    imported: number;
    skipped: number;
    invalid: number;
    duplicate: number;
    details: any[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch users list
  const loadUsers = async () => {
    setIsLoading(true);
    try {
      const data = await api.getAdminUsers(searchQuery, roleFilter, statusFilter);
      setUsers(data);
    } catch {
      showToast('Failed to load user directory.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [roleFilter, statusFilter]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsers();
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Role toggle
  const handleToggleRole = async (user: ManagedUserItem) => {
    const emailLower = user.email.toLowerCase();
    if (emailLower === 'victoradesina418@gmail.com' || emailLower === 'ultragltichsupport@gmail.com' || emailLower === 'ultraglitchsupport@gmail.com') {
      showToast('Primary administrator roles are permanent and cannot be modified.', 'info');
      return;
    }
    const targetRole = user.role === 'admin' ? 'user' : 'admin';
    try {
      await api.updateAdminUserRole(user.id, targetRole);
      setUsers(prev => prev.map(u => (u.id === user.id ? { ...u, role: targetRole } : u)));
      showToast(`User ${user.email} role updated to ${targetRole.toUpperCase()}`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to update role', 'error');
    }
  };

  // Status toggle
  const handleToggleStatus = async (user: ManagedUserItem) => {
    const emailLower = user.email.toLowerCase();
    if (emailLower === 'victoradesina418@gmail.com' || emailLower === 'ultragltichsupport@gmail.com' || emailLower === 'ultraglitchsupport@gmail.com') {
      showToast('Root administrator accounts cannot be disabled.', 'info');
      return;
    }
    const targetStatus = user.status === 'active' ? 'disabled' : 'active';
    try {
      await api.updateAdminUserStatus(user.id, targetStatus);
      setUsers(prev => prev.map(u => (u.id === user.id ? { ...u, status: targetStatus } : u)));
      showToast(`Account ${user.email} is now ${targetStatus}`, 'info');
    } catch (err: any) {
      showToast(err.message || 'Failed to update user status', 'error');
    }
  };

  // Handle Create User
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail || !newDisplayName) {
      showToast('Email and display name are required.', 'error');
      return;
    }
    setIsSubmittingCreate(true);
    try {
      const created = await api.createAdminUser({
        email: newEmail,
        displayName: newDisplayName,
        username: newUsername || undefined,
        password: newPassword || undefined,
        role: newRole
      });
      setUsers(prev => [created, ...prev]);
      showToast(`Created account for ${newDisplayName} (${newEmail})`, 'success');
      setIsCreateModalOpen(false);
      setNewEmail('');
      setNewDisplayName('');
      setNewUsername('');
      setNewPassword('');
      setNewRole('user');
    } catch (err: any) {
      showToast(err.message || 'Failed to create user', 'error');
    } finally {
      setIsSubmittingCreate(false);
    }
  };

  // Handle CSV file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setCsvContent(text || '');
    };
    reader.readAsText(file);
  };

  // Execute CSV Import
  const handleRunCsvImport = async () => {
    if (!csvContent.trim()) {
      showToast('Please upload or paste CSV text to proceed.', 'error');
      return;
    }
    setIsImporting(true);
    try {
      const result = await api.importAdminUsersCsv(csvContent);
      setImportResults(result);
      showToast(`Imported ${result.imported} users successfully!`, 'success');
      loadUsers();
    } catch (err: any) {
      showToast(err.message || 'Failed to parse CSV.', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  // Copy SQL Schema
  const handleCopySchema = () => {
    navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
    setHasCopiedSchema(true);
    showToast('Supabase PostgreSQL DDL copied to clipboard', 'success');
    setTimeout(() => setHasCopiedSchema(false), 3000);
  };

  // Sample CSV generator
  const handleDownloadSampleCsv = () => {
    const sampleCsv = `email,displayName,username,role
sarah.connor@example.com,Sarah Connor,sarahc,user
marcus.vance@example.com,Marcus Vance,marcusv,user
elena.rostova@example.com,Elena Rostova,elena,admin`;
    const blob = new Blob([sampleCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'ultra_plus_users_sample.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Export current users as CSV
  const handleExportUsersCsv = () => {
    if (users.length === 0) {
      showToast('No users found to export', 'info');
      return;
    }
    const headers = 'email,displayName,username,role,status,profilesCount,createdAt\n';
    const rows = users.map(u =>
      `"${u.email}","${u.displayName}","${u.username || ''}","${u.role}","${u.status}",${u.profilesCount},"${u.createdAt}"`
    ).join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `ultra_plus_users_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported user directory to CSV', 'success');
  };

  const totalUsers = users.length;
  const activeUsers = users.filter(u => u.status === 'active').length;
  const adminUsers = users.filter(u => u.role === 'admin').length;

  return (
    <div className="space-y-6" id="admin-user-manager">
      {/* Top Banner & Quick Controls */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-900/70 border border-slate-800 p-4 rounded-xl flex items-center gap-3">
          <div className="p-3 bg-blue-500/10 text-blue-400 rounded-lg">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-100">{totalUsers}</div>
            <div className="text-xs text-slate-400 font-medium">Registered Accounts</div>
          </div>
        </div>

        <div className="bg-slate-900/70 border border-slate-800 p-4 rounded-xl flex items-center gap-3">
          <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-lg">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-2xl font-bold text-emerald-400">{activeUsers}</div>
            <div className="text-xs text-slate-400 font-medium">Active Status</div>
          </div>
        </div>

        <div className="bg-slate-900/70 border border-slate-800 p-4 rounded-xl flex items-center gap-3">
          <div className="p-3 bg-amber-500/10 text-amber-400 rounded-lg">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="text-2xl font-bold text-amber-400">{adminUsers}</div>
            <div className="text-xs text-slate-400 font-medium">System Admins</div>
          </div>
        </div>

        <div className="bg-slate-900/70 border border-slate-800 p-4 rounded-xl flex items-center gap-3">
          <div className="p-3 bg-indigo-500/10 text-indigo-400 rounded-lg">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span className="text-sm font-semibold text-slate-200">Supabase Engine</span>
            </div>
            <div className="text-xs text-slate-400 font-medium">Managed PostgreSQL</div>
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="bg-slate-900/50 border border-slate-800/80 p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
        {/* Search & Filter Controls */}
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by name, email, @handle..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 text-sm rounded-lg pl-9 pr-3 py-2 focus:outline-none focus:border-blue-500 transition-colors"
              id="admin-user-search-input"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as any)}
              className="bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500"
              id="admin-role-filter-select"
            >
              <option value="all">All Roles</option>
              <option value="admin">Admins Only</option>
              <option value="user">Standard Users</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500"
              id="admin-status-filter-select"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="disabled">Disabled Only</option>
            </select>

            <button
              onClick={loadUsers}
              className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
              title="Refresh Directory"
              id="admin-refresh-users-button"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-all"
            id="admin-create-user-button"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add User
          </button>

          <button
            onClick={() => setIsImportModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg border border-slate-700/60 transition-all"
            id="admin-import-csv-button"
          >
            <UploadCloud className="w-3.5 h-3.5 text-blue-400" />
            Import CSV
          </button>

          <button
            onClick={handleExportUsersCsv}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-lg border border-slate-700/60 transition-all"
            id="admin-export-csv-button"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            Export CSV
          </button>

          <button
            onClick={() => setIsSchemaModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-lg border border-slate-700/60 transition-all"
            id="admin-view-schema-button"
          >
            <Code className="w-3.5 h-3.5 text-amber-400" />
            DDL Schema
          </button>
        </div>
      </div>

      {/* User Directory Table */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-950/80 text-xs font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-800">
              <tr>
                <th className="px-5 py-3.5">User Identity</th>
                <th className="px-5 py-3.5">Account Role</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Profiles</th>
                <th className="px-5 py-3.5">Registered</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
                    Synchronizing user directory from Supabase...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                    <Users className="w-8 h-8 mx-auto mb-2 text-slate-600 opacity-50" />
                    No users found matching current filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const emailLower = u.email.toLowerCase();
                  const isMasterAdmin = emailLower === 'victoradesina418@gmail.com' || emailLower === 'ultragltichsupport@gmail.com' || emailLower === 'ultraglitchsupport@gmail.com';
                  return (
                    <tr key={u.id} className="hover:bg-slate-850/40 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center font-bold text-sm text-blue-400 border border-slate-700 shrink-0">
                            {u.avatar ? (
                              <img src={u.avatar} alt="" className="w-full h-full rounded-full object-cover" />
                            ) : (
                              u.displayName.charAt(0).toUpperCase()
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-100 flex items-center gap-1.5">
                              {u.displayName}
                              {isMasterAdmin && (
                                <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded font-mono border border-amber-500/30">
                                  MASTER ADMIN
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400 flex items-center gap-2">
                              <span>{u.email}</span>
                              {u.username && <span className="text-slate-500">@{u.username}</span>}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-3.5">
                        {u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            <ShieldCheck className="w-3 h-3" />
                            Admin
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700">
                            <User className="w-3 h-3 text-slate-400" />
                            User
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3.5">
                        {u.status === 'active' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
                            Disabled
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3.5">
                        <span className="text-xs font-mono bg-slate-800 px-2 py-0.5 rounded text-slate-300">
                          {u.profilesCount || 1} profile
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-xs text-slate-400 font-mono">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isMasterAdmin && (
                            <>
                              <button
                                onClick={() => handleToggleRole(u)}
                                className="px-2.5 py-1 text-xs font-medium rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/60 transition-colors"
                                title={u.role === 'admin' ? 'Demote to standard user' : 'Promote to admin'}
                                id={`toggle-role-${u.id}`}
                              >
                                {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                              </button>

                              <button
                                onClick={() => handleToggleStatus(u)}
                                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                                  u.status === 'active'
                                    ? 'bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border-rose-800/50'
                                    : 'bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border-emerald-800/50'
                                }`}
                                title={u.status === 'active' ? 'Disable account' : 'Restore account'}
                                id={`toggle-status-${u.id}`}
                              >
                                {u.status === 'active' ? 'Disable' : 'Restore'}
                              </button>
                            </>
                          )}
                          {isMasterAdmin && (
                            <span className="text-xs text-slate-500 italic pr-2">Protected</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE USER MODAL */}
      {isCreateModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create Managed User"
          data-tv-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-blue-400" />
                Create Managed User
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                data-tv-modal-close="true"
                aria-label="Close create user dialog"
                className="p-1 text-slate-400 hover:text-slate-100 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Full Name / Display Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Victor Vance"
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="user@example.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Username (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. victor"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Initial Role</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                  >
                    <option value="user">Standard User</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Initial Password (Optional)</label>
                <input
                  type="password"
                  placeholder="Defaults to auto-generated temporary password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCreate}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm"
                >
                  {isSubmittingCreate ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV BATCH IMPORT MODAL */}
      {isImportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Batch User Import"
          data-tv-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <UploadCloud className="w-5 h-5 text-blue-400" />
                Batch User Import (CSV)
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsImportModalOpen(false);
                  setImportResults(null);
                }}
                data-tv-modal-close="true"
                aria-label="Close batch user import"
                className="p-1 text-slate-400 hover:text-slate-100 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between bg-slate-950 p-3 rounded-lg border border-slate-800">
                <div className="text-xs text-slate-400">
                  Expected header format: <code className="text-blue-400 font-mono">email,displayName,username,role</code>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="text-xs font-medium text-blue-400 hover:underline flex items-center gap-1 shrink-0"
                >
                  <Download className="w-3 h-3" />
                  Sample Template
                </button>
              </div>

              {/* Upload Dropzone */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className="border-2 border-dashed border-slate-700 hover:border-blue-500 bg-slate-950/60 p-6 rounded-xl text-center cursor-pointer transition-colors"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <FileSpreadsheet className="w-8 h-8 text-blue-400 mx-auto mb-2" />
                <div className="text-sm font-semibold text-slate-200">Click or drag & drop .CSV file here</div>
                <div className="text-xs text-slate-500 mt-1">UTF-8 encoded comma-delimited text</div>
              </div>

              {/* Paste Text Area */}
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Or paste CSV content directly:</label>
                <textarea
                  rows={4}
                  value={csvContent}
                  onChange={(e) => setCsvContent(e.target.value)}
                  placeholder="email,displayName,username,role&#10;user1@example.com,User One,user1,user"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 font-mono text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Results View */}
              {importResults && (
                <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-lg space-y-2">
                  <div className="text-xs font-bold text-slate-200 flex items-center justify-between">
                    <span>Import Summary</span>
                    <div className="flex gap-2">
                      <span className="text-emerald-400">{importResults.imported} Imported</span>
                      <span className="text-amber-400">{importResults.duplicate} Duplicate</span>
                      <span className="text-rose-400">{importResults.invalid} Invalid</span>
                    </div>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 divide-y divide-slate-850 text-xs">
                    {importResults.details.map((d, i) => (
                      <div key={i} className="pt-1 flex items-center justify-between text-[11px]">
                        <span className="text-slate-300">{d.email} ({d.displayName})</span>
                        <span className={
                          d.status === 'imported' ? 'text-emerald-400' :
                          d.status === 'duplicate' ? 'text-amber-400' : 'text-rose-400'
                        }>
                          {d.status.toUpperCase()}{d.reason ? ` - ${d.reason}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsImportModalOpen(false);
                    setImportResults(null);
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-200"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleRunCsvImport}
                  disabled={isImporting || !csvContent.trim()}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center gap-1.5"
                >
                  {isImporting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                  {isImporting ? 'Processing CSV...' : 'Run User Import'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUPABASE POSTGRESQL DDL SCHEMA MODAL */}
      {isSchemaModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Supabase PostgreSQL DDL Schema"
          data-tv-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-2xl flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                  <Database className="w-5 h-5 text-indigo-400" />
                  Supabase PostgreSQL DDL Schema
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Normalized relational table definitions, high-speed indexes, and Row Level Security (RLS) policies.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSchemaModalOpen(false)}
                data-tv-modal-close="true"
                aria-label="Close schema modal"
                className="p-1 text-slate-400 hover:text-slate-100 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="relative flex-1 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
              <div className="absolute right-3 top-3 z-10">
                <button
                  onClick={handleCopySchema}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg border border-slate-700 shadow-md transition-all"
                >
                  {hasCopiedSchema ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {hasCopiedSchema ? 'Copied SQL!' : 'Copy All SQL'}
                </button>
              </div>
              <pre className="p-4 text-xs font-mono text-slate-300 overflow-auto h-full max-h-[50vh] leading-relaxed">
                <code>{SUPABASE_SCHEMA_SQL}</code>
              </pre>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs text-slate-400">
              <span>Paste directly into the Supabase SQL Editor in your dashboard.</span>
              <button
                onClick={() => setIsSchemaModalOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium rounded-lg text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
