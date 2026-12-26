"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getApiErrorMessage, isBackendConfigured } from "@/lib/api-client";
import { registerFormSchema, type RegisterFormValues } from "@/lib/schemas";
import { useAuth } from "@/providers/app-providers";

export default function RegisterPage() {
  const router = useRouter();
  const { status, register: registerAccount } = useAuth();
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
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
    },
  });

  useEffect(() => {
    if (status === "authenticated") {
      router.replace("/dashboard");
    }
  }, [router, status]);

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      await registerAccount(values);
      router.push("/dashboard");
    } catch (error) {
      setServerError(getApiErrorMessage(error, "Unable to create account."));
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h1 className="text-[22px] font-medium tracking-tight text-txt-primary">
          Create your account
        </h1>
        <p className="text-xs text-txt-secondary">
          Register to create workspaces, manage projects, and ship issues faster.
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
          to test every DevTrack feature without creating an account.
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
          label="Full Name"
          type="text"
          autoComplete="name"
          placeholder="Shreya Sharma"
          leftIcon={<User className="h-3.5 w-3.5" />}
          {...register("name")}
          {...(errors.name?.message ? { error: errors.name.message } : {})}
        />

        <Input
          label="Work Email"
          type="email"
          autoComplete="email"
          placeholder="shreya@company.dev"
          leftIcon={<Mail className="h-3.5 w-3.5" />}
          {...register("email")}
          {...(errors.email?.message ? { error: errors.email.message } : {})}
        />

        <Input
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          hint="Must contain uppercase, lowercase, and at least one number."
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
          {isSubmitting ? "Creating account..." : "Create account"}
        </Button>
      </form>

      <div className="flex items-center justify-between border-t border-border-subtle pt-4 text-xs">
        <span className="text-txt-muted">Already registered?</span>
        <Link href="/login" className="font-medium text-accent-hover hover:underline">
          Sign in &rarr;
        </Link>
      </div>
    </div>
  );
}
