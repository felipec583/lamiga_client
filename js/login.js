import { resolveApiErrorMessageSpanish } from "./apiErrorPresentation.js";
import { loginUser, registerUser, setAuthenticatedToken } from "./api.js";
import { clearFormAlert, showFormAlert } from "./formAlerts.js";

const query = (selector) => document.querySelector(selector);

function setActiveAuthTab(activeTabId) {
  const isLoginTab = activeTabId === "tab-login";
  query("#tab-login").classList.toggle("is-active", isLoginTab);
  query("#tab-register").classList.toggle("is-active", !isLoginTab);
  query("#tab-login").setAttribute("aria-selected", String(isLoginTab));
  query("#tab-register").setAttribute("aria-selected", String(!isLoginTab));
  query("#panel-login").hidden = !isLoginTab;
  query("#panel-register").hidden = isLoginTab;
}

function clearAuthFormFeedback() {
  clearFormAlert(query("#login-feedback"));
  clearFormAlert(query("#register-feedback"));
}

async function handleLoginFormSubmit(event) {
  event.preventDefault();
  clearAuthFormFeedback();

  const loginBody = {
    email: query("#login-email").value.trim(),
    password: query("#login-password").value,
  };

  try {
    const loginResponse = await loginUser(loginBody);
    setAuthenticatedToken(loginResponse.token);
    window.location.href = "index.html";
  } catch (error) {
    showFormAlert(
      query("#login-feedback"),
      resolveApiErrorMessageSpanish(error),
      { variant: "error" },
    );
  }
}

async function handleRegisterFormSubmit(event) {
  event.preventDefault();
  clearAuthFormFeedback();

  const registerAddressValue = query("#register-address").value.trim();
  const registerBody = {
    name: query("#register-name").value.trim(),
    email: query("#register-email").value.trim(),
    password: query("#register-password").value,
    ...(registerAddressValue
      ? { address: registerAddressValue }
      : {}),
  };

  try {
    await registerUser(registerBody);
    showFormAlert(
      query("#register-feedback"),
      "Cuenta creada. Ahora inicia sesión con tu correo y contraseña.",
      { variant: "success" },
    );
    setActiveAuthTab("tab-login");
    query("#login-email").value = registerBody.email;
    query("#login-password").focus();
  } catch (error) {
    showFormAlert(
      query("#register-feedback"),
      resolveApiErrorMessageSpanish(error),
      { variant: "error" },
    );
  }
}

query("#tab-login").addEventListener("click", () => {
  setActiveAuthTab("tab-login");
  clearAuthFormFeedback();
});
query("#tab-register").addEventListener("click", () => {
  setActiveAuthTab("tab-register");
  clearAuthFormFeedback();
});
query("#login-form").addEventListener("submit", handleLoginFormSubmit);
query("#register-form").addEventListener("submit", handleRegisterFormSubmit);