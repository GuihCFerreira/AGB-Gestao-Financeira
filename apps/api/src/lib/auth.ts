import { verifyToken } from "@clerk/backend";
import {
  TokenVerificationError,
  TokenVerificationErrorReason,
} from "@clerk/backend/errors";
import type { FastifyRequest } from "fastify";
import type { Env } from "../env";
import { HttpError } from "./errors";

declare module "fastify" {
  interface FastifyRequest {
    /** ID do usuário no Clerk. Só é preenchido nas rotas privadas. */
    userId: string;
  }
}

/** Falhas de configuração ou de rede, que não são culpa de quem chamou. */
const SERVER_SIDE_REASONS: string[] = [
  TokenVerificationErrorReason.InvalidSecretKey,
  TokenVerificationErrorReason.LocalJWKMissing,
  TokenVerificationErrorReason.RemoteJWKFailedToLoad,
  TokenVerificationErrorReason.RemoteJWKInvalid,
  TokenVerificationErrorReason.RemoteJWKMissing,
  TokenVerificationErrorReason.JWKFailedToResolve,
];

const getBearerToken = (request: FastifyRequest) =>
  request.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];

/**
 * Valida o token de sessão do Clerk enviado em `Authorization: Bearer`.
 * Cookies são ignorados de propósito, o que elimina o risco de CSRF.
 */
export const createAuthenticate =
  (env: Env) => async (request: FastifyRequest) => {
    const token = getBearerToken(request);
    if (!token) throw new HttpError(401, "Usuário não autenticado");

    try {
      const claims = await verifyToken(token, {
        secretKey: env.CLERK_SECRET_KEY,
        jwtKey: env.CLERK_JWT_KEY,
        authorizedParties: env.WEB_ORIGINS,
      });
      // Sessão "pending" ainda tem etapas obrigatórias de login a concluir.
      if (claims.sts === "pending") {
        throw new HttpError(401, "Sessão pendente");
      }
      request.userId = claims.sub;
    } catch (error) {
      if (!(error instanceof TokenVerificationError)) throw error;
      if (SERVER_SIDE_REASONS.includes(error.reason)) {
        request.log.error(error);
        throw new HttpError(503, "Autenticação indisponível");
      }
      request.log.warn({ reason: error.reason }, "Token de sessão rejeitado");
      throw new HttpError(401, "Usuário não autenticado");
    }
  };
