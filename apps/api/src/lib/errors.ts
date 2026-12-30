import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { ZodError, z } from "zod";

export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    /** Dados que vão na resposta, junto da mensagem. */
    readonly details?: object,
  ) {
    super(message);
  }
}

export const errorHandler = (
  error: FastifyError | HttpError | ZodError,
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  if (error instanceof ZodError) {
    return reply
      .code(400)
      .send({ error: "Dados inválidos", details: z.flattenError(error) });
  }

  const statusCode = error.statusCode ?? 500;
  if (statusCode >= 500) {
    request.log.error(error);
    return reply.code(statusCode).send({ error: "Erro interno do servidor" });
  }
  const details = error instanceof HttpError ? error.details : undefined;
  return reply.code(statusCode).send({ error: error.message, ...details });
};
