import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from './api.js';
import { LoadingState, useResource } from './catalog.jsx';

function ErrorList({ errors }) {
  return errors.map(error => <p className="form-error" role="alert" key={error}>{error}</p>);
}

function PasswordField({ id, label, name, autoComplete, feedback = false }) {
  const [visible, setVisible] = useState(false);
  const [password, setPassword] = useState('');
  const meetsRequirements = password.length >= 10 && password.length <= 128 &&
    /[a-z]/.test(password) && /[A-Z]/.test(password) && /[0-9]/.test(password);
  return <>
    <label className="form-label" htmlFor={id}>{label}</label>
    <div className="password-field">
      <input
        className="form-input"
        id={id}
        name={name}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        minLength={feedback ? 10 : undefined}
        maxLength={feedback ? 128 : undefined}
        value={password}
        onChange={event => setPassword(event.target.value)}
        required
      />
      <button
        className="password-toggle"
        type="button"
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={visible}
        onClick={() => setVisible(value => !value)}
      >
        <i className={`fas ${visible ? 'fa-eye-slash' : 'fa-eye'}`} aria-hidden="true" />
      </button>
    </div>
    {feedback && <p className={`password-hint${meetsRequirements ? ' is-valid' : ''}`} role="status" aria-live="polite">
      {meetsRequirements
        ? 'Contraseña segura: cumple los requisitos.'
        : 'Usá entre 10 y 128 caracteres e incluí al menos una mayúscula, una minúscula y un número.'}
    </p>}
  </>;
}

export function LoginPage({ refreshSession }) {
  const [errors, setErrors] = useState([]);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const notice = searchParams.get('notice') === 'login-required'
    ? 'Iniciá sesión para poder comprar.'
    : searchParams.get('notice') === 'password-updated'
      ? 'La contraseña se actualizó. Ya podés ingresar.'
      : '';

  async function login(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api('/auth/login', {
        method: 'POST',
        body: { email: form.get('email'), password: form.get('password') }
      });
      setErrors([]);
      await refreshSession();
      navigate('/');
    } catch (error) {
      setErrors(error.errors || [error.message]);
    }
  }

  return <main className="container products-wrapper auth-page">
    <section className="content-panel auth-panel">
      <h1 className="products-title">Ingresar</h1>
      {notice && <p className="notice">{notice}</p>}
      <ErrorList errors={errors} />
      <form onSubmit={login} className="account-form">
        <label className="form-label" htmlFor="email">Correo electrónico</label>
        <input className="form-input" id="email" name="email" type="email" autoComplete="username" required />
        <PasswordField id="password" name="password" label="Contraseña" autoComplete="current-password" />
        <button className="buy-now-button" type="submit">Ingresar</button>
      </form>
      <p className="auth-links"><Link to="/auth/forgot-password">Olvidé mi contraseña</Link></p>
      <p className="auth-links">¿Todavía no tenés cuenta? <Link to="/auth/register">Creala acá</Link>.</p>
    </section>
  </main>;
}

export function RegisterPage({ refreshSession }) {
  const [errors, setErrors] = useState([]);
  const navigate = useNavigate();
  async function register(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api('/auth/register', {
        method: 'POST',
        body: {
          email: form.get('email'),
          password: form.get('password'),
          confirmPassword: form.get('confirmPassword')
        }
      });
      await refreshSession();
      navigate('/auth/profile');
    } catch (error) {
      setErrors(error.errors || [error.message]);
    }
  }

  return <main className="container products-wrapper auth-page">
    <section className="content-panel auth-panel">
      <h1 className="products-title">Crear cuenta</h1>
      <ErrorList errors={errors} />
      <form onSubmit={register} className="account-form">
        <label className="form-label" htmlFor="email">Correo electrónico</label>
        <input className="form-input" id="email" name="email" type="email" autoComplete="email" required />
        <PasswordField id="password" name="password" label="Contraseña" autoComplete="new-password" feedback />
        <PasswordField id="confirmPassword" name="confirmPassword" label="Repetir contraseña" autoComplete="new-password" />
        <button className="buy-now-button" type="submit">Crear cuenta</button>
      </form>
      <p className="auth-links">¿Ya tenés cuenta? <Link to="/auth/login">Ingresá</Link>.</p>
    </section>
  </main>;
}

export function ProfilePage() {
  const { data, loading, error } = useResource('/auth/profile');
  const [errors, setErrors] = useState([]);
  const navigate = useNavigate();

  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    body.receiveOffers = form.has('receiveOffers');
    try {
      await api('/auth/profile', { method: 'PUT', body });
      navigate('/');
    } catch (requestError) {
      setErrors(requestError.errors || [requestError.message]);
    }
  }

  async function skip() {
    try {
      await api('/auth/profile', { method: 'PUT', body: { action: 'skip' } });
      navigate('/');
    } catch (requestError) {
      setErrors(requestError.errors || [requestError.message]);
    }
  }

  const profile = data?.profile || {};
  return <main className="container products-wrapper auth-page">
    <section className="content-panel auth-panel">
      <h1 className="products-title">Completar mi perfil</h1>
      <p className="notice">La cuenta ya está creada. Podés agregar estos datos ahora o completar el perfil más adelante.</p>
      <LoadingState loading={loading} error={error} />
      <ErrorList errors={errors} />
      {data && <form onSubmit={save} className="account-form">
        <label className="form-label" htmlFor="fullName">Nombre y apellido</label>
        <input className="form-input" id="fullName" name="fullName" autoComplete="name" maxLength="120" defaultValue={profile.fullName || ''} />
        <label className="form-label" htmlFor="dni">DNI</label>
        <input className="form-input" id="dni" name="dni" inputMode="numeric" maxLength="12" defaultValue={profile.dni || ''} />
        <label className="form-label" htmlFor="recoveryEmail">Correo de recuperación</label>
        <input className="form-input" id="recoveryEmail" name="recoveryEmail" type="email" autoComplete="email" defaultValue={profile.recoveryEmail || ''} />
        <label className="form-label" htmlFor="phone">Teléfono</label>
        <input className="form-input" id="phone" name="phone" type="tel" autoComplete="tel" maxLength="30" defaultValue={profile.phone || ''} />
        <label className="form-label" htmlFor="address">Ubicación o domicilio</label>
        <input className="form-input" id="address" name="address" autoComplete="street-address" maxLength="200" defaultValue={profile.address || ''} />
        <label className="offers-consent">
          <input type="checkbox" name="receiveOffers" defaultChecked={Boolean(profile.receiveOffers)} />
          Quiero recibir ofertas y novedades por correo.
        </label>
        <p className="password-hint">Los datos son opcionales. La autorización para recibir ofertas es voluntaria y está desmarcada por defecto.</p>
        <button className="buy-now-button" type="submit">Guardar perfil</button>
        <button className="profile-skip-button" type="button" onClick={skip}>Completar más adelante</button>
      </form>}
    </section>
  </main>;
}

export function ForgotPasswordPage() {
  const [result, setResult] = useState(null);
  const [errors, setErrors] = useState([]);
  async function requestReset(event) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('email');
    try {
      setResult(await api('/auth/forgot-password', { method: 'POST', body: { email } }));
      setErrors([]);
    } catch (error) {
      setErrors(error.errors || [error.message]);
    }
  }
  return <main className="container products-wrapper content-panel">
    <h1 className="products-title">Recuperar contraseña</h1>
    {result && <p className="notice">{result.notice}</p>}
    <ErrorList errors={errors} />
    <form onSubmit={requestReset} className="account-form">
      <label className="form-label" htmlFor="email">Correo de tu cuenta</label>
      <input className="form-input" id="email" name="email" type="email" autoComplete="email" required />
      <button className="buy-now-button" type="submit">Enviar instrucciones</button>
    </form>
    {result?.resetLink && <p className="dev-notice">Modo local: no hay servicio de correo configurado. Usá este enlace de un solo uso: <Link to={result.resetLink}>Cambiar contraseña</Link></p>}
  </main>;
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [errors, setErrors] = useState([]);
  const navigate = useNavigate();
  async function reset(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api('/auth/reset', {
        method: 'POST',
        body: {
          token: searchParams.get('token'),
          password: form.get('password'),
          confirmPassword: form.get('confirmPassword')
        }
      });
      navigate('/auth/login?notice=password-updated');
    } catch (error) {
      setErrors(error.errors || [error.message]);
    }
  }
  return <main className="container products-wrapper auth-page">
    <section className="content-panel auth-panel">
      <h1 className="products-title">Elegir nueva contraseña</h1>
      <ErrorList errors={errors} />
      <form onSubmit={reset} className="account-form">
        <PasswordField id="password" name="password" label="Nueva contraseña" autoComplete="new-password" feedback />
        <PasswordField id="confirmPassword" name="confirmPassword" label="Repetir contraseña" autoComplete="new-password" />
        <button className="buy-now-button" type="submit">Actualizar contraseña</button>
      </form>
    </section>
  </main>;
}
