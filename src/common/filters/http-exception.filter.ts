import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status: number;
    let errorResponse: any;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      errorResponse = exception.getResponse();
    } else {
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      errorResponse = {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Error interno del servidor',
      };
    }

    const errorMessage =
      typeof errorResponse === 'string' ? errorResponse : errorResponse.message;
    const errorCode =
      typeof errorResponse === 'object' && errorResponse.code
        ? errorResponse.code
        : 'HTTP_ERROR';

    response.status(status).json({
      success: false,
      error: {
        code: errorCode,
        message: Array.isArray(errorMessage)
          ? errorMessage.join(', ')
          : errorMessage,
        details: typeof errorResponse === 'object' ? errorResponse : undefined,
      },
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
