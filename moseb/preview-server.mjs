#!/usr/bin/env node
/**
 * Local standalone preview server for the Narc Spotlight Blogger theme.
 * Usage: node preview-server.mjs (serves http://localhost:4173)
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4173;

const MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const read = (rel) => fs.readFileSync(path.join(__dirname, rel), 'utf-8');

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const SAMPLE_POSTS = [
  {
    title: '7 Subtle Gaslighting Phrases That Slowly Erode Self-Trust',
    url: '/?view=post',
    thumb: '/assets/images/cat-narc-tactic-exposed.jpeg',
    date: 'December 18, 2026',
    labels: ['Featured', 'Narc tactic exposed'],
    excerpt: 'When reality gets rewritten in calm, confident tones, you stop questioning the behaviour and start questioning your memory.',
  },
  {
    title: 'Why Leaving a Coercive Relationship Feels Harder Than Staying',
    url: '/?view=post',
    thumb: '/assets/images/cat-surviving-toxic-cycle.jpeg',
    date: 'December 12, 2026',
    labels: ['Featured', 'Surviving the Toxic Cycle'],
    excerpt: 'Trauma bonds are built through unpredictable warmth and withdrawal—understanding the cycle removes the shame around feeling stuck.',
  },
  {
    title: 'Rebuilding Your Inner Compass After Months of Walking on Eggshells',
    url: '/?view=post',
    thumb: '/assets/images/cat-healing-recovery.jpg',
    date: 'December 6, 2026',
    labels: ['Featured', 'Healing and recovery'],
    excerpt: 'Small daily choices restore confidence faster than forcing yourself to feel fearless overnight.',
  },
  {
    title: 'Love Bombing vs. Genuine Connection: How to Tell Early',
    url: '/?view=post',
    thumb: '/assets/images/hero-narc-spotlight.jpg',
    date: 'November 29, 2026',
    labels: ['Featured', 'Spotting the Narcissist'],
    excerpt: 'Real intimacy respects pace and boundaries; manipulation rushes intensity before trust has been earned.',
  },
  {
    title: 'The Grey Rock Method: When Distance Isn’t Possible Yet',
    url: '/?view=post',
    thumb: '/assets/images/cat-surviving-toxic-cycle.jpeg',
    date: 'November 21, 2026',
    labels: ['Surviving the Toxic Cycle'],
    excerpt: 'Practical phrases for staying calm and neutral during unavoidable conversations.',
  },
  {
    title: 'What Quiet Healing Actually Looks Like Six Months Later',
    url: '/?view=post',
    thumb: '/assets/images/cat-healing-recovery.jpg',
    date: 'November 14, 2026',
    labels: ['Healing and recovery'],
    excerpt: 'Peace can feel strangely unfamiliar at first—here is how to stop mistaking calm for boredom.',
  },
];

function renderPreview(view = 'home', query = '', label = 'Healing and recovery') {
  const styles = read('src/styles.css');
  const scripts = read('src/scripts.js');
  const config = JSON.parse(read('theme-config.json'));

  const header = `
    <header class="ns-header" id="ns-header" role="banner">
      <div class="ns-header__inner">
        <p class="ns-logo"><a class="ns-logo__link" href="/?view=home"><span class="ns-logo__first">NARC</span><span class="ns-logo__badge">SPOTLIGHT</span></a></p>
        <div class="ns-header__controls">
          <nav class="ns-nav" aria-label="Primary navigation">
            <ul class="ns-nav__list">
              <li><a class="ns-nav__link" href="/?view=label&amp;label=Healing+and+recovery">Healing and recovery</a></li>
              <li><a class="ns-nav__link" href="/?view=label&amp;label=Narc+tactic+exposed">Narc tactic exposed</a></li>
              <li><a class="ns-nav__link" href="/?view=label&amp;label=Spotting+the+Narcissist">Spotting the Narcissist</a></li>
              <li><a class="ns-nav__link" href="/?view=label&amp;label=Surviving+the+Toxic+Cycle">Surviving the Toxic Cycle</a></li>
              <li><a class="ns-nav__link" href="/?view=page">About Us</a></li>
              <li><a class="ns-nav__link" href="/?view=page">Contact Us</a></li>
            </ul>
          </nav>
          <button class="ns-search-trigger" id="ns-search-trigger" type="button" aria-label="Open search">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="16.65" y1="16.65" x2="21" y2="21"/></svg>
          </button>
          <button class="ns-mobile-toggle" id="ns-mobile-toggle" type="button" aria-controls="ns-mobile-drawer" aria-expanded="false" aria-label="Open menu">
            <svg class="ns-icon-menu" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>
            <svg class="ns-icon-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="5" y1="5" x2="19" y2="19"/><line x1="19" y1="5" x2="5" y2="19"/></svg>
          </button>
        </div>
      </div>
      <div class="ns-mobile-drawer" id="ns-mobile-drawer" hidden>
        <nav class="ns-mobile-drawer__card"><ul class="ns-mobile-drawer__list">
          <li><a class="ns-mobile-drawer__link" href="/?view=label&amp;label=Healing+and+recovery">Healing and recovery</a></li>
          <li><a class="ns-mobile-drawer__link" href="/?view=label&amp;label=Narc+tactic+exposed">Narc tactic exposed</a></li>
          <li><a class="ns-mobile-drawer__link" href="/?view=label&amp;label=Spotting+the+Narcissist">Spotting the Narcissist</a></li>
          <li><a class="ns-mobile-drawer__link" href="/?view=label&amp;label=Surviving+the+Toxic+Cycle">Surviving the Toxic Cycle</a></li>
          <li><a class="ns-mobile-drawer__link" href="/?view=page">About Us</a></li>
          <li><a class="ns-mobile-drawer__link" href="/?view=page">Contact Us</a></li>
        </ul></nav>
      </div>
    </header>
    <div class="ns-search-modal" id="ns-search-modal" hidden role="dialog" aria-modal="true">
      <form class="ns-search-modal__bar" action="/" method="get">
        <input type="hidden" name="view" value="search"/>
        <input class="ns-search-modal__input" id="ns-search-modal-input" type="search" name="q" placeholder="Search ..."/>
        <button class="ns-search-modal__submit" type="submit" aria-label="Submit search">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="16.65" y1="16.65" x2="21" y2="21"/></svg>
        </button>
      </form>
    </div>`;

  const footer = `
    <footer class="ns-footer">
      <div class="ns-footer__columns">
        <div>
          <p class="ns-logo ns-logo--inverted"><a class="ns-logo__link" href="/?view=home"><span class="ns-logo__first">NARC</span><span class="ns-logo__badge">SPOTLIGHT</span></a></p>
          <p class="ns-footer__mission">Narc Spotlight exists for people seeking to understand narcissistic behaviour and the patterns behind toxic relationships. Founded by Sandra Iliya.</p>
        </div>
        <div>
          <h3 class="ns-footer__heading">Useful Links</h3>
          <ul class="ns-footer__links">
            <li><a href="/?view=page">About Us</a></li>
            <li><a href="/?view=page">Contact Us</a></li>
            <li><a href="/?view=blog">Blog</a></li>
          </ul>
        </div>
        <div>
          <h3 class="ns-footer__heading">Let's Stay in Touch</h3>
          <div class="ns-social-pills">
            <a class="ns-social-pill" href="${config.brand.pinterestUrl}" target="_blank" rel="noreferrer noopener">Pinterest</a>
            <a class="ns-social-pill" href="mailto:${config.brand.email}">Mail</a>
          </div>
        </div>
      </div>
      <p class="ns-footer__factcheck">Every article on Narc Spotlight is fact-checked, reviewed for accuracy, and carefully proofread before it goes live!</p>
      <hr class="ns-footer__divider"/>
      <p class="ns-footer__copyright">&copy; 2026 Narc Spotlight | All Rights Reserved</p>
    </footer>`;

  const homeMain = `
    <section class="ns-hero">
      <div class="ns-hero__columns">
        <div>
          <h1 class="ns-hero__title">See the Patterns.<br/>Trust Yourself Again.</h1>
          <p class="ns-hero__lead">Understand the patterns behind narcissistic relationships, recognise the tactics that keep you confused, and find your way back to trusting yourself.</p>
          <a class="ns-hard-shadow-btn" href="/?view=blog">Explore Narc Spotlight</a>
        </div>
        <div class="ns-hero__frame-wrap">
          <figure class="ns-hero__photo"><img src="/assets/images/hero-narc-spotlight.jpg" alt="Hero portrait"/></figure>
        </div>
      </div>
    </section>
    <section class="ns-categories">
      <h2 class="ns-categories__heading">Where would you like to start?</h2>
      <div class="ns-categories__grid">
        <article class="ns-cat-card"><figure class="ns-cat-card__image"><img src="/assets/images/cat-healing-recovery.jpg" alt="Healing and recovery"/></figure><a class="ns-overlap-btn" href="/?view=label&amp;label=Healing+and+recovery">Show Me More</a><h3 class="ns-cat-card__label">Healing and recovery</h3></article>
        <article class="ns-cat-card"><figure class="ns-cat-card__image"><img src="/assets/images/cat-narc-tactic-exposed.jpeg" alt="Narc tactic exposed"/></figure><a class="ns-overlap-btn" href="/?view=label&amp;label=Narc+tactic+exposed">Show Me More</a><h3 class="ns-cat-card__label">Narc tactic exposed</h3></article>
        <article class="ns-cat-card"><figure class="ns-cat-card__image"><img src="/assets/images/cat-surviving-toxic-cycle.jpeg" alt="Surviving the Toxic Cycle"/></figure><a class="ns-overlap-btn" href="/?view=label&amp;label=Surviving+the+Toxic+Cycle">Show Me More</a><h3 class="ns-cat-card__label">Surviving the Toxic Cycle</h3></article>
      </div>
    </section>
    <section class="ns-newsletter"><div class="ns-newsletter__inner">
      <h2 class="ns-newsletter__title">LET'S MAKE SENSE OF WHAT YOU'VE BEEN THROUGH.</h2>
      <p class="ns-newsletter__sub">&#10022; THOUGHTFUL INSIGHTS ON MANIPULATION, NARCISSISTIC RELATIONSHIPS AND THE JOURNEY BACK TO YOURSELF &#10022;</p>
      <form class="ns-newsletter-form" method="post" novalidate>
        <input class="ns-newsletter-form__input" type="text" name="name" placeholder="Name"/>
        <input class="ns-newsletter-form__input" type="email" name="email" placeholder="Email" required/>
        <button class="ns-newsletter-form__submit" type="submit">Get the Newsletter</button>
        <p class="ns-newsletter-form__status" aria-live="polite"></p>
      </form>
    </div></section>
    <section class="ns-loved-section"><div class="ns-loved-banner"><h2 class="ns-loved-banner__title">Posts You Would LOVE!!!</h2></div><div class="ns-loved-frame"><div class="ns-post-grid ns-post-grid--4" data-ns-feed="featured" data-ns-label="Featured" data-ns-count="4"></div></div></section>
    <div class="ns-strip-header"><div class="ns-strip-header__inner"><h2 class="ns-strip-header__title">Latest<br/>Posts</h2><a class="ns-see-all-btn" href="/?view=blog">See<br/>All</a></div></div>
    <section class="ns-feed-section"><div class="ns-feed-frame"><div class="ns-post-grid ns-post-grid--3" data-ns-feed="latest" data-ns-label="" data-ns-count="6"></div></div></section>
    <section class="ns-author-section"><div class="ns-author-columns"><div class="ns-polaroid-stack"><div class="ns-polaroid ns-polaroid--top"><img src="/assets/images/author-sandra-selfie.jpg" alt="Sandra Iliya"/></div><div class="ns-polaroid ns-polaroid--bottom"><img src="/assets/images/author-sandra-portrait.jpg" alt="Sandra Iliya"/><p class="ns-polaroid-signature">Sandra Iliya</p></div></div><div class="ns-author__bio"><p class="ns-author__eyebrow">MEET SANDRA</p><h2 class="ns-author__greeting">Well, hello!</h2><p>I'm <strong>Sandra Iliya</strong>, founder and Senior Editor of Narc Spotlight.</p><div class="ns-author__cta"><a class="ns-hard-shadow-btn" href="/?view=page">Learn More About Sandra</a></div></div></div></section>`;

  const main = view === 'home' ? homeMain : `<div class="ns-error-main"><div class="ns-error-inner"><h1 class="ns-error-code">${escapeHtml(view.toUpperCase())}</h1><p class="ns-error-text">Use the MoseB Dev Studio preview bar for full multi-view previews.</p><a class="ns-hard-shadow-btn" href="/?view=home">Back to Homepage</a></div></div>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
    <link href="https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&family=Montserrat:wght@400;500;600;700;800&display=swap" rel="stylesheet"/>
    <style>${styles}</style></head><body><div class="ns-site">${header}<main class="ns-main">${main}</main>${footer}</div>
    <script>window.__NS_PREVIEW_MODE__=true;window.__NS_PREVIEW_FEED__=function(l,n){var s=${JSON.stringify(SAMPLE_POSTS)};var r=l?s.filter(function(p){return p.labels.indexOf(l)!==-1;}):s;return{posts:r.slice(0,n||6),total:r.length};};window.NARC_SPOTLIGHT_CONFIG=${JSON.stringify(config)};${scripts}</script></body></html>`;
}

http
  .createServer((req, res) => {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`);
    if (url.pathname.startsWith('/assets/')) {
      const filePath = path.resolve(__dirname, '.' + url.pathname);
      if (filePath.startsWith(path.join(__dirname, 'assets')) && fs.existsSync(filePath)) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
      renderPreview(
        url.searchParams.get('view') || 'home',
        url.searchParams.get('q') || '',
        url.searchParams.get('label') || 'Healing and recovery'
      )
    );
  })
  .listen(PORT, '127.0.0.1', () => {
    console.log(`Narc Spotlight local preview: http://localhost:${PORT}`);
  });
