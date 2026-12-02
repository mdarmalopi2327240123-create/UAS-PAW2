/**
 * AgroForge - Authentication Management
 * Mengelola state pengguna, sesi login/register, token JWT, dan pengalihan peran (Admin vs Penjual vs Pembeli).
 */

const DEMO_ACCOUNTS = {
  admin: {
    email: 'admin@agroforge.com',
    password: 'admin2024',
    role: 'admin',
    name: 'Sarah Chen'
  },
  penjual: {
    email: 'seller@agroforge.com',
    password: 'seller2024',
    role: 'penjual',
    name: 'AgroForge Central Store'
  },
  pembeli: {
    email: 'marcus@tillmanfarm.com',
    password: 'farm2024',
    role: 'pembeli',
    name: 'Marcus Tillman'
  }
};

class AuthManager {
  constructor() {
    this.user = null;
    this.token = null;
    this.init();
  }

  init() {
    this.token = AgroAPI.getAuthToken();
    const storedUser = localStorage.getItem('agroforge_user');
    if (storedUser) {
      try {
        this.user = JSON.parse(storedUser);
      } catch {
        this.user = null;
      }
    }
  }

  isAuthenticated() {
    return Boolean(this.token && this.user);
  }

  getUser() {
    return this.user;
  }

  getRole() {
    return this.user ? this.user.role : 'guest';
  }

  isAdmin() {
    return this.user && this.user.role === 'admin';
  }

  isSeller() {
    return this.user && (this.user.role === 'penjual' || this.user.role === 'admin');
  }

  isBuyer() {
    return this.user && this.user.role === 'pembeli';
  }

  /**
   * Verifikasi token ke backend via GET /auth/me
   */
  async verifySession() {
    if (!this.token) return null;
    try {
      const userData = await AgroAPI.auth.getMe();
      this.user = {
        id: userData.id,
        name: userData.name,
        email: userData.email,
        role: userData.role,
        farmName: userData.farmName
      };
      localStorage.setItem('agroforge_user', JSON.stringify(this.user));
      this.notifyStateChange();
      return this.user;
    } catch (err) {
      console.warn('Verifikasi sesi gagal:', err.message);
      // Hapus sesi hanya jika token ditolak/tidak valid atau user tidak ditemukan (bukan saat jaringan terputus)
      if (err.status === 401 || err.status === 403 || err.status === 404) {
        this.logout(false);
        return null;
      }
      return this.user;
    }
  }

  /**
   * Login pengguna
   */
  async login(email, password) {
    const res = await AgroAPI.auth.login(email, password);
    this.token = res.token;
    this.user = res.user;
    AgroAPI.setAuthData(res.token, res.user);
    this.notifyStateChange();
    return res;
  }

  /**
   * Registrasi akun pengguna baru
   */
  async register(data) {
    const res = await AgroAPI.auth.register(data);
    this.token = res.token;
    this.user = res.user;
    AgroAPI.setAuthData(res.token, res.user);
    this.notifyStateChange();
    return res;
  }

  /**
   * Logout pengguna
   */
  logout(shouldNotify = true) {
    this.token = null;
    this.user = null;
    AgroAPI.clearAuthData();
    if (shouldNotify) {
      this.notifyStateChange();
    }
  }

  /**
   * Broadcast perubahan state auth ke komponen UI
   */
  notifyStateChange() {
    window.dispatchEvent(new CustomEvent('auth:change', {
      detail: {
        isAuthenticated: this.isAuthenticated(),
        user: this.user,
        role: this.getRole()
      }
    }));
  }
}

window.AgroAuth = new AuthManager();
window.DEMO_ACCOUNTS = DEMO_ACCOUNTS;
