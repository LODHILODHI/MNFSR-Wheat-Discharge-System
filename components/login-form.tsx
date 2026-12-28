"use client";

import { useState } from "react";
import { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";
import { SubmitButton } from "@/components/submit-button";

export function LoginForm() {
  const [state, action] = useActionState(loginAction, undefined);
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="field"
        />
        {state?.errors?.email ? (
          <p className="mt-1 text-sm text-danger">{state.errors.email[0]}</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="password" className="mb-1 block text-sm font-medium">
          Password
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            className="field pr-16"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute inset-y-0 right-3 text-sm text-muted"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
        {state?.errors?.password ? (
          <p className="mt-1 text-sm text-danger">{state.errors.password[0]}</p>
        ) : null}
      </div>

      {state?.message ? (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-danger">
          {state.message}
        </p>
      ) : null}

      <SubmitButton pendingLabel="Signing in...">Sign in</SubmitButton>
    </form>
  );
}
