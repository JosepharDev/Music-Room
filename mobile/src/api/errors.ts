export class ApiError extends Error {
  status: number; // HTTP status, or 0 when there was no response at all

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}''