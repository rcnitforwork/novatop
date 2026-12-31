import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/skeleton";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { NEXT_PARAM, redirectAfterLogin } from "@/lib/safe-redirect";
import { parseSession, SESSION_COOKIE } from "@/server/session";

type LoginPageProps = PageProps<"/[locale]/login">;

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await getDictionary();
  return { title: meta.loginTitle, robots: { index: false, follow: false } };
}

async function LoginContent({ searchParams }: Pick<LoginPageProps, "searchParams">) {
  await connection();
  const [params, locale, t, cookieStore] = await Promise.all([
    searchParams,
    getLocale(),
    getDictionary(),
    cookies(),
  ]);
  const redirectTo = redirectAfterLogin(params[NEXT_PARAM], locale);
  if (parseSession(cookieStore.get(SESSION_COOKIE)?.value)) redirect(redirectTo);
  return <LoginForm text={t.login} redirectTo={redirectTo} />;
}

function LoginSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        {label}
      </p>
      <Skeleton className="h-10 w-2/5" />
      <Skeleton className="mt-2 h-4 w-4/5" />
      <Skeleton className="mt-12 h-12 rounded-md!" />
      <Skeleton className="mt-13 h-12 rounded-md!" />
    </div>
  );
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const t = await getDictionary();
  return (
    <main id="main" className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-120 rounded-xl border border-default bg-surface p-4 md:p-10">
        <Suspense fallback={<LoginSkeleton label={t.login.loading} />}>
          <LoginContent searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
