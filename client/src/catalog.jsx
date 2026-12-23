import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, formatPrice } from './api.js';

export function useResource(path) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  useEffect(() => {
    let active = true;
    if (!path) {
      setState({ data: null, error: '', loading: false });
      return () => { active = false; };
    }
    setState({ data: null, error: '', loading: true });
    api(path).then(data => {
      if (active) setState({ data, error: '', loading: false });
    }).catch(error => {
      if (active) setState({ data: null, error: error.message, loading: false });
    });
    return () => { active = false; };
  }, [path]);
  return state;
}

export function LoadingState({ loading, error }) {
  if (loading) return <p role="status">Cargando…</p>;
  if (error) return <p className="form-error" role="alert">{error}</p>;
  return null;
}

export function ProductCard({ product, refreshSession }) {
  const [message, setMessage] = useState('');
  const discountedPrice = Math.round(Number(product.price) * (100 - Number(product.discount || 0)) / 100);

  async function addToCart() {
    try {
      const result = await api(`/cart/items/${product.id}`, {
        method: 'POST',
        body: { quantity: 1 }
      });
      setMessage(result.notice);
      await refreshSession();
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <div className="col-12 col-sm-6 col-lg-3">
      <section className="product-box">
        <Link to={`/products/detail/${product.id}`}>
          <figure className="product-box_image">
            <img src={`/images/products/${product.image || 'default-image.png'}`} alt={product.name} loading="lazy" />
          </figure>
          <article className="product-box_data">
            <h2>${formatPrice(discountedPrice)}</h2>
            <span>{Number(product.discount || 0)} % OFF</span>
            <p>{product.name}</p>
            <i className="fas fa-truck" aria-hidden="true" />
          </article>
        </Link>
        <div className="product-cart-form">
          <button className="buy-now-button" type="button" disabled={!product.stock} onClick={addToCart}>
            {product.stock ? 'Agregar al carrito' : 'Sin stock'}
          </button>
          {message && <p className={message === 'Producto agregado al carrito.' ? 'notice' : 'form-error'} role="status">{message}</p>}
        </div>
      </section>
    </div>
  );
}

export function ProductGrid({ products, session, refreshSession }) {
  if (!products?.length) return <p>No hay productos para mostrar.</p>;
  return (
    <div className="row">
      {products.map(product => (
        <ProductCard key={product.id} product={product} refreshSession={refreshSession} />
      ))}
    </div>
  );
}

export function HomePage({ session, refreshSession }) {
  const { data, loading, error } = useResource('/');
  return (
    <>
      <div className="banner" />
      <main>
        <section className="container products-wrapper">
          <h1 className="products-title">Basado en tu última visita</h1>
          <LoadingState loading={loading} error={error} />
          {data && <ProductGrid products={data.visitedProducts} session={session} refreshSession={refreshSession} />}
        </section>
        <section className="container products-wrapper">
          <h2 className="products-title">Ofertas</h2>
          {data && <ProductGrid products={data.saleProducts} session={session} refreshSession={refreshSession} />}
        </section>
      </main>
    </>
  );
}

export function ListingPage({ title, endpoint, session, refreshSession }) {
  const { data, loading, error } = useResource(endpoint);
  return (
    <main className="container products-wrapper">
      <h1 className="products-title">{title}</h1>
      <LoadingState loading={loading} error={error} />
      {data && <ProductGrid products={data.products} session={session} refreshSession={refreshSession} />}
    </main>
  );
}

export function SearchPage({ session, refreshSession }) {
  const [params] = useSearchParams();
  const keywords = params.get('keywords') || '';
  const endpoint = `/search?keywords=${encodeURIComponent(keywords)}`;
  const { data, loading, error } = useResource(endpoint);
  return (
    <>
      <div className="banner" />
      <main className="container products-wrapper">
        <h1 className="products-title">Resultados de la búsqueda</h1>
        <LoadingState loading={loading} error={error} />
        {data && (data.filteredProducts.length
          ? <ProductGrid products={data.filteredProducts} session={session} refreshSession={refreshSession} />
          : <p className="products-title">No hay productos que coincidan con tu búsqueda: {data.search}</p>)}
      </main>
    </>
  );
}

export function ProductDetailPage({ session, refreshSession }) {
  const { id } = useParams();
  const { data, loading, error } = useResource(`/products/${id}`);
  const [message, setMessage] = useState('');
  const navigate = useNavigate();
  const product = data?.product;

  async function addToCart(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const result = await api(`/cart/items/${id}`, {
        method: 'POST',
        body: { quantity: Number(form.get('quantity')) }
      });
      setMessage(result.notice);
      await refreshSession();
    } catch (requestError) {
      setMessage(requestError.message);
    }
  }

  async function toggleFavorite() {
    try {
      await api(`/favorites/${id}`, { method: 'POST' });
      await refreshSession();
      setMessage('Favoritos actualizados.');
    } catch (requestError) {
      setMessage(requestError.message);
    }
  }

  async function deleteProduct() {
    if (!window.confirm('¿Eliminar este producto?')) return;
    try {
      await api(`/products/${id}`, { method: 'DELETE' });
      navigate('/products');
    } catch (requestError) {
      setMessage(requestError.message);
    }
  }

  const canManage = product && session.user && (
    session.user.role === 'admin' ||
    (['seller', 'supervisor'].includes(session.user.role) && session.user.storeId === product.storeId)
  );

  return (
    <main className="container products-wrapper">
      <LoadingState loading={loading} error={error} />
      {product && <>
        <h1 className="products-title">Detalle del producto: {product.name}</h1>
        <section className="product-detail">
          <div className="row">
            <div className="col-12 col-lg-8">
              <img className="product-detail-img" src={`/images/products/${product.image}`} alt={product.name} />
              <p className="product-detail-description">{product.description}</p>
            </div>
            <div className="col-12 col-lg-4">
              <article className="product-detail-info">
                <h2 className="product-detail-title">{product.name}</h2>
                <p className="product-detail-price small">
                  <span>${formatPrice(product.price)}</span> / <b>{product.discount}% OFF</b>
                </p>
                <p className="product-detail-price">${formatPrice(Math.round(product.price * (100 - product.discount) / 100))}</p>
                <ul className="actions-list">
                  <li><i className="fas fa-credit-card" aria-hidden="true" /><p>Pagá en 12 cuotas sin interés</p></li>
                  <li><i className="fas fa-store" aria-hidden="true" /><p>Stock disponible: {product.stock}</p></li>
                </ul>
                <form onSubmit={addToCart} className="add-to-cart-form">
                  <label className="form-label" htmlFor={`quantity-${id}`}>Unidades</label>
                  <input className="form-input" id={`quantity-${id}`} name="quantity" type="number" min="1" max={product.stock} defaultValue="1" required />
                  <button type="submit" className="buy-now-button" disabled={product.stock < 1}>
                    {product.stock < 1 ? 'SIN STOCK' : 'AGREGAR AL CARRITO'}
                  </button>
                </form>
                <button type="button" className="action-button favorite" onClick={toggleFavorite}>Agregar/quitar de favoritos</button>
                <hr />
                {canManage && <>
                  <Link to={`/products/edit/${id}`} className="action-button edit">EDITAR PRODUCTO</Link>
                  <button type="button" className="action-button delete" onClick={deleteProduct}>ELIMINAR</button>
                </>}
                {message && <p className="notice" role="status">{message}</p>}
              </article>
            </div>
          </div>
        </section>
      </>}
    </main>
  );
}

export function ProductFormPage({ refreshSession }) {
  const { id } = useParams();
  const editing = Boolean(id);
  const { data, loading, error } = useResource(editing ? `/products/edit/${id}` : '');
  const [formError, setFormError] = useState('');
  const navigate = useNavigate();
  const product = data?.product;
  const location = useLocation();

  useEffect(() => {
    setFormError('');
  }, [location.pathname]);

  async function saveProduct(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
      await api(editing ? `/products/${id}` : '/products', {
        method: editing ? 'PUT' : 'POST',
        body: formData
      });
      await refreshSession();
      navigate('/products');
    } catch (requestError) {
      setFormError(requestError.message);
    }
  }

  if (editing && loading) return <main className="container products-wrapper"><p>Cargando…</p></main>;
  if (editing && error) return <main className="container products-wrapper"><p className="form-error">{error}</p></main>;

  return (
    <main className="container products-wrapper">
      <h1 className="products-title">{editing ? `Estás editando: ${product?.name}` : 'Formulario de creación de productos'}</h1>
      {formError && <p className="form-error" role="alert">{formError}</p>}
      <form onSubmit={saveProduct} encType="multipart/form-data">
        <div className="row product-detail content-panel">
          <div className="col-12 col-md-6">
            <label htmlFor="name" className="form-label">Nombre del producto:</label>
            <input type="text" id="name" name="name" defaultValue={product?.name} className="form-input" required />
          </div>
          <div className="col-12 col-md-6">
            <label htmlFor="price" className="form-label">Precio del producto:</label>
            <input type="number" id="price" name="price" min="0.01" step="0.01" defaultValue={product?.price} className="form-input" required />
          </div>
          <div className="col-12 col-md-6">
            <label htmlFor="discount" className="form-label">Descuento:</label>
            <input type="number" id="discount" name="discount" min="0" max="100" defaultValue={product?.discount ?? 0} className="form-input" />
          </div>
          {!editing && <div className="col-12 col-md-6">
            <label htmlFor="stock" className="form-label">Stock inicial:</label>
            <input type="number" id="stock" name="stock" min="0" step="1" defaultValue="0" className="form-input" required />
          </div>}
          <div className="col-12 col-md-6">
            <label htmlFor="category" className="form-label">Categoría:</label>
            <select name="category" id="category" className="form-input" defaultValue={product?.category || 'in-sale'}>
              <option value="in-sale">En oferta</option>
              <option value="visited">Últimos agregados</option>
            </select>
          </div>
          <div className="col-12">
            <label htmlFor="description" className="form-label">Descripción:</label>
            <textarea name="description" id="description" className="form-input" defaultValue={product?.description} />
          </div>
          <div className="col-12"><label className="form-label" htmlFor="image">Imagen</label><input id="image" type="file" name="image" accept="image/*" /></div>
          <div className="col-12"><button type="submit" className="buy-now-button">Guardar producto</button></div>
        </div>
      </form>
    </main>
  );
}
