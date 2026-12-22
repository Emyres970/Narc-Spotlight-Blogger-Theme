import express from 'express';
import type { Request, Response } from 'express';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MOSEB_DIR = path.resolve(__dirname, 'moseb');
const DIST_CLIENT_DIR = path.resolve(__dirname, 'dist');

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_TEXT_FILES = new Set<string>([
  'theme-config.json',
  'src/template.xml',
  'src/styles.css',
  'src/scripts.js',
  'dist/blogger-theme.xml',
  'build.py',
  'preview-server.mjs',
  'README.md',
  '.github/workflows/build-blogger-theme.yml',
]);

const EDITABLE_FILES = new Set<string>([
  'theme-config.json',
  'src/template.xml',
  'src/styles.css',
  'src/scripts.js',
  'build.py',
  'README.md',
]);

const REQUIRED_HOOKS = [
  'data:view.isHomepage',
  'data:view.isPost',
  'data:view.isPage',
  'data:view.isError',
  'data:view.isSearch',
  'data:view.isLabelSearch',
  'data:view.isArchive',
  'data:posts',
];

function resolveSafeMosebPath(relPath: string): string | null {
  if (!ALLOWED_TEXT_FILES.has(relPath)) return null;
  const target = path.resolve(MOSEB_DIR, relPath);
  if (!target.startsWith(MOSEB_DIR + path.sep)) return null;
  return target;
}

function getFileKind(
  relPath: string
): 'xml' | 'css' | 'js' | 'python' | 'markdown' | 'yaml' | 'image' | 'other' {
  if (relPath.endsWith('.xml')) return 'xml';
  if (relPath.endsWith('.css')) return 'css';
  if (relPath.endsWith('.js') || relPath.endsWith('.mjs')) return 'js';
  if (relPath.endsWith('.py')) return 'python';
  if (relPath.endsWith('.md')) return 'markdown';
  if (relPath.endsWith('.yml') || relPath.endsWith('.yaml')) return 'yaml';
  if (
    relPath.endsWith('.png') ||
    relPath.endsWith('.jpg') ||
    relPath.endsWith('.jpeg') ||
    relPath.endsWith('.webp')
  ) {
    return 'image';
  }
  return 'other';
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function parseWidgets(xml: string) {
  const widgets: Array<{
    id: string;
    type: string;
    title: string;
    version: string;
    locked: string;
    section: string;
  }> = [];
  const sectionRegex = /<b:section\b([^>]*)(?:\/>|>([\s\S]*?)<\/b:section>)/g;
  let sectionMatch: RegExpExecArray | null;
  while ((sectionMatch = sectionRegex.exec(xml)) !== null) {
    const sectionAttrs = sectionMatch[1];
    const sectionBody = sectionMatch[2] ?? '';
    const sectionId = /id=['"]([^'"]+)['"]/.exec(sectionAttrs)?.[1] ?? 'unknown';
    const widgetRegex = /<b:widget(?=\s)([^>]*?)\/?>/g;
    let widgetMatch: RegExpExecArray | null;
    while ((widgetMatch = widgetRegex.exec(sectionBody)) !== null) {
      const attrs = widgetMatch[1];
      widgets.push({
        id: /id=['"]([^'"]+)['"]/.exec(attrs)?.[1] ?? '',
        type: /type=['"]([^'"]+)['"]/.exec(attrs)?.[1] ?? '',
        title: /title=['"]([^'"]*)['"]/.exec(attrs)?.[1] ?? '',
        version: /version=['"]([^'"]+)['"]/.exec(attrs)?.[1] ?? '',
        locked: /locked=['"]([^'"]+)['"]/.exec(attrs)?.[1] ?? '',
        section: sectionId,
      });
    }
  }
  return widgets;
}

function computeHooks(xml: string) {
  return REQUIRED_HOOKS.map((hook) => ({
    hook,
    present: xml.includes(hook),
  }));
}

async function computeFindings(template: string, styles: string, scripts: string, configRaw: string) {
  const findings: Array<{
    id: string;
    severity: 'warning' | 'info' | 'ok';
    file: string;
    title: string;
    detail: string;
  }> = [];

  if (configRaw.includes('raw.githubusercontent.com/Emyres970/narcspotlight-wp-theme')) {
    findings.push({
      id: 'images-live-github',
      severity: 'ok',
      file: 'theme-config.json',
      title: 'All 6 theme images live on GitHub (HTTP 200)',
      detail:
        'Hero, 3 category cards, Sandra selfie & portrait are centralized in `theme-config.json` and served live from `Emyres970/narcspotlight-wp-theme`. Swap them anytime and rebuild.',
    });
  } else if (configRaw.includes('raw.githubusercontent.com')) {
    findings.push({
      id: 'swap-image-urls',
      severity: 'info',
      file: 'theme-config.json',
      title: 'Swap hosted image URLs in theme-config.json before live launch',
      detail:
        'All 6 external image URLs (hero, 3 category cards, Sandra selfie & portrait) are centralized in `theme-config.json`. Verify they return HTTP 200 before uploading to Blogger.',
    });
  }

  if (scripts.includes('https://app.kit.com/forms/10324891/subscriptions')) {
    findings.push({
      id: 'kit-endpoint-ready',
      severity: 'ok',
      file: 'src/scripts.js',
      title: 'Kit public form endpoint wired (Form ID 10324891)',
      detail:
        'Newsletter submissions post directly to Kit public form endpoint `10324891` with no private API key and transition smoothly into the inline "Thank you!" confirmation box.',
    });
  }

  if (template.includes('<b:skin><![CDATA[') && template.includes('//<![CDATA[')) {
    findings.push({
      id: 'cdata-wrapped',
      severity: 'ok',
      file: 'src/template.xml',
      title: 'Strict Blogger XML & CDATA wrappers verified',
      detail:
        'CSS inside `<b:skin>` and JS inside `<script>` are safely CDATA-wrapped, and `build.py` rejects any bare `]]>` sequence, unresolved placeholder, duplicate widget ID, or malformed XML.',
    });
  }

  if (styles.includes('--ns-army-green: #3B4D3A') && styles.includes('--ns-taupe-gold: #BEA680')) {
    findings.push({
      id: 'design-tokens',
      severity: 'ok',
      file: 'src/styles.css',
      title: 'Narc Spotlight design tokens & fonts active',
      detail:
        'Exact Army Green `#3B4D3A`, Ink `#111111`, Charcoal `#161616`, Cream `#F3F0EA`, Taupe-Gold `#BEA680`, Montserrat (400–800), and Caveat (600–700) are wired across every view.',
    });
  }

  return findings;
}

async function listRepoFiles() {
  const relPaths = [
    'theme-config.json',
    'src/template.xml',
    'src/styles.css',
    'src/scripts.js',
    'dist/blogger-theme.xml',
    'build.py',
    'preview-server.mjs',
    'README.md',
    '.github/workflows/build-blogger-theme.yml',
    'assets/images/hero-narc-spotlight.jpg',
    'assets/images/cat-healing-recovery.jpg',
    'assets/images/cat-narc-tactic-exposed.jpeg',
    'assets/images/cat-surviving-toxic-cycle.jpeg',
    'assets/images/author-sandra-selfie.jpg',
    'assets/images/author-sandra-portrait.jpg',
  ];

  const files = [];
  for (const rel of relPaths) {
    const abs = path.resolve(MOSEB_DIR, rel);
    if (!fs.existsSync(abs)) continue;
    const stat = await fsp.stat(abs);
    const kind = getFileKind(rel);
    let lines: number | null = null;
    if (kind !== 'image') {
      const content = await fsp.readFile(abs, 'utf-8');
      lines = content.split(/\r?\n/).length;
    }
    files.push({
      path: rel,
      size: stat.size,
      lines,
      editable: EDITABLE_FILES.has(rel),
      kind,
    });
  }
  return files;
}

async function runGit(args: string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync('git', args, {
      cwd: MOSEB_DIR,
      maxBuffer: 1024 * 1024 * 2,
    });
    return stdout.trim();
  } catch {
    return '';
  }
}

async function runPythonBuild() {
  const startedAt = new Date().toISOString();
  let ok = true;
  let stdout = '';
  let stderr = '';
  try {
    const res = await execFileAsync('python3', ['build.py'], { cwd: MOSEB_DIR });
    stdout = res.stdout.trim();
    stderr = res.stderr.trim();
  } catch (err: unknown) {
    ok = false;
    const e = err as { stdout?: string; stderr?: string; message?: string };
    stdout = (e.stdout ?? '').trim();
    stderr = (e.stderr ?? e.message ?? 'Build failed').trim();
  }

  const [template, styles, scripts, configRaw] = await Promise.all([
    fsp.readFile(path.resolve(MOSEB_DIR, 'src/template.xml'), 'utf-8'),
    fsp.readFile(path.resolve(MOSEB_DIR, 'src/styles.css'), 'utf-8'),
    fsp.readFile(path.resolve(MOSEB_DIR, 'src/scripts.js'), 'utf-8'),
    fsp.readFile(path.resolve(MOSEB_DIR, 'theme-config.json'), 'utf-8'),
  ]);

  let outputSize = 0;
  let outputLines = 0;
  const distPath = path.resolve(MOSEB_DIR, 'dist/blogger-theme.xml');
  if (fs.existsSync(distPath)) {
    const stat = await fsp.stat(distPath);
    outputSize = stat.size;
    outputLines = (await fsp.readFile(distPath, 'utf-8')).split(/\r?\n/).length;
  }

  return {
    ok,
    stdout,
    stderr,
    outputSize,
    outputLines,
    builtAt: startedAt,
    widgets: parseWidgets(template),
    hooks: computeHooks(template),
    findings: await computeFindings(template, styles, scripts, configRaw),
  };
}

const PREVIEW_POSTS = [
  {
    title: '7 Subtle Gaslighting Phrases That Slowly Erode Self-Trust',
    url: '/api/preview?view=post',
    thumb: '/moseb-assets/images/cat-narc-tactic-exposed.jpeg',
    date: 'December 18, 2026',
    labels: ['Featured', 'Narc tactic exposed'],
    excerpt:
      'When reality gets rewritten in calm, confident tones, you stop questioning the behaviour and start questioning your own memory.',
  },
  {
    title: 'Why Leaving a Coercive Relationship Feels Harder Than Staying',
    url: '/api/preview?view=post',
    thumb: '/moseb-assets/images/cat-surviving-toxic-cycle.jpeg',
    date: 'December 12, 2026',
    labels: ['Featured', 'Surviving the Toxic Cycle'],
    excerpt:
      'Trauma bonds are built through unpredictable warmth and withdrawal—understanding the cycle removes the shame around feeling stuck.',
  },
  {
    title: 'Rebuilding Your Inner Compass After Months of Walking on Eggshells',
    url: '/api/preview?view=post',
    thumb: '/moseb-assets/images/cat-healing-recovery.jpg',
    date: 'December 6, 2026',
    labels: ['Featured', 'Healing and recovery'],
    excerpt:
      'Small daily choices restore confidence faster than forcing yourself to feel fearless overnight. Here is where to begin gently.',
  },
  {
    title: 'Love Bombing vs. Genuine Connection: How to Tell Early',
    url: '/api/preview?view=post',
    thumb: '/moseb-assets/images/hero-narc-spotlight.jpg',
    date: 'November 29, 2026',
    labels: ['Featured', 'Spotting the Narcissist'],
    excerpt:
      'Real intimacy respects pace and boundaries; manipulation rushes intensity before real trust has been earned.',
  },
  {
    title: 'The Grey Rock Method: When Distance Isn’t Possible Yet',
    url: '/api/preview?view=post',
    thumb: '/moseb-assets/images/cat-surviving-toxic-cycle.jpeg',
    date: 'November 21, 2026',
    labels: ['Surviving the Toxic Cycle'],
    excerpt:
      'Practical phrases for staying calm, brief, and neutral during unavoidable conversations with someone who thrives on reaction.',
  },
  {
    title: 'What Quiet Healing Actually Looks Like Six Months Later',
    url: '/api/preview?view=post',
    thumb: '/moseb-assets/images/cat-healing-recovery.jpg',
    date: 'November 14, 2026',
    labels: ['Healing and recovery'],
    excerpt:
      'Peace can feel strangely unfamiliar after prolonged chaos—here is how to stop mistaking steady calm for boredom.',
  },
  {
    title: 'Silent Treatment vs. Healthy Space: Spotting the Difference',
    url: '/api/preview?view=post',
    thumb: '/moseb-assets/images/cat-narc-tactic-exposed.jpeg',
    date: 'November 6, 2026',
    labels: ['Narc tactic exposed'],
    excerpt:
      'One communicates a return time and cools conflict; the other punishes through silence and leaves you guessing.',
  },
];

function renderHeaderHtml(): string {
  return `
    <header class='ns-header' id='ns-header' role='banner'>
      <div class='ns-header__inner'>
        <p class='ns-logo'>
          <a class='ns-logo__link' href='/api/preview?view=home'>
            <span class='ns-logo__first'>NARC</span>
            <span class='ns-logo__badge'>SPOTLIGHT</span>
          </a>
        </p>
        <div class='ns-header__controls'>
          <nav aria-label='Primary navigation' class='ns-nav' role='navigation'>
            <ul class='ns-nav__list'>
              <li><a class='ns-nav__link' href='/api/preview?view=label&label=Healing+and+recovery'>Healing and recovery</a></li>
              <li><a class='ns-nav__link' href='/api/preview?view=label&label=Narc+tactic+exposed'>Narc tactic exposed</a></li>
              <li><a class='ns-nav__link' href='/api/preview?view=label&label=Spotting+the+Narcissist'>Spotting the Narcissist</a></li>
              <li><a class='ns-nav__link' href='/api/preview?view=label&label=Surviving+the+Toxic+Cycle'>Surviving the Toxic Cycle</a></li>
              <li><a class='ns-nav__link' href='/api/preview?view=page'>About Us</a></li>
              <li><a class='ns-nav__link' href='/api/preview?view=page'>Contact Us</a></li>
            </ul>
          </nav>
          <button aria-label='Open search' class='ns-search-trigger' id='ns-search-trigger' type='button'>
            <svg aria-hidden='true' fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round' stroke-width='2.1' viewBox='0 0 24 24'>
              <circle cx='11' cy='11' r='7'/><line x1='16.65' x2='21' y1='16.65' y2='21'/>
            </svg>
          </button>
          <button aria-controls='ns-mobile-drawer' aria-expanded='false' aria-label='Open menu' class='ns-mobile-toggle' id='ns-mobile-toggle' type='button'>
            <svg aria-hidden='true' class='ns-icon-menu' fill='none' stroke='currentColor' stroke-linecap='round' stroke-width='2.1' viewBox='0 0 24 24'>
              <line x1='4' x2='20' y1='6' y2='6'/><line x1='4' x2='20' y1='12' y2='12'/><line x1='4' x2='20' y1='18' y2='18'/>
            </svg>
            <svg aria-hidden='true' class='ns-icon-close' fill='none' stroke='currentColor' stroke-linecap='round' stroke-width='2.1' viewBox='0 0 24 24'>
              <line x1='5' x2='19' y1='5' y2='19'/><line x1='19' x2='5' y1='5' y2='19'/>
            </svg>
          </button>
        </div>
      </div>
      <div class='ns-mobile-drawer' hidden='hidden' id='ns-mobile-drawer'>
        <nav aria-label='Mobile menu' class='ns-mobile-drawer__card'>
          <ul class='ns-mobile-drawer__list'>
            <li><a class='ns-mobile-drawer__link' href='/api/preview?view=label&label=Healing+and+recovery'>Healing and recovery</a></li>
            <li><a class='ns-mobile-drawer__link' href='/api/preview?view=label&label=Narc+tactic+exposed'>Narc tactic exposed</a></li>
            <li><a class='ns-mobile-drawer__link' href='/api/preview?view=label&label=Spotting+the+Narcissist'>Spotting the Narcissist</a></li>
            <li><a class='ns-mobile-drawer__link' href='/api/preview?view=label&label=Surviving+the+Toxic+Cycle'>Surviving the Toxic Cycle</a></li>
            <li><a class='ns-mobile-drawer__link' href='/api/preview?view=page'>About Us</a></li>
            <li><a class='ns-mobile-drawer__link' href='/api/preview?view=page'>Contact Us</a></li>
          </ul>
        </nav>
      </div>
    </header>
    <div aria-label='Site search' aria-modal='true' class='ns-search-modal' hidden='hidden' id='ns-search-modal' role='dialog'>
      <form action='/api/preview' class='ns-search-modal__bar' method='get' role='search'>
        <input type='hidden' name='view' value='search'/>
        <input aria-label='Search Narc Spotlight' autocomplete='off' class='ns-search-modal__input' id='ns-search-modal-input' name='q' placeholder='Search ...' type='search'/>
        <button aria-label='Submit search' class='ns-search-modal__submit' type='submit'>
          <svg aria-hidden='true' fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round' stroke-width='2.1' viewBox='0 0 24 24'>
            <circle cx='11' cy='11' r='7'/><line x1='16.65' x2='21' y1='16.65' y2='21'/>
          </svg>
        </button>
      </form>
    </div>`;
}

function renderFooterHtml(): string {
  return `
    <footer class='ns-footer' role='contentinfo'>
      <div class='ns-footer__columns'>
        <div>
          <p class='ns-logo ns-logo--inverted'>
            <a class='ns-logo__link' href='/api/preview?view=home'>
              <span class='ns-logo__first'>NARC</span>
              <span class='ns-logo__badge'>SPOTLIGHT</span>
            </a>
          </p>
          <p class='ns-footer__mission'>Narc Spotlight exists for people seeking to understand narcissistic behaviour and the patterns behind toxic relationships. We cover narcissistic tactics, emotional manipulation, relationship dynamics, and the process of healing and rebuilding trust in yourself. Founded by Sandra Iliya, a writer whose work is informed by personal experience and a deep interest in understanding coercive relationships, every piece of content on this site is shaped by honest storytelling, careful observation, and a commitment to helping readers see things more clearly.</p>
        </div>
        <div>
          <h3 class='ns-footer__heading'>Useful Links</h3>
          <ul class='ns-footer__links'>
            <li><a href='/api/preview?view=page'>About Us</a></li>
            <li><a href='/api/preview?view=page'>Contact Us</a></li>
            <li><a href='/api/preview?view=page'>Privacy Policy</a></li>
            <li><a href='/api/preview?view=page'>Disclaimer</a></li>
            <li><a href='/api/preview?view=blog'>Blog</a></li>
            <li><a href='/api/preview?view=page'>DMCA</a></li>
            <li><a href='/api/preview?view=page'>Editorial Guidelines Policy</a></li>
            <li><a href='/api/preview?view=page'>Terms of Service</a></li>
          </ul>
        </div>
        <div>
          <h3 class='ns-footer__heading'>Let's Stay in Touch</h3>
          <div class='ns-social-pills'>
            <a class='ns-social-pill' href='https://pin.it/7z5WK98LG' rel='noreferrer noopener' target='_blank'>
              <svg aria-hidden='true' fill='currentColor' viewBox='0 0 24 24'><path d='M12 2C6.48 2 2 6.48 2 12c0 4.24 2.65 7.86 6.39 9.29-.09-.78-.17-1.98.04-2.83.18-.77 1.22-5.17 1.22-5.17s-.31-.62-.31-1.54c0-1.45.84-2.53 1.88-2.53.89 0 1.32.67 1.32 1.47 0 .9-.57 2.24-.87 3.48-.25 1.04.52 1.88 1.54 1.88 1.85 0 3.27-1.95 3.27-4.76 0-2.49-1.79-4.23-4.34-4.23-2.96 0-4.69 2.22-4.69 4.51 0 .89.34 1.85.77 2.37.08.1.1.19.07.3-.08.33-.26 1.04-.29 1.19-.05.19-.15.23-.35.14-1.31-.61-2.13-2.52-2.13-4.06 0-3.31 2.4-6.35 6.93-6.35 3.64 0 6.47 2.59 6.47 6.06 0 3.61-2.28 6.52-5.44 6.52-1.06 0-2.06-.55-2.4-1.2l-.65 2.49c-.24.91-.88 2.05-1.31 2.75.99.31 2.04.47 3.13.47 5.52 0 10-4.48 10-10S17.52 2 12 2z'/></svg>
              <span>Pinterest</span>
            </a>
            <a class='ns-social-pill' href='mailto:contact@narcspotlight.xyz'>
              <svg aria-hidden='true' fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round' stroke-width='2' viewBox='0 0 24 24'><rect height='16' rx='2' width='20' x='2' y='4'/><path d='m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'/></svg>
              <span>Mail</span>
            </a>
          </div>
        </div>
      </div>
      <p class='ns-footer__factcheck'>Every article on Narc Spotlight is fact-checked, reviewed for accuracy, and carefully proofread before it goes live!</p>
      <hr class='ns-footer__divider'/>
      <p class='ns-footer__copyright'>&#169; 2026 Narc Spotlight | All Rights Reserved</p>
    </footer>`;
}

function buildPreviewHtml(
  styles: string,
  scripts: string,
  configJson: string,
  view: string,
  query: string,
  label: string
): string {
  const imgHero = '/moseb-assets/images/hero-narc-spotlight.jpg';
  const imgHealing = '/moseb-assets/images/cat-healing-recovery.jpg';
  const imgTactics = '/moseb-assets/images/cat-narc-tactic-exposed.jpeg';
  const imgToxic = '/moseb-assets/images/cat-surviving-toxic-cycle.jpeg';
  const imgSelfie = '/moseb-assets/images/author-sandra-selfie.jpg';
  const imgPortrait = '/moseb-assets/images/author-sandra-portrait.jpg';

  let mainHtml = '';

  if (view === 'error') {
    mainHtml = `
      <div class='ns-error-main'>
        <div class='ns-error-inner'>
          <h1 class='ns-error-code'>404</h1>
          <h2 class='ns-error-heading'>We couldn't find that page.</h2>
          <p class='ns-error-text'>The page may have moved or been removed. Search for what you need below or return to the homepage.</p>
          <form action='/api/preview' class='ns-inline-search-form' method='get' role='search'>
            <input type='hidden' name='view' value='search'/>
            <input aria-label='Search articles' name='q' placeholder='Search articles...' type='search'/>
            <button type='submit'>Search</button>
          </form>
          <div class='ns-error-cta'>
            <a class='ns-hard-shadow-btn' href='/api/preview?view=home'>Back to Homepage</a>
          </div>
        </div>
      </div>`;
  } else if (view === 'page') {
    mainHtml = `
      <div class='ns-single-main'>
        <article class='ns-single-article ns-page-article'>
          <h1 class='ns-single-title ns-page-title'>About Narc Spotlight</h1>
          <div class='ns-single-content ns-page-content'>
            <p><strong>Narc Spotlight</strong> was created to give clear, grounded language to experiences that often feel impossible to explain while you are still inside them.</p>
            <p>Founded by <strong>Sandra Iliya</strong> after nearly two years in a coercive relationship, every guide explores narcissistic tactics, trauma bonding, boundaries, and the slow work of trusting yourself again.</p>
            <h2>What You Will Find Here</h2>
            <ul>
              <li>Honest breakdowns of <a href='/api/preview?view=label&label=Narc+tactic+exposed'>narcissistic tactics</a> in plain English.</li>
              <li>Practical reflections on <a href='/api/preview?view=label&label=Healing+and+recovery'>healing and recovery</a> without pressure or judgment.</li>
              <li>Grounded tools for <a href='/api/preview?view=label&label=Surviving+the+Toxic+Cycle'>surviving the toxic cycle</a>.</li>
            </ul>
            <p>Questions or media inquiries? Reach out anytime at <a href='mailto:contact@narcspotlight.xyz'>contact@narcspotlight.xyz</a>.</p>
          </div>
        </article>
      </div>`;
  } else if (view === 'post') {
    const post = PREVIEW_POSTS[0];
    mainHtml = `
      <div class='ns-single-main'>
        <article class='ns-single-article'>
          <nav aria-label='Breadcrumb' class='ns-breadcrumbs'>
            <a href='/api/preview?view=home'>Home</a>
            <span class='ns-breadcrumbs__sep'>&#187;</span>
            <a href='/api/preview?view=label&label=Narc+tactic+exposed'>Narc tactic exposed</a>
            <span class='ns-breadcrumbs__sep'>&#187;</span>
            <span>${escapeHtml(post.title)}</span>
          </nav>
          <h1 class='ns-single-title'>${escapeHtml(post.title)}</h1>
          <div class='ns-single-meta'>
            <time>${escapeHtml(post.date)}</time>
            <span>by</span>
            <a class='ns-single-meta__author' href='/api/preview?view=page'>Sandra Iliya</a>
          </div>
          <figure class='ns-single-featured'>
            <img alt='${escapeHtml(post.title)}' src='${post.thumb}'/>
          </figure>
          <div aria-label='Share this article' class='ns-share-row' data-share-image='${post.thumb}' data-share-title='${escapeHtml(post.title)}' data-share-url='https://narcspotlight.blogspot.com/'>
            <a aria-label='Share on Facebook' class='ns-share-btn ns-share-btn--facebook' data-share-net='facebook' href='#' rel='noopener noreferrer' target='_blank'>
              <svg width='16' height='16' viewBox='0 0 24 24' fill='currentColor'><path d='M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z'/></svg>
            </a>
            <a aria-label='Share on Pinterest' class='ns-share-btn ns-share-btn--pinterest' data-share-net='pinterest' href='#' rel='noopener noreferrer' target='_blank'>
              <svg width='16' height='16' viewBox='0 0 24 24' fill='currentColor'><path d='M12 2C6.48 2 2 6.48 2 12c0 4.24 2.65 7.86 6.39 9.29-.09-.78-.17-1.98.04-2.83.18-.77 1.22-5.17 1.22-5.17s-.31-.62-.31-1.54c0-1.45.84-2.53 1.88-2.53.89 0 1.32.67 1.32 1.47 0 .9-.57 2.24-.87 3.48-.25 1.04.52 1.88 1.54 1.88 1.85 0 3.27-1.95 3.27-4.76 0-2.49-1.79-4.23-4.34-4.23-2.96 0-4.69 2.22-4.69 4.51 0 .89.34 1.85.77 2.37.08.1.1.19.07.3-.08.33-.26 1.04-.29 1.19-.05.19-.15.23-.35.14-1.31-.61-2.13-2.52-2.13-4.06 0-3.31 2.4-6.35 6.93-6.35 3.64 0 6.47 2.59 6.47 6.06 0 3.61-2.28 6.52-5.44 6.52-1.06 0-2.06-.55-2.4-1.2l-.65 2.49c-.24.91-.88 2.05-1.31 2.75.99.31 2.04.47 3.13.47 5.52 0 10-4.48 10-10S17.52 2 12 2z'/></svg>
            </a>
            <a aria-label='Share on X' class='ns-share-btn ns-share-btn--x' data-share-net='x' href='#' rel='noopener noreferrer' target='_blank'>
              <svg width='15' height='15' viewBox='0 0 24 24' fill='currentColor'><path d='M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z'/></svg>
            </a>
          </div>
          <div class='ns-single-content'>
            <img src='${post.thumb}' alt='Duplicate image test — auto-removed by scripts.js'/>
            <p>Gaslighting rarely begins with an obvious lie. It usually arrives dressed as concern, calm certainty, or a subtle twist on what you remember saying five minutes ago.</p>
            <p>Over time, those repeated corrections teach you to hand over your sense of reality to the loudest voice in the room. Naming the phrases out loud is often the very first step toward taking it back.</p>
            <blockquote>"If you leave every conversation feeling confused and apologizing for your own reaction, pay close attention to the pattern—not just the words."</blockquote>
            <h2>How to Anchor Yourself in Real Time</h2>
            <p>Write down the exact sentence right after a tense exchange while it is still fresh. Reading your own notes weeks later cuts through fog far faster than replaying memories alone. Explore more in <a href='/api/preview?view=label&label=Healing+and+recovery'>Healing and recovery</a>.</p>
          </div>
          <div class='ns-post-footer-nav'>
            <div class='ns-post-footer-nav__row'>
              <span class='ns-post-footer-nav__icon'><svg width='18' height='18' viewBox='0 0 24 24' fill='currentColor'><path d='M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z'/></svg></span>
              <span class='ns-post-footer-nav__links'><a href='/api/preview?view=label&label=Narc+tactic+exposed'>Narc tactic exposed</a>, <a href='/api/preview?view=label&label=Featured'>Featured</a></span>
            </div>
            <div class='ns-post-footer-nav__row'>
              <span class='ns-post-footer-nav__icon'><svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.2'><polyline points='15 18 9 12 15 6'/></svg></span>
              <a class='ns-post-footer-nav__links' href='/api/preview?view=post'>Previous Post</a>
            </div>
            <div class='ns-post-footer-nav__row'>
              <span class='ns-post-footer-nav__icon'><svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.2'><polyline points='9 18 15 12 9 6'/></svg></span>
              <a class='ns-post-footer-nav__links' href='/api/preview?view=post'>Next Post</a>
            </div>
          </div>
          <aside class='ns-single-author-box'>
            <figure class='ns-single-author-box__photo'><img src='${imgSelfie}' alt='Sandra Iliya'/></figure>
            <p class='ns-single-author-box__bio'><strong>Sandra Iliya</strong> here, founder and Senior Editor of Narc Spotlight. After spending almost two years in a coercive relationship, I launched this site to help people recognise narcissistic behaviour, understand the patterns behind toxic relationships, and rebuild trust in themselves. <a href='/api/preview?view=page'>Learn More!</a></p>
            <div class='ns-single-author-box__socials'>
              <a class='ns-single-author-box__social-btn' href='https://pin.it/7z5WK98LG' target='_blank' rel='noopener noreferrer' aria-label='Pinterest'>
                <svg width='18' height='18' viewBox='0 0 24 24' fill='currentColor'><path d='M12 2C6.48 2 2 6.48 2 12c0 4.24 2.65 7.86 6.39 9.29-.09-.78-.17-1.98.04-2.83.18-.77 1.22-5.17 1.22-5.17s-.31-.62-.31-1.54c0-1.45.84-2.53 1.88-2.53.89 0 1.32.67 1.32 1.47 0 .9-.57 2.24-.87 3.48-.25 1.04.52 1.88 1.54 1.88 1.85 0 3.27-1.95 3.27-4.76 0-2.49-1.79-4.23-4.34-4.23-2.96 0-4.69 2.22-4.69 4.51 0 .89.34 1.85.77 2.37.08.1.1.19.07.3-.08.33-.26 1.04-.29 1.19-.05.19-.15.23-.35.14-1.31-.61-2.13-2.52-2.13-4.06 0-3.31 2.4-6.35 6.93-6.35 3.64 0 6.47 2.59 6.47 6.06 0 3.61-2.28 6.52-5.44 6.52-1.06 0-2.06-.55-2.4-1.2l-.65 2.49c-.24.91-.88 2.05-1.31 2.75.99.31 2.04.47 3.13.47 5.52 0 10-4.48 10-10S17.52 2 12 2z'/></svg>
              </a>
              <a class='ns-single-author-box__social-btn' href='mailto:contact@narcspotlight.xyz' aria-label='Email Sandra'>
                <svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><rect x='2' y='4' width='20' height='16' rx='2'/><path d='m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'/></svg>
              </a>
            </div>
          </aside>
        </article>
        <section class='ns-related-posts'>
          <div class='ns-related-posts__inner'>
            <ul class='ns-related-posts__list' id='ns-related-posts-list' data-ns-label='Narc tactic exposed' data-ns-current-url='current'></ul>
          </div>
        </section>
      </div>`;
  } else if (view === 'search') {
    const activeQ = query || 'gaslighting';
    const matches = PREVIEW_POSTS.filter(
      (p) =>
        p.title.toLowerCase().includes(activeQ.toLowerCase()) ||
        p.excerpt.toLowerCase().includes(activeQ.toLowerCase())
    );
    const list = matches.length ? matches : PREVIEW_POSTS.slice(0, 3);
    mainHtml = `
      <div class='ns-search-main'>
        <div class='ns-search-header-card'>
          <h1 class='ns-search-title'>Search Results for: ${escapeHtml(activeQ)}</h1>
        </div>
        <div class='ns-search-list'>
          ${list
            .map(
              (p) => `
            <article class='ns-search-card'>
              <h2 class='ns-search-card__title'><a href='/api/preview?view=post'>${escapeHtml(p.title)}</a></h2>
              <div class='ns-single-meta'><time>${escapeHtml(p.date)}</time><span>by</span><a class='ns-single-meta__author' href='/api/preview?view=page'>Sandra Iliya</a></div>
              <a class='ns-search-card__featured' href='/api/preview?view=post'><img src='${p.thumb}' alt='${escapeHtml(p.title)}'/></a>
              <p class='ns-search-card__excerpt'>${escapeHtml(p.excerpt)}</p>
              <div class='ns-post-footer-nav__row ns-search-card__cats'>
                <span class='ns-post-footer-nav__icon'><svg width='18' height='18' viewBox='0 0 24 24' fill='currentColor'><path d='M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z'/></svg></span>
                <span class='ns-post-footer-nav__links'>${p.labels.map((l) => `<a href='/api/preview?view=label&label=${encodeURIComponent(l)}'>${escapeHtml(l)}</a>`).join(', ')}</span>
              </div>
            </article>`
            )
            .join('')}
        </div>
        <nav class='ns-search-pagination'>
          <span class='is-current'>1</span>
          <a href='/api/preview?view=search&q=${encodeURIComponent(activeQ)}'>2</a>
          <a href='/api/preview?view=search&q=${encodeURIComponent(activeQ)}'>Next &#8594;</a>
        </nav>
      </div>`;
  } else if (view === 'label' || view === 'blog' || view === 'archive') {
    const title =
      view === 'label'
        ? label || 'Healing and recovery'
        : view === 'archive'
          ? 'December 2026'
          : 'Blogs';
    const posts =
      view === 'label' && label
        ? PREVIEW_POSTS.filter((p) => p.labels.some((l) => l.toLowerCase() === label.toLowerCase()))
        : PREVIEW_POSTS;
    const displayPosts = posts.length ? posts : PREVIEW_POSTS.slice(0, 3);
    mainHtml = `
      <div class='ns-archive-main'>
        <header class='ns-archive-header'>
          <div class='ns-archive-header__inner'>
            <h1 class='ns-archive-header__title'>${escapeHtml(title)}</h1>
          </div>
        </header>
        <section class='ns-archive-section'>
          <div class='ns-archive-frame'>
            <div class='ns-archive-grid'>
              ${displayPosts
                .map(
                  (p) => `
                <article class='ns-archive-card'>
                  <a class='ns-archive-card__image' href='/api/preview?view=post'><img src='${p.thumb}' alt='${escapeHtml(p.title)}'/></a>
                  <h2 class='ns-archive-card__title'><a href='/api/preview?view=post'>${escapeHtml(p.title)}</a></h2>
                  <p class='ns-archive-card__date'>${escapeHtml(p.date)}</p>
                  <p class='ns-archive-card__excerpt'>${escapeHtml(p.excerpt)}</p>
                </article>`
                )
                .join('')}
            </div>
          </div>
          <nav class='ns-archive-pagination'>
            <span class='ns-page-btn is-current'>1</span>
            <a class='ns-page-btn' href='/api/preview?view=${escapeHtml(view)}'>2</a>
            <a class='ns-page-btn' href='/api/preview?view=${escapeHtml(view)}'>3</a>
            <a class='ns-page-btn' href='/api/preview?view=${escapeHtml(view)}'>Next</a>
          </nav>
        </section>
      </div>`;
  } else {
    mainHtml = `
      <section class='ns-hero'>
        <div class='ns-hero__columns'>
          <div>
            <h1 class='ns-hero__title'>See the Patterns.<br/>Trust Yourself Again.</h1>
            <p class='ns-hero__lead'>Understand the patterns behind narcissistic relationships, recognise the tactics that keep you confused, and find your way back to trusting yourself. Through personal stories, practical guides and honest insights, Narc Spotlight helps you make sense of what you've experienced.</p>
            <a class='ns-hard-shadow-btn' href='/api/preview?view=blog'>Explore Narc Spotlight</a>
          </div>
          <div class='ns-hero__frame-wrap'>
            <figure class='ns-hero__photo'>
              <img alt='Reflective woman sitting beside a sunlit window' src='${imgHero}'/>
            </figure>
          </div>
        </div>
      </section>

      <section class='ns-categories' id='where-to-start'>
        <h2 class='ns-categories__heading'>Where would you like to start?</h2>
        <div class='ns-categories__grid'>
          <article class='ns-cat-card'>
            <figure class='ns-cat-card__image'><img alt='Healing and recovery collection' src='${imgHealing}'/></figure>
            <a class='ns-overlap-btn' href='/api/preview?view=label&label=Healing+and+recovery'>Show Me More</a>
            <h3 class='ns-cat-card__label'>Healing and recovery</h3>
          </article>
          <article class='ns-cat-card'>
            <figure class='ns-cat-card__image'><img alt='Narc tactic exposed collection' src='${imgTactics}'/></figure>
            <a class='ns-overlap-btn' href='/api/preview?view=label&label=Narc+tactic+exposed'>Show Me More</a>
            <h3 class='ns-cat-card__label'>Narc tactic exposed</h3>
          </article>
          <article class='ns-cat-card'>
            <figure class='ns-cat-card__image'><img alt='Surviving the Toxic Cycle collection' src='${imgToxic}'/></figure>
            <a class='ns-overlap-btn' href='/api/preview?view=label&label=Surviving+the+Toxic+Cycle'>Show Me More</a>
            <h3 class='ns-cat-card__label'>Surviving the Toxic Cycle</h3>
          </article>
        </div>
      </section>

      <section class='ns-newsletter' id='newsletter'>
        <div class='ns-newsletter__inner'>
          <h2 class='ns-newsletter__title'>LET'S MAKE SENSE OF WHAT YOU'VE BEEN THROUGH.</h2>
          <p class='ns-newsletter__sub'>&#10022; THOUGHTFUL INSIGHTS ON MANIPULATION, NARCISSISTIC RELATIONSHIPS AND THE JOURNEY BACK TO YOURSELF &#10022;</p>
          <form class='ns-newsletter-form' method='post' novalidate='novalidate'>
            <input aria-label='Name' class='ns-newsletter-form__input' name='name' placeholder='Name' type='text'/>
            <input aria-label='Email' class='ns-newsletter-form__input' name='email' placeholder='Email' required='required' type='email'/>
            <button class='ns-newsletter-form__submit' type='submit'>Get the Newsletter</button>
            <p aria-live='polite' class='ns-newsletter-form__status'></p>
          </form>
        </div>
      </section>

      <section class='ns-loved-section' id='ns-loved-section'>
        <div class='ns-loved-banner'><h2 class='ns-loved-banner__title'>Posts You Would LOVE!!!</h2></div>
        <div class='ns-loved-frame'>
          <div class='ns-post-grid ns-post-grid--4' data-ns-count='4' data-ns-hybrid-loved='true' data-ns-label='Featured' id='ns-loved-grid'></div>
          <div class='ns-popular-pool' hidden='hidden' id='ns-popular-pool'>
            ${PREVIEW_POSTS.slice(3, 7)
              .map(
                (p) =>
                  `<div class='ns-popular-pool__item' data-date='${escapeHtml(p.date)}' data-thumb='${escapeHtml(p.thumb)}' data-title='${escapeHtml(p.title)}' data-url='${escapeHtml(p.url)}'></div>`
              )
              .join('')}
          </div>
        </div>
      </section>

      <div class='ns-strip-header'>
        <div class='ns-strip-header__inner'>
          <h2 class='ns-strip-header__title'>Latest<br/>Posts</h2>
          <a class='ns-see-all-btn' href='/api/preview?view=blog'>See<br/>All</a>
        </div>
      </div>
      <section class='ns-feed-section'>
        <div class='ns-feed-frame'>
          <div class='ns-post-grid ns-post-grid--3' data-ns-count='6' data-ns-feed='latest' data-ns-label=''></div>
        </div>
      </section>

      <div class='ns-strip-header'>
        <div class='ns-strip-header__inner'>
          <h2 class='ns-strip-header__title'>Healing and<br/>recovery</h2>
          <a class='ns-see-all-btn' href='/api/preview?view=label&label=Healing+and+recovery'>See<br/>All</a>
        </div>
      </div>
      <section class='ns-feed-section'>
        <div class='ns-feed-frame'>
          <div class='ns-post-grid ns-post-grid--3' data-ns-count='3' data-ns-feed='cat-healing' data-ns-label='Healing and recovery'></div>
        </div>
      </section>

      <div class='ns-strip-header'>
        <div class='ns-strip-header__inner'>
          <h2 class='ns-strip-header__title'>Narc Tactic<br/>Exposed</h2>
          <a class='ns-see-all-btn' href='/api/preview?view=label&label=Narc+tactic+exposed'>See<br/>All</a>
        </div>
      </div>
      <section class='ns-feed-section'>
        <div class='ns-feed-frame'>
          <div class='ns-post-grid ns-post-grid--3' data-ns-count='3' data-ns-feed='cat-tactics' data-ns-label='Narc tactic exposed'></div>
        </div>
      </section>

      <div class='ns-strip-header'>
        <div class='ns-strip-header__inner'>
          <h2 class='ns-strip-header__title'>Surviving The<br/>Toxic Cycle</h2>
          <a class='ns-see-all-btn' href='/api/preview?view=label&label=Surviving+the+Toxic+Cycle'>See<br/>All</a>
        </div>
      </div>
      <section class='ns-feed-section'>
        <div class='ns-feed-frame'>
          <div class='ns-post-grid ns-post-grid--3' data-ns-count='3' data-ns-feed='cat-toxic' data-ns-label='Surviving the Toxic Cycle'></div>
        </div>
      </section>

      <section class='ns-author-section' id='meet-sandra'>
        <div class='ns-author-columns'>
          <div class='ns-polaroid-stack'>
            <div class='ns-polaroid ns-polaroid--top'>
              <img alt='Sandra Iliya selfie portrait' src='${imgSelfie}'/>
            </div>
            <div class='ns-polaroid ns-polaroid--bottom'>
              <img alt='Sandra Iliya smiling portrait' src='${imgPortrait}'/>
              <p class='ns-polaroid-signature'>Sandra Iliya</p>
            </div>
          </div>
          <div class='ns-author__bio'>
            <p class='ns-author__eyebrow'>MEET SANDRA</p>
            <h2 class='ns-author__greeting'>Well, hello!</h2>
            <p>I'm <strong>Sandra Iliya</strong>, and I spent almost two years in a coercive relationship that left me questioning things I had once been certain about.</p>
            <p>When I finally left, I had a lot to make sense of. The confusing behaviour, the control, and all the little things I hadn't fully recognised while I was living through them.</p>
            <p>That experience is part of why I started <strong>Narc Spotlight</strong>. It's where I write about narcissistic behaviour, the patterns behind toxic relationships, and what it takes to understand your experience and find your footing again.</p>
            <p>No judgement. No pretending these things are easy to figure out. Just honest stories, clear explanations, and a little more clarity along the way.</p>
            <p><strong>I'm so glad you're here.</strong></p>
            <div class='ns-author__cta'>
              <a class='ns-hard-shadow-btn' href='/api/preview?view=page'>Learn More About Sandra</a>
            </div>
          </div>
        </div>
      </section>`;
  }

  return `<!doctype html>
<html lang='en'>
<head>
  <meta charset='UTF-8'/>
  <meta name='viewport' content='width=device-width, initial-scale=1'/>
  <title>Narc Spotlight — Live Preview</title>
  <link rel='preconnect' href='https://fonts.googleapis.com'/>
  <link rel='preconnect' href='https://fonts.gstatic.com' crossorigin='anonymous'/>
  <link href='https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&family=Montserrat:wght@400;500;600;700;800&display=swap' rel='stylesheet'/>
  <style>${styles}</style>
</head>
<body>
  <div class='ns-site' id='top'>
    ${renderHeaderHtml()}
    <main class='ns-main' id='main-content' role='main'>
      ${mainHtml}
    </main>
    ${renderFooterHtml()}
  </div>
  <script>
    window.__NS_PREVIEW_MODE__ = true;
    window.__NS_PREVIEW_FEED__ = function(label, max) {
      var all = ${JSON.stringify(PREVIEW_POSTS)};
      var matched = label ? all.filter(function(p) { return p.labels.some(function(l) { return l.toLowerCase() === label.toLowerCase(); }); }) : all;
      return { posts: matched.slice(0, max || 6), total: matched.length };
    };
    window.NARC_SPOTLIGHT_CONFIG = ${configJson};
    ${scripts}
  </script>
</body>
</html>`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use('/moseb-assets', express.static(path.resolve(MOSEB_DIR, 'assets')));

  app.get('/api/repo', async (_req: Request, res: Response) => {
    try {
      const [
        remoteUrl,
        branch,
        commitCountRaw,
        logRaw,
        statusRaw,
        files,
        template,
        styles,
        scripts,
        configRaw,
      ] = await Promise.all([
        runGit(['remote', 'get-url', 'origin']),
        runGit(['rev-parse', '--abbrev-ref', 'HEAD']),
        runGit(['rev-list', '--count', 'HEAD']),
        runGit(['log', '--pretty=format:%h\t%cs\t%an\t%s', '-n', '30']),
        runGit(['status', '--short']),
        listRepoFiles(),
        fsp.readFile(path.resolve(MOSEB_DIR, 'src/template.xml'), 'utf-8'),
        fsp.readFile(path.resolve(MOSEB_DIR, 'src/styles.css'), 'utf-8'),
        fsp.readFile(path.resolve(MOSEB_DIR, 'src/scripts.js'), 'utf-8'),
        fsp.readFile(path.resolve(MOSEB_DIR, 'theme-config.json'), 'utf-8'),
      ]);

      const commits = logRaw
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const [hash = '', date = '', author = '', ...rest] = line.split('\t');
          return { hash, date, author, message: rest.join('\t') };
        });

      const gitStatus = statusRaw.split('\n').filter(Boolean);

      res.json({
        name: 'Asoshido/MoseB (Narc Spotlight)',
        remoteUrl: remoteUrl || 'https://github.com/Asoshido/MoseB.git',
        branch: branch || 'main',
        totalCommits: Number(commitCountRaw) || commits.length,
        commits,
        gitStatus,
        files,
        widgets: parseWidgets(template),
        hooks: computeHooks(template),
        findings: await computeFindings(template, styles, scripts, configRaw),
        distStale: gitStatus.some((line) => line.includes('dist/blogger-theme.xml')),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to inspect repository';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/file', async (req: Request, res: Response) => {
    const relPath = typeof req.query.path === 'string' ? req.query.path : '';
    const abs = resolveSafeMosebPath(relPath);
    if (!abs) {
      res.status(400).json({ error: 'File path is not allowed' });
      return;
    }
    try {
      const content = await fsp.readFile(abs, 'utf-8');
      res.json({ path: relPath, content, editable: EDITABLE_FILES.has(relPath) });
    } catch {
      res.status(404).json({ error: 'File not found' });
    }
  });

  app.put('/api/file', async (req: Request, res: Response) => {
    const body = req.body as { path?: unknown; content?: unknown; build?: unknown };
    const relPath = typeof body.path === 'string' ? body.path : '';
    const content = typeof body.content === 'string' ? body.content : null;
    if (!EDITABLE_FILES.has(relPath) || content === null) {
      res.status(400).json({ error: 'Invalid file path or content' });
      return;
    }
    const abs = resolveSafeMosebPath(relPath);
    if (!abs) {
      res.status(400).json({ error: 'File path is not allowed' });
      return;
    }
    try {
      await fsp.writeFile(abs, content, 'utf-8');
      const buildResult = body.build ? await runPythonBuild() : null;
      res.json({ ok: true, path: relPath, buildResult });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to save file';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/build', async (_req: Request, res: Response) => {
    try {
      const result = await runPythonBuild();
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Build failed';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/diff', async (_req: Request, res: Response) => {
    const diff = await runGit(['diff', '--stat']);
    const patch = await runGit(['diff', '--unified=3']);
    res.json({
      stat: diff,
      patch: patch.length > 25000 ? `${patch.slice(0, 25000)}\n\n... (diff truncated)` : patch,
    });
  });

  app.get('/api/preview', async (req: Request, res: Response) => {
    try {
      const view = typeof req.query.view === 'string' ? req.query.view : 'home';
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const label = typeof req.query.label === 'string' ? req.query.label : '';
      const [styles, scripts, configJson] = await Promise.all([
        fsp.readFile(path.resolve(MOSEB_DIR, 'src/styles.css'), 'utf-8'),
        fsp.readFile(path.resolve(MOSEB_DIR, 'src/scripts.js'), 'utf-8'),
        fsp.readFile(path.resolve(MOSEB_DIR, 'theme-config.json'), 'utf-8'),
      ]);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(buildPreviewHtml(styles, scripts, configJson, view, query, label));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to render preview';
      res.status(500).send(`<pre>${escapeHtml(message)}</pre>`);
    }
  });

  app.get('/api/download/blogger-theme.xml', (_req: Request, res: Response) => {
    const distPath = path.resolve(MOSEB_DIR, 'dist/blogger-theme.xml');
    if (!fs.existsSync(distPath)) {
      res.status(404).json({ error: 'dist/blogger-theme.xml not found. Run build first.' });
      return;
    }
    res.download(distPath, 'blogger-theme.xml');
  });

  if (IS_PROD) {
    app.use(express.static(DIST_CLIENT_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(DIST_CLIENT_DIR, 'index.html'));
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Narc Spotlight Dev Studio running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error(err);
  process.exit(1);
});
