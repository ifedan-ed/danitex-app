// Copied from web/src/complabs/linux/packages.ts; keep the two in step.
// Software on the lab's computer: the Ubuntu archive (the repository apt
// installs .deb packages from), Flathub (where Flatpak apps come from),
// what is installed and from where, and what the computer knows of the
// archive (its package lists, brought up to date by `apt update`). The
// names, sources and kinds of message are Ubuntu 24.04's; versions and
// sizes are close to the real ones but are the lab's own, since the archive
// changes every week. No React here.

export type Source = 'deb' | 'flatpak';

// One program as a repository offers it.
export interface Offer {
  // The package name (apt) or application ID (Flatpak).
  id: string;
  source: Source;
  // The app's name, as the app grid and the Software window show it.
  // Command-line tools have none and are not in the app grid.
  app?: string;
  summary: string;
  version: string;
  // Download and installed sizes, in kB.
  kb: number;
  installedKb: number;
  // apt asks before installing other packages this one needs.
  deps: readonly string[];
  // For a deb: the part of the archive (main is Canonical's own, universe
  // the community's). For a Flatpak: whether Flathub has verified the
  // developer.
  section?: 'main' | 'universe';
  verified?: boolean;
  // The program a command-line tool gives, when it is not the package's name.
  command?: string;
  // The version the computer's old package lists still name, when it has
  // been replaced in the archive since: apt asks the archive for a file
  // that is no longer there until `apt update` is run.
  previous?: string;
}

export interface Installed { source: Source; version: string }

export interface Pkgs {
  installed: Readonly<Record<string, Installed>>;
  // Whether `apt update` (or Software's refresh) has been run since the
  // archive last changed. Out of date, apt can still find a package but
  // may fetch a version the archive no longer has.
  listsFresh: boolean;
  // The kernel the computer is running, and the newest one installed: a
  // new kernel is only used after a restart.
  running: string;
}

const deb = (id: string, summary: string, version: string, kb: number, installedKb: number, more: Partial<Offer> = {}): Offer =>
  ({ id, source: 'deb', summary, version, kb, installedKb, deps: [], section: 'universe', ...more });
const flat = (id: string, app: string, summary: string, version: string, kb: number, verified = true): Offer =>
  ({ id, source: 'flatpak', app, summary, version, kb, installedKb: kb * 3, deps: [], verified });

// What the Ubuntu archive offers that the lab's tasks use.
export const archive: readonly Offer[] = [
  deb('tree', 'displays an indented directory tree, in color', '2.1.1-2ubuntu3', 47, 111),
  deb('vlc', 'multimedia player and streamer', '3.0.20-3build6', 1890, 6420, { app: 'VLC media player', deps: ['vlc-bin', 'vlc-plugin-base', 'vlc-plugin-video-output'] }),
  deb('gimp', 'GNU Image Manipulation Program', '2.10.36-3ubuntu0.24.04.1', 4930, 20480, { app: 'GNU Image Manipulation Program', deps: ['gimp-data', 'libgimp2.0t64'], previous: '2.10.36-3ubuntu0.24.04.0' }),
  deb('inkscape', 'vector-based drawing program', '1.2.2-2ubuntu12', 15300, 92100, { app: 'Inkscape', deps: ['libinkscape-base'], previous: '1.2.2-2ubuntu11' }),
  deb('geany', 'fast and lightweight IDE', '2.0-1', 640, 2530, { app: 'Geany', deps: ['geany-common'] }),
  deb('stellarium', 'real-time photo-realistic sky generator', '23.4-1', 1420, 4180, { app: 'Stellarium', deps: ['stellarium-data'] }),
  deb('gcompris-qt', 'educational games for small children', '4.0-1', 2480, 9930, { app: 'GCompris', deps: ['gcompris-qt-data'] }),
  deb('htop', 'interactive processes viewer', '3.3.0-4build1', 171, 434, { section: 'main' }),
  deb('cowsay', 'configurable talking cow', '3.03+dfsg2-8', 18, 93),
  deb('python3', 'interactive high-level object-oriented language (default python3 version)', '3.12.3-0ubuntu2', 24, 92, { section: 'main' }),
  deb('nano', 'small, friendly text editor inspired by Pico', '7.2-2ubuntu0.1', 280, 881, { section: 'main' }),
  deb('libreoffice-writer', 'office productivity suite -- word processor', '4:24.2.6-0ubuntu0.24.04.1', 9240, 32200, { app: 'LibreOffice Writer', section: 'main' }),
  deb('openssl', 'Secure Sockets Layer toolkit - cryptographic utility', '3.0.13-0ubuntu3.4', 1150, 2240, { section: 'main' }),
  deb('linux-image-generic', 'Generic Linux kernel image', '6.8.0-48.48', 11, 14, { section: 'main' }),
];

export const flathub: readonly Offer[] = [
  flat('org.gimp.GIMP', 'GNU Image Manipulation Program', 'Create images and edit photographs', '2.10.38', 118000),
  flat('org.videolan.VLC', 'VLC media player', 'VLC media player, the open-source multimedia framework', '3.0.21', 52000),
  flat('org.inkscape.Inkscape', 'Inkscape', 'Vector graphics editor', '1.4', 96000),
  flat('org.kde.gcompris', 'GCompris', 'Multi-activity educational game for children 2 to 10', '4.2', 410000),
  flat('org.stellarium.Stellarium', 'Stellarium', 'Planetarium software that shows a realistic sky in 3D', '24.3', 168000),
  flat('org.gnome.Chess', 'Chess', 'Play the classic two-player board game of chess', '46.0', 3400),
];

export const offers: readonly Offer[] = [...archive, ...flathub];
export const offerOf = (id: string, source?: Source) => offers.find((o) => o.id === id && (!source || o.source === source));

// The kernel before and after this week's update.
export const KERNEL_NEW = '6.8.0-48-generic';

// What is upgradable once the computer knows the archive is newer: the
// package, the version installed, the version offered.
export interface Upgrade { id: string; from: string; to: string; security: boolean }

// The packages on the computer as Ubuntu installs it, at the versions
// before this week's updates.
export function standard(running: string): Pkgs {
  const at = (version: string): Installed => ({ source: 'deb', version });
  return {
    installed: {
      python3: at('3.12.3-0ubuntu2'), nano: at('7.2-2ubuntu0.1'), 'libreoffice-writer': at('4:24.2.5-0ubuntu0.24.04.2'),
      openssl: at('3.0.13-0ubuntu3.2'), 'linux-image-generic': at(running.replace(/-generic$/, '').replace(/-(\d+)$/, '-$1.$1')),
    },
    listsFresh: false,
    running,
  };
}

export function upgrades(p: Pkgs): Upgrade[] {
  const out: Upgrade[] = [];
  for (const [id, have] of Object.entries(p.installed)) {
    if (have.source !== 'deb') continue;
    const o = offerOf(id, 'deb');
    if (o && o.version !== have.version) out.push({ id, from: have.version, to: o.version, security: id === 'openssl' || id === 'linux-image-generic' });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

// The newest kernel installed, as `uname -r` will name it after a restart.
export function kernelInstalled(p: Pkgs): string {
  const v = p.installed['linux-image-generic']?.version ?? '';
  const m = /^(\d+\.\d+\.\d+-\d+)/.exec(v);
  return m ? `${m[1]}-generic` : p.running;
}

export const restartNeeded = (p: Pkgs) => kernelInstalled(p) !== p.running;

export function isInstalled(p: Pkgs, id: string, source?: Source): boolean {
  const i = p.installed[id];
  return i !== undefined && (!source || i.source === source);
}

// Whether an app (by its name in the grid) is installed from anywhere.
export function appInstalled(p: Pkgs, app: string): boolean {
  return offers.some((o) => o.app === app && isInstalled(p, o.id, o.source));
}

export function install(p: Pkgs, o: Offer): Pkgs {
  return { ...p, installed: { ...p.installed, [o.id]: { source: o.source, version: o.version } } };
}

export function uninstall(p: Pkgs, id: string): Pkgs {
  const { [id]: _gone, ...installed } = p.installed;
  return { ...p, installed };
}

export function upgradeAll(p: Pkgs): Pkgs {
  let work = p;
  for (const u of upgrades(p)) work = install(work, offerOf(u.id, 'deb') as Offer);
  return work;
}

// The apps the grid shows: the lab's own and every installed app.
export function installedApps(p: Pkgs): Offer[] {
  const seen = new Set<string>();
  const out: Offer[] = [];
  for (const o of offers) {
    if (!o.app || !isInstalled(p, o.id, o.source) || seen.has(`${o.app}/${o.source}`)) continue;
    seen.add(`${o.app}/${o.source}`);
    out.push(o);
  }
  return out;
}

// The programs a package puts on the command line, for "command not found".
export function commandOf(o: Offer): string | undefined {
  if (o.source !== 'deb' || o.app) return undefined;
  return o.command ?? o.id;
}

// Software's search: by name, ID or summary, every word.
export function search(words: string): Offer[] {
  const ws = words.toLowerCase().split(/\s+/).filter(Boolean);
  if (ws.length === 0) return [];
  return offers.filter((o) => o.app && ws.every((w) => `${o.app} ${o.id} ${o.summary}`.toLowerCase().includes(w)));
}

// "1,890 kB" and "6,420 kB" as apt writes them.
export function kbSize(kb: number): string {
  if (kb >= 1000) return `${(kb / 1000).toFixed(1)} MB`;
  return `${kb} kB`;
}
