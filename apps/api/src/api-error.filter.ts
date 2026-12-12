import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { isHanaId } from "@hana/contracts";
import { randomUUID } from "node:crypto";

type HttpRequest = { headers: Record<string, string | string[] | undefined> };
type HttpResponse = {
  setHeader(name: string, value: string): void;
  status(code: number): HttpResponse;
  json(body: unknown): void;
};

@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<HttpRequest>();
    const response = http.getResponse<HttpResponse>();
    const suppliedId = request.headers["x-correlation-id"];
    const correlationId = typeof suppliedId === "string" && isHanaId(suppliedId)
      ? suppliedId
      : randomUUID();
    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const notFound = status === HttpStatus.NOT_FOUND;
    const serverError = status >= 500;

    response.setHeader("x-correlation-id", correlationId);
    response.status(status).json({
      code: notFound ? "NOT_FOUND" : serverError ? "INTERNAL_ERROR" : "REQUEST_FAILED",
      message: notFound
        ? "The requested resource was not found."
        : serverError
          ? "An internal error occurred."
          : "The request could not be completed.",
      correlationId,
    });
  }
}
