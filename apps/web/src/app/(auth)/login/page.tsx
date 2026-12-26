"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Eye, EyeOff, Lock, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getApiErrorMessage, isBackendConfigured } from "@/lib/api-client";
import { loginFormSchema, type LoginFormValues } from "@/lib/schemas";
import { useAuth } from "@/providers/app-providers";

export default function LoginPage() {
  const router = useRouter();
  const { status, login } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [backendReady, setBackendReady] = useState(true);

  useEffect(() => {
    setBackendReady(isBackendConfigured());
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  useEffect(() => {
    if (status === "authenticated") {
      router.replace("/dashboard");
    }
  }, [router, status]);

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await login(values);
      router.push("/dashboard");
    } catch (error) {
      setServerError(getApiErrorMessage(error, "Unable to sign in. Check your credentials."));
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h1 className="text-[22px] font-medium tracking-tight text-txt-primary">
          Sign in to DevTrack
        </h1>
        <p className="text-xs text-txt-secondary">
          Access your engineering workspaces, Kanban boards, and issue pipelines.
        </p>
      </div>

      {!backendReady ? (
        <div
          role="status"
          className="rounded-xl border border-border-strong bg-sidebar px-3.5 py-2.5 text-xs text-txt-secondary"
        >
          Frontend preview mode: no live backend API is connected yet.{" "}
          <Link href="/demo" className="font-medium text-txt-primary underline">
            Open Interactive Demo
          </Link>{" "}
          to test every DevTrack feature without signing in.
        </div>
      ) : null}

      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="Work Email"
          type="email"
          autoComplete="email"
          placeholder="you@company.dev"
          leftIcon={<Mail className="h-3.5 w-3.5" />}
          {...register("email")}
          {...(errors.email?.message ? { error: errors.email.message } : {})}
        />

        <Input
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder="Enter your password"
          leftIcon={<Lock className="h-3.5 w-3.5" />}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="text-txt-muted hover:text-txt-primary"
            >
              {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          }
          {...register("password")}
          {...(errors.password?.message ? { error: errors.password.message } : {})}
        />

        <Button type="submit" variant="primary" size="lg" loading={isSubmitting} className="w-full">
          {isSubmitting ? "Signing in..." : "Sign in"}
        </Button>
      </form>

      <div className="flex items-center justify-between border-t border-border-subtle pt-4 text-xs">
        <span className="text-txt-muted">New to DevTrack?</span>
        <Link href="/register" className="font-medium text-accent-hover hover:underline">
          Create an account &rarr;
        </Link>
      </div>
    </div>
  );
}
