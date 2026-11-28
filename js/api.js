import {
  API_BASE_URL,
  AUTH_TOKEN_STORAGE_KEY,
} from "./config.js";

export { API_BASE_URL, AUTH_TOKEN_STORAGE_KEY };

export function getAuthenticatedToken() {
  return localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
}

export function setAuthenticatedToken(tokenValue) {
  if (tokenValue) {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, tokenValue);
    return;
  }
  localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
}

export async function apiFetch(
  relativePath,
  { method = "GET", body, useAuthentication = false } = {},
) {
  const requestHeaders = { Accept: "application/json" };

  if (body !== undefined) {
    requestHeaders["Content-Type"] = "application/json";
  }

  if (useAuthentication) {
    const authenticatedToken = getAuthenticatedToken();
    if (authenticatedToken) {
      requestHeaders.Authorization = `Bearer ${authenticatedToken}`;
    }
  }

  const response = await fetch(`${API_BASE_URL}${relativePath}`, {
    method,
    headers: requestHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let responsePayload = {};
  try {
    responsePayload = await response.json();
  } catch {
    responsePayload = {};
  }

  if (!response.ok) {
    const apiError = new Error(
      responsePayload.message ?? `Request failed (${response.status})`,
    );
    apiError.statusCode = response.status;
    apiError.code = responsePayload.error;
    apiError.issues = responsePayload.issues;
    apiError.name = "ApiError";
    throw apiError;
  }

  return responsePayload;
}

export async function fetchCatalogProducts({ category, maxPrice } = {}) {
  const queryParameters = new URLSearchParams();
  if (category) {
    queryParameters.set("category", category);
  }
  if (maxPrice !== undefined && maxPrice > 0) {
    queryParameters.set("maxPrice", String(maxPrice));
  }
  const queryString = queryParameters.toString();
  const requestPath = queryString
    ? `/products?${queryString}`
    : "/products";
  return apiFetch(requestPath);
}

export async function fetchDeliveryAreas() {
  return apiFetch("/areas");
}

export async function registerUser(registerBody) {
  return apiFetch("/auth/register", {
    method: "POST",
    body: registerBody,
  });
}

export async function loginUser(loginBody) {
  return apiFetch("/auth/login", {
    method: "POST",
    body: loginBody,
  });
}

export function clearAuthenticatedSession() {
  setAuthenticatedToken(null);
}

export async function fetchCurrentUser() {
  return apiFetch("/auth/me", { useAuthentication: true });
}

/**
 * Maps shop UI delivery values to POST /orders body (shipping → delivery).
 */
export function buildCreateOrderBody({
  cartLines,
  deliveryModeUi,
  idArea,
  address,
  guestEmail,
  isAuthenticated,
}) {
  const deliveryMode =
    deliveryModeUi === "shipping" ? "delivery" : "pickup";

  const orderBody = {
    items: cartLines.map((line) => ({
      product_id: line.productId,
      qty: line.quantity,
    })),
    delivery_mode: deliveryMode,
  };

  if (deliveryMode === "delivery") {
    orderBody.id_area = idArea;
    orderBody.address = address.trim();
  }

  if (!isAuthenticated) {
    orderBody.guest_email = guestEmail.trim();
  }

  return orderBody;
}

export async function createOrder(orderBody) {
  const sendBearerToken = Boolean(getAuthenticatedToken());
  return apiFetch("/orders", {
    method: "POST",
    body: orderBody,
    useAuthentication: sendBearerToken,
  });
}

export async function createCheckoutSession(orderId) {
  const sendBearerToken = Boolean(getAuthenticatedToken());
  return apiFetch(`/orders/${orderId}/checkout-session`, {
    method: "POST",
    useAuthentication: sendBearerToken,
  });
}

export async function fetchMyOrders(limit = 15) {
  const requestPath =
    limit !== undefined
      ? `/orders?limit=${encodeURIComponent(String(limit))}`
      : "/orders";
  return apiFetch(requestPath, { useAuthentication: true });
}

export async function updateMyProfile(profileBody) {
  return apiFetch("/users/me", {
    method: "PATCH",
    body: profileBody,
    useAuthentication: true,
  });
}

export async function fetchOrderById(orderId, { guestEmail } = {}) {
  let requestPath = `/orders/${orderId}`;
  if (guestEmail) {
    requestPath += `?guest_email=${encodeURIComponent(guestEmail)}`;
  }
  return apiFetch(requestPath, {
    useAuthentication: Boolean(getAuthenticatedToken()),
  });
}