import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Update password" };

export default function UpdatePasswordPage() {
  return (
    <Suspense>
      <AuthForm mode="update" />
    </Suspense>
  );
}
