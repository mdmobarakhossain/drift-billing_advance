// frontend/js/auth.js - Client authentication manager
import { apiLogin, apiLogout, apiGetMe } from "./store.js";

class AuthManager {
  constructor() {
    this.user = null;
    this.isAuthenticated = false;
  }

  /**
   * Check if user currently has a valid authenticated session
   */
  async checkAuth() {
    try {
      const res = await apiGetMe();
      if (res?.success && res.data) {
        this.user = res.data;
        this.isAuthenticated = true;
        return this.user;
      }
      this.user = null;
      this.isAuthenticated = false;
      return null;
    } catch {
      this.user = null;
      this.isAuthenticated = false;
      return null;
    }
  }

  /**
   * Authenticate with User ID and Password
   */
  async login(username, password) {
    const res = await apiLogin(username, password);
    if (res?.success && res.data) {
      this.user = res.data;
      this.isAuthenticated = true;
      return res.data;
    }
    throw new Error(res?.message || "Login failed");
  }

  /**
   * Invalidate session and clear auth state
   */
  async logout() {
    try {
      await apiLogout();
    } finally {
      this.user = null;
      this.isAuthenticated = false;
    }
  }
}

export const auth = new AuthManager();
export default auth;

