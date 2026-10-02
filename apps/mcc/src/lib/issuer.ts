const STORAGE_KEY = "mcc.issuer";

export function getStoredIssuer() {
  return localStorage.getItem(STORAGE_KEY) ?? "";
}

export function setStoredIssuer(issuer: string) {
  localStorage.setItem(STORAGE_KEY, issuer);
}
