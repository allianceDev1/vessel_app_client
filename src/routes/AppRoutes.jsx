import React, { Suspense, useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux';
import { setUser } from '../redux/features/persisted/userSlice';
import { api } from "../api";
import { centralAuth, resolveDefaultServiceRoute } from "../auth/centralAuth";
import RotateToken from '../components/layout/rotateToken/RotateToken'
import SkeletonPage from '../components/UI_Primitives/skeleton/SkeletonPage';
import Layout404 from '../components/layout/404/Layout404';
import env from '../config/env';

const Technician = React.lazy(() => import('./Technician'));
const Controller = React.lazy(() => import('./Controller'));

function RootRedirect() {
    const { user } = useSelector((state) => state.user);
    const target = resolveDefaultServiceRoute('/', user?.allowed_origins || []);

    useEffect(() => {
        if (!target) {
            window.location.replace(`${env.REDIRECT_URL}?page=home`);
        }
    }, [target]);

    if (!target) {
        return <SkeletonPage />;
    }

    return <Navigate to={target} replace />;
}

const Master = () => {
    const dispatch = useDispatch();
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let mounted = true;

        const initAuth = async () => {
            try {
                if (!centralAuth.isAuthenticated()) {
                    const { authenticated } = await centralAuth.initSession();
                    if (!authenticated) {
                        const returnTo = `${window.location.pathname}${window.location.search}`;
                        await centralAuth.startSsoLogin({ returnTo });
                        return;
                    }
                }

                const response = await api.ttSv2Axios.get('/worker/initial-info');
                if (!mounted) return;

                dispatch(setUser({
                    acc_id: response?.acc_id || null,
                    worker_uuid: response?.worker_uuid || null,
                    sid: response?.sid || null,
                    dvc_id: centralAuth.getSessionId() || response?.dvc_id || null,
                    first_name: response?.first_name,
                    last_name: response?.last_name,
                    designation: response?.designation,
                    profile_image: response?.profile_image || null,
                    allowed_origins: response?.allowed_origins || []
                }));
                setLoading(false);
            } catch (err) {
                if (err?.code === 401) {
                    const returnTo = `${window.location.pathname}${window.location.search}`;
                    await centralAuth.startSsoLogin({ returnTo });
                    return;
                }
                window.location.href = `${env.REDIRECT_URL}?page=home`;
            }
        };

        initAuth();
        return () => {
            mounted = false;
        };
        // eslint-disable-next-line
    }, [])

    if (loading) {
        return <SkeletonPage />
    }

    return (
        <>
            <RotateToken />
            <Suspense fallback={<SkeletonPage />}>
                <Routes>
                    <Route
                        path="/"
                        element={<RootRedirect />}
                    />

                    <Route
                        path="/tech/*"
                        element={<Technician />}
                    />

                    <Route
                        path="/controller/*"
                        element={<Controller />}
                    />

                    <Route
                        path="*"
                        element={<Layout404 />}
                    />
                </Routes>
            </Suspense>
        </>
    )
}

export default Master
