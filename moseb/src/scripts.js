/* ==========================================================================
   NARC SPOTLIGHT — Blogger Progressive Enhancement & JSON Feed Engine
   ========================================================================== */

(function () {
  'use strict';

  var CONFIG = window.NARC_SPOTLIGHT_CONFIG || {
    newsletter: {
      formId: '10324891',
      actionUrl: 'https://app.kit.com/forms/10324891/subscriptions'
    },
    feeds: {
      featuredLabel: 'Featured',
      featuredCount: 4,
      latestCount: 6,
      categorySections: [],
      relatedCount: 5,
      postsPerPage: 20
    }
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(isoString) {
    if (!isoString) return '';
    try {
      var d = new Date(isoString);
      return d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    } catch (e) {
      return '';
    }
  }

  function stripHtml(html) {
    var div = document.createElement('div');
    div.innerHTML = html || '';
    return (div.textContent || div.innerText || '').trim();
  }

  function truncateWords(text, maxWords) {
    var words = (text || '').split(/\s+/).filter(Boolean);
    if (words.length <= maxWords) return words.join(' ');
    return words.slice(0, maxWords).join(' ') + '...';
  }

  function upgradeBloggerThumb(url) {
    if (!url) return '';
    return url
      .replace(/\/s72-c(\/|$)/, '/w800-h500-c$1')
      .replace(/=s72-c$/, '=w800-h500-c')
      .replace(/\/s72-w[0-9]+-h[0-9]+-c(\/|$)/, '/w800-h500-c$1');
  }

  function normalizeEntry(entry) {
    var title = entry.title && entry.title.$t ? entry.title.$t : 'Untitled';
    var url = '#';
    var links = entry.link || [];
    for (var i = 0; i < links.length; i++) {
      if (links[i].rel === 'alternate') {
        url = links[i].href;
        break;
      }
    }
    var thumb = '';
    if (entry.media$thumbnail && entry.media$thumbnail.url) {
      thumb = upgradeBloggerThumb(entry.media$thumbnail.url);
    } else if (entry.content && entry.content.$t) {
      var m = /<img[^>]+src=['"]([^'"]+)['"]/i.exec(entry.content.$t);
      if (m && m[1]) thumb = m[1];
    } else if (entry.summary && entry.summary.$t) {
      var sm = /<img[^>]+src=['"]([^'"]+)['"]/i.exec(entry.summary.$t);
      if (sm && sm[1]) thumb = sm[1];
    }
    var labels = (entry.category || []).map(function (c) {
      return c.term;
    });
    var rawText =
      (entry.summary && entry.summary.$t) ||
      (entry.content && entry.content.$t) ||
      '';
    return {
      title: title,
      url: url,
      thumb: thumb,
      date: formatDate(entry.published && entry.published.$t),
      excerpt: truncateWords(stripHtml(rawText), 24),
      labels: labels
    };
  }

  function fetchFeed(label, maxResults, startIndex) {
    var max = maxResults || 6;
    var start = startIndex || 1;

    // Optional local preview hook injected by preview server when offline
    if (window.__NS_PREVIEW_FEED__ && typeof window.__NS_PREVIEW_FEED__ === 'function') {
      return Promise.resolve(window.__NS_PREVIEW_FEED__(label, max, start));
    }

    var base = '/feeds/posts/default';
    if (label) {
      base += '/-/' + encodeURIComponent(label);
    }
    var endpoint =
      base +
      '?alt=json&max-results=' +
      encodeURIComponent(String(max)) +
      '&start-index=' +
      encodeURIComponent(String(start));

    return fetch(endpoint)
      .then(function (res) {
        if (!res.ok) throw new Error('Feed request failed');
        return res.json();
      })
      .then(function (json) {
        var feed = json.feed || {};
        var entries = (feed.entry || []).map(normalizeEntry);
        var total =
          feed.openSearch$totalResults && feed.openSearch$totalResults.$t
            ? parseInt(feed.openSearch$totalResults.$t, 10)
            : entries.length;
        return { posts: entries, total: total };
      })
      .catch(function () {
        return { posts: [], total: 0 };
      });
  }

  /* ------------------------------------------------------------------------
     Header: Search Modal & Mobile Slide-Out Drawer
     ------------------------------------------------------------------------ */
  function initHeader() {
    var header = document.getElementById('ns-header');
    var toggle = document.getElementById('ns-mobile-toggle');
    var drawer = document.getElementById('ns-mobile-drawer');
    var searchBtn = document.getElementById('ns-search-trigger');
    var searchModal = document.getElementById('ns-search-modal');
    var searchInput = document.getElementById('ns-search-modal-input');

    var menuTimer = null;
    var searchTimer = null;

    function openMenu() {
      if (!header || !drawer || !toggle) return;
      closeSearch();
      if (menuTimer) {
        clearTimeout(menuTimer);
        menuTimer = null;
      }
      drawer.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      toggle.setAttribute('aria-label', 'Close menu');
      requestAnimationFrame(function () {
        header.classList.add('is-menu-open');
      });
    }

    function closeMenu() {
      if (!header || !drawer || !toggle || drawer.hidden) return;
      header.classList.remove('is-menu-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open menu');
      menuTimer = setTimeout(function () {
        if (!header.classList.contains('is-menu-open')) {
          drawer.hidden = true;
        }
      }, 220);
    }

    function openSearch() {
      if (!searchModal) return;
      closeMenu();
      if (searchTimer) {
        clearTimeout(searchTimer);
        searchTimer = null;
      }
      searchModal.hidden = false;
      document.documentElement.classList.add('ns-search-open');
      requestAnimationFrame(function () {
        searchModal.classList.add('is-open');
        if (searchInput) {
          try {
            searchInput.focus({ preventScroll: true });
          } catch (e) {
            searchInput.focus();
          }
        }
      });
    }

    function closeSearch() {
      if (!searchModal || searchModal.hidden) return;
      searchModal.classList.remove('is-open');
      document.documentElement.classList.remove('ns-search-open');
      searchTimer = setTimeout(function () {
        if (!searchModal.classList.contains('is-open')) {
          searchModal.hidden = true;
        }
      }, 220);
    }

    if (toggle) {
      toggle.addEventListener('click', function (e) {
        e.stopPropagation();
        if (header.classList.contains('is-menu-open')) {
          closeMenu();
        } else {
          openMenu();
        }
      });
    }

    if (drawer) {
      drawer.addEventListener('click', function (e) {
        var link = e.target.closest('a');
        if (link) closeMenu();
      });
    }

    if (searchBtn) {
      searchBtn.addEventListener('click', function (e) {
        e.preventDefault();
        if (searchModal && searchModal.classList.contains('is-open')) {
          closeSearch();
        } else {
          openSearch();
        }
      });
    }

    if (searchModal) {
      searchModal.addEventListener('click', function (e) {
        if (e.target === searchModal) closeSearch();
      });
    }

    document.addEventListener('click', function (e) {
      if (header && header.classList.contains('is-menu-open') && !header.contains(e.target)) {
        closeMenu();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeSearch();
        closeMenu();
      }
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 900) {
        closeMenu();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Newsletter Form (Kit Public Form Endpoint — Form ID 10324891)
     ------------------------------------------------------------------------ */
  function initNewsletter() {
    var forms = document.querySelectorAll('.ns-newsletter-form');
    forms.forEach(function (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        var statusEl = form.querySelector('.ns-newsletter-form__status');
        var nameInput = form.querySelector('input[name="name"]');
        var emailInput = form.querySelector('input[name="email"]');
        var submitBtn = form.querySelector('button[type="submit"]');

        var name = nameInput ? nameInput.value.trim() : '';
        var email = emailInput ? emailInput.value.trim() : '';

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          if (statusEl) statusEl.textContent = 'Please enter a valid email address.';
          if (emailInput) emailInput.focus();
          return;
        }

        if (submitBtn) submitBtn.disabled = true;
        if (statusEl) statusEl.textContent = 'Subscribing...';

        function showThankYou() {
          var box = document.createElement('div');
          box.className = 'ns-newsletter-success';
          box.setAttribute('role', 'status');
          box.setAttribute('aria-live', 'polite');

          var title = document.createElement('h3');
          title.className = 'ns-newsletter-success__title';
          title.textContent = 'Thank you!';

          var body = document.createElement('p');
          body.className = 'ns-newsletter-success__text';
          body.textContent = 'You have successfully joined our subscriber list.';

          box.appendChild(title);
          box.appendChild(body);
          form.replaceWith(box);
          requestAnimationFrame(function () {
            box.classList.add('is-visible');
          });
        }

        // Local preview short-circuit so testing does not send dummy emails to Kit
        if (window.__NS_PREVIEW_MODE__) {
          setTimeout(showThankYou, 250);
          return;
        }

        var actionUrl =
          form.getAttribute('data-kit-action') ||
          (CONFIG.newsletter && CONFIG.newsletter.actionUrl) ||
          'https://app.kit.com/forms/10324891/subscriptions';

        var formData = new FormData();
        formData.append('email_address', email);
        if (name) {
          formData.append('fields[first_name]', name);
        }

        fetch(actionUrl, {
          method: 'POST',
          body: formData,
          mode: 'no-cors'
        })
          .then(function () {
            showThankYou();
          })
          .catch(function () {
            if (submitBtn) submitBtn.disabled = false;
            if (statusEl) {
              statusEl.textContent = 'Connection error. Please check your internet and try again.';
            }
          });
      });
    });
  }

  /* ------------------------------------------------------------------------
     Homepage JSON Feed Grids
     ------------------------------------------------------------------------ */
  function renderCardHtml(post) {
    var imgHtml = post.thumb
      ? '<a class="ns-post-card__thumb" href="' +
        escapeHtml(post.url) +
        '"><img loading="lazy" src="' +
        escapeHtml(post.thumb) +
        '" alt="' +
        escapeHtml(post.title) +
        '" /></a>'
      : '';
    return (
      '<article class="ns-post-card">' +
      imgHtml +
      '<h3 class="ns-post-card__title"><a href="' +
      escapeHtml(post.url) +
      '">' +
      escapeHtml(post.title) +
      '</a></h3>' +
      '<time class="ns-post-card__date">' +
      escapeHtml(post.date) +
      '</time>' +
      '</article>'
    );
  }

  function initHomeFeeds() {
    var containers = document.querySelectorAll('[data-ns-feed]');
    containers.forEach(function (el) {
      var label = el.getAttribute('data-ns-label') || '';
      var count = parseInt(el.getAttribute('data-ns-count') || '3', 10);
      var emptyMsg =
        el.getAttribute('data-ns-empty') ||
        'Publish posts in Blogger to populate this section.';

      fetchFeed(label, count, 1).then(function (res) {
        if (!res.posts.length) {
          el.innerHTML = '<p class="ns-feed-empty">' + escapeHtml(emptyMsg) + '</p>';
          return;
        }
        el.innerHTML = res.posts.map(renderCardHtml).join('');
      });
    });
  }

  /* ------------------------------------------------------------------------
     Single Post: Dedup Featured Image + Related Posts Strip
     ------------------------------------------------------------------------ */
  function initSinglePost() {
    var featured = document.querySelector('.ns-single-featured img');
    var body = document.querySelector('.ns-single-content');

    if (featured && body) {
      var featuredSrc = (featured.getAttribute('src') || '').split('?')[0].replace(/\/(w\d+|s\d+)[^/]*\//, '/');
      var firstImg = body.querySelector('img');
      if (firstImg) {
        var firstSrc = (firstImg.getAttribute('src') || '').split('?')[0].replace(/\/(w\d+|s\d+)[^/]*\//, '/');
        if (featuredSrc && firstSrc && (firstSrc === featuredSrc || firstSrc.indexOf(featuredSrc.split('/').pop()) !== -1)) {
          var wrapper = firstImg.closest('.separator, figure, p');
          if (wrapper && wrapper.textContent.trim() === '') {
            wrapper.remove();
          } else {
            firstImg.remove();
          }
        }
      }
    }

    var relatedList = document.getElementById('ns-related-posts-list');
    if (relatedList) {
      var label = relatedList.getAttribute('data-ns-label') || '';
      var currentUrl = relatedList.getAttribute('data-ns-current-url') || window.location.href;
      var maxRelated = (CONFIG.feeds && CONFIG.feeds.relatedCount) || 5;

      function populate(posts) {
        var filtered = posts.filter(function (p) {
          return p.url !== currentUrl && p.url !== window.location.href;
        });
        var slice = filtered.slice(0, maxRelated);
        if (!slice.length) {
          var section = relatedList.closest('.ns-related-posts');
          if (section) section.hidden = true;
          return;
        }
        relatedList.innerHTML = slice
          .map(function (p) {
            return '<li><a href="' + escapeHtml(p.url) + '">' + escapeHtml(p.title) + '</a></li>';
          })
          .join('');
      }

      fetchFeed(label, maxRelated + 2, 1).then(function (res) {
        if (res.posts.length > 1 || !label) {
          populate(res.posts);
        } else {
          fetchFeed('', maxRelated + 2, 1).then(function (fallback) {
            populate(fallback.posts);
          });
        }
      });
    }
  }

  /* ------------------------------------------------------------------------
     Archive / Label / Blog / Search Client-Side Numbered Pagination
     ------------------------------------------------------------------------ */
  function initPagination() {
    var pager = document.querySelector('[data-ns-pagination]');
    if (!pager) return;

    var mode = pager.getAttribute('data-ns-pagination'); // 'archive' or 'search'
    var label = pager.getAttribute('data-ns-label') || '';
    var perPage = parseInt(pager.getAttribute('data-ns-per-page') || '20', 10);
    var grid = document.getElementById('ns-archive-grid');

    if (window.__NS_PREVIEW_MODE__) {
      return;
    }

    if (mode === 'archive') {
      var currentPage = Math.max(
        1,
        parseInt(new URLSearchParams(window.location.search).get('page') || '1', 10)
      );

      fetchFeed(label, perPage, (currentPage - 1) * perPage + 1).then(function (res) {
        if (!res.total || res.total <= perPage) {
          pager.hidden = true;
          return;
        }
        var totalPages = Math.ceil(res.total / perPage);

        function buildArchiveCard(post) {
          var img = post.thumb
            ? '<a class="ns-archive-card__image" href="' +
              escapeHtml(post.url) +
              '"><img loading="lazy" src="' +
              escapeHtml(post.thumb) +
              '" alt="' +
              escapeHtml(post.title) +
              '" /></a>'
            : '';
          return (
            '<article class="ns-archive-card">' +
            img +
            '<h2 class="ns-archive-card__title"><a href="' +
            escapeHtml(post.url) +
            '">' +
            escapeHtml(post.title) +
            '</a></h2>' +
            '<p class="ns-archive-card__date">' +
            escapeHtml(post.date) +
            '</p>' +
            '<p class="ns-archive-card__excerpt">' +
            escapeHtml(post.excerpt) +
            '</p>' +
            '</article>'
          );
        }

        if (grid && currentPage > 1 && res.posts.length) {
          grid.innerHTML = res.posts.map(buildArchiveCard).join('');
        }

        var parts = [];
        var baseUrl = window.location.pathname;
        var baseParams = new URLSearchParams(window.location.search);
        baseParams.set('max-results', String(perPage));

        function pageHref(num) {
          var p = new URLSearchParams(baseParams.toString());
          p.set('page', String(num));
          return baseUrl + '?' + p.toString();
        }

        if (currentPage > 1) {
          parts.push(
            '<a class="ns-page-btn" href="' + pageHref(currentPage - 1) + '">Previous</a>'
          );
        }

        for (var i = 1; i <= totalPages; i++) {
          if (i === 1 || i === totalPages || Math.abs(i - currentPage) <= 1) {
            if (i === currentPage) {
              parts.push('<span class="ns-page-btn is-current">' + i + '</span>');
            } else {
              parts.push('<a class="ns-page-btn" href="' + pageHref(i) + '">' + i + '</a>');
            }
          } else if (i === currentPage - 2 || i === currentPage + 2) {
            parts.push('<span class="ns-page-dots">...</span>');
          }
        }

        if (currentPage < totalPages) {
          parts.push(
            '<a class="ns-page-btn" href="' + pageHref(currentPage + 1) + '">Next</a>'
          );
        }

        pager.innerHTML = parts.join('');
        pager.hidden = false;
      });
    }
  }

  function ready() {
    initHeader();
    initNewsletter();
    initHomeFeeds();
    initSinglePost();
    initPagination();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ready, { once: true });
  } else {
    ready();
  }
})();
