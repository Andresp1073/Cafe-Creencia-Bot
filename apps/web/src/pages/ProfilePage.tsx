import { useEffect, useState, type FormEvent } from "react";
import { api, getApiErrorMessage } from "../lib/api";
import type { AdminUser, Notify } from "../lib/types";
import { formatDate } from "../lib/format";
import {
  ActiveBadge,
  Button,
  Card,
  ErrorBanner,
  Field,
  PageHeader,
  cx,
  inputClass,
} from "../components/ui";
import { Icon } from "../components/Icon";

const ROLE_LABEL: Record<AdminUser["role"], string> = {
  ADMIN: "Administrador",
  STAFF: "Equipo",
};

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  placeholder: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        maxLength={128}
        className={cx(inputClass, "pr-10")}
        placeholder={placeholder}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        className="absolute inset-y-0 right-0 flex items-center px-3 text-stone-500 transition hover:text-stone-800"
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        title={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        aria-pressed={visible}
      >
        <Icon name={visible ? "eyeOff" : "eye"} className="h-5 w-5" />
      </button>
    </div>
  );
}

export function ProfilePage({
  user,
  onUserUpdated,
  notify,
}: {
  user: AdminUser;
  onUserUpdated: (user: AdminUser) => void;
  notify: Notify;
}) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [currentPassword, setCurrentPassword] = useState("");
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");

  const [passwordCurrent, setPasswordCurrent] = useState("");
  const [passwordNew, setPasswordNew] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    setName(user.name);
    setEmail(user.email);
    setCurrentPassword("");
    setProfileError("");
  }, [user.id, user.name, user.email]);

  const normalizedEmail = email.trim().toLowerCase();
  const emailChanged = normalizedEmail !== user.email.toLowerCase();

  const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();

    if (trimmedName.length < 2) {
      setProfileError("El nombre debe tener al menos 2 caracteres.");
      return;
    }
    if (!normalizedEmail) {
      setProfileError("Ingresa un correo electrónico.");
      return;
    }
    if (emailChanged && !currentPassword) {
      setProfileError("Ingresa tu contraseña actual para cambiar el correo electrónico.");
      return;
    }

    setProfileLoading(true);
    setProfileError("");
    try {
      const updated = await api.auth.updateProfile({
        name: trimmedName,
        email: normalizedEmail,
        ...(emailChanged ? { currentPassword } : {}),
      });
      onUserUpdated(updated);
      notify("Perfil actualizado correctamente.");
    } catch (caught) {
      setProfileError(getApiErrorMessage(caught));
    } finally {
      setProfileLoading(false);
    }
  };

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!passwordCurrent) {
      setPasswordError("Ingresa tu contraseña actual.");
      return;
    }
    if (passwordNew.length < 8) {
      setPasswordError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (passwordNew === passwordCurrent) {
      setPasswordError("La nueva contraseña debe ser diferente a la actual.");
      return;
    }
    if (passwordNew !== passwordConfirm) {
      setPasswordError("Las contraseñas nuevas no coinciden.");
      return;
    }

    setPasswordLoading(true);
    setPasswordError("");
    try {
      const result = await api.auth.changePassword({
        currentPassword: passwordCurrent,
        newPassword: passwordNew,
      });
      onUserUpdated(result.user);
      setPasswordCurrent("");
      setPasswordNew("");
      setPasswordConfirm("");
      notify("Contraseña actualizada correctamente.");
    } catch (caught) {
      setPasswordError(getApiErrorMessage(caught));
    } finally {
      setPasswordLoading(false);
    }
  };

  const initial = user.name.trim().charAt(0).toUpperCase() || "A";

  return (
    <div>
      <PageHeader
        title="Mi perfil"
        description="Actualiza tus datos de acceso y la contraseña de tu cuenta."
      />

      <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="overflow-hidden self-start">
          <div className="bg-gradient-to-br from-stone-900 via-stone-900 to-amber-950 px-5 py-6 text-white">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/20 text-2xl font-semibold text-amber-200 ring-1 ring-amber-400/30">
              {initial}
            </div>
            <p className="mt-4 truncate text-lg font-semibold">{user.name}</p>
            <p className="mt-0.5 break-all text-sm text-stone-300">{user.email}</p>
            <span className="mt-3 inline-flex rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-amber-200">
              {ROLE_LABEL[user.role]}
            </span>
          </div>
          <dl className="space-y-4 p-5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-stone-500">Estado</dt>
              <dd>
                <ActiveBadge active={user.isActive} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-stone-500">Rol</dt>
              <dd className="font-medium text-stone-800">{ROLE_LABEL[user.role]}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-stone-500">Último acceso</dt>
              <dd className="text-right font-medium text-stone-800">
                {formatDate(user.lastLoginAt)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-stone-500">Cuenta creada</dt>
              <dd className="text-right font-medium text-stone-800">
                {formatDate(user.createdAt)}
              </dd>
            </div>
          </dl>
        </Card>

        <div className="space-y-5">
          <Card>
            <div className="border-b border-stone-200 px-5 py-4">
              <h2 className="text-base font-semibold text-stone-900">Datos personales</h2>
              <p className="mt-0.5 text-sm text-stone-500">
                El correo es el usuario con el que inicias sesión en el panel.
              </p>
            </div>
            <form className="space-y-5 p-5" onSubmit={handleProfileSubmit}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nombre" htmlFor="profile-name">
                  <input
                    id="profile-name"
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    maxLength={120}
                    className={inputClass}
                    placeholder="Tu nombre"
                  />
                </Field>
                <Field
                  label="Correo electrónico"
                  htmlFor="profile-email"
                  hint={
                    emailChanged
                      ? "Para cambiar el correo debes confirmar tu contraseña actual."
                      : "Puedes actualizar tu nombre sin ingresar la contraseña."
                  }
                >
                  <input
                    id="profile-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                    maxLength={254}
                    className={inputClass}
                    placeholder="tu@cafecreencia.com"
                  />
                </Field>
              </div>

              {emailChanged ? (
                <Field
                  label="Contraseña actual"
                  htmlFor="profile-current-password"
                  hint="Necesaria para confirmar el cambio de correo electrónico."
                >
                  <PasswordInput
                    id="profile-current-password"
                    value={currentPassword}
                    onChange={setCurrentPassword}
                    autoComplete="current-password"
                    placeholder="Ingresa tu contraseña actual"
                  />
                </Field>
              ) : null}

              {profileError ? <ErrorBanner message={profileError} /> : null}

              <div className="flex justify-end">
                <Button type="submit" loading={profileLoading}>
                  Guardar cambios
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <div className="border-b border-stone-200 px-5 py-4">
              <h2 className="text-base font-semibold text-stone-900">Cambiar contraseña</h2>
              <p className="mt-0.5 text-sm text-stone-500">
                Usa una contraseña de al menos 8 caracteres que no uses en otro sitio.
              </p>
            </div>
            <form className="space-y-5 p-5" onSubmit={handlePasswordSubmit}>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <Field label="Contraseña actual" htmlFor="password-current">
                  <PasswordInput
                    id="password-current"
                    value={passwordCurrent}
                    onChange={setPasswordCurrent}
                    autoComplete="current-password"
                    placeholder="Contraseña actual"
                  />
                </Field>
                <Field label="Nueva contraseña" htmlFor="password-new" hint="Mínimo 8 caracteres.">
                  <PasswordInput
                    id="password-new"
                    value={passwordNew}
                    onChange={setPasswordNew}
                    autoComplete="new-password"
                    placeholder="Nueva contraseña"
                  />
                </Field>
                <Field label="Confirmar contraseña" htmlFor="password-confirm">
                  <PasswordInput
                    id="password-confirm"
                    value={passwordConfirm}
                    onChange={setPasswordConfirm}
                    autoComplete="new-password"
                    placeholder="Repite la nueva contraseña"
                  />
                </Field>
              </div>

              {passwordError ? <ErrorBanner message={passwordError} /> : null}

              <div className="flex justify-end">
                <Button type="submit" loading={passwordLoading}>
                  Actualizar contraseña
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
