/**
 * AgroForge - Main Application Controller
 * Mengintegrasikan seluruh alur UI/UX, Single Page Application routing, interaksi katalog,
 * keranjang belanja, checkout transaksi, riwayat pesanan, komplain, dan dashboard admin.
 */

class AgroApplication {
  constructor() {
    this.currentView = 'catalog';
    this.products = [];
    this.cart = [];
    this.orders = [];
    this.adminData = {
      products: [],
      orders: [],
      complaints: [],
      sellers: [],
      stats: null
    };
    this.selectedProduct = null;
    this.searchTimeout = null;
    this.searchQuery = '';
    this.activeCategory = 'Semua Kategori';
    this.adminActiveTab = 'products';
    this.userComplaintsHistory = [];

    this.init();
  }

  async init() {
    this.loadCartFromStorage();
    this.loadComplaintsHistoryFromStorage();
    this.setupEventListeners();
    this.updateCartCounter();
    this.renderCartDrawer();
    this.updateAuthUI();

    // Inisialisasi status koneksi backend
    await this.checkBackendStatus();

    // Verifikasi sesi login pengguna yang tersimpan
    if (window.AgroAuth.isAuthenticated()) {
      await window.AgroAuth.verifySession();
      this.updateAuthUI();
    }

    // Baca hash URL atau default ke catalog
    const hash = window.location.hash.replace('#', '') || 'catalog';
    this.navigateTo(hash, false);

    // Muat data katalog
    await this.loadCatalogProducts();

    this.refreshIcons();
  }

  // ==========================================
  // UTILITY HELPERS & FORMATTER
  // ==========================================

  refreshIcons() {
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  setModalVisible(modalId, isVisible) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    if (isVisible) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    } else {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  formatCurrency(amount) {
    if (typeof amount !== 'number' || isNaN(amount)) return 'Rp 0';
    // Angka dalam format harga rupiah agrikultur / e-commerce
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0
    }).format(amount * 1000); // mengalikan 1000 agar nilai realistis untuk traktor / unit
  }

  formatDate(dateString) {
    if (!dateString) return '-';
    try {
      const d = new Date(dateString);
      if (isNaN(d.getTime())) return dateString;
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return dateString;
    }
  }

  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast-item toast-${type}`;

    let iconName = 'info';
    if (type === 'success') iconName = 'check-circle-2';
    if (type === 'error') iconName = 'alert-triangle';
    if (type === 'warning') iconName = 'alert-circle';

    toast.innerHTML = `
      <i data-lucide="${iconName}" class="w-5 h-5 shrink-0"></i>
      <span class="flex-grow">${this.escapeHtml(message)}</span>
      <button type="button" class="text-white/70 hover:text-white shrink-0 ml-2" onclick="this.parentElement.remove()">
        <i data-lucide="x" class="w-4 h-4"></i>
      </button>
    `;

    container.appendChild(toast);
    this.refreshIcons();

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 300);
    }, 4500);
  }

  // ==========================================
  // BACKEND HEALTH STATUS & CONFIG MODAL
  // ==========================================

  async pingBackendEndpoint(baseUrl) {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const endpoints = ['/api', '/'];
    let lastErr = null;

    for (const ep of endpoints) {
      try {
        const res = await fetch(`${cleanBase}${ep}`, {
          headers: { Accept: 'application/json' }
        });
        if (!res.ok) {
          lastErr = new Error(`HTTP ${res.status}`);
          continue;
        }
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
          lastErr = new Error('Respon server bukan JSON');
          continue;
        }
        const data = await res.json();
        if (data && data.status === 'success') {
          return data;
        }
        lastErr = new Error(data?.message || 'Status API tidak valid');
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Gagal menghubungi server backend');
  }

  async checkBackendStatus() {
    const dot = document.getElementById('backend-status-dot');
    const text = document.getElementById('backend-status-text');
    const badge = document.getElementById('backend-status-badge');

    try {
      const res = await this.pingBackendEndpoint(AgroAPI.CONFIG.getBaseUrl());
      if (res && res.status === 'success') {
        dot.className = 'w-2 h-2 rounded-full bg-emerald-400';
        text.textContent = `Backend Terhubung (${AgroAPI.CONFIG.getBaseUrl()})`;
        badge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-700 text-emerald-300 cursor-pointer text-xs';
      }
    } catch (err) {
      dot.className = 'w-2 h-2 rounded-full bg-red-500 animate-pulse';
      text.textContent = `Backend Terputus (${AgroAPI.CONFIG.getBaseUrl()})`;
      badge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-950/80 border border-red-700 text-red-300 cursor-pointer text-xs';
    }
  }

  openBackendConfigModal() {
    const input = document.getElementById('api-base-url-input');
    const result = document.getElementById('api-test-result');
    if (input) input.value = AgroAPI.CONFIG.getBaseUrl();
    if (result) result.className = 'hidden';
    this.setModalVisible('backend-config-modal', true);
    this.refreshIcons();
  }

  closeBackendConfigModal() {
    this.setModalVisible('backend-config-modal', false);
  }

  async testApiConnection() {
    const input = document.getElementById('api-base-url-input');
    const result = document.getElementById('api-test-result');
    const targetUrl = (input.value || '').trim();
    if (!targetUrl) return;

    result.className = 'p-3 rounded-xl text-xs font-mono bg-slate-100 text-slate-700';
    result.textContent = 'Menghubungi endpoint status API (/api)...';

    try {
      const data = await this.pingBackendEndpoint(targetUrl);
      result.className = 'p-3 rounded-xl text-xs font-mono bg-emerald-100 text-emerald-800 border border-emerald-300';
      result.textContent = `Sukses 200 OK! Status: ${data.message || 'API Berjalan Normal'}`;
    } catch (err) {
      result.className = 'p-3 rounded-xl text-xs font-mono bg-red-100 text-red-800 border border-red-300';
      result.textContent = `Gagal terhubung: ${err.message}. Pastikan backend menyala.`;
    }
  }

  saveApiBaseUrl() {
    const input = document.getElementById('api-base-url-input');
    const targetUrl = (input.value || '').trim();
    if (!targetUrl) return;

    AgroAPI.CONFIG.setBaseUrl(targetUrl);
    this.closeBackendConfigModal();
    this.showToast(`URL API disimpan ke: ${targetUrl}`, 'success');
    window.location.reload();
  }

  resetApiBaseUrl() {
    AgroAPI.CONFIG.resetBaseUrl();
    this.closeBackendConfigModal();
    this.showToast(`URL API dikembalikan ke default (${AgroAPI.CONFIG.getBaseUrl()})`, 'info');
    window.location.reload();
  }

  // ==========================================
  // SPA ROUTING & NAVIGATION
  // ==========================================

  setupEventListeners() {
    window.addEventListener('auth:change', (e) => {
      this.updateAuthUI();
      const { isAuthenticated, user } = e.detail || {};

      if (!isAuthenticated) {
        this.orders = [];
        this.adminData = {
          products: [],
          orders: [],
          complaints: [],
          sellers: [],
          stats: null
        };
      } else {
        // Jika modal checkout sedang terbuka saat login, perbarui UI pengingat auth
        const checkoutModal = document.getElementById('checkout-modal');
        if (checkoutModal && !checkoutModal.classList.contains('hidden')) {
          const authReminder = document.getElementById('checkout-auth-reminder');
          if (authReminder) authReminder.classList.add('hidden');
          const shipName = document.getElementById('ship-name');
          if (shipName && !shipName.value && user?.name) {
            shipName.value = user.name;
          }
        }
      }

      if (this.currentView === 'admin') {
        this.renderAdminView();
      }
      if (this.currentView === 'orders') {
        this.loadOrders();
      }
    });

    window.addEventListener('hashchange', () => {
      const hash = window.location.hash.replace('#', '') || 'catalog';
      this.navigateTo(hash, false);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeAuthModal();
        this.closeCheckoutModal();
        this.closeProductDetailModal();
        this.closeProductFormModal();
        this.closeBackendConfigModal();
        this.toggleCartDrawer(false);
        this.toggleUserDropdown(false);
      }
    });

    // Close dropdowns on outside click
    document.addEventListener('click', (e) => {
      const dropdown = document.getElementById('user-dropdown-menu');
      const btn = document.getElementById('user-menu-button');
      if (dropdown && !dropdown.classList.contains('hidden')) {
        if (!dropdown.contains(e.target) && (!btn || !btn.contains(e.target))) {
          dropdown.classList.add('hidden');
        }
      }
    });

    // Status badge click to open config modal
    const badge = document.getElementById('backend-status-badge');
    if (badge) {
      badge.addEventListener('click', () => this.openBackendConfigModal());
    }
  }

  navigateTo(viewName, updateHash = true) {
    const validViews = ['catalog', 'orders', 'complaints', 'admin'];
    if (!validViews.includes(viewName)) viewName = 'catalog';

    this.currentView = viewName;
    if (updateHash) {
      window.location.hash = viewName;
    }

    // Toggle active panels
    document.querySelectorAll('.view-panel').forEach(panel => {
      panel.classList.add('hidden');
    });
    const targetPanel = document.getElementById(`view-${viewName}`);
    if (targetPanel) {
      targetPanel.classList.remove('hidden');
      targetPanel.classList.add('animate-fade-in');
    }

    // Update nav links styling
    ['catalog', 'orders', 'complaints'].forEach(name => {
      const btn = document.getElementById(`nav-btn-${name}`);
      if (btn) {
        if (name === viewName) {
          btn.className = 'px-3.5 py-2 rounded-xl text-sm font-semibold text-emerald-700 bg-emerald-50 flex items-center gap-2 transition-all';
        } else {
          btn.className = 'px-3.5 py-2 rounded-xl text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center gap-2 transition-all';
        }
      }
    });

    // Admin nav button style (tetap jaga visibility berdasarkan role)
    const adminBtn = document.getElementById('nav-btn-admin');
    if (adminBtn) {
      const isManager = window.AgroAuth.isSeller();
      const visibilityClass = isManager ? 'flex' : 'hidden';
      if (viewName === 'admin') {
        adminBtn.className = `${visibilityClass} px-3.5 py-2 rounded-xl text-sm font-bold text-purple-800 bg-purple-100 border border-purple-300 items-center gap-2 transition-all`;
      } else {
        adminBtn.className = `${visibilityClass} px-3.5 py-2 rounded-xl text-sm font-semibold text-purple-700 hover:bg-purple-50 items-center gap-2 border border-purple-200 transition-all`;
      }
    }

    // View specific actions
    if (viewName === 'orders') {
      this.loadOrders();
    } else if (viewName === 'admin') {
      this.renderAdminView();
    } else if (viewName === 'complaints') {
      const user = window.AgroAuth.getUser();
      const userInput = document.getElementById('complaint-input-user');
      if (userInput && !userInput.value && user?.name) {
        userInput.value = user.name;
      }
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
    this.refreshIcons();
  }

  toggleMobileMenu(forceState) {
    const menu = document.getElementById('mobile-nav-menu');
    if (!menu) return;
    if (typeof forceState === 'boolean') {
      menu.classList.toggle('hidden', !forceState);
    } else {
      menu.classList.toggle('hidden');
    }
  }

  toggleUserDropdown(forceState) {
    const dropdown = document.getElementById('user-dropdown-menu');
    if (!dropdown) return;
    if (typeof forceState === 'boolean') {
      dropdown.classList.toggle('hidden', !forceState);
    } else {
      dropdown.classList.toggle('hidden');
    }
    this.refreshIcons();
  }

  // ==========================================
  // AUTHENTICATION UI & ROLE MANAGEMENT
  // ==========================================

  updateAuthUI() {
    const isAuth = window.AgroAuth.isAuthenticated();
    const user = window.AgroAuth.getUser();
    const guestControls = document.getElementById('auth-guest-controls');
    const userControls = document.getElementById('auth-user-controls');
    const navAdminBtn = document.getElementById('nav-btn-admin');
    const navAdminText = document.getElementById('nav-admin-text');
    const mobileAdminBtn = document.getElementById('mobile-nav-admin');
    const mobileAdminText = document.getElementById('mobile-nav-admin-text');
    const dropdownAdminLink = document.getElementById('dropdown-admin-link');

    if (isAuth && user) {
      if (guestControls) guestControls.classList.add('hidden');
      if (userControls) {
        userControls.classList.remove('hidden');
        userControls.classList.add('flex');
      }

      // Isi info nama dan profil
      document.getElementById('user-profile-name').textContent = user.name || 'Pengguna';
      document.getElementById('user-profile-role').textContent = user.role;
      document.getElementById('dropdown-user-email').textContent = user.email;
      document.getElementById('user-avatar-initials').textContent = (user.name || 'U').charAt(0).toUpperCase();

      const farmEl = document.getElementById('dropdown-user-farm');
      if (user.farmName) {
        farmEl.textContent = user.farmName;
        farmEl.classList.remove('hidden');
      } else {
        farmEl.classList.add('hidden');
      }

      // Role check: Admin vs Penjual vs Pembeli
      if (user.role === 'admin' || user.role === 'penjual') {
        const dashLabel = user.role === 'admin' ? 'Dashboard Admin' : 'Dashboard Penjual';
        if (navAdminBtn) {
          navAdminBtn.classList.remove('hidden');
          navAdminBtn.classList.add('flex');
          if (navAdminText) navAdminText.textContent = dashLabel;
        }
        if (mobileAdminBtn) {
          mobileAdminBtn.classList.remove('hidden');
          mobileAdminBtn.classList.add('flex');
          if (mobileAdminText) mobileAdminText.textContent = dashLabel;
        }
        if (dropdownAdminLink) {
          dropdownAdminLink.classList.remove('hidden');
          dropdownAdminLink.classList.add('flex');
        }
      } else {
        if (navAdminBtn) {
          navAdminBtn.classList.add('hidden');
          navAdminBtn.classList.remove('flex');
        }
        if (mobileAdminBtn) {
          mobileAdminBtn.classList.add('hidden');
          mobileAdminBtn.classList.remove('flex');
        }
        if (dropdownAdminLink) {
          dropdownAdminLink.classList.add('hidden');
          dropdownAdminLink.classList.remove('flex');
        }
      }

    } else {
      if (guestControls) guestControls.classList.remove('hidden');
      if (userControls) {
        userControls.classList.add('hidden');
        userControls.classList.remove('flex');
      }
      if (navAdminBtn) {
        navAdminBtn.classList.add('hidden');
        navAdminBtn.classList.remove('flex');
      }
      if (mobileAdminBtn) {
        mobileAdminBtn.classList.add('hidden');
        mobileAdminBtn.classList.remove('flex');
      }
      if (dropdownAdminLink) {
        dropdownAdminLink.classList.add('hidden');
        dropdownAdminLink.classList.remove('flex');
      }
    }

    this.refreshIcons();
  }

  openAuthModal(tab = 'login') {
    this.setModalVisible('auth-modal', true);
    this.switchAuthTab(tab);
    this.refreshIcons();
  }

  closeAuthModal() {
    this.setModalVisible('auth-modal', false);
  }

  switchAuthTab(tab) {
    const loginForm = document.getElementById('auth-login-form');
    const regForm = document.getElementById('auth-register-form');
    const loginTabBtn = document.getElementById('auth-tab-btn-login');
    const regTabBtn = document.getElementById('auth-tab-btn-register');

    if (tab === 'login') {
      loginForm.classList.remove('hidden');
      regForm.classList.add('hidden');
      loginTabBtn.className = 'py-3 border-b-2 border-emerald-600 text-emerald-700 font-bold transition-all';
      regTabBtn.className = 'py-3 border-b-2 border-transparent text-slate-400 hover:text-slate-600 font-medium transition-all';
    } else {
      loginForm.classList.add('hidden');
      regForm.classList.remove('hidden');
      loginTabBtn.className = 'py-3 border-b-2 border-transparent text-slate-400 hover:text-slate-600 font-medium transition-all';
      regTabBtn.className = 'py-3 border-b-2 border-emerald-600 text-emerald-700 font-bold transition-all';
    }
  }

  fillAuthInputs(role) {
    const demo = window.DEMO_ACCOUNTS[role];
    if (!demo) return;

    this.switchAuthTab('login');
    document.getElementById('login-email').value = demo.email;
    document.getElementById('login-password').value = demo.password;
    this.showToast(`Kredensial demo ${role.toUpperCase()} terisi. Klik Masuk.`, 'info');
  }

  async quickLogin(role) {
    const demo = window.DEMO_ACCOUNTS[role];
    if (!demo) return;

    try {
      this.showToast(`Sedang login sebagai ${demo.name} (${role})...`, 'info');
      await window.AgroAuth.login(demo.email, demo.password);
      this.showToast(`Login berhasil! Selamat datang, ${demo.name}.`, 'success');

      const checkoutModal = document.getElementById('checkout-modal');
      const isCheckoutOpen = checkoutModal && !checkoutModal.classList.contains('hidden');

      if (role === 'admin' || role === 'penjual') {
        if (isCheckoutOpen) this.closeCheckoutModal();
        this.navigateTo('admin');
      } else if (!isCheckoutOpen) {
        if (this.currentView === 'admin') {
          this.navigateTo('catalog');
        }
      }
    } catch (err) {
      this.showToast(`Login gagal: ${err.message}`, 'error');
    }
  }

  async handleLoginSubmit(event) {
    event.preventDefault();
    const btn = document.getElementById('login-submit-btn');
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    const originalContent = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Memverifikasi...</span>`;
    this.refreshIcons();

    try {
      const res = await window.AgroAuth.login(email, password);
      this.closeAuthModal();
      this.showToast(`Login sukses! Selamat datang, ${res.user.name}`, 'success');

      // Arahkan ke dashboard admin jika role admin/penjual
      if (res.user.role === 'admin' || res.user.role === 'penjual') {
        this.closeCheckoutModal();
        this.navigateTo('admin');
      }
    } catch (err) {
      this.showToast(err.message || 'Login gagal, periksa email & password.', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = originalContent;
      this.refreshIcons();
    }
  }

  async handleRegisterSubmit(event) {
    event.preventDefault();
    const btn = document.getElementById('reg-submit-btn');
    const name = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;
    const role = document.getElementById('reg-role').value;
    const farmName = document.getElementById('reg-farm').value.trim();

    const originalContent = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Mendaftarkan...</span>`;
    this.refreshIcons();

    try {
      const res = await window.AgroAuth.register({ name, email, password, role, farmName });
      this.closeAuthModal();
      this.showToast(`Pendaftaran sukses! Anda telah masuk sebagai ${res.user.role}.`, 'success');
      if (res.user.role === 'penjual' || res.user.role === 'admin') {
        this.closeCheckoutModal();
        this.navigateTo('admin');
      }
    } catch (err) {
      this.showToast(err.message || 'Gagal mendaftar, periksa kembali formulir.', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = originalContent;
      this.refreshIcons();
    }
  }

  handleLogout() {
    window.AgroAuth.logout();
    this.toggleUserDropdown(false);
    this.showToast('Anda telah keluar dari akun.', 'info');
    this.navigateTo('catalog');
  }

  // ==========================================
  // KATALOG PRODUK & FILTERING
  // ==========================================

  async loadCatalogProducts() {
    const loading = document.getElementById('catalog-loading-state');
    const grid = document.getElementById('catalog-products-grid');
    const empty = document.getElementById('catalog-empty-state');
    const badge = document.getElementById('catalog-count-badge');

    if (loading) loading.classList.remove('hidden');
    if (grid) grid.innerHTML = '';
    if (empty) {
      empty.classList.add('hidden');
      const h3 = empty.querySelector('h3');
      const p = empty.querySelector('p');
      if (h3) h3.textContent = 'Tidak ada produk ditemukan';
      if (p) p.textContent = 'Coba sesuaikan kata kunci pencarian atau bersihkan filter yang sedang aktif.';
    }

    try {
      const params = {};
      if (this.activeCategory && this.activeCategory !== 'Semua Kategori') {
        params.category = this.activeCategory;
      }
      if (this.searchQuery) {
        params.search = this.searchQuery;
      }
      const stockStatus = document.getElementById('catalog-stock-filter')?.value;
      if (stockStatus) {
        params.stockStatus = stockStatus;
      }
      const sort = document.getElementById('catalog-sort-select')?.value;
      if (sort) {
        params.sort = sort;
      }

      this.products = await AgroAPI.products.getAll(params);

      if (badge) badge.textContent = `${this.products.length} Unit Mesin`;

      if (loading) loading.classList.add('hidden');

      if (!this.products || this.products.length === 0) {
        if (empty) empty.classList.remove('hidden');
      } else {
        this.renderCatalogProductsGrid(this.products);
      }
    } catch (err) {
      if (loading) loading.classList.add('hidden');
      if (empty) {
        empty.classList.remove('hidden');
        const h3 = empty.querySelector('h3');
        const p = empty.querySelector('p');
        if (h3) h3.textContent = 'Gagal memuat katalog produk';
        if (p) p.textContent = err.message;
      }
      this.showToast(`Gagal mengambil data produk: ${err.message}`, 'error');
    } finally {
      this.refreshIcons();
    }
  }

  renderCatalogProductsGrid(products) {
    const grid = document.getElementById('catalog-products-grid');
    if (!grid) return;

    grid.innerHTML = products.map(p => {
      const productId = this.escapeHtml(p.id || p._id);
      const hasDiscount = p.originalPrice && p.originalPrice > p.itemPrice;
      const discountPercent = hasDiscount ? Math.round(((p.originalPrice - p.itemPrice) / p.originalPrice) * 100) : 0;
      const isOutOfStock = p.stockStatus === 'out_of_stock' || p.stockQuantity <= 0;

      let stockBadgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-200';
      let stockLabel = 'Tersedia';
      if (isOutOfStock) {
        stockBadgeClass = 'bg-red-100 text-red-800 border-red-200';
        stockLabel = 'Habis';
      } else if (p.stockStatus === 'low_stock') {
        stockBadgeClass = 'bg-amber-100 text-amber-800 border-amber-200';
        stockLabel = 'Stok Menipis';
      }

      return `
        <div class="bg-white rounded-3xl border border-slate-200 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col overflow-hidden group">
          
          <!-- Image Box -->
          <div class="relative h-48 sm:h-52 overflow-hidden bg-slate-100 cursor-pointer" onclick="window.AgroApp.openProductDetailModal('${productId}')">
            <img src="${this.escapeHtml(p.imageUrl || 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?w=700&h=480&fit=crop')}" 
                 alt="${this.escapeHtml(p.productTitle)}" 
                 class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500">
            
            <!-- Badges top left -->
            <div class="absolute top-3 left-3 flex flex-col gap-1.5 items-start">
              ${p.isFeatured ? `
                <span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-500 text-white shadow-md flex items-center gap-1">
                  <i data-lucide="flame" class="w-3 h-3"></i> Unggulan
                </span>
              ` : ''}
              <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${stockBadgeClass}">
                ${stockLabel} (${p.stockQuantity ?? 0} unit)
              </span>
            </div>

            <!-- Diskon badge top right -->
            ${hasDiscount ? `
              <div class="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-bold shadow-md">
                -${discountPercent}%
              </div>
            ` : ''}
          </div>

          <!-- Product Details Body -->
          <div class="p-5 flex flex-col flex-grow">
            
            <div class="flex items-center justify-between text-xs text-slate-400 mb-1.5">
              <span class="font-bold text-emerald-700 uppercase tracking-wider text-[10px]">${this.escapeHtml(p.category)}</span>
              <span class="font-mono text-[11px]">${this.escapeHtml(p.brand)}</span>
            </div>

            <h3 class="font-heading font-bold text-slate-900 text-sm leading-snug line-clamp-2 mb-2 group-hover:text-emerald-700 transition-colors cursor-pointer" onclick="window.AgroApp.openProductDetailModal('${productId}')">
              ${this.escapeHtml(p.productTitle)}
            </h3>

            <p class="text-xs text-slate-500 line-clamp-2 mb-4">
              ${this.escapeHtml(p.productDescription)}
            </p>

            <!-- Price & Rating Row -->
            <div class="mt-auto pt-3 border-t border-slate-100 flex items-end justify-between">
              <div>
                <span class="text-xs text-slate-400 block -mb-0.5">Harga Mesin:</span>
                <span class="font-heading text-lg font-extrabold text-slate-900">${this.formatCurrency(p.itemPrice)}</span>
                ${hasDiscount ? `<span class="text-[11px] text-slate-400 line-through block">${this.formatCurrency(p.originalPrice)}</span>` : ''}
              </div>

              <div class="flex items-center gap-1 text-amber-500 text-xs font-bold bg-amber-50 px-2 py-1 rounded-lg">
                <i data-lucide="star" class="w-3.5 h-3.5 fill-amber-400"></i>
                <span>${p.rating ?? 5.0}</span>
              </div>
            </div>

            <!-- Action Buttons -->
            <div class="grid grid-cols-4 gap-2 mt-4">
              <button type="button" onclick="window.AgroApp.openProductDetailModal('${productId}')" class="col-span-1 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center transition-colors" title="Lihat Spesifikasi & Detail Lengkap">
                <i data-lucide="eye" class="w-4 h-4"></i>
              </button>
              
              <button type="button" onclick="window.AgroApp.addToCart('${productId}', 1)" ${isOutOfStock ? 'disabled' : ''} class="col-span-3 py-2 px-3 rounded-xl ${isOutOfStock ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/30'} text-xs font-bold flex items-center justify-center gap-1.5 transition-all">
                <i data-lucide="shopping-bag" class="w-4 h-4"></i>
                <span>${isOutOfStock ? 'Stok Habis' : 'Tambah Pesanan'}</span>
              </button>
            </div>

          </div>

        </div>
      `;
    }).join('');

    this.refreshIcons();
  }

  filterByCategory(category) {
    this.activeCategory = category;

    // Update styling pills
    document.querySelectorAll('.category-pill').forEach(pill => {
      if (pill.textContent.trim() === category) {
        pill.className = 'category-pill active whitespace-nowrap px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 text-white shadow-sm transition-all';
      } else {
        pill.className = 'category-pill whitespace-nowrap px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-white text-slate-600 border border-slate-200 hover:border-emerald-500 hover:text-emerald-600 transition-all';
      }
    });

    this.loadCatalogProducts();
  }

  debounceSearch() {
    clearTimeout(this.searchTimeout);
    const input = document.getElementById('catalog-search-input');
    const clearBtn = document.getElementById('catalog-search-clear');
    
    if (clearBtn) {
      clearBtn.classList.toggle('hidden', !input.value);
    }

    this.searchTimeout = setTimeout(() => {
      this.searchQuery = input.value.trim();
      this.loadCatalogProducts();
    }, 350);
  }

  handleHeroSearch() {
    const heroInput = document.getElementById('catalog-hero-search-input');
    const mainInput = document.getElementById('catalog-search-input');
    const clearBtn = document.getElementById('catalog-search-clear');
    if (!heroInput) return;

    this.searchQuery = heroInput.value.trim();
    if (mainInput) mainInput.value = this.searchQuery;
    if (clearBtn) clearBtn.classList.toggle('hidden', !this.searchQuery);

    // Scroll down to products grid
    document.getElementById('catalog-products-grid')?.scrollIntoView({ behavior: 'smooth' });
    this.loadCatalogProducts();
  }

  clearSearch() {
    const input = document.getElementById('catalog-search-input');
    const heroInput = document.getElementById('catalog-hero-search-input');
    const clearBtn = document.getElementById('catalog-search-clear');
    if (input) input.value = '';
    if (heroInput) heroInput.value = '';
    if (clearBtn) clearBtn.classList.add('hidden');
    this.searchQuery = '';
    this.loadCatalogProducts();
  }

  applyFilters() {
    this.loadCatalogProducts();
  }

  resetAllFilters() {
    const searchInput = document.getElementById('catalog-search-input');
    const heroInput = document.getElementById('catalog-hero-search-input');
    const clearBtn = document.getElementById('catalog-search-clear');
    const stockFilter = document.getElementById('catalog-stock-filter');
    const sortSelect = document.getElementById('catalog-sort-select');

    if (searchInput) searchInput.value = '';
    if (heroInput) heroInput.value = '';
    if (clearBtn) clearBtn.classList.add('hidden');
    if (stockFilter) stockFilter.value = '';
    if (sortSelect) sortSelect.value = '';

    this.searchQuery = '';
    this.filterByCategory('Semua Kategori');
  }

  // ==========================================
  // DETAIL PRODUK MODAL
  // ==========================================

  async openProductDetailModal(id) {
    this.setModalVisible('product-detail-modal', true);

    try {
      const p = await AgroAPI.products.getById(id);
      this.selectedProduct = p;

      document.getElementById('detail-image').src = p.imageUrl || 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?w=700&h=480&fit=crop';
      document.getElementById('detail-brand-badge').textContent = p.brand;
      document.getElementById('detail-sku-badge').textContent = `SKU: ${p.sku || p.id}`;
      document.getElementById('detail-title').textContent = p.productTitle;
      document.getElementById('detail-rating').textContent = p.rating ?? 5.0;
      document.getElementById('detail-review-count').textContent = `${p.reviewCount ?? 0} ulasan terverifikasi`;
      document.getElementById('detail-stock-badge').textContent = p.stockStatus === 'in_stock' ? 'Tersedia di Gudang' : (p.stockStatus === 'low_stock' ? 'Stok Terbatas' : 'Stok Kosong');
      document.getElementById('detail-price').textContent = this.formatCurrency(p.itemPrice);
      document.getElementById('detail-stock-qty').textContent = p.stockQuantity ?? 0;
      document.getElementById('detail-description').textContent = p.productDescription;

      const origPriceEl = document.getElementById('detail-original-price');
      if (p.originalPrice && p.originalPrice > p.itemPrice) {
        origPriceEl.textContent = this.formatCurrency(p.originalPrice);
        origPriceEl.classList.remove('hidden');
      } else {
        origPriceEl.classList.add('hidden');
      }

      // Specs Table
      const specsContainer = document.getElementById('detail-specs-container');
      if (p.specs && Object.keys(p.specs).length > 0) {
        specsContainer.innerHTML = `
          <table class="w-full text-left">
            <tbody class="divide-y divide-slate-100">
              ${Object.entries(p.specs).map(([k, v]) => `
                <tr class="hover:bg-slate-50">
                  <td class="py-2.5 px-4 font-semibold text-slate-500 w-1/3 bg-slate-50/50">${this.escapeHtml(k)}</td>
                  <td class="py-2.5 px-4 text-slate-800 font-medium">${this.escapeHtml(v)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `;
      } else {
        specsContainer.innerHTML = `<p class="p-4 text-slate-400 italic">Spesifikasi standar pabrik berlaku.</p>`;
      }

      // Tags
      const tagsContainer = document.getElementById('detail-tags-container');
      if (p.tags && p.tags.length > 0) {
        tagsContainer.innerHTML = p.tags.map(t => `
          <span class="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-[11px] font-semibold border border-emerald-100">#${this.escapeHtml(t)}</span>
        `).join('');
      } else {
        tagsContainer.innerHTML = `<span class="text-slate-400 italic text-xs">-</span>`;
      }

      document.getElementById('detail-qty-input').value = 1;
    } catch (err) {
      this.showToast(`Gagal memuat detail produk: ${err.message}`, 'error');
      this.closeProductDetailModal();
    } finally {
      this.refreshIcons();
    }
  }

  closeProductDetailModal() {
    this.setModalVisible('product-detail-modal', false);
    this.selectedProduct = null;
  }

  adjustDetailQty(delta) {
    const input = document.getElementById('detail-qty-input');
    let val = parseInt(input.value) || 1;
    val = Math.max(1, val + delta);
    input.value = val;
  }

  addDetailToCart() {
    if (!this.selectedProduct) return;
    const qty = parseInt(document.getElementById('detail-qty-input').value) || 1;
    this.addToCart(this.selectedProduct.id || this.selectedProduct._id, qty);
    this.closeProductDetailModal();
  }

  // ==========================================
  // KERANJANG BELANJA (CART) & LOCALSTORAGE
  // ==========================================

  loadCartFromStorage() {
    try {
      const stored = localStorage.getItem('agroforge_cart');
      const parsed = stored ? JSON.parse(stored) : [];
      this.cart = Array.isArray(parsed) ? parsed.filter(i => i && i.product && i.quantity > 0) : [];
    } catch {
      this.cart = [];
    }
  }

  saveCartToStorage() {
    localStorage.setItem('agroforge_cart', JSON.stringify(this.cart));
    this.updateCartCounter();
    this.renderCartDrawer();
  }

  updateCartCounter() {
    const count = this.cart.reduce((sum, item) => sum + item.quantity, 0);
    const badge = document.getElementById('cart-counter-badge');
    const drawerBadge = document.getElementById('cart-drawer-count');

    if (badge) badge.textContent = count;
    if (drawerBadge) drawerBadge.textContent = `${count} Unit Item`;
  }

  addToCart(productId, quantity = 1) {
    const product = this.products.find(p => p.id === productId || p._id === productId) ||
      (this.selectedProduct && (this.selectedProduct.id === productId || this.selectedProduct._id === productId) ? this.selectedProduct : null);
    if (!product) {
      this.showToast('Produk tidak ditemukan.', 'error');
      return;
    }

    if (product.stockStatus === 'out_of_stock' || product.stockQuantity <= 0) {
      this.showToast(`Maaf, stok "${product.productTitle}" sedang habis.`, 'warning');
      return;
    }

    const canonicalId = product.id || product.sku || product._id;
    const existingIndex = this.cart.findIndex(item =>
      item.product.id === canonicalId ||
      item.product.id === productId ||
      (product.sku && item.product.sku === product.sku)
    );
    if (existingIndex > -1) {
      this.cart[existingIndex].quantity += quantity;
    } else {
      this.cart.push({
        product: {
          id: canonicalId,
          productTitle: product.productTitle,
          itemPrice: product.itemPrice,
          imageUrl: product.imageUrl,
          category: product.category,
          brand: product.brand,
          sku: product.sku || product.id
        },
        quantity
      });
    }

    this.saveCartToStorage();
    this.showToast(`Berhasil menambahkan "${product.productTitle}" ke keranjang!`, 'success');
  }

  toggleCartDrawer(isOpen) {
    const backdrop = document.getElementById('cart-drawer-backdrop');
    if (!backdrop) return;
    if (isOpen) {
      this.renderCartDrawer();
      backdrop.classList.remove('hidden');
    } else {
      backdrop.classList.add('hidden');
    }
    this.refreshIcons();
  }

  renderCartDrawer() {
    const container = document.getElementById('cart-drawer-items');
    const subtotalEl = document.getElementById('cart-subtotal-price');
    const totalEl = document.getElementById('cart-total-price');
    const checkoutBtn = document.getElementById('cart-checkout-btn');
    if (!container) return;

    if (this.cart.length === 0) {
      container.innerHTML = `
        <div class="text-center py-16">
          <div class="w-16 h-16 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <i data-lucide="shopping-bag" class="w-8 h-8"></i>
          </div>
          <p class="font-bold text-slate-700 text-sm">Keranjang Pesanan Kosong</p>
          <p class="text-xs text-slate-400 mt-1">Pilih mesin atau peralatan pertanian dari katalog untuk memulai pemesanan.</p>
        </div>
      `;
      if (subtotalEl) subtotalEl.textContent = 'Rp 0';
      if (totalEl) totalEl.textContent = 'Rp 0';
      if (checkoutBtn) checkoutBtn.disabled = true;
      this.refreshIcons();
      return;
    }

    if (checkoutBtn) checkoutBtn.disabled = false;

    let subtotal = 0;

    container.innerHTML = this.cart.map((item, idx) => {
      const itemTotal = item.product.itemPrice * item.quantity;
      subtotal += itemTotal;

      return `
        <div class="flex gap-4 p-3 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-colors">
          <img src="${this.escapeHtml(item.product.imageUrl || 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?w=700&h=480&fit=crop')}" 
               alt="${this.escapeHtml(item.product.productTitle)}" 
               class="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-200">
          
          <div class="flex-grow flex flex-col justify-between">
            <div>
              <div class="flex items-start justify-between gap-2">
                <h4 class="font-heading font-bold text-xs text-slate-800 line-clamp-1">${this.escapeHtml(item.product.productTitle)}</h4>
                <button type="button" onclick="window.AgroApp.removeFromCart(${idx})" class="text-slate-400 hover:text-red-600 transition-colors">
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
              </div>
              <p class="text-[11px] text-slate-400 font-mono">${this.escapeHtml(item.product.brand)} • ${this.escapeHtml(item.product.sku)}</p>
            </div>

            <div class="flex items-center justify-between mt-2">
              <span class="font-heading font-bold text-xs text-emerald-700">${this.formatCurrency(itemTotal)}</span>
              
              <div class="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden text-xs">
                <button type="button" onclick="window.AgroApp.updateCartItemQty(${idx}, -1)" class="px-2 py-0.5 text-slate-600 hover:bg-slate-100 font-bold">-</button>
                <span class="px-2 font-bold">${item.quantity}</span>
                <button type="button" onclick="window.AgroApp.updateCartItemQty(${idx}, 1)" class="px-2 py-0.5 text-slate-600 hover:bg-slate-100 font-bold">+</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    if (subtotalEl) subtotalEl.textContent = this.formatCurrency(subtotal);
    if (totalEl) totalEl.textContent = this.formatCurrency(subtotal);

    this.refreshIcons();
  }

  updateCartItemQty(index, delta) {
    if (!this.cart[index]) return;
    this.cart[index].quantity += delta;
    if (this.cart[index].quantity <= 0) {
      this.cart.splice(index, 1);
    }
    this.saveCartToStorage();
  }

  removeFromCart(index) {
    if (this.cart[index]) {
      this.cart.splice(index, 1);
      this.saveCartToStorage();
    }
  }

  // ==========================================
  // CHECKOUT & PEMBUATAN PESANAN (POST /orders)
  // ==========================================

  openCheckoutModal() {
    if (this.cart.length === 0) {
      this.showToast('Keranjang Anda masih kosong!', 'warning');
      return;
    }

    this.toggleCartDrawer(false);
    this.setModalVisible('checkout-modal', true);

    const authReminder = document.getElementById('checkout-auth-reminder');
    if (window.AgroAuth.isAuthenticated()) {
      authReminder.classList.add('hidden');
      const user = window.AgroAuth.getUser();
      if (user) {
        const shipName = document.getElementById('ship-name');
        if (shipName && !shipName.value) shipName.value = user.name || '';
      }
    } else {
      authReminder.classList.remove('hidden');
    }

    // Render items summary
    const summaryContainer = document.getElementById('checkout-items-summary');
    let total = 0;
    summaryContainer.innerHTML = this.cart.map(item => {
      const itemTotal = item.product.itemPrice * item.quantity;
      total += itemTotal;
      return `
        <div class="flex justify-between items-center py-1">
          <div class="truncate max-w-xs">
            <span class="font-bold text-slate-800">${item.quantity}x</span> ${this.escapeHtml(item.product.productTitle)}
          </div>
          <span class="font-bold text-slate-700">${this.formatCurrency(itemTotal)}</span>
        </div>
      `;
    }).join('');

    document.getElementById('checkout-modal-total').textContent = this.formatCurrency(total);
    this.refreshIcons();
  }

  closeCheckoutModal() {
    this.setModalVisible('checkout-modal', false);
  }

  async handleCheckoutSubmit(event) {
    event.preventDefault();

    if (!window.AgroAuth.isAuthenticated()) {
      this.showToast('Harap login terlebih dahulu untuk membuat pesanan.', 'warning');
      this.openAuthModal('login');
      return;
    }

    const btn = document.getElementById('checkout-submit-btn');
    const originalContent = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Memproses Pesanan...</span>`;
    this.refreshIcons();

    try {
      const fullName = document.getElementById('ship-name').value.trim();
      const phone = document.getElementById('ship-phone').value.trim();
      const addressLine1 = document.getElementById('ship-address').value.trim();
      const city = document.getElementById('ship-city').value.trim();
      const state = document.getElementById('ship-state').value.trim();
      const zipCode = document.getElementById('ship-zip').value.trim();
      const paymentMethod = document.getElementById('ship-payment').value;

      const totalAmount = this.cart.reduce((sum, item) => sum + (item.product.itemPrice * item.quantity), 0);

      const orderPayload = {
        items: this.cart,
        totalAmount,
        shippingAddress: {
          fullName,
          phone,
          addressLine1,
          city,
          state,
          zipCode
        },
        paymentMethod
      };

      const newOrder = await AgroAPI.orders.create(orderPayload);

      // Kosongkan keranjang
      this.cart = [];
      this.saveCartToStorage();
      this.closeCheckoutModal();

      this.showToast(`Pesanan ${newOrder.orderId} berhasil dibuat!`, 'success');
      this.navigateTo('orders');
    } catch (err) {
      this.showToast(`Gagal membuat pesanan: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = originalContent;
      this.refreshIcons();
    }
  }

  // ==========================================
  // RIWAYAT PESANAN (GET /orders)
  // ==========================================

  async loadOrders() {
    const authWarning = document.getElementById('orders-auth-warning');
    const emptyState = document.getElementById('orders-empty-state');
    const listContainer = document.getElementById('orders-list-container');

    if (!window.AgroAuth.isAuthenticated()) {
      if (authWarning) authWarning.classList.remove('hidden');
      if (listContainer) listContainer.innerHTML = '';
      if (emptyState) emptyState.classList.add('hidden');
      return;
    }

    if (authWarning) authWarning.classList.add('hidden');
    listContainer.innerHTML = `<div class="p-8 text-center text-slate-400 text-xs font-semibold">Mengambil daftar pesanan dari server...</div>`;

    try {
      this.orders = await AgroAPI.orders.getAll();

      if (!this.orders || this.orders.length === 0) {
        listContainer.innerHTML = '';
        if (emptyState) emptyState.classList.remove('hidden');
      } else {
        if (emptyState) emptyState.classList.add('hidden');
        this.renderOrdersList(this.orders);
      }
    } catch (err) {
      listContainer.innerHTML = `<div class="p-8 text-center text-red-600 text-xs">Gagal mengambil pesanan: ${this.escapeHtml(err.message)}</div>`;
      this.showToast(`Gagal memuat pesanan: ${err.message}`, 'error');
    } finally {
      this.refreshIcons();
    }
  }

  renderOrdersList(orders) {
    const listContainer = document.getElementById('orders-list-container');
    if (!listContainer) return;

    const statusBadge = (status) => {
      switch (status) {
        case 'processing':
          return `<span class="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">Diproses</span>`;
        case 'confirmed':
          return `<span class="px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-300">Dikonfirmasi</span>`;
        case 'shipped':
          return `<span class="px-3 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 border border-indigo-300">Dalam Pengiriman</span>`;
        case 'out_for_delivery':
          return `<span class="px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-300">Menuju Lokasi Lahan</span>`;
        case 'delivered':
          return `<span class="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">Telah Diterima</span>`;
        default:
          return `<span class="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">${this.escapeHtml(status)}</span>`;
      }
    };

    listContainer.innerHTML = orders.map(ord => {
      return `
        <div class="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition-shadow">
          
          <!-- Order Header Row -->
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div class="flex items-center gap-3">
                <span class="font-heading font-extrabold text-sm sm:text-base text-slate-900">${this.escapeHtml(ord.orderId)}</span>
                ${statusBadge(ord.orderStatus)}
              </div>
              <p class="text-xs text-slate-400 mt-1">Dipesan pada: <span class="font-semibold text-slate-600">${this.escapeHtml(this.formatDate(ord.orderDate || ord.createdAt))}</span> • Metode: <span class="text-slate-600">${this.escapeHtml(ord.paymentMethod)}</span></p>
            </div>

            <div class="text-right">
              <span class="text-xs text-slate-400 block">Total Transaksi:</span>
              <span class="font-heading text-lg font-bold text-emerald-700">${this.formatCurrency(ord.totalAmount)}</span>
            </div>
          </div>

          <!-- Items in order -->
          <div class="py-4 space-y-3">
            ${(ord.items || []).map(item => `
              <div class="flex items-center gap-4">
                <img src="${this.escapeHtml(item.product?.imageUrl || 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?w=700&h=480&fit=crop')}" 
                     alt="${this.escapeHtml(item.product?.productTitle || 'Produk')}" 
                     class="w-12 h-12 rounded-xl object-cover border border-slate-200">
                <div class="flex-grow">
                  <h4 class="font-heading font-bold text-xs text-slate-800 line-clamp-1">${this.escapeHtml(item.product?.productTitle || 'Unit Pertanian')}</h4>
                  <p class="text-[11px] text-slate-400">${this.escapeHtml(item.product?.brand || '-')} • ${item.quantity} unit @ ${this.formatCurrency(item.product?.itemPrice || 0)}</p>
                </div>
              </div>
            `).join('')}
          </div>

          <!-- Delivery Logistics info -->
          <div class="pt-4 border-t border-slate-100 bg-slate-50/70 -mx-6 -mb-6 p-4 rounded-b-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div class="space-y-0.5">
              <span class="font-semibold text-slate-700">Tujuan: </span>
              <span class="text-slate-600">${this.escapeHtml(ord.shippingAddress?.fullName)} (${this.escapeHtml(ord.shippingAddress?.phone)}), ${this.escapeHtml(ord.shippingAddress?.addressLine1)}, ${this.escapeHtml(ord.shippingAddress?.city)}</span>
            </div>
            <div class="text-slate-500 font-mono text-[11px]">
              No. Resi Kargo: <span class="font-bold text-slate-800">${this.escapeHtml(ord.trackingNumber || '-')}</span> (Est. Tiba: ${this.escapeHtml(ord.estimatedDelivery || '-')})
            </div>
          </div>

        </div>
      `;
    }).join('');

    this.refreshIcons();
  }

  // ==========================================
  // KOMPLAIN & LAYANAN BANTUAN
  // ==========================================

  loadComplaintsHistoryFromStorage() {
    try {
      const stored = localStorage.getItem('agroforge_user_complaints');
      this.userComplaintsHistory = stored ? JSON.parse(stored) : [];
      this.renderUserComplaintsHistory();
    } catch {
      this.userComplaintsHistory = [];
    }
  }

  saveComplaintsHistoryToStorage(item) {
    this.userComplaintsHistory.unshift(item);
    localStorage.setItem('agroforge_user_complaints', JSON.stringify(this.userComplaintsHistory.slice(0, 10)));
    this.renderUserComplaintsHistory();
  }

  renderUserComplaintsHistory() {
    const container = document.getElementById('recent-user-complaints');
    if (!container) return;

    if (this.userComplaintsHistory.length === 0) {
      container.innerHTML = `<p class="text-xs text-slate-400 italic">Belum ada komplain yang dikirimkan pada sesi peramban ini.</p>`;
      return;
    }

    container.innerHTML = this.userComplaintsHistory.map(c => `
      <div class="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-start justify-between gap-3 text-xs">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-mono font-bold text-slate-800">${this.escapeHtml(c.complaintId || 'Tiket')}</span>
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${c.status === 'resolved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
              ${c.status === 'resolved' ? 'Selesai' : 'Sedang Ditinjau'}
            </span>
          </div>
          <p class="text-slate-600 mt-1 line-clamp-1">${this.escapeHtml(c.issue)}</p>
        </div>
        <span class="text-slate-400 text-[10px] shrink-0">${this.escapeHtml(c.date || '-')}</span>
      </div>
    `).join('');
  }

  async handleComplaintSubmit(event) {
    event.preventDefault();
    const btn = document.getElementById('complaint-submit-btn');
    const user = document.getElementById('complaint-input-user').value.trim();
    const category = document.getElementById('complaint-input-category').value;
    const issueText = document.getElementById('complaint-input-issue').value.trim();

    const fullIssue = `[${category}] ${issueText}`;

    const originalContent = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Mengirim Tiket...</span>`;
    this.refreshIcons();

    try {
      const res = await AgroAPI.admin.createComplaint({ user, issue: fullIssue });
      this.saveComplaintsHistoryToStorage(res);
      this.showToast(`Tiket Komplain ${res.complaintId} berhasil dikirim ke Admin!`, 'success');

      document.getElementById('complaint-input-issue').value = '';
    } catch (err) {
      this.showToast(`Gagal mengirim komplain: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = originalContent;
      this.refreshIcons();
    }
  }

  // ==========================================
  // DASHBOARD ADMIN & PENJUAL (ADMIN HUB)
  // ==========================================

  async renderAdminView() {
    const unauthBanner = document.getElementById('admin-unauthorized-banner');
    const authContent = document.getElementById('admin-authorized-content');

    const role = window.AgroAuth.getRole();
    if (role !== 'admin' && role !== 'penjual') {
      if (unauthBanner) unauthBanner.classList.remove('hidden');
      if (authContent) authContent.classList.add('hidden');
      return;
    }

    if (unauthBanner) unauthBanner.classList.add('hidden');
    if (authContent) authContent.classList.remove('hidden');

    const isAdmin = role === 'admin';
    document.getElementById('admin-kpi-complaints-card')?.classList.toggle('hidden', !isAdmin);
    document.getElementById('admin-kpi-users-card')?.classList.toggle('hidden', !isAdmin);
    document.getElementById('admin-server-telemetry')?.classList.toggle('hidden', !isAdmin);
    document.getElementById('admin-tab-btn-complaints')?.classList.toggle('hidden', !isAdmin);
    document.getElementById('admin-tab-btn-sellers')?.classList.toggle('hidden', !isAdmin);

    if (!isAdmin && (this.adminActiveTab === 'complaints' || this.adminActiveTab === 'sellers')) {
      this.switchAdminTab('products');
    }

    await this.loadAdminData();
  }

  async loadAdminData() {
    const role = window.AgroAuth.getRole();

    try {
      // 1. Muat Statistik Admin jika role adalah admin
      if (role === 'admin') {
        const stats = await AgroAPI.admin.getStats();
        this.adminData.stats = stats;
        document.getElementById('stat-total-products').textContent = stats.totalProducts ?? '-';
        document.getElementById('stat-total-orders').textContent = stats.totalOrders ?? '-';
        document.getElementById('stat-pending-complaints').textContent = stats.pendingComplaints ?? '-';
        document.getElementById('stat-active-users').textContent = stats.activeUsers ?? '-';
        document.getElementById('stat-server-cpu').textContent = stats.cpu ?? '-';
        document.getElementById('stat-server-mem').textContent = stats.memory ?? '-';
        document.getElementById('stat-server-uptime').textContent = stats.uptime ?? '-';
      }

      // 2. Muat Semua Produk
      this.adminData.products = await AgroAPI.products.getAll();
      document.getElementById('admin-tab-products-count').textContent = this.adminData.products.length;
      this.renderAdminProductsTable(this.adminData.products);

      // 3. Muat Semua Pesanan
      this.adminData.orders = await AgroAPI.orders.getAll();
      document.getElementById('admin-tab-orders-count').textContent = this.adminData.orders.length;
      this.renderAdminOrdersTable(this.adminData.orders);

      if (role !== 'admin') {
        document.getElementById('stat-total-products').textContent = this.adminData.products.length;
        document.getElementById('stat-total-orders').textContent = this.adminData.orders.length;
      }

      // 4. Muat Komplain & Penjual (jika admin)
      if (role === 'admin') {
        this.adminData.complaints = await AgroAPI.admin.getComplaints();
        document.getElementById('admin-tab-complaints-count').textContent = this.adminData.complaints.length;
        this.renderAdminComplaintsTable(this.adminData.complaints);

        this.adminData.sellers = await AgroAPI.admin.getSellers();
        document.getElementById('admin-tab-sellers-count').textContent = this.adminData.sellers.length;
        this.renderAdminSellersTable(this.adminData.sellers);
      }
    } catch (err) {
      this.showToast(`Gagal memuat beberapa data pengelola: ${err.message}`, 'error');
    } finally {
      this.refreshIcons();
    }
  }

  switchAdminTab(tabName) {
    this.adminActiveTab = tabName;

    ['products', 'orders', 'complaints', 'sellers'].forEach(name => {
      const btn = document.getElementById(`admin-tab-btn-${name}`);
      const panel = document.getElementById(`admin-panel-${name}`);

      if (btn && panel) {
        if (name === tabName) {
          btn.className = 'admin-tab-btn px-4 py-2.5 border-b-2 border-emerald-600 font-bold text-xs sm:text-sm text-emerald-700 flex items-center gap-2 transition-all';
          panel.classList.remove('hidden');
          panel.classList.add('animate-fade-in');
        } else {
          btn.className = 'admin-tab-btn px-4 py-2.5 border-b-2 border-transparent font-medium text-xs sm:text-sm text-slate-500 hover:text-slate-800 flex items-center gap-2 transition-all';
          panel.classList.add('hidden');
        }
      }
    });

    this.refreshIcons();
  }

  // --- Admin Products CRUD ---

  renderAdminProductsTable(products) {
    const tbody = document.getElementById('admin-products-table-body');
    if (!tbody) return;

    if (!products || products.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400">Tidak ada produk ditemukan.</td></tr>`;
      return;
    }

    tbody.innerHTML = products.map(p => {
      const productId = this.escapeHtml(p.id || p._id);
      let badgeClass = 'bg-amber-100 text-amber-800';
      if (p.stockStatus === 'in_stock') badgeClass = 'bg-emerald-100 text-emerald-800';
      if (p.stockStatus === 'out_of_stock') badgeClass = 'bg-red-100 text-red-800';

      return `
        <tr class="hover:bg-slate-50/70 transition-colors">
          <td class="py-3 px-4">
            <div class="flex items-center gap-3">
              <img src="${this.escapeHtml(p.imageUrl || 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?w=700&h=480&fit=crop')}" 
                   class="w-10 h-10 rounded-xl object-cover border border-slate-200">
              <div>
                <p class="font-bold text-slate-900">${this.escapeHtml(p.productTitle)}</p>
                <p class="text-[11px] text-slate-400">${this.escapeHtml(p.brand)}</p>
              </div>
            </div>
          </td>
          <td class="py-3 px-4 font-mono font-semibold text-slate-700">${this.escapeHtml(p.sku || p.id)}</td>
          <td class="py-3 px-4 font-medium text-slate-600">${this.escapeHtml(p.category)}</td>
          <td class="py-3 px-4 font-bold text-emerald-700">${this.formatCurrency(p.itemPrice)}</td>
          <td class="py-3 px-4 font-bold text-slate-800">${p.stockQuantity ?? 0} unit</td>
          <td class="py-3 px-4">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${badgeClass}">
              ${this.escapeHtml(p.stockStatus)}
            </span>
          </td>
          <td class="py-3 px-4 text-right">
            <div class="flex items-center justify-end gap-1.5">
              <button type="button" onclick="window.AgroApp.openProductFormModal('edit', '${productId}')" class="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors" title="Edit Produk">
                <i data-lucide="edit" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" onclick="window.AgroApp.handleDeleteProduct('${productId}')" class="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors" title="Hapus Produk">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    this.refreshIcons();
  }

  filterAdminProductsTable() {
    const query = (document.getElementById('admin-product-search')?.value || '').toLowerCase().trim();
    if (!query) {
      this.renderAdminProductsTable(this.adminData.products);
      return;
    }

    const filtered = this.adminData.products.filter(p => 
      (p.productTitle && p.productTitle.toLowerCase().includes(query)) ||
      (p.sku && p.sku.toLowerCase().includes(query)) ||
      (p.category && p.category.toLowerCase().includes(query)) ||
      (p.brand && p.brand.toLowerCase().includes(query))
    );

    this.renderAdminProductsTable(filtered);
  }

  openProductFormModal(mode = 'create', productId = null) {
    const title = document.getElementById('product-form-modal-title');
    const form = document.getElementById('product-crud-form');
    form.reset();

    this.setModalVisible('product-form-modal', true);

    if (mode === 'edit' && productId) {
      const p = this.adminData.products.find(item => item.id === productId || item._id === productId);
      if (!p) {
        this.closeProductFormModal();
        this.showToast('Produk tidak ditemukan.', 'error');
        return;
      }

      title.textContent = `Edit Produk: ${p.sku || p.id}`;
      document.getElementById('prod-form-id').value = p.id || p._id;
      document.getElementById('prod-form-sku').value = p.sku || p.id || '';
      document.getElementById('prod-form-category').value = p.category || 'Traktor & Mesin';
      document.getElementById('prod-form-title').value = p.productTitle || '';
      document.getElementById('prod-form-brand').value = p.brand || '';
      document.getElementById('prod-form-price').value = p.itemPrice ?? '';
      document.getElementById('prod-form-original-price').value = p.originalPrice ?? '';
      document.getElementById('prod-form-stock-qty').value = p.stockQuantity ?? 0;
      document.getElementById('prod-form-stock-status').value = p.stockStatus || 'in_stock';
      document.getElementById('prod-form-image').value = p.imageUrl || '';
      document.getElementById('prod-form-description').value = p.productDescription || '';
      document.getElementById('prod-form-tags').value = (p.tags || []).join(', ');
      document.getElementById('prod-form-featured').checked = Boolean(p.isFeatured);
    } else {
      title.textContent = 'Tambah Produk Baru ke Katalog';
      document.getElementById('prod-form-id').value = '';
      document.getElementById('prod-form-sku').value = `AGF-${Math.floor(Math.random() * 9000) + 1000}`;
    }

    this.refreshIcons();
  }

  closeProductFormModal() {
    this.setModalVisible('product-form-modal', false);
  }

  async handleProductFormSubmit(event) {
    event.preventDefault();
    const btn = document.getElementById('prod-form-submit-btn');
    const editId = document.getElementById('prod-form-id').value;

    const sku = document.getElementById('prod-form-sku').value.trim();
    const category = document.getElementById('prod-form-category').value;
    const productTitle = document.getElementById('prod-form-title').value.trim();
    const brand = document.getElementById('prod-form-brand').value.trim();
    const itemPrice = parseFloat(document.getElementById('prod-form-price').value);
    const originalPriceVal = document.getElementById('prod-form-original-price').value.trim();
    const originalPrice = originalPriceVal ? parseFloat(originalPriceVal) : (editId ? null : undefined);
    const stockQtyRaw = parseInt(document.getElementById('prod-form-stock-qty').value, 10);
    const stockQuantity = Number.isNaN(stockQtyRaw) ? 0 : stockQtyRaw;
    const stockStatus = document.getElementById('prod-form-stock-status').value;
    const imageUrl = document.getElementById('prod-form-image').value.trim() || 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?w=700&h=480&fit=crop';
    const productDescription = document.getElementById('prod-form-description').value.trim();
    const tagsRaw = document.getElementById('prod-form-tags').value.trim();
    const tags = tagsRaw ? tagsRaw.split(',').map(t => t.trim()).filter(Boolean) : [];
    const isFeatured = document.getElementById('prod-form-featured').checked;

    if (Number.isNaN(itemPrice) || itemPrice < 0) {
      this.showToast('Harga jual wajib berupa angka valid (>= 0).', 'warning');
      return;
    }

    const payload = {
      sku,
      category,
      productTitle,
      brand,
      itemPrice,
      originalPrice,
      stockQuantity,
      stockStatus,
      imageUrl,
      productDescription,
      tags,
      isFeatured
    };

    const originalContent = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Menyimpan...</span>`;
    this.refreshIcons();

    try {
      if (editId) {
        await AgroAPI.products.update(editId, payload);
        this.showToast('Produk berhasil diperbarui!', 'success');
      } else {
        await AgroAPI.products.create(payload);
        this.showToast('Produk baru berhasil ditambahkan ke katalog!', 'success');
      }
      this.closeProductFormModal();
      await this.loadAdminData();
      await this.loadCatalogProducts();
    } catch (err) {
      this.showToast(`Gagal menyimpan produk: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = originalContent;
      this.refreshIcons();
    }
  }

  async handleDeleteProduct(id, title = '') {
    const found = this.adminData.products.find(p => p.id === id || p._id === id);
    const displayTitle = title || found?.productTitle || id;
    if (!confirm(`Apakah Anda yakin ingin menghapus produk "${displayTitle}" dari katalog AgroForge?`)) {
      return;
    }

    try {
      await AgroAPI.products.remove(id);
      this.showToast('Produk berhasil dihapus.', 'success');
      await this.loadAdminData();
      await this.loadCatalogProducts();
    } catch (err) {
      this.showToast(`Gagal menghapus produk: ${err.message}`, 'error');
    }
  }

  // --- Admin Orders Management (Update Status) ---

  renderAdminOrdersTable(orders) {
    const tbody = document.getElementById('admin-orders-table-body');
    if (!tbody) return;

    if (!orders || orders.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Belum ada pesanan masuk.</td></tr>`;
      return;
    }

    tbody.innerHTML = orders.map(ord => {
      const ordId = this.escapeHtml(ord.orderId || ord._id);
      return `
        <tr class="hover:bg-slate-50/70 transition-colors">
          <td class="py-3 px-4">
            <span class="font-mono font-bold text-slate-800">${this.escapeHtml(ord.orderId)}</span>
            <p class="text-[11px] text-slate-400">${this.escapeHtml(this.formatDate(ord.orderDate || ord.createdAt))}</p>
          </td>
          <td class="py-3 px-4">
            <p class="font-bold text-slate-900">${this.escapeHtml(ord.shippingAddress?.fullName || 'Pembeli')}</p>
            <p class="text-[11px] text-slate-400">${this.escapeHtml(ord.shippingAddress?.city)}, ${this.escapeHtml(ord.shippingAddress?.state)}</p>
          </td>
          <td class="py-3 px-4">
            <span class="font-semibold text-slate-700">${(ord.items || []).length} jenis unit</span>
          </td>
          <td class="py-3 px-4 font-bold text-emerald-700">${this.formatCurrency(ord.totalAmount)}</td>
          <td class="py-3 px-4 font-mono text-[11px] text-slate-600">
            ${this.escapeHtml(ord.trackingNumber || '-')}<br>
            <span class="text-slate-400">Est: ${this.escapeHtml(ord.estimatedDelivery || '-')}</span>
          </td>
          <td class="py-3 px-4">
            <select onchange="window.AgroApp.handleOrderStatusChange('${ordId}', this.value)" 
                    class="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:outline-none focus:border-emerald-500">
              <option value="processing" ${ord.orderStatus === 'processing' ? 'selected' : ''}>Diproses (processing)</option>
              <option value="confirmed" ${ord.orderStatus === 'confirmed' ? 'selected' : ''}>Dikonfirmasi (confirmed)</option>
              <option value="shipped" ${ord.orderStatus === 'shipped' ? 'selected' : ''}>Dikirim (shipped)</option>
              <option value="out_for_delivery" ${ord.orderStatus === 'out_for_delivery' ? 'selected' : ''}>Menuju Lokasi (out_for_delivery)</option>
              <option value="delivered" ${ord.orderStatus === 'delivered' ? 'selected' : ''}>Diterima (delivered)</option>
            </select>
          </td>
        </tr>
      `;
    }).join('');

    this.refreshIcons();
  }

  async handleOrderStatusChange(orderId, newStatus) {
    try {
      await AgroAPI.orders.updateStatus(orderId, newStatus);
      this.showToast(`Status pesanan ${orderId} diubah menjadi "${newStatus}".`, 'success');
    } catch (err) {
      this.showToast(`Gagal update status pesanan: ${err.message}`, 'error');
      await this.loadAdminData();
    }
  }

  // --- Admin Complaints & Resolving ---

  renderAdminComplaintsTable(complaints) {
    const tbody = document.getElementById('admin-complaints-table-body');
    if (!tbody) return;

    if (!complaints || complaints.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">Tidak ada komplain pengguna.</td></tr>`;
      return;
    }

    tbody.innerHTML = complaints.map(c => {
      const isResolved = c.status === 'resolved';
      const isInvestigating = c.status === 'investigating';
      const compId = this.escapeHtml(c.complaintId || c._id);

      let statusLabel = 'Pending';
      let statusClass = 'bg-amber-100 text-amber-800';
      if (isResolved) {
        statusLabel = 'Terselesaikan (Resolved)';
        statusClass = 'bg-emerald-100 text-emerald-800';
      } else if (isInvestigating) {
        statusLabel = 'Dalam Investigasi';
        statusClass = 'bg-blue-100 text-blue-800';
      }

      return `
        <tr class="hover:bg-slate-50/70 transition-colors">
          <td class="py-3 px-4 font-mono font-bold text-slate-800">${this.escapeHtml(c.complaintId || 'C-XXX')}</td>
          <td class="py-3 px-4 font-bold text-slate-900">${this.escapeHtml(c.user)}</td>
          <td class="py-3 px-4 max-w-xs text-slate-600 line-clamp-2">${this.escapeHtml(c.issue)}</td>
          <td class="py-3 px-4 text-slate-400 text-[11px]">${this.escapeHtml(c.date || '-')}</td>
          <td class="py-3 px-4">
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${statusClass}">
              ${statusLabel}
            </span>
          </td>
          <td class="py-3 px-4 text-right">
            ${!isResolved ? `
              <button type="button" onclick="window.AgroApp.handleResolveComplaint('${compId}')" class="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors flex items-center gap-1 ml-auto">
                <i data-lucide="check" class="w-3.5 h-3.5"></i>
                <span>Selesaikan</span>
              </button>
            ` : `<span class="text-xs text-emerald-600 font-bold flex items-center justify-end gap-1"><i data-lucide="check-check" class="w-4 h-4"></i> Selesai</span>`}
          </td>
        </tr>
      `;
    }).join('');

    this.refreshIcons();
  }

  async handleResolveComplaint(id) {
    try {
      await AgroAPI.admin.resolveComplaint(id);
      const localItem = this.userComplaintsHistory.find(c => c.complaintId === id || c._id === id);
      if (localItem) {
        localItem.status = 'resolved';
        localStorage.setItem('agroforge_user_complaints', JSON.stringify(this.userComplaintsHistory));
        this.renderUserComplaintsHistory();
      }
      this.showToast(`Komplain ${id} ditandai terselesaikan.`, 'success');
      await this.loadAdminData();
    } catch (err) {
      this.showToast(`Gagal menyelesaikan komplain: ${err.message}`, 'error');
    }
  }

  // --- Admin Sellers List ---

  renderAdminSellersTable(sellers) {
    const tbody = document.getElementById('admin-sellers-table-body');
    if (!tbody) return;

    if (!sellers || sellers.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-slate-400">Belum ada mitra penjual terdaftar.</td></tr>`;
      return;
    }

    tbody.innerHTML = sellers.map(s => {
      return `
        <tr class="hover:bg-slate-50/70 transition-colors">
          <td class="py-3 px-4 font-mono font-bold text-slate-800">${this.escapeHtml(s.id || 'S-XXX')}</td>
          <td class="py-3 px-4 font-bold text-slate-900">${this.escapeHtml(s.name)}</td>
          <td class="py-3 px-4 text-slate-600">${this.escapeHtml(s.email)}</td>
          <td class="py-3 px-4">
            <div class="flex items-center gap-1 text-amber-600 font-bold">
              <i data-lucide="star" class="w-3.5 h-3.5 fill-amber-400"></i>
              <span>${s.rating ?? 4.8}</span>
            </div>
          </td>
          <td class="py-3 px-4">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
              Aktif & Terverifikasi
            </span>
          </td>
        </tr>
      `;
    }).join('');

    this.refreshIcons();
  }
}

// Inisialisasi Aplikasi Saat DOM Selesai Dimuat
document.addEventListener('DOMContentLoaded', () => {
  window.AgroApp = new AgroApplication();
});
