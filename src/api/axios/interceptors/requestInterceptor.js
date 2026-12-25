import { centralAuth, isPublicCustomerPath } from "../../../auth/centralAuth";

export const requestConfig = async (config) => {
  if (!isPublicCustomerPath()) {
    let token = centralAuth.getAccessToken();
    if (!token && !window.location.pathname.startsWith("/auth/callback")) {
      try {
        token = await centralAuth.silentRefresh();
      } catch {
        // Handled by response interceptor if request fails
      }
    }
    if (token) {
      config.headers = config.headers || {};
      config.headers["Authorization"] = `Bearer ${token}`;
    }
  }
  config.timeout = config.timeout || 10000;
  return config;
};

export const requestError = (error) => Promise.reject(error);
