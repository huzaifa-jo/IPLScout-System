const API_ROOT = new URL("../api/", document.currentScript.src);

function buildApiUrl(endpoint, params = {}) {
  if (window.location.protocol === "file:") {
    throw new Error(
      "IPLScout requires Apache + PHP on XAMPP. Open http://localhost/IPLScout-System instead of file://."
    );
  }

  const url = new URL(endpoint, API_ROOT);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== "") {
      url.searchParams.set(key, String(value));
    }
  });
  return url.toString();
}

async function parseApiResponse(response) {
  const raw = await response.text();
  let data = null;

  try {
    data = raw ? JSON.parse(raw) : {};
  } catch (error) {
    throw new Error(`Invalid server response (${response.status}).`);
  }

  if (!response.ok) {
    throw new Error(data?.error || `Request failed with status ${response.status}.`);
  }

  return data;
}

async function apiGet(endpoint, params = {}, options = {}) {
  const url = buildApiUrl(endpoint, params);
  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: options.signal
  });
  return parseApiResponse(response);
}

async function apiPost(endpoint, payload = {}) {
  const url = buildApiUrl(endpoint);
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify(payload)
  });
  return parseApiResponse(response);
}

async function apiDelete(endpoint, params = {}) {
  const url = buildApiUrl(endpoint, params);
  const response = await fetch(url, {
    method: "DELETE",
    headers: { Accept: "application/json" }
  });
  return parseApiResponse(response);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
