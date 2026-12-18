import {
  fetchCatalogProducts,
  fetchOrderById,
  getAuthenticatedToken,
} from "./api.js";
import { resolveApiErrorMessageSpanish } from "./apiErrorPresentation.js";
import { LAST_GUEST_EMAIL_STORAGE_KEY } from "./config.js";
import { enrichCatalogProduct } from "./catalogPresentation.js";
import { clearFormAlert, showFormAlert } from "./formAlerts.js";
import { RECEIPT_LOAD_FAILURE_SUMMARY } from "./receiptFailureCopy.js";
import { APP_STRIPE_RETURN_SUMMARY, isAppStripeReturn } from "./appPayReturnCopy.js";

const query = (selector) => document.querySelector(selector);

const formatCLP = (amount) =>
  new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(amount);

function readQueryParameters() {
  const urlSearchParameters = new URLSearchParams(window.location.search);
  return {
    sessionId: urlSearchParameters.get("session_id")?.trim() || "",
    orderIdRaw: urlSearchParameters.get("order_id")?.trim() || "",
  };
}

function parseOrderId(orderIdRaw) {
  const orderId = Number(orderIdRaw);
  return Number.isInteger(orderId) && orderId > 0 ? orderId : null;
}

function formatOrderStatusSpanish(status) {
  if (status === "paid") {
    return "Pagado";
  }
  if (status === "pending") {
    return "Pendiente";
  }
  return status ?? "Desconocido";
}

function formatDeliverySummary(apiOrder) {
  if (apiOrder.delivery_mode === "pickup") {
    return "Retiro en panadería";
  }
  const addressPart = apiOrder.address ? ` · ${apiOrder.address}` : "";
  return `Despacho${addressPart}`;
}

function renderStripeMeta(sessionId, orderId) {
  const metaHost = query("#success-meta");
  metaHost.replaceChildren();
  if (!sessionId && !orderId) {
    metaHost.hidden = true;
    return;
  }
  metaHost.hidden = false;
  if (orderId) {
    const orderTerm = document.createElement("dt");
    orderTerm.textContent = "Referencia";
    const orderDescription = document.createElement("dd");
    orderDescription.textContent = `Pedido #${orderId}`;
    metaHost.append(orderTerm, orderDescription);
  }
  if (sessionId) {
    const sessionTerm = document.createElement("dt");
    sessionTerm.textContent = "Sesión Stripe";
    const sessionDescription = document.createElement("dd");
    sessionDescription.textContent = sessionId;
    metaHost.append(sessionTerm, sessionDescription);
  }
}

function renderOrderReceipt(apiOrder, productNameById) {
  const receiptPanel = query("#order-receipt");
  const linesHost = query("#receipt-lines");
  const totalsHost = query("#receipt-totals");

  query("#receipt-status").textContent = `${formatOrderStatusSpanish(apiOrder.status)} · ${formatDeliverySummary(apiOrder)} · ${new Date(apiOrder.created_at).toLocaleString("es-CL")}`;

  linesHost.replaceChildren();
  for (const line of apiOrder.lines) {
    const lineItem = document.createElement("li");
    const productName =
      productNameById.get(line.product_id) ?? `Producto ${line.product_id}`;
    lineItem.textContent = `${productName} × ${line.qty} — ${formatCLP(line.qty * line.unit_price)}`;
    linesHost.append(lineItem);
  }

  totalsHost.replaceChildren();
  const rows = [
    ["Subtotal", formatCLP(apiOrder.subtotal)],
    ["Despacho", formatCLP(apiOrder.delivery_fee)],
    ["Total", formatCLP(apiOrder.total)],
  ];
  for (const [label, value] of rows) {
    const term = document.createElement("dt");
    term.textContent = label;
    const description = document.createElement("dd");
    description.textContent = value;
    totalsHost.append(term, description);
  }

  receiptPanel.hidden = false;
}

function renderFallbackWithoutOrderId(sessionId) {
  const summaryHost = query("#success-summary");
  if (sessionId) {
    summaryHost.textContent =
      "Gracias. Stripe registró el pago. Falta el número de pedido en la URL para mostrar el resumen.";
    renderStripeMeta(sessionId, null);
    return;
  }
  summaryHost.textContent =
    "Llegaste sin datos de pedido. Si acabas de pagar, vuelve a la tienda o revisa el enlace de retorno.";
}

async function bootstrapOrderSuccessPage() {
  const feedbackHost = query("#success-feedback");
  clearFormAlert(feedbackHost);

  if (isAppStripeReturn(new URLSearchParams(window.location.search))) {
    query("#success-summary").textContent = APP_STRIPE_RETURN_SUMMARY;
    const receiptPanel = query("#order-receipt");
    if (receiptPanel) receiptPanel.hidden = true;
    const metaHost = query("#success-meta");
    if (metaHost) metaHost.hidden = true;
    return;
  }

  const { sessionId, orderIdRaw } = readQueryParameters();
  const orderId = parseOrderId(orderIdRaw);

  if (!orderId) {
    renderFallbackWithoutOrderId(sessionId);
    return;
  }

  query("#success-summary").textContent =
    "Gracias. Estamos cargando el detalle de tu pedido…";

  const guestEmailForLookup = getAuthenticatedToken()
    ? undefined
    : sessionStorage.getItem(LAST_GUEST_EMAIL_STORAGE_KEY) ?? undefined;

  try {
    const [orderResponse, catalogResponse] = await Promise.all([
      fetchOrderById(orderId, { guestEmail: guestEmailForLookup }),
      fetchCatalogProducts(),
    ]);

    const productNameById = new Map(
      catalogResponse.products.map((row) => [
        row.id,
        enrichCatalogProduct(row).name,
      ]),
    );

    const apiOrder = orderResponse.order;
    query("#success-summary").textContent = `Pago registrado para el pedido #${apiOrder.id}.`;
    renderOrderReceipt(apiOrder, productNameById);
    renderStripeMeta(sessionId, apiOrder.id);

  } catch (error) {
    query("#success-summary").textContent = RECEIPT_LOAD_FAILURE_SUMMARY;
    showFormAlert(feedbackHost, resolveApiErrorMessageSpanish(error));
    renderStripeMeta(sessionId, orderId);
  }
}

void bootstrapOrderSuccessPage();