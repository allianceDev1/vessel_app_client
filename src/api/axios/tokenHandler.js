import { centralAuth, isPublicCustomerPath } from "../../auth/centralAuth";

export const rotateAccessToken = () => centralAuth.silentRefresh();

export const handleTokenError = async (originalRequest) => {
    originalRequest._retry = true;

    const accessToken = await centralAuth.silentRefresh();
    if (accessToken) {
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers["Authorization"] = `Bearer ${accessToken}`;

        const { recallAxios } = await import("./axiosConfig");
        return recallAxios(originalRequest);
    }

    if (!isPublicCustomerPath() && !window.location.pathname.startsWith("/auth/callback")) {
        await centralAuth.startSsoLogin();
    }

    return Promise.reject({
        code: 401,
        message: "Session expired. Redirecting to sign in.",
    });
};
