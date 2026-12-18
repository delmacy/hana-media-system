/** Client-safe response for GET /api/v1/me/passes/doramas. */
export type MyPassResponse =
  | {
      readonly active: true;
      /** UTC timestamp in ISO 8601 format. The pass is active only before this instant. */
      readonly validUntil: string;
    }
  | {
      readonly active: false;
      readonly validUntil: null;
    };
