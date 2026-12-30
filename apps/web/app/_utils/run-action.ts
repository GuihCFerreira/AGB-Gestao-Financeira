import { toast } from "sonner";

/** Roda uma action e avisa o resultado. Devolve se deu certo. */
export const runAction = async (
  action: () => Promise<{ error?: string }>,
  messages: { success: string; error: string },
) => {
  try {
    const { error } = await action();
    if (error) {
      toast.error(error);
      return false;
    }
    toast.success(messages.success);
    return true;
  } catch (error) {
    console.error(error);
    toast.error(messages.error);
    return false;
  }
};
