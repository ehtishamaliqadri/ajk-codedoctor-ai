/**
 * AJK CodeDoctor AI — Cross-Platform Release Slot Registry & Archive Guards
 * Single source of truth for desktop installers, portable ZIPs, PHP CLI, and source packages.
 *
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

export type ReleaseCategory = 'installer' | 'portable_zip' | 'php_cli' | 'developer_source';
export type ReleaseOs = 'windows' | 'linux' | 'macos' | 'php' | 'source';
export type ReleaseArch = 'x64' | 'arm64' | 'universal' | 'any';
export type PackagePlatformKey = 'windows' | 'linux' | 'macos' | 'php_cli' | 'source_code';

export interface ReleaseSlotSpec {
  slot: string;
  label: string;
  category: ReleaseCategory;
  os: ReleaseOs;
  platformKey: PackagePlatformKey;
  arch: ReleaseArch;
  format: string;
  extensions: string[];
  adminGroup: string;
  installGuide: string;
}

export const RELEASE_SLOT_SPECS: ReleaseSlotSpec[] = [
  // --- Windows Installers & Portable ---
  {
    slot: 'windows_setup',
    label: 'Windows Installer (x64)',
    category: 'installer',
    os: 'windows',
    platformKey: 'windows',
    arch: 'x64',
    format: 'NSIS .exe',
    extensions: ['.exe'],
    adminGroup: 'Windows (x64 & ARM64)',
    installGuide: 'Double-click the .exe installer, follow the setup wizard, and launch AJK CodeDoctor AI from the Start Menu.',
  },
  {
    slot: 'windows_setup_arm64',
    label: 'Windows Installer (ARM64)',
    category: 'installer',
    os: 'windows',
    platformKey: 'windows',
    arch: 'arm64',
    format: 'NSIS .exe',
    extensions: ['.exe'],
    adminGroup: 'Windows (x64 & ARM64)',
    installGuide: 'Run on Windows 11 ARM64 systems and follow the installation wizard.',
  },
  {
    slot: 'windows_msi',
    label: 'Windows Enterprise MSI (x64)',
    category: 'installer',
    os: 'windows',
    platformKey: 'windows',
    arch: 'x64',
    format: 'Windows .msi',
    extensions: ['.msi'],
    adminGroup: 'Windows (x64 & ARM64)',
    installGuide: 'Install interactively or silently via msiexec /i AJK-CodeDoctor-AI-0.1.0.msi.',
  },
  {
    slot: 'windows_portable',
    label: 'Windows Portable Executable (x64)',
    category: 'portable_zip',
    os: 'windows',
    platformKey: 'windows',
    arch: 'x64',
    format: 'Portable .exe / .zip',
    extensions: ['.exe', '.zip'],
    adminGroup: 'Windows (x64 & ARM64)',
    installGuide: 'Run directly without installation; app settings persist in your local user directory.',
  },
  {
    slot: 'windows_portable_arm64',
    label: 'Windows Portable Executable (ARM64)',
    category: 'portable_zip',
    os: 'windows',
    platformKey: 'windows',
    arch: 'arm64',
    format: 'Portable .exe',
    extensions: ['.exe'],
    adminGroup: 'Windows (x64 & ARM64)',
    installGuide: 'Run directly on Windows ARM64 without installation.',
  },
  {
    slot: 'windows_zip',
    label: 'Windows Portable ZIP (x64)',
    category: 'portable_zip',
    os: 'windows',
    platformKey: 'windows',
    arch: 'x64',
    format: 'Portable .zip',
    extensions: ['.zip'],
    adminGroup: 'Windows (x64 & ARM64)',
    installGuide: 'Extract the entire ZIP folder (including resources/) and launch "AJK CodeDoctor AI.exe".',
  },
  {
    slot: 'windows_zip_arm64',
    label: 'Windows Portable ZIP (ARM64)',
    category: 'portable_zip',
    os: 'windows',
    platformKey: 'windows',
    arch: 'arm64',
    format: 'Portable .zip',
    extensions: ['.zip'],
    adminGroup: 'Windows (x64 & ARM64)',
    installGuide: 'Extract all files on Windows ARM64 and launch "AJK CodeDoctor AI.exe".',
  },

  // --- Linux Installers & Portable ---
  {
    slot: 'linux_appimage',
    label: 'Linux AppImage (x64)',
    category: 'installer',
    os: 'linux',
    platformKey: 'linux',
    arch: 'x64',
    format: '.AppImage',
    extensions: ['.appimage'],
    adminGroup: 'Linux (x64 & ARM64)',
    installGuide: 'Run chmod +x AJK-CodeDoctor-AI-*.AppImage && ./AJK-CodeDoctor-AI-*.AppImage.',
  },
  {
    slot: 'linux_appimage_arm64',
    label: 'Linux AppImage (ARM64)',
    category: 'installer',
    os: 'linux',
    platformKey: 'linux',
    arch: 'arm64',
    format: '.AppImage',
    extensions: ['.appimage'],
    adminGroup: 'Linux (x64 & ARM64)',
    installGuide: 'Run chmod +x AJK-CodeDoctor-AI-*arm64*.AppImage && ./AJK-CodeDoctor-AI-*arm64*.AppImage.',
  },
  {
    slot: 'linux_deb',
    label: 'Linux Debian/Ubuntu Package (x64)',
    category: 'installer',
    os: 'linux',
    platformKey: 'linux',
    arch: 'x64',
    format: '.deb',
    extensions: ['.deb'],
    adminGroup: 'Linux (x64 & ARM64)',
    installGuide: 'Install via sudo apt install ./AJK-CodeDoctor-AI-*.deb or dpkg -i.',
  },
  {
    slot: 'linux_deb_arm64',
    label: 'Linux Debian/Ubuntu Package (ARM64)',
    category: 'installer',
    os: 'linux',
    platformKey: 'linux',
    arch: 'arm64',
    format: '.deb',
    extensions: ['.deb'],
    adminGroup: 'Linux (x64 & ARM64)',
    installGuide: 'Install on ARM64 Linux via sudo apt install ./AJK-CodeDoctor-AI-*arm64*.deb.',
  },
  {
    slot: 'linux_rpm',
    label: 'Linux Fedora/RHEL Package (x64)',
    category: 'installer',
    os: 'linux',
    platformKey: 'linux',
    arch: 'x64',
    format: '.rpm',
    extensions: ['.rpm'],
    adminGroup: 'Linux (x64 & ARM64)',
    installGuide: 'Install via sudo dnf install ./AJK-CodeDoctor-AI-*.rpm or rpm -ivh.',
  },
  {
    slot: 'linux_zip',
    label: 'Linux Portable ZIP (x64)',
    category: 'portable_zip',
    os: 'linux',
    platformKey: 'linux',
    arch: 'x64',
    format: 'Portable .zip',
    extensions: ['.zip'],
    adminGroup: 'Linux (x64 & ARM64)',
    installGuide: 'Extract the ZIP and execute ./ajk-codedoctor-ai from the extracted directory.',
  },
  {
    slot: 'linux_zip_arm64',
    label: 'Linux Portable ZIP (ARM64)',
    category: 'portable_zip',
    os: 'linux',
    platformKey: 'linux',
    arch: 'arm64',
    format: 'Portable .zip',
    extensions: ['.zip'],
    adminGroup: 'Linux (x64 & ARM64)',
    installGuide: 'Extract the ARM64 ZIP and execute ./ajk-codedoctor-ai.',
  },
  {
    slot: 'linux_tar',
    label: 'Linux Tarball Archive (x64)',
    category: 'portable_zip',
    os: 'linux',
    platformKey: 'linux',
    arch: 'x64',
    format: '.tar.gz',
    extensions: ['.tar.gz', '.tgz'],
    adminGroup: 'Linux (x64 & ARM64)',
    installGuide: 'Run tar -xzf AJK-CodeDoctor-AI-*.tar.gz and execute ./ajk-codedoctor-ai.',
  },

  // --- macOS Installers & Portable ---
  {
    slot: 'mac_dmg',
    label: 'macOS Disk Image (Intel x64)',
    category: 'installer',
    os: 'macos',
    platformKey: 'macos',
    arch: 'x64',
    format: '.dmg',
    extensions: ['.dmg'],
    adminGroup: 'macOS (Intel & Apple Silicon)',
    installGuide: 'Open the .dmg and drag AJK CodeDoctor AI.app into your Applications folder.',
  },
  {
    slot: 'mac_dmg_arm64',
    label: 'macOS Disk Image (Apple Silicon)',
    category: 'installer',
    os: 'macos',
    platformKey: 'macos',
    arch: 'arm64',
    format: '.dmg',
    extensions: ['.dmg'],
    adminGroup: 'macOS (Intel & Apple Silicon)',
    installGuide: 'Open the Apple Silicon .dmg on M1/M2/M3/M4 Macs and drag the app to Applications.',
  },
  {
    slot: 'mac_pkg',
    label: 'macOS Package Installer',
    category: 'installer',
    os: 'macos',
    platformKey: 'macos',
    arch: 'universal',
    format: '.pkg',
    extensions: ['.pkg'],
    adminGroup: 'macOS (Intel & Apple Silicon)',
    installGuide: 'Run the .pkg installer wizard to install AJK CodeDoctor AI system-wide.',
  },
  {
    slot: 'mac_zip',
    label: 'macOS Portable ZIP (Intel x64)',
    category: 'portable_zip',
    os: 'macos',
    platformKey: 'macos',
    arch: 'x64',
    format: 'Portable .zip',
    extensions: ['.zip'],
    adminGroup: 'macOS (Intel & Apple Silicon)',
    installGuide: 'Unzip and move AJK CodeDoctor AI.app into Applications (or launch directly).',
  },
  {
    slot: 'mac_zip_arm64',
    label: 'macOS Portable ZIP (Apple Silicon)',
    category: 'portable_zip',
    os: 'macos',
    platformKey: 'macos',
    arch: 'arm64',
    format: 'Portable .zip',
    extensions: ['.zip'],
    adminGroup: 'macOS (Intel & Apple Silicon)',
    installGuide: 'Unzip on Apple Silicon Macs and open AJK CodeDoctor AI.app.',
  },

  // --- Optional Release-Attached CLI & Source Slots ---
  {
    slot: 'php_cli',
    label: 'PHP 8.2+ CLI Engine ZIP',
    category: 'php_cli',
    os: 'php',
    platformKey: 'php_cli',
    arch: 'any',
    format: 'PHP CLI .zip',
    extensions: ['.zip'],
    adminGroup: 'CLI & Source Archives',
    installGuide: 'Unzip, run composer install inside AJK-CodeDoctor-AI/, and execute php cli.php.',
  },
  {
    slot: 'developer_source',
    label: 'Developer Source Code ZIP',
    category: 'developer_source',
    os: 'source',
    platformKey: 'source_code',
    arch: 'any',
    format: 'Source .zip',
    extensions: ['.zip'],
    adminGroup: 'CLI & Source Archives',
    installGuide: 'Unzip, run npm ci, build with npm run build, and launch via npm start.',
  },
];

export const RELEASE_SLOT_MAP: Record<string, ReleaseSlotSpec> = Object.fromEntries(
  RELEASE_SLOT_SPECS.map((spec) => [spec.slot, spec])
);

export const SLOT_EXTENSION_MAP: Record<string, string[]> = Object.fromEntries(
  RELEASE_SLOT_SPECS.map((spec) => [spec.slot, spec.extensions])
);

export function getPlatformForSlot(slot: string): PackagePlatformKey {
  const norm = slot.toLowerCase();
  if (RELEASE_SLOT_MAP[norm]) return RELEASE_SLOT_MAP[norm].platformKey;
  if (norm === 'setup' || norm === 'portable' || norm.startsWith('windows')) return 'windows';
  if (norm.startsWith('linux')) return 'linux';
  if (norm.startsWith('mac')) return 'macos';
  if (norm.includes('php_cli')) return 'php_cli';
  return 'source_code';
}

export function isDesktopBinarySlot(slot: string): boolean {
  const norm = slot.toLowerCase();
  return norm === 'setup' || norm === 'portable' || norm.startsWith('windows_') || norm.startsWith('linux_') || norm.startsWith('mac_');
}

export function inspectZipEntriesForDesktopSlot(entries: string[]): { valid: boolean; reason?: string } {
  if (!entries.length) {
    return { valid: false, reason: 'ZIP archive is empty.' };
  }
  const normalized = entries.map((e) => e.replace(/\\/g, '/').toLowerCase());
  const hasDesktopMarkers = normalized.some(
    (e) =>
      e.endsWith('.exe') ||
      e.includes('resources/app.asar') ||
      e.includes('contents/macos/') ||
      e.includes('.app/') ||
      e.endsWith('/ajk codedoctor ai') ||
      e.endsWith('/ajk-codedoctor-ai') ||
      e.includes('libffmpeg.so') ||
      e.includes('chrome_100_percent.pak') ||
      e.includes('electron.exe') ||
      e.includes('readme-windows.txt') ||
      e.includes('readme-linux.txt') ||
      e.includes('readme-macos.txt')
  );
  const hasPhpCliMarkers = normalized.some(
    (e) =>
      e === 'cli.php' ||
      e.endsWith('/cli.php') ||
      e.endsWith('/router.php') ||
      e.includes('app/scanners/') ||
      e.includes('server/saas/') ||
      e === 'package.json'
  );
  if (hasPhpCliMarkers && !hasDesktopMarkers) {
    return {
      valid: false,
      reason:
        'Uploaded ZIP appears to be a PHP CLI or source code archive rather than a compiled desktop application distribution. Upload desktop builds to OS slots and PHP CLI / Developer Source to their dedicated packages.',
    };
  }
  if (!hasDesktopMarkers) {
    return {
      valid: false,
      reason:
        'Uploaded desktop ZIP does not contain recognizable compiled Electron/desktop runtime files (executable, app.asar, or macOS .app bundle).',
    };
  }
  return { valid: true };
}
