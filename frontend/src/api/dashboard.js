import { api } from "./client.js";

export async function getMerchantDashboard({ token }) {
    return api("/merchant/dashboard", { token });
}