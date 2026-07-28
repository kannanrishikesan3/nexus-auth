export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly title: string,
    public readonly detail: string,
    public readonly type: string = 'about:blank',
  ) {
    super(detail);
    this.name = new.target.name;
  }
}

export class BadRequestError extends AppError {
  constructor(detail: string) { super(400, 'Bad Request', detail); }
}
export class UnauthorizedError extends AppError {
  constructor(detail = 'Authentication is required.') { super(401, 'Unauthorized', detail); }
}
export class ForbiddenError extends AppError {
  constructor(detail = 'You do not have permission to perform this action.') { super(403, 'Forbidden', detail); }
}
export class NotFoundError extends AppError {
  constructor(detail = 'The requested resource was not found.') { super(404, 'Not Found', detail); }
}
export class ConflictError extends AppError {
  constructor(detail: string) { super(409, 'Conflict', detail); }
}
export class TooManyRequestsError extends AppError {
  constructor(detail = 'Too many requests. Please try again later.') { super(429, 'Too Many Requests', detail); }
}
