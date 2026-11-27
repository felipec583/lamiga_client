const ERROR_MESSAGES_BY_CODE = {
  invalid_credentials:
    "Correo o contraseña incorrectos. Verifica los datos e intenta de nuevo.",
  email_taken: "Ese correo ya está registrado. Inicia sesión o usa otro correo.",
  validation_failed: "Revisa los datos del formulario.",
  missing_token: "Debes iniciar sesión para continuar.",
  invalid_token: "Tu sesión expiró o no es válida. Inicia sesión de nuevo.",
  unauthorized: "No tienes permiso para esta acción.",
  forbidden_order: "Este pedido pertenece a otra cuenta.",
  conflict: "No se pudo completar por un conflicto con datos existentes.",
  insufficient_stock:
    "No hay stock suficiente para uno o más productos.",
  not_found: "No se encontró el recurso solicitado.",
  guest_email_required: "Ingresa un correo de invitado para continuar.",
  guest_email_forbidden:
    "Si iniciaste sesión, no debes enviar correo de invitado.",
  order_not_pending: "Este pedido ya no admite pago.",
  stripe_checkout_failed:
    "No se pudo abrir la pantalla de pago. Intenta de nuevo o contacta soporte.",
  invalid_order_total: "El total del pedido no es válido para el pago.",
  internal_error: "Error en el servidor. Intenta más tarde.",
};

const ERROR_MESSAGES_BY_ENGLISH_TEXT = {
  "Invalid email or password":
    "Correo o contraseña incorrectos. Verifica los datos e intenta de nuevo.",
  "Email already registered":
    "Ese correo ya está registrado. Inicia sesión o usa otro correo.",
  "Missing or invalid authorization header":
    "Debes iniciar sesión para continuar.",
  "Invalid or expired token":
    "Tu sesión expiró o no es válida. Inicia sesión de nuevo.",
  "Unauthorized": "No tienes permiso para esta acción.",
  "Resource already exists": "Ese dato ya existe en el sistema.",
  "Internal server error": "Error en el servidor. Intenta más tarde.",
  "Insufficient stock for one or more products":
    "No hay stock suficiente para uno o más productos.",
  "Delivery area not found": "La zona de despacho seleccionada no existe.",
  "Stripe did not return a checkout URL":
    "No se pudo abrir la pantalla de pago. Intenta de nuevo.",
  "Bearer token required for this order":
    "Debes iniciar sesión para pagar este pedido.",
  "Only pending orders can start checkout":
    "Este pedido ya no admite pago.",
};

function resolveValidationIssueMessageSpanish(issue) {
  const fieldPath = issue.path?.join(".") ?? "";

  if (fieldPath.includes("email")) {
    return "Ingresa un correo electrónico válido.";
  }
  if (fieldPath.includes("password")) {
    return "La contraseña debe tener al menos 8 caracteres.";
  }
  if (fieldPath.includes("name")) {
    return "Ingresa un nombre válido.";
  }
  if (fieldPath.includes("address")) {
    return "Revisa la dirección ingresada.";
  }

  return "Revisa los datos ingresados.";
}

function resolveValidationIssuesSpanish(issues) {
  const uniqueMessages = [
    ...new Set(issues.map((issue) => resolveValidationIssueMessageSpanish(issue))),
  ];
  return uniqueMessages.join(" ");
}

export function resolveApiErrorMessageSpanish(apiError) {
  if (!apiError) {
    return "No se pudo completar la solicitud.";
  }

  if (apiError.code && ERROR_MESSAGES_BY_CODE[apiError.code]) {
    return ERROR_MESSAGES_BY_CODE[apiError.code];
  }

  if (apiError.message && ERROR_MESSAGES_BY_ENGLISH_TEXT[apiError.message]) {
    return ERROR_MESSAGES_BY_ENGLISH_TEXT[apiError.message];
  }

  if (apiError.issues?.length) {
    return resolveValidationIssuesSpanish(apiError.issues);
  }

  if (apiError.statusCode === 0 || apiError.message === "Failed to fetch") {
    return "No se pudo conectar con la API. Comprueba que el servidor esté en ejecución.";
  }

  return "No se pudo completar la solicitud. Intenta más tarde.";
}