/**
 * AgroForge - API Service Layer
 * Menyediakan fungsi komunikasi terpusat dengan backend Express.js RESTful API.
 * Menangani header 'Authorization: Bearer <token>' secara otomatis untuk setiap request yang terautentikasi.
 */

const API_CONFIG = {
  // Alamat backend default sesuai konfigurasi backend/app.js (PORT 5000)
  DEFAULT_BASE_URL: 'http://localhost:5000',

  getBaseUrl() {
    return localStorage.getItem('agroforge_api_url') || (window.location.origin.startsWith('http') ? window.location.origin : this.DEFAULT_BASE_URL);
  },

  setBaseUrl(url) {
    if (!url) return;
    const cleanUrl = url.trim().replace(/\/+$/, '');
    localStorage.setItem('agroforge_api_url', cleanUrl);
  },

  resetBaseUrl() {
    localStorage.removeItem('agroforge_api_url');
  }
};

/**
 * Mengambil token JWT dari localStorage
 */
function getAuthToken() {
  return localStorage.getItem('agroforge_token');
}

/**
 * Menyimpan token JWT dan data user ke localStorage
 */
function setAuthData(token, user) {
  if (token) localStorage.setItem('agroforge_token', token);
  if (user) localStorage.setItem('agroforge_user', JSON.stringify(user));
}

/**
 * Menghapus token dan data user saat logout
 */
function clearAuthData() {
  localStorage.removeItem('agroforge_token');
  localStorage.removeItem('agroforge_user');
}

/**
 * Helper generic fetch dengan proteksi token dan standarisasi penanganan error
 */
async function fetchApi(endpoint, options = {}) {
  const baseUrl = API_CONFIG.getBaseUrl();
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  const token = getAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const config = {
    ...options,
    headers
  };

  try {
    const response = await fetch(url, config);
    let data = null;

    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      data = await response.json();
    } else {
      const text = await response.text();
      try {
        data = JSON.parse(text);
      } catch {
        data = { message: text || response.statusText };
      }
    }

    if (!response.ok) {
      // Jika token kedaluwarsa atau invalid (401), dan request menggunakan token
      if (response.status === 401 && token) {
        console.warn('Sesi login telah kedaluwarsa atau tidak valid.');
      }
      const errorMsg = data?.message || data?.error || `Request gagal dengan kode ${response.status}`;
      const error = new Error(errorMsg);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  } catch (err) {
    if (err.name === 'TypeError') {
      const networkError = new Error(
        `Tidak dapat terhubung ke Backend Server di ${baseUrl}. Pastikan backend sudah dijalankan!`
      );
      networkError.status = 0;
      throw networkError;
    }
    throw err;
  }
}

// ==========================================
// 1. AUTENTIKASI API (authRoutes)
// ==========================================
const authAPI = {
  /**
   * Registrasi akun baru (pembeli atau penjual)
   * POST /auth/register
   */
  async register(payload) {
    return await fetchApi('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  /**
   * Login pengguna & dapatkan Bearer Token
   * POST /auth/login
   */
  async login(email, password) {
    return await fetchApi('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
  },

  /**
   * Cek data user aktif via token
   * GET /auth/me (Protected)
   */
  async getMe() {
    return await fetchApi('/auth/me');
  }
};

// ==========================================
// 2. KATALOG PRODUK API (productRoutes)
// ==========================================
const productsAPI = {
  /**
   * Mendapatkan daftar produk dengan filter, search, & sorting
   * GET /products
   */
  async getAll(queryParams = {}) {
    const params = new URLSearchParams();
    Object.entries(queryParams).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        params.append(key, val);
      }
    });

    const queryString = params.toString();
    const endpoint = queryString ? `/products?${queryString}` : '/products';
    return await fetchApi(endpoint);
  },

  /**
   * Mendapatkan detail 1 produk berdasarkan ID / SKU
   * GET /products/:id
   */
  async getById(id) {
    return await fetchApi(`/products/${encodeURIComponent(id)}`);
  },

  /**
   * Tambah produk baru (Penjual / Admin)
   * POST /products (Protected)
   */
  async create(productData) {
    return await fetchApi('/products', {
      method: 'POST',
      body: JSON.stringify(productData)
    });
  },

  /**
   * Update data produk (Penjual / Admin)
   * PUT /products/:id (Protected)
   */
  async update(id, productData) {
    return await fetchApi(`/products/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(productData)
    });
  },

  /**
   * Hapus produk dari katalog (Penjual / Admin)
   * DELETE /products/:id (Protected)
   */
  async remove(id) {
    return await fetchApi(`/products/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  }
};

// ==========================================
// 3. PESANAN & CHECKOUT API (orderRoutes)
// ==========================================
const ordersAPI = {
  /**
   * Mendapatkan riwayat pesanan (Pembeli: milik sendiri, Admin/Penjual: seluruh pesanan)
   * GET /orders (Protected)
   */
  async getAll() {
    return await fetchApi('/orders');
  },

  /**
   * Mendapatkan detail pesanan berdasarkan ID
   * GET /orders/:id (Protected)
   */
  async getById(id) {
    return await fetchApi(`/orders/${encodeURIComponent(id)}`);
  },

  /**
   * Membuat pesanan baru saat checkout
   * POST /orders (Protected)
   */
  async create(orderData) {
    return await fetchApi('/orders', {
      method: 'POST',
      body: JSON.stringify(orderData)
    });
  },

  /**
   * Update status tahapan pesanan (Penjual / Admin)
   * PUT /orders/:id/status (Protected)
   */
  async updateStatus(id, orderStatus) {
    return await fetchApi(`/orders/${encodeURIComponent(id)}/status`, {
      method: 'PUT',
      body: JSON.stringify({ orderStatus })
    });
  }
};

// ==========================================
// 4. ADMIN & MONITORING API (adminRoutes)
// ==========================================
const adminAPI = {
  /**
   * Mendapatkan statistik sistem & ringkasan operasional
   * GET /admin/stats (Protected: Admin)
   */
  async getStats() {
    return await fetchApi('/admin/stats');
  },

  /**
   * Mendapatkan daftar seluruh komplain pengguna
   * GET /admin/complaints (Protected: Admin)
   */
  async getComplaints() {
    return await fetchApi('/admin/complaints');
  },

  /**
   * Mengirim tiket komplain baru
   * POST /admin/complaints (Publik / User)
   */
  async createComplaint(payload) {
    return await fetchApi('/admin/complaints', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  /**
   * Menandai komplain telah terselesaikan
   * PUT /admin/complaints/:id/resolve (Protected: Admin)
   */
  async resolveComplaint(id) {
    return await fetchApi(`/admin/complaints/${encodeURIComponent(id)}/resolve`, {
      method: 'PUT'
    });
  },

  /**
   * Mendapatkan daftar mitra penjual terdaftar
   * GET /admin/sellers (Protected: Admin)
   */
  async getSellers() {
    return await fetchApi('/admin/sellers');
  }
};

// Expose secara global ke window untuk kemudahan modular script
window.AgroAPI = {
  CONFIG: API_CONFIG,
  getAuthToken,
  setAuthData,
  clearAuthData,
  fetchApi,
  auth: authAPI,
  products: productsAPI,
  orders: ordersAPI,
  admin: adminAPI,
};
