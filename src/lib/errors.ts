export function errorMessage(error: unknown): string {
  const message = error && typeof error === "object" && "message" in error
    ? String(error.message)
    : String(error);
  if (/^(?:TypeError: )?(Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed)$/i.test(message))
    return "Connection failed. Check your network and try again.";
  return message;
}
export class RoomExpiredError extends Error {
  constructor() { super('This room has expired or is no longer available. Please create a new room.'); }
}

