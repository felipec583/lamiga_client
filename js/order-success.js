const query = (selector) => document.querySelector(selector);

function readQueryParameters() {
  const urlSearchParameters = new URLSearchParams(window.location.search);
  return {
    sessionId: urlSearchParameters.get("session_id")?.trim() || "",
    orderId: urlSearchParameters.get("order_id")?.trim() || "",
  };
}

function renderSuccessPage() {
  const { sessionId, orderId } = readQueryParameters();
  const summaryHost = query("#success-summary");
  const metaHost = query("#success-meta");

  if (sessionId || orderId) {
    summaryHost.textContent =
      "Gracias. Stripe registró el pago. Revisa tu correo si configuraste recibos en la cuenta de prueba.";
    metaHost.hidden = false;
    metaHost.replaceChildren();

    if (orderId) {
      const orderTerm = document.createElement("dt");
      orderTerm.textContent = "Pedido";
      const orderDescription = document.createElement("dd");
      orderDescription.textContent = `#${orderId}`;
      metaHost.append(orderTerm, orderDescription);
    }

    if (sessionId) {
      const sessionTerm = document.createElement("dt");
      sessionTerm.textContent = "Sesión Stripe";
      const sessionDescription = document.createElement("dd");
      sessionDescription.textContent = sessionId;
      metaHost.append(sessionTerm, sessionDescription);
    }
    return;
  }

  summaryHost.textContent =
    "Llegaste a la página de éxito sin parámetros de Stripe. Si acabas de pagar, revisa la URL o vuelve a la tienda.";
}

renderSuccessPage();