import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api } from './api.js';
import { Header, Footer } from './layout.jsx';
import {
  HomePage,
  ListingPage,
  SearchPage,
  ProductDetailPage,
  ProductFormPage
} from './catalog.jsx';
import {
  LoginPage,
  RegisterPage,
  ProfilePage,
  ForgotPasswordPage,
  ResetPasswordPage
} from './auth-pages.jsx';
import {
  CartPage,
  StoresPage,
  LocationPage,
  HelpPage,
  FavoritesPage,
  PurchasesPage,
  InventoryPage
} from './commerce-pages.jsx';
import { AdminPage } from './admin-pages.jsx';

const emptySession = { user: null, cartCount: 0, favorites: [] };

export default function App() {
  const [session, setSession] = useState(emptySession);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const location = useLocation();

  async function refreshSession() {
    const data = await api('/session');
    setSession({ ...emptySession, ...data });
    setSessionError('');
    return data;
  }

  useEffect(() => {
    let active = true;
    api('/session').then(data => {
      if (active) setSession({ ...emptySession, ...data });
    }).catch(error => {
      if (active) setSessionError(error.message);
    }).finally(() => {
      if (active) setSessionLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!location.hash) window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);

  return <>
    <Header session={session} refreshSession={refreshSession} />
    {sessionError && <div className="container"><p className="form-error" role="alert">{sessionError}</p></div>}
    <Routes>
      <Route path="/" element={<HomePage session={session} refreshSession={refreshSession} />} />
      <Route path="/products" element={<ListingPage title="Todos los productos" endpoint="/products" session={session} refreshSession={refreshSession} />} />
      <Route path="/products/detail/:id" element={<ProductDetailPage session={session} refreshSession={refreshSession} />} />
      <Route path="/products/create" element={<RequireRole loading={sessionLoading} session={session} role="seller"><ProductFormPage refreshSession={refreshSession} /></RequireRole>} />
      <Route path="/products/edit/:id" element={<RequireRole loading={sessionLoading} session={session} role="seller"><ProductFormPage refreshSession={refreshSession} /></RequireRole>} />
      <Route path="/search" element={<SearchPage session={session} refreshSession={refreshSession} />} />
      <Route path="/offers" element={<ListingPage title="Ofertas" endpoint="/offers" session={session} refreshSession={refreshSession} />} />
      <Route path="/official-stores" element={<StoresPage />} />
      <Route path="/location" element={<LocationPage />} />
      <Route path="/help" element={<HelpPage />} />
      <Route path="/favorites" element={<FavoritesPage session={session} refreshSession={refreshSession} />} />
      <Route path="/cart" element={<CartPage refreshSession={refreshSession} />} />
      <Route path="/purchases" element={<RequireAuth loading={sessionLoading} session={session}><PurchasesPage session={session} /></RequireAuth>} />
      <Route path="/inventory" element={<RequireRole loading={sessionLoading} session={session} role="seller"><InventoryPage session={session} /></RequireRole>} />
      <Route path="/admin/users" element={<RequireRole loading={sessionLoading} session={session} role="admin"><AdminPage /></RequireRole>} />
      <Route path="/auth/login" element={<LoginPage refreshSession={refreshSession} />} />
      <Route path="/auth/register" element={<RegisterPage refreshSession={refreshSession} />} />
      <Route path="/auth/profile" element={<RequireAuth loading={sessionLoading} session={session}><ProfilePage /></RequireAuth>} />
      <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/auth/reset" element={<ResetPasswordPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
    <Footer />
  </>;
}

function RequireAuth({ loading, session, children }) {
  if (loading) return <main className="container products-wrapper"><p role="status">Cargando…</p></main>;
  return session.user ? children : <Navigate to="/auth/login?notice=login-required" replace />;
}

function RequireRole({ loading, session, role, children }) {
  if (loading) return <main className="container products-wrapper"><p role="status">Cargando…</p></main>;
  if (!session.user) return <Navigate to="/auth/login?notice=login-required" replace />;
  const levels = ['customer', 'seller', 'supervisor', 'admin'];
  if (levels.indexOf(session.user.role) < levels.indexOf(role)) {
    return <main className="container products-wrapper content-panel">
      <h1 className="products-title">Acceso restringido</h1>
      <p className="form-error">Tu cuenta no tiene permisos para acceder a esta sección.</p>
    </main>;
  }
  return children;
}

function NotFound() {
  return <main className="container products-wrapper content-panel">
    <h1 className="products-title">Página no encontrada</h1>
    <p>La dirección que buscás no existe.</p>
    <a className="buy-now-button" href="/">Volver al inicio</a>
  </main>;
}
