import { getAdminToken } from "./adminAuth";
import { getUserToken } from "./userAuth";

export const api = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || "http://localhost:5050";
export function authorization(staff = false) {
  return { Authorization: "Bearer " + (staff ? getAdminToken() : getUserToken()) };
}
export async function accountRequest(action, data) {
  const response = await fetch(api + "/api/accounts/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(["invite", "publisher-access"].includes(action) ? authorization(true) : {}) },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Request failed.");
  return result.message;
}
