/* ==========================================================================
 * FurahaBox Real-Time Dynamic Storefront Layer
 * Preserves 100% of FurahaBox HTML/Bootstrap 5/Carousel design while syncing
 * products, images, filters, cart, wishlist, reviews, checkout & SSE live.
 * ========================================================================== */
(function ($) {
  'use strict';

  const SID_KEY = 'gifoy_sid_v1';
  const CURRENCY_KEY = 'gifoy_currency_v1';
  const isSeparateDevPort = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && window.location.port && window.location.port !== '3000';
  const API_BASE = (window.location.protocol === 'file:' || isSeparateDevPort) ? 'http://localhost:3000' : '';
  const CURRENCIES = {
    KSH: { code: 'KSH', label: 'KSh', prefix: 'KSh ', rate: 1, decimals: 0 },
    USD: { code: 'USD', label: 'USD', prefix: '$', rate: 0.00775, decimals: 2 },
    EUR: { code: 'EUR', label: 'EUR', prefix: '€', rate: 0.00725, decimals: 2 },
    GBP: { code: 'GBP', label: 'GBP', prefix: '£', rate: 0.00615, decimals: 2 },
    UGX: { code: 'UGX', label: 'UGX', prefix: 'USh ', rate: 28.5, decimals: 0 },
    TZS: { code: 'TZS', label: 'TZS', prefix: 'TSh ', rate: 20.5, decimals: 0 }
  };
  const productCache = new Map();
  let currentCart = { items: [], count: 0, subtotal: 0, discount: 0, shipping: 0, tax: 0, total: 0, coupon: '' };
  let currentWishlist = { items: [], count: 0 };

  let reloadHomeFn = null;
  let reloadCatalogFn = null;
  let reloadSingleFn = null;
  let reloadOrderCompleteFn = null;
  let reloadCategoryFn = null;
  let reloadUserDashboardFn = null;
  let reloadVirtualPageFn = null;
  let reloadCorporatePageFn = null;
  let reloadGiftFriendPageFn = null;
  let initialProductsPromise = null;

  function fetchInitialProducts() {
    if (!initialProductsPromise) {
      initialProductsPromise = apiFetch('/api/products?limit=60').catch(err => {
        initialProductsPromise = null;
        throw err;
      });
    }
    return initialProductsPromise;
  }

  function getSessionId() {
    let sid = localStorage.getItem(SID_KEY);
    if (!sid || !/^[a-zA-Z0-9_-]{8,64}$/.test(sid)) {
      sid = 'gf_' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      localStorage.setItem(SID_KEY, sid);
    }
    return sid;
  }

  async function apiFetch(url, opts = {}) {
    const fullUrl = url.startsWith('http') ? url : `${API_BASE}${url}`;
    const headers = Object.assign({ 'X-Session-Id': getSessionId() }, opts.headers || {});
    const res = await fetch(fullUrl, Object.assign({}, opts, { headers }));
    const text = await res.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch {
      throw new Error(`Unexpected response from server (${res.status}). Make sure Node server is running on port 3000.`);
    }
    if (data.sessionId && data.sessionId !== localStorage.getItem(SID_KEY)) {
      localStorage.setItem(SID_KEY, data.sessionId);
    }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getCurrency() {
    const code = (localStorage.getItem(CURRENCY_KEY) || 'KSH').toUpperCase();
    return CURRENCIES[code] ? code : 'KSH';
  }

  function updateCurrencyToggleUI() {
    const cfg = CURRENCIES[getCurrency()];
    $('.js-currency-toggle').html(`<i class="far fa-money-bill-wave"></i> ${cfg.label}`);
    $('.js-currency-menu a[data-currency]').each(function () {
      $(this).toggleClass('active fw-semibold', $(this).attr('data-currency') === cfg.code);
    });
  }

  function rerenderCurrencyEverywhere() {
    updateCurrencyToggleUI();
    $('[data-ksh]').each(function () {
      $(this).text(money(Number($(this).attr('data-ksh'))));
    });
    renderHeaderCart();
    renderShopCartTable();
    renderCheckoutSummary();
    renderWishlistGrid();
    if ($('.price-range').length && $.fn.slider) {
      const vals = $('.price-range').slider('values');
      if (Array.isArray(vals) && vals.length === 2) {
        $('#price-amount').val(`${money(vals[0])} - ${money(vals[1])}`);
      }
    }
    if (reloadHomeFn) reloadHomeFn();
    if (reloadCatalogFn) reloadCatalogFn();
    if (reloadSingleFn) reloadSingleFn();
    if (reloadOrderCompleteFn) reloadOrderCompleteFn();
    if (reloadUserDashboardFn) reloadUserDashboardFn();
    if (reloadVirtualPageFn) reloadVirtualPageFn();
    if (reloadCorporatePageFn) reloadCorporatePageFn();
    if (reloadGiftFriendPageFn) reloadGiftFriendPageFn();
  }

  function setCurrency(code) {
    const upper = String(code || 'KSH').toUpperCase();
    if (!CURRENCIES[upper]) return;
    localStorage.setItem(CURRENCY_KEY, upper);
    rerenderCurrencyEverywhere();
    showToast(`Currency switched to ${CURRENCIES[upper].label}`);
  }

  function money(kshAmount) {
    const cfg = CURRENCIES[getCurrency()];
    const converted = Number(kshAmount || 0) * cfg.rate;
    const formatted = converted.toLocaleString('en-US', {
      minimumFractionDigits: cfg.decimals,
      maximumFractionDigits: cfg.decimals
    });
    return `${cfg.prefix}${formatted}`;
  }

  function renderStars(rating) {
    const r = Number(rating || 4.5);
    let html = '';
    for (let i = 1; i <= 5; i++) {
      if (r >= i) html += '<i class="fas fa-star"></i>';
      else if (r >= i - 0.5) html += '<i class="fas fa-star-half-alt"></i>';
      else html += '<i class="far fa-star"></i>';
    }
    return html;
  }

  function resolveImg(url) {
    if (!url) return `${API_BASE}/uploads/products/01.png`;
    if (url.startsWith('/uploads/')) return `${API_BASE}${url}`;
    return url;
  }

  function showToast(message, isError = false) {
    let container = document.getElementById('gifoy-toast-wrap');
    if (!container) {
      container = document.createElement('div');
      container.id = 'gifoy-toast-wrap';
      container.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:1090;display:flex;flex-direction:column;gap:10px;max-width:340px;';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = 'shadow-lg rounded-3 px-4 py-3 text-white d-flex align-items-center gap-2';
    toast.style.cssText = `background:${isError ? '#F05454' : '#280433'};border-left:4px solid ${isError ? '#fff' : '#F88000'};font-size:14px;animation:fadeInUp .25s ease;`;
    toast.innerHTML = `<i class="far ${isError ? 'fa-circle-exclamation' : 'fa-circle-check'}" style="color:${isError ? '#fff' : '#F88000'}"></i><span>${esc(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity .25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 2800);
  }

  // =========================================================================
  // Backend-Synced Cart & Wishlist
  // =========================================================================
  async function syncCartFromBackend() {
    try {
      currentCart = await apiFetch('/api/cart');
      renderHeaderCart();
      renderShopCartTable();
      renderCheckoutSummary();
    } catch (err) {
      console.error('Cart sync error:', err);
    }
  }

  async function syncWishlistFromBackend() {
    try {
      currentWishlist = await apiFetch('/api/wishlist');
      renderHeaderWishlist();
      renderWishlistGrid();
    } catch (err) {
      console.error('Wishlist sync error:', err);
    }
  }

  async function addToCart(productId, qty = 1, opts = {}) {
    try {
      currentCart = await apiFetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: Number(productId),
          quantity: Math.max(1, Number(qty) || 1),
          size: opts.size || 'Standard',
          color: opts.color || 'Default'
        })
      });
      renderHeaderCart();
      renderShopCartTable();
      renderCheckoutSummary();
      const prod = productCache.get(Number(productId));
      showToast(`Added "${prod ? prod.title : 'item'}" to cart`);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function toggleWishlist(productId) {
    try {
      const res = await apiFetch('/api/wishlist/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: Number(productId) })
      });
      currentWishlist = { items: res.items, count: res.count };
      renderHeaderWishlist();
      renderWishlistGrid();
      showToast(res.added ? `Saved "${res.title}" to wishlist` : `Removed "${res.title}" from wishlist`);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function renderHeaderWishlist() {
    const count = currentWishlist.count || 0;
    $('.nav-right-list a[href="wishlist.html"] span, .mobile-menu-right a[href="wishlist.html"] span').text(count);
    $('.sidebar-list a[href="wishlist.html"] .badge').text(String(count).padStart(2, '0'));
  }

  function renderHeaderCart() {
    const items = currentCart.items || [];
    const totalQty = currentCart.count || 0;
    const totalAmt = currentCart.subtotal || 0;

    $('.dropdown-cart > a.shop-cart span, .mobile-menu-right a.shop-cart span').text(totalQty);
    $('.dropdown-cart-header span').text(`${String(totalQty).padStart(2, '0')} Items`);
    $('.dropdown-cart-total .total-amount').text(money(totalAmt));

    const $ul = $('.dropdown-cart-list');
    if (!$ul.length) return;
    if (!items.length) {
      $ul.html('<li class="text-center py-3 text-muted" style="font-size:14px;">Your cart is empty.</li>');
      return;
    }
    $ul.html(items.map(item => `
      <li>
        <div class="dropdown-cart-item">
          <div class="cart-img">
            <a href="shop-single.html?id=${item.id}"><img src="${esc(resolveImg(item.image_url))}" alt="${esc(item.title)}"></a>
          </div>
          <div class="cart-info">
            <h4><a href="shop-single.html?id=${item.id}">${esc(item.title)}</a></h4>
            <p class="cart-qty">${item.quantity}x - <span class="cart-amount">${money(item.price)}</span></p>
          </div>
          <a href="#" class="cart-remove js-header-cart-remove" data-item-id="${item.item_id}" title="Remove this item"><i class="far fa-times-circle"></i></a>
        </div>
      </li>
    `).join(''));
  }

  // =========================================================================
  // Product Card Builders (exact FurahaBox Bootstrap 5 markup)
  // =========================================================================
  function buildBadgeHtml(p) {
    if (!p.badge && !p.badge_label) return '';
    const map = { new: 'new', hot: 'hot', out: 'out', discount: 'discount', trending: 'new' };
    const cls = map[p.badge] || 'new';
    return `<span class="type ${cls}">${esc(p.badge_label || p.badge)}</span>`;
  }

  function buildGridCard(p, wrapperClass = '') {
    productCache.set(Number(p.id), p);
    const priceHtml = p.old_price && p.old_price > p.price
      ? `<del>${money(p.old_price)}</del><span>${money(p.price)}</span>`
      : `<span>${money(p.price)}</span>`;
    const card = `
      <div class="product-item" data-product-id="${p.id}">
        <div class="product-img">
          ${buildBadgeHtml(p)}
          <a href="shop-single.html?id=${p.id}"><img src="${esc(resolveImg(p.image_url))}" alt="${esc(p.title)}" loading="lazy" decoding="async"></a>
          <div class="product-action-wrap">
            <div class="product-action">
              <a href="#" class="js-quickview" data-id="${p.id}" data-bs-toggle="modal" data-bs-target="#quickview" data-tooltip="tooltip" title="Quick View"><i class="far fa-eye"></i></a>
              <a href="#" class="js-add-wishlist" data-id="${p.id}" data-tooltip="tooltip" title="Add To Wishlist"><i class="far fa-heart"></i></a>
              <a href="#" class="js-gift-friend" data-id="${p.id}" data-tooltip="tooltip" title="Gift a Friend"><i class="far fa-gift"></i></a>
            </div>
          </div>
        </div>
        <div class="product-content">
          <div class="product-info">
            <h3 class="product-title"><a href="shop-single.html?id=${p.id}">${esc(p.title)}</a></h3>
            <div class="product-rate">${renderStars(p.rating)}</div>
            <div class="product-price">${priceHtml}</div>
          </div>
          <button type="button" class="product-cart-btn js-add-cart" data-id="${p.id}" data-bs-placement="left" data-tooltip="tooltip" title="Add To Cart">
            <i class="far fa-shopping-bag"></i>
          </button>
        </div>
      </div>
    `;
    return wrapperClass ? `<div class="${wrapperClass}">${card}</div>` : card;
  }

  function buildListCard(p) {
    productCache.set(Number(p.id), p);
    const priceHtml = p.old_price && p.old_price > p.price
      ? `<del>${money(p.old_price)}</del><span>${money(p.price)}</span>`
      : `<span>${money(p.price)}</span>`;
    return `
      <div class="col-md-12">
        <div class="product-item" data-product-id="${p.id}">
          <div class="product-img">
            ${buildBadgeHtml(p)}
            <a href="shop-single.html?id=${p.id}"><img src="${esc(resolveImg(p.image_url))}" alt="${esc(p.title)}" loading="lazy" decoding="async"></a>
            <div class="product-action-wrap">
              <div class="product-action">
                <a href="#" class="js-quickview" data-id="${p.id}" data-bs-toggle="modal" data-bs-target="#quickview" data-tooltip="tooltip" title="Quick View"><i class="far fa-eye"></i></a>
                <a href="#" class="js-add-wishlist" data-id="${p.id}" data-tooltip="tooltip" title="Add To Wishlist"><i class="far fa-heart"></i></a>
                <a href="#" class="js-gift-friend" data-id="${p.id}" data-tooltip="tooltip" title="Gift a Friend"><i class="far fa-gift"></i></a>
              </div>
            </div>
          </div>
          <div class="product-content">
            <h3 class="product-title"><a href="shop-single.html?id=${p.id}">${esc(p.title)}</a></h3>
            <div class="product-rate">${renderStars(p.rating)}</div>
            <p>${esc(p.description)}</p>
            <div class="product-bottom">
              <div class="product-price">${priceHtml}</div>
              <button type="button" class="product-cart-btn js-add-cart" data-id="${p.id}" data-bs-placement="left" data-tooltip="tooltip" title="Add To Cart">
                <i class="far fa-shopping-bag"></i>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function reinitOwl($el, opts) {
    if (!$el.length || !$.fn.owlCarousel) return;
    if ($el.hasClass('owl-loaded')) {
      $el.trigger('destroy.owl.carousel');
      $el.removeClass('owl-loaded owl-drag');
    }
    $el.owlCarousel(opts);
  }

  function refreshTooltips(scope) {
    if (!window.bootstrap || !bootstrap.Tooltip) return;
    const root = scope || document;
    root.querySelectorAll('[data-tooltip="tooltip"]').forEach(el => {
      if (!bootstrap.Tooltip.getInstance(el)) new bootstrap.Tooltip(el);
    });
  }

  function openQuickView(product) {
    if (!product) return;
    const $m = $('#quickview');
    if (!$m.length) return;
    $m.find('.modal-body .col-lg-6:first img').attr('src', resolveImg(product.image_url)).attr('alt', product.title);
    $m.find('.quickview-title').text(product.title);
    $m.find('.quickview-rating').html(`${renderStars(product.rating)} <span class="rating-count">(${product.review_count || 4} Customer Reviews)</span>`);
    const priceHtml = product.old_price && product.old_price > product.price
      ? `<del>${money(product.old_price)}</del><span>${money(product.price)}</span>`
      : `<span>${money(product.price)}</span>`;
    $m.find('.quickview-price h5').html(priceHtml);
    const stockText = product.stock > 0 ? `Available (${product.stock})` : 'Out Of Stock';
    $m.find('.quickview-list').html(`
      <li>Brand:<span>${esc(product.brand)}</span></li>
      <li>Category:<span>${esc(product.category)}</span></li>
      <li>Stock:<span class="stock">${esc(stockText)}</span></li>
      <li>Code:<span>${esc(product.sku)}</span></li>
    `);
    $m.find('.quickview-cart a').off('click').on('click', function (e) {
      e.preventDefault();
      addToCart(product.id, 1);
    });
  }

  // =========================================================================
  // Global Nav & Static Forms
  // =========================================================================
  function enhanceGlobalNav() {
    syncCustomerHeader();

    updateCurrencyToggleUI();
    $(document).on('click', '.js-currency-menu a[data-currency]', function (e) {
      e.preventDefault();
      setCurrency($(this).attr('data-currency'));
    });
    window.addEventListener('storage', (e) => {
      if (e.key === CURRENCY_KEY) rerenderCurrencyEverywhere();
    });

    $('.mega-menu-item a[href="shop-grid.html"], .footer-list a[href="shop-grid.html"], .main-category a').each(function () {
      const label = $(this).text().trim();
      if (label && $(this).attr('href') === 'shop-grid.html') {
        $(this).attr('href', `shop-grid.html?category=${encodeURIComponent(label)}`);
      }
    });

    $('.search-popup form').off('submit').on('submit', function (e) {
      e.preventDefault();
      const q = $(this).find('input[type="search"]').val().trim();
      window.location.href = q ? `shop-grid.html?search=${encodeURIComponent(q)}` : 'shop-grid.html';
    });

    $('.newsletter-form form').off('submit').on('submit', async function (e) {
      e.preventDefault();
      const $form = $(this);
      const email = $form.find('input[type="email"]').val().trim();
      if (!email) return;
      try {
        await apiFetch('/api/newsletter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email })
        });
        $form[0].reset();
        showToast('Subscribed to FurahaBox updates!');
      } catch (err) {
        showToast(err.message, true);
      }
    });
  }

  // =========================================================================
  // Home Page (index.html) - preserves hero slider & all static banners
  // =========================================================================
  function initHomePage() {
    const $slider1 = $('.product-slider');
    const $popularContent = $('#item-tabContent');
    if (!$slider1.length && !$popularContent.length) return;

    let homeFirstRun = true;
    reloadHomeFn = async function () {
      try {
        const data = homeFirstRun ? await fetchInitialProducts() : await apiFetch('/api/products?limit=60');
        homeFirstRun = false;
        const all = data.products || [];
        if (!all.length) return;

        // 1) Experience Premium Gifts (.product-slider2 outside .deal-area)
        const $premiumSlider = $('.product-area .product-slider2').first();
        if ($premiumSlider.length) {
          const premiumItems = all.slice(0, 6);
          $premiumSlider.html(premiumItems.map(p => buildGridCard(p)).join(''));
          reinitOwl($premiumSlider, {
            items: 3, loop: premiumItems.length > 3, margin: 20, smartSpeed: 400, nav: true,
            autoplay: false, autoplayHoverPause: true, dots: false,
            navText: ["<i class='far fa-angle-left'></i>", "<i class='far fa-angle-right'></i>"],
            responsive: { 0: { items: 1 }, 600: { items: 2 }, 1000: { items: 3 }, 1200: { items: 3 } }
          });
        }

        // 2) Trending Items (.product-slider)
        if ($slider1.length) {
          const trending = all.filter(p => (p.sections || []).includes('trending'));
          const list = trending.length >= 3 ? trending : all.slice(0, 8);
          $slider1.html(list.map(p => buildGridCard(p)).join(''));
          reinitOwl($slider1, {
            items: 5, loop: list.length > 5, margin: 25, smartSpeed: 400, nav: true,
            autoplay: false, autoplayHoverPause: true, dots: false,
            navText: ["<i class='far fa-angle-left'></i>", "<i class='far fa-angle-right'></i>"],
            responsive: { 0: { items: 1 }, 600: { items: 2 }, 1000: { items: 3 }, 1200: { items: 5 } }
          });
        }

        // 3) Popular Items tabs
        if ($popularContent.length) {
          $('#item-tab button[data-bs-toggle="pill"]').each(function () {
            const targetId = $(this).attr('data-bs-target');
            const catName = $(this).text().trim();
            const $paneRow = $(`${targetId} .row.g-4`);
            if (!$paneRow.length) return;
            let matches = all.filter(p => p.category.toLowerCase() === catName.toLowerCase());
            if (!matches.length) matches = all.slice(0, 8);
            $paneRow.html(matches.slice(0, 8).map(p => buildGridCard(p, 'col-md-6 col-lg-3')).join(''));
          });
        }

        // 4) Deal of the Day (.deal-area .product-slider2)
        const $dealSlider = $('.deal-area .product-slider2');
        if ($dealSlider.length) {
          const dealItems = all.filter(p => (p.sections || []).includes('deal') || (p.old_price && p.old_price > p.price));
          const list = dealItems.length >= 3 ? dealItems : all.slice(0, 6);
          $dealSlider.html(list.map(p => buildGridCard(p)).join(''));
          reinitOwl($dealSlider, {
            items: 3, loop: list.length > 3, margin: 20, smartSpeed: 400, nav: true,
            autoplay: false, autoplayHoverPause: true, dots: false,
            navText: ["<i class='far fa-angle-left'></i>", "<i class='far fa-angle-right'></i>"],
            responsive: { 0: { items: 1 }, 600: { items: 2 }, 1000: { items: 3 }, 1200: { items: 3 } }
          });
        }

        // 5) Update Category strip links & live counts
        updateCategoryStripCards(data.facets?.categories || []);
        refreshTooltips();
      } catch (err) {
        console.error('Failed loading home products:', err);
      }
    };

    reloadHomeFn();
  }

  function updateCategoryStripCards(catFacets) {
    const catList = catFacets || [];
    $('.category-item').each(function () {
      const $item = $(this);
      const title = $item.find('h4').text().trim();
      const norm = title.replace(' Gifts', '').toLowerCase();
      let matched = catList.find(c => c.category.toLowerCase() === title.toLowerCase())
        || catList.find(c => c.category.toLowerCase().includes(norm) || norm.includes(c.category.toLowerCase()));
      if (matched) {
        $item.find('p').text(`${String(matched.count).padStart(2, '0')} Items`);
        $item.find('a').attr('href', `shop-grid.html?category=${encodeURIComponent(matched.category)}`);
      } else {
        $item.find('a').attr('href', `shop-grid.html?category=${encodeURIComponent(title)}`);
      }
    });
  }

  // =========================================================================
  // Category & Brand Pages (category.html & brand.html)
  // =========================================================================
  function initCategoryAndBrandPages() {
    if (window.location.pathname.includes('category')) {
      reloadCategoryFn = async function () {
        try {
          const data = await apiFetch('/api/products?limit=1');
          updateCategoryStripCards(data.facets?.categories || []);
        } catch {}
      };
      reloadCategoryFn();
    }

    if (window.location.pathname.includes('brand') && $('.brand-area2').length) {
      const brands = ['Tovola', 'Sundoy', 'Sahoo Gifts', 'Casterly', 'Mainden Gifts', 'Novak'];
      $('.brand-area2 .brand-item').each(function (idx) {
        const b = brands[idx % brands.length];
        if (!$(this).closest('a').length) {
          $(this).css('cursor', 'pointer').attr('title', `Shop ${b}`).off('click').on('click', () => {
            window.location.href = `shop-grid.html?brand=${encodeURIComponent(b)}`;
          });
        }
      });
      $('.brand-area2 a.theme-btn').off('click').on('click', function (e) {
        e.preventDefault();
        window.location.href = 'shop-grid.html';
      });
    }
  }

  // =========================================================================
  // Shop Grid & Shop List (shop-grid.html & shop-list.html)
  // =========================================================================
  function initShopCatalogPage() {
    const $wrap = $('.shop-item-wrap');
    if (!$wrap.length) return;
    const isList = $wrap.hasClass('item-list');
    const $row = $wrap.find('.row.g-4').first();
    const urlParams = new URLSearchParams(window.location.search);

    const state = {
      search: urlParams.get('search') || '',
      category: urlParams.get('category') || '',
      giftType: urlParams.get('giftType') || '',
      source: urlParams.get('source') || '',
      brands: new Set((urlParams.get('brand') || '').split(',').map(s => s.trim()).filter(Boolean)),
      minPrice: '',
      maxPrice: '',
      inStock: false,
      onSale: false,
      minRating: '',
      size: '',
      sort: 'latest',
      page: 1,
      limit: isList ? 8 : 12
    };

    if (state.search) $('.shop-search-form input').val(state.search);
    if (state.giftType) $(`.js-gifttype-cb[value="${state.giftType}"]`).prop('checked', true);
    if (state.source) $(`.js-source-cb[value="${state.source}"]`).prop('checked', true);

    reloadCatalogFn = async function () {
      const qs = new URLSearchParams();
      if (state.search) qs.set('search', state.search);
      if (state.category) qs.set('category', state.category);
      if (state.giftType) qs.set('giftType', state.giftType);
      if (state.source) qs.set('sourceType', state.source);
      if (state.brands.size) qs.set('brand', Array.from(state.brands).join(','));
      if (state.minPrice !== '') qs.set('minPrice', state.minPrice);
      if (state.maxPrice !== '') qs.set('maxPrice', state.maxPrice);
      if (state.inStock) qs.set('inStock', '1');
      if (state.onSale) qs.set('onSale', '1');
      if (state.minRating) qs.set('minRating', state.minRating);
      if (state.size) qs.set('size', state.size);
      qs.set('sort', state.sort);
      qs.set('page', String(state.page));
      qs.set('limit', String(state.limit));

      try {
        const data = await apiFetch(`/api/products?${qs.toString()}`);
        const items = data.products || [];

        if (!items.length) {
          $row.html(`
            <div class="col-12 text-center py-5">
              <i class="far fa-box-open fa-3x mb-3" style="color:var(--theme-color)"></i>
              <h4>No products matched your filters</h4>
              <p class="text-muted">Try clearing your search or selecting another category.</p>
              <button type="button" class="theme-btn mt-2 js-reset-filters">Reset Filters</button>
            </div>
          `);
        } else {
          $row.html(items.map(p => isList ? buildListCard(p) : buildGridCard(p, 'col-md-6 col-lg-4 col-xl-3')).join(''));
        }

        const start = data.total ? ((data.page - 1) * data.limit + 1) : 0;
        const end = Math.min(data.total, data.page * data.limit);
        $('.shop-sort-show').text(`Showing ${start}-${end} of ${data.total} Results`);

        if (data.facets?.categories) {
          const $catUl = $('.shop-category-list');
          const totalAll = data.facets.categories.reduce((s, c) => s + c.count, 0);
          const allRow = `<li><a href="#" data-cat="" style="${!state.category ? 'color:var(--theme-color);font-weight:600;' : ''}">All Categories<span>(${totalAll})</span></a></li>`;
          $catUl.html(allRow + data.facets.categories.map(c => `
            <li><a href="#" data-cat="${esc(c.category)}" style="${state.category.toLowerCase() === c.category.toLowerCase() ? 'color:var(--theme-color);font-weight:600;' : ''}">${esc(c.category)}<span>(${c.count})</span></a></li>
          `).join(''));
        }

        if (data.facets?.brands) {
          const $brandUl = $('.shop-widget:has(.shop-widget-title:contains("Brands")) .shop-checkbox-list');
          if ($brandUl.length) {
            $brandUl.html(data.facets.brands.map((b, idx) => `
              <li>
                <div class="form-check">
                  <input class="form-check-input js-brand-cb" type="checkbox" value="${esc(b.brand)}" id="dyn-brand-${idx}" ${state.brands.has(b.brand) ? 'checked' : ''}>
                  <label class="form-check-label" for="dyn-brand-${idx}">${esc(b.brand)}<span>(${b.count})</span></label>
                </div>
              </li>
            `).join(''));
          }
        }

        const $pag = $('.pagination-area .pagination');
        if ($pag.length) {
          let pagHtml = `
            <li class="page-item ${data.page <= 1 ? 'disabled' : ''}">
              <a class="page-link" href="#" data-page="${Math.max(1, data.page - 1)}" aria-label="Previous"><span aria-hidden="true"><i class="far fa-arrow-left"></i></span></a>
            </li>
          `;
          for (let i = 1; i <= data.totalPages; i++) {
            pagHtml += `<li class="page-item ${i === data.page ? 'active' : ''}"><a class="page-link" href="#" data-page="${i}">${i}</a></li>`;
          }
          pagHtml += `
            <li class="page-item ${data.page >= data.totalPages ? 'disabled' : ''}">
              <a class="page-link" href="#" data-page="${Math.min(data.totalPages, data.page + 1)}" aria-label="Next"><span aria-hidden="true"><i class="far fa-arrow-right"></i></span></a>
            </li>
          `;
          $pag.html(pagHtml);
        }

        refreshTooltips($row[0]);
      } catch (err) {
        console.error(err);
        $row.html('<div class="col-12 text-center py-5 text-danger">Failed to load products from backend.</div>');
      }
    };

    $('.shop-search-form form').off('submit').on('submit', function (e) {
      e.preventDefault();
      state.search = $(this).find('input').val().trim();
      state.page = 1;
      reloadCatalogFn();
    });

    $(document).on('click', '.shop-category-list a', function (e) {
      e.preventDefault();
      state.category = $(this).attr('data-cat') || '';
      state.page = 1;
      reloadCatalogFn();
    });

    $(document).on('change', '.js-brand-cb', function () {
      const b = $(this).val();
      if (this.checked) state.brands.add(b);
      else state.brands.delete(b);
      state.page = 1;
      reloadCatalogFn();
    });

    $('#sale1').on('change', function () { state.onSale = this.checked; state.page = 1; reloadCatalogFn(); });
    $('#sale2').on('change', function () { state.inStock = this.checked; state.page = 1; reloadCatalogFn(); });

    // Ratings filter checkboxes (#rate1 = 5 stars .. #rate5 = 1 star)
    const rateMap = { rate1: '5', rate2: '4', rate3: '3', rate4: '2', rate5: '1' };
    $('#rate1, #rate2, #rate3, #rate4, #rate5').on('change', function () {
      if (this.checked) {
        $('#rate1, #rate2, #rate3, #rate4, #rate5').not(this).prop('checked', false);
        state.minRating = rateMap[this.id] || '';
      } else {
        state.minRating = '';
      }
      state.page = 1;
      reloadCatalogFn();
    });

    // Sizes filter checkboxes (#size1..#size5)
    $('#size1, #size2, #size3, #size4, #size5').on('change', function () {
      if (this.checked) {
        $('#size1, #size2, #size3, #size4, #size5').not(this).prop('checked', false);
        state.size = $(`label[for="${this.id}"]`).text().trim();
      } else {
        state.size = '';
      }
      state.page = 1;
      reloadCatalogFn();
    });

    $('.shop-sort-box select').on('change', function () {
      const val = $(this).val();
      const map = { '1': 'latest', '5': 'latest', '2': 'popular', '3': 'price_asc', '4': 'price_desc' };
      state.sort = map[val] || 'latest';
      state.page = 1;
      reloadCatalogFn();
    });

    if ($('.price-range').length && $.fn.slider) {
      $('.price-range').slider('option', {
        min: 0,
        max: 50000,
        step: 100,
        values: [0, 50000],
        slide: function (_e, ui) {
          $('#price-amount').val(`${money(ui.values[0])} - ${money(ui.values[1])}`);
        }
      });
      $('#price-amount').val(`${money(0)} - ${money(50000)}`);
      $('.price-range').on('slidechange', function (_e, ui) {
        state.minPrice = ui.values[0];
        state.maxPrice = ui.values[1];
        state.page = 1;
        reloadCatalogFn();
      });
    }

    $(document).on('click', '.pagination-area .page-link', function (e) {
      e.preventDefault();
      const pg = Number($(this).attr('data-page'));
      if (pg && pg !== state.page) {
        state.page = pg;
        reloadCatalogFn();
        window.scrollTo({ top: 260, behavior: 'smooth' });
      }
    });

    $(document).on('change', '.js-gifttype-cb', function () {
      if (this.checked) {
        $('.js-gifttype-cb').not(this).prop('checked', false);
        state.giftType = $(this).val();
      } else {
        state.giftType = '';
      }
      state.page = 1;
      reloadCatalogFn();
    });

    $(document).on('change', '.js-source-cb', function () {
      if (this.checked) {
        $('.js-source-cb').not(this).prop('checked', false);
        state.source = $(this).val();
      } else {
        state.source = '';
      }
      state.page = 1;
      reloadCatalogFn();
    });

    $(document).on('click', '.js-reset-filters', function () {
      state.search = '';
      state.category = '';
      state.giftType = '';
      state.source = '';
      state.brands.clear();
      state.minPrice = '';
      state.maxPrice = '';
      state.inStock = false;
      state.onSale = false;
      state.minRating = '';
      state.size = '';
      state.page = 1;
      $('.shop-search-form input').val('');
      $('.shop-checkbox-list input[type="checkbox"]').prop('checked', false);
      reloadCatalogFn();
    });

    $('.shop-sort-gl a').each(function () {
      const baseHref = $(this).attr('href');
      if (window.location.search) $(this).attr('href', baseHref + window.location.search);
    });

    reloadCatalogFn();
  }

  // =========================================================================
  // Single Product Page (shop-single.html) + Live Reviews
  // =========================================================================
  function initShopSinglePage() {
    const $single = $('.shop-single');
    if (!$single.length) return;
    const params = new URLSearchParams(window.location.search);

    function renderReviews(reviews, totalCount) {
      const $wrap = $('#tab3 .blog-comments');
      if (!$wrap.length) return;
      $wrap.find('> h5').text(`Reviews (${String(reviews.length || totalCount || 0).padStart(2, '0')})`);
      const $list = $wrap.find('.blog-comments-wrap');
      if (!reviews.length) {
        $list.html('<p class="text-muted py-3">No reviews yet. Be the first to review this gift!</p>');
        return;
      }
      const avatars = ['assets/img/blog/com-1.jpg', 'assets/img/blog/com-2.jpg', 'assets/img/blog/com-3.jpg'];
      $list.html(reviews.map((rev, idx) => `
        <div class="blog-comments-item ${idx === 0 ? 'mt-0' : ''}">
          <img src="${avatars[idx % avatars.length]}" alt="${esc(rev.author_name)}">
          <div class="blog-comments-content">
            <h5>${esc(rev.author_name)}</h5>
            <span><i class="far fa-clock"></i> ${esc(rev.created_at)}</span>
            ${rev.subject ? `<p class="fw-semibold mb-1">${esc(rev.subject)}</p>` : ''}
            <p>${esc(rev.comment)}</p>
            <div class="review-rating">${renderStars(rev.rating)}</div>
          </div>
        </div>
      `).join(''));
    }

    reloadSingleFn = async function () {
      let id = params.get('id');
      try {
        if (!id) {
          const listData = await apiFetch('/api/products?limit=1');
          id = listData.products?.[0]?.id;
        }
        if (!id) return;

        const { product, related, reviews } = await apiFetch(`/api/products/${encodeURIComponent(id)}`);
        productCache.set(Number(product.id), product);

        const gallery = (product.gallery && product.gallery.length) ? product.gallery : [resolveImg(product.image_url)];
        const $galleryWrap = $('.shop-single-gallery');
        if ($galleryWrap.find('.flexslider-thumbnails').length) {
          $galleryWrap.find('.flexslider-thumbnails').replaceWith(`
            <div class="flexslider-thumbnails">
              <ul class="slides">
                ${gallery.map(img => `<li data-thumb="${esc(resolveImg(img))}"><img src="${esc(resolveImg(img))}" alt="${esc(product.title)}"></li>`).join('')}
              </ul>
            </div>
          `);
          if ($.fn.flexslider) {
            $('.flexslider-thumbnails').flexslider({ animation: 'slide', controlNav: 'thumbnails' });
          }
        }

        $('.shop-single-title').text(product.title);
        $('.breadcrumb-title').text(product.title);
        $('.breadcrumb-menu li.active').text(product.title);
        $('.shop-single-rating').html(`${renderStars(product.rating)} <span class="rating-count">(${product.review_count || (reviews || []).length} Customer Reviews)</span>`);

        let priceHtml = `<span class="amount">${money(product.price)}</span>`;
        if (product.old_price && product.old_price > product.price) {
          const pct = Math.round(((product.old_price - product.price) / product.old_price) * 100);
          priceHtml = `<del>${money(product.old_price)}</del><span class="amount">${money(product.price)}</span><span class="discount-percentage">${pct}% Off</span>`;
        }
        $('.shop-single-price').html(priceHtml);
        $('.shop-single-info > p').text(product.description);
        $('#tab1 .shop-single-desc p').first().text(product.description);

        const stockLabel = product.stock > 0 ? `Available (${product.stock} in stock)` : 'Out Of Stock';
        const tagsHtml = (product.tags || ['Gifts']).map(t => `<a href="shop-grid.html?search=${encodeURIComponent(t)}">${esc(t)}</a>`).join(', ');
        $('.shop-single-sortinfo ul').html(`
          <li>Stock: <span>${esc(stockLabel)}</span></li>
          <li>SKU: <span>${esc(product.sku)}</span></li>
          <li>Category: <span>${esc(product.category)}</span></li>
          <li>Brand: <a href="shop-grid.html?brand=${encodeURIComponent(product.brand)}">${esc(product.brand)}</a></li>
          <li>Tags: ${tagsHtml}</li>
        `);

        // Single-select color checkboxes in shop-single
        $('.shop-single-color input[type="checkbox"]').off('change').on('change', function () {
          if (this.checked) $('.shop-single-color input[type="checkbox"]').not(this).prop('checked', false);
        });

        $('.shop-single-btn a.theme-btn:first').off('click').on('click', function (e) {
          e.preventDefault();
          const qty = Number($('.shop-single-size .quantity').val()) || 1;
          const sizeVal = $('.shop-single-size select option:selected').text();
          const size = sizeVal && sizeVal !== 'Choose Size' ? sizeVal : 'Standard';
          const checkedColor = $('.shop-single-color input[type="checkbox"]:checked').next('label').find('span').css('background-color') || 'Default';
          addToCart(product.id, qty, { size, color: checkedColor });
        });

        $('.shop-single-btn a[title="Add To Wishlist"]').off('click').on('click', function (e) {
          e.preventDefault();
          toggleWishlist(product.id);
        });

        $('.js-single-gift-friend').off('click').on('click', function (e) {
          e.preventDefault();
          openGiftFriendModal(product);
        });

        renderReviews(reviews || [], product.review_count);

        $('#tab3 .blog-comments-form form').off('submit').on('submit', async function (e) {
          e.preventDefault();
          const $f = $(this);
          const payload = {
            name: $f.find('input[type="text"]').eq(0).val().trim(),
            email: $f.find('input[type="email"]').val().trim(),
            subject: $f.find('input[type="text"]').eq(1).val().trim(),
            rating: Number($f.find('select').val()) || 5,
            comment: $f.find('textarea').val().trim()
          };
          try {
            const res = await apiFetch(`/api/products/${product.id}/reviews`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });
            $f[0].reset();
            renderReviews(res.reviews, res.review_count);
            $('.shop-single-rating').html(`${renderStars(res.rating)} <span class="rating-count">(${res.review_count} Customer Reviews)</span>`);
            showToast('Review submitted!');
          } catch (err) {
            showToast(err.message, true);
          }
        });

        const $relRow = $('.related-item .row.g-4');
        if ($relRow.length && related && related.length) {
          $relRow.html(related.map(r => buildGridCard(r, 'col-md-6 col-lg-3')).join(''));
          refreshTooltips($relRow[0]);
        }
      } catch (err) {
        console.error('Failed loading single product:', err);
      }
    };

    reloadSingleFn();
  }

  // =========================================================================
  // Shop Cart Page (shop-cart.html)
  // =========================================================================
  function renderShopCartTable() {
    const $cartWrap = $('.shop-cart-wrap');
    if (!$cartWrap.length) return;
    const items = currentCart.items || [];
    const $tbody = $('.cart-table tbody');

    if (!items.length) {
      $tbody.html(`
        <tr>
          <td colspan="6" class="text-center py-5">
            <i class="far fa-shopping-bag fa-3x mb-3" style="color:var(--theme-color)"></i>
            <h5>Your shopping cart is empty</h5>
            <a href="shop-grid.html" class="theme-btn mt-3">Continue Shopping <i class="fas fa-arrow-right"></i></a>
          </td>
        </tr>
      `);
    } else {
      $tbody.html(items.map(item => `
        <tr>
          <td>
            <div class="shop-cart-img">
              <a href="shop-single.html?id=${item.id}"><img src="${esc(resolveImg(item.image_url))}" alt="${esc(item.title)}"></a>
            </div>
          </td>
          <td>
            <div class="shop-cart-content">
              <h5 class="shop-cart-name"><a href="shop-single.html?id=${item.id}">${esc(item.title)}</a></h5>
              <div class="shop-cart-info">
                <p><span>Category:</span>${esc(item.category || 'Gifts Box')}</p>
                <p><span>Size:</span>${esc(item.size || 'Standard')}</p>
              </div>
            </div>
          </td>
          <td><div class="shop-cart-price"><span>${money(item.price)}</span></div></td>
          <td>
            <div class="shop-cart-qty">
              <button type="button" class="minus-btn js-cart-dec" data-item-id="${item.item_id}" data-qty="${item.quantity}"><i class="fal fa-minus"></i></button>
              <input class="quantity" type="text" value="${item.quantity}" disabled>
              <button type="button" class="plus-btn js-cart-inc" data-item-id="${item.item_id}" data-qty="${item.quantity}"><i class="fal fa-plus"></i></button>
            </div>
          </td>
          <td><div class="shop-cart-subtotal"><span>${money(item.line_total)}</span></div></td>
          <td><a href="#" class="shop-cart-remove js-cart-del" data-item-id="${item.item_id}"><i class="far fa-times"></i></a></td>
        </tr>
      `).join(''));
    }

    $('.shop-cart-summary ul').html(`
      <li><strong>Sub Total:</strong> <span>${money(currentCart.subtotal)}</span></li>
      <li><strong>Discount${currentCart.coupon ? ` (${esc(currentCart.coupon)})` : ''}:</strong> <span>${money(currentCart.discount)}</span></li>
      <li><strong>Shipping:</strong> <span>Free</span></li>
      <li><strong>Taxes (5%):</strong> <span>${money(currentCart.tax)}</span></li>
      <li class="shop-cart-total"><strong>Total:</strong> <span>${money(currentCart.total)}</span></li>
    `);
  }

  function initShopCartPage() {
    if (!$('.shop-cart-wrap').length) return;

    $(document).on('click', '.js-cart-inc, .js-cart-dec', async function () {
      const itemId = $(this).attr('data-item-id');
      const curQty = Number($(this).attr('data-qty')) || 1;
      const nextQty = $(this).hasClass('js-cart-inc') ? curQty + 1 : Math.max(1, curQty - 1);
      if (nextQty === curQty) return;
      try {
        currentCart = await apiFetch(`/api/cart/${itemId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantity: nextQty })
        });
        renderHeaderCart();
        renderShopCartTable();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    $(document).on('click', '.js-cart-del', async function (e) {
      e.preventDefault();
      const itemId = $(this).attr('data-item-id');
      try {
        currentCart = await apiFetch(`/api/cart/${itemId}`, { method: 'DELETE' });
        renderHeaderCart();
        renderShopCartTable();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    $('.shop-cart-coupon button').off('click').on('click', async function (e) {
      e.preventDefault();
      const code = $('.shop-cart-coupon input').val().trim().toUpperCase();
      try {
        currentCart = await apiFetch('/api/cart/coupon', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code })
        });
        renderShopCartTable();
        showToast(code ? `Coupon ${code} applied!` : 'Coupon cleared.');
      } catch (err) {
        showToast(err.message, true);
      }
    });
  }

  // =========================================================================
  // Wishlist Page (wishlist.html)
  // =========================================================================
  function renderWishlistGrid() {
    const $card = $('.user-card');
    if (!$card.length || !window.location.pathname.includes('wishlist')) return;
    const $row = $card.find('.row.g-4').first();
    const list = currentWishlist.items || [];

    if (!list.length) {
      $row.html(`
        <div class="col-12 text-center py-5">
          <i class="far fa-heart fa-3x mb-3" style="color:var(--theme-color)"></i>
          <h5>Your wishlist is empty</h5>
          <a href="shop-grid.html" class="theme-btn mt-3">Explore Gifts <i class="fas fa-arrow-right"></i></a>
        </div>
      `);
      return;
    }

    $row.html(list.map(p => {
      productCache.set(Number(p.id), p);
      return `
        <div class="col-md-6 col-lg-4">
          <div class="product-item">
            <div class="product-img">
              ${buildBadgeHtml(p)}
              <a href="shop-single.html?id=${p.id}"><img src="${esc(resolveImg(p.image_url))}" alt="${esc(p.title)}" loading="lazy" decoding="async"></a>
              <div class="product-action-wrap">
                <div class="product-action">
                  <a href="#" class="js-quickview" data-id="${p.id}" data-bs-toggle="modal" data-bs-target="#quickview" title="Quick View"><i class="far fa-eye"></i></a>
                  <a href="#" class="js-remove-wishlist" data-id="${p.id}" title="Remove From Wishlist"><i class="far fa-xmark"></i></a>
                </div>
              </div>
            </div>
            <div class="product-content">
              <div class="product-info">
                <h3 class="product-title"><a href="shop-single.html?id=${p.id}">${esc(p.title)}</a></h3>
                <div class="product-rate">${renderStars(p.rating)}</div>
                <div class="product-price"><span>${money(p.price)}</span></div>
              </div>
              <button type="button" class="product-cart-btn js-add-cart" data-id="${p.id}" title="Add To Cart"><i class="far fa-shopping-bag"></i></button>
            </div>
          </div>
        </div>
      `;
    }).join(''));
  }

  function initWishlistPage() {
    if (!window.location.pathname.includes('wishlist')) return;
    $(document).on('click', '.js-remove-wishlist', async function (e) {
      e.preventDefault();
      const id = Number($(this).attr('data-id'));
      try {
        currentWishlist = await apiFetch(`/api/wishlist/${id}`, { method: 'DELETE' });
        renderHeaderWishlist();
        renderWishlistGrid();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  }

  // =========================================================================
  // Checkout & Order Complete (shop-checkout.html & shop-checkout-complete.html)
  // =========================================================================
  function renderCheckoutSummary() {
    const $checkout = $('.shop-checkout');
    if (!$checkout.length) return;
    $('.shop-cart-summary ul').html(`
      <li><strong>Items (${currentCart.count || 0}):</strong> <span>${money(currentCart.subtotal)}</span></li>
      <li><strong>Discount:</strong> <span>${money(currentCart.discount)}</span></li>
      <li><strong>Shipping:</strong> <span>Free</span></li>
      <li><strong>Taxes (5%):</strong> <span>${money(currentCart.tax)}</span></li>
      <li class="shop-cart-total"><strong>Total:</strong> <span>${money(currentCart.total)}</span></li>
    `);
  }

  async function launchPaystackFlow({ payload, callbackUrl, onVerified, onError }) {
    const initRes = await apiFetch('/api/payments/paystack/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, ...(callbackUrl ? { callbackUrl } : {}) })
    });

    if (window.PaystackPop && typeof window.PaystackPop.setup === 'function') {
      const handler = window.PaystackPop.setup({
        key: String(initRes.publicKey || ''),
        email: String(initRes.email || ''),
        amount: Math.round(Number(initRes.amountMinor || 0)),
        currency: String(initRes.currency || 'KES'),
        ref: String(initRes.reference || ''),
        channels: ['card', 'mobile_money'],
        // Paystack v1 inline.js rejects AsyncFunction ([object AsyncFunction]); keep callback synchronous.
        callback: function (response) {
          const paidRef = (response && response.reference) || initRes.reference;
          apiFetch(`/api/payments/paystack/verify?reference=${encodeURIComponent(paidRef)}`)
            .then(function (verified) {
              if (onVerified) return onVerified(verified);
            })
            .catch(function (err) {
              if (onError) onError(err);
              else showToast(err.message, true);
            });
        },
        onClose: function () {
          showToast('Paystack checkout closed before completion.', true);
        }
      });
      handler.openIframe();
      return initRes;
    }

    if (initRes.authorizationUrl) {
      window.location.href = initRes.authorizationUrl;
      return initRes;
    }
    throw new Error('Unable to launch Paystack checkout window.');
  }

  function initCheckoutPages() {
    const $checkout = $('.shop-checkout');
    if ($checkout.length) {
      // Pre-fill customer billing fields when signed in
      const tok = getUserToken();
      if (tok) {
        apiFetch('/api/auth/me', { headers: { Authorization: `Bearer ${tok}` } }).then(({ user }) => {
          if (!user) return;
          const b = $('#checkoutStep1 input');
          const parts = String(user.name || '').trim().split(/\s+/);
          if (!b.eq(0).val()) b.eq(0).val(parts[0] || '');
          if (!b.eq(1).val()) b.eq(1).val(parts.slice(1).join(' '));
          if (!b.eq(2).val()) b.eq(2).val(user.email || '');
          if (!b.eq(3).val()) b.eq(3).val(user.phone || '');
          if (user.address && !b.eq(4).val()) b.eq(4).val(user.address);
          if (user.city && !b.eq(6).val()) b.eq(6).val(user.city);
        }).catch(() => {});
      }

      function openCheckoutStep(stepId) {
        const el = document.getElementById(stepId);
        if (!el) return;
        const stepOrder = ['checkoutStep1', 'checkoutStep2', 'checkoutStep3'];
        const activeIdx = stepOrder.indexOf(stepId);
        $('.checkout-step-panel').addClass('d-none');
        $(el).removeClass('d-none');
        $('.js-checkout-step-pill').each(function () {
          const pillStep = $(this).attr('data-step');
          const idx = stepOrder.indexOf(pillStep);
          $(this)
            .toggleClass('active', pillStep === stepId)
            .toggleClass('done', idx >= 0 && idx < activeIdx);
        });
        document.querySelector('.shop-checkout-step')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      $(document).off('click', '.js-checkout-step-pill').on('click', '.js-checkout-step-pill', function () {
        openCheckoutStep($(this).attr('data-step'));
      });

      // Step 1 -> Back to Cart & Next Step
      $('.js-step1-prev, #checkoutStep1 button.theme-btn2').off('click').on('click', () => { window.location.href = 'shop-cart.html'; });
      $('.js-step1-next').off('click').on('click', () => openCheckoutStep('checkoutStep2'));
      $('#checkoutStep1 form').off('submit').on('submit', (e) => {
        e.preventDefault();
        openCheckoutStep('checkoutStep2');
      });

      // Copy billing -> shipping checkbox
      $('#flexCheckDefault').off('change').on('change', function () {
        if (!this.checked) return;
        const b = $('#checkoutStep1 input');
        const s = $('#checkoutStep2 input[type!="checkbox"]');
        for (let i = 0; i < Math.min(b.length, s.length); i++) s.eq(i).val(b.eq(i).val());
      });

      // Step 2 -> Previous / Next Step
      $('.js-step2-prev, #checkoutStep2 button.theme-btn2').off('click').on('click', () => openCheckoutStep('checkoutStep1'));
      $('.js-step2-next').off('click').on('click', () => openCheckoutStep('checkoutStep3'));
      $('#checkoutStep2 form').off('submit').on('submit', (e) => {
        e.preventDefault();
        openCheckoutStep('checkoutStep3');
      });

      // Step 3 -> Previous
      $('.js-step3-prev, #checkoutStep3 button.theme-btn2').off('click').on('click', () => openCheckoutStep('checkoutStep2'));

      async function refreshPaystackBadge() {
        const $badge = $('#paystack-config-badge');
        if (!$badge.length) return;
        try {
          const cfg = await apiFetch('/api/payments/config');
          if (cfg.configured) {
            $badge.removeClass('bg-secondary-subtle bg-warning-subtle text-dark').addClass('bg-success-subtle text-success').text(`Live Ready (${cfg.currency})`);
          } else {
            $badge.removeClass('bg-secondary-subtle bg-success-subtle').addClass('bg-warning-subtle text-dark').text('Awaiting Live Keys (server/.env)');
          }
        } catch {
          $badge.text('Gateway unavailable');
        }
      }
      refreshPaystackBadge();

      async function submitOrder(e) {
        e.preventDefault();
        if (!currentCart.items || !currentCart.items.length) {
          showToast('Your cart is empty. Add gifts before checking out.', true);
          return;
        }
        const bInputs = $('#checkoutStep1 input');
        const sInputs = $('#checkoutStep2 input[type!="checkbox"]');
        const firstName = bInputs.eq(0).val().trim();
        const lastName = bInputs.eq(1).val().trim();
        const email = bInputs.eq(2).val().trim();
        const phone = bInputs.eq(3).val().trim();
        const address = (sInputs.eq(4).val() || bInputs.eq(4).val() || '').trim();
        const city = (sInputs.eq(6).val() || bInputs.eq(6).val() || '').trim();

        if (!firstName || !email) {
          openCheckoutStep('checkoutStep1');
          showToast('Please enter your First Name and Email in Billing Info.', true);
          return;
        }
        const $activeNav = $('.shop-checkout-payment .nav-link.active');
        const activePay = $activeNav.attr('data-pay-method') || $activeNav.find('span').text().trim() || 'Paystack';
        const giftMode = $('#checkout-gift-mode').val() || 'standard';
        const recipientName = ($('#checkout-recipient-name').val() || '').trim();
        const giftNote = ($('#checkout-gift-note').val() || '').trim();
        const orderPayload = {
          customer: { name: `${firstName} ${lastName}`.trim(), email, phone },
          shipping: { address, city },
          paymentMethod: activePay,
          couponCode: currentCart.coupon,
          giftMode,
          recipient: (recipientName || giftNote) ? { name: recipientName, note: giftNote } : null
        };

        try {
          if (activePay.toLowerCase().includes('cash')) {
            const data = await apiFetch('/api/orders', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(orderPayload)
            });
            window.location.href = `shop-checkout-complete.html?order=${encodeURIComponent(data.order.order_number)}`;
            return;
          }

          await launchPaystackFlow({
            payload: { type: 'order', ...orderPayload },
            callbackUrl: `${window.location.origin}/shop-checkout-complete.html`,
            onVerified: (verified) => {
              const ordNo = verified.order?.order_number || '';
              window.location.href = `shop-checkout-complete.html?order=${encodeURIComponent(ordNo)}&reference=${encodeURIComponent(verified.reference)}`;
            },
            onError: (err) => showToast(err.message, true)
          });
        } catch (err) {
          showToast(err.message, true);
        }
      }

      $('.shop-cart-summary a.theme-btn').off('click').on('click', submitOrder);
      $('.shop-checkout-payment button[type="submit"], .paystack-checkout-trigger, .cod-checkout-trigger').off('click').on('click', submitOrder);
    }

    const $complete = $('.checkout-complete-content');
    if ($complete.length) {
      reloadOrderCompleteFn = async function () {
        const params = new URLSearchParams(window.location.search);
        let orderNo = params.get('order');
        const ref = params.get('reference') || params.get('trxref');
        $complete.find('a.theme-btn').attr('href', 'shop-grid.html');

        let verifiedData = null;
        if (ref) {
          try {
            verifiedData = await apiFetch(`/api/payments/paystack/verify?reference=${encodeURIComponent(ref)}`);
            if (!orderNo && verifiedData.order?.order_number) {
              orderNo = verifiedData.order.order_number;
            }
          } catch (err) {
            $('#checkout-payment-status').html(`<div class="alert alert-warning py-2 px-3 small d-inline-block mb-0">${esc(err.message)}</div>`);
          }
        }
        if (!orderNo) return;
        $complete.find('b').text(orderNo);
        try {
          const order = verifiedData?.order || (await apiFetch(`/api/orders/${encodeURIComponent(orderNo)}`)).order;
          $complete.find('h3').text(`Thank you for your order, ${order.customer_name}!`);
          const isPaid = order.payment_status === 'paid';
          const payBadge = isPaid
            ? `<span class="badge bg-success-subtle text-success border border-success-subtle px-3 py-2">Payment Verified (${esc(order.payment_method)})${order.payment_reference ? ` · Ref: ${esc(order.payment_reference)}` : ''}</span>`
            : `<span class="badge bg-warning-subtle text-dark border px-3 py-2">${esc(order.payment_method)} (${esc(order.payment_status || 'unpaid')})</span>`;
          $('#checkout-payment-status').html(payBadge);

          let $receipt = $('#live-order-receipt');
          if (!$receipt.length) {
            $receipt = $('<div id="live-order-receipt" class="mt-4 mb-4 p-3 rounded-3 border text-start bg-light"></div>');
            $('#checkout-payment-status').before($receipt);
          }
          $receipt.html(`
            <div class="d-flex justify-content-between align-items-center mb-2">
              <strong>Order #${esc(order.order_number)}</strong>
              <span class="badge" style="background:var(--theme-color)">${esc(order.status)}</span>
            </div>
            <ul class="list-unstyled mb-2 small">
              ${(order.items || []).map(i => `<li class="d-flex justify-content-between"><span>${i.quantity}x ${esc(i.title)}</span><span>${money(i.price * i.quantity)}</span></li>`).join('')}
            </ul>
            <div class="border-top pt-2 d-flex justify-content-between fw-bold">
              <span>${isPaid ? 'Total Paid' : 'Order Total'} (${esc(order.payment_method)})</span>
              <span>${money(order.total)}</span>
            </div>
          `);
          await loadCart();
        } catch {}
      };
      reloadOrderCompleteFn();
    }
  }

  // =========================================================================
  // Contact Form (contact.html)
  // =========================================================================
  function initContactForm() {
    const $form = $('#contact-form');
    if (!$form.length) return;
    $form.off('submit').on('submit', async function (e) {
      e.preventDefault();
      const payload = {
        name: $form.find('[name="name"]').val().trim(),
        email: $form.find('[name="email"]').val().trim(),
        subject: $form.find('[name="subject"]').val().trim(),
        message: $form.find('[name="message"]').val().trim()
      };
      try {
        await apiFetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        $form[0].reset();
        $form.find('.form-messege').html('<span class="text-success fw-semibold">Thank you! Your message has been received.</span>');
        showToast('Message sent successfully!');
      } catch (err) {
        $form.find('.form-messege').html(`<span class="text-danger">${esc(err.message)}</span>`);
        showToast(err.message, true);
      }
    });
  }

  // =========================================================================
  // Real-Time Server-Sent Events Subscription
  // =========================================================================
  function connectRealtime() {
    if (!window.EventSource) return;
    const es = new EventSource(`${API_BASE}/api/events`);
    es.addEventListener('products:changed', () => {
      if (reloadHomeFn) reloadHomeFn();
      if (reloadCatalogFn) reloadCatalogFn();
      if (reloadSingleFn) reloadSingleFn();
      if (reloadCategoryFn) reloadCategoryFn();
      if (reloadVirtualPageFn) reloadVirtualPageFn();
      if (reloadCorporatePageFn) reloadCorporatePageFn();
      if (reloadGiftFriendPageFn) reloadGiftFriendPageFn();
    });
    es.addEventListener('vendors:changed', () => {
      if (reloadVirtualPageFn) reloadVirtualPageFn();
      if (reloadGiftFriendPageFn) reloadGiftFriendPageFn();
    });
    es.addEventListener('reviews:changed', () => {
      if (reloadSingleFn) reloadSingleFn();
    });
    es.addEventListener('cart:changed', () => {
      syncCartFromBackend();
      if (reloadUserDashboardFn) reloadUserDashboardFn();
    });
    es.addEventListener('wishlist:changed', () => {
      syncWishlistFromBackend();
      if (reloadUserDashboardFn) reloadUserDashboardFn();
    });
    es.addEventListener('orders:changed', () => {
      if (reloadOrderCompleteFn) reloadOrderCompleteFn();
      if (reloadUserDashboardFn) reloadUserDashboardFn();
    });
    es.addEventListener('vouchers:changed', () => {
      if (reloadUserDashboardFn) reloadUserDashboardFn();
    });
  }

  // =========================================================================
  // Delegated Product Actions
  // =========================================================================
  $(document).on('click', '.js-add-cart', function (e) {
    e.preventDefault();
    addToCart(Number($(this).attr('data-id')), 1);
  });

  $(document).on('click', '.js-add-wishlist', function (e) {
    e.preventDefault();
    toggleWishlist(Number($(this).attr('data-id')));
  });

  $(document).on('click', '.js-quickview', async function (e) {
    e.preventDefault();
    const id = Number($(this).attr('data-id'));
    let prod = productCache.get(id);
    if (!prod) {
      try { prod = (await apiFetch(`/api/products/${id}`)).product; } catch {}
    }
    openQuickView(prod);
  });

  $(document).on('click', '.js-header-cart-remove', async function (e) {
    e.preventDefault();
    const itemId = $(this).attr('data-item-id');
    try {
      currentCart = await apiFetch(`/api/cart/${itemId}`, { method: 'DELETE' });
      renderHeaderCart();
      renderShopCartTable();
      renderCheckoutSummary();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  function populatePartnerStoreSelects(vendors) {
    const partnerOpts = (vendors || [])
      .filter(v => v.store_type === 'virtual_partner' || v.store_type === 'both')
      .map(v => `<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.location)})</option>`)
      .join('');
    $('.js-partner-store-select').each(function () {
      const allowAny = $(this).closest('#virtual-gift-send-form, #vg-page-send-form').length > 0;
      $(this).html((allowAny ? '<option value="Any Listed Partner Store">Any Listed Partner Store</option>' : '') + partnerOpts);
    });
  }

  async function initPlatformModals() {
    if (!$('#virtualGiftModal').length && !$('#corporateGiftModal').length) return;
    try {
      const { vendors } = await apiFetch('/api/vendors');
      populatePartnerStoreSelects(vendors);
    } catch {}

    $('#virtual-gift-send-form').off('submit').on('submit', async function (e) {
      e.preventDefault();
      const $resBox = $('#vg-send-result').addClass('d-none');
      const payload = Object.fromEntries(new FormData(this).entries());
      try {
        const { voucher } = await apiFetch('/api/vouchers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        this.reset();
        $resBox.removeClass('d-none alert-danger').addClass('alert-success')
          .html(`Virtual Gift Created! Code: <strong>${esc(voucher.code)}</strong> (${money(voucher.amount)}) for ${esc(voucher.recipient_name)}.`);
        showToast(`Virtual voucher ${voucher.code} created!`);
      } catch (err) {
        $resBox.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
      }
    });

    $('#virtual-gift-redeem-form').off('submit').on('submit', async function (e) {
      e.preventDefault();
      const $resBox = $('#vg-redeem-result').addClass('d-none');
      const payload = Object.fromEntries(new FormData(this).entries());
      try {
        const { voucher } = await apiFetch('/api/vouchers/redeem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        this.reset();
        $resBox.removeClass('d-none alert-danger').addClass('alert-success')
          .html(`Redeemed <strong>${esc(voucher.code)}</strong> (${money(voucher.amount)}) at <strong>${esc(voucher.redeemed_store)}</strong>!`);
        showToast(`Voucher ${voucher.code} redeemed!`);
      } catch (err) {
        $resBox.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
      }
    });

    $('#corporate-gift-form').off('submit').on('submit', async function (e) {
      e.preventDefault();
      const $resBox = $('#corp-result').addClass('d-none');
      const payload = Object.fromEntries(new FormData(this).entries());
      try {
        await apiFetch('/api/corporate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        this.reset();
        $resBox.removeClass('d-none alert-danger').addClass('alert-success')
          .text('Thank you! Our corporate gifting team in Nairobi will send your tailored proposal shortly.');
        showToast('Corporate gifting request submitted!');
      } catch (err) {
        $resBox.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
      }
    });
  }

  // =========================================================================
  // Customer Authentication, User Dashboard & Order Tracking
  // =========================================================================
  const USER_TOKEN_KEY = 'fungift_user_jwt';
  function getUserToken() { return localStorage.getItem(USER_TOKEN_KEY) || ''; }
  function setUserToken(t) {
    if (t) localStorage.setItem(USER_TOKEN_KEY, t);
    else localStorage.removeItem(USER_TOKEN_KEY);
  }

  async function syncCustomerHeader() {
    const tok = getUserToken();
    if (!tok) return;
    try {
      const { user } = await apiFetch('/api/auth/me', { headers: { Authorization: `Bearer ${tok}` } });
      $('.header-top-right a[href="login.html"]').attr('href', 'user-dashboard.html').html(`<i class="far fa-user-circle"></i> ${esc(user.name)}`);
      $('.js-nav-account').attr('href', 'user-dashboard.html').attr('title', `Account (${user.name})`);
      $('#ud-user-name').text(user.name);
      $('#ud-user-email').text(user.email);
      $('.js-gf-sender-name').each(function () { if (!$(this).val()) $(this).val(user.name); });
      $('.js-gf-sender-email').each(function () { if (!$(this).val()) $(this).val(user.email); });
    } catch {
      setUserToken('');
    }
  }

  function initAuthPages() {
    if (!$('#auth-login-form').length && !$('#auth-register-form').length) return;

    $(document).on('click', '.js-switch-auth', function (e) {
      e.preventDefault();
      const targetId = $(this).attr('data-target');
      const btn = document.getElementById(targetId);
      if (btn && window.bootstrap?.Tab) bootstrap.Tab.getOrCreateInstance(btn).show();
    });

    $('#auth-login-form').off('submit').on('submit', async function (e) {
      e.preventDefault();
      const $alert = $('#auth-alert').addClass('d-none');
      const payload = Object.fromEntries(new FormData(this).entries());
      try {
        const res = await apiFetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.role === 'admin') {
          localStorage.setItem('gifoy_admin_jwt', res.token);
          showToast('Welcome back, FurahaBox Admin!');
          window.location.href = 'admin.html';
          return;
        }
        setUserToken(res.token);
        showToast(`Welcome back, ${res.user.name}!`);
        window.location.href = 'user-dashboard.html';
      } catch (err) {
        $alert.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
      }
    });

    $('#auth-register-form').off('submit').on('submit', async function (e) {
      e.preventDefault();
      const $alert = $('#auth-alert').addClass('d-none');
      const payload = Object.fromEntries(new FormData(this).entries());
      try {
        const { token, user } = await apiFetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        setUserToken(token);
        showToast(`Welcome to FurahaBox, ${user.name}!`);
        window.location.href = 'user-dashboard.html';
      } catch (err) {
        $alert.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
      }
    });
  }

  function initUserDashboardPage() {
    $(document).on('click', '.js-customer-logout', async function (e) {
      e.preventDefault();
      await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      setUserToken('');
      window.location.href = 'login.html';
    });

    if (!$('#ud-orders-tbody').length) return;

    let dashOrders = [];

    function badgeClassForStatus(status) {
      if (status === 'Delivered') return 'badge-success';
      if (status === 'Cancelled') return 'badge-danger';
      if (status === 'Sorting' || status === 'Processing' || status === 'Out for Delivery' || status === 'Shipped') return 'badge-primary';
      return 'badge-info';
    }

    function formatDate(dt) {
      if (!dt) return '-';
      const d = new Date(dt);
      return Number.isNaN(d.getTime()) ? esc(dt) : d.toLocaleDateString('en-KE', { year: 'numeric', month: 'short', day: 'numeric' });
    }

    function initialsFor(name) {
      const parts = String(name || 'FG').trim().split(/\s+/).filter(Boolean);
      return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase() || 'FG';
    }

    function switchDashTab(tabId) {
      if (!document.getElementById(tabId)) return;
      $('#ud-sidebar-tabs .js-ud-tab').removeClass('active');
      $(`#ud-sidebar-tabs .js-ud-tab[data-tab="${tabId}"]`).addClass('active');
      $('.ud-tab-pane').addClass('d-none');
      $(`#${tabId}`).removeClass('d-none');
    }

    $(document).off('click', '#ud-sidebar-tabs .js-ud-tab').on('click', '#ud-sidebar-tabs .js-ud-tab', function (e) {
      e.preventDefault();
      switchDashTab($(this).attr('data-tab'));
    });

    function renderFilteredOrders() {
      const q = ($('#ud-order-search').val() || '').trim().toLowerCase();
      const statusFilter = $('#ud-order-filter').val() || '';
      const list = dashOrders.filter(o => {
        if (statusFilter && o.status !== statusFilter) return false;
        if (q && !String(o.order_number || '').toLowerCase().includes(q)) return false;
        return true;
      });
      $('#ud-orders-tbody').html(list.length
        ? list.map(o => `
            <tr>
              <td><span class="table-list-code">#${esc(o.order_number)}</span></td>
              <td>${formatDate(o.created_at)}</td>
              <td><span class="badge bg-light text-dark border text-capitalize">${esc(o.gift_mode || 'standard')}</span> <span class="badge ${o.payment_status === 'paid' ? 'bg-success-subtle text-success' : 'bg-warning-subtle text-dark'} text-capitalize">${esc(o.payment_status || 'unpaid')}</span></td>
              <td class="fw-semibold">${money(o.total)}</td>
              <td><span class="badge ${badgeClassForStatus(o.status)}">${esc(o.status)}</span></td>
              <td class="text-nowrap">
                <button type="button" class="btn btn-outline-secondary btn-sm rounded-2 js-ud-view-order" data-order="${esc(o.order_number)}" title="Order Details"><i class="far fa-eye"></i></button>
                <a href="track-order.html?order=${encodeURIComponent(o.order_number)}" class="btn btn-outline-primary btn-sm rounded-2 ms-1" title="Track"><i class="far fa-map-location-dot"></i></a>
              </td>
            </tr>
          `).join('')
        : '<tr><td colspan="6" class="text-center py-4 text-muted">No matching orders found. <a href="shop-grid.html" class="fw-semibold" style="color:var(--theme-color)">Browse gifts</a></td></tr>'
      );
    }

    function renderDashboardVouchers(vouchers) {
      $('#ud-vouchers-tbody').html(vouchers.length
        ? vouchers.map(v => `
            <tr>
              <td><code class="fw-bold">${esc(v.code)}</code></td>
              <td>${esc(v.title)}</td>
              <td>${esc(v.sender_name)}</td>
              <td><small>${esc(v.redeemed_store || v.partner_store)}</small></td>
              <td class="fw-semibold">${money(v.amount)}</td>
              <td><span class="badge ${v.status === 'active' ? 'bg-success' : 'bg-secondary'} text-capitalize">${esc(v.status)}</span></td>
              <td>
                ${v.status === 'active'
                  ? `<button type="button" class="btn btn-sm btn-outline-primary js-ud-redeem-voucher" data-code="${esc(v.code)}">Redeem</button>`
                  : '<small class="text-muted">Redeemed</small>'}
              </td>
            </tr>
          `).join('')
        : '<tr><td colspan="7" class="text-center py-4 text-muted">No virtual vouchers linked to your account yet.</td></tr>'
      );
    }

    function renderDashboardWishlist(items) {
      $('#ud-wishlist-body').html(items.length
        ? items.map(p => `
            <div class="col-md-6">
              <div class="border rounded-3 p-3 d-flex align-items-center gap-3 h-100">
                <img src="${esc(resolveImg(p.image_url))}" alt="${esc(p.title)}" style="width:68px;height:68px;object-fit:contain;border-radius:10px;background:var(--theme-color-light);padding:4px;">
                <div class="flex-grow-1 min-w-0">
                  <a href="shop-single.html?id=${p.id}" class="fw-semibold text-dark text-truncate d-block">${esc(p.title)}</a>
                  <small class="text-muted d-block">${esc(p.category)}</small>
                  <span class="fw-bold" style="color:var(--theme-color)">${money(p.price)}</span>
                </div>
                <div class="d-flex flex-column gap-1">
                  <button type="button" class="btn btn-sm btn-outline-dark js-ud-wish-cart" data-id="${p.id}" title="Add to Cart"><i class="far fa-shopping-bag"></i></button>
                  <button type="button" class="btn btn-sm btn-outline-danger js-ud-wish-del" data-id="${p.id}" title="Remove"><i class="far fa-trash-can"></i></button>
                </div>
              </div>
            </div>
          `).join('')
        : '<div class="col-12 text-center py-4 text-muted">Your wishlist is empty. <a href="shop-grid.html" class="fw-semibold" style="color:var(--theme-color)">Explore gifts</a></div>'
      );
    }

    async function loadUserDashboard() {
      const tok = getUserToken();
      if (!tok) {
        $('#ud-guest-notice').removeClass('d-none');
        $('#ud-orders-tbody').html('<tr><td colspan="6" class="text-center py-4">Please <a href="login.html" class="fw-bold" style="color:var(--theme-color)">sign in</a> to view your FurahaBox orders.</td></tr>');
        $('#ud-vouchers-tbody').html('<tr><td colspan="7" class="text-center py-4 text-muted">Sign in to view your virtual gift vouchers.</td></tr>');
        $('#ud-wishlist-body').html('<div class="col-12 text-center py-4 text-muted">Sign in to sync your saved wishlist.</div>');
        return;
      }
      $('#ud-guest-notice').addClass('d-none');
      try {
        const data = await apiFetch('/api/auth/dashboard', { headers: { Authorization: `Bearer ${tok}` } });
        const { user, summary, orders, wishlist, vouchers } = data;

        $('#ud-avatar-initials').text(initialsFor(user.name));
        $('#ud-user-name').text(user.name);
        $('#ud-user-email').text(user.email);
        $('#ud-member-since').text(user.city ? `${user.city}, Kenya` : 'FurahaBox Member');

        $('#ud-prof-name').val(user.name || '');
        $('#ud-prof-email').val(user.email || '');
        $('#ud-prof-phone').val(user.phone || '');
        $('#ud-prof-city').val(user.city || 'Nairobi');
        $('#ud-prof-address').val(user.address || '');

        $('#ud-pending-count').text(summary.pendingOrders);
        $('#ud-completed-count').text(summary.completedOrders);
        $('#ud-voucher-count').text(summary.activeVouchersCount);
        $('#ud-total-spent').text(money(summary.totalSpent));
        $('#ud-voucher-badge').text(summary.activeVouchersCount);
        $('#ud-wish-badge').text(summary.wishlistCount);
        $('#ud-cart-badge').text(summary.cartCount);

        dashOrders = orders || [];
        renderFilteredOrders();
        renderDashboardVouchers(vouchers || []);
        renderDashboardWishlist(wishlist || []);
      } catch (err) {
        setUserToken('');
        $('#ud-guest-notice').removeClass('d-none');
        $('#ud-orders-tbody').html('<tr><td colspan="6" class="text-center py-4">Session expired. <a href="login.html" class="fw-bold" style="color:var(--theme-color)">Sign in again</a>.</td></tr>');
      }
    }

    reloadUserDashboardFn = loadUserDashboard;

    $('#ud-order-search').off('input').on('input', renderFilteredOrders);
    $('#ud-order-filter').off('change').on('change', renderFilteredOrders);
    $('#ud-refresh-btn').off('click').on('click', loadUserDashboard);

    $(document).off('click', '.js-ud-view-order').on('click', '.js-ud-view-order', async function () {
      const orderNo = $(this).attr('data-order');
      const tok = getUserToken();
      $('#udm-order-no').text(`#${orderNo}`);
      $('#udm-track-link').attr('href', `track-order.html?order=${encodeURIComponent(orderNo)}`);
      $('#udm-order-body').html('<div class="text-center py-4 text-muted">Loading order details...</div>');
      bootstrap.Modal.getOrCreateInstance(document.getElementById('udOrderModal')).show();
      try {
        const { order } = await apiFetch(`/api/auth/orders/${encodeURIComponent(orderNo)}`, {
          headers: { Authorization: `Bearer ${tok}` }
        });
        $('#udm-order-date').text(`Placed ${formatDate(order.created_at)} · Payment: ${order.payment_method || 'Paystack'} (${order.payment_status || 'unpaid'})${order.payment_reference ? ` · Ref: ${order.payment_reference}` : ''}`);
        const addr = [order.shipping?.address, order.shipping?.city].filter(Boolean).join(', ') || 'Nairobi Delivery';
        const recHtml = order.recipient?.name
          ? `<div class="alert alert-light border py-2 px-3 small mb-3"><strong>Recipient:</strong> ${esc(order.recipient.name)}${order.recipient.note ? ` — "${esc(order.recipient.note)}"` : ''}</div>`
          : '';
        $('#udm-order-body').html(`
          <div class="d-flex justify-content-between align-items-center mb-3">
            <div><span class="badge ${badgeClassForStatus(order.status)}">${esc(order.status)}</span> <span class="badge bg-light text-dark border text-capitalize ms-1">${esc(order.gift_mode || 'standard')}</span></div>
            <small class="text-muted"><i class="far fa-location-dot me-1"></i> ${esc(addr)}</small>
          </div>
          ${recHtml}
          <div class="table-responsive">
            <table class="table table-sm align-middle mb-0">
              <thead><tr><th>Gift Item</th><th>Qty</th><th class="text-end">Subtotal</th></tr></thead>
              <tbody>
                ${(order.items || []).map(it => `
                  <tr>
                    <td>
                      <div class="d-flex align-items-center gap-2">
                        <img src="${esc(resolveImg(it.image_url))}" alt="" style="width:42px;height:42px;object-fit:contain;border-radius:8px;background:var(--theme-color-light);padding:2px;">
                        <span>${esc(it.title)}</span>
                      </div>
                    </td>
                    <td>${Number(it.quantity || 1)}</td>
                    <td class="text-end fw-semibold">${money(Number(it.price || 0) * Number(it.quantity || 1))}</td>
                  </tr>
                `).join('')}
              </tbody>
              <tfoot>
                <tr><td colspan="2" class="text-muted text-end">Subtotal</td><td class="text-end">${money(order.subtotal)}</td></tr>
                ${Number(order.discount) > 0 ? `<tr><td colspan="2" class="text-success text-end">Discount</td><td class="text-end text-success">-${money(order.discount)}</td></tr>` : ''}
                <tr><td colspan="2" class="text-muted text-end">Tax</td><td class="text-end">${money(order.tax)}</td></tr>
                <tr><th colspan="2" class="text-end">Total</th><th class="text-end" style="color:var(--theme-color)">${money(order.total)}</th></tr>
              </tfoot>
            </table>
          </div>
        `);
      } catch (err) {
        $('#udm-order-body').html(`<div class="alert alert-danger mb-0">${esc(err.message)}</div>`);
      }
    });

    $(document).off('click', '.js-ud-redeem-voucher').on('click', '.js-ud-redeem-voucher', async function () {
      const code = $(this).attr('data-code');
      const store = prompt('Enter partner store name where you want to redeem this voucher:', 'Carrefour Kenya');
      if (!store) return;
      const $alert = $('#ud-voucher-alert').addClass('d-none');
      try {
        await apiFetch('/api/vouchers/redeem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, store })
        });
        $alert.removeClass('d-none alert-danger').addClass('alert-success').text(`Voucher ${code} redeemed at ${store}!`);
        await loadUserDashboard();
      } catch (err) {
        $alert.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
      }
    });

    $(document).off('click', '.js-ud-wish-cart').on('click', '.js-ud-wish-cart', async function () {
      await addToCart(Number($(this).attr('data-id')), 1);
      await loadUserDashboard();
    });

    $(document).off('click', '.js-ud-wish-del').on('click', '.js-ud-wish-del', async function () {
      await apiFetch(`/api/wishlist/${Number($(this).attr('data-id'))}`, { method: 'DELETE' });
      await syncWishlistFromBackend();
      await loadUserDashboard();
    });

    $('#ud-profile-form').off('submit').on('submit', async function (e) {
      e.preventDefault();
      const $alert = $('#ud-profile-alert').addClass('d-none');
      const tok = getUserToken();
      if (!tok) return;
      const payload = Object.fromEntries(new FormData(this).entries());
      try {
        const { user, token } = await apiFetch('/api/auth/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify(payload)
        });
        setUserToken(token);
        await syncCustomerHeader();
        $alert.removeClass('d-none alert-danger').addClass('alert-success').text('Profile and delivery address updated.');
        $('#ud-user-name').text(user.name);
        $('#ud-avatar-initials').text(initialsFor(user.name));
        $('#ud-member-since').text(user.city ? `${user.city}, Kenya` : 'FurahaBox Member');
      } catch (err) {
        $alert.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
      }
    });

    $('#ud-password-form').off('submit').on('submit', async function (e) {
      e.preventDefault();
      const $alert = $('#ud-password-alert').addClass('d-none');
      const tok = getUserToken();
      if (!tok) return;
      const payload = Object.fromEntries(new FormData(this).entries());
      if (payload.newPassword !== payload.confirmPassword) {
        $alert.removeClass('d-none alert-success').addClass('alert-danger').text('New passwords do not match.');
        return;
      }
      try {
        await apiFetch('/api/auth/password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({ currentPassword: payload.currentPassword, newPassword: payload.newPassword })
        });
        this.reset();
        $alert.removeClass('d-none alert-danger').addClass('alert-success').text('Password updated successfully.');
      } catch (err) {
        $alert.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
      }
    });

    loadUserDashboard();
  }

  function initTrackOrderPage() {
    if (!$('#track-order-form').length) return;
    const stepRank = { Pending: 1, Sorting: 2, Processing: 2, 'Out for Delivery': 4, Shipped: 4, Delivered: 5 };

    async function loadOrderTrack(orderNo) {
      const $alert = $('#track-order-alert').addClass('d-none');
      if (!orderNo) return;
      try {
        const { order } = await apiFetch(`/api/orders/${encodeURIComponent(orderNo)}`);
        $('#track-order-no').text(`#${order.order_number}`);
        $('#track-order-status').text(order.status);
        $('#track-order-total').text(money(order.total));
        const rank = stepRank[order.status] || 1;
        $('#track-order-steps .step-item').each(function () {
          const s = Number($(this).attr('data-step'));
          $(this).toggleClass('completed', s <= rank);
        });
      } catch (err) {
        $alert.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
      }
    }

    const initialOrder = new URLSearchParams(window.location.search).get('order');
    if (initialOrder) {
      $('#track-order-input').val(initialOrder);
      loadOrderTrack(initialOrder);
    }

    $('#track-order-form').off('submit').on('submit', function (e) {
      e.preventDefault();
      const code = $('#track-order-input').val().trim();
      loadOrderTrack(code);
    });
  }

  // =========================================================================
  // Virtual Gifts / E-Gifts Page (virtual-gifts.html)
  // =========================================================================
  function initVirtualGiftsPage() {
    if (!$('#vg-products-grid').length) return;

    const vcatMap = {
      'Dining & Treats': 'Occasion Gifts',
      'Retail & Lifestyle': 'Gifts Box',
      'Wellness & Care': 'Garment Care'
    };
    const rawVcat = new URLSearchParams(window.location.search).get('vcat') || '';
    let selectedCat = vcatMap[rawVcat] || rawVcat;
    let cachedVirtualProducts = [];

    function renderVirtualCatalog() {
      const filtered = selectedCat
        ? cachedVirtualProducts.filter(p => p.category === selectedCat)
        : cachedVirtualProducts;
      $('#vg-products-grid').html(filtered.length
        ? filtered.map(p => buildGridCard(p, 'col-md-6 col-lg-4')).join('')
        : '<div class="col-12 text-center py-4 text-muted">No virtual gifts in this category yet. Try <strong>All E-Gifts</strong> or issue a custom e-voucher below!</div>'
      );
      if (filtered.length) refreshTooltips($('#vg-products-grid')[0]);

      $('#vg-cat-pills .js-vg-cat').each(function () {
        const active = $(this).attr('data-vcat') === selectedCat;
        $(this).toggleClass('active', active);
        if (active) $(this).css({ background: 'var(--theme-color)', color: '#fff', borderColor: 'var(--theme-color)' });
        else $(this).css({ background: '', color: '', borderColor: '' });
      });
    }

    async function loadVirtualPageData() {
      try {
        const [prodRes, vendRes] = await Promise.all([
          apiFetch('/api/products?giftType=virtual&limit=50'),
          apiFetch('/api/vendors')
        ]);
        cachedVirtualProducts = prodRes.products || [];
        renderVirtualCatalog();

        const allVendors = vendRes.vendors || [];
        const partnerStores = allVendors.filter(v => v.store_type === 'virtual_partner' || v.store_type === 'both');
        populatePartnerStoreSelects(allVendors);
        $('#vg-partner-count').text(`${partnerStores.length} Approved Stores`);

        $('#vg-partners-grid').html(partnerStores.length
          ? partnerStores.map(v => `
              <div class="col-md-6 col-lg-3">
                <div class="user-card h-100 d-flex flex-column justify-content-between">
                  <div>
                    <div class="d-flex justify-content-between align-items-start mb-2">
                      <span class="badge rounded-pill px-2 py-1" style="background:var(--theme-color-light);color:var(--theme-color);">${esc(v.category)}</span>
                      <i class="far fa-store" style="color:var(--theme-color);"></i>
                    </div>
                    <h5 class="fw-bold mb-1">${esc(v.name)}</h5>
                    <p class="text-muted small mb-2"><i class="far fa-location-dot me-1"></i> ${esc(v.location || 'Nairobi, Kenya')}</p>
                    <p class="small text-muted mb-3">${esc(v.description || 'Redeem FurahaBox virtual gift vouchers seamlessly in-store or online.')}</p>
                  </div>
                  <button type="button" class="btn btn-sm btn-outline-success rounded-pill js-vg-pick-store" data-store="${esc(v.name)}">
                    <i class="far fa-ticket me-1"></i> Send Voucher Here
                  </button>
                </div>
              </div>
            `).join('')
          : '<div class="col-12 text-center py-4 text-muted">No partner stores found.</div>'
        );
      } catch (err) {
        console.error('Failed loading virtual gifts page:', err);
      }
    }

    reloadVirtualPageFn = loadVirtualPageData;

    $(document).off('click', '.js-vg-cat').on('click', '.js-vg-cat', function () {
      selectedCat = $(this).attr('data-vcat') || '';
      renderVirtualCatalog();
    });

    $(document).off('click', '.js-vg-preset').on('click', '.js-vg-preset', function () {
      $('#vg-amount-input').val($(this).attr('data-amount'));
    });

    $(document).off('click', '.js-vg-pick-store').on('click', '.js-vg-pick-store', function () {
      const store = $(this).attr('data-store');
      $('#vg-send-store').val(store);
      document.getElementById('vg-send-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('#vg-page-send-form').off('submit').on('submit', async function (e) {
      e.preventDefault();
      const formEl = this;
      const $resBox = $('#vg-page-send-result').addClass('d-none');
      const payload = Object.fromEntries(new FormData(formEl).entries());
      try {
        await launchPaystackFlow({
          payload: { type: 'voucher', voucher: payload },
          onVerified: async (verified) => {
            const voucher = verified.voucher;
            formEl.reset();
            $('#vg-amount-input').val(2500);
            $('#vg-lookup-code').val(voucher.code);
            $('#vg-redeem-code-input').val(voucher.code);
            $resBox.removeClass('d-none alert-danger').addClass('alert-success')
              .html(`Payment Verified &amp; E-Voucher Active! Code: <strong>${esc(voucher.code)}</strong> (${money(voucher.amount)}) for ${esc(voucher.recipient_name)} — Ref: <code>${esc(verified.reference)}</code>.`);
            showToast(`Virtual voucher ${voucher.code} paid & activated!`);
          },
          onError: (err) => {
            $resBox.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
          }
        });
      } catch (err) {
        $resBox.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
      }
    });

    async function lookupVoucher(code) {
      const clean = String(code || '').trim().toUpperCase();
      const $card = $('#vg-lookup-card');
      if (!clean) {
        $card.addClass('d-none');
        return;
      }
      try {
        const { voucher } = await apiFetch(`/api/vouchers/${encodeURIComponent(clean)}`);
        $card.removeClass('d-none').html(`
          <div class="d-flex justify-content-between align-items-center mb-2">
            <strong class="fs-6"><code>${esc(voucher.code)}</code> · ${esc(voucher.title)}</strong>
            <span class="badge ${voucher.status === 'active' ? 'bg-success' : 'bg-secondary'} text-capitalize">${esc(voucher.status)}</span>
          </div>
          <div class="small text-muted">
            Value: <strong class="text-dark">${money(voucher.amount)}</strong> · For: <strong class="text-dark">${esc(voucher.recipient_name)}</strong><br>
            Store: <strong class="text-dark">${esc(voucher.redeemed_store || voucher.partner_store)}</strong> · From: ${esc(voucher.sender_name)}
          </div>
        `);
        if (voucher.status === 'active') $('#vg-redeem-code-input').val(voucher.code);
      } catch (err) {
        $card.removeClass('d-none').html(`<span class="text-danger small fw-semibold">${esc(err.message)}</span>`);
      }
    }

    $('#vg-page-lookup-form').off('submit').on('submit', function (e) {
      e.preventDefault();
      lookupVoucher($('#vg-lookup-code').val());
    });

    $('#vg-page-redeem-form').off('submit').on('submit', async function (e) {
      e.preventDefault();
      const $resBox = $('#vg-page-redeem-result').addClass('d-none');
      const payload = Object.fromEntries(new FormData(this).entries());
      try {
        const { voucher } = await apiFetch('/api/vouchers/redeem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        $resBox.removeClass('d-none alert-danger').addClass('alert-success')
          .html(`Redeemed <strong>${esc(voucher.code)}</strong> (${money(voucher.amount)}) at <strong>${esc(voucher.redeemed_store)}</strong>!`);
        showToast(`Voucher ${voucher.code} redeemed!`);
        lookupVoucher(voucher.code);
      } catch (err) {
        $resBox.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
      }
    });

    loadVirtualPageData();
  }

  // =========================================================================
  // Corporate Gifting Page (corporate-gifts.html)
  // =========================================================================
  function initCorporateGiftsPage() {
    if (!$('#corp-products-grid').length) return;

    let selectedSide = '';
    let allCorpProducts = [];

    function updateEstimator() {
      const cnt = Math.max(1, Number($('#corp-est-count').val()) || 1);
      const budget = Math.max(0, Number($('#corp-est-budget').val()) || 0);
      $('#corp-est-total').text(money(cnt * budget));
    }

    function renderCorpCatalog() {
      const labelMap = { '': 'Both Sides', physical: 'Physical Gifts', virtual: 'Virtual Vouchers' };
      $('#corp-pkg-label').text(labelMap[selectedSide] || 'Both Sides');
      const filtered = selectedSide
        ? allCorpProducts.filter(p => p.gift_type === selectedSide)
        : allCorpProducts;
      $('#corp-products-grid').html(filtered.length
        ? filtered.slice(0, 12).map(p => buildGridCard(p, 'col-md-6 col-lg-3')).join('')
        : '<div class="col-12 text-center py-4 text-muted">No corporate gift items matched this filter.</div>'
      );
      if (filtered.length) refreshTooltips($('#corp-products-grid')[0]);

      $('.js-corp-side-filter').each(function () {
        if (!$(this).closest('#corp-packages-section').length) return;
        const active = $(this).attr('data-side') === selectedSide;
        $(this).toggleClass('active', active);
        if (active) $(this).css({ background: 'var(--theme-color)', color: '#fff', borderColor: 'var(--theme-color)' });
        else $(this).css({ background: '', color: '', borderColor: '' });
      });
    }

    async function loadCorporateCatalog() {
      updateEstimator();
      try {
        const res = await apiFetch('/api/products?limit=48');
        allCorpProducts = res.products || [];
        renderCorpCatalog();
      } catch (err) {
        console.error('Failed loading corporate packages:', err);
      }
    }

    reloadCorporatePageFn = loadCorporateCatalog;

    $('#corp-est-count, #corp-est-budget').off('input').on('input', updateEstimator);
    $('#corp-use-estimate-btn').off('click').on('click', function () {
      const cnt = Math.max(1, Number($('#corp-est-count').val()) || 50);
      const perPerson = Math.max(100, Number($('#corp-est-budget').val()) || 5000);
      $('#corp-form-count').val(cnt);
      $('#corp-form-budget').val(cnt * perPerson);
      document.getElementById('corp-quote-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $(document).off('click', '.js-corp-side-filter').on('click', '.js-corp-side-filter', function () {
      selectedSide = $(this).attr('data-side') || '';
      renderCorpCatalog();
      if (selectedSide) $('#corp-form-side').val(selectedSide);
      else $('#corp-form-side').val('both');
    });

    $(document).off('click', '.js-corp-cat-card').on('click', '.js-corp-cat-card', function () {
      $('.js-corp-cat-card').css('borderColor', '');
      $(this).css('borderColor', 'var(--theme-color)');
      selectedSide = $(this).attr('data-filter-type') || '';
      const note = $(this).attr('data-note') || '';
      if (note && !$('#corp-form-notes').val().includes(note)) {
        $('#corp-form-notes').val(`Interested in: ${note}`);
      }
      renderCorpCatalog();
    });

    $('#corp-page-quote-form').off('submit').on('submit', async function (e) {
      e.preventDefault();
      const $resBox = $('#corp-page-result').addClass('d-none');
      const payload = Object.fromEntries(new FormData(this).entries());
      try {
        await apiFetch('/api/corporate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        this.reset();
        $('#corp-form-count').val(50);
        $('#corp-form-budget').val(250000);
        $resBox.removeClass('d-none alert-danger').addClass('alert-success')
          .text('Thank you! Your corporate gifting request is saved and our Nairobi B2B team will contact you shortly.');
        showToast('Corporate gifting request submitted!');
      } catch (err) {
        $resBox.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
      }
    });

    loadCorporateCatalog();
  }

  // =========================================================================
  // Gift a Friend Feature (#gift-friend-section + global #giftFriendModal)
  // =========================================================================
  let cachedFriendPhysicalProducts = [];

  function ensureGiftFriendModal() {
    if (document.getElementById('giftFriendModal')) return;
    $('body').append(`
      <div class="modal fade" id="giftFriendModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered">
          <div class="modal-content rounded-4 border-0 shadow-lg">
            <div class="modal-header border-bottom">
              <div>
                <h5 class="modal-title mb-0"><i class="far fa-gift me-2" style="color:var(--theme-color)"></i>Gift a Friend</h5>
                <small class="text-muted">Send this gift directly to a friend or buy them a store voucher</small>
              </div>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
              <div id="gfm-item-banner" class="d-none align-items-center gap-3 p-3 rounded-3 bg-light border mb-3">
                <img id="gfm-item-img" src="" alt="" style="width:56px;height:56px;object-fit:contain;border-radius:10px;background:#fff;padding:4px;">
                <div class="flex-grow-1">
                  <strong id="gfm-item-title" class="d-block"></strong>
                  <span id="gfm-item-price" class="small fw-semibold" style="color:var(--theme-color)"></span>
                </div>
              </div>
              <ul class="nav nav-pills nav-fill mb-3 bg-light p-1 rounded-3" role="tablist">
                <li class="nav-item"><button class="nav-link active" id="gfm-tab-gift" data-bs-toggle="pill" data-bs-target="#gfm-pane-gift" type="button">Send Selected Gift</button></li>
                <li class="nav-item"><button class="nav-link" id="gfm-tab-voucher" data-bs-toggle="pill" data-bs-target="#gfm-pane-voucher" type="button">Buy Voucher for Friend</button></li>
              </ul>
              <div class="tab-content">
                <div class="tab-pane fade show active" id="gfm-pane-gift">
                  <form id="gfm-direct-form">
                    <input type="hidden" name="productId" id="gfm-prod-id">
                    <div class="row g-3">
                      <div class="col-md-6">
                        <label class="form-label small fw-semibold">Friend's Name</label>
                        <input type="text" name="recipient_name" class="form-control" placeholder="Who is receiving this?" required>
                      </div>
                      <div class="col-md-6">
                        <label class="form-label small fw-semibold">Friend's Phone (Kenya)</label>
                        <input type="text" name="recipient_phone" class="form-control" placeholder="+254 7..." required>
                      </div>
                      <div class="col-md-4">
                        <label class="form-label small fw-semibold">City</label>
                        <input type="text" name="city" class="form-control" value="Nairobi" required>
                      </div>
                      <div class="col-md-8">
                        <label class="form-label small fw-semibold">Friend's Delivery Address</label>
                        <input type="text" name="address" class="form-control" placeholder="Estate, Road & House/Office" required>
                      </div>
                      <div class="col-md-6">
                        <label class="form-label small fw-semibold">Your Name</label>
                        <input type="text" name="sender_name" class="form-control js-gf-sender-name" required>
                      </div>
                      <div class="col-md-6">
                        <label class="form-label small fw-semibold">Your Email (Order Updates)</label>
                        <input type="email" name="sender_email" class="form-control js-gf-sender-email" required>
                      </div>
                      <div class="col-md-4">
                        <label class="form-label small fw-semibold">Qty</label>
                        <input type="number" name="quantity" class="form-control" value="1" min="1" required>
                      </div>
                      <div class="col-md-8">
                        <label class="form-label small fw-semibold">Gift Card Note</label>
                        <input type="text" name="note" class="form-control" placeholder="Happy Birthday! Hope you love this!">
                      </div>
                      <div class="col-12">
                        <button type="submit" class="theme-btn w-100 justify-content-center"><i class="far fa-paper-plane me-2"></i> Send Gift To Friend</button>
                      </div>
                    </div>
                  </form>
                  <div id="gfm-direct-result" class="alert d-none mt-3 mb-0"></div>
                </div>
                <div class="tab-pane fade" id="gfm-pane-voucher">
                  <form id="gfm-voucher-form">
                    <div class="row g-3">
                      <div class="col-md-4">
                        <label class="form-label small fw-semibold">Voucher Amount (KSh)</label>
                        <input type="number" name="amount" class="form-control" value="2500" min="100" required>
                      </div>
                      <div class="col-md-4">
                        <label class="form-label small fw-semibold">Partner Store</label>
                        <select name="partner_store" class="form-select js-partner-store-select"></select>
                      </div>
                      <div class="col-md-4">
                        <label class="form-label small fw-semibold">Occasion</label>
                        <select name="occasion" class="form-select">
                          <option value="Birthday">Birthday</option>
                          <option value="Thank You">Thank You</option>
                          <option value="Anniversary">Anniversary</option>
                          <option value="Just Because">Just Because</option>
                        </select>
                      </div>
                      <div class="col-md-6">
                        <label class="form-label small fw-semibold">Friend's Name</label>
                        <input type="text" name="recipient_name" class="form-control" required>
                      </div>
                      <div class="col-md-6">
                        <label class="form-label small fw-semibold">Friend's Email</label>
                        <input type="email" name="recipient_email" class="form-control" required>
                      </div>
                      <div class="col-md-6">
                        <label class="form-label small fw-semibold">Friend's Phone</label>
                        <input type="text" name="recipient_phone" class="form-control" placeholder="+254 7...">
                      </div>
                      <div class="col-md-6">
                        <label class="form-label small fw-semibold">Your Name</label>
                        <input type="text" name="sender_name" class="form-control js-gf-sender-name" required>
                      </div>
                      <div class="col-12">
                        <input type="hidden" name="title" value="Friend Gift Voucher">
                        <textarea name="message" class="form-control" rows="2" placeholder="Personal message for your friend..."></textarea>
                      </div>
                      <div class="col-12">
                        <button type="submit" class="theme-btn w-100 justify-content-center"><i class="far fa-ticket me-2"></i> Issue Voucher For Friend</button>
                      </div>
                    </div>
                  </form>
                  <div id="gfm-voucher-result" class="alert d-none mt-3 mb-0"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `);
  }

  async function openGiftFriendModal(prod) {
    ensureGiftFriendModal();
    try {
      const { vendors } = await apiFetch('/api/vendors');
      const partnerOpts = (vendors || [])
        .filter(v => v.store_type === 'virtual_partner' || v.store_type === 'both')
        .map(v => `<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.location)})</option>`)
        .join('');
      $('#gfm-voucher-form select[name="partner_store"]').html('<option value="Any Listed Partner Store">Any Listed Partner Store</option>' + partnerOpts);
    } catch {}

    $('#gfm-direct-result, #gfm-voucher-result').addClass('d-none');
    if (prod) {
      productCache.set(Number(prod.id), prod);
      $('#gfm-prod-id').val(prod.id);
      $('#gfm-item-img').attr('src', resolveImg(prod.image_url));
      $('#gfm-item-title').text(prod.title);
      $('#gfm-item-price').text(money(prod.price));
      $('#gfm-item-banner').removeClass('d-none').addClass('d-flex');
      const tabBtn = document.getElementById(prod.gift_type === 'virtual' ? 'gfm-tab-voucher' : 'gfm-tab-gift');
      if (tabBtn && window.bootstrap?.Tab) bootstrap.Tab.getOrCreateInstance(tabBtn).show();
    }
    syncCustomerHeader();
    bootstrap.Modal.getOrCreateInstance(document.getElementById('giftFriendModal')).show();
  }

  async function submitFriendPhysicalOrder(formEl, $resBox) {
    $resBox.addClass('d-none');
    const fd = Object.fromEntries(new FormData(formEl).entries());
    const prodId = Number(fd.productId);
    let prod = productCache.get(prodId) || cachedFriendPhysicalProducts.find(p => Number(p.id) === prodId);
    if (!prod && prodId) {
      try { prod = (await apiFetch(`/api/products/${prodId}`)).product; } catch {}
    }
    if (!prod) {
      $resBox.removeClass('d-none alert-success').addClass('alert-danger').text('Please select a gift item.');
      return;
    }
    const qty = Math.max(1, Number(fd.quantity) || 1);
    const payMethod = fd.paymentMethod || 'Paystack';
    const orderPayload = {
      directGift: true,
      giftMode: fd.giftMode || 'gift_friend',
      customer: { name: fd.sender_name, email: fd.sender_email, phone: fd.recipient_phone || '' },
      shipping: { address: fd.address, city: fd.city || 'Nairobi' },
      paymentMethod: payMethod,
      recipient: { name: fd.recipient_name, phone: fd.recipient_phone || '', note: fd.note || '' },
      items: [{ id: prod.id, title: prod.title, price: prod.price, quantity: qty, image_url: prod.image_url }]
    };

    try {
      if (payMethod.toLowerCase().includes('cash')) {
        const { order } = await apiFetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(orderPayload)
        });
        formEl.reset();
        $resBox.removeClass('d-none alert-danger').addClass('alert-success')
          .html(`Gift sent! Order <strong>#${esc(order.order_number)}</strong> (${money(order.total)}) for <strong>${esc(fd.recipient_name)}</strong>. <a href="track-order.html?order=${encodeURIComponent(order.order_number)}" class="alert-link ms-1">Track Delivery</a>`);
        showToast(`Friend gift #${order.order_number} placed!`);
        return;
      }

      await launchPaystackFlow({
        payload: { type: 'order', ...orderPayload },
        callbackUrl: `${window.location.origin}/shop-checkout-complete.html`,
        onVerified: async (verified) => {
          const order = verified.order;
          formEl.reset();
          $resBox.removeClass('d-none alert-danger').addClass('alert-success')
            .html(`Payment Verified &amp; Gift Sent! Order <strong>#${esc(order.order_number)}</strong> (${money(order.total)}) for <strong>${esc(fd.recipient_name)}</strong> — Ref: <code>${esc(verified.reference)}</code>. <a href="track-order.html?order=${encodeURIComponent(order.order_number)}" class="alert-link ms-1">Track Delivery</a>`);
          showToast(`Friend gift #${order.order_number} paid!`);
        },
        onError: (err) => {
          $resBox.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
        }
      });
    } catch (err) {
      $resBox.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
    }
  }

  async function submitFriendVoucher(formEl, $resBox) {
    $resBox.addClass('d-none');
    const payload = Object.fromEntries(new FormData(formEl).entries());
    try {
      await launchPaystackFlow({
        payload: { type: 'voucher', voucher: payload },
        onVerified: async (verified) => {
          const voucher = verified.voucher;
          formEl.reset();
          $resBox.removeClass('d-none alert-danger').addClass('alert-success')
            .html(`Payment Verified &amp; Friend Voucher Active! Code: <strong>${esc(voucher.code)}</strong> (${money(voucher.amount)}) for <strong>${esc(voucher.recipient_name)}</strong> — Ref: <code>${esc(verified.reference)}</code>.`);
          showToast(`Voucher ${voucher.code} paid for ${voucher.recipient_name}!`);
        },
        onError: (err) => {
          $resBox.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
        }
      });
    } catch (err) {
      $resBox.removeClass('d-none alert-success').addClass('alert-danger').text(err.message);
    }
  }

  function initGiftFriendFeature() {
    $(document).off('click', '.js-gift-friend').on('click', '.js-gift-friend', async function (e) {
      e.preventDefault();
      const id = Number($(this).attr('data-id'));
      let prod = productCache.get(id);
      if (!prod) {
        try { prod = (await apiFetch(`/api/products/${id}`)).product; } catch {}
      }
      openGiftFriendModal(prod);
    });

    $(document).off('submit', '#gfm-direct-form').on('submit', '#gfm-direct-form', function (e) {
      e.preventDefault();
      submitFriendPhysicalOrder(this, $('#gfm-direct-result'));
    });

    $(document).off('submit', '#gfm-voucher-form').on('submit', '#gfm-voucher-form', function (e) {
      e.preventDefault();
      submitFriendVoucher(this, $('#gfm-voucher-result'));
    });

    if (!$('#gift-friend-section').length) return;

    $(document).off('click', '.js-gf-preset').on('click', '.js-gf-preset', function () {
      $('#gf-voucher-amount').val($(this).attr('data-amount'));
    });

    $('#gf-voucher-form').off('submit').on('submit', function (e) {
      e.preventDefault();
      submitFriendVoucher(this, $('#gf-voucher-result'));
    });

    $('#gf-physical-form').off('submit').on('submit', function (e) {
      e.preventDefault();
      submitFriendPhysicalOrder(this, $('#gf-physical-result'));
    });

    (async () => {
      try {
        const prodPromise = $('.product-slider').length || $('#item-tabContent').length
          ? fetchInitialProducts()
          : apiFetch('/api/products?giftType=physical&limit=40');
        const [prodRes, vendRes] = await Promise.all([
          prodPromise,
          apiFetch('/api/vendors')
        ]);
        cachedFriendPhysicalProducts = (prodRes.products || []).filter(p => (p.gift_type || 'physical') === 'physical');
        cachedFriendPhysicalProducts.forEach(p => productCache.set(Number(p.id), p));
        $('#gf-physical-product').html(
          cachedFriendPhysicalProducts.map(p => `<option value="${p.id}">${esc(p.title)} (${money(p.price)})</option>`).join('')
        );
        const partnerOpts = (vendRes.vendors || [])
          .filter(v => v.store_type === 'virtual_partner' || v.store_type === 'both')
          .map(v => `<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.location)})</option>`)
          .join('');
        $('#gf-voucher-store').html('<option value="Any Listed Partner Store">Any Listed Partner Store</option>' + partnerOpts);
      } catch {}
    })();
  }

  function initGiftFriendPage() {
    if (!$('#gfp-workbench').length) return;

    let allGfpProducts = [];

    function getFilteredProducts() {
      const side = $('#gfp-side-select').val() || 'all';
      const cat = $('#gfp-category-select').val() || '';
      const q = ($('#gfp-search-input').val() || '').trim().toLowerCase();
      return allGfpProducts.filter(p => {
        if (side === 'physical' && p.gift_type !== 'physical') return false;
        if (side === 'virtual' && p.gift_type !== 'virtual') return false;
        if (cat && p.category !== cat) return false;
        if (q && !(p.title.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q) || (p.brand || '').toLowerCase().includes(q))) {
          return false;
        }
        return true;
      });
    }

    function applySelectedItem() {
      const side = $('#gfp-side-select').val() || 'all';
      const val = $('#gfp-item-select').val();
      $('#gfp-physical-result, #gfp-voucher-result').addClass('d-none');

      if (val === '__custom_voucher__') {
        $('#gfp-physical-form').addClass('d-none');
        $('#gfp-voucher-form').removeClass('d-none');
        $('#gfp-voucher-title').val('FurahaBox Friend E-Voucher');
        $('#gfp-prev-badge').text('E-Gift Voucher');
        $('#gfp-prev-cat').text('Redeem Anywhere');
        $('#gfp-prev-img').attr('src', 'assets/img/virtual/virtual-montys.jpg');
        $('#gfp-prev-title').text('Custom Store E-Voucher');
        $('#gfp-prev-price').text(money(Number($('#gfp-voucher-amount').val()) || 2500));
        $('#gfp-prev-desc').text('Issue an instant digital voucher redeemable at Carrefour, Montys, Goodlife, Beauty Click, Artcaffe & listed stores.');
        return;
      }

      const prod = allGfpProducts.find(p => String(p.id) === String(val));
      if (!prod) return;
      productCache.set(Number(prod.id), prod);

      const isVirt = prod.gift_type === 'virtual';
      const sideLabel = side === 'corporate' ? 'Corporate Gift' : (isVirt ? 'E-Gift Voucher' : 'Physical Gift');
      $('#gfp-prev-badge').text(sideLabel);
      $('#gfp-prev-cat').text(prod.category);
      $('#gfp-prev-img').attr('src', resolveImg(prod.image_url));
      $('#gfp-prev-title').text(prod.title);
      $('#gfp-prev-price').text(money(prod.price));
      $('#gfp-prev-desc').text(prod.description || '');

      if (isVirt) {
        $('#gfp-physical-form').addClass('d-none');
        $('#gfp-voucher-form').removeClass('d-none');
        $('#gfp-voucher-amount').val(Math.round(Number(prod.price) || 1000));
        $('#gfp-voucher-title').val(prod.title);
      } else {
        $('#gfp-voucher-form').addClass('d-none');
        $('#gfp-physical-form').removeClass('d-none');
        $('#gfp-hidden-prod-id').val(prod.id);
        $('#gfp-hidden-gift-mode').val(side === 'corporate' ? 'corporate_gift' : 'gift_friend');
      }
    }

    function renderSelectorsAndGrid() {
      const side = $('#gfp-side-select').val() || 'all';
      const filtered = getFilteredProducts();
      const prevVal = $('#gfp-item-select').val();

      const opts = [];
      if (side === 'all' || side === 'virtual') {
        opts.push('<option value="__custom_voucher__">Custom E-Voucher For Friend (Any Listed Store)</option>');
      }
      filtered.forEach(p => {
        const tag = p.gift_type === 'virtual' ? 'E-Gift' : (side === 'corporate' ? 'Corporate' : 'Physical');
        opts.push(`<option value="${p.id}">[${tag}] ${esc(p.title)} — ${money(p.price)}</option>`);
      });
      $('#gfp-item-select').html(opts.length ? opts.join('') : '<option value="__custom_voucher__">Custom E-Voucher For Friend</option>');
      if (prevVal && $(`#gfp-item-select option[value="${prevVal}"]`).length) {
        $('#gfp-item-select').val(prevVal);
      }
      applySelectedItem();

      $('#gfp-grid-count').text(filtered.length);
      $('#gfp-products-grid').html(filtered.length
        ? filtered.map(p => `
            <div class="col-md-6 col-lg-3">
              ${buildGridCard(p, '')}
              <div class="mt-2 d-grid">
                <button type="button" class="btn btn-sm btn-outline-dark rounded-pill js-gfp-pick" data-id="${p.id}">
                  <i class="far fa-gift me-1"></i> Select For Friend
                </button>
              </div>
            </div>
          `).join('')
        : '<div class="col-12 text-center py-4 text-muted">No items matched this filter. Try switching Gifting Side or Category.</div>'
      );
      if (filtered.length) refreshTooltips($('#gfp-products-grid')[0]);
    }

    async function loadGiftFriendPageData() {
      try {
        const [prodRes, vendRes] = await Promise.all([
          apiFetch('/api/products?limit=100'),
          apiFetch('/api/vendors')
        ]);
        allGfpProducts = prodRes.products || [];
        allGfpProducts.forEach(p => productCache.set(Number(p.id), p));

        const partnerOpts = (vendRes.vendors || [])
          .filter(v => v.store_type === 'virtual_partner' || v.store_type === 'both')
          .map(v => `<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.location)})</option>`)
          .join('');
        $('#gfp-voucher-store').html('<option value="Any Listed Partner Store">Any Listed Partner Store</option>' + partnerOpts);

        const params = new URLSearchParams(window.location.search);
        if (params.get('side')) $('#gfp-side-select').val(params.get('side'));
        if (params.get('category')) $('#gfp-category-select').val(params.get('category'));
        renderSelectorsAndGrid();
      } catch (err) {
        console.error('Failed loading Gift a Friend page:', err);
      }
    }

    reloadGiftFriendPageFn = renderSelectorsAndGrid;

    $('#gfp-side-select, #gfp-category-select').off('change').on('change', renderSelectorsAndGrid);
    $('#gfp-search-input').off('input').on('input', renderSelectorsAndGrid);
    $('#gfp-item-select').off('change').on('change', applySelectedItem);
    $('#gfp-voucher-amount').off('input').on('input', function () {
      if ($('#gfp-item-select').val() === '__custom_voucher__') {
        $('#gfp-prev-price').text(money(Number($(this).val()) || 0));
      }
    });

    $(document).off('click', '.js-gfp-side-pill').on('click', '.js-gfp-side-pill', function (e) {
      e.preventDefault();
      $('#gfp-side-select').val($(this).attr('data-side') || 'all');
      renderSelectorsAndGrid();
      if ($(this).attr('data-custom-voucher') === '1') {
        $('#gfp-item-select').val('__custom_voucher__');
        applySelectedItem();
      }
      document.getElementById('gfp-workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $(document).off('click', '.js-gfp-mode-btn').on('click', '.js-gfp-mode-btn', function () {
      if ($('#gfp-side-select').val() === 'physical' || $('#gfp-side-select').val() === 'corporate') {
        $('#gfp-side-select').val('virtual');
        renderSelectorsAndGrid();
      }
      $('#gfp-item-select').val('__custom_voucher__');
      applySelectedItem();
    });

    $(document).off('click', '.js-gfp-preset').on('click', '.js-gfp-preset', function () {
      $('#gfp-voucher-amount').val($(this).attr('data-amount')).trigger('input');
    });

    $(document).off('click', '.js-gfp-pick').on('click', '.js-gfp-pick', function () {
      const id = $(this).attr('data-id');
      if (!$(`#gfp-item-select option[value="${id}"]`).length) {
        $('#gfp-side-select').val('all');
        $('#gfp-category-select').val('');
        renderSelectorsAndGrid();
      }
      $('#gfp-item-select').val(id);
      applySelectedItem();
      document.getElementById('gfp-workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('#gfp-physical-form').off('submit').on('submit', function (e) {
      e.preventDefault();
      submitFriendPhysicalOrder(this, $('#gfp-physical-result'));
    });

    $('#gfp-voucher-form').off('submit').on('submit', function (e) {
      e.preventDefault();
      submitFriendVoucher(this, $('#gfp-voucher-result'));
    });

    loadGiftFriendPageData();
  }

  // Boot
  $(function () {
    enhanceGlobalNav();
    syncCartFromBackend();
    syncWishlistFromBackend();
    initHomePage();
    initCategoryAndBrandPages();
    initShopCatalogPage();
    initShopSinglePage();
    initShopCartPage();
    initWishlistPage();
    initCheckoutPages();
    initContactForm();
    initPlatformModals();
    initVirtualGiftsPage();
    initCorporateGiftsPage();
    initGiftFriendFeature();
    initGiftFriendPage();
    initAuthPages();
    initUserDashboardPage();
    initTrackOrderPage();
    connectRealtime();
  });
})(jQuery);
