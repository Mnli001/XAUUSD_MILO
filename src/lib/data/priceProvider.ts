/** A data provider (FRED) that failed or answered something unusable. */
export class ProviderError extends Error {
  constructor(msg: string, public status: number) {
    super(msg);
    this.name = "ProviderError";
  }
}
