import { Button } from "@/app/_components/ui/button";
import { SignInButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { LogInIcon } from "lucide-react";
import Image from "next/image";
import { redirect } from "next/navigation";

const LoginPage = async () => {
  const { userId } = await auth();
  if (userId) redirect("/");

  return (
    <div className="grid flex-1 lg:min-h-0 lg:grid-cols-2">
      <div className="mx-auto flex h-full max-w-[550px] flex-col p-5 sm:p-8 lg:overflow-y-auto">
        <div className="my-auto">
          <Image
            alt="AGB Finance"
            src="/logo.svg"
            width={201}
            height={39}
            className="mb-8"
          />
          <h1 className="mb-3 text-3xl font-bold sm:text-4xl">Bem-vindo</h1>
          <p className="text-muted-foreground mb-8">
            A AGB Finance é uma plataforma de gestão financeira que utiliza IA
            para monitorar suas movimentações, e oferecer insights
            personalizados, facilitando o controle do seu orçamento.
          </p>
          <SignInButton>
            <Button variant="outline" className="w-full">
              <LogInIcon className="mr-2" />
              Fazer login ou criar conta
            </Button>
          </SignInButton>
        </div>
      </div>

      <div className="relative hidden h-full w-full lg:block">
        <Image
          src="/login-cover.png"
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
