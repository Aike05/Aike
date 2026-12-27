export class HttpError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    if (fields && Object.keys(fields).length > 0) this.fields = fields;
  }
}

export function httpError(status, code, message, fields) {
  return new HttpError(status, code, message, fields);
}

export function validationError(fields = {}, message = "提交的内容有误，请检查后再试") {
  return new HttpError(400, "VALIDATION_ERROR", message, fields);
}

export function errorPayload(code, message, fields) {
  const error = { code, message };
  if (fields && Object.keys(fields).length > 0) error.fields = fields;
  return { error };
}

export function sendError(res, status, code, message, fields) {
  res.status(status).json(errorPayload(code, message, fields));
}
