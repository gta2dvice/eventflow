export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export function send(res, data, status = 200) {
  return res.status(status).json({ success: true, data });
}
