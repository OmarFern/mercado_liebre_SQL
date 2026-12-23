import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, formatPrice } from './api.js';
import { LoadingState, ProductGrid, useResource } from './catalog.jsx';

export function CartPage({ refreshSession }) {
  const { data, loading, error } = useResource('/cart');
  const [cart, setCart] = useState(null);
  const [actionError, setActionError] = useState('');
  const navigate = useNavigate();
  const current = cart || data;

  async function updateItem(productId, quantity) {
    try {
      const next = await api(`/cart/items/${productId}/update`, {
        method: 'POST',
        body: { quantity: Number(quantity) }
      });
      setCart(next);
      setActionError('');
      await refreshSession();
    } catch (requestError) {
      setActionError(requestError.message);
    }
  }

  async function removeItem(productId) {
    try {
      setCart(await api(`/cart/items/${productId}/remove`, { method: 'POST' }));
      setActionError('');
      await refreshSession();
    } catch (requestError) {
      setActionError(requestError.message);
    }
  }

  async function checkout() {
    try {
      await api('/cart/checkout', { method: 'POST' });
      await refreshSession();
      navigate('/purchases');
    } catch (requestError) {
      if (requestError.status === 401) {
        navigate('/auth/login?notice=login-required');
      } else {
        setActionError(requestError.message);
      }
    }
  }

  return <main className="container products-wrapper content-panel">
    <h1 className="products-title">Carrito de compras</h1>
    <LoadingState loading={loading} error={error} />
    {actionError && <p className="form-error" role="alert">{actionError}</p>}
    {current?.notice && <p className="notice" role="status">{current.notice}</p>}
    {current?.error && <p className="form-error" role="alert">{current.error}</p>}
    {current && !current.items.length && <>
      <p>Tu carrito está vacío. Agregá productos para revisar el pedido antes de comprar.</p>
      <Link to="/products" className="buy-now-button">Seguir comprando</Link>
    </>}
    {current?.items.length > 0 && <>
      <div className="cart-items">
        {current.items.map(item => <article className="cart-item" key={item.productId}>
          <img className="cart-item-image" src={`/images/products/${item.image}`} alt={item.productName} />
          <div className="cart-item-details">
            <h2>{item.productName}</h2>
            <p>Precio por unidad: ${formatPrice(item.unitPrice)}</p>
            <p>Stock disponible: {item.stock}</p>
            {!item.available && <p className="form-error">No hay stock suficiente o el producto ya no está disponible. Ajustá las unidades o quitá el artículo.</p>}
            <form className="cart-quantity-form" onSubmit={event => {
              event.preventDefault();
              updateItem(item.productId, new FormData(event.currentTarget).get('quantity'));
            }}>
              <label htmlFor={`cart-quantity-${item.productId}`}>Unidades</label>
              <input id={`cart-quantity-${item.productId}`} name="quantity" type="number" min="1" max={item.stock || 1} defaultValue={item.quantity} required />
              <button type="submit">Actualizar</button>
            </form>
            <button className="cart-remove-button" type="button" onClick={() => removeItem(item.productId)}>Quitar del carrito</button>
          </div>
          <strong className="cart-item-total">Subtotal: ${formatPrice(item.total)}</strong>
        </article>)}
      </div>
      <section className="cart-checkout">
        <p>Revisá los productos y las unidades antes de confirmar el pedido.</p>
        <p>Total del pedido: <strong>${formatPrice(current.total)}</strong></p>
        <button className="buy-now-button" type="button" disabled={current.items.some(item => !item.available)} onClick={checkout}>Confirmar compra</button>
        <Link to="/products">Seguir comprando</Link>
      </section>
    </>}
  </main>;
}

export function StoresPage() {
  const { data, loading, error } = useResource('/official-stores');
  return <main className="container products-wrapper">
    <h1 className="products-title">Tiendas oficiales</h1>
    <LoadingState loading={loading} error={error} />
    {data && !data.stores.length && <p>No hay tiendas oficiales para mostrar.</p>}
    <div className="branch-grid">
      {data?.stores.map(store => <section className="content-panel store-card" id={store.id} key={store.id}>
        <h2>{store.name}</h2>
        <p>{store.description}</p>
        <p><strong>Ubicación:</strong> {store.address}</p>
        <Link to={`/location#${store.id}`}>Ver ubicación en el mapa</Link>
      </section>)}
    </div>
  </main>;
}

export function LocationPage() {
  const { data, loading, error } = useResource('/location');
  const location = useLocation();
  useEffect(() => {
    if (data && location.hash) {
      document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
    }
  }, [data, location.hash]);
  return <main className="container products-wrapper content-panel">
    <h1 className="products-title">Sucursales y ubicaciones</h1>
    <p>Consultá las ubicaciones de nuestras tiendas.</p>
    <LoadingState loading={loading} error={error} />
    {data && !data.stores.length && <p className="notice">Todavía no hay sucursales cargadas.</p>}
    <div className="branch-grid">
      {data?.stores.map(store => <section className="branch-card" id={store.id} key={store.id}>
        <div className="branch-card-info">
          <h2>{store.name}</h2>
          <p>{store.description}</p>
          <p><strong>Dirección:</strong> {store.address}</p>
          {store.mapUrl
            ? <a href={store.externalMapUrl} target="_blank" rel="noopener noreferrer">Abrir mapa en OpenStreetMap</a>
            : <p className="notice">La ubicación en el mapa todavía no está configurada.</p>}
        </div>
        {store.mapUrl && <iframe className="location-map" title={`Mapa de ${store.name}`} loading="lazy" src={store.mapUrl} />}
      </section>)}
    </div>
  </main>;
}

export function HelpPage() {
  return <main className="container products-wrapper content-panel">
    <h1 className="products-title">Preguntas frecuentes</h1>
    <details><summary>¿Cómo puedo comprar?</summary><p>Agregá productos al carrito, revisá las unidades y el total, quitá lo que no quieras y confirmá el pedido. Para confirmar necesitás ingresar o crear una cuenta; si no hay stock suficiente, el pedido no se completa.</p></details>
    <details><summary>¿Cómo creo una cuenta?</summary><p>Elegí “Crear cuenta” y completá un correo válido y una contraseña segura de al menos 10 caracteres, con mayúscula, minúscula y número.</p></details>
    <details><summary>Olvidé mi contraseña, ¿qué hago?</summary><p>Usá “Olvidé mi contraseña” en la pantalla de ingreso. En producción, el envío requiere integrar un proveedor de correo; el enlace local solo se muestra fuera de producción.</p></details>
    <details><summary>¿Dónde veo mis compras y favoritos?</summary><p>El carrito se puede preparar durante la sesión y conserva los productos al ingresar o registrarte. Para confirmar una compra necesitás iniciar sesión. El historial y los comprobantes están en “Mis compras”.</p></details>
    <details><summary>¿Cómo vendo productos?</summary><p>Las cuentas de vendedor son asignadas por un administrador. Una vez asignado ese rol, vas a poder publicar y editar productos de tu tienda.</p></details>
    <details><summary>¿Quién controla el stock?</summary><p>Vendedores y supervisores pueden ver el inventario de su tienda; supervisores pueden actualizar existencias. Los administradores pueden administrar las tiendas y los roles.</p></details>
    <details><summary>¿Dónde consulto las sucursales?</summary><p>La sección “Ubicación” muestra las sucursales registradas y sus mapas.</p></details>
  </main>;
}

export function FavoritesPage({ session, refreshSession }) {
  const { data, loading, error } = useResource('/favorites');
  return <main className="container products-wrapper">
    <h1 className="products-title">Mis favoritos</h1>
    <LoadingState loading={loading} error={error} />
    {data && !data.products.length && <p>Todavía no agregaste favoritos.</p>}
    {data?.products.length > 0 && <ProductGrid products={data.products} session={session} refreshSession={refreshSession} />}
  </main>;
}

export function PurchasesPage({ session }) {
  const { data, loading, error } = useResource('/purchases');
  const purchases = data?.purchases || [];
  return <main className="container products-wrapper content-panel">
    <h1 className="products-title">Mis compras</h1>
    <LoadingState loading={loading} error={error} />
    {data && !purchases.length && <p>Todavía no registrás compras.</p>}
    {purchases.map(purchase => <article className="purchase-row order-history-card" key={purchase.id}>
      <div className="order-history-items">
        {purchase.items.map((item, index) => <div className="order-history-item" key={`${item.productId}-${index}`}>
          <img src={`/images/products/${item.image}`} alt={item.productName} loading="lazy" />
          <div><h2>{item.productName}</h2><p>Unidades compradas: {item.quantity}</p><p>Subtotal: ${formatPrice(item.total)}</p></div>
        </div>)}
      </div>
      <aside className="order-history-summary">
        <p>Total del pedido: <strong>${formatPrice(purchase.total)}</strong></p>
        <p>Fecha: {new Date(purchase.createdAt).toLocaleString('es-AR')}</p>
        <p>Orden: {purchase.id}</p>
        <div className="purchase-actions">
          <a className="buy-now-button" href={`/api/purchases/${encodeURIComponent(purchase.id)}/receipt.pdf`}>Descargar comprobante PDF</a>
          <ReceiptEmailForm purchaseId={purchase.id} email={session.user?.email || ''} />
        </div>
      </aside>
    </article>)}
  </main>;
}

function ReceiptEmailForm({ purchaseId, email }) {
  function prepareEmail(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!event.currentTarget.reportValidity()) return;
    const subject = `Comprobante de compra ${purchaseId} - Mercado Liebre`;
    const body = `Hola, te comparto el comprobante de compra ${purchaseId}. Adjunto el PDF descargado desde Mis compras.`;
    window.location.href = `mailto:${encodeURIComponent(form.get('email').trim())}?${new URLSearchParams({ subject, body })}`;
  }
  return <form className="receipt-email-form" onSubmit={prepareEmail}>
    <label className="form-label" htmlFor={`receipt-email-${purchaseId}`}>Enviar por email</label>
    <input className="form-input" id={`receipt-email-${purchaseId}`} name="email" type="email" defaultValue={email} required />
    <button className="buy-now-button" type="submit">Preparar email</button>
    <p className="password-hint">Descargá el PDF y adjuntalo al mensaje que se abrirá en tu correo.</p>
  </form>;
}

export function InventoryPage({ session }) {
  const { data, loading, error } = useResource('/inventory');
  const [items, setItems] = useState(null);
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const products = items || data?.products || [];
  const canUpdate = ['supervisor', 'admin'].includes(session.user?.role);

  async function updateStock(event, productId) {
    event.preventDefault();
    const stock = new FormData(event.currentTarget).get('stock');
    try {
      const result = await api(`/inventory/${productId}`, { method: 'POST', body: { stock } });
      setItems(current => (current || data.products).map(product => product.id === productId ? result.product : product));
      setNotice(`Stock actualizado: ${result.product.name} ahora tiene ${result.product.stock} unidades.`);
      setFormError('');
    } catch (requestError) {
      setFormError(requestError.message);
    }
  }

  return <main className="container products-wrapper content-panel inventory-page">
    <h1 className="products-title">Control de stock</h1>
    <p>Existencias actuales de tu tienda. Los cambios se guardan y se reflejan también en el catálogo.</p>
    <LoadingState loading={loading} error={error} />
    {notice && <p className="notice" role="status">{notice}</p>}
    {formError && <p className="form-error" role="alert">{formError}</p>}
    {!loading && !error && !products.length && <p>No hay productos asignados a tu tienda.</p>}
    {products.map(product => <article className="inventory-row inventory-card" key={product.id}>
      <div className="inventory-product-info">
        <h2>{product.name}</h2>
        <p>Tienda: {product.storeId}</p>
        <p className="inventory-current-stock"><span>Stock actual</span><strong>{product.stock}</strong><span>unidades</span></p>
      </div>
      {canUpdate && <form className="stock-form" onSubmit={event => updateStock(event, product.id)}>
        <label htmlFor={`stock-${product.id}`}>Actualizar stock</label>
        <input id={`stock-${product.id}`} name="stock" type="number" min="0" step="1" defaultValue={product.stock} required />
        <button type="submit">Guardar stock</button>
      </form>}
    </article>)}
  </main>;
}
