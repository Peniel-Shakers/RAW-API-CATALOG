export interface ApiConsumer {
  name: string;
  description?: string;
  image?: string;
}

export interface ApiVersion {
  version: string;
  method: string | null;
  status?: string | null;
  releaseDate?: string | null;
  endpoints: { environment?: string | null; url: string | null }[];
  request?: ApiParameters | null;
  responses?: unknown[];
  changes?: string[];
}

export interface ApiParameters {
  headers?: Partial<Record<string, string>>;
  path?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown> | null;
}

export interface BankingApi {
  id: number;
  name: string;
  description: string;
  consumers: ApiConsumer[];
  category: string;
  versions: ApiVersion[];
}

export interface ConsumerProfile extends ApiConsumer {
  apis: BankingApi[];
}
