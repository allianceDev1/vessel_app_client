import env from "../config/env";
import { createCentralAuthClient } from "./centralAuthClient";

export const centralAuth = createCentralAuthClient({
  authApiUrl: env.CENTRAL_AUTH.API_URL,
  authPortalUrl: env.CENTRAL_AUTH.PORTAL_URL,
  clientId: env.CENTRAL_AUTH.CLIENT_ID,
  redirectUri: env.CENTRAL_AUTH.CALLBACK_URL &&
    new URL(env.CENTRAL_AUTH.CALLBACK_URL, window.location.origin).origin === window.location.origin
    ? env.CENTRAL_AUTH.CALLBACK_URL
    : undefined,
  audience: env.CENTRAL_AUTH.AUDIENCE || "alliance-apis",
});

export const isPublicCustomerPath = (pathname = window.location.pathname) =>
  pathname === "/p" || pathname.startsWith("/p/");

export const resolveDefaultServiceRoute = (returnTo, allowedOrigins = []) => {
  if (
    returnTo &&
    returnTo !== "/" &&
    !returnTo.startsWith("/auth/callback")
  ) {
    return returnTo;
  }

  if (allowedOrigins?.some((k) => k?.startsWith("service_c_"))) {
    return "/controller/home";
  }

  if (allowedOrigins?.includes("service_t_write")) {
    return "/tech";
  }

  return null;
};

export default centralAuth;
