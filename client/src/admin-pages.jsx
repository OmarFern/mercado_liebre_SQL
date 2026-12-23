import React, { useState } from 'react';
import { api } from './api.js';
import { LoadingState, useResource } from './catalog.jsx';

const roles = ['customer', 'seller', 'supervisor', 'admin'];

export function AdminPage() {
  const [refresh, setRefresh] = useState(0);
  const { data, loading, error } = useResource(`/admin/users?refresh=${refresh}`);
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');

  async function submit(event, endpoint) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const result = await api(endpoint, { method: 'POST', body: Object.fromEntries(form.entries()) });
      setMessage(result.store ? `Se guardó la tienda ${result.store.name}.` : 'Se guardaron los cambios.');
      setFormError('');
      setRefresh(value => value + 1);
      formElement.reset();
    } catch (requestError) {
      setFormError(requestError.message);
      setMessage('');
    }
  }

  return <main className="container products-wrapper content-panel">
    <h1 className="products-title">Administrar usuarios y jerarquías</h1>
    <p>Asigná roles y tiendas a las cuentas registradas. El rol admin tiene acceso global.</p>
    <LoadingState loading={loading} error={error} />
    {message && <p className="notice" role="status">{message}</p>}
    {formError && <p className="form-error" role="alert">{formError}</p>}
    {data && <>
      <section className="admin-section">
        <h2>Sucursales y ubicaciones</h2>
        <p>Agregá sucursales o actualizá su dirección y coordenadas decimales para mostrarlas en el mapa público. Podés copiar las coordenadas desde OpenStreetMap.</p>
        <form onSubmit={event => submit(event, '/admin/stores')} className="account-form store-form">
          <label className="form-label" htmlFor="new-store-name">Nombre</label>
          <input className="form-input" id="new-store-name" name="name" required />
          <label className="form-label" htmlFor="new-store-address">Dirección</label>
          <input className="form-input" id="new-store-address" name="address" required />
          <label className="form-label" htmlFor="new-store-description">Descripción</label>
          <textarea className="form-input" id="new-store-description" name="description" required />
          <CoordinateFields id="new" />
          <button className="buy-now-button" type="submit">Agregar sucursal</button>
        </form>
        <div className="branch-admin-list">
          {data.stores.map(store => <details className="branch-editor" key={store.id}>
            <summary>Editar {store.name}</summary>
            <form onSubmit={event => submit(event, `/admin/stores/${store.id}`)} className="account-form store-form">
              <label className="form-label" htmlFor={`store-name-${store.id}`}>Nombre</label>
              <input className="form-input" id={`store-name-${store.id}`} name="name" defaultValue={store.name} required />
              <label className="form-label" htmlFor={`store-address-${store.id}`}>Dirección</label>
              <input className="form-input" id={`store-address-${store.id}`} name="address" defaultValue={store.address} required />
              <label className="form-label" htmlFor={`store-description-${store.id}`}>Descripción</label>
              <textarea className="form-input" id={`store-description-${store.id}`} name="description" defaultValue={store.description} required />
              <CoordinateFields id={store.id} store={store} />
              <button className="buy-now-button" type="submit">Guardar sucursal</button>
            </form>
          </details>)}
        </div>
      </section>
      <section className="admin-section">
        <h2>Usuarios</h2>
        {data.users.map(user => <article className="inventory-row" key={user.id}>
          <strong>{user.email}</strong>
          <form className="stock-form" onSubmit={event => submit(event, `/admin/users/${user.id}`)}>
            <label htmlFor={`role-${user.id}`}>Rol</label>
            <select id={`role-${user.id}`} name="role" defaultValue={user.role}>
              {roles.map(role => <option value={role} key={role}>{role}</option>)}
            </select>
            <label htmlFor={`store-${user.id}`}>Tienda</label>
            <select id={`store-${user.id}`} name="storeId" defaultValue={user.storeId}>
              {data.stores.map(store => <option value={store.id} key={store.id}>{store.name}</option>)}
            </select>
            <button type="submit">Guardar</button>
          </form>
        </article>)}
      </section>
    </>}
  </main>;
}

function CoordinateFields({ id, store }) {
  return <div className="coordinate-fields">
    <div>
      <label className="form-label" htmlFor={`latitude-${id}`}>Latitud</label>
      <input className="form-input" id={`latitude-${id}`} name="latitude" type="number" min="-90" max="90" step="any" defaultValue={store?.latitude} placeholder="-34.5957" required />
    </div>
    <div>
      <label className="form-label" htmlFor={`longitude-${id}`}>Longitud</label>
      <input className="form-input" id={`longitude-${id}`} name="longitude" type="number" min="-180" max="180" step="any" defaultValue={store?.longitude} placeholder="-58.3757" required />
    </div>
  </div>;
}
