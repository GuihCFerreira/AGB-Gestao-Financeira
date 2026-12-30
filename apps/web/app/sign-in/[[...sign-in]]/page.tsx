import { SignIn } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { Loader2Icon } from "lucide-react";
import { redirect } from "next/navigation";
import { Suspense } from "react";

// Rota "catch-all" porque o Clerk usa subcaminhos de /sign-in para as etapas do
// login, como o código por e-mail e o retorno do Google.
const SignInPage = async () => {
  const { userId } = await auth();
  if (userId) redirect("/");

  return (
    <div className="flex flex-1 p-5 lg:overflow-y-auto">
      <div className="m-auto">
        <Suspense>
          <SignIn
            path="/sign-in"
            withSignUp
            fallback={<Loader2Icon className="animate-spin" />}
          />
        </Suspense>
      </div>
    </div>
  );
};

export default SignInPage;
