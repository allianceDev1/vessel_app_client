import React, { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import SkeletonPage from "../../components/UI_Primitives/skeleton/SkeletonPage";
import Button from "../../components/UI_Primitives/buttons/Button";
import { centralAuth, resolveDefaultServiceRoute } from "../../auth/centralAuth";
import { api } from "../../api";
import { setUser } from "../../redux/features/persisted/userSlice";
import { toast } from "../../redux/features/non_persisted/miniSystemSlice";
import env from "../../config/env";

const AuthCallback = () => {
  const [searchParams] = useSearchParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const handledRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const code = searchParams.get("code");
    const ssoError =
      searchParams.get("error_description") || searchParams.get("error");

    if (ssoError) {
      setErrorMsg(ssoError);
      return;
    }

    if (!code) {
      centralAuth.startSsoLogin({ returnTo: "/" });
      return;
    }

    ;(async () => {
      try {
        const { worker, session, returnTo } = await centralAuth.handleSsoCallback(
          window.location.search
        );

        const profile = await api.ttSv2Axios.get("/worker/initial-info");
        const allowedOrigins = profile?.allowed_origins || [];

        dispatch(
          setUser({
            acc_id: profile?.acc_id || null,
            worker_uuid: worker?.worker_uuid || profile?.worker_uuid || null,
            sid: worker?.sid || profile?.sid || null,
            dvc_id: session?.session_id || profile?.dvc_id || null,
            first_name: profile?.first_name,
            last_name: profile?.last_name,
            designation: profile?.designation,
            profile_image: profile?.profile_image || null,
            allowed_origins: allowedOrigins,
          })
        );

        const target = resolveDefaultServiceRoute(returnTo, allowedOrigins);
        if (target) {
          navigate(target, { replace: true });
        } else {
          window.location.replace(`${env.REDIRECT_URL}?page=home`);
        }
      } catch (err) {
        const message =
          err?.message ||
          err?.error?.message ||
          "Unable to complete Single Sign-On";
        setErrorMsg(message);
        dispatch(
          toast.push({
            type: "error",
            head: "Sign-In Failed",
            message,
          })
        );
      }
    })();
    // eslint-disable-next-line
  }, []);

  if (errorMsg) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
        }}
      >
        <div
          style={{
            maxWidth: "420px",
            width: "100%",
            textAlign: "center",
          }}
        >
          <h3 style={{ marginBottom: "10px" }}>Sign-In Verification Failed</h3>
          <p style={{ marginBottom: "20px", opacity: 0.8 }}>{errorMsg}</p>
          <Button
            label="Try Signing In Again"
            severity="primary"
            style={{ width: "100%" }}
            onClick={() => centralAuth.startSsoLogin({ returnTo: "/" })}
          />
        </div>
      </div>
    );
  }

  return <SkeletonPage />;
};

export default AuthCallback;
