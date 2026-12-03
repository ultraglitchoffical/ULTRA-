import React, { useState, useEffect } from 'react';
import { Shield, Clock, Search, RefreshCw, UserCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api';
import { AdminAuditLog } from '../../types/index';

export const AdminAuditLogViewer: React.FC = () => {
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  const fetchLogs = async () => {
    setIsLoading(true);
    try {
      const data = await api.getAdminAuditLogs();
      if (Array.isArray(data)) setLogs(data);
    } catch {
      // Silently catch
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const filteredLogs = logs.filter((log) => {
    const matchesSearch =
      log.action.toLowerCase().includes(search.toLowerCase()) ||
      log.adminEmail.toLowerCase().includes(search.toLowerCase()) ||
      log.details.toLowerCase().includes(search.toLowerCase());

    const matchesAction = actionFilter === 'all' || log.action.toLowerCase().includes(actionFilter);

    return matchesSearch && matchesAction;
  });

  return (
    <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-6">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-3">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Clock className="w-4.5 h-4.5 text-[var(--accent)]" />
            <span>Server Audit & Security Logs</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Immutable server-side audit trail of administrative modifications and security events.
          </p>
        </div>

        <button
          onClick={fetchLogs}
          className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Logs</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action, admin email, or details..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-800/80 border border-slate-700/80 text-xs text-white outline-none focus:border-[var(--accent)]"
          />
        </div>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-800/80 border border-slate-700/80 text-xs text-white outline-none"
        >
          <option value="all">All Actions</option>
          <option value="create">Message Created</option>
          <option value="publish">Message Published</option>
          <option value="status">Status Updated</option>
          <option value="delete">Message Deleted</option>
          <option value="security">Security Alert</option>
        </select>
      </div>

      {/* Logs Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400 uppercase font-mono text-[10px]">
              <th className="py-2.5 px-3">Timestamp</th>
              <th className="py-2.5 px-3">Admin Identity</th>
              <th className="py-2.5 px-3">Action</th>
              <th className="py-2.5 px-3">Target ID</th>
              <th className="py-2.5 px-3">Details</th>
              <th className="py-2.5 px-3">IP Address</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
            {filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500 font-sans">
                  No audit log records match the current filter.
                </td>
              </tr>
            ) : (
              filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-3 px-3 text-slate-400 whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-emerald-400 font-bold whitespace-nowrap">
                    {log.adminEmail}
                  </td>
                  <td className="py-3 px-3 font-bold text-white uppercase text-[10px]">
                    <span className="px-2 py-0.5 rounded bg-white/10">{log.action}</span>
                  </td>
                  <td className="py-3 px-3 text-slate-400">{log.targetId || 'N/A'}</td>
                  <td className="py-3 px-3 text-slate-300 max-w-xs truncate">{log.details}</td>
                  <td className="py-3 px-3 text-slate-500">{log.ipAddress}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
