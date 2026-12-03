// ULTRA+ Windows Desktop Application Release Configuration
// Set VITE_WINDOWS_DESKTOP_DOWNLOAD_URL only when a signed Electron Setup.exe artifact is published.

export interface WindowsDesktopReleaseConfig {
  isPublished: boolean;
  downloadUrl: string | null;
  fileName: string;
  version: string | null;
  fileSize: string | null;
  publisher: string;
  supportedOS: string;
  architecture: string;
  updateBehavior: string;
}

const configuredUrl =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_WINDOWS_DESKTOP_DOWNLOAD_URL
    ? String(import.meta.env.VITE_WINDOWS_DESKTOP_DOWNLOAD_URL).trim()
    : '';

const isValidExecutableUrl =
  configuredUrl.length > 0 &&
  /^https?:\/\//i.test(configuredUrl) &&
  /\.exe(\?.*)?$/i.test(configuredUrl);

export const WINDOWS_DESKTOP_RELEASE: WindowsDesktopReleaseConfig = {
  isPublished: isValidExecutableUrl,
  downloadUrl: isValidExecutableUrl ? configuredUrl : null,
  fileName: 'ULTRA+ Setup.exe',
  version: isValidExecutableUrl ? (import.meta.env?.VITE_WINDOWS_DESKTOP_VERSION || null) : null,
  fileSize: isValidExecutableUrl ? (import.meta.env?.VITE_WINDOWS_DESKTOP_SIZE || null) : null,
  publisher: 'ULTRAGLITCH',
  supportedOS: 'Windows 10 & Windows 11',
  architecture: '64-bit (x64 / ARM64)',
  updateBehavior: 'Automatic background delta updates once released',
};
