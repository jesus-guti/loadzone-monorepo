"use client";

import Link from "next/link";
import { getCsrfToken } from "next-auth/react";
import {
  type FormEvent,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import {
  parseRememberMeValue,
  REMEMBER_ME_COOKIE_MAX_AGE_SECONDS,
  REMEMBER_ME_COOKIE_NAME,
  REMEMBERED_EMAIL_STORAGE_KEY,
} from "../session-persistence";

type SignInLegalLinks = {
  privacyUrl: string;
  cookiesUrl: string;
  legalNoticeUrl: string;
};

type SignInProps = {
  readonly legalLinks?: SignInLegalLinks;
};

function subscribeLocation(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

function getCookieValue(name: string): string | undefined {
  const cookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${name}=`));

  return cookie?.split("=")[1];
}

function getCookieAttributes(maxAge: number): string {
  const secureAttribute =
    window.location.protocol === "https:" ? "; Secure" : "";

  return `Path=/; Max-Age=${maxAge}; SameSite=Lax${secureAttribute}`;
}

function loadRememberedEmail(): string {
  try {
    return (
      window.localStorage.getItem(REMEMBERED_EMAIL_STORAGE_KEY)?.trim() ?? ""
    );
  } catch {
    return "";
  }
}

function persistRememberedSignInState(
  email: string,
  rememberMe: boolean
): boolean {
  const maxAge = rememberMe ? REMEMBER_ME_COOKIE_MAX_AGE_SECONDS : 0;
  // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API is not available in all supported browsers
  document.cookie = `${REMEMBER_ME_COOKIE_NAME}=${rememberMe ? "true" : ""}; ${getCookieAttributes(maxAge)}`;
  try {
    if (rememberMe) {
      window.localStorage.setItem(REMEMBERED_EMAIL_STORAGE_KEY, email);
    } else {
      window.localStorage.removeItem(REMEMBERED_EMAIL_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}

export const SignIn = ({ legalLinks }: SignInProps) => {
  const search = useSyncExternalStore(
    subscribeLocation,
    () => window.location.search,
    () => null
  );
  const params = new URLSearchParams(search ?? "");
  const joinedClub = params.get("joined")?.trim();
  const invitedEmail = params.get("email")?.trim();
  const [rememberChoice, setRememberChoice] = useState<boolean>();
  const rememberMe =
    rememberChoice ??
    (search !== null &&
      parseRememberMeValue(getCookieValue(REMEMBER_ME_COOKIE_NAME)));
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const error = failed
    ? "No se pudo iniciar sesión. Vuelve a intentarlo."
    : params.get("error") && "Credenciales no válidas.";

  useEffect(() => {
    const email = document.getElementById("email");
    if (
      search !== null &&
      email instanceof HTMLInputElement &&
      !email.value.trim()
    ) {
      email.value = invitedEmail || loadRememberedEmail();
    }
  }, [invitedEmail, search]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const emailInput = form.elements.namedItem("email");
    const csrfInput = form.elements.namedItem("csrfToken");

    if (
      !(
        emailInput instanceof HTMLInputElement &&
        csrfInput instanceof HTMLInputElement
      )
    ) {
      return;
    }

    const normalizedEmail = emailInput.value.trim().toLowerCase();
    emailInput.value = normalizedEmail;

    setPending(true);
    setFailed(false);
    try {
      const token = await getCsrfToken();
      if (!token) {
        setFailed(true);
        return;
      }
      csrfInput.value = token;
      persistRememberedSignInState(normalizedEmail, rememberMe);
      form.submit();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  const fieldClassName =
    "h-12 w-full border border-border-secondary bg-bg-primary px-3 text-sm text-text-primary outline-none rounded-md placeholder:text-text-tertiary focus:border-text-primary";

  return (
    <div className="w-full">
      <p className="text-center text-sm text-text-secondary leading-6">
        Identifícate con tu cuenta de staff de LoadZone.
      </p>
      <h1 className="mx-auto mt-6 w-fit border-text-primary border-b-2 pb-2 text-center font-semibold text-lg text-text-primary">
        Iniciar sesión
      </h1>

      {joinedClub ? (
        <output className="mt-6 block rounded-md bg-bg-secondary px-3 py-2 text-sm text-text-primary">
          Ya formas parte de {joinedClub}. Entra con tu contraseña.
        </output>
      ) : null}

      <form
        action="/api/auth/callback/credentials"
        autoComplete="on"
        className="mt-8 space-y-5"
        method="post"
        onSubmit={handleSubmit}
      >
        <input name="csrfToken" type="hidden" />
        <input name="callbackUrl" type="hidden" value="/" />
        <input
          name="rememberMe"
          type="hidden"
          value={rememberMe ? "true" : "false"}
        />

        <div className="space-y-2">
          <label
            className={
              error ? "text-danger text-sm" : "text-sm text-text-primary"
            }
            htmlFor="email"
          >
            Correo electrónico
          </label>
          <input
            autoCapitalize="none"
            autoComplete="username"
            autoCorrect="off"
            className={fieldClassName}
            id="email"
            inputMode="email"
            name="email"
            placeholder="Correo electrónico"
            required
            spellCheck={false}
            type="email"
          />
          {error ? (
            <p className="text-danger text-sm" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label className="text-sm text-text-primary" htmlFor="password">
            Contraseña
          </label>
          <div className="flex items-center gap-2">
            <input
              autoComplete="current-password"
              className={fieldClassName}
              id="password"
              name="password"
              placeholder="Contraseña"
              required
              type={showPassword ? "text" : "password"}
            />
            <button
              aria-label={
                showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
              }
              className="flex size-12 shrink-0 items-center justify-center rounded-md border border-border-secondary text-text-secondary"
              onClick={() => setShowPassword((shown) => !shown)}
              type="button"
            >
              <PasswordVisibilityIcon hidden={!showPassword} />
            </button>
          </div>
        </div>

        <p className="text-sm text-text-secondary">
          <Link className="underline" href="/forgot-password">
            ¿Has olvidado la contraseña?
          </Link>
        </p>

        <label className="flex items-center gap-3 text-sm text-text-primary">
          <input
            checked={rememberMe}
            className="size-4 border-border-secondary"
            onChange={(event) => setRememberChoice(event.target.checked)}
            type="checkbox"
          />
          Recordarme en este dispositivo
        </label>

        <button
          className="h-12 w-full rounded-md bg-text-primary font-semibold text-bg-primary text-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          Iniciar sesión
        </button>
      </form>

      {legalLinks ? (
        <nav className="mt-16 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-sm text-text-tertiary">
          <a href={legalLinks.privacyUrl}>Política de privacidad</a>
          <a href={legalLinks.cookiesUrl}>Política de cookies</a>
          <a href={legalLinks.legalNoticeUrl}>Aviso legal</a>
        </nav>
      ) : null}
    </div>
  );
};

function PasswordVisibilityIcon({ hidden }: { readonly hidden: boolean }) {
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon hidden from assistive tech; the parent button carries the label
    <svg aria-hidden className="size-5" fill="none" viewBox="0 0 24 24">
      <path
        d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="12" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.5" />
      {hidden ? (
        <path d="M5 19 19 5" stroke="currentColor" strokeWidth="1.5" />
      ) : null}
    </svg>
  );
}
