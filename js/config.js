function resolveApiBaseUrl() {
  const hostname = window.location.hostname;
  const isLocalDevelopment =
    hostname === "localhost" || hostname === "127.0.0.1";

  if (isLocalDevelopment) {
    return "http://127.0.0.1:4000";
  }

  return "https://lamiga-api.onrender.com";
}

export const API_BASE_URL = resolveApiBaseUrl();
export const AUTH_TOKEN_STORAGE_KEY = "laMigaAuthToken";
export const CART_STORAGE_KEY = "panaderia_mvp_v1";
/** Guest checkout email for `GET /orders/:id` on order-success (sessionStorage). */
export const LAST_GUEST_EMAIL_STORAGE_KEY = "laMigaLastGuestEmail";