import { SignIn } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { Loader2Icon } from "lucide-react";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";

// Rota "catch-all" porque o Clerk usa subcaminhos de /login para as etapas do
// login, como o código por e-mail e o retorno do Google.
const LoginPage = async () => {
  const { userId } = await auth();
  if (userId) redirect("/");

  return (
    <div className="grid flex-1 lg:min-h-0 lg:grid-cols-2">
      <div className="mx-auto flex h-full max-w-[550px] flex-col p-5 sm:p-8 lg:overflow-y-auto">
        <div className="my-auto">
          <Image
            alt="Finance AI"
            src="/logo.svg"
            width={173}
            height={39}
            className="mb-8"
          />
          <h1 className="mb-3 text-3xl font-bold sm:text-4xl">Bem-vindo</h1>
          <p className="text-muted-foreground mb-8">
            A Finance AI é uma plataforma de gestão financeira que utiliza IA
            para monitorar suas movimentações, e oferecer insights
            personalizados, facilitando o controle do seu orçamento.
          </p>
          <Suspense>
            <SignIn
              path="/login"
              withSignUp
              fallback={<Loader2Icon className="animate-spin" />}
            />
          </Suspense>
        </div>
      </div>

      <div className="relative hidden h-full w-full lg:block">
        <Image
          src="/login.png"
          alt=""
          fill
          priority
          sizes="50vw"
          className="object-cover"
        />
      </div>
    </div>
  );
};

export default LoginPage;
