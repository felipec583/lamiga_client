export function clearFormAlert(feedbackHostElement) {
  if (!feedbackHostElement) {
    return;
  }
  feedbackHostElement.replaceChildren();
  feedbackHostElement.hidden = true;
}

export function showFormAlert(
  feedbackHostElement,
  message,
  { variant = "error" } = {},
) {
  if (!feedbackHostElement) {
    return;
  }

  feedbackHostElement.replaceChildren();

  if (!message) {
    feedbackHostElement.hidden = true;
    return;
  }

  const alertParagraph = document.createElement("p");
  alertParagraph.className = `form-alert form-alert--${variant}`;
  alertParagraph.setAttribute("role", "alert");
  alertParagraph.textContent = message;
  feedbackHostElement.append(alertParagraph);
  feedbackHostElement.hidden = false;
}