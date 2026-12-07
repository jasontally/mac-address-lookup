/**
 * Pre-rendered changelog page: what changed in the site and data.
 */

import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { escapeHtml, SITE } from './page-template.mjs';

const BOOT = `(function () {
        try {
          var mode = localStorage.getItem('mal.theme');
          if (mode === 'light' || mode === 'dark') document.documentElement.dataset.mode = mode;
        } catch (error) {
          /* storage unavailable; system preference applies */
        }
      })();`;

export const CHANGELOG_ENTRIES = [
  {
    date: '2026-12-03',
    title: 'Microsoft NLB and special-purpose MAC recognition',
    items: [
      'Recognise Microsoft Network Load Balancing virtual MAC addresses: 02-BF for unicast cluster inbound traffic (unknown unicast flooding), 02-01..02-20 for per-node outbound source MACs (known unicast), 03-BF for multicast cluster inbound traffic, and 01-00-5E-7F for IGMP multicast.',
      'Recognise other commonly used special-purpose MACs: VRRP/CARP virtual routers, Cisco HSRP and GLBP, IPv4 and IPv6 multicast, broadcast, all-zero, IEEE 802.1 reserved bridge protocols, Cisco CDP, and Cisco PVST+.',
      'Stop flagging these addresses as randomized or unregistered; show a special-address badge and explanation instead.',
      'Add batch summary counts and export flags for special-purpose addresses.',
      'Add this changelog page, linked from the site footer, included in the sitemap, with per-page change dates preserved across deploys.',
    ],
  },
];

export function renderChangelogEntries(entries = CHANGELOG_ENTRIES) {
  return entries
    .map(
      (entry) =>
        `        <section class="changelog-entry">` +
        `<h2>${escapeHtml(entry.date)} — ${escapeHtml(entry.title)}</h2>` +
        `<ul>` +
        entry.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('') +
        `</ul>` +
        `</section>`,
    )
    .join('\n');
}

export function renderChangelogPage({ assets, dataUpdated = null, entries = CHANGELOG_ENTRIES }) {
  const body = renderChangelogEntries(entries);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Changelog | MAC Address Lookup</title>
    <meta name="description" content="What changed in MAC Address Lookup: data updates, features, and fixes." />
    <link rel="canonical" href="${SITE}/changelog" />
    <link rel="ai-catalog" href="/.well-known/ai-catalog.json" type="application/ai-catalog+json" />
    <meta name="theme-color" content="#fbfbfb" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#1b1b1b" media="(prefers-color-scheme: dark)" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="MAC Address Lookup" />
    <meta property="og:title" content="Changelog | MAC Address Lookup" />
    <meta property="og:description" content="What changed in MAC Address Lookup." />
    <meta property="og:url" content="${SITE}/changelog" />
    <meta property="og:image" content="${SITE}/og-card.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="MAC Address Lookup" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <style>
      html { background: #fbfbfb; }
      html[data-mode='dark'] { background: #0f0f0f; }
      @media (prefers-color-scheme: dark) {
        html:not([data-mode='light']) { background: #0f0f0f; }
      }
    </style>
    <script>
      ${BOOT}
      window.__malWorker = '${escapeHtml(assets.workerFile)}';
    </script>
    <link rel="stylesheet" href="${assets.cssFile}" />
    <script type="module" src="${assets.staticFile ?? assets.appFile}"></script>
  </head>
  <body data-static-page="true">
    <a class="skip-link" href="#main" data-i18n="a11y.skip">Skip to content</a>

    <header class="site-header">
      <div class="container">
        <a class="wordmark" href="/" data-i18n="nav.brand">MAC Address Lookup</a>
        <div class="header-actions">
          <a class="button button--ghost button--icon" href="/help" data-i18n-title="nav.help" aria-label="Help and documentation" title="Help and documentation">?</a>
          <select id="locale-picker" class="locale-picker" aria-label="Language" data-i18n-aria="a11y.language">
          </select>
          <button type="button" id="theme-toggle" class="button button--ghost button--icon" data-i18n-title="nav.theme" aria-label="Toggle theme">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
              <path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 12.5V2.5a5.5 5.5 0 0 1 0 11Z" />
            </svg>
          </button>
        </div>
      </div>
    </header>

    <main id="main">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb" data-i18n-aria="a11y.breadcrumb">
          <a href="/" data-i18n="nav.brand">MAC Address Lookup</a> <span aria-hidden="true">/</span> <span>Changelog</span>
        </nav>
        <section class="prose">
          <h1>Changelog</h1>
          <p class="lede">A record of notable changes to MAC Address Lookup.</p>
${body}
        </section>
      </div>
    </main>

    <footer class="site-footer">
      <div class="container">
        <p>
          <span data-i18n="footer.dataSources">Data: IEEE Registration Authority registries; historical changes from</span>
          <a href="https://github.com/runZeroInc/mac-tracker" rel="noopener">runZero mac-tracker</a> <span data-i18n="footer.license">(MIT).</span>
          <span data-i18n="footer.bundled">Bundled software:</span> <a href="https://github.com/hyparam/hyparquet" rel="noopener">hyparquet</a> <span data-i18n="footer.license">(MIT).</span>
        </p>
        <p>
          <span data-i18n="footer.dataNote">All lookups run in your browser, and the addresses you look up are never processed by a server.</span>
          <span data-i18n="footer.refreshed">Data refreshed</span>
          ${
            dataUpdated
              ? `<time class="footer-date" datetime="${escapeHtml(dataUpdated)}">${escapeHtml(dataUpdated)}</time>`
              : ''
          }
          <a href="/help" data-i18n="footer.help">Help &amp; documentation</a> ·
          <a href="/changelog">Changelog</a> ·
          <a href="https://github.com/jasontally/mac-address-lookup" rel="noopener" data-i18n="footer.source">Source on GitHub</a> ·
          <a href="/privacy">Privacy</a> ·
          <a href="/terms">Terms</a> ·
          <a href="/changelog">Changelog</a>
        </p>
      </div>
    </footer>
  </body>
</html>
`;
}

export async function writeChangelogPage({ distDir, assets, dataUpdated = null, entries = CHANGELOG_ENTRIES }) {
  await writeFile(path.join(distDir, 'changelog.html'), renderChangelogPage({ assets, dataUpdated, entries }));
  return entries;
}

// Aliases for callers that use other names.
export const renderChangelog = renderChangelogPage;
export const writeChangelog = writeChangelogPage;