export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function handleError(error, _request, response, next) {
  if (response.headersSent) return next(error);

  if (error instanceof HttpError) {
    return response.status(error.status).json({ error: error.message });
  }
  if (error.code === 11000) {
    return response.status(409).json({ error: 'A record with these details already exists.' });
  }
  if (error.name === 'VersionError')
    return response.status(409).json({ error: 'Data changed. Refresh and try again.' });
  if (error.name === 'MulterError')
    return response.status(400).json({ error: 'Send one image up to 5 MB.' });
  if (error.name === 'CastError' || error.name === 'ZodError')
    return response.status(400).json({ error: 'Check your input and try again.' });
  if (error.type === 'entity.too.large') {
    return response.status(413).json({ error: 'Request body too large.' });
  }
  if (error.type === 'entity.parse.failed' || error.name === 'ValidationError') {
    return response.status(400).json({ error: 'Invalid request data.' });
  }
  // Provider errors may contain credentials, request bodies or authorization codes.
  console.error('An unexpected server error occurred.');
  response.status(500).json({ error: 'Internal server error.' });
}
