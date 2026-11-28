/* MVP académico. Catálogo, POST /orders y redirect a Stripe Checkout. */
import {
  CART_STORAGE_KEY,
  LAST_GUEST_EMAIL_STORAGE_KEY,
} from "./config.js";
import {
  buildCreateOrderBody,
  clearAuthenticatedSession,
  createCheckoutSession,
  createOrder,
  fetchCatalogProducts,
  fetchCurrentUser,
  fetchDeliveryAreas,
  fetchMyOrders,
  getAuthenticatedToken,
  updateMyProfile,
} from "./api.js";
import { resolveApiErrorMessageSpanish } from "./apiErrorPresentation.js";
import { enrichCatalogProduct } from "./catalogPresentation.js";
import { clearFormAlert, showFormAlert } from "./formAlerts.js";

// --- Catálogo en memoria (API) ---

let catalogProducts = [];
/** All products loaded from API (unfiltered); cart uses this, not the filtered grid. */
const catalogProductsById = new Map();
let deliveryAreas = [];
let cartStockSyncInFlight = false;
let orderSubmitInFlight = false;

const STORAGE_KEY = CART_STORAGE_KEY;

const query = (selector) => document.querySelector(selector);
const formatCLP = (amount) =>
  new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(amount);
const DEFAULT_STATE = {
  cart: {},
  profile: { name: "", address: "" },
  guestEmail: "",
};

let orderHistoryFromApi = [];

let authenticatedUser = null;

// --- Estado y persistencia ---

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== "object")
      return structuredClone(DEFAULT_STATE);
    return {
      cart: saved.cart && typeof saved.cart === "object" ? saved.cart : {},
      profile:
        saved.profile && typeof saved.profile === "object"
          ? saved.profile
          : { name: "", address: "" },
      guestEmail:
        typeof saved.guestEmail === "string" ? saved.guestEmail : "",
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}
let state = loadState();
let toastTimer;
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    showToast("No fue posible guardar la información en el navegador.");
  }
}

// --- Reglas de dominio (producto, inventario, carrito) ---

function findProductById(productId) {
  const normalizedProductId = Number(productId);
  return catalogProductsById.get(normalizedProductId);
}

function mergeCatalogRowsIntoProductCache(productRows) {
  for (const row of productRows) {
    const enrichedProduct = enrichCatalogProduct(row);
    catalogProductsById.set(enrichedProduct.id, enrichedProduct);
  }
}

function syncDisplayedCatalogStockFromCache() {
  for (const product of catalogProducts) {
    const cachedProduct = catalogProductsById.get(product.id);
    if (cachedProduct) {
      product.stock = cachedProduct.stock;
      product.price = cachedProduct.price;
    }
  }
}

function listCartProductsWithQuantity() {
  const productsInCart = [];
  for (const productId of Object.keys(state.cart)) {
    const product = findProductById(productId);
    if (product && cartQuantity(product.id) > 0) {
      productsInCart.push(product);
    }
  }
  return productsInCart;
}
function available(product) {
  if (!product) {
    return 0;
  }
  return Math.max(0, product.stock);
}
function cartQuantity(productId) {
  const stored = Number(state.cart[productId]);
  return Number.isInteger(stored) && stored > 0
    ? Math.min(stored, available(findProductById(productId)))
    : 0;
}
function sanitizeCart() {
  for (const productId of Object.keys(state.cart)) {
    const product = findProductById(productId);
    if (!product) {
      delete state.cart[productId];
      continue;
    }
    const quantity = cartQuantity(productId);
    if (quantity === 0) delete state.cart[productId];
    else state.cart[productId] = quantity;
  }
}

// --- Utilidades de interfaz ---

function syncProfileFromAuthenticatedUser(user) {
  state.profile = {
    name: user?.name ?? "",
    address: user?.address ?? "",
  };
  save();
}

function clearCartBecauseSessionEnded() {
  state.cart = {};
  save();
  renderCart();
  renderProducts();
  if (!query("#cart-panel").hidden) {
    closeCart();
  }
}

function endAuthenticatedSession({ notifyUser = true } = {}) {
  clearAuthenticatedSession();
  authenticatedUser = null;
  orderHistoryFromApi = [];
  clearCartBecauseSessionEnded();
  syncDeliveryFieldsForSession();
  renderAuthNavigation();
  renderAccount();
  if (notifyUser) {
    showToast("Sesión cerrada. El carrito se vació.");
  }
}

async function restoreAuthenticatedSession() {
  if (!getAuthenticatedToken()) {
    authenticatedUser = null;
    return;
  }

  try {
    const currentUserResponse = await fetchCurrentUser();
    authenticatedUser = currentUserResponse.user;
    syncProfileFromAuthenticatedUser(authenticatedUser);
  } catch (error) {
    if (error.statusCode === 401) {
      endAuthenticatedSession({ notifyUser: false });
      showToast(resolveApiErrorMessageSpanish(error));
      return;
    }
    authenticatedUser = null;
    showToast(resolveApiErrorMessageSpanish(error));
  }
}

function renderAuthNavigation() {
  const authNavigationHost = query("#auth-nav");
  if (!authNavigationHost) {
    return;
  }
  authNavigationHost.replaceChildren();

  if (authenticatedUser && getAuthenticatedToken()) {
    const sessionLabel = makeElement(
      "span",
      "nav-session",
      authenticatedUser.name || authenticatedUser.email,
    );
    sessionLabel.title = authenticatedUser.email;

    const logoutButton = makeElement("button", "button button-outline", "Salir");
    logoutButton.type = "button";
    logoutButton.addEventListener("click", () => {
      endAuthenticatedSession();
    });
    authNavigationHost.append(sessionLabel, logoutButton);
    return;
  }

  const loginLink = makeElement("a", "", "Ingresar");
  loginLink.href = "login.html";
  authNavigationHost.append(loginLink);
}

function showToast(message) {
  const node = query("#toast");
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.hidden = true;
  }, 3500);
}
function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function buildProductCard(product) {
  const card = makeElement("article", "product-card");
  const picture = makeElement("div", "product-picture", product.icon);
  picture.setAttribute("aria-hidden", "true");
  const details = makeElement("div", "product-details");
  details.append(
    makeElement("span", "category", product.category),
    makeElement("h3", "", product.name),
    makeElement("p", "", product.description),
  );
  const bottom = makeElement("div", "product-bottom");
  const priceBox = makeElement("div");
  priceBox.append(
    makeElement("div", "price", formatCLP(product.price)),
    makeElement("div", "stock", `Disponibles: ${available(product)}`),
  );
  const addButton = makeElement(
    "button",
    "button button-primary",
    available(product) === 0 ? "Agotado" : "Agregar +",
  );
  addButton.type = "button";
  addButton.disabled = available(product) === 0;
  addButton.setAttribute("aria-label", `Agregar ${product.name} al carrito`);
  addButton.addEventListener("click", () => addToCart(product.id));
  bottom.append(priceBox, addButton);
  details.append(bottom);
  card.append(picture, details);
  return card;
}

function buildCartLine(product) {
  const quantity = cartQuantity(product.id);
  const line = makeElement("div", "cart-line");
  line.append(
    makeElement("div", "cart-title", product.name),
    makeElement(
      "div",
      "cart-meta",
      `${formatCLP(product.price)} por unidad · Subtotal: ${formatCLP(product.price * quantity)}`,
    ),
  );
  const controls = makeElement("div", "cart-controls");
  const quantityGroup = makeElement("div", "qty-group");
  const minusButton = makeElement("button", "qty-button", "−");
  minusButton.type = "button";
  minusButton.setAttribute(
    "aria-label",
    `Quitar una unidad de ${product.name}`,
  );
  minusButton.addEventListener("click", () => changeQuantity(product.id, -1));
  const plusButton = makeElement("button", "qty-button", "+");
  plusButton.type = "button";
  plusButton.setAttribute(
    "aria-label",
    `Agregar una unidad de ${product.name}`,
  );
  plusButton.disabled = quantity >= available(product);
  plusButton.addEventListener("click", () => changeQuantity(product.id, 1));
  quantityGroup.append(
    minusButton,
    makeElement("span", "", String(quantity)),
    plusButton,
  );
  const removeButton = makeElement("button", "remove-button", "Eliminar");
  removeButton.type = "button";
  removeButton.addEventListener("click", () => {
    delete state.cart[product.id];
    save();
    renderCart();
  });
  controls.append(quantityGroup, removeButton);
  line.append(controls);
  return line;
}

// --- Catálogo ---

function readCatalogFilters() {
  const categoryValue = query("#filter-category").value;
  const maxPriceValue = Number(query("#filter-price").value);
  return {
    category: categoryValue === "todas" ? undefined : categoryValue,
    maxPrice: maxPriceValue > 0 ? maxPriceValue : undefined,
  };
}

function findDeliveryAreaById(areaId) {
  const normalizedAreaId = Number(areaId);
  return deliveryAreas.find((area) => area.id === normalizedAreaId);
}

function populateDeliveryZoneSelect() {
  const zoneSelect = query("#delivery-zone");
  const previousAreaId = zoneSelect.value;
  zoneSelect.replaceChildren();

  const placeholderOption = makeElement("option", "", "Selecciona una zona");
  placeholderOption.value = "";
  zoneSelect.append(placeholderOption);

  for (const deliveryArea of deliveryAreas) {
    const zoneOption = makeElement(
      "option",
      "",
      `${deliveryArea.name} — ${formatCLP(deliveryArea.fee)}`,
    );
    zoneOption.value = String(deliveryArea.id);
    zoneSelect.append(zoneOption);
  }

  if (deliveryAreas.some((area) => String(area.id) === previousAreaId)) {
    zoneSelect.value = previousAreaId;
  }
}

async function syncCatalogProductCacheFromApi() {
  const catalogResponse = await fetchCatalogProducts();
  mergeCatalogRowsIntoProductCache(catalogResponse.products);
}

async function refreshCartStockFromApi() {
  if (!Object.keys(state.cart).length) {
    return;
  }

  await syncCatalogProductCacheFromApi();
  syncDisplayedCatalogStockFromCache();
  sanitizeCart();
  save();
  renderCart();
}

function syncDeliveryFieldsForSession() {
  const guestCheckoutFields = query("#guest-checkout-fields");
  const isLoggedIn = Boolean(authenticatedUser);
  guestCheckoutFields.hidden = isLoggedIn;

  if (!isLoggedIn) {
    query("#guest-email").value = state.guestEmail;
  }

  const savedAddress =
    state.profile.address?.trim() ||
    authenticatedUser?.address?.trim() ||
    "";
  if (savedAddress) {
    query("#delivery-address").value = savedAddress;
  }
}

async function reloadCatalogFromApi() {
  const filters = readCatalogFilters();
  const catalogResponse = await fetchCatalogProducts(filters);
  catalogProducts = catalogResponse.products.map(enrichCatalogProduct);
  mergeCatalogRowsIntoProductCache(catalogResponse.products);
  syncDisplayedCatalogStockFromCache();
  sanitizeCart();
  save();
  renderProducts();
  renderCart();
}

async function loadDeliveryAreasFromApi() {
  const areasResponse = await fetchDeliveryAreas();
  deliveryAreas = areasResponse.areas;
  populateDeliveryZoneSelect();
}

function renderProducts() {
  query("#product-count").textContent = `${catalogProducts.length} producto(s)`;
  const grid = query("#product-grid");
  grid.replaceChildren();
  if (!catalogProducts.length) {
    grid.append(
      makeElement(
        "p",
        "empty",
        "No se encontraron productos con esos filtros.",
      ),
    );
    return;
  }
  for (const product of catalogProducts) {
    grid.append(buildProductCard(product));
  }
}

// --- Carrito: acciones ---

function addToCart(productId) {
  const product = findProductById(productId);
  if (!product) return;
  if (cartQuantity(productId) >= available(product)) {
    showToast(`No queda más stock disponible de ${product.name}.`);
    return;
  }
  state.cart[productId] = cartQuantity(productId) + 1;
  save();
  renderCart();
  showToast(`${product.name} agregado al carrito.`);
}
function changeQuantity(productId, delta) {
  const product = findProductById(productId);
  if (!product) return;
  const nextQuantity = cartQuantity(productId) + delta;
  if (nextQuantity > available(product)) {
    showToast("La cantidad supera el inventario disponible.");
    return;
  }
  if (nextQuantity <= 0) delete state.cart[productId];
  else state.cart[productId] = nextQuantity;
  save();
  renderCart();
}
function cartSubtotal() {
  return listCartProductsWithQuantity().reduce(
    (subtotal, product) =>
      subtotal + cartQuantity(product.id) * product.price,
    0,
  );
}

function chosenDelivery() {
  return (
    document.querySelector('input[name="delivery"]:checked')?.value || "pickup"
  );
}
function selectedDeliveryAreaId() {
  const rawAreaId = query("#delivery-zone").value;
  if (!rawAreaId) {
    return null;
  }
  const normalizedAreaId = Number(rawAreaId);
  return Number.isInteger(normalizedAreaId) && normalizedAreaId > 0
    ? normalizedAreaId
    : null;
}

function deliveryFee() {
  if (chosenDelivery() !== "shipping") {
    return 0;
  }
  const matchingArea = findDeliveryAreaById(selectedDeliveryAreaId());
  return matchingArea?.fee ?? 0;
}

// --- Carrito: render ---

function renderCart() {
  const orderedProducts = listCartProductsWithQuantity();
  const unitCount = orderedProducts.reduce(
    (totalUnits, product) => totalUnits + cartQuantity(product.id),
    0,
  );
  query("#cart-count").textContent = String(unitCount);
  const cartItems = query("#cart-items");
  cartItems.replaceChildren();
  if (!orderedProducts.length) {
    cartItems.append(
      makeElement("p", "empty", "Todavía no agregas productos al carrito."),
    );
  }
  for (const product of orderedProducts) {
    cartItems.append(buildCartLine(product));
  }
  const subtotal = cartSubtotal();
  query("#subtotal").textContent = formatCLP(subtotal);
  query("#shipping-cost").textContent = formatCLP(subtotal ? deliveryFee() : 0);
  query("#grand-total").textContent = formatCLP(
    subtotal + (subtotal ? deliveryFee() : 0),
  );
  const checkoutButton = query("#checkout");
  checkoutButton.disabled =
    !orderedProducts.length || cartStockSyncInFlight || orderSubmitInFlight;
  if (orderSubmitInFlight) {
    checkoutButton.textContent = "Procesando…";
  } else if (cartStockSyncInFlight) {
    checkoutButton.textContent = "Actualizando stock…";
  } else {
    checkoutButton.textContent = "Confirmar y pagar";
  }
  query("#shipping-fields").hidden = chosenDelivery() !== "shipping";
  query("#guest-checkout-fields").hidden = Boolean(authenticatedUser);
  const selectedAreaId = selectedDeliveryAreaId();
  query("#zone-feedback").textContent =
    chosenDelivery() === "shipping" && !selectedAreaId
      ? "Selecciona una zona de despacho."
      : "";
}

// --- Panel del carrito ---

async function openCart() {
  query("#cart-panel").hidden = false;
  query("#overlay").hidden = false;
  query("#cart-panel").setAttribute("aria-hidden", "false");
  query("#open-cart").setAttribute("aria-expanded", "true");
  document.body.style.overflow = "hidden";
  syncDeliveryFieldsForSession();
  cartStockSyncInFlight = Boolean(Object.keys(state.cart).length);
  renderCart();
  try {
    await refreshCartStockFromApi();
  } catch (error) {
    showToast(resolveApiErrorMessageSpanish(error));
  } finally {
    cartStockSyncInFlight = false;
    renderCart();
  }
  query("#close-cart").focus();
}
function closeCart() {
  query("#cart-panel").hidden = true;
  query("#overlay").hidden = true;
  query("#cart-panel").setAttribute("aria-hidden", "true");
  query("#open-cart").setAttribute("aria-expanded", "false");
  document.body.style.overflow = "";
  query("#open-cart").focus();
}

// --- Cuenta e historial ---

function renderAccount() {
  const isLoggedIn = Boolean(authenticatedUser);
  query("#guest-message").hidden = isLoggedIn;
  query("#logged-in-panel").hidden = !isLoggedIn;

  if (!isLoggedIn) {
    return;
  }

  const identityHost = query("#account-identity");
  identityHost.replaceChildren();
  identityHost.append(
    document.createTextNode("Sesión iniciada como "),
    makeElement("strong", "", authenticatedUser.name || "cliente"),
    document.createTextNode(` (${authenticatedUser.email})`),
  );

  query("#saved-email").value = authenticatedUser.email ?? "";
  query("#saved-name").value = String(state.profile.name || authenticatedUser.name || "");
  query("#saved-address").value = String(
    state.profile.address || authenticatedUser.address || "",
  );
  query("#delivery-address").value = String(
    state.profile.address || authenticatedUser.address || "",
  );
  void loadOrderHistoryFromApi();
}

function formatOrderStatusSpanish(status) {
  if (status === "paid") {
    return "pagado";
  }
  if (status === "pending") {
    return "pendiente";
  }
  return status ?? "desconocido";
}

function formatApiOrderDeliveryLabel(apiOrder) {
  if (apiOrder.delivery_mode === "pickup") {
    return "Retiro en panadería";
  }
  const area = findDeliveryAreaById(apiOrder.id_area);
  const addressSuffix = apiOrder.address ? ` · ${apiOrder.address}` : "";
  return `Despacho (${area?.name ?? "zona"})${addressSuffix}`;
}

function formatApiOrderLineSummary(apiOrder) {
  return apiOrder.lines
    .map((line) => {
      const product = findProductById(line.product_id);
      const productName = product?.name ?? `Producto ${line.product_id}`;
      return `${productName} × ${line.qty}`;
    })
    .join(", ");
}

async function loadOrderHistoryFromApi() {
  if (!authenticatedUser) {
    orderHistoryFromApi = [];
    renderHistory();
    return;
  }

  try {
    const ordersResponse = await fetchMyOrders();
    orderHistoryFromApi = ordersResponse.orders ?? [];
  } catch (error) {
    orderHistoryFromApi = [];
    showToast(resolveApiErrorMessageSpanish(error));
  }
  renderHistory();
}

function renderHistory() {
  const historyArea = query("#order-history");
  historyArea.replaceChildren();
  if (!authenticatedUser) {
    return;
  }
  if (!orderHistoryFromApi.length) {
    historyArea.append(
      makeElement("p", "muted", "Aún no tienes pedidos en tu cuenta."),
    );
    return;
  }
  for (const apiOrder of orderHistoryFromApi) {
    const entry = makeElement("div", "history-entry");
    const createdAtLabel = new Date(apiOrder.created_at).toLocaleString("es-CL");
    entry.append(
      makeElement(
        "strong",
        "",
        `Pedido #${apiOrder.id} · ${formatCLP(apiOrder.total)} · ${formatOrderStatusSpanish(apiOrder.status)}`,
      ),
      makeElement(
        "small",
        "",
        `${createdAtLabel} · ${formatApiOrderDeliveryLabel(apiOrder)}`,
      ),
      makeElement("small", "", formatApiOrderLineSummary(apiOrder)),
    );
    historyArea.append(entry);
  }
}

async function saveProfileToApi() {
  const profileName = query("#saved-name").value.trim();
  const profileAddress = query("#saved-address").value.trim();
  const feedbackHost = query("#saved-feedback");

  if (!profileName && !profileAddress) {
    showFormAlert(feedbackHost, "Ingresa al menos un nombre o una dirección.");
    return;
  }

  try {
    const profileBody = {
      ...(profileName ? { name: profileName } : {}),
      address: profileAddress || null,
    };
    const updateResponse = await updateMyProfile(profileBody);
    authenticatedUser = updateResponse.user;
    syncProfileFromAuthenticatedUser(authenticatedUser);
    query("#delivery-address").value = String(state.profile.address || "");
    showFormAlert(feedbackHost, "Datos guardados en tu cuenta.", {
      variant: "success",
    });
  } catch (error) {
    showFormAlert(feedbackHost, resolveApiErrorMessageSpanish(error));
  }
}

// --- Confirmar pedido ---

function isGuestEmailShapeValid(emailValue) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue);
}

async function submitOrder() {
  clearFormAlert(query("#cart-feedback"));
  if (cartStockSyncInFlight || orderSubmitInFlight) {
    return;
  }
  if (cartSubtotal() <= 0) {
    showFormAlert(query("#cart-feedback"), "Primero agrega un producto.");
    return;
  }

  const deliveryMethod = chosenDelivery();
  const selectedAreaId = selectedDeliveryAreaId();
  const deliveryAddress = query("#delivery-address").value.trim();
  const guestEmailValue = query("#guest-email").value.trim();
  const isLoggedIn = Boolean(authenticatedUser);

  if (!isLoggedIn) {
    if (!guestEmailValue) {
      showFormAlert(
        query("#cart-feedback"),
        "Ingresa tu correo para continuar como invitado.",
      );
      query("#guest-email").focus();
      return;
    }
    if (!isGuestEmailShapeValid(guestEmailValue)) {
      showFormAlert(
        query("#cart-feedback"),
        "Ingresa un correo electrónico válido.",
      );
      query("#guest-email").focus();
      return;
    }
    state.guestEmail = guestEmailValue;
    save();
  }

  if (deliveryMethod === "shipping" && !selectedAreaId) {
    showFormAlert(
      query("#cart-feedback"),
      "Selecciona una zona de despacho válida.",
    );
    return;
  }
  if (deliveryMethod === "shipping" && !deliveryAddress) {
    showFormAlert(
      query("#cart-feedback"),
      "Ingresa la dirección de entrega.",
    );
    return;
  }

  const cartLines = listCartProductsWithQuantity().map((product) => ({
    productId: product.id,
    quantity: cartQuantity(product.id),
  }));

  for (const cartLine of cartLines) {
    if (cartLine.quantity > available(findProductById(cartLine.productId))) {
      showFormAlert(
        query("#cart-feedback"),
        "El stock cambió; revisa las cantidades en el carrito.",
      );
      return;
    }
  }

  const orderBody = buildCreateOrderBody({
    cartLines,
    deliveryModeUi: deliveryMethod,
    idArea: selectedAreaId,
    address: deliveryAddress,
    guestEmail: guestEmailValue,
    isAuthenticated: isLoggedIn,
  });

  orderSubmitInFlight = true;
  renderCart();

  try {
    const createOrderResponse = await createOrder(orderBody);
    const apiOrder = createOrderResponse.order;

    state.cart = {};
    save();
    renderCart();

    let checkoutResponse;
    try {
      checkoutResponse = await createCheckoutSession(apiOrder.id);
    } catch (checkoutError) {
      showFormAlert(
        query("#cart-feedback"),
        `${resolveApiErrorMessageSpanish(checkoutError)} (Pedido #${apiOrder.id} quedó pendiente.)`,
      );
      await syncCatalogProductCacheFromApi();
      await reloadCatalogFromApi();
      await loadOrderHistoryFromApi();
      closeCart();
      return;
    }

    if (!checkoutResponse.checkoutUrl) {
      showFormAlert(
        query("#cart-feedback"),
        `No se recibió URL de pago. Pedido #${apiOrder.id} quedó pendiente.`,
      );
      await syncCatalogProductCacheFromApi();
      await reloadCatalogFromApi();
      await loadOrderHistoryFromApi();
      closeCart();
      return;
    }

    if (!isLoggedIn && guestEmailValue) {
      sessionStorage.setItem(LAST_GUEST_EMAIL_STORAGE_KEY, guestEmailValue);
    }

    window.location.href = checkoutResponse.checkoutUrl;
  } catch (error) {
    showFormAlert(
      query("#cart-feedback"),
      resolveApiErrorMessageSpanish(error),
    );
    if (error.code === "insufficient_stock") {
      try {
        await syncCatalogProductCacheFromApi();
        sanitizeCart();
        save();
        renderProducts();
        renderCart();
      } catch {
        showToast("No se pudo refrescar el stock desde la API.");
      }
    }
  } finally {
    orderSubmitInFlight = false;
    renderCart();
  }
}

// --- Event listeners ---

query("#filter-category").addEventListener("change", () => {
  void reloadCatalogFromApi().catch((error) => {
    showToast(resolveApiErrorMessageSpanish(error));
  });
});
query("#filter-price").addEventListener("change", () => {
  void reloadCatalogFromApi().catch((error) => {
    showToast(resolveApiErrorMessageSpanish(error));
  });
});
query("#clear-filters").addEventListener("click", () => {
  query("#filter-category").value = "todas";
  query("#filter-price").value = "0";
  void reloadCatalogFromApi().catch((error) => {
    showToast(resolveApiErrorMessageSpanish(error));
  });
});
query("#open-cart").addEventListener("click", () => {
  void openCart();
});
query("#close-cart").addEventListener("click", closeCart);
query("#overlay").addEventListener("click", closeCart);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !query("#cart-panel").hidden) closeCart();
});
document
  .querySelectorAll('input[name="delivery"]')
  .forEach((input) => input.addEventListener("change", renderCart));
query("#delivery-zone").addEventListener("change", renderCart);
query("#save-data").addEventListener("click", () => {
  void saveProfileToApi();
});
query("#checkout").addEventListener("click", () => {
  void submitOrder();
});

// --- Arranque ---

async function bootstrapShopFromApi() {
  const productGrid = query("#product-grid");
  productGrid.replaceChildren(
    makeElement("p", "muted", "Cargando productos…"),
  );
  try {
    await loadDeliveryAreasFromApi();
    await syncCatalogProductCacheFromApi();
    await reloadCatalogFromApi();
  } catch (error) {
    const spanishErrorMessage = resolveApiErrorMessageSpanish(error);
    productGrid.replaceChildren(
      makeElement("p", "empty", spanishErrorMessage),
    );
    showToast(spanishErrorMessage);
    return;
  }

  await restoreAuthenticatedSession();
  renderAuthNavigation();
  renderAccount();
  syncDeliveryFieldsForSession();
  if (authenticatedUser) {
    await loadOrderHistoryFromApi();
  }
}

void bootstrapShopFromApi();

