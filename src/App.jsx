import React, { useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import { useDispatch } from 'react-redux';
import { changeThemeColor, connection } from './redux/features/persisted/systemSlice'
import AppRoutes from './routes/AppRoutes';
import Cookies from 'js-cookie'
import PublicRoutes from './routes/PublicRoutes';
import AuthCallback from './pages/auth/AuthCallback';


function App() {
  const dispatch = useDispatch()
  const colorMode = Cookies.get('color_mode')


  // Theme and Network
  useEffect(() => {
    dispatch(connection(navigator.onLine))

    const handleOnline = () => {
      dispatch(connection(true))
    };

    const handleOffline = () => {
      dispatch(connection(false))
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
    // eslint-disable-next-line
  }, []);

  useEffect(() => {
    // setup theme
    dispatch(changeThemeColor(colorMode))
    // eslint-disable-next-line
  }, [])


  return (
    <div className="App" >
      <Routes>
        <Route element={<AuthCallback />} path='/auth/callback' />
        <Route element={<PublicRoutes />} path='/p/*' />
        <Route element={<AppRoutes />} path='/*' />
      </Routes>
    </div>
  );
}

export default App;
