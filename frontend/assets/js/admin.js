/* ==========================================================================
 * FurahaBox Sidebar Admin Console Logic
 * Manages Overview KPIs, Physical/Virtual Product Uploads (Curated/Admin/Vendor),
 * Approved Vendors, Virtual Vouchers, Sorting & Delivery Orders, Corporate & Inbox.
 * ========================================================================== */
(function () {
  'use strict';

  const TOKEN_KEY = 'gifoy_admin_jwt';
  const isSeparateDevPort = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && window.location.port && window.location.port !== '3000';
  const API_BASE = (window.location.protocol === 'file:' || isSeparateDevPort) ? 'http://localhost:3000' : '';
  let allProducts = [];

  function getToken() { return localStorage.getItem(TOKEN_KEY) || ''; }
  function setToken(t) {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  }

  function resolveImg(url) {
    if (!url) return `${API_BASE}/uploads/products/01.png`;
    if (url.startsWith('/uploads/')) return `${API_BASE}${url}`;
    return url;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function ksh(n) {
    return 'KSh ' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }

  async function apiFetch(url, opts = {}) {
    const fullUrl = url.startsWith('http') ? url : `${API_BASE}${url}`;
    const headers = Object.assign({}, opts.headers || {});
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(fullUrl, Object.assign({}, opts, { headers }));
    const text = await res.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch {
      throw new Error(`Unexpected response from server (${res.status}). Ensure server is running on port 3000.`);
    }
    if (res.status === 401) {
      setToken('');
      showLogin(true);
      throw new Error(data.error || 'Session expired. Please sign in again.');
    }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function showLogin(redirect = false) {
    document.getElementById('admin-login-section').classList.remove('d-none');
    document.getElementById('admin-dashboard-section').classList.add('d-none');
    if (redirect) {
      window.location.replace('login.html');
    }
  }

  function showDashboard(username) {
    document.getElementById('admin-login-section').classList.add('d-none');
    document.getElementById('admin-dashboard-section').classList.remove('d-none');
    document.getElementById('admin-username-label').textContent = username || 'admin';
    loadAllAdminData();
  }

  function switchTab(tabId) {
    const link = document.querySelector(`#admin-nav-tabs a[data-tab="${tabId}"]`);
    if (!link) return;
    document.querySelectorAll('#admin-nav-tabs a[data-tab]').forEach(a => a.classList.remove('active'));
    link.classList.add('active');
    document.querySelectorAll('.admin-tab-pane').forEach(p => p.classList.add('d-none'));
    document.getElementById(tabId).classList.remove('d-none');
    document.getElementById('admin-page-title').textContent = link.getAttribute('data-title') || link.textContent.trim();
    document.getElementById('admin-sidebar').classList.remove('open');
  }

  async function checkAuth() {
    if (!getToken()) return showLogin(true);
    try {
      const me = await apiFetch('/api/admin/me');
      showDashboard(me.username);
    } catch {
      showLogin(true);
    }
  }

  async function loadAllAdminData() {
    await Promise.all([
      loadStats(),
      loadProducts(),
      loadVendors(),
      loadVouchers(),
      loadOrders(),
      loadCorporate(),
      loadMessages()
    ]);
  }

  async function loadStats() {
    try {
      const { stats } = await apiFetch('/api/admin/dashboard');
      document.getElementById('stat-products').textContent = stats.products;
      document.getElementById('stat-split').textContent = `${stats.physicalGifts} Physical · ${stats.virtualGifts} Virtual`;
      document.getElementById('stat-vendors').textContent = stats.approvedVendors;
      document.getElementById('stat-vendors-pending').textContent = `${stats.pendingVendors} pending approval`;
      document.getElementById('stat-orders').textContent = stats.orders;
      document.getElementById('stat-vouchers').textContent = `${stats.activeVouchers} active vouchers`;
      document.getElementById('stat-revenue').textContent = ksh(stats.revenue);
      document.getElementById('stat-corporate').textContent = `${stats.corporateRequests} corporate leads`;

      document.getElementById('badge-products').textContent = stats.products;
      document.getElementById('badge-vendors').textContent = stats.approvedVendors + stats.pendingVendors;
      document.getElementById('badge-vouchers').textContent = stats.activeVouchers;
      document.getElementById('badge-orders').textContent = stats.orders;
      document.getElementById('badge-corporate').textContent = stats.corporateRequests;
    } catch (err) {
      console.error(err);
    }
  }

  async function loadProducts() {
    try {
      const data = await apiFetch('/api/products?limit=100&includeInactive=1&sort=latest');
      allProducts = data.products || [];
      document.getElementById('src-curated-cnt').textContent = allProducts.filter(p => p.source_type === 'curated').length;
      document.getElementById('src-admin-cnt').textContent = allProducts.filter(p => p.source_type === 'admin').length;
      document.getElementById('src-vendor-cnt').textContent = allProducts.filter(p => p.source_type === 'vendor').length;
      applyProductFilters();
    } catch (err) {
      console.error(err);
    }
  }

  function applyProductFilters() {
    const q = (document.getElementById('admin-product-search')?.value || '').trim().toLowerCase();
    const src = document.getElementById('admin-filter-source')?.value || '';
    const gtype = document.getElementById('admin-filter-type')?.value || '';

    const filtered = allProducts.filter(p => {
      if (src && p.source_type !== src) return false;
      if (gtype && p.gift_type !== gtype) return false;
      if (q && !(p.title.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))) return false;
      return true;
    });
    renderProductsTable(filtered);
  }

  function renderProductsTable(list) {
    const tbody = document.getElementById('admin-products-tbody');
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No products match your filter.</td></tr>';
      return;
    }
    tbody.innerHTML = list.map(p => `
      <tr>
        <td><img src="${esc(resolveImg(p.image_url))}" alt="${esc(p.title)}" class="admin-thumb"></td>
        <td>
          <div class="fw-semibold">${esc(p.title)}</div>
          <small class="text-muted">${esc(p.category)} · SKU: ${esc(p.sku)}${p.vendor_name ? ` · ${esc(p.vendor_name)}` : ''}</small>
        </td>
        <td>
          <span class="badge ${p.gift_type === 'virtual' ? 'bg-info text-dark' : 'bg-dark'} text-capitalize">${esc(p.gift_type)}</span>
          <span class="source-pill ${esc(p.source_type)} ms-1">${esc(p.source_type)}</span>
        </td>
        <td>
          <span class="fw-semibold" style="color:var(--theme-color)">${ksh(p.price)}</span>
          ${p.old_price ? `<br><small class="text-muted text-decoration-line-through">${ksh(p.old_price)}</small>` : ''}
        </td>
        <td><span class="badge ${p.stock > 0 ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger'}">${p.stock}</span></td>
        <td class="text-end text-nowrap">
          <a href="shop-single.html?id=${p.id}" target="_blank" class="btn btn-sm btn-outline-secondary" title="View"><i class="far fa-eye"></i></a>
          <button type="button" class="btn btn-sm btn-outline-primary js-edit-prod" data-id="${p.id}" title="Edit"><i class="far fa-pen-to-square"></i></button>
          <button type="button" class="btn btn-sm btn-outline-danger js-del-prod" data-id="${p.id}" title="Delete"><i class="far fa-trash-can"></i></button>
        </td>
      </tr>
    `).join('');
  }

  async function loadVendors() {
    try {
      const { vendors } = await apiFetch('/api/vendors?all=1');
      const sel = document.getElementById('upload-vendor-select');
      if (sel) {
        sel.innerHTML = '<option value="">FurahaBox Direct</option>' +
          vendors.filter(v => v.status === 'approved').map(v => `<option value="${v.id}">${esc(v.name)}</option>`).join('');
      }
      const tbody = document.getElementById('admin-vendors-tbody');
      tbody.innerHTML = vendors.map(v => `
        <tr>
          <td><strong>${esc(v.name)}</strong><br><small class="text-muted">${esc(v.category)} · ${esc(v.contact_email)}</small></td>
          <td><span class="badge bg-light text-dark border text-capitalize">${esc(v.store_type.replace('_', ' '))}</span></td>
          <td><small>${esc(v.location)}</small></td>
          <td><span class="badge ${v.status === 'approved' ? 'bg-success' : (v.status === 'pending' ? 'bg-warning text-dark' : 'bg-secondary')} text-capitalize">${esc(v.status)}</span></td>
          <td class="text-end text-nowrap">
            ${v.status !== 'approved' ? `<button class="btn btn-sm btn-success js-vendor-status" data-id="${v.id}" data-status="approved">Approve</button>` : ''}
            ${v.status !== 'suspended' ? `<button class="btn btn-sm btn-outline-secondary js-vendor-status" data-id="${v.id}" data-status="suspended">Suspend</button>` : ''}
          </td>
        </tr>
      `).join('');
    } catch (err) {
      console.error(err);
    }
  }

  async function loadVouchers() {
    try {
      const { vouchers } = await apiFetch('/api/vouchers');
      const tbody = document.getElementById('admin-vouchers-tbody');
      if (!vouchers.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No virtual vouchers issued yet.</td></tr>';
        return;
      }
      tbody.innerHTML = vouchers.map(v => `
        <tr>
          <td><code class="fw-bold">${esc(v.code)}</code><br><small class="text-muted">${esc(v.title)}</small></td>
          <td>${esc(v.recipient_name)}<br><small class="text-muted">${esc(v.recipient_email)}</small></td>
          <td class="fw-semibold">${ksh(v.amount)}</td>
          <td><small>${esc(v.redeemed_store || v.partner_store)}</small></td>
          <td><span class="badge ${v.status === 'active' ? 'bg-success' : 'bg-secondary'} text-capitalize">${esc(v.status)}</span></td>
          <td class="text-end">
            ${v.status === 'active' ? `<button class="btn btn-sm btn-outline-primary js-redeem-voucher" data-code="${esc(v.code)}">Redeem</button>` : '<small class="text-muted">Done</small>'}
          </td>
        </tr>
      `).join('');
    } catch (err) {
      console.error(err);
    }
  }

  async function loadOrders() {
    try {
      const { orders } = await apiFetch('/api/admin/orders');
      const ov = document.getElementById('overview-recent-orders');
      if (ov) {
        ov.innerHTML = orders.length
          ? orders.slice(0, 5).map(o => `
              <div class="d-flex justify-content-between align-items-center border-bottom py-2">
                <div><strong>${esc(o.order_number)}</strong> · ${esc(o.customer_name)}<br><small class="text-muted">${esc(o.gift_mode || 'standard')}</small></div>
                <div class="text-end"><span class="fw-semibold">${ksh(o.total)}</span><br><span class="badge bg-light text-dark border">${esc(o.status)}</span></div>
              </div>
            `).join('')
          : '<p class="text-muted mb-0">No orders placed yet. Orders from checkout will stream here live.</p>';
      }

      const tbody = document.getElementById('admin-orders-tbody');
      if (!orders.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No customer orders yet.</td></tr>';
        return;
      }
      const statuses = ['Pending', 'Sorting', 'Out for Delivery', 'Delivered', 'Cancelled'];
      tbody.innerHTML = orders.map(o => `
        <tr>
          <td class="fw-semibold">${esc(o.order_number)}<br><small class="text-muted">${esc(o.created_at)}</small></td>
          <td>
            ${esc(o.customer_name)}<br><small class="text-muted">${esc(o.customer_email)}</small>
            ${o.recipient?.name ? `<br><small class="text-primary">Gift for: ${esc(o.recipient.name)}</small>` : ''}
          </td>
          <td>${(o.items || []).map(i => `${i.quantity}x ${esc(i.title)}`).join('<br>')}</td>
          <td class="fw-semibold">${ksh(o.total)}</td>
          <td>
            <span class="badge bg-light text-dark border text-capitalize">${esc(o.gift_mode || 'standard')}</span>
            <span class="badge ${o.payment_status === 'paid' ? 'bg-success-subtle text-success' : (o.payment_status === 'pending' ? 'bg-warning-subtle text-dark' : 'bg-secondary-subtle text-dark')} text-capitalize">${esc(o.payment_status || 'unpaid')}</span>
            <br><small>${esc(o.payment_method)}${o.payment_reference ? ` · <code>${esc(o.payment_reference)}</code>` : ''}</small>
          </td>
          <td>
            <select class="form-select form-select-sm js-order-status" data-id="${o.id}">
              ${statuses.map(s => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </td>
        </tr>
      `).join('');
    } catch (err) {
      console.error(err);
    }
  }

  async function loadCorporate() {
    try {
      const { requests } = await apiFetch('/api/corporate');
      const tbody = document.getElementById('admin-corporate-tbody');
      if (!requests.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No corporate gifting inquiries yet.</td></tr>';
        return;
      }
      tbody.innerHTML = requests.map(c => `
        <tr>
          <td><strong>${esc(c.company_name)}</strong><br><small class="text-muted">${esc(c.created_at)}</small></td>
          <td>${esc(c.contact_person)}<br><small class="text-muted">${esc(c.email)} · ${esc(c.phone)}</small></td>
          <td><span class="badge bg-light text-dark border text-capitalize">${esc(c.gift_side)}</span></td>
          <td>${c.recipient_count} recipients<br><small class="fw-semibold">${ksh(c.budget_ksh)}</small></td>
          <td><small>${esc(c.notes)}</small></td>
          <td>
            <select class="form-select form-select-sm js-corp-status" data-id="${c.id}">
              ${['new', 'quoted', 'active', 'completed'].map(s => `<option value="${s}" ${c.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </td>
        </tr>
      `).join('');
    } catch (err) {
      console.error(err);
    }
  }

  async function loadMessages() {
    try {
      const { messages, subscribers } = await apiFetch('/api/admin/messages');
      document.getElementById('admin-messages-list').innerHTML = messages.length
        ? messages.map(m => `
            <div class="border rounded-3 p-3 mb-2">
              <div class="d-flex justify-content-between"><strong>${esc(m.name)} (${esc(m.email)})</strong><small class="text-muted">${esc(m.created_at)}</small></div>
              <div class="text-muted small mb-1">${esc(m.subject || 'No subject')}</div>
              <div>${esc(m.message)}</div>
            </div>
          `).join('')
        : '<p class="text-muted">No contact messages yet.</p>';

      document.getElementById('admin-subscribers-list').innerHTML = subscribers.length
        ? subscribers.map(s => `<span class="badge bg-light text-dark border p-2">${esc(s.email)}</span>`).join('')
        : '<p class="text-muted">No newsletter subscribers yet.</p>';
    } catch (err) {
      console.error(err);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    // Shared login & logout (admin logs in via shared login.html)
    const loginForm = document.getElementById('admin-login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById('admin-login-alert');
        alertEl.classList.add('d-none');
        try {
          const data = await apiFetch('/api/admin/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: document.getElementById('login-username').value.trim(),
              password: document.getElementById('login-password').value
            })
          });
          setToken(data.token);
          showDashboard(data.username);
        } catch (err) {
          alertEl.textContent = err.message;
          alertEl.classList.remove('d-none');
        }
      });
    }

    document.getElementById('admin-logout-btn').addEventListener('click', async () => {
      await apiFetch('/api/admin/logout', { method: 'POST' }).catch(() => {});
      await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      setToken('');
      window.location.href = 'login.html';
    });

    // Sidebar Navigation & Mobile Toggle
    document.querySelectorAll('#admin-nav-tabs a[data-tab]').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        switchTab(link.getAttribute('data-tab'));
      });
    });
    document.querySelectorAll('.js-switch-tab').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-target')));
    });
    document.getElementById('sidebar-open-btn')?.addEventListener('click', () => {
      document.getElementById('admin-sidebar').classList.add('open');
    });
    document.getElementById('sidebar-close-btn')?.addEventListener('click', () => {
      document.getElementById('admin-sidebar').classList.remove('open');
    });

    // Image Upload Dropzone
    const dropzone = document.getElementById('main-dropzone');
    const fileInput = document.getElementById('main-image-input');
    const previewWrap = document.getElementById('main-preview-wrap');
    function showMainPreview(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        previewWrap.innerHTML = `<img src="${reader.result}" class="admin-preview-img mb-2" alt="Preview"><div class="small fw-semibold">${esc(file.name)}</div>`;
      };
      reader.readAsDataURL(file);
    }
    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      if (e.dataTransfer.files?.length) { fileInput.files = e.dataTransfer.files; showMainPreview(e.dataTransfer.files[0]); }
    });
    fileInput.addEventListener('change', () => showMainPreview(fileInput.files[0]));

    document.getElementById('gallery-input').addEventListener('change', (e) => {
      const box = document.getElementById('gallery-preview');
      box.innerHTML = '';
      Array.from(e.target.files || []).forEach(f => {
        const reader = new FileReader();
        reader.onload = () => {
          const img = document.createElement('img');
          img.src = reader.result;
          img.className = 'admin-thumb';
          box.appendChild(img);
        };
        reader.readAsDataURL(f);
      });
    });

    // Upload Product Submit
    document.getElementById('product-upload-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target;
      const alertBox = document.getElementById('upload-alert');
      alertBox.className = 'alert d-none';
      if (!fileInput.files?.length) {
        alertBox.className = 'alert alert-danger';
        alertBox.textContent = 'Please select or drop a primary image.';
        return;
      }
      const fd = new FormData(form);
      const sections = Array.from(document.querySelectorAll('.js-sec-cb:checked')).map(cb => cb.value);
      fd.set('sections', JSON.stringify(sections));

      const btn = document.getElementById('upload-submit-btn');
      btn.disabled = true;
      try {
        const { product } = await apiFetch('/api/products', { method: 'POST', body: fd });
        alertBox.className = 'alert alert-success';
        alertBox.innerHTML = `Published <strong>${esc(product.title)}</strong>! <a href="shop-single.html?id=${product.id}" target="_blank" class="alert-link ms-2">View</a>`;
        form.reset();
        previewWrap.innerHTML = '<i class="far fa-cloud-arrow-up fa-2x mb-2" style="color:var(--theme-color)"></i><p class="mb-1 fw-semibold">Click or drop image here</p><small class="text-muted">PNG, JPG, WEBP up to 5MB</small>';
        document.getElementById('gallery-preview').innerHTML = '';
        await loadAllAdminData();
      } catch (err) {
        alertBox.className = 'alert alert-danger';
        alertBox.textContent = err.message;
      } finally {
        btn.disabled = false;
      }
    });

    // Product Search & Source/Type Filters
    document.getElementById('admin-product-search').addEventListener('input', applyProductFilters);
    document.getElementById('admin-filter-source').addEventListener('change', applyProductFilters);
    document.getElementById('admin-filter-type').addEventListener('change', applyProductFilters);

    // Edit & Delete Product
    document.getElementById('admin-products-tbody').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('.js-edit-prod');
      if (editBtn) {
        const p = allProducts.find(x => x.id === Number(editBtn.getAttribute('data-id')));
        if (!p) return;
        document.getElementById('edit-id').value = p.id;
        document.getElementById('edit-title').value = p.title;
        document.getElementById('edit-sku').value = p.sku;
        document.getElementById('edit-gift-type').value = p.gift_type || 'physical';
        document.getElementById('edit-source-type').value = p.source_type || 'curated';
        document.getElementById('edit-category').value = p.category;
        document.getElementById('edit-brand').value = p.brand;
        document.getElementById('edit-price').value = p.price;
        document.getElementById('edit-old-price').value = p.old_price ?? '';
        document.getElementById('edit-stock').value = p.stock;
        document.getElementById('edit-badge').value = p.badge || '';
        document.getElementById('edit-description').value = p.description;
        document.getElementById('edit-image').value = '';
        bootstrap.Modal.getOrCreateInstance(document.getElementById('editProductModal')).show();
        return;
      }
      const delBtn = e.target.closest('.js-del-prod');
      if (delBtn && confirm('Delete this product permanently?')) {
        await apiFetch(`/api/products/${delBtn.getAttribute('data-id')}`, { method: 'DELETE' });
        await loadAllAdminData();
      }
    });

    document.getElementById('edit-product-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('edit-id').value;
      const fd = new FormData(e.target);
      if (!document.getElementById('edit-image').files?.length) fd.delete('image');
      await apiFetch(`/api/products/${id}`, { method: 'PUT', body: fd });
      bootstrap.Modal.getOrCreateInstance(document.getElementById('editProductModal')).hide();
      await loadAllAdminData();
    });

    // Vendors Create & Status
    document.getElementById('vendor-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await apiFetch('/api/vendors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(fd.entries()))
      });
      e.target.reset();
      await loadAllAdminData();
    });

    document.getElementById('admin-vendors-tbody').addEventListener('click', async (e) => {
      const btn = e.target.closest('.js-vendor-status');
      if (!btn) return;
      await apiFetch(`/api/vendors/${btn.getAttribute('data-id')}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: btn.getAttribute('data-status') })
      });
      await loadAllAdminData();
    });

    // Virtual Vouchers Issue & Redeem
    document.getElementById('voucher-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await apiFetch('/api/vouchers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(fd.entries()))
      });
      e.target.reset();
      await loadAllAdminData();
    });

    document.getElementById('admin-vouchers-tbody').addEventListener('click', async (e) => {
      const btn = e.target.closest('.js-redeem-voucher');
      if (!btn) return;
      const store = prompt('Enter partner store name redeeming this voucher:', 'Carrefour Kenya');
      if (!store) return;
      await apiFetch('/api/vouchers/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: btn.getAttribute('data-code'), store })
      });
      await loadAllAdminData();
    });

    // Orders & Corporate Status
    document.getElementById('admin-orders-tbody').addEventListener('change', async (e) => {
      const sel = e.target.closest('.js-order-status');
      if (!sel) return;
      await apiFetch(`/api/admin/orders/${sel.getAttribute('data-id')}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: sel.value })
      });
    });

    document.getElementById('admin-corporate-tbody').addEventListener('change', async (e) => {
      const sel = e.target.closest('.js-corp-status');
      if (!sel) return;
      await apiFetch(`/api/corporate/${sel.getAttribute('data-id')}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: sel.value })
      });
    });

    checkAuth();

    if (window.EventSource) {
      const es = new EventSource(`${API_BASE}/api/events`);
      const refresh = () => { if (getToken()) loadAllAdminData(); };
      ['orders:changed', 'inbox:changed', 'products:changed', 'vendors:changed', 'vouchers:changed', 'corporate:changed']
        .forEach(evt => es.addEventListener(evt, refresh));
    }
  });
})();
