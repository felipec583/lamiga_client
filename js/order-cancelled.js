import { createCheckoutSession } from "./api.js";
import { resolveApiErrorMessageSpanish } from "./apiErrorPresentation.js";
import { APP_STRIPE_CANCEL_SUMMARY, isAppStripeReturn } from "./appPayReturnCopy.js";
import { clearFormAlert, showFormAlert } from "./formAlerts.js";

const query = (selector) => document.querySelector(selector);

function readOrderIdFromQuery() {
  const urlSearchParameters = new URLSearchParams(window.location.search);
  const orderIdValue = urlSearchParameters.get("order_id")?.trim() || "";
  const parsedOrderId = Number(orderIdValue);
  return Number.isInteger(parsedOrderId) && parsedOrderId > 0
    ? parsedOrderId
    : null;
}

async function handleRetryCheckoutClick(orderId) {
  const feedbackHost = query("#cancel-feedback");
  clearFormAlert(feedbackHost);
  const retryButton = query("#retry-checkout");
  retryButton.disabled = true;

  try {
    const checkoutResponse = await createCheckoutSession(orderId);
    if (!checkoutResponse.checkoutUrl) {
      showFormAlert(
        feedbackHost,
        "No se recibió la URL de pago. Intenta más tarde.",
      );
      retryButton.disabled = false;
      return;
    }
    window.location.href = checkoutResponse.checkoutUrl;
  } catch (error) {
    showFormAlert(feedbackHost, resolveApiErrorMessageSpanish(error));
    retryButton.disabled = false;
  }
}

function bootstrapCancelledPage() {
  const summaryHost = query("#cancel-summary");
  const retryButton = query("#retry-checkout");

  if (isAppStripeReturn(new URLSearchParams(window.location.search))) {
    summaryHost.textContent = APP_STRIPE_CANCEL_SUMMARY;
    retryButton.hidden = true;
    return;
  }

  const orderId = readOrderIdFromQuery();

  if (orderId) {
    summaryHost.innerHTML = `No se realizó el cobro. El pedido <strong>#${orderId}</strong> sigue en estado <strong>pendiente</strong>.`;
    retryButton.hidden = false;
    retryButton.addEventListener("click", () => {
      void handleRetryCheckoutClick(orderId);
    });
    return;
  }

  summaryHost.textContent =
    "No se realizó el cobro. Si tenías un pedido pendiente, vuelve a la tienda para continuar.";
}

bootstrapCancelledPage();