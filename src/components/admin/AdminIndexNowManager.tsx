// ULTRA+ IndexNow Search Engine Instant Indexing Management Component

import React, { useState, useEffect } from 'react';
import {
  Globe,
  CheckCircle2,
  RefreshCw,
  Send,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
  Layers,
  ArrowUpRight,
  ShieldCheck,
  Search,
  Sparkles,
  Clock,
  CheckCheck
} from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

interface SubmissionLogItem {
  id: string;
  timestamp: string;
  urlCount: number;
  urls: string[];
  host: string;
  keyLocation: string;
  results: {
    endpoint: string;
    status: number;
    statusText: string;
    success: boolean;
    responseBody?: string;
  }[];
  overallSuccess: boolean;
}

export const AdminIndexNowManager: React.FC = () => {
  const { showToast } = useToast();
  const [statusReport, setStatusReport] = useState<{
    key: string;
    host: string;
    keyLocation: string;
    activeEndpoints: string[];
    totalSubmissions: number;
    totalUrlsSubmitted: number;
    lastSubmissionTimestamp: string | null;
    history: SubmissionLogItem[];
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmittingAll, setIsSubmittingAll] = useState(false);
  const [isSubmittingCustom, setIsSubmittingCustom] = useState(false);
  const [isVerifyingKey, setIsVerifyingKey] = useState(false);
  const [keyVerifiedState, setKeyVerifiedState] = useState<'idle' | 'verified' | 'failed'>('idle');
  const [customUrlsText, setCustomUrlsText] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);

  const defaultKey = '3733e5afc42344ecbd9fed3046bf6c0a';

  const quickRoutes = [
    '/',
    '/movies',
    '/series',
    '/trending',
    '/discover',
    '/genres',
    '/franchises',
    '/double-feature',
    '/binge-planner',
    '/party',
    '/about',
    '/status',
    '/legal'
  ];

  const fetchStatus = async () => {
    setIsLoading(true);
    try {
      const data = await api.getIndexNowStatus();
      setStatusReport(data);
    } catch {
      showToast('Failed to retrieve IndexNow telemetry status', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const handleCopyKey = () => {
    const keyToCopy = statusReport?.key || defaultKey;
    navigator.clipboard.writeText(keyToCopy);
    setCopiedKey(true);
    showToast('IndexNow API key copied to clipboard', 'success');
    setTimeout(() => setCopiedKey(false), 2500);
  };

  const handleVerifyKeyFile = async () => {
    setIsVerifyingKey(true);
    try {
      const keyName = statusReport?.key || defaultKey;
      const res = await fetch(`/${keyName}.txt`);
      if (res.ok) {
        const text = (await res.text()).trim();
        if (text === keyName) {
          setKeyVerifiedState('verified');
          showToast(`Key verification file /${keyName}.txt confirmed valid!`, 'success');
        } else {
          setKeyVerifiedState('failed');
          showToast('Key file content does not match expected key', 'error');
        }
      } else {
        setKeyVerifiedState('failed');
        showToast(`Verification endpoint returned HTTP ${res.status}`, 'error');
      }
    } catch (err: any) {
      setKeyVerifiedState('failed');
      showToast(`Verification request failed: ${err.message}`, 'error');
    } finally {
      setIsVerifyingKey(false);
    }
  };

  const handleSubmitAllSitemap = async () => {
    setIsSubmittingAll(true);
    try {
      const result = await api.submitAllIndexNowSitemap();
      if (result.overallSuccess) {
        showToast(`Successfully pushed ${result.urlCount} sitemap URLs to Bing & IndexNow network!`, 'success');
      } else {
        showToast('IndexNow submission finished with warnings. Review endpoint responses.', 'info');
      }
      await fetchStatus();
    } catch (err: any) {
      showToast(err.message || 'Failed to submit sitemap to IndexNow', 'error');
    } finally {
      setIsSubmittingAll(false);
    }
  };

  const handleSubmitCustomUrls = async () => {
    const lines = customUrlsText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) {
      showToast('Please enter at least one URL or path to submit.', 'info');
      return;
    }

    setIsSubmittingCustom(true);
    try {
      const result = await api.submitIndexNowUrls(lines);
      if (result.overallSuccess) {
        showToast(`Submitted ${result.urlCount} URLs to IndexNow engines!`, 'success');
        setCustomUrlsText('');
      } else {
        showToast('IndexNow received the payload with warnings.', 'info');
      }
      await fetchStatus();
    } catch (err: any) {
      showToast(err.message || 'Failed to submit URLs to IndexNow', 'error');
    } finally {
      setIsSubmittingCustom(false);
    }
  };

  const handleAddQuickRoute = (route: string) => {
    const current = customUrlsText.trim();
    if (!current) {
      setCustomUrlsText(route);
    } else {
      const existing = current.split('\n').map((l) => l.trim());
      if (!existing.includes(route)) {
        setCustomUrlsText(`${current}\n${route}`);
      }
    }
  };

  const activeKey = statusReport?.key || defaultKey;
  const activeHost = statusReport?.host || 'ultraplus.ai.studio';
  const keyLocationUrl = statusReport?.keyLocation || `https://${activeHost}/${activeKey}.txt`;

  return (
    <div className="space-y-6">
      {/* IndexNow Master Header & Status Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900/90 to-slate-950 border border-slate-800 shadow-xl space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-800/80">
          <div className="flex items-start gap-3">
            <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
              <Globe className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-white tracking-tight">IndexNow Instant Search Indexing</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Active Protocol
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                Direct integration with Microsoft Bing, Yandex, Seznam, and Naver search engines. Instantly notifies search crawlers when content, movies, series, or sitemaps update.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchStatus}
              disabled={isLoading}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Status</span>
            </button>
            <button
              onClick={handleSubmitAllSitemap}
              disabled={isSubmittingAll}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-cyan-600/20 transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmittingAll ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Push All Sitemap URLs</span>
            </button>
          </div>
        </div>

        {/* IndexNow Protocol Telemetry Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Key Verification Card */}
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-slate-400 text-xs">
              <span className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                IndexNow Key
              </span>
              <button
                onClick={handleCopyKey}
                className="text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Copy API Key"
              >
                {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            <p className="font-mono text-xs text-slate-200 bg-slate-900/90 px-2.5 py-1.5 rounded border border-slate-800 truncate">
              {activeKey}
            </p>
            <div className="flex items-center justify-between pt-1">
              <a
                href={`/${activeKey}.txt`}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-cyan-400 hover:underline flex items-center gap-1"
              >
                <span>View `/{activeKey}.txt`</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
              <button
                onClick={handleVerifyKeyFile}
                disabled={isVerifyingKey}
                className="text-[11px] font-semibold text-slate-300 hover:text-white px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer transition-colors"
              >
                {isVerifyingKey ? 'Checking...' : 'Verify Live'}
              </button>
            </div>
          </div>

          {/* Connected Search Engine Hubs */}
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-slate-400 text-xs">
              <span className="font-semibold flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-emerald-400" />
                Participating Search Hubs
              </span>
              <span className="text-[10px] text-emerald-400 font-bold">4 Endpoints Live</span>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {['Microsoft Bing', 'IndexNow.org', 'Yandex', 'Seznam.cz'].map((hub) => (
                <span
                  key={hub}
                  className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  {hub}
                </span>
              ))}
            </div>
            <p className="text-[10px] text-slate-500 pt-1">
              Submission to one IndexNow node automatically synchronizes across all partner search engines.
            </p>
          </div>

          {/* Submission Statistics */}
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-slate-400 text-xs">
              <span className="font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Indexing Telemetry
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {statusReport?.totalSubmissions || 0} batches
              </span>
            </div>
            <p className="text-xl font-extrabold text-white">
              {statusReport?.totalUrlsSubmitted || 0}{' '}
              <span className="text-xs font-normal text-slate-400">URLs indexed</span>
            </p>
            <div className="flex items-center gap-1 text-[10px] text-slate-400 pt-0.5">
              <Clock className="w-3 h-3 text-slate-500" />
              <span>Last push: {statusReport?.lastSubmissionTimestamp ? new Date(statusReport.lastSubmissionTimestamp).toLocaleTimeString() : 'Ready to push'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Manual & Custom URL Instant Push Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* URL Submission Form */}
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-bold text-white">Instant URL Submission</h3>
            </div>
            <span className="text-[11px] text-slate-400">1 URL per line or path</span>
          </div>

          <div>
            <textarea
              value={customUrlsText}
              onChange={(e) => setCustomUrlsText(e.target.value)}
              placeholder="e.g.&#10;/movies&#10;/series&#10;https://ultraplus.ai.studio/trending&#10;/genres/sci-fi"
              rows={5}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-slate-200 text-xs font-mono focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 placeholder:text-slate-600 resize-none"
            />
          </div>

          {/* Quick Route Selector Chips */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-slate-400">Quick-Select Hubs:</span>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
              {quickRoutes.map((route) => (
                <button
                  key={route}
                  type="button"
                  onClick={() => handleAddQuickRoute(route)}
                  className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 hover:text-white hover:border-cyan-500/50 transition-colors cursor-pointer font-mono"
                >
                  +{route}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setCustomUrlsText('')}
              disabled={!customUrlsText}
              className="text-xs text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              Clear
            </button>

            <button
              type="button"
              onClick={handleSubmitCustomUrls}
              disabled={isSubmittingCustom || !customUrlsText.trim()}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
            >
              {isSubmittingCustom ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>Submit to IndexNow</span>
            </button>
          </div>
        </div>

        {/* IndexNow Protocol Verification & Guidelines */}
        <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
          <div className="flex items-center gap-2">
            <CheckCheck className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Verification & Search Engine Specifications</h3>
          </div>

          <div className="space-y-3 text-xs text-slate-300">
            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Host Verification URL</div>
              <div className="font-mono text-cyan-300 break-all text-[11px]">{keyLocationUrl}</div>
              <div className="text-[10px] text-slate-500">
                Hosts the raw key content to prove ownership to Bing & IndexNow crawlers.
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Accepted HTTP Status Codes</div>
              <ul className="text-[11px] space-y-1 text-slate-300">
                <li className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  <span className="font-mono font-bold text-emerald-400">200 OK</span>: URLs submitted and processed.
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                  <span className="font-mono font-bold text-cyan-400">202 Accepted</span>: Valid key, URL queued for crawl.
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                  <span className="font-mono font-bold text-amber-400">429 Rate Limited</span>: Too many requests.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Submission Audit Log Table */}
      <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white">Recent IndexNow Submission Logs</h3>
          </div>
          <span className="text-[11px] text-slate-400">
            {statusReport?.history?.length || 0} recorded submissions
          </span>
        </div>

        {statusReport?.history && statusReport.history.length > 0 ? (
          <div className="space-y-3">
            {statusReport.history.map((log) => (
              <div
                key={log.id}
                className="p-4 rounded-xl bg-slate-950/80 border border-slate-800/80 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        log.overallSuccess
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                          : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                      }`}
                    >
                      {log.overallSuccess ? 'SUCCESS' : 'FAILED'}
                    </span>
                    <span className="font-mono text-slate-300 font-semibold">{log.urlCount} URLs</span>
                    <span className="text-slate-500">•</span>
                    <span className="text-slate-400">{new Date(log.timestamp).toLocaleString()}</span>
                  </div>

                  <span className="text-[11px] font-mono text-slate-500">{log.id}</span>
                </div>

                {/* Endpoint Breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 pt-1">
                  {log.results.map((res, i) => (
                    <div
                      key={i}
                      className="p-2 rounded-lg bg-slate-900 border border-slate-800/60 flex items-center justify-between text-[11px]"
                    >
                      <span className="truncate max-w-[120px] text-slate-300 font-mono" title={res.endpoint}>
                        {res.endpoint.replace('https://', '').replace('/indexnow', '')}
                      </span>
                      <span
                        className={`font-mono font-bold px-1.5 py-0.5 rounded text-[10px] ${
                          res.status === 200 || res.status === 202
                            ? 'text-emerald-400 bg-emerald-500/10'
                            : 'text-amber-400 bg-amber-500/10'
                        }`}
                      >
                        {res.status ? `HTTP ${res.status}` : 'Err'}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Sample URLs preview */}
                <div className="text-[11px] font-mono text-slate-400 bg-slate-900/50 p-2 rounded border border-slate-800/40 truncate">
                  {log.urls.slice(0, 4).join(', ')}
                  {log.urls.length > 4 && ` and ${log.urls.length - 4} more...`}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center rounded-xl bg-slate-950/40 border border-dashed border-slate-800 text-slate-400 text-xs space-y-2">
            <p>No recent submissions logged in memory.</p>
            <p className="text-slate-500">
              Click <strong className="text-slate-300">"Push All Sitemap URLs"</strong> above to trigger your first IndexNow broadcast.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
