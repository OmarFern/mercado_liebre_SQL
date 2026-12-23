import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api.js';

const leftLinks = [
  ['/products', 'Productos'],
  ['/offers', 'Ofertas'],
  ['/official-stores', 'Tiendas oficiales'],
  ['/location', 'Ubicación'],
  ['/help', 'Ayuda']
];

export function Header({ session, refreshSession }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const [keywords, setKeywords] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const user = session.user;
  const canSell = user && ['seller', 'supervisor', 'admin'].includes(user.role);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      await refreshSession();
      setActionError('');
      navigate('/');
    } catch (error) {
      setActionError(error.message);
    }
  }

  function submitSearch(event) {
    event.preventDefault();
    navigate(`/search?keywords=${encodeURIComponent(keywords)}`);
  }

  return (
    <header className="main-header">
      <div className="container">
        <div className="row align-items-center">
          <div className="col-5 col-md-2">
            <Link to="/" className="main-header_home-link">
              <img src="/images/logo-mercado-liebre.svg" alt="Mercado Liebre" />
            </Link>
          </div>
          <div className="col-7 col-md-6">
            <form onSubmit={submitSearch} className="search-form">
              <input
                aria-label="Buscar productos, marcas y más"
                type="search"
                placeholder="Buscar productos, marcas y más"
                className="search-form_input"
                value={keywords}
                onChange={event => setKeywords(event.target.value)}
              />
              <button type="submit" className="search-form_button" aria-label="Buscar">
                <i className="fas fa-search" aria-hidden="true" />
              </button>
            </form>
          </div>
          <div className="col-12 col-md-4">
            <Link to="/offers" className="main-header_credit-link">
              <i className="fas fa-hand-holding-usd" aria-hidden="true" />
              {' '}Comprá en cuotas y sin tarjeta de crédito
            </Link>
          </div>
        </div>
        <button
          className="btn-toggle-navbar"
          type="button"
          aria-expanded={menuOpen}
          aria-controls="main-navbar"
          aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
          onClick={() => setMenuOpen(open => !open)}
        >
          <i className={`fas ${menuOpen ? 'fa-times' : 'fa-bars'}`} aria-hidden="true" />
        </button>
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
        <nav className={`main-navbar${menuOpen ? ' is-open' : ''}`} id="main-navbar">
          <ul className="left-navbar">
            {leftLinks.map(([href, text]) => <li key={href}><Link to={href}>{text}</Link></li>)}
            {canSell && <>
              <li><Link to="/products/create">Vender</Link></li>
              <li><Link to="/inventory">Stock</Link></li>
            </>}
          </ul>
          <ul className="right-navbar">
            <li><Link to="/favorites">Favoritos <i className="far fa-heart" aria-hidden="true" /></Link></li>
            <li><Link to="/cart">Carrito ({session.cartCount}) <i className="fas fa-shopping-cart" aria-hidden="true" /></Link></li>
            {user ? <>
              <li><Link to="/purchases">Mis compras <i className="fas fa-shopping-basket" aria-hidden="true" /></Link></li>
              <li><Link to="/auth/profile">Mi perfil</Link></li>
              {user.role === 'admin' && <li><Link to="/admin/users">Usuarios</Link></li>}
              <li className="account-email">{user.email} · {user.role}</li>
              <li><button type="button" className="nav-button" onClick={logout}>Salir</button></li>
            </> : <>
              <li><Link to="/auth/register">Crear cuenta <i className="far fa-address-card" aria-hidden="true" /></Link></li>
              <li><Link to="/auth/login">Ingresar <i className="fas fa-sign-in-alt" aria-hidden="true" /></Link></li>
            </>}
          </ul>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <>
      <footer className="main-footer">
        <div className="container">
          <div className="row">
            <div className="col-12 col-lg-4"><Benefit icon="fa-credit-card" title="Pagá con tarjeta o en efectivo">
              Con Mercado Liebre Cash, tenés cuotas sin interés con tarjeta o efectivo en puntos de pago. ¡Y siempre es seguro!
            </Benefit></div>
            <div className="col-12 col-lg-4"><Benefit icon="fa-gift" title="Envío gratis desde $ 1.999">
              Solo por estar registrado en Mercado Liebre tenés envíos gratis en miles de productos. Es un beneficio de Mercado Puntos.
            </Benefit></div>
            <div className="col-12 col-lg-4"><Benefit icon="fa-user-shield" title="Seguridad, de principio a fin">
              ¿No te gusta? ¡Devolvelo! En Mercado Liebre, no hay nada que no puedas hacer, porque estás siempre protegido.
            </Benefit></div>
          </div>
        </div>
      </footer>
      <div className="sub-footer">
        <div className="container"><p>Copyright © 1999-2019 MercadoLiebre S.R.L.</p></div>
      </div>
    </>
  );
}

function Benefit({ icon, title, children }) {
  return (
    <article className="footer-data">
      <i className={`fas ${icon}`} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{children}</p>
    </article>
  );
}
